import { bounds, buildGrid, centroid, distanceToPolygon, findPath, isBlocked, places } from './campus-map-core.js';

const $ = id => document.getElementById(id);
const canvas = $('campusCanvas'), ctx = canvas.getContext('2d');
const SPEED = 14, ARRIVE = 7;
const keys = new Set();
let map, grid, view, list, player, target = null, route = [], autoWalk = false, overview = false, last = 0, routeAge = 0, facing = 0, step = 0;

const arrivedAt = place => (x, y) => distanceToPolygon(x, y, place.pts) <= ARRIVE;

function updateRoute() {
  routeAge = 0;
  route = target ? findPath(grid, [player.x, player.y], centroid(target.pts), arrivedAt(target)) : [];
}

function choose(place, walk) {
  target = place; autoWalk = Boolean(place) && walk;
  $('campusPlace').value = place ? String(list.indexOf(place)) : '';
  updateRoute();
}

function move(dt) {
  let dx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0), dy = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
  if (dx || dy) autoWalk = false;
  else if (autoWalk) {
    while (route.length && Math.hypot(route[0][0] - player.x, route[0][1] - player.y) < 1) route.shift();
    if (route.length) { dx = route[0][0] - player.x; dy = route[0][1] - player.y; }
    else autoWalk = false;
  }
  const len = Math.hypot(dx, dy);
  if (!len) return;
  const d = Math.min(SPEED * (keys.has('run') ? 2 : 1) * dt, autoWalk ? len : Infinity);
  const nx = player.x + (dx / len) * d, ny = player.y + (dy / len) * d;
  // Try each axis on its own so the student slides along walls.
  if (!isBlocked(grid, nx, player.y)) player.x = nx;
  if (!isBlocked(grid, player.x, ny)) player.y = ny;
  facing = Math.atan2(dy, dx); step += d;
}

function shape(pts, close = true) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

function camera(w, h) {
  if (!overview) return { scale: 4, cx: player.x, cy: player.y };
  return { scale: Math.min(w / (view.maxX - view.minX), h / (view.maxY - view.minY)), cx: (view.minX + view.maxX) / 2, cy: (view.minY + view.maxY) / 2 };
}

function draw() {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  const { scale, cx, cy } = camera(w, h);
  const screen = ([x, y]) => [(x - cx) * scale + w / 2, (y - cy) * scale + h / 2];

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#e8dfc8'; ctx.fillRect(0, 0, w, h);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (w / 2 - cx * scale), dpr * (h / 2 - cy * scale));
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const p of map.paths) { shape(p.pts, false); ctx.strokeStyle = p.road ? '#b9b3a4' : '#f7f2e4'; ctx.lineWidth = p.road ? 7 : 3; ctx.stroke(); }
  for (const a of map.areas) { shape(a.pts); ctx.fillStyle = a.kind === 'parking' || a.kind === 'bus_station' ? '#cbc7ba' : '#b9d6b0'; ctx.fill(); }
  for (const b of map.buildings) {
    shape(b.pts);
    ctx.fillStyle = target && b.ar === target.ar ? '#f0b429' : b.ar ? '#2f7d5b' : '#9db5a8';
    ctx.fill(); ctx.strokeStyle = '#1d4d39'; ctx.lineWidth = .8; ctx.stroke();
  }
  if (route.length) { shape([[player.x, player.y], ...route], false); ctx.strokeStyle = '#e0662f'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]); }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = '700 12px Tajawal, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3;
  const taken = [];
  const english = document.documentElement.lang === 'en';
  for (const place of target ? [target, ...list] : list) {
    const [x, y] = screen(centroid(place.pts)), label = english ? place.en : place.ar;
    const half = ctx.measureText(label).width / 2;
    if (x + half < 0 || x - half > w || y < 0 || y > h || taken.some(t => Math.abs(t.y - y) < 14 && Math.abs(t.x - x) < t.half + half)) continue;
    taken.push({ x, y, half });
    ctx.strokeStyle = '#fff'; ctx.strokeText(label, x, y); ctx.fillStyle = '#10251c'; ctx.fillText(label, x, y);
  }

  // The student: body, head with a cap, and two feet that alternate while walking.
  const [px, py] = screen([player.x, player.y]);
  ctx.save(); ctx.translate(px, py);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(0, 9, 9, 4, 0, 0, 7); ctx.fill();
  ctx.rotate(facing);
  const swing = Math.sin(step * 1.5) * 4;
  ctx.fillStyle = '#3b2f2f'; ctx.fillRect(swing - 2, -7, 6, 4); ctx.fillRect(-swing - 2, 3, 6, 4);
  ctx.fillStyle = '#2456a6'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#d9a066'; ctx.beginPath(); ctx.arc(1, 0, 5.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 7); ctx.fill();
  ctx.restore();
}

