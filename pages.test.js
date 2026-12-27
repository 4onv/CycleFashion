import { test } from "node:test";
import assert from "node:assert/strict";
import { rehearsal } from "./public/browser-room.js";

function fixture() {
  let now = 0,
    raw;
  const storage = {
    getItem: () => raw,
    setItem: (_, value) => (raw = value),
    removeItem: () => (raw = undefined),
  };
  let run = rehearsal(storage, () => now);
  let s = run();
  return {
    act(action, extra = {}) {
      return (s = run({ action, ...extra, version: s.version, as: s.who }));
    },
    reload() {
      run = rehearsal(storage, () => now);
      return (s = run());
    },
    advance(ms) {
      now += ms;
    },
  };
}
test("Pages preserves a coordinated hold through reload and completes just one triangle", () => {
  const f = fixture();
  f.act("demo");
  const s = f.act("rate", { id: 0, score: 5 });
  assert.deepEqual(s.groupSizes, [3, 3]);
  assert.equal(s.live, false);
  const hold = f.act("batch").swaps[0];
  f.act("confirm", { id: hold.id });
  assert.deepEqual(f.reload().swaps[0].yes, ["You"]);
  for (const who of ["Maya", "Leo"]) {
    f.act("switch", { who });
    f.act("confirm", { id: hold.id });
  }
  const mine = f.act("switch", { who: "You" });
  assert.equal(mine.items.find((x) => x.id === 0).owner, "You");
  assert.equal(mine.swaps[0].status, "completed");
  const other = s.people
    .map((who) => f.act("switch", { who }))
    .find((x) => x.busy);
  assert(other);
  f.act("switch", { who: other.who });
  f.act("cancel", { id: other.swaps[0].id });
  assert.equal(f.reload().swaps[0].status, "cancelled");
  f.act("leave");
  assert.deepEqual(f.reload(), {});
});
test("Pages enforces expiry before a late transfer and leaves the owner unchanged", () => {
  const f = fixture();
  f.act("demo");
  const s = f.act("rate", { id: 0, score: 5 });
  const hold = f.act("reserve", { ids: s.choices[0].ids }).swaps[0];
  f.act("confirm", { id: hold.id });
  f.advance(600000);
  assert.throws(() => f.act("confirm", { id: hold.id }), /expired/);
  const after = f.reload();
  assert.equal(after.swaps[0].status, "expired");
  assert.equal(after.items.find((x) => x.id === 8).owner, "You");
});
test("Pages can run an empty table and falls back to memory without storage", () => {
  const run = rehearsal();
  assert.throws(() => run({ action: "table", seats: 13 }));
  const s = run({ action: "table", seats: 12 });
  assert.equal(s.people.length, 12);
  assert.equal(s.items.length, 0);
  assert.equal(s.persistent, false);
  assert.throws(() =>
    run({ action: "switch", version: s.version, as: s.who, who: "Guest" }),
  );
  assert.throws(
    () => run({ action: "list", version: 0, as: s.who }),
    /changed/,
  );
  assert.throws(
    () => run({ action: "resume", version: s.version, as: s.who }),
    /Unknown/,
  );
});
