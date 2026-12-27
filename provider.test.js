import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { generate, hasCredit } from "./clothsy.js";

function mockForm() {
  const data = new FormData();
  for (const key of ["person", "garment"])
    data.set(
      key,
      new Blob([readFileSync("public/CycleFashion.png")], {
        type: "image/png",
      }),
      "fixture.png",
    );
  data.set("consent", "true");
  data.set("id", "0");
  return data;
}
function responses(queue, log = []) {
  return async (url, opts) => {
    log.push([url, opts.method]);
    assert.equal(opts.redirect, "error");
    const r = queue.shift();
    assert(r, "unexpected extra provider request");
    if (r instanceof Error) throw r;
    return r instanceof Response ? r : Response.json(r);
  };
}
const initial = () => [{ id: "img_a" }, { id: "img_b" }, { id: "task" }];
test("poll binds the job ID and rejects cross-job or unsafe results", async () => {
  for (const result of [
    {
      id: "other",
      status: "success",
      resultUrl: "https://example.invalid/other",
    },
    { status: "success", resultUrl: "https://example.invalid/missing" },
    {
      id: "task",
      status: "success",
      resultUrl: "http://example.invalid/result",
    },
    {
      id: "task",
      status: "success",
      resultUrl: "https://example.invalid:448/result",
    },
    {
      id: "task",
      status: "success",
      resultUrl: "https://bad@example.invalid/result",
    },
    { id: "task", status: "unknown" },
    { id: "task", status: "failed", message: "private payload" },
  ]) {
    const log = [];
    await assert.rejects(
      generate(
        mockForm(),
        "fixture",
        responses([...initial(), result], log),
        async () => {},
      ),
      /failed|Invalid/,
    );
    assert.equal(log.length, 4);
  }
});
test("HTTP 500 and 503 polls back off; launch uncertainty never resubmits", async () => {
  const pauses = [],
    log = [];
  const queue = [
    ...initial(),
    new Response("", { status: 500 }),
    new Response("", { status: 503 }),
    {
      id: "task",
      status: "success",
      resultUrl: "https://example.invalid/local-fixture",
    },
  ];
  const url = await generate(
    mockForm(),
    "fixture",
    responses(queue, log),
    async (ms) => pauses.push(ms),
  );
  assert.equal(url, "https://example.invalid/local-fixture");
  assert.deepEqual(pauses, [2500, 3000, 2500, 3000, 2500]);
  for (const failure of [
    new TypeError("transport lost"),
    new Response("", { status: 502 }),
    new Response("", { status: 503 }),
  ]) {
    const ops = [];
    await assert.rejects(
      generate(
        mockForm(),
        "fixture",
        responses([{ id: "a" }, { id: "b" }, failure], ops),
        async () => {},
      ),
    );
    assert.equal(ops.length, 3);
  }
});
test("an unbounded retry delay and malformed credit scope fail closed", async () => {
  const calls = [];
  await assert.rejects(
    generate(
      mockForm(),
      "fixture",
      responses(
        [
          ...initial(),
          new Response("", { status: 429, headers: { "Retry-After": "7200" } }),
        ],
        calls,
      ),
      async () => {},
    ),
  );
  assert.equal(calls.length, 4);
  for (const scope of [null, "unknown", "", {}])
    assert.equal(
      await hasCredit("fixture", responses([{ credits: 1, scope }])),
      false,
    );
});
// A child process replaces fetch *before* loading our HTTP server. There is no
// network fallback. The only images are two copies of the included logo.
test("real multipart endpoint rejects stale and ambiguous forms and sends only the validated fixture", async (t) => {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((done) => listener.close(done));
  const stub = `
 let uploads=0;
 globalThis.fetch=async (url,options)=>{
    if(!url.startsWith("https://api.clothsyai.fabricvton.com/api/v1/") || options.redirect!=="error")throw Error("Outside fixture");
    if(url.endsWith("/account"))return Response.json({credits:1,scope:"key"});
    if(url.endsWith("/images")){
      const file=options.body.get("file");
      if(file.name!=="image.png"||file.type!=="image/png")throw Error("Invalid upload");
      return Response.json({id:"img_"+(++uploads)});
    }
    if(url.endsWith("/tryons")){
      const b=JSON.parse(options.body);
      if(uploads!==2||!b.consent||!options.headers["Idempotency-Key"]||b.title!=="coat Jackets")throw Error("Unexpected request");
      return Response.json({id:"local-job",status:"pending"});
    }
    if(url.endsWith("/tryons/local-job"))return Response.json({id:"local-job",status:"success",resultUrl:"https://example.invalid/offline-fixture"});
    throw Error("Unexpected request");
 };
 await import("./server.js");
 `;
  const child = spawn(process.execPath, ["--input-type=module", "-e", stub], {
    env: {
      ...process.env,
      PORT: String(port),
      CYCLE_DB: ":memory:",
      CLOTHSY_API_KEY: "LOCAL_FIXTURE_ONLY",
    },
  });
  t.after(() => child.kill());
  await once(child.stdout, "data", { signal: AbortSignal.timeout(10000) });
  const origin = "http://127.0.0.1:" + port;
  const start = await fetch(origin + "/api/room", {
    method: "POST",
    headers: { origin },
    body: JSON.stringify({ action: "demo" }),
  });
  const cookie = start.headers.get("set-cookie").split(";")[0],
    state = await start.json();
  const call = async (change) => {
    const body = mockForm();
    body.set("as", state.who);
    body.set("version", String(state.version));
    change(body);
    return fetch(origin + "/api/try", {
      method: "POST",
      headers: { origin, cookie, "X-Cycle-View": state.viewTag },
      body,
    });
  };
  assert.equal((await call((f) => f.append("id", "1"))).status, 400);
  assert.equal((await call((f) => f.set("version", "0"))).status, 409);
  const ok = await call(() => {});
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), {
    url: "https://example.invalid/offline-fixture",
  });
  const throttled = await call(() => {});
  assert.equal(throttled.status, 429);
  assert(Number(throttled.headers.get("Retry-After")) > 0);
});

