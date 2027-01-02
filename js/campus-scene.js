// Builds the 3D campus from the map data. Map (x, y) becomes world (x, 0, y), in metres.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { bounds, centroid, distanceToPolygon, isBlocked } from './campus-map-core.js';

export { THREE };
// Where the entrance road crosses between the two front car parks.
export const GATE = [-7, -186];

// Repeatable pseudo-random numbers, so the campus looks the same on every visit.
function random(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function speckle(ctx, w, h, colours, count, rand) {
  for (let i = 0; i < count; i++) { ctx.fillStyle = colours[i % colours.length]; ctx.fillRect(rand() * w, rand() * h, 2, 2); }
}

// One tile is a 4 m wide bay, one storey tall: the low cream blocks of the initial campus.
function classroomFacade(rand) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ece0c2'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ['rgba(0,0,0,.04)', 'rgba(255,255,255,.08)'], 900, rand);
    ctx.fillStyle = '#d9cba9'; ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = '#f7f3e8'; ctx.fillRect(58, 66, 140, 80);
    ctx.fillStyle = '#31414d'; ctx.fillRect(66, 74, 124, 64);
    ctx.fillStyle = '#f7f3e8'; ctx.fillRect(125, 74, 6, 64);
  });
}

// White stucco, arched glass doors and green metalwork, as on the main library.
function hallFacade(rand) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f4f1e8'; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ['rgba(0,0,0,.04)', 'rgba(255,255,255,.1)'], 900, rand);
    const arch = (x, y, ww, wh) => { ctx.beginPath(); ctx.moveTo(x, y + wh); ctx.lineTo(x, y + ww / 3); ctx.quadraticCurveTo(x + ww / 2, y - ww / 6, x + ww, y + ww / 3); ctx.lineTo(x + ww, y + wh); ctx.closePath(); ctx.fill(); };
    ctx.fillStyle = '#1f6b4a'; ctx.fillRect(0, 10, w, 16); arch(52, 56, 152, 200);
    const glass = ctx.createLinearGradient(0, 60, 0, h);
    glass.addColorStop(0, '#6f8b96'); glass.addColorStop(1, '#26343b');
    ctx.fillStyle = glass; arch(62, 70, 132, 186);
    ctx.fillStyle = '#c7ccd0'; ctx.fillRect(125, 66, 6, 190); ctx.fillRect(62, 132, 132, 5);
  });
}

// Ribbed beige sheeting that edges the walkway roofs.
function ribs() {
  return canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#cdb78b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b49c6f';
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 6, h);
  });
}

const HALL = /المكتبة|قاعة|عمادة|كلية/;
const areaOf = pts => pts.reduce((sum, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return sum + x * v - u * y; }, 0) / 2;

function heightOf(b) {
  if (b.kind === 'roof') return 3.2;
  if (b.kind === 'place_of_worship') return 7;
  if (/مبنى H-/.test(b.ar)) return 6.5;
  if (Math.abs(areaOf(b.pts)) > 900) return 7;
  return HALL.test(b.ar) ? 5.5 : 4.4;
}

// Covered walkways: white square pillars, a flat roof and a ribbed edge along the long sides.
function walkways(scene, buildings, fascia) {
  const pillars = [], units = [], slab = new THREE.MeshLambertMaterial({ color: '#e6dcc2', side: THREE.DoubleSide });
  const depth = 1.7;
  for (const b of buildings) {
    const height = heightOf(b) - .5, turn = areaOf(b.pts) > 0 ? 1 : -1;
    b.pts.forEach(([ax, ay], i) => {
      const [bx, by] = b.pts[(i + 1) % b.pts.length], length = Math.hypot(bx - ax, by - ay);
      if (length < 11) return;
      const ux = (bx - ax) / length, uy = (by - ay) / length, nx = uy * turn, ny = -ux * turn;
      const outer = [[ax + nx * depth, ay + ny * depth], [bx + nx * depth, by + ny * depth]];
      scene.add(flat([[ax, ay], [bx, by], outer[1], outer[0]], height, slab, 0));
      const edge = walls([outer[0], outer[1], outer[1]], .75, fascia, height - .25);
      scene.add(edge);
      for (let d = .3; d < length; d += 4) pillars.push([ax + ux * d + nx * (depth - .2), ay + uy * d + ny * (depth - .2), height]);
      for (let d = 2.3; d < length - 1; d += 8) units.push([ax + ux * d + nx * .25, ay + uy * d + ny * .25, Math.atan2(nx, ny)]);
    });
  }
  const dummy = new THREE.Object3D();
  const column = new THREE.InstancedMesh(new THREE.BoxGeometry(.32, 1, .32), new THREE.MeshLambertMaterial({ color: '#f6f3ea' }), pillars.length);
  pillars.forEach(([x, y, height], i) => { dummy.position.set(x, height / 2, y); dummy.scale.set(1, height, 1); dummy.updateMatrix(); column.setMatrixAt(i, dummy.matrix); });
  const cooler = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .8, .4), new THREE.MeshLambertMaterial({ color: '#d5d8d6' }), units.length);
  units.forEach(([x, y, angle], i) => { dummy.position.set(x, .5, y); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, angle, 0); dummy.updateMatrix(); cooler.setMatrixAt(i, dummy.matrix); });
  column.castShadow = cooler.castShadow = true;
  scene.add(column, cooler);
}

