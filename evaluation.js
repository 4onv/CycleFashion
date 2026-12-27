import assert from "node:assert/strict";
import { optimize } from "./solver.js";

// Deliberately no masks, edge contraction or cycle packing:
// assign each person one specific garment (or nothing), then trace ownership.
export function oracle(owners, items, ratings, min) {
  const selected = new Map(),
    donors = new Set(),
    loops = new Map();
  let score = [0, 0, 0],
    bySum = score,
    byFloor = score;
  function search(i) {
    if (i === owners.length) {
      for (const person of selected.keys()) {
        const path = [];
        let cursor = person;
        do {
          if (!selected.has(cursor) || path.length === 4) return;
          path.push(cursor);
          cursor = selected.get(cursor).owner;
        } while (cursor !== person);
      }
      const points = [...selected].map(([person, x]) => ratings[person][x.id]);
      if (points.length) {
        const next = [
          points.length,
          Math.min(...points),
          points.reduce((x, y) => x + y),
        ];
        if (better(next, score)) score = next;
        if (better([next[2], next[0], next[1]], [bySum[2], bySum[0], bySum[1]]))
          bySum = next;
        if (
          better(
            [next[1], next[0], next[2]],
            [byFloor[1], byFloor[0], byFloor[2]],
          )
        )
          byFloor = next;
        // A permutation containing exactly one cycle gives one conflict vertex.
        const start = [...selected.keys()].sort()[0],
          p = [];
        let cur = start;
        do {
          p.push(cur);
          cur = selected.get(cur).owner;
        } while (cur !== start);
        if (p.length === selected.size) loops.set(p.join(":"), p);
      }
      return;
    }
    search(i + 1);
    const who = owners[i];
    for (const item of items) {
      if (
        item.owner === who ||
        donors.has(item.owner) ||
        !(ratings[who][item.id] >= min[who])
      )
        continue;
      donors.add(item.owner);
      selected.set(who, item);
      search(i + 1);
      selected.delete(who);
      donors.delete(item.owner);
    }
  }
  search(0);
  const all = [...loops.values()];
  let conflicts = 0;
  for (let i = 0; i < all.length; i++)
    for (let j = 0; j < i; j++)
      if (all[i].some((x) => all[j].includes(x))) conflicts++;
  return { score, bySum, byFloor, conflicts, n: all.length };
}
const better = ([a, b, c], [x, y, z]) =>
  a > x || (a === x && (b > y || (b === y && c > z)));
export function compare() {
  let seed = 24680;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const totals = {
    rooms: 0,
    matchedExact: 0,
    matchedGreedy: 0,
    coverageWins: 0,
    floorWins: 0,
    pointsWins: 0,
    ties: 0,
    cycles: 0,
    conflicts: 0,
  };
  for (let t = 0; t < 180; t++) {
    const owners = Array.from({ length: 4 + (t % 3) }, (_, i) => "p" + i);
    const items = [],
      ratings = {},
      min = {};
    for (const owner of owners) {
      const n = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < n; i++) items.push({ id: items.length + 10, owner });
    }
    for (const owner of owners) {
      min[owner] = 1 + Math.floor(rand() * 4);
      ratings[owner] = {};
      for (const item of items)
        if (owner !== item.owner && rand() < 0.6)
          ratings[owner][item.id] = 1 + Math.floor(rand() * 5);
    }
    const {
      optimum: o,
      greedy: g,
      examined,
      conflicts,
    } = optimize(items, ratings, owners[0], min);
    const exact = oracle(owners, items, ratings, min);
    assert.deepEqual([o.count, o.floor, o.points], exact.score);
    assert.equal(examined, exact.n);
    assert.equal(conflicts, exact.conflicts);
    for (const result of [o, g]) {
      const seen = new Set(),
        scores = [];
      for (const ring of result.plan)
        ring.ids.forEach((id, i) => {
          const donor = items.find((x) => x.id === id).owner;
          assert(!seen.has(donor));
          seen.add(donor);
          const recipient =
            ring.owners[(i + ring.ids.length - 1) % ring.ids.length];
          assert(ratings[recipient][id] >= min[recipient]);
          scores.push(ratings[recipient][id]);
        });
      assert.deepEqual(
        [
          seen.size,
          scores.length ? Math.min(...scores) : 0,
          scores.reduce((x, y) => x + y, 0),
        ],
        [result.count, result.floor, result.points],
      );
    }
    totals.rooms++;
    totals.cycles += examined;
    totals.conflicts += conflicts;
    totals.matchedExact += o.count;
    totals.matchedGreedy += g.count;
    assert(!better([g.count, g.floor, g.points], exact.score));
    if (o.count > g.count) totals.coverageWins++;
    else if (o.floor > g.floor) totals.floorWins++;
    else if (o.points > g.points) totals.pointsWins++;
    else totals.ties++;
  }
  return totals;
}
