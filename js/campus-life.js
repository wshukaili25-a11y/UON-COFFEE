// Everyday details: other students, parked cars, lamps, benches and flags.
import { THREE, GATE, student } from './campus-scene.js';
import { distanceToPolygon, inPolygon, isBlocked } from './campus-map-core.js';

const nearRoad = (map, x, y, gap) => map.paths.some(p => p.road && p.pts.some((q, i) => i && distanceToPolygon(x, y, [p.pts[i - 1], q]) < gap));
const nearWall = (map, x, y, gap) => map.buildings.some(b => distanceToPolygon(x, y, b.pts) < gap);

function instances(scene, geometry, color, placements, shadow = true) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }), placements.length);
  const dummy = new THREE.Object3D();
  placements.forEach(([x, y, z, turn, tint], i) => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, turn, 0); dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (tint) mesh.setColorAt(i, new THREE.Color(tint));
  });
  mesh.castShadow = shadow;
  scene.add(mesh);
}

function cars(scene, map, rand) {
  const colours = ['#f4f4f2', '#d9dcdf', '#8b9096', '#2f3338', '#9c2f2c', '#2c4f85', '#c8b893'];
  const spots = [];
  for (const area of map.areas.filter(a => a.kind === 'parking')) {
    const xs = area.pts.map(p => p[0]), ys = area.pts.map(p => p[1]);
    for (let x = Math.min(...xs) + 2; x < Math.max(...xs) && spots.length < 260; x += 3.1) {
      for (let y = Math.min(...ys) + 3; y < Math.max(...ys); y += 8) {
        const inside = [[-1, -2.2], [1, -2.2], [-1, 2.2], [1, 2.2]].every(([dx, dy]) => inPolygon(x + dx, y + dy, area.pts));
        if (inside && rand() < .55 && !nearRoad(map, x, y, 4.5) && !nearWall(map, x, y, 3)) spots.push([x, y, colours[Math.floor(rand() * colours.length)]]);
      }
    }
  }
  const at = (height, dz = 0) => spots.map(([x, y]) => [x, height, y + dz, 0]);
  instances(scene, new THREE.BoxGeometry(1.9, .62, 4.3), '#ffffff', spots.map(([x, y, c]) => [x, .68, y, 0, c]));
  instances(scene, new THREE.BoxGeometry(1.7, .55, 2.2), '#33434f', at(1.25, -.2));
  instances(scene, new THREE.BoxGeometry(1.76, .08, 1.9), '#ffffff', spots.map(([x, y, c]) => [x, 1.56, y - .2, 0, c]));
  const tyre = new THREE.CylinderGeometry(.34, .34, .26, 12);
  tyre.rotateZ(Math.PI / 2);
  instances(scene, tyre, '#1b1b1d', spots.flatMap(([x, y]) => [[-.9, -1.4], [.9, -1.4], [-.9, 1.4], [.9, 1.4]].map(([dx, dy]) => [x + dx, .34, y + dy, 0])), false);
}

