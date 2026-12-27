// This oracle assigns real items, without contracting owners, generating candidate
// cycles or sharing a scoring routine with the subset solver.
import { test } from "node:test";
import assert from "node:assert/strict";
import { optimize } from "./solver.js";

const score = ({ count, floor, points }) => [count, floor, points];
const better = ([a, b, c], [x, y, z]) =>
  a > x || (a === x && (b > y || (b === y && c > z)));
const signature = (xs) => xs.slice().sort().join("+");

function enumerate(names, stock, rating, floors) {
  let optimum = [0, 0, 0];
  const forced = new Map(),
    receive = new Map(),
    donors = new Set();
  const options = names.map((name) =>
    stock.filter((x) => name !== x.owner && rating[name][x.id] >= floors[name]),
  );
  function visit(i) {
    if (i < names.length) {
      visit(i + 1); // This person sits out.
      for (const piece of options[i]) {
        if (donors.has(piece.owner)) continue;
        donors.add(piece.owner);
        receive.set(names[i], piece);
        visit(i + 1);
        receive.delete(names[i]);
        donors.delete(piece.owner);
      }
      return;
    }
    if (!receive.size || [...donors].some((name) => !receive.has(name))) return;
    const unused = new Set(donors),
      groups = [];
    while (unused.size) {
      const first = unused.values().next().value,
        ids = [];
      let name = first;
      do {
        unused.delete(name);
        const x = receive.get(name);
        ids.push(x.id);
        name = x.owner;
      } while (name !== first);
      if (ids.length < 2 || ids.length > 4) return;
      groups.push(ids);
    }
    const votes = Array.from(receive, ([name, x]) => rating[name][x.id]);
    const result = [
      votes.length,
      Math.min(...votes),
      votes.reduce((a, b) => a + b),
    ];
    if (better(result, optimum)) optimum = result;
    for (const group of groups) {
      const rest = signature(
        groups.filter((g) => g !== group).map((g) => g.length),
      );
      // Every orientation is checked from the recipient's own offered item.
      for (let k = 0; k < group.length; k++) {
        const key = group.slice(k).concat(group.slice(0, k)).join(",");
        const prior = forced.get(key);
        if (!prior || better(result, prior.result))
          forced.set(key, { result, sizes: new Set([rest]) });
        else if (!better(prior.result, result)) prior.sizes.add(rest);
      }
    }
  }
  visit(0);
  return { optimum, forced };
}

test("every proposed hold has a feasible best continuation under individual floors and multiple listings", (t) => {
  let seed = 96126;
  function rand(n) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed * n) / 4294967296);
  }
  let views = 0,
    proposals = 0,
    excluded = 0,
    withRest = 0,
    ties = 0;
  for (let trial = 0; trial < 72; trial++) {
    const names = Array.from({ length: 4 + (trial % 3) }, (_, i) => "M" + i);
    let id = 700;
    const stock = names.flatMap((owner) =>
      Array.from({ length: 1 + rand(3) }, () => ({ owner, id: (id -= 3) })),
    );
    const rating = {},
      floors = {};
    for (const name of names) {
      floors[name] = trial % 7 === 0 ? 1 : 1 + rand(5);
      rating[name] = {};
      for (const x of stock)
        if (x.owner !== name && rand(10) < [4, 7, 9, 6][trial % 4])
          rating[name][x.id] = 1 + rand(5);
    }
    const { optimum, forced } = enumerate(names, stock, rating, floors);
    for (const viewer of names) {
      const result = optimize(stock, rating, viewer, floors);
      views++;
      assert.deepEqual(score(result.optimum), optimum);
      const selected = result.optimum.plan.find((r) =>
        r.owners.includes(viewer),
      );
      assert.equal(
        result.choices.filter((c) => c.recommended).length,
        Number(!!selected),
      );
      if (!selected && result.choices.length) excluded++;
      const byId = (id) => stock.find((x) => x.id === id);
      const offered = new Set();
      for (const c of result.choices) {
        proposals++;
        const owners = c.ids.map((id) => byId(id).owner);
        assert.equal(owners[0], viewer);
        assert.equal(new Set(owners).size, owners.length);
        assert(!offered.has(owners.join()));
        offered.add(owners.join());
        const expected = forced.get(c.ids.join());
        assert(expected);
        assert.deepEqual(score(c), expected.result);
        assert(expected.sizes.has(signature(c.otherSizes)));
        if (c.otherSizes.length) withRest++;
        if (c.recommended) assert.deepEqual(score(c), optimum);
        for (const [i, name] of owners.entries()) {
          const incoming = c.ids[(i + 1) % owners.length],
            owner = byId(incoming).owner;
          const scores = rating[name],
            value = scores[incoming];
          const same = stock.filter(
            (x) => x.owner === owner && scores[x.id] === value,
          );
          assert(!stock.some((x) => x.owner === owner && scores[x.id] > value));
          if (same.length > 1) ties++;
          assert.equal(incoming, Math.min(...same.map((x) => x.id)));
        }
      }
      // Project all feasible permutations to owner sequences. A correct
      // contraction may remove garment variants but no eligible route.
      const possible = new Set();
      for (const key of forced.keys()) {
        const names = key.split(",").map((id) => byId(+id).owner);
        if (names[0] === viewer) possible.add(names.join());
      }
      assert.deepEqual(offered, possible);
    }
  }
  assert(excluded && withRest && ties);
  t.diagnostic(JSON.stringify({ views, proposals, excluded, withRest, ties }));
});
