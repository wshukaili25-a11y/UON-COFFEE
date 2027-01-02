import { THREE, GATE, buildCampus, ribbon, student } from './campus-scene.js';
import { addLife } from './campus-life.js';
import { bounds, buildGrid, centroid, distanceToPolygon, findPath, formatTime, isBlocked, parseChallenge, places } from './campus-map-core.js';
import { elapsed, hideCard, intro, newChallenge, result } from './campus-challenge.js';

const $ = id => document.getElementById(id);
const canvas = $('campusCanvas'), mini = $('campusMini'), ctx = mini.getContext('2d');
const WALK = 4.5, RUN = 11, AUTO = 8, TURN = 2.4, ARRIVE = 7;
const keys = new Set();
let map, grid, view, list, renderer, scene, camera, sun, avatar, routeMesh;
let target = null, route = [], autoWalk = false, expanded = false, routeAge = 0, last = 0;
let labels = [], phase = 0, stride = 0, heading = Math.PI, orbit = 0, pitch = .32, dragging = null;
const player = { x: 0, y: 0 };
let female = false, live = () => {}, clock = 0;
// Building challenge: find the named buildings without the guide line.
let hunt = null, note = null, running = false;

const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };

const arrivedAt = place => (x, y) => distanceToPolygon(x, y, place.pts) <= ARRIVE;
const english = () => document.documentElement.lang === 'en';
const clearance = (x, y) => map.buildings.reduce((best, b) => (b.kind === 'roof' ? best : Math.min(best, distanceToPolygon(x, y, b.pts))), Infinity);

function updateRoute() {
  routeAge = 0;
  const path = target ? findPath(grid, [player.x, player.y], centroid(target.pts), (x, y) => distanceToPolygon(x, y, target.pts) <= ARRIVE - 2) : [];
  // The first point is the cell the student is already standing in.
  route = path.length > 1 ? path.slice(1) : path;
  if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; }
  if (route.length) {
    routeMesh = ribbon([[player.x, player.y], ...route], .5, .14, new THREE.MeshBasicMaterial({ color: '#ff7a1a', side: THREE.DoubleSide }));
    scene.add(routeMesh);
  }
}

function choose(place) {
  target = place; autoWalk = false;
  $('campusPlace').value = place ? String(list.indexOf(place)) : '';
  updateRoute();
}

// Heading is the angle around the up axis: forward is (sin h, cos h) in map (x, y).
function move(dt) {
  const turn = (keys.has('left') ? 1 : 0) - (keys.has('right') ? 1 : 0);
  let forward = (keys.has('up') ? 1 : 0) - (keys.has('down') ? .6 : 0);
  if (turn || forward) autoWalk = false;
  heading += turn * TURN * dt;
  let speed = running || keys.has('run') ? RUN : WALK;
  if (autoWalk) {
    while (route.length && Math.hypot(route[0][0] - player.x, route[0][1] - player.y) < 1.2) route.shift();
    if (!route.length) {
      autoWalk = false;
      const [x, y] = centroid(target.pts);
      heading = Math.atan2(x - player.x, y - player.y);
    }
    else {
      const wanted = Math.atan2(route[0][0] - player.x, route[0][1] - player.y);
      const difference = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
      heading += difference * Math.min(1, dt * 6);
      const step = Math.min(AUTO * dt, Math.hypot(route[0][0] - player.x, route[0][1] - player.y));
      player.x += Math.sin(wanted) * step; player.y += Math.cos(wanted) * step;
      forward = 1; speed = AUTO;
    }
  } else if (forward) {
    const step = forward * speed * dt, now = clearance(player.x, player.y);
    // Try each axis on its own so the student slides along walls.
    for (const [dx, dy] of [[Math.sin(heading) * step, 0], [0, Math.cos(heading) * step]]) {
      const after = clearance(player.x + dx, player.y + dy);
      if (after >= .5 || after > now) { player.x += dx; player.y += dy; }
    }
  }
  const moving = forward !== 0;
  stride += ((moving ? (speed > WALK ? 1.25 : 1) : 0) - stride) * Math.min(1, dt * 10);
  if (moving) { phase += dt * speed * 1.9; if (!dragging) orbit *= Math.exp(-dt * 2); }
}