function furniture(scene, map, grid) {
  const lamps = [], benches = [];
  for (const path of map.paths.filter(p => !p.road)) {
    let along = 0;
    for (let i = 1; i < path.pts.length; i++) {
      const [ax, ay] = path.pts[i - 1], [bx, by] = path.pts[i], length = Math.hypot(bx - ax, by - ay);
      const turn = Math.atan2(bx - ax, by - ay);
      for (let d = 4; d < length; d += 9) {
        const side = along % 2 ? -2.2 : 2.2;
        const x = ax + ((bx - ax) * d - (by - ay) * side) / length, y = ay + ((by - ay) * d + (bx - ax) * side) / length;
        along++;
        if (isBlocked(grid, x, y) || nearWall(map, x, y, 2.4) || nearRoad(map, x, y, 4.5)) continue;
        if (along % 3 === 0) benches.push([x, y, turn + (side > 0 ? Math.PI / 2 : -Math.PI / 2)]);
        else if (along % 3 === 1) lamps.push([x, y]);
      }
    }
  }
  instances(scene, new THREE.CylinderGeometry(.07, .1, 3.6, 8), '#3f4a44', lamps.map(([x, y]) => [x, 1.8, y, 0]));
  instances(scene, new THREE.SphereGeometry(.24, 12, 8), '#fff3c4', lamps.map(([x, y]) => [x, 3.75, y, 0]), false);
  instances(scene, new THREE.BoxGeometry(1.8, .12, .5), '#9a6b3f', benches.map(([x, y, t]) => [x, .48, y, t]));
  const back = new THREE.BoxGeometry(1.8, .45, .08);
  back.translate(0, 0, -.24);
  instances(scene, back, '#9a6b3f', benches.map(([x, y, t]) => [x, .82, y, t]));
  const legs = new THREE.BoxGeometry(1.6, .44, .34);
  instances(scene, legs, '#3f4a44', benches.map(([x, y, t]) => [x, .22, y, t]), false);
}

function flags(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 192, 37);
  ctx.fillStyle = '#d0021b'; ctx.fillRect(0, 37, 192, 38);
  ctx.fillStyle = '#009a44'; ctx.fillRect(0, 75, 192, 37);
  ctx.fillStyle = '#d0021b'; ctx.fillRect(0, 0, 52, 112);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const cloth = new THREE.MeshLambertMaterial({ map: texture, side: THREE.DoubleSide });
  for (const side of [-11, 11]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 9, 8), new THREE.MeshLambertMaterial({ color: '#d7dade' }));
    pole.position.set(GATE[0] + side, 4.5, GATE[1]);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), cloth);
    flag.position.set(GATE[0] + side + 1.25, 8.2, GATE[1]);
    scene.add(pole, flag);
  }
}

// Students strolling up and down the footpaths.
function walkers(scene, map, rand) {
  const routes = map.paths.filter(p => !p.road)
    .map(p => ({ pts: p.pts, lengths: p.pts.slice(1).map((q, i) => Math.hypot(q[0] - p.pts[i][0], q[1] - p.pts[i][1])) }))
    .map(r => ({ ...r, total: r.lengths.reduce((a, b) => a + b, 0) }))
    .filter(r => r.total > 22).sort((a, b) => b.total - a.total).slice(0, 26);
  const accents = ['#2456a6', '#7a2e4d', '#1f6b4a', '#8a6d1f', '#4a4a8a'];
  const people = routes.map((route, i) => {
    const mesh = student(i % 2 === 0, accents[i % accents.length]);
    scene.add(mesh);
    return { mesh, route, at: rand() * route.total, way: rand() < .5 ? -1 : 1, speed: 1 + rand() * .7 };
  });
  return (dt, time, player) => {
    for (const person of people) {
      const { route, mesh } = person;
      person.at += person.way * person.speed * dt;
      if (person.at < 0 || person.at > route.total) { person.way *= -1; person.at = Math.max(0, Math.min(route.total, person.at)); }
      let rest = person.at, i = 0;
      while (i < route.lengths.length - 1 && rest > route.lengths[i]) rest -= route.lengths[i++];
      const [ax, ay] = route.pts[i], [bx, by] = route.pts[i + 1], t = rest / (route.lengths[i] || 1);
      mesh.position.set(ax + (bx - ax) * t, 0, ay + (by - ay) * t);
      mesh.rotation.y = Math.atan2((bx - ax) * person.way, (by - ay) * person.way);
      mesh.userData.pose(time * person.speed * 4.5, .8);
      mesh.visible = Math.hypot(mesh.position.x - player.x, mesh.position.z - player.y) < 110;
    }
  };
}

export function addLife(scene, map, grid) {
  let seed = 41;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  cars(scene, map, rand);
  furniture(scene, map, grid);
  flags(scene);
  return walkers(scene, map, rand);
}
