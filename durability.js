// Two independent HTTP servers, one file, twelve isolated cookie jars.
// Default uses real requests without waiting. --expiry-rounds N exercises the
// production ten-minute TTL with session reuse across process restarts.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
const index = process.argv.indexOf("--expiry-rounds");
const rounds = index < 0 ? 0 : Number(process.argv[index + 1]);
assert(Number.isInteger(rounds) && rounds >= 0 && rounds <= 18);
const scratch = mkdtempSync(join(tmpdir(), "cycle-rounds-"));
const servers = [],
  addresses = [];
let requests = 0,
  checks = 0;
async function launch(i) {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const child = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      CYCLE_DB: join(scratch, "run.sqlite"),
      CLOTHSY_API_KEY: "",
    },
  });
  servers[i] = child;
  addresses[i] = "http://127.0.0.1:" + port;
  await once(child.stdout, "data", { signal: AbortSignal.timeout(12000) });
}
async function stop(i) {
  const child = servers[i];
  if (child && child.exitCode === null && !child.killed) {
    const done = once(child, "exit");
    child.kill();
    await done;
  }
}
function client(i) {
  let cookie = "",
    tag = "";
  const name = "Guest " + (i + 1);
  async function query(body, endpoint = "room", origin = addresses[i % 2]) {
    const headers = { origin, cookie, "Content-Type": "application/json" };
    if (tag) headers["X-Cycle-View"] = tag;
    requests++;
    const r = await fetch(origin + "/api/" + endpoint, {
      method: body ? "POST" : "GET",
      headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    const json = await r.json();
    if (json.viewTag) tag = json.viewTag;
    return { status: r.status, json };
  }
  async function get(endpoint = "room", via) {
    const res = await query(null, endpoint, via);
    assert.equal(res.status, 200, res.json.error);
    return res.json;
  }
  async function act(action, extra = {}) {
    const { version } = cookie ? await get("revision") : {};
    const res = await query({ as: name, name, version, action, ...extra });
    assert.equal(res.status, 200, res.json.error);
    return res.json;
  }
  return { get, act, query, name };
}
async function race(ops) {
  const responses = await Promise.all(ops);
  assert.equal(responses.filter((x) => x.status === 200).length, 1);
  assert.equal(
    responses.filter((x) => x.status === 409).length,
    ops.length - 1,
  );
}
async function trial(n, expiry) {
  const members = Array.from({ length: 12 }, (_, i) => client(i));
  const [host] = members;
  await host.act("create");
  for (const m of members.slice(1)) {
    const { invitation } = await host.act("invite");
    await m.act("join", { code: invitation });
  }
  for (const m of members) {
    await m.act("list", {
      style: "coat",
      name: "Cedar " + m.name,
      color: "#324528",
      size: "M",
      chest: 103,
      length: 68,
      note: "Corduroy",
      condition: "Good",
    });
    await m.act("policy", { minimum: 4, batch: true });
  }
  const next = (i) => (i % 3 === 2 ? i - 2 : i + 1);
  for (const [i, m] of members.entries())
    await m.act("rate", { id: 10 + next(i), score: 5 });
  const room = await host.get();
  assert.equal(room.count, 12);
  assert.deepEqual(room.groupSizes, [3, 3, 3, 3]);
  await race(
    members.map((m) =>
      m.query({ as: m.name, version: room.version, action: "batch" }),
    ),
  );
  const active = await Promise.all(members.map((m) => m.get()));
  const ids = active.map((r) => r.swaps[0].id);
  assert.equal(new Set(ids).size, 4);
  for (const state of active) {
    assert.equal(state.swaps.length, 1);
    assert.equal(state.swaps[0].joint, true);
    assert.equal(state.items.filter((x) => x.held).length, 12);
  }
  // A pair of identical last votes must have exactly one effect.
  for (const j of [0, 1, 3, 4, 6, 7, 9])
    await members[j].act("confirm", { id: ids[j] });
  const vote = (j, v, a = "confirm", via) =>
    members[j].query(
      { action: a, as: members[j].name, version: v, id: ids[j] },
      "room",
      via,
    );
  const v = (await host.get("revision")).version;
  await race([
    vote(2, v, "confirm", addresses[0]),
    vote(2, v, "confirm", addresses[1]),
  ]);
  const w = (await host.get("revision")).version;
  await race([vote(5, w), vote(4, w, "cancel")]);
  const second = (await members[3].get()).swaps[0].status;
  assert(["completed", "cancelled"].includes(second));
  await members[10].act("cancel", { id: ids[10], withdraw: true });
  await stop(n % 2);
  await launch(n % 2);
  const expiryAt = active[6].swaps[0].until;
  const pending = await members[6].get();
  assert.equal(pending.swaps[0].yes.length, 2);
  assert.equal(pending.busy, true);
  console.log(
    "round",
    n,
    "confirmed, raced, cancelled and restarted",
    new Date().toISOString(),
    { second, requests },
  );
  if (expiry) {
    const version = pending.version;
    let probe = 0;
    while (Date.now() < expiryAt) {
      await pause(Math.min(20000, Math.max(0, expiryAt - Date.now() + 40)));
      if (Date.now() >= expiryAt - 2000) break;
      const snap = await Promise.all(
        members.map((m, i) => m.get("revision", addresses[(probe + i) % 2])),
      );
      assert(snap.every((r) => r.version === version));
      checks += snap.length;
      if (++probe === 14) {
        await stop(1 - (n % 2));
        await launch(1 - (n % 2));
      }
    }
    await pause(Math.max(1, expiryAt - Date.now() + 40));
    const res = await vote(8, version);
    assert.equal(res.status, 409);
    assert.match(res.json.error, /expired/);
  } else await members[8].act("cancel", { id: ids[8] });
  for (const [j, m] of members.entries()) {
    const state = await m.get();
    const status = [
      "completed",
      second,
      expiry ? "expired" : "cancelled",
      "cancelled",
    ][Math.floor(j / 3)];
    assert.equal(state.busy, false);
    assert.equal(state.swaps[0].status, status);
    assert.deepEqual(
      state.items.filter((x) => x.owner === m.name).map((x) => x.id),
      [10 + (status === "completed" ? next(j) : j)],
    );
    const { events } = await m.get("events");
    assert.equal(events.filter((e) => e.kind === status).length, 1);
    assert(!JSON.stringify(events).includes("Guest"));
  }
  console.log("verified", n, new Date().toISOString(), {
    expiry,
    requests,
    checks,
  });
}
try {
  await launch(0);
  await launch(1);
  for (let i = 0; i < Math.max(rounds, 1); i++) await trial(i, rounds > 0);
  console.log("PASS", { rounds, requests, checks });
} finally {
  await Promise.all([stop(0), stop(1)]);
  rmSync(scratch, { recursive: true, force: true });
}