function place() {
  avatar.position.set(player.x, Math.abs(Math.sin(phase)) * .05 * stride, player.y);
  avatar.rotation.y = heading;
  avatar.userData.pose(phase, stride);
  const reach = 8.5 * Math.cos(pitch), height = 1.6 + 8.5 * Math.sin(pitch);
  // How far back the camera can sit at an angle before a wall comes between.
  const room = a => {
    for (let d = 1; d <= reach; d += .5) if (clearance(player.x - Math.sin(a) * d, player.y - Math.cos(a) * d) < 2.1) return Math.max(1.2, d - .7);
    return reach;
  };
  // Swing to the side when a wall is right behind the student.
  let angle = heading + orbit, distance = room(angle);
  for (const side of [.5, -.5, 1, -1, 1.6, -1.6]) {
    if (distance >= reach * .7) break;
    const other = room(heading + orbit + side);
    if (other > distance) { angle = heading + orbit + side; distance = other; }
  }
  camera.position.lerp(new THREE.Vector3(player.x - Math.sin(angle) * distance, height + (reach - distance) * .35, player.y - Math.cos(angle) * distance), .18);
  camera.lookAt(player.x, 1.7, player.y);
  // A sign right beside the student would fill the screen.
  for (const label of labels) label.visible = Math.hypot(label.position.x - player.x, label.position.z - player.y) > 22;
  sun.position.set(player.x + 40, 70, player.y + 25);
  sun.target.position.set(player.x, 0, player.y);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width === Math.round(w * ratio) && canvas.height === Math.round(h * ratio)) return;
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// The corner map shows the surroundings; tapped, it grows to the whole campus.
function miniView() {
  const w = mini.clientWidth, h = mini.clientHeight;
  if (!expanded) return { w, h, scale: 1.1, cx: player.x, cy: player.y };
  return { w, h, scale: Math.min(w / (view.maxX - view.minX), h / (view.maxY - view.minY)), cx: (view.minX + view.maxX) / 2, cy: (view.minY + view.maxY) / 2 };
}

function drawMini() {
  const { w, h, scale, cx, cy } = miniView(), dpr = window.devicePixelRatio || 1;
  if (mini.width !== Math.round(w * dpr) || mini.height !== Math.round(h * dpr)) { mini.width = Math.round(w * dpr); mini.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#efe6cf'; ctx.fillRect(0, 0, w, h);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (w / 2 - cx * scale), dpr * (h / 2 - cy * scale));
  const shape = (pts, close) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (close) ctx.closePath(); };
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const p of map.paths) { shape(p.pts); ctx.strokeStyle = p.road ? '#b3ad9e' : '#fff'; ctx.lineWidth = p.road ? 7 : 3; ctx.stroke(); }
  for (const b of map.buildings) { shape(b.pts, true); ctx.fillStyle = target && b.ar === target.ar ? '#f0a020' : b.ar ? '#2f7d5b' : '#9db5a8'; ctx.fill(); }
  if (route.length) { shape([[player.x, player.y], ...route]); ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3 / scale; ctx.stroke(); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate((player.x - cx) * scale + w / 2, (player.y - cy) * scale + h / 2);
  ctx.rotate(-heading);
  ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(6, -6); ctx.lineTo(-6, -6); ctx.closePath();
  ctx.fillStyle = '#d5232b'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
}

// Everyone starts just outside the entrance gate, facing into the campus.
function toGate() {
  [player.x, player.y] = [GATE[0], GATE[1] - 24];
  heading = 0; orbit = 0; autoWalk = false; keys.clear();
  camera.position.set(player.x, 4, player.y - 8);
}