// The entrance arch: cream stone with rounded merlons and the name in green.
function gate(scene, [x, y]) {
  const stone = new THREE.MeshLambertMaterial({ color: '#e9dbb4' });
  const group = new THREE.Group();
  const add = (geometry, material, px, py, pz = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(px, py, pz); mesh.castShadow = true; group.add(mesh); return mesh; };
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(1.6, 6.2, 1.6), stone, side * 7.2, 3.1);
  const shape = new THREE.Shape();
  shape.moveTo(-8, 5.2); shape.quadraticCurveTo(0, 7.4, 8, 5.2); shape.lineTo(8, 9); shape.lineTo(-8, 9); shape.closePath();
  add(new THREE.ExtrudeGeometry(shape, { depth: 1.4, bevelEnabled: false }), stone, 0, 0, -.7);
  for (let i = -15; i <= 15; i += 2) add(new THREE.CylinderGeometry(.33, .33, 1.3, 10), stone, i / 2, 9.4).scale.y = .8;
  const name = canvasTexture(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = '#e9dbb4'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#146b45'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    ctx.font = '800 112px Readex Pro, serif'; ctx.fillText('جامعة نزوى', w / 2, h / 2 + 6);
  });
  name.wrapS = name.wrapT = THREE.ClampToEdgeWrapping;
  for (const face of [-1, 1]) add(new THREE.PlaneGeometry(11, 1.72), new THREE.MeshLambertMaterial({ map: name }), 0, 7.85, face * .73).rotation.y = face < 0 ? Math.PI : 0;
  group.position.set(x, 0, y);
  scene.add(group);
}

// Leafy shade trees line the campus roads.
function roadTrees(scene, map, grid, rand) {
  const spots = [];
  for (const p of map.paths.filter(p => p.road)) {
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, ay] = p.pts[i - 1], [bx, by] = p.pts[i], length = Math.hypot(bx - ax, by - ay);
      for (let d = 3; d < length; d += 8) {
        for (const side of [-5.2, 5.2]) {
          const x = ax + ((bx - ax) * d - (by - ay) * side) / length, y = ay + ((by - ay) * d + (bx - ax) * side) / length;
          if (Math.hypot(x, y) > 280 || isBlocked(grid, x, y)) continue;
          if (map.buildings.some(b => distanceToPolygon(x, y, b.pts) < 3.5)) continue;
          if (map.paths.some(q => q.road && q.pts.some((v, j) => j && distanceToPolygon(x, y, [q.pts[j - 1], v]) < 4.5))) continue;
          spots.push([x, y, .75 + rand() * .45]);
        }
      }
    }
  }
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .22, 2.4, 6), new THREE.MeshLambertMaterial({ color: '#7a5b3c' }), spots.length);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.7, 1), new THREE.MeshLambertMaterial({ color: '#5b8a3c', flatShading: true }), spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach(([x, y, scale], i) => {
    dummy.scale.setScalar(scale);
    dummy.position.set(x, 1.2 * scale, y); dummy.updateMatrix(); trunk.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 3.3 * scale; dummy.rotation.y = i; dummy.updateMatrix(); crown.setMatrixAt(i, dummy.matrix);
  });
  trunk.castShadow = crown.castShadow = true;
  scene.add(trunk, crown);
}

