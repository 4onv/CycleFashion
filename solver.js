// Exact set packing for at most twelve active offers. One per member.
// Edges run from recipient to donor. Canonical start removes rotations.
export function optimize(items, ratings, viewer) {
  const n = items.length;
  if (n > 12) throw RangeError("Room limit");
  const all = (1 << n) - 1,
    rings = [];
  const incident = items.map(() => []);
  function walk(path, mask, weights) {
    const last = items[path.at(-1)];
    for (let j = path[0]; j < n; j++) {
      const w = ratings[last.owner]?.[items[j].id];
      if (!w) continue;
      if (j === path[0] && path.length >= 2) {
        const scores = [...weights, w];
        const ring = {
          mask,
          ids: path.map((i) => items[i].id),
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
  const mine = items.find((x) => x.owner === viewer);
  const choices = rings
    .filter((r) => r.ids.includes(mine?.id))
    .map((r) => {
      const other = best(all ^ r.mask, r.floor);
      const i = r.ids.indexOf(mine.id);
      const ids = r.ids.slice(i).concat(r.ids.slice(0, i));
      return {
        ids,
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
  return { optimum, choices, examined: rings.length };
}
