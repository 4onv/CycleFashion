// Contract each recipient→owner pair to the recipient's favorite eligible item.
// This is lossless when a member can enter only one circle per round.
// Every rating applies independently of the item its recipient gives up.
export function optimize(listings, ratings, viewer, minimum = {}) {
  const items = [...new Set(listings.map((x) => x.owner))].map((owner) => ({
    owner,
  }));
  if (new Set(listings.map((x) => x.id)).size !== listings.length)
    throw Error("Duplicate item");
  const edge = items.map(({ owner }) =>
    items.map(({ owner: donor }) => {
      if (owner === donor) return null;
      let best = null;
      for (const item of listings) {
        if (item.owner !== donor) continue;
        const w = ratings[owner]?.[item.id];
        if (!Number.isInteger(w) || w < (minimum[owner] ?? 1) || w > 5 || w < 1)
          continue;
        if (!best || w > best.w || (w === best.w && item.id < best.id))
          best = { id: item.id, w };
      }
      return best;
    }),
  );
  const n = items.length;
  if (n > 12) throw RangeError("Room limit");
  const all = (1 << n) - 1,
    rings = [];
  const incident = items.map(() => []);
  function walk(path, mask, weights) {
    const last = path.at(-1);
    for (let j = path[0]; j < n; j++) {
      const w = edge[last][j]?.w;
      if (!w) continue;
      if (j === path[0] && path.length >= 2) {
        const scores = [...weights, w];
        const ring = {
          mask,
          ids: path.map(
            (i, k) => edge[path[(k + path.length - 1) % path.length]][i].id,
          ),
          owners: path.map((i) => items[i].owner),
          floor: Math.min(...scores),
          points: scores.reduce((a, b) => a + b, 0),
        };
        rings.push(ring);
        incident[j].push(ring);
      } else if (path.length < 4 && !(mask & (1 << j)))
        walk([...path, j], mask | (1 << j), [...weights, w]);
    }
  }
  items.forEach((_, i) => walk([i], 1 << i, []));
  // First maximize coverage, then find the highest floor preserving it,
  // then maximize total utility. Retain the frontier for forced alternatives.
  const empty = { count: 0, points: 0, plan: [] };
  const layers = [1, 2, 3, 4, 5].map((floor) => {
    const memo = new Map([[0, empty]]);
    function solve(mask) {
      if (memo.has(mask)) return memo.get(mask);
      const bit = mask & -mask;
      let best = solve(mask ^ bit);
      for (const r of incident[31 - Math.clz32(bit)]) {
        if (r.floor < floor || (r.mask & mask) !== r.mask) continue;
        const rest = solve(mask ^ r.mask),
          count = rest.count + r.ids.length,
          points = rest.points + r.points;
        if (
          count > best.count ||
          (count === best.count && points > best.points)
        )
          best = { count, points, plan: [r, ...rest.plan] };
      }
      memo.set(mask, best);
      return best;
    }
    return solve;
  });
  function best(mask, max = 5) {
    const count = layers[0](mask).count;
    if (!count) return { ...empty, floor: 0 };
    for (let f = max; f > 0; f--) {
      const solution = layers[f - 1](mask);
      if (solution.count === count) return { ...solution, floor: f };
    }
  }
  const optimum = best(all);
  // Count edges in the implicit conflict graph without constructing O(R²) pairs.
  const subset = new Uint32Array(all + 1);
  for (const r of rings) subset[r.mask]++;
  for (let b = 1; b <= all; b <<= 1)
    for (let mask = b; mask <= all; mask++)
      if (mask & b) subset[mask] += subset[mask ^ b];
  let conflicts = 0;
  for (const r of rings) {
    r.degree = rings.length - 1 - subset[all ^ r.mask];
    conflicts += r.degree;
  }
  const greedy = { count: 0, points: 0, floor: 0, plan: [] };
  let used = 0;
  // Local baseline: direct first, then stronger weakest rating and sum.
  for (const r of [...rings].sort(
    (a, b) =>
      a.ids.length - b.ids.length || b.floor - a.floor || b.points - a.points,
  )) {
    if (used & r.mask) continue;
    used |= r.mask;
    greedy.plan.push(r);
    greedy.count += r.ids.length;
    greedy.points += r.points;
    greedy.floor = Math.min(greedy.floor || 5, r.floor);
  }

  const choices = rings
    .filter((r) => r.owners.includes(viewer))
    .map((r) => {
      const other = best(all ^ r.mask, r.floor);
      const i = r.owners.indexOf(viewer);
      const ids = r.ids.slice(i).concat(r.ids.slice(0, i));
      return {
        ids,
        blocked: r.degree,
        otherSizes: other.plan.map((loop) => loop.ids.length),
        recommended: optimum.plan.includes(r),
        count: other.count + ids.length,
        points: r.points + other.points,
        floor: other.floor || r.floor,
      };
    })
    .sort(
      (a, b) =>
        Number(b.recommended) - Number(a.recommended) ||
        b.count - a.count ||
        b.floor - a.floor ||
        b.points - a.points ||
        a.ids.length - b.ids.length,
    );
  return {
    optimum,
    choices,
    examined: rings.length,
    conflicts: conflicts / 2,
    greedy,
  };
}