function flat(pts, height, material, lift) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = height + lift;
  mesh.receiveShadow = true;
  return mesh;
}

function walls(pts, height, material, base = 0, storey = height) {
  const position = [], uv = [], index = [];
  let along = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const length = Math.hypot(bx - ax, by - ay);
    if (length < .1) continue;
    const n = position.length / 3;
    position.push(ax, base, ay, bx, base, by, bx, base + height, by, ax, base + height, ay);
    uv.push(along / 4, 0, (along + length) / 4, 0, (along + length) / 4, height / storey, along / 4, height / storey);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    along += length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function ribbon(pts, width, height, material) {
  const position = [], index = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (-(by - ay) / length) * width / 2, ny = ((bx - ax) / length) * width / 2;
    const n = position.length / 3;
    position.push(ax + nx, height, ay + ny, bx + nx, height, by + ny, bx - nx, height, by - ny, ax - nx, height, ay - ny);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function sign(text) {
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = '700 44px Readex Pro, sans-serif';
  const width = Math.ceil(measure.measureText(text).width) + 44;
  const texture = canvasTexture(width, 76, ctx => {
    ctx.fillStyle = 'rgba(14,59,40,.92)'; ctx.beginPath(); ctx.roundRect(0, 0, width, 76, 18); ctx.fill();
    ctx.font = '700 44px Readex Pro, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    ctx.fillStyle = '#fff'; ctx.fillText(text, width / 2, 40);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  sprite.scale.set(width / 40, 76 / 40, 1);
  return sprite;
}

function palms(scene, map, grid, rand) {
  const box = bounds({ buildings: map.buildings, areas: map.areas, paths: [] }, 15);
  const spots = [];
  for (let tries = 0; spots.length < 260 && tries < 6000; tries++) {
    const x = box.minX + rand() * (box.maxX - box.minX), y = box.minY + rand() * (box.maxY - box.minY);
    if (isBlocked(grid, x, y)) continue;
    if (map.buildings.some(b => distanceToPolygon(x, y, b.pts) < 3)) continue;
    if (map.areas.some(a => distanceToPolygon(x, y, a.pts) < 1)) continue;
    if (map.paths.some(p => p.pts.some((q, i) => i && distanceToPolygon(x, y, [p.pts[i - 1], q]) < 5))) continue;
    spots.push([x, y, .8 + rand() * .5, rand() * 6.3]);
  }
  const trunk = new THREE.CylinderGeometry(.16, .26, 5, 7);
  trunk.translate(0, 2.5, 0);
  // A crown of drooping fronds.
  const fronds = [], index = [];
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = fronds.length / 3;
    fronds.push(0, 5, 0, c * 1.4 - s * .45, 5.7, s * 1.4 + c * .45, c * 3, 4.3, s * 3, c * 1.4 + s * .45, 5.7, s * 1.4 - c * .45);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(fronds, 3));
  crown.setIndex(index);
  crown.computeVertexNormals();
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: '#8a6a45' }), spots.length);
  const crowns = new THREE.InstancedMesh(crown, new THREE.MeshLambertMaterial({ color: '#3f7d3a', side: THREE.DoubleSide }), spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach(([x, y, scale, turn], i) => {
    dummy.position.set(x, 0, y); dummy.scale.setScalar(scale); dummy.rotation.y = turn; dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix); crowns.setMatrixAt(i, dummy.matrix);
  });
  trunks.castShadow = crowns.castShadow = true;
  scene.add(trunks, crowns);
}