function status() {
  const english = document.documentElement.lang === 'en';
  let text;
  if (target) {
    const metres = route.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - route[i][0], p[1] - route[i][1]), 0);
    if (arrivedAt(target)(player.x, player.y)) text = english ? `You reached ${target.en} ✅` : `وصلت: ${target.ar} ✅`;
    else if (route.length) text = english ? `${target.en}: about ${Math.round(metres)} m. Follow the orange line.` : `${target.ar}: باقي تقريبًا ${Math.round(metres)} متر. اتبع الخط البرتقالي.`;
    else text = english ? `No walking route found to ${target.en}.` : `ما لقيت طريق إلى ${target.ar}.`;
  } else {
    const near = list.find(p => distanceToPolygon(player.x, player.y, p.pts) <= ARRIVE);
    text = near ? (english ? `You are next to ${near.en}` : `أنت جنب ${near.ar}`) : (english ? 'Walk around, or choose a destination.' : 'امشِ بحرية، أو اختر وجهتك.');
  }
  if ($('campusStatus').textContent !== text) $('campusStatus').textContent = text;
}

function frame(now) {
  const dt = Math.min((now - last) / 1000 || 0, .05);
  last = now; routeAge += dt;
  move(dt);
  if (target && routeAge > .5) updateRoute();
  draw(); status();
  requestAnimationFrame(frame);
}

const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (KEYS[e.code] && !/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) { keys.add(KEYS[e.code]); e.preventDefault(); } });
addEventListener('keyup', e => keys.delete(KEYS[e.code]));
addEventListener('blur', () => keys.clear());
for (const button of document.querySelectorAll('[data-move]')) {
  button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); keys.add(button.dataset.move); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => keys.delete(button.dataset.move));
  button.addEventListener('contextmenu', e => e.preventDefault());
}

async function start() {
  try {
    const response = await fetch('data/campus-map.json');
    if (!response.ok) throw new Error(String(response.status));
    map = await response.json();
  } catch {
    $('campusStatus').textContent = 'تعذر تحميل الخريطة. حدّث الصفحة.';
    return;
  }
  grid = buildGrid(map); view = bounds({ buildings: map.buildings, areas: [], paths: [] }, 25); list = places(map);
  // Start beside the bus parking, where most students arrive.
  const gate = list.find(p => p.en === 'Bus Parking') || list[0];
  const [sx, sy] = findPath(grid, centroid(gate.pts), centroid(gate.pts), () => true)[0];
  player = { x: sx, y: sy };
  $('campusPlace').append(...list.map((p, i) => new Option(document.documentElement.lang === 'en' ? p.en : p.ar, String(i))));
  $('campusPlace').addEventListener('change', e => { choose(e.target.value === '' ? null : list[Number(e.target.value)], false); e.target.blur(); });
  $('campusWalk').addEventListener('click', () => { if (target) { updateRoute(); autoWalk = true; overview = false; } else $('campusPlace').focus(); });
  $('campusOverview').addEventListener('click', e => { overview = !overview; e.currentTarget.setAttribute('aria-pressed', String(overview)); });
  // Tapping a named building in the overview or nearby makes it the destination.
  canvas.addEventListener('click', e => {
    const rect = canvas.getBoundingClientRect(), w = rect.width, h = rect.height;
    const { scale, cx, cy } = camera(w, h);
    const x = (e.clientX - rect.left - w / 2) / scale + cx, y = (e.clientY - rect.top - h / 2) / scale + cy;
    const hit = list.find(p => distanceToPolygon(x, y, p.pts) <= 3);
    if (hit) choose(hit, false);
  });
  window.campusGame = { get player() { return player; }, get route() { return route; } };
  requestAnimationFrame(frame);
}

start();
