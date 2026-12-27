// Each density uses identical draws for wardrobe sizes, personal floors and all
// rating values. Only the visibility cutoff changes. No baseline tuning.
import assert from "node:assert/strict";
import { optimize } from "./solver.js";
import { oracle } from "./evaluation.js";

export const seeds = [3191, 9187, 18771, 57037];
function generator(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}
function synth(random, size, density, stress) {
  const people = Array.from({ length: size }, (_, i) => "m" + i),
    items = [],
    minimum = {},
    ratings = {};
  for (const owner of people) {
    const n = stress ? 3 : 1 + Math.floor(random() * 3);
    for (let j = 0; j < n; j++) items.push({ owner, id: 10 + items.length });
    minimum[owner] = stress ? 1 : 1 + Math.floor(random() * 4);
  }
  for (const who of people) {
    ratings[who] = {};
    for (const x of items)
      if (x.owner !== who) {
        const visibility = random(),
          value = 1 + Math.floor(random() * 5);
        if (visibility < density) ratings[who][x.id] = value;
      }
  }
  return { people, items, ratings, minimum };
}
export function sweep(density, perSeed = 60) {
  const r = {
    density,
    rooms: 0,
    empty: 0,
    exact: 0,
    direct: 0,
    coverageWins: 0,
    floorWins: 0,
    pointsWins: 0,
    sumFirst: 0,
    floorFirst: 0,
    lowerFloorThanGreedy: 0,
    lowerTotalThanGreedy: 0,
    pointsSacrificed: 0,
    conflicts: 0,
  };
  for (const seed of seeds) {
    const random = generator(seed);
    for (let i = 0; i < perSeed; i++) {
      const { people, items, ratings, minimum } = synth(
        random,
        4 + (i % 3),
        density,
        false,
      );
      const result = optimize(items, ratings, people[0], minimum);
      const { optimum: o, greedy: g } = result;
      const truth = oracle(people, items, ratings, minimum);
      assert.deepEqual([o.count, o.floor, o.points], truth.score);
      assert.equal(result.examined, truth.n);
      assert.equal(result.conflicts, truth.conflicts);
      assert(
        o.count >= g.count &&
          o.count >= truth.bySum[0] &&
          o.count >= truth.byFloor[0],
      );
      r.rooms++;
      if (!o.count) r.empty++;
      r.exact += o.count;
      r.direct += g.count;
      if (o.count > g.count) r.coverageWins++;
      else if (o.floor > g.floor) r.floorWins++;
      else if (o.points > g.points) r.pointsWins++;
      r.sumFirst += truth.bySum[0];
      r.floorFirst += truth.byFloor[0];
      if (o.floor < g.floor) r.lowerFloorThanGreedy++;
      if (o.points < g.points) r.lowerTotalThanGreedy++;
      r.pointsSacrificed += truth.bySum[2] - o.points;
      r.conflicts += truth.conflicts;
    }
  }
  return r;
}
export function stress(density) {
  const count = 40;
  const times = [],
    random = generator(19023);
  let loops = 0,
    overlap = 0,
    worstChoices = 0,
    lowCoverage = 12;
  for (let i = -5; i < count; i++) {
    const { people, items, ratings, minimum } = synth(
      random,
      12,
      density,
      true,
    );
    const t = performance.now();
    const result = optimize(items, ratings, people[0], minimum);
    const duration = performance.now() - t;
    const unique = new Set();
    for (const loop of result.optimum.plan) {
      for (const owner of loop.owners) {
        assert(!unique.has(owner));
        unique.add(owner);
      }
    }
    assert.equal(result.optimum.count, unique.size);
    assert(result.optimum.count >= result.greedy.count);
    if (density === 1) {
      assert.equal(result.examined, 3476);
      assert.equal(result.choices.length, 1111);
      assert.equal(result.optimum.count, 12);
    }
    if (i < 0) continue;
    times.push(duration);
    worstChoices = Math.max(worstChoices, result.choices.length);
    lowCoverage = Math.min(lowCoverage, result.optimum.count);
    loops += result.examined;
    overlap += result.conflicts;
  }
  times.sort((a, b) => a - b);
  return {
    density,
    count,
    lowCoverage,
    loopsPerRoom: loops / count,
    conflictsPerRoom: overlap / count,
    worstChoices,
    medianMs: +((times[19] + times[20]) / 2).toFixed(2),
    p95Ms: +times[37].toFixed(2),
  };
}
if (import.meta.main) {
  console.log(
    JSON.stringify(
      {
        seeds,
        results: [0.1, 0.25, 0.4, 0.6, 0.8, 1].map((d) => sweep(d)),
        stress: [0.1, 0.4, 0.7, 1].map((d) => stress(d)),
      },
      null,
      2,
    ),
  );
}
