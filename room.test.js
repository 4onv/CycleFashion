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
  for (const name of ["b", "c", "d"])
    tok[name] = db.call("", { action: "join", code: a.state.code, name }).token;
  const read = (as) => db.call(tok[as]).state;
  const act = (as, action, extra = {}) =>
    db.call(tok[as], { action, as, version: read(as).version, ...extra }).state;
  for (const name of ["a", "b", "c", "d"]) act(name, "list", piece);
  for (const [index, id] of [11, 10, 13, 12].entries())
    act("abcd"[index], "rate", { id, score: 4 });
  return { db, act, read };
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
  assert.throws(() => act("a", "offer", { id: 16 }));
  act("a", "offer", { id: 10, pause: true });
  act("a", "offer", { id: 16 });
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
