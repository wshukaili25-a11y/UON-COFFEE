import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGrid, centroid, distanceToPolygon, findPath, formatTime, inPolygon, isBlocked, parseChallenge, pickChallenge, places } from '../js/campus-map-core.js';

const map = JSON.parse(readFileSync(new URL('../data/campus-map.json', import.meta.url), 'utf8'));

test('route goes around a wall instead of through it', () => {
  const wall = { buildings: [{ pts: [[0, -30], [6, -30], [6, 30], [0, 30]] }], areas: [], points: [], paths: [{ pts: [[-30, 0], [40, 0]] }] };
  const grid = buildGrid(wall);
  const path = findPath(grid, [-12, 0], [20, 0], (x, y) => Math.hypot(x - 20, y) < 4);
  assert.ok(path.length > 0);
  assert.ok(path.every(([x, y]) => !inPolygon(x, y, wall.buildings[0].pts)));
});

test('every named place on the real map can be walked to from the bus parking', () => {
  const grid = buildGrid(map);
  const list = places(map);
  const gate = list.find(p => p.en === 'Bus Parking');
  const [start] = findPath(grid, centroid(gate.pts), centroid(gate.pts), () => true);
  assert.equal(isBlocked(grid, ...start), false);
  const unreachable = list.filter(p => !findPath(grid, start, centroid(p.pts), (x, y) => distanceToPolygon(x, y, p.pts) <= 7).length);
  assert.deepEqual(unreachable.map(p => p.en), []);
  assert.ok(list.length > 30);
});

test('a challenge seed gives everyone the same five reachable buildings', () => {
  const list = places(map), start = [0, 0];
  for (const seed of [1, 42, 999999]) {
    const goals = pickChallenge(list, seed, start);
    assert.equal(new Set(goals.map(p => p.en)).size, 5);
    assert.deepEqual(pickChallenge([...list].reverse(), seed, start).map(p => p.en), goals.map(p => p.en));
    assert.ok(goals.every(p => distanceToPolygon(0, 0, p.pts) > 60));
  }
  assert.notDeepEqual(pickChallenge(list, 1, start), pickChallenge(list, 2, start));
});

test('challenge links accept only sensible numbers', () => {
  assert.deepEqual(parseChallenge('?c=42&t=133'), { wanted: true, seed: 42, rival: 133 });
  assert.deepEqual(parseChallenge('?challenge'), { wanted: true, seed: null, rival: null });
  assert.deepEqual(parseChallenge('?c=<x>&t=5'), { wanted: false, seed: null, rival: null });
  assert.equal(formatTime(133), '2:13');
});