test("offline fixture stops between uploads, before launch and on revocation during polling", async () => {
  for (const before of [0, 1, 2, 3, 4]) {
    const calls = [];
    const queue = [
      ...initial(),
      { id: "task", status: "pending" },
      {
        id: "task",
        status: "success",
        resultUrl: "https://example.invalid/fixture",
      },
    ];
    await assert.rejects(
      generate(
        mockForm(),
        "fixture",
        responses(queue, calls),
        async () => {},
        undefined,
        (path) => {
          assert.equal(
            path,
            ["images", "images", "tryons", "tryons/task", "tryons/task"][
              calls.length
            ],
          );
          if (calls.length === before) throw Error("Permission changed");
        },
      ),
      /Permission changed/,
    );
    assert.equal(calls.length, before);
  }
});
test("offline fixture cannot launch a duplicated image pair or follow a malformed result URL", async () => {
  for (const id of ["img_a", " img_b", null, 42]) {
    const calls = [];
    await assert.rejects(
      generate(
        mockForm(),
        "fixture",
        responses([{ id: "img_a" }, { id }], calls),
        async () => {},
      ),
      /Upload failed/,
    );
    assert.equal(calls.length, 2);
  }
  for (const resultUrl of [
    "https:example.invalid/test",
    "https://example.invalid/ x",
    "https://example.invalid/\\other",
  ]) {
    await assert.rejects(
      generate(
        mockForm(),
        "fixture",
        responses([...initial(), { id: "task", status: "success", resultUrl }]),
        async () => {},
      ),
      /Invalid result/,
    );
  }
});

test("signing out while the final fixture poll is in flight suppresses its result URL", async (t) => {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((done) => listener.close(done));
  // No outbound network. The parent controls when the last fixture resolves.
  const stub = `
 let uploads=0;
 globalThis.fetch=async (url)=>{
  if(url.endsWith("/account"))return Response.json({scope:"key",credits:1});
  if(url.endsWith("/images"))return Response.json({id:"fake_"+(++uploads)});
  if(url.endsWith("/tryons"))return Response.json({id:"fixture"});
  if(url.endsWith("/tryons/fixture")){
   await new Promise(done=>{process.once("message",done);process.send("polling")});
   return Response.json({id:"fixture",status:"success",resultUrl:"https://example.invalid/revoked"});
  }
  throw Error("Unexpected fixture");
 };
 await import("./server.js");`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", stub], {
    stdio: ["ignore", "pipe", "pipe", "ipc"],
    env: {
      ...process.env,
      PORT: String(port),
      CYCLE_DB: ":memory:",
      CLOTHSY_API_KEY: "LOCAL_FIXTURE_ONLY",
    },
  });
  t.after(() => child.kill());
  const signal = AbortSignal.timeout(30000);
  await once(child.stdout, "data", { signal });
  const origin = "http://127.0.0.1:" + port;
  const headers = { origin };
  const send = (action) =>
    fetch(origin + "/api/room", {
      method: "POST",
      headers,
      body: JSON.stringify({ action }),
      signal,
    });
  const start = await send("demo");
  headers.cookie = start.headers.get("set-cookie").split(";")[0];
  const state = await start.json();
  headers["X-Cycle-View"] = state.viewTag;
  const body = mockForm();
  body.set("as", state.who);
  body.set("version", String(state.version));
  const polled = once(child, "message", { signal });
  const result = fetch(origin + "/api/try", {
    method: "POST",
    headers,
    body,
    signal,
  });
  assert.equal((await polled)[0], "polling");
  assert.equal((await send("leave")).status, 200);
  child.send("finish");
  const res = await result;
  assert.equal(res.status, 502);
  assert.doesNotMatch(await res.text(), /example\.invalid|revoked/);
});
