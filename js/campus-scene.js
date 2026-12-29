// Builds the 3D campus from the map data. Map (x, y) becomes world (x, 0, y), in metres.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
import { bounds, centroid, distanceToPolygon, isBlocked } from './campus-map-core.js';

export { THREE };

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

// One tile is a 4 m wide, 4 m tall bay with an arched window.
function facade(wall, trim, rand) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, ['rgba(0,0,0,.05)', 'rgba(255,255,255,.08)'], 900, rand);
    ctx.fillStyle = trim; ctx.fillRect(0, 0, w, 14); ctx.fillRect(0, h - 8, w, 8);
    const arch = (x, y, ww, wh) => { ctx.beginPath(); ctx.moveTo(x, y + wh); ctx.lineTo(x, y + ww / 2); ctx.arc(x + ww / 2, y + ww / 2, ww / 2, Math.PI, 0); ctx.lineTo(x + ww, y + wh); ctx.closePath(); ctx.fill(); };
    ctx.fillStyle = trim; arch(70, 48, 116, 168);
    const glass = ctx.createLinearGradient(0, 60, 0, 210);
    glass.addColorStop(0, '#8fb6cf'); glass.addColorStop(1, '#2e4a5e');
    ctx.fillStyle = glass; arch(82, 60, 92, 150);
    ctx.fillStyle = trim; ctx.fillRect(125, 60, 6, 150); ctx.fillRect(82, 130, 92, 6);
    ctx.fillRect(62, 214, 132, 10);
  });
}

function heightOf(b) {
  if (b.kind === 'roof') return 3.2;
  if (b.kind === 'place_of_worship') return 7;
  if (/المكتبة|كلية|قاعة/.test(b.ar)) return 11;
  return 8;
}

function flat(pts, height, material, lift) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = height + lift;
  mesh.receiveShadow = true;
  return mesh;
}

function walls(pts, height, material, base = 0) {
  const position = [], uv = [], index = [];
  let along = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const length = Math.hypot(bx - ax, by - ay);
    if (length < .1) continue;
    const n = position.length / 3;
    position.push(ax, base, ay, bx, base, by, bx, base + height, by, ax, base + height, ay);
    uv.push(along / 4, 0, (along + length) / 4, 0, (along + length) / 4, height / 4, along / 4, height / 4);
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
  measure.font = '700 44px Tajawal, sans-serif';
  const width = Math.ceil(measure.measureText(text).width) + 44;
  const texture = canvasTexture(width, 76, ctx => {
    ctx.fillStyle = 'rgba(14,59,40,.92)'; ctx.beginPath(); ctx.roundRect(0, 0, width, 76, 18); ctx.fill();
    ctx.font = '700 44px Tajawal, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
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

  const styles = [['#efe4cc', '#a9784f'], ['#e6cfa6', '#8d5f3c'], ['#f4efe2', '#2f7d5b']].map(([wall, trim]) => ({
    wall: new THREE.MeshLambertMaterial({ map: facade(wall, trim, rand), side: THREE.DoubleSide }),
    trim: lambert(trim), roof: lambert('#b9ab90'),
  }));
  map.buildings.forEach((b, i) => {
    const style = styles[/المكتبة|كلية/.test(b.ar) ? 2 : i % 2], height = heightOf(b);
    if (b.kind === 'roof') {
      scene.add(flat(b.pts, height, lambert('#d9d4c6'), 0));
      for (const [x, y] of b.pts) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, height, 6), style.trim); post.position.set(x, height / 2, y); scene.add(post); }
      return;
    }
    scene.add(walls(b.pts, height, style.wall), flat(b.pts, height, style.roof, 0), walls(b.pts, .7, style.trim, height));
    if (b.kind === 'place_of_worship') {
      const [x, y] = centroid(b.pts);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lambert('#c9a227'));
      dome.position.set(x, height, y); dome.castShadow = true; scene.add(dome);
    }
  });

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

// An original student character built from simple shapes: dishdasha and kumma, or abaya.
export function student(female) {
  const group = new THREE.Group();
  const part = (geometry, color, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
  };
  const robe = female ? '#1d1d24' : '#f7f5ee', skin = '#c68a5e';
  part(new THREE.CylinderGeometry(.2, .34, 1.05, 16), robe, 0, .85, 0);
  part(new THREE.SphereGeometry(.21, 16, 10), robe, 0, 1.36, 0);
  part(new THREE.SphereGeometry(.17, 20, 14), skin, 0, 1.63, 0);
  if (female) part(new THREE.SphereGeometry(.2, 20, 14, 0, Math.PI * 2, 0, Math.PI * .62), robe, 0, 1.65, -.035).rotation.x = -.45;
  else part(new THREE.CylinderGeometry(.14, .17, .13, 16), '#d9e4ea', 0, 1.79, 0);
  for (const x of [-.06, .06]) part(new THREE.SphereGeometry(.022, 8, 6), '#221a14', x, 1.65, .16);
  part(new THREE.BoxGeometry(.34, .42, .16), '#2456a6', 0, 1.12, -.27);
  const limb = (x, y, length, radius, color, foot) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); group.add(pivot);
    part(new THREE.CylinderGeometry(radius, radius, length, 8), color, 0, -length / 2, 0, pivot);
    part(foot ? new THREE.BoxGeometry(.13, .09, .26) : new THREE.SphereGeometry(.065, 8, 6), foot ? '#6b4527' : skin, 0, -length - .02, foot ? .05 : 0, pivot);
    return pivot;
  };
  const legs = [limb(-.11, .55, .48, .065, robe, true), limb(.11, .55, .48, .065, robe, true)];
  const arms = [limb(-.3, 1.32, .55, .058, robe), limb(.3, 1.32, .55, .058, robe)];
  group.userData.pose = (phase, amount) => {
    const swing = Math.sin(phase) * .65 * amount;
    legs[0].rotation.x = swing; legs[1].rotation.x = -swing;
    arms[0].rotation.x = -swing * .8; arms[1].rotation.x = swing * .8;
  };
  return group;
}