function lock(on) {
  $('campusPlace').disabled = on;
  $('campusHunt').setAttribute('aria-pressed', String(on));
  $('campusHunt').textContent = on ? (english() ? '✖ Stop' : '✖ أوقف التحدي') : (english() ? '🎯 Building challenge' : '🎯 تحدي المباني');
  $('campusWalk').textContent = on ? (english() ? '💡 Hint (+30s)' : '💡 تلميح (+30ث)') : (english() ? 'Take me there' : 'ودّني هناك');
}

function begin(seed, rival) {
  hideCard(); toGate(); choose(null); note = null;
  hunt = newChallenge(list, seed, rival, [player.x, player.y]);
  lock(true);
}

function stop() {
  hunt = null; note = null; choose(null); lock(false);
}

function checkHunt() {
  if (!hunt || distanceToPolygon(player.x, player.y, hunt.goals[hunt.index].pts) > ARRIVE) return;
  const found = hunt.goals[hunt.index];
  hunt.index++; hunt.hinted = false;
  if (hunt.index === hunt.goals.length) {
    const run = { seed: hunt.seed, rival: hunt.rival, hints: hunt.hints, time: Math.max(1, Math.round(elapsed(hunt))) };
    stop();
    result(run, begin);
    return;
  }
  note = { until: clock + 2.5, text: english() ? `Found ${found.en} ✅` : `لقيت ${found.ar} ✅` };
  choose(null);
}

function wear(isFemale) {
  female = isFemale;
  if (avatar) scene.remove(avatar);
  avatar = student(female);
  scene.add(avatar);
  store('uon-campus-look', female ? 'female' : 'male');
  for (const button of document.querySelectorAll('[data-look]')) button.setAttribute('aria-pressed', String((button.dataset.look === 'female') === female));
}

function status() {
  let text;
  if (note && clock < note.until) text = note.text;
  else if (hunt) {
    const goal = hunt.goals[hunt.index], count = `${hunt.index + 1}/${hunt.goals.length}`, time = formatTime(elapsed(hunt));
    text = english() ? `${count} Find: ${goal.en} · ${time}` : `${count} دوّر على: ${goal.ar} · ${time}`;
  } else if (target) {
    const from = [[player.x, player.y], ...route];
    const metres = route.reduce((sum, p, i) => sum + Math.hypot(p[0] - from[i][0], p[1] - from[i][1]), 0);
    if (arrivedAt(target)(player.x, player.y)) text = english() ? `You reached ${target.en} ✅` : `وصلت: ${target.ar} ✅`;
    else if (route.length) text = english() ? `${target.en}: about ${Math.round(metres)} m. Follow the orange line.` : `${target.ar}: باقي تقريبًا ${Math.round(metres)} متر. اتبع الخط البرتقالي.`;
    else text = english() ? `No walking route found to ${target.en}.` : `ما لقيت طريق إلى ${target.ar}.`;
  } else {
    const near = list.find(p => distanceToPolygon(player.x, player.y, p.pts) <= ARRIVE);
    text = near ? (english() ? `You are next to ${near.en}` : `أنت جنب ${near.ar}`) : (english() ? 'Walk around, or choose a destination.' : 'امشِ بحرية، أو اختر وجهتك.');
  }
  if ($('campusStatus').textContent !== text) $('campusStatus').textContent = text;
}

function frame(now) {
  const dt = Math.min((now - last) / 1000 || 0, .05);
  last = now; routeAge += dt; clock += dt;
  move(dt);
  if (target && routeAge > .6) updateRoute();
  live(dt, clock, player);
  checkHunt();
  resize(); place();
  renderer.render(scene, camera);
  drawMini(); status();
  requestAnimationFrame(frame);
}

const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'run', ShiftRight: 'run' };

