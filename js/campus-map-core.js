// Geometry and route finding for the campus walking game. Units are metres, y grows southward.

export function inPolygon(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distanceToPolygon(x, y, pts) {
  if (inPolygon(x, y, pts)) return 0;
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

export function bounds(map, margin = 40) {
  const all = [...map.buildings, ...map.areas, ...map.paths].flatMap(item => item.pts);
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  return { minX: Math.min(...xs) - margin, minY: Math.min(...ys) - margin, maxX: Math.max(...xs) + margin, maxY: Math.max(...ys) + margin };
}

export function buildGrid(map, cell = 3) {
  const box = bounds(map);
  const cols = Math.ceil((box.maxX - box.minX) / cell), rows = Math.ceil((box.maxY - box.minY) / cell);
  const blocked = new Uint8Array(cols * rows);
  for (const { pts } of map.buildings) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    for (let r = Math.floor((Math.min(...ys) - box.minY) / cell); r <= (Math.max(...ys) - box.minY) / cell; r++)
      for (let c = Math.floor((Math.min(...xs) - box.minX) / cell); c <= (Math.max(...xs) - box.minX) / cell; c++)
        if (inPolygon(box.minX + (c + .5) * cell, box.minY + (r + .5) * cell, pts)) blocked[r * cols + c] = 1;
  }
  // Cells that touch a building cost more, so routes keep to the middle of walkways.
  const near = new Uint8Array(cols * rows);
  blocked.forEach((value, i) => {
    if (!value) return;
    for (const n of [i - 1, i + 1, i - cols, i + cols, i - cols - 1, i - cols + 1, i + cols - 1, i + cols + 1]) if (n >= 0 && n < near.length) near[n] = 1;
  });
  return { ...box, cell, cols, rows, blocked, near };
}

export function isBlocked(grid, x, y) {
  const c = Math.floor((x - grid.minX) / grid.cell), r = Math.floor((y - grid.minY) / grid.cell);
  return c < 0 || r < 0 || c >= grid.cols || r >= grid.rows || grid.blocked[r * grid.cols + c] === 1;
}

// Drops the zigzag: skips ahead to the furthest point with an open straight line.
function straighten(grid, path) {
  const open = ([ax, ay], [bx, by]) => {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let i = 0; i <= steps; i++) {
      const x = ax + ((bx - ax) * i) / steps, y = ay + ((by - ay) * i) / steps;
      const cell = Math.floor((y - grid.minY) / grid.cell) * grid.cols + Math.floor((x - grid.minX) / grid.cell);
      if (grid.blocked[cell] || grid.near[cell]) return false;
    }
    return true;
  };
  const result = path.slice(0, 1);
  for (let i = 0; i < path.length - 1;) {
    let next = path.length - 1;
    while (next > i + 1 && !open(path[i], path[next])) next--;
    result.push(path[next]);
    i = next;
  }
  return result;
}

// A* from a point to the first free cell that satisfies `arrived`; `aim` only steers the search.
export function findPath(grid, from, aim, arrived) {
  const { cols, rows, cell, minX, minY, blocked, near } = grid;
  const centre = i => [minX + (i % cols + .5) * cell, minY + (Math.floor(i / cols) + .5) * cell];
  const start = Math.floor((from[1] - minY) / cell) * cols + Math.floor((from[0] - minX) / cell);
  const cost = new Float32Array(cols * rows).fill(Infinity), prev = new Int32Array(cols * rows).fill(-1), done = new Uint8Array(cols * rows);
  const heap = [];
  const push = (i, f) => {
    let n = heap.push([f, i]) - 1;
    while (n) { const p = (n - 1) >> 1; if (heap[p][0] <= heap[n][0]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let n = 0; ;) {
        let m = 2 * n + 1;
        if (m >= heap.length) break;
        if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++;
        if (heap[n][0] <= heap[m][0]) break;
        [heap[n], heap[m]] = [heap[m], heap[n]]; n = m;
      }
    }
    return top[1];
  };
  cost[start] = 0; push(start, 0);
  while (heap.length) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    const [x, y] = centre(i);
    if (!blocked[i] && arrived(x, y)) {
      const path = [];
      for (let n = i; n !== -1; n = prev[n]) path.push(centre(n));
      return straighten(grid, path.reverse());
    }
    const c = i % cols, r = Math.floor(i / cols);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const n = nr * cols + nc;
      // No diagonal squeezing between two building corners.
      if (blocked[n] || (dc && dr && (blocked[r * cols + nc] || blocked[nr * cols + c]))) continue;
      const g = cost[i] + (dc && dr ? Math.SQRT2 : 1) * cell * (near[n] ? 2.5 : 1);
      if (g >= cost[n]) continue;
      cost[n] = g; prev[n] = i;
      const [nx, ny] = centre(n);
      push(n, g + Math.hypot(aim[0] - nx, aim[1] - ny));
    }
  }
  return [];
}

export const centroid = pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];

// Named destinations, one entry per name.
export function places(map) {
  const seen = new Map();
  for (const item of [...map.buildings, ...map.areas]) {
    if (item.ar && item.ar !== 'مواقف' && !seen.has(item.ar)) seen.set(item.ar, { ar: item.ar, en: item.en, pts: item.pts });
  }
  for (const p of map.points) if (!seen.has(p.ar)) seen.set(p.ar, { ar: p.ar, en: p.en, pts: [p.at, p.at, p.at] });
  return [...seen.values()].sort((a, b) => a.ar.localeCompare(b.ar, 'ar', { numeric: true }));
}

// Building challenge: the same seed gives everyone the same buildings, so times compare.
export function pickChallenge(list, seed, start, count = 5) {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = list.filter(p => distanceToPolygon(start[0], start[1], p.pts) > 60).sort((a, b) => a.en.localeCompare(b.en, 'en'));
  const goals = [];
  while (goals.length < count && pool.length) {
    const from = goals.length ? centroid(goals.at(-1).pts) : start;
    // Skip neighbours of the previous goal: finding them is no challenge.
    const far = pool.filter(p => distanceToPolygon(from[0], from[1], p.pts) > 40);
    const options = far.length ? far : pool;
    const goal = options[Math.floor(random() * options.length)];
    goals.push(goal);
    pool.splice(pool.indexOf(goal), 1);
  }
  return goals;
}

export function parseChallenge(search) {
  const params = new URLSearchParams(search);
  const whole = (name, max) => {
    const value = Number(params.get(name));
    return Number.isInteger(value) && value >= 1 && value <= max ? value : null;
  };
  const seed = whole('c', 999999);
  return { wanted: params.has('challenge') || seed !== null, seed, rival: seed === null ? null : whole('t', 36000) };
}

export const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
