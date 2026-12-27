import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { generate } from "./clothsy.js";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
test("HTTP foundation: origin, cookie, race, private files and missing key", async (t) => {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const child = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      CYCLE_DB: ":memory:",
      CLOTHSY_API_KEY: "",
    },
  });
  t.after(() => child.kill());
  await once(child.stdout, "data", { signal: AbortSignal.timeout(5000) });
  const origin = "http://127.0.0.1:" + port;
  let cookie = "";
  const send = (body, o = origin) =>
    fetch(origin + "/api/room", {
      method: "POST",
      headers: { origin: o, cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal(
    (await send({ action: "demo" }, "https://example.com")).status,
    403,
  );
  assert.equal((await fetch(origin + "/cycle.sqlite")).status, 404);
  assert.equal((await fetch(origin + "/server.js")).status, 404);
  const started = await send({ action: "demo" });
  const header = started.headers.get("set-cookie");
  assert.match(header, /HttpOnly; SameSite=Strict/);
  cookie = header.split(";")[0];
  const data = await started.json();
  assert.equal(data.live, false);
  assert.equal(data.code, null);
  assert.match(data.viewTag, /^[0-9a-f]{24}$/);
  // Two sessions with the same alias, item IDs and room revision.
  const old = cookie;
  cookie = "";
  const newer = await send({ action: "demo" });
  cookie = newer.headers.get("set-cookie").split(";")[0];
  const next = await newer.json();
  assert.notEqual(next.viewTag, data.viewTag);
  for (const action of ["rate", "leave"]) {
    const blocked = await fetch(origin + "/api/room", {
      method: "POST",
      headers: { origin, cookie, "X-Cycle-View": data.viewTag },
      body: JSON.stringify({
        action,
        as: "You",
        id: 0,
        score: 5,
        version: data.version,
      }),
    });
    assert.equal(blocked.status, 412);
  }
  const intact = await (
    await fetch(origin + "/api/room", { headers: { cookie } })
  ).json();
  assert.equal(intact.version, next.version);
  assert.deepEqual(intact.ratings, {});
  cookie = old;
  assert.equal(
    (
      await fetch(origin + "/api/try", {
        method: "POST",
        headers: { origin, cookie },
        body: "x",
      })
    ).status,
    503,
  );
  const { version } = await (
    await send({
      action: "rate",
      as: "You",
      version: data.version,
      id: 0,
      score: 5,
    })
  ).json();
  const request = { version, as: "You", action: "reserve", ids: [8, 0, 1] };
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => send(request)),
  );
  assert.equal(responses.filter((r) => r.status === 200).length, 1);
  assert.equal(responses.filter((r) => r.status === 409).length, 7);
  const state = await (
    await fetch(origin + "/api/room", { headers: { cookie } })
  ).json();
  assert.equal(state.swaps.length, 1);
  assert.equal(state.items.filter((x) => x.active && x.held).length, 3);
});
test("Clothsy contract: one authenticated launch, throttled poll, retry, visible link", async () => {
  const f = new FormData(),
    bytes = readFileSync("public/CycleFashion.png");
  for (const k of ["person", "garment"])
    f.set(k, new Blob([bytes], { type: "image/png" }), "synthetic.png");
  f.set("consent", "true");
  f.set("id", "0");
  const pauses = [],
    calls = [];
  const response = await generate(
    f,
    "fixture",
    async (url, o) => {
      assert.equal(o.headers.Authorization, "Bearer fixture");
      calls.push(url);
      if (url.endsWith("/images"))
        return Response.json({ id: "img_" + calls.length });
      if (url.endsWith("/tryons")) {
        assert.ok(o.headers["Idempotency-Key"]);
        assert.equal(JSON.parse(o.body).consent, true);
        return Response.json({ id: "t", status: "pending" });
      }
      if (calls.length === 4)
        return new Response("", {
          status: 429,
          headers: { "Retry-After": "4" },
        });
      return Response.json({
        id: "t",
        status: "success",
        resultUrl: "https://example.org/fixture",
      });
    },
    async (ms) => pauses.push(ms),
  );
  assert.equal(response, "https://example.org/fixture");
  assert.deepEqual(pauses, [2500, 4000, 2500]);
  assert.equal(calls.length, 5);
});
