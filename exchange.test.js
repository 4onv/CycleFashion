import test from "node:test";
import assert from "node:assert/strict";
import { optimize } from "./solver.js";
import { exchange } from "./exchange.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const items = (n) =>
  Array.from({ length: n }, (_, id) => ({ id, owner: "m" + id }));
const score = (x) => [x.count, x.floor, x.points];
function brute(xs, ratings, force = []) {
  // Deliberately independent: enumerate bijections including self (unmatched).
  const assignment = [],
    used = new Set();
  let best = [0, 0, 0];
  function visit(i) {
    if (i === xs.length) {
      const values = [];
      for (let j = 0; j < xs.length; j++) {
        let k = j,
          length = 0;
        do {
          k = assignment[k];
          if (++length > 4) return;
        } while (k !== j);
        if (length > 1) values.push(ratings[xs[j].owner][assignment[j]]);
      }
      const [a, b, c] = [
        values.length,
        values.length ? Math.min(...values) : 0,
        values.reduce((x, y) => x + y, 0),
      ];
      if (
        a > best[0] ||
        (a === best[0] && (b > best[1] || (b === best[1] && c > best[2])))
      )
        best = [a, b, c];
      return;
    }
    for (let j = 0; j < xs.length; j++) {
      if (used.has(j) || (i !== j && !ratings[xs[i].owner]?.[j])) continue;
      if (
        force.includes(i) &&
        force[(force.indexOf(i) + 1) % force.length] !== j
      )
        continue;
      assignment.push(j);
      used.add(j);
      visit(i + 1);
      used.delete(j);
      assignment.pop();
    }
  }
  visit(0);
  return best;
}
test("120 seeded rooms and forced alternatives agree with independent bijection oracle", () => {
  let seed = 72;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let total = 0;
  for (let k = 0; k < 120; k++) {
    const xs = items(2 + (k % 6)),
      ratings = {};
    for (const a of xs) {
      ratings[a.owner] = {};
      for (const b of xs)
        if (a !== b && rand() < 0.65)
          ratings[a.owner][b.id] = 1 + Math.floor(rand() * 5);
    }
    const result = optimize(xs, ratings, "m0");
    assert.deepEqual(score(result.optimum), brute(xs, ratings));
    for (const c of result.choices) {
      total++;
      assert.deepEqual(score(c), brute(xs, ratings, c.ids));
    }
  }
  console.log("Forced alternatives checked:", total);
});
test("dense twelve-owner room: all directed cycles of length 2–4 once", () => {
  const xs = items(12),
    ratings = {};
  xs.forEach(
    (a) => (ratings[a.owner] = Object.fromEntries(xs.map((x) => [x.id, 5]))),
  );
  const t = performance.now();
  const result = optimize(xs, ratings, "m0");
  console.log("Dense solve ms:", (performance.now() - t).toFixed(2));
  assert.equal(result.examined, 66 + 440 + 2970);
  assert.deepEqual(score(result.optimum), [12, 5, 60]);
  assert.throws(() => optimize(items(13), {}));
});
test("coverage beats a greedy direct match and floor outranks total", () => {
  const ratings = {
    m0: { 1: 5, 2: 3 },
    m1: { 0: 5, 3: 3 },
    m2: { 0: 3, 3: 1 },
    m3: { 1: 3, 2: 2 },
  };
  const result = optimize(items(4), ratings, "m0");
  assert.deepEqual(score(result.optimum), [4, 3, 12]);
  assert.equal(result.choices.find((x) => x.ids.join() === "0,1").floor, 1);
  delete ratings.m2[3];
  assert.equal(
    optimize(items(4), ratings, "m0").choices.find(
      (x) => x.ids.join() === "0,1",
    ).count,
    2,
  );
});
function setup(file = ":memory:") {
  const db = exchange(file, 100);
  const clock = () => 1000;
  const { token } = db.call("", { action: "demo" }, clock);
  const read = () => db.call(token, {}, clock).state;
  const act = (action, extra = {}) =>
    db.call(
      token,
      { version: read().version, as: read().who, action, ...extra },
      clock,
    ).state;
  const match = act("rate", { id: 0, score: 5 });
  const held = act("reserve", { ids: match.choices[0].ids });
  const id = held.swaps[0].id;
  return { db, token, read, act, match, held, id };
}
test("second writer, forged identity, nonmember and stale confirmation cannot steal a held item", () => {
  const dir = mkdtempSync(join(tmpdir(), "cycle-"));
  const file = join(dir, "test.sqlite");
  const { db, token, act, match, held, id } = setup(file);
  const second = exchange(file);
  try {
    assert.throws(
      () =>
        second.call(
          token,
          {
            action: "reserve",
            as: "You",
            version: match.version,
            ids: match.choices[0].ids,
          },
          () => 1001,
        ),
      /changed/,
    );
    assert.throws(() => act("confirm", { id, as: "Leo" }));
    assert.throws(() => act("offer", { id: 9 }));
    assert.throws(() => act("rate", { id: 1, score: 3 }));
    act("switch", { who: "Nia" });
    assert.throws(() => act("cancel", { id }));
    assert.throws(() => act("confirm", { id }));
    act("switch", { who: "You" });
    act("confirm", { id });
    assert.throws(() => act("confirm", { id, version: held.version }));
    assert.equal(act("confirm", { id }).swaps[0].yes.length, 1);
    const after = second.call(token, {}, () => 1100).state;
    assert.equal(after.swaps[0].status, "expired");
    assert.equal(after.items.find((x) => x.id === 8).owner, "You");
    assert.equal(after.choices.length, 2);
  } finally {
    second.close();
    db.close();
    rmSync(dir, { recursive: true });
  }
});
test("cancellation releases all, final vote transfers once and clears stale preferences", () => {
  const { act, id, db } = setup();
  act("confirm", { id });
  const released = act("cancel", { id });
  assert.equal(released.busy, false);
  assert.equal(released.choices.length, 2);
  const again = act("reserve", { ids: [8, 0, 1] }).swaps[0].id;
  for (const who of ["Maya", "Leo", "You"]) {
    act("switch", { who });
    const result = act("confirm", { id: again });
    if (who !== "You")
      assert.equal(result.items.find((x) => x.id === 0).owner, "Maya");
    else {
      assert.equal(result.items.find((x) => x.id === 0).owner, "You");
      assert.equal(result.items.find((x) => x.id === 0).active, false);
      assert.deepEqual(result.ratings, {});
    }
  }
  assert.throws(() => act("confirm", { id: again }));
  db.close();
});
test("private profile boundaries and key recovery", () => {
  const db = exchange();
  const a = db.call("", { action: "create", name: "A" });
  const code = a.state.code;
  assert.throws(
    () => db.call("", { action: "join", name: "X", code }),
    /Invitation/,
  );
  const { invitation } = db.call(a.token, {
    action: "invite",
    as: "A",
    version: a.state.version,
  });
  assert.throws(() =>
    db.call("", { action: "join", name: "__proto__", code: invitation }),
  );
  assert.throws(() =>
    db.call("", { action: "join", name: "a", code: invitation }),
  );
  const b = db.call("", { action: "join", name: "B", code: invitation });
  assert.equal(JSON.stringify(b.state).includes(a.recovery), false);
  assert.throws(() => db.call(b.token, { action: "switch", who: "A" }));
  assert.throws(() =>
    db.call("", { action: "resume", code, name: "A", recovery: b.recovery }),
  );
  db.leave(a.token);
  assert.throws(() => db.call(a.token));
  assert.equal(
    db.call("", { action: "resume", name: "A", code, recovery: a.recovery })
      .state.who,
    "A",
  );
  db.close();
});