function controls() {
  addEventListener('keydown', e => { if (e.code === 'KeyC' && !e.repeat) wear(!female); if (KEYS[e.code] && !/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) { keys.add(KEYS[e.code]); e.preventDefault(); } });
  addEventListener('keyup', e => keys.delete(KEYS[e.code]));
  addEventListener('blur', () => keys.clear());
  for (const button of document.querySelectorAll('[data-move]')) {
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); keys.add(button.dataset.move); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => keys.delete(button.dataset.move));
    button.addEventListener('contextmenu', e => e.preventDefault());
  }
  // Drag the scene to look around.
  canvas.addEventListener('pointerdown', e => { dragging = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    orbit -= (e.clientX - dragging[0]) * .006;
    pitch = Math.max(.08, Math.min(1.25, pitch + (e.clientY - dragging[1]) * .004));
    dragging = [e.clientX, e.clientY];
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { dragging = null; });
  const expand = on => { expanded = on; mini.classList.toggle('is-open', on); $('campusOverview').setAttribute('aria-pressed', String(on)); };
  $('campusOverview').addEventListener('click', () => expand(!expanded));
  mini.addEventListener('click', e => {
    if (!expanded) { expand(true); return; }
    const rect = mini.getBoundingClientRect(), { w, h, scale, cx, cy } = miniView();
    const x = (e.clientX - rect.left - w / 2) / scale + cx, y = (e.clientY - rect.top - h / 2) / scale + cy;
    const hit = list.find(p => distanceToPolygon(x, y, p.pts) <= 4);
    if (hit && !hunt) choose(hit);
    expand(false);
  });
  $('campusPlace').addEventListener('change', e => { choose(e.target.value === '' ? null : list[Number(e.target.value)]); e.target.blur(); });
  $('campusWalk').addEventListener('click', e => {
    e.currentTarget.blur();
    // During the challenge this button is the hint: it walks there for a time penalty.
    if (hunt) {
      if (!hunt.hinted) { hunt.hinted = true; hunt.hints++; }
      choose(hunt.goals[hunt.index]);
    }
    if (target) { updateRoute(); autoWalk = true; orbit = 0; expand(false); } else $('campusPlace').focus();
  });
  $('campusHunt').addEventListener('click', e => { e.currentTarget.blur(); if (hunt) stop(); else intro(begin); });
  $('campusRun').addEventListener('click', e => { running = !running; e.currentTarget.setAttribute('aria-pressed', String(running)); });
  for (const button of document.querySelectorAll('[data-look]')) button.addEventListener('click', () => { button.blur(); wear(button.dataset.look === 'female'); });
}

async function start() {
  try {
    const response = await fetch('data/campus-map.json');
    if (!response.ok) throw new Error(String(response.status));
    map = await response.json();
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    $('campusStatus').textContent = 'تعذر تشغيل الخريطة ثلاثية الأبعاد. حدّث الصفحة أو جرّب متصفحًا أحدث.';
    return;
  }
  grid = buildGrid(map); view = bounds({ buildings: map.buildings, areas: [], paths: [] }, 25); list = places(map);
  await document.fonts.load('700 44px Readex Pro').catch(() => {});

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#a9d3f0');
  scene.fog = new THREE.Fog('#c9dcea', 260, 1300);
  camera = new THREE.PerspectiveCamera(58, 1, .1, 2500);
  scene.add(new THREE.HemisphereLight('#dcecff', '#a58b66', 1.5));
  sun = new THREE.DirectionalLight('#fff2d6', 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 200 });
  sun.shadow.bias = -.0005;
  scene.add(sun, sun.target);
  labels = buildCampus(scene, map, grid);
  live = addLife(scene, map, grid);
  wear(read('uon-campus-look') === 'female');

  toGate();

  $('campusPlace').append(...list.map((p, i) => new Option(english() ? p.en : p.ar, String(i))));
  controls();
  window.campusGame = { player, get avatar() { return avatar; }, get route() { return route; }, get camera() { return camera; } };
  if (parseChallenge(location.search).wanted) intro(begin, location.search);
  requestAnimationFrame(frame);
}

start();