export function buildCampus(scene, map, grid) {
  const rand = random(7);
  const sand = canvasTexture(512, 512, (ctx, w, h) => { ctx.fillStyle = '#d8c49c'; ctx.fillRect(0, 0, w, h); speckle(ctx, w, h, ['#cbb489', '#e4d3ae', '#bfa87e'], 6000, rand); });
  sand.repeat.set(220, 220);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ map: sand }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const lambert = (color, extra) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...extra });
  const asphalt = lambert('#5d5d61'), paving = lambert('#cdbfa3'), parking = lambert('#77767a'), grass = lambert('#6f9a4e');
  for (const p of map.paths) scene.add(ribbon(p.pts, p.road ? 7 : 3, p.road ? .05 : .08, p.road ? asphalt : paving));
  map.areas.forEach((a, i) => scene.add(flat(a.pts, 0, a.kind === 'parking' || a.kind === 'bus_station' ? parking : grass, .02 + i * .001)));

  const classroom = new THREE.MeshLambertMaterial({ map: classroomFacade(rand), side: THREE.DoubleSide });
  const hall = new THREE.MeshLambertMaterial({ map: hallFacade(rand), side: THREE.DoubleSide });
  const fascia = new THREE.MeshLambertMaterial({ map: ribs(), side: THREE.DoubleSide });
  const styles = { classroom: { wall: classroom, trim: lambert('#c9b58a'), roof: lambert('#cfc4aa') }, hall: { wall: hall, trim: lambert('#1f6b4a'), roof: lambert('#d8d4c8') } };
  map.buildings.forEach(b => {
    const style = HALL.test(b.ar) ? styles.hall : styles.classroom, height = heightOf(b);
    if (b.kind === 'roof') {
      scene.add(flat(b.pts, height, lambert('#d9d4c6'), 0));
      for (const [x, y] of b.pts) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, height, 6), style.trim); post.position.set(x, height / 2, y); scene.add(post); }
      return;
    }
    scene.add(walls(b.pts, height, style.wall, 0, height > 5.8 ? height / 2 : height), flat(b.pts, height, style.roof, 0), walls(b.pts, .5, style.trim, height));
    if (b.kind === 'place_of_worship') {
      const [x, y] = centroid(b.pts);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lambert('#c9a227'));
      dome.position.set(x, height, y); dome.castShadow = true; scene.add(dome);
    }
  });

  walkways(scene, map.buildings.filter(b => b.kind !== 'roof' && b.kind !== 'place_of_worship' && b.kind !== 'toilets' && !HALL.test(b.ar)), fascia);
  gate(scene, GATE);
  roadTrees(scene, map, grid, rand);

  const seen = new Set(), labels = [];
  for (const item of [...map.buildings, ...map.areas]) {
    if (!item.ar || item.ar === 'مواقف' || seen.has(item.ar)) continue;
    seen.add(item.ar);
    const [x, y] = centroid(item.pts), label = sign(item.ar);
    label.position.set(x, item.kind && map.buildings.includes(item) ? heightOf(item) + 3 : 4, y);
    scene.add(label);
    labels.push(label);
  }
  palms(scene, map, grid, rand);

  // The Hajar mountains that surround Birkat Al Mouz (backdrop only).
  const rock = [new THREE.MeshLambertMaterial({ color: '#9b7f66', flatShading: true }), new THREE.MeshLambertMaterial({ color: '#87705e', flatShading: true })];
  for (let i = 0; i < 46; i++) {
    const angle = (i / 46) * Math.PI * 2, distance = 820 + rand() * 260, height = 70 + rand() * 130;
    const geometry = new THREE.ConeGeometry(150 + rand() * 140, height, 11, 5);
    // Rough up each slope; vertices that share a position move together.
    const points = geometry.attributes.position;
    for (let v = 0; v < points.count; v++) {
      const x = points.getX(v), y = points.getY(v), z = points.getZ(v);
      const bump = 1 + Math.sin(x * .071 + i) * Math.cos(z * .059) * .28 + Math.sin(y * .11 + z * .033) * .12;
      points.setXYZ(v, x * bump, y * (y > 0 ? .8 + .2 * bump : 1), z * bump);
    }
    geometry.computeVertexNormals();
    const peak = new THREE.Mesh(geometry, rock[i % 2]);
    peak.position.set(Math.cos(angle) * distance, height / 2 - 4, Math.sin(angle) * distance);
    peak.rotation.y = rand() * 3;
    scene.add(peak);
  }
  return labels;
}

// Original student characters built from simple shapes: dishdasha and kumma, or abaya and hijab.
const materials = new Map();
const paint = color => materials.get(color) || materials.set(color, new THREE.MeshLambertMaterial({ color })).get(color);

