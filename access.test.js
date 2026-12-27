import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { exchange } from "./exchange.js";
import { limiter } from "./limits.js";

function fixture(t) {
  const tmp = mkdtempSync(join(tmpdir(), "cycle-access-"));
  const file = join(tmp, "test.sqlite");
  const db = exchange(file),
    db2 = exchange(file);
  t.after(() => {
    db.close();
    db2.close();
    rmSync(tmp, { recursive: true, force: true });
  });
  let now = Date.now();
  const clock = () => now;
  const tick = (ms) => {
    now += ms;
  };
  const start = (action, name, code, recovery) =>
    db.call("", { action, name, code, recovery }, clock);
  const get = (m, store = db) => store.call(m.token, {}, clock).state;
  const act = (m, action, data = {}, store = db) =>
    store.call(
      m.token,
      { as: m.state.who, version: get(m, store).version, action, ...data },
      clock,
    );
  const issue = (m) => act(m, "invite").invitation;
  return { db, db2, file, tick, clock, start, get, act, issue };
}
const piece = {
  style: "coat",
  name: "Sage",
  color: "#539981",
  size: "M",
  length: 69,
  chest: 100,
  condition: "Good",
  note: "Distinct material",
};
test("admission is host-only, one-use, revoked on replacement, and expires at the boundary", (t) => {
  const { start, act, issue, tick, db2, get, clock } = fixture(t);
  const host = start("create", "Mae"),
    code = host.state.code;
  const join = (key, name = "Ada") => start("join", name, key);
  assert.throws(() => join(code), /Invitation/);
  const old = issue(host),
    live = issue(host);
  assert.throws(() => join(old), /Invitation/);
  assert.throws(() => join(live, "Ｍａｅ"), /taken/);
  const guest = join(live);
  assert.equal(guest.state.host, false);
  assert.equal(guest.state.inviteUntil, null);
  assert.throws(
    () => db2.call("", { action: "join", name: "Third", code: live }, clock),
    /Invitation/,
  );
  assert.throws(() => act(guest, "invite"), /host/);
  assert.throws(() => act(guest, "revoke"), /host/);
  const gone = issue(host);
  act(host, "revoke");
  assert.throws(() => join(gone), /Invitation/);
  const stale = issue(host);
  tick(15 * 60000);
  assert.equal(get(host).inviteUntil, null);
  assert.throws(() => join(stale, "Emily"), /Invitation/);
  const fresh = issue(host);
  tick(15 * 60000 - 1);
  assert.equal(join(fresh, "Emily").state.people.length, 3);
});
test("same aliases, IDs and revisions never confer access across rooms", (t) => {
  const { start, act, issue, get, db, clock } = fixture(t);
  const a = start("create", "Host"),
    b = start("create", "Host");
  const c = start("join", "Ada", issue(a)),
    d = start("join", "Ada", issue(b));
  act(a, "list", piece);
  act(b, "list", { ...piece, name: "Lavender", note: "twill" });
  assert.equal(get(c).items[0].name, "Sage");
  assert.equal(get(d).items[0].name, "Lavender");
  assert.equal(get(c).version, get(d).version);
  act(c, "rate", { id: 10, score: 5, code: b.state.code });
  assert.equal(get(c).ratings[10], 5);
  assert.deepEqual(get(d).ratings, {});
  assert.throws(() => act(c, "edit", { ...piece, id: 10 }), /custom/);
  assert.throws(() => start("resume", "Ada", b.state.code, c.recovery), /key/);
  assert(!db.events(d.token, clock).some((x) => x.kind === "rate"));
  for (const value of [d.recovery, c.recovery, piece.note, b.state.code])
    assert(!JSON.stringify(db.events(c.token, clock)).includes(value));
});
test("key replacement retires old sessions; closet and preferences survive a reopened file", (t) => {
  const { start, act, issue, get, file, clock, db } = fixture(t);
  const a = start("create", "Ada"),
    b = start("join", "Bo", issue(a)),
    code = a.state.code;
  act(a, "list", piece);
  act(b, "list", piece);
  act(a, "rate", { id: 11, score: 4 });
  act(a, "policy", { minimum: 4, batch: true });
  const other = start("resume", "Ada", code, a.recovery);
  assert.throws(() => act(a, "rotate", { recovery: b.recovery }), /key/);
  const fresh = act(a, "rotate", { recovery: a.recovery });
  assert.notEqual(fresh.token, a.token);
  for (const revoked of [a, other]) {
    assert.throws(() => get(revoked), /session/);
    assert.throws(() => db.events(revoked.token, clock), /session/);
  }
  assert.throws(() => start("resume", "Ada", code, a.recovery), /key/);
  const resumed = start("resume", "Ada", code, fresh.recovery);
  const reopened = exchange(file);
  try {
    const v = get(resumed, reopened);
    assert.equal(v.items[0].owner, "Ada");
    assert.equal(v.minimum, 4);
    assert(v.batch);
    assert.equal(v.ratings[11], 4);
    assert.deepEqual(get(b, reopened).ratings, {});
  } finally {
    reopened.close();
  }
  const raw = new DatabaseSync(file);
  try {
    const contents = JSON.stringify(
      ["rooms", "admission", "sessions", "journal"].flatMap((name) =>
        raw.prepare("SELECT * FROM " + name).all(),
      ),
    );
    for (const key of [a.recovery, b.recovery, fresh.recovery, resumed.token])
      assert(!contents.includes(key));
  } finally {
    raw.close();
  }
});
test("a private journal retains 128 entries and exposes no raw codes, names or scores", (t) => {
  const { start, act, db, clock, tick } = fixture(t);
  const m = start("create", "Rose");
  const invite = act(m, "invite").invitation;
  for (let i = 0; i < 140; i++)
    act(m, "policy", { minimum: 1 + (i % 5), batch: false });
  const records = db.events(m.token, clock);
  assert.equal(records.length, 128);
  assert(records.every((v) => v.kind === "policy" && v.ref === null));
  for (const key of [invite, m.state.code, m.state.who, m.recovery])
    assert(!JSON.stringify(records).includes(key));
  tick(604800000);
  assert.throws(() => db.revision(m.token, clock), /session/);
  assert.throws(() => db.events(m.token, clock), /session/);
});
test("rate gates have per-session isolation, a shared provider quota and deterministic refill", () => {
  let time = 200;
  const limit = limiter(() => time);
  for (let i = 0; i < 3; i++) assert.equal(limit("try", "a"), 0);
  assert.equal(limit("try", "a"), 60);
  assert.equal(limit("try", "b"), 0);
  time += 59999;
  assert.equal(limit("try", "a"), 1);
  time++;
  assert.equal(limit("try", "a"), 0);
  for (let i = 0; i < 8; i++) assert.equal(limit("provider"), 0);
  assert.equal(limit("provider"), 30);
});
