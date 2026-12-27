import test from "node:test";
import assert from "node:assert/strict";
import { cycles, matches } from "./public/model.js";
import { generate } from "./clothsy.js";
test("two and three people only, no self or duplicate cycles", () => {
  assert.deepEqual(
    cycles({
      You: ["You", "x", "x"],
      x: ["You", "y"],
      y: ["You", "z"],
      z: ["You"],
    }),
    [
      ["You", "x"],
      ["You", "x", "y"],
    ],
  );
});
test("three-way without mutual interest", () =>
  assert.deepEqual(matches(8, [0]), [["You", "Maya", "Leo"]]));
test("changed offer changes paths", () =>
  assert.deepEqual(matches(9, [0]), [["You", "Maya"]]));
test("no matching preference", () => assert.deepEqual(matches(8, [7]), []));
function fixture() {
  const f = new FormData();
  f.set("id", "0");
  f.set("consent", "true");
  for (const k of ["person", "garment"])
    f.set(
      k,
      new Blob([Buffer.from("89504e470d0a1a0a", "hex")], { type: "image/png" }),
      "fixture.png",
    );
  return f;
}
const sleep = async () => {};
test("upload, launch, poll, return preview", async () => {
  const queue = [
    { id: "p" },
    { id: "g" },
    { id: "t" },
    { id: "t", status: "pending" },
    { id: "t", status: "success", resultUrl: "https://example.org/result" },
  ];
  const paths = [];
  const url = await generate(
    fixture(),
    "fixture",
    async (path, o) => {
      paths.push(path.split("/v1/")[1]);
      assert.equal(o.headers.Authorization, "Bearer fixture");
      if (path.endsWith("images")) assert(o.body.has("file"));
      if (path.endsWith("/tryons"))
        assert.deepEqual(JSON.parse(o.body), {
          personImageId: "p",
          garmentImageId: "g",
          title: "Harbour jacket Jackets",
          consent: true,
        });
      return Response.json(queue.shift());
    },
    sleep,
  );
  assert.equal(url, "https://example.org/result");
  assert.deepEqual(paths, [
    "images",
    "images",
    "tryons",
    "tryons/t",
    "tryons/t",
  ]);
});
test("missing consent or invalid photo never leaves server", async () => {
  let calls = 0;
  for (const k of ["consent", "person", "garment"]) {
    const form = fixture();
    form.delete(k);
    await assert.rejects(generate(form, "fixture", () => calls++, sleep));
  }
  assert.equal(calls, 0);
});
test("outage and exhausted credits fail without resubmission", async () => {
  for (const status of [503, 402, 429]) {
    let calls = 0;
    await assert.rejects(
      generate(
        fixture(),
        "fixture",
        async () => {
          calls++;
          return new Response("", { status });
        },
        sleep,
      ),
      /unavailable/,
    );
    assert.equal(calls, 1);
  }
});
test("failed or stuck job stops polling", async () => {
  for (const status of ["failed", "pending"]) {
    await assert.rejects(
      generate(
        fixture(),
        "fixture",
        async () => Response.json({ id: "test", status }),
        sleep,
      ),
      /failed|Timeout/,
    );
  }
});