export function student(female, accent = '#2456a6') {
  const group = new THREE.Group();
  const part = (geometry, color, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, paint(color));
    mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
  };
  const robe = female ? '#1c1c23' : '#f7f5ee', skin = '#c68a5e';
  // Body: the abaya flares more at the hem than the dishdasha.
  part(new THREE.CylinderGeometry(.19, female ? .4 : .31, female ? 1.12 : 1.05, 20), robe, 0, female ? .82 : .85, 0);
  part(new THREE.SphereGeometry(.2, 18, 12), robe, 0, 1.36, 0).scale.set(1.15, .8, .9);
  part(new THREE.CylinderGeometry(.065, .075, .1, 10), skin, 0, 1.49, 0);
  part(new THREE.SphereGeometry(.165, 22, 16), skin, 0, 1.64, 0).scale.set(.95, 1.08, .95);
  for (const x of [-.058, .058]) {
    part(new THREE.SphereGeometry(.026, 10, 8), '#ffffff', x, 1.66, .142);
    part(new THREE.SphereGeometry(.015, 8, 6), '#2a1b12', x, 1.66, .164);
    part(new THREE.BoxGeometry(.06, .012, .012), '#3a271b', x, 1.708, .152);
  }
  part(new THREE.SphereGeometry(.022, 8, 6), '#b77a50', 0, 1.62, .158);
  part(new THREE.TorusGeometry(.035, .007, 6, 12, Math.PI), '#8a3f3a', 0, 1.585, .147).rotation.z = Math.PI;
  if (female) {
    // Hijab: a hood open at the face, draped over the shoulders, with a coloured edge.
    part(new THREE.SphereGeometry(.205, 26, 18, Math.PI * .5 + .95, Math.PI * 2 - 1.9, 0, Math.PI * .78), '#2b2b36', 0, 1.645, -.008).material.side = THREE.DoubleSide;
    part(new THREE.SphereGeometry(.2, 24, 10, 0, Math.PI * 2, 0, Math.PI * .3), '#2b2b36', 0, 1.66, -.004);
    part(new THREE.TorusGeometry(.148, .016, 8, 30), accent, 0, 1.645, .105).scale.set(1, 1.16, 1);
    part(new THREE.CylinderGeometry(.12, .3, .34, 18), '#2b2b36', 0, 1.34, -.02);
    part(new THREE.CylinderGeometry(.385, .405, .05, 20), accent, 0, .3, 0);
    part(new THREE.BoxGeometry(.2, .24, .12), accent, .34, .86, 0);
    part(new THREE.TorusGeometry(.2, .012, 6, 20, Math.PI), accent, .27, 1.12, 0).rotation.set(0, 0, -1.2);
  } else {
    // Kumma with a stitched band, the tassel of the dishdasha, and a backpack.
    part(new THREE.CylinderGeometry(.13, .162, .13, 20), '#eef1f2', 0, 1.8, 0);
    part(new THREE.CylinderGeometry(.163, .165, .045, 20), accent, 0, 1.755, 0);
    part(new THREE.CylinderGeometry(.008, .016, .24, 6), '#cbb894', .045, 1.28, .215).rotation.x = -.12;
    part(new THREE.BoxGeometry(.34, .42, .16), accent, 0, 1.12, -.27);
    part(new THREE.BoxGeometry(.24, .16, .04), '#1d2b45', 0, 1.02, -.36);
  }
  const limb = (x, y, length, radius, color, foot) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); group.add(pivot);
    part(new THREE.CylinderGeometry(radius, radius * .85, length, 8), color, 0, -length / 2, 0, pivot);
    part(foot ? new THREE.BoxGeometry(.13, .09, .26) : new THREE.SphereGeometry(.058, 10, 8), foot ? (female ? '#111116' : '#6b4527') : skin, 0, -length - .02, foot ? .05 : 0, pivot);
    return pivot;
  };
  const legs = [limb(-.11, .55, .48, .065, robe, true), limb(.11, .55, .48, .065, robe, true)];
  const arms = [limb(-.27, 1.38, .56, .066, robe), limb(.27, 1.38, .56, .066, robe)];
  arms[0].rotation.z = -.09; arms[1].rotation.z = .09;
  group.userData.pose = (phase, amount) => {
    const swing = Math.sin(phase) * .65 * amount;
    legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
    arms[0].rotation.x = -swing * .8; arms[1].rotation.x = swing * .8;
  };
  return group;
}
