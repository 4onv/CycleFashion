import { test } from "node:test";
import assert from "node:assert/strict";
import { compare } from "./evaluation.js";
import { exchange } from "./exchange.js";
import { hasCredit } from "./clothsy.js";
import { optimize } from "./solver.js";
test("full item oracle checks all objectives, conflicts and greedy feasibility", () => {
  const result = compare();
  assert.equal(result.rooms, 180);
  assert(result.matchedExact > result.matchedGreedy);
});
test("two listings only give one place and the rating threshold can veto the match", () => {
  const offers = [
    { owner: "B", id: 1 },
    { owner: "A", id: 2 },
    { owner: "B", id: 3 },
  ];
  const ratings = { A: { 1: 3, 3: 5 }, B: { 2: 2 } };
  assert.deepEqual(optimize(offers, ratings, "A").choices[0].ids, [2, 3]);
  assert.equal(optimize(offers, ratings, "A", { B: 3 }).choices.length, 0);
  assert.throws(
    () => optimize(offers.concat(offers), ratings, "A"),
    /Duplicate/,
  );
});
const piece = {
  style: "coat",
  color: "#602323",
  size: "L",
  length: 60,
  chest: 100,
  name: "denim",
  note: "faded",
  condition: "Good",
};
function real() {
  const db = exchange();
  const a = db.call("", { action: "create", name: "a" });
  const tok = { a: a.token };
  for (const name of ["b", "c", "d"]) {
    const { invitation } = db.call(tok.a, {
      action: "invite",
      as: "a",
      version: db.call(tok.a).state.version,
    });
    tok[name] = db.call("", { action: "join", code: invitation, name }).token;
  }
  const read = (as) => db.call(tok[as]).state;
  const act = (as, action, extra = {}) =>
    db.call(tok[as], { action, as, version: read(as).version, ...extra }).state;
  for (const name of ["a", "b", "c", "d"]) act(name, "list", piece);
  for (const [index, id] of [11, 10, 13, 12].entries())
    act("abcd"[index], "rate", { id, score: 4 });
  return { db, act, read, tok };
}
test("opt-in joint reservation is atomic, independent cancellation and expiry boundaries", () => {
  const { db, act, read } = real();
  for (const member of "abc")
    act(member, "policy", { minimum: 4, batch: true });
  assert.throws(() => act("a", "batch"), /opt into/);
  assert("abcd".split("").every((n) => !read(n).busy));
  act("d", "policy", { minimum: 4, batch: true });
  const held = act("a", "batch");
  assert.equal(held.items.filter((x) => x.held).length, 4);
  const id = held.swaps[0].id;
  assert.throws(() => act("b", "edit", { ...piece, id: 11 }));
  act("b", "cancel", { id });
  assert.equal(read("a").busy, false);
  assert.equal(read("c").busy, true);
  const next = read("c").swaps[0].id;
  act("c", "confirm", { id: next });
  act("d", "confirm", { id: next });
  assert.equal(read("c").items.find((x) => x.id === 13).owner, "c");
  assert(!read("a").items.some((x) => x.id === 13));
  db.close();
});
test("edit revokes old interest, private overflow and listing limit enforced", () => {
  const { db, act, read } = real();
  assert.throws(() => act("b", "edit", { ...piece, id: 10 }));
  act("a", "edit", { ...piece, id: 10, name: "correction" });
  assert.equal(read("b").ratings[10], undefined);
  for (let i = 0; i < 3; i++) act("a", "list", piece);
  assert.equal(
    read("a").items.filter((x) => x.owner === "a" && x.active).length,
    3,
  );
  assert.equal(
    read("b").items.some((x) => x.id === 16),
    false,
  );
  assert.throws(() => act("a", "offer", { id: 16, pause: false }));
  act("a", "offer", { id: 10, pause: true });
  act("a", "offer", { id: 16, pause: false });
  assert.equal(
    read("b").items.some((x) => x.id === 16),
    true,
  );
  db.close();
});
test("account probe refuses missing or malformed credits and leaks no provider payload", async () => {
  assert.equal(await hasCredit("", () => assert.fail()), false);
  for (const credits of [0, null, "4", -1, 2, 1.2]) {
    const result = await hasCredit("fixture", async (url, opts) => {
      assert.equal(url, "https://api.clothsyai.fabricvton.com/api/v1/account");
      assert.equal(opts.headers.Authorization, "Bearer fixture");
      return Response.json({ credits, scope: "key" });
    });
    assert.equal(result, credits === 2);
  }
});

test("joint deadline rejects the final vote and durably expires both holds even if the clock moves back", () => {
  const { db, act, read, tok } = real();
  for (const m of "abcd") act(m, "policy", { minimum: 4, batch: true });
  const held = act("a", "batch"),
    { id, until } = held.swaps[0];
  const vote = act("b", "confirm", { id });
  assert.throws(
    () =>
      db.call(
        tok.a,
        { action: "confirm", id, as: "a", version: vote.version },
        () => until,
      ),
    /expired/,
  );
  for (const m of "abcd") {
    const snapshot = db.call(tok[m], {}, () => until - 1).state;
    assert.equal(snapshot.swaps[0].status, "expired");
    assert.equal(snapshot.swaps[0].closed, until);
    assert.equal(snapshot.version, vote.version + 1);
    assert.equal(snapshot.busy, false);
    assert.equal(snapshot.items.find((x) => x.id === 10).owner, "a");
  }
  assert.equal(read("c").count, 4);
  db.close();
});
test("cancelling with withdrawal blocks an immediate re-hold and retains unrelated preferences", () => {
  const { db, act, read } = real();
  act("b", "rate", { id: 12, score: 3 });
  const { id } = act("a", "reserve", { ids: [10, 11] }).swaps[0];
  const state = act("b", "cancel", { id, withdraw: true });
  assert.deepEqual(state.ratings, { 12: 3 });
  assert.equal(read("a").choices.length, 0);
  assert.throws(() => act("a", "reserve", { ids: [10, 11] }), /changed/);
  assert.equal(read("d").choices.length, 1);
  db.close();
});
test("global floor is already limited elsewhere so the higher-sum residual packing must win", () => {
  const xs = [..."abcdef"].map((owner, id) => ({ id, owner }));
  const ratings = {
    a: { 1: 1 },
    b: { 0: 5 },
    c: { 3: 3, 4: 2 },
    d: { 2: 3, 5: 2 },
    e: { 5: 3, 2: 5 },
    f: { 4: 3, 3: 5 },
  };
  for (const order of [xs, [...xs].reverse()]) {
    const { optimum: o, choices } = optimize(order, ratings, "a");
    assert.deepEqual([o.count, o.floor, o.points], [6, 1, 20]);
    assert.equal(choices[0].points, 20);
    const veto = optimize(order, ratings, "a", { a: 2 });
    assert.deepEqual(
      [veto.optimum.count, veto.optimum.floor, veto.optimum.points],
      [4, 3, 12],
    );
  }
});
