import { optimize } from "./solver.js";
const items = Array.from({ length: 12 }, (_, id) => ({
  id,
  owner: String(id),
}));
const ratings = Object.fromEntries(
  items.map(({ id }) => [
    id,
    Object.fromEntries(items.map((x) => [x.id, 1 + ((id * 7 + x.id) % 5)])),
  ]),
);
const times = [];
for (let i = 0; i < 35; i++) {
  const start = performance.now();
  const result = optimize(items, ratings, "0");
  if (i >= 5) times.push(performance.now() - start);
  if (!i)
    console.log("Cycles", result.examined, "choices", result.choices.length);
}
times.sort((a, b) => a - b);
console.log(
  "30 warm solves, ms: median",
  ((times[14] + times[15]) / 2).toFixed(2),
  "p95",
  times[28].toFixed(2),
);

import { compare } from "./evaluation.js";
console.log(compare());
