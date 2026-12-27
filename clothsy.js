import { randomUUID } from "node:crypto";
import { catalog } from "./public/model.js";
export async function generate(
  form,
  key,
  send = fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  listing,
  authorize = () => {},
) {
  if (!key) throw Error("Disabled");
  if (form.get("consent") !== "true") throw Error("Consent required");
  const item = listing ?? catalog[form.get("id")];
  if (!item || !Number.isInteger(item.id)) throw Error("Unknown item");
  const files = ["person", "garment"].map((k) => form.get(k));
  for (const file of files) {
    if (!(file instanceof File) || file.size > 4000000 || !file.size)
      throw Error("Invalid image");
    const head = Buffer.from(await file.slice(0, 8).arrayBuffer()).toString(
      "hex",
    );
    if (!(
      (file.type === "image/png" && head === "89504e470d0a1a0a") ||
      (file.type === "image/jpeg" && head.startsWith("ffd8ff"))
    ))
      throw Error("Invalid image");
  }
  const signal = AbortSignal.timeout(85000);
  async function call(path, body) {
    // Recheck locally before each upload, launch and poll. No automatic
    // retry can bypass revocation after an earlier request.
    authorize(path);
    signal.throwIfAborted();
    const headers = { Authorization: "Bearer " + key };
    if (path === "tryons") headers["Idempotency-Key"] = randomUUID();
    if (typeof body === "string") headers["Content-Type"] = "application/json";
    const response = await send(
      "https://api.clothsyai.fabricvton.com/api/v1/" + path,
      {
        headers,
        body,
        method: body ? "POST" : "GET",
        signal,
        redirect: "error",
      },
    );
    if (!response.ok) {
      const error = Error("Provider unavailable");
      error.statusCode = response.status;
      error.retry = Number(response.headers.get("Retry-After") || 3);
      throw error;
    }
    return response.json();
  }
  const ids = [];
  for (const file of files) {
    const data = new FormData();
    data.set(
      "file",
      file,
      file.type === "image/png" ? "image.png" : "image.jpg",
    );
    const { id } = await call("images", data);
    if (
      typeof id !== "string" ||
      !id.trim() ||
      id !== id.trim() ||
      ids.includes(id)
    )
      throw Error("Upload failed");
    ids.push(id);
  }
  const { id } = await call(
    "tryons",
    JSON.stringify({
      personImageId: ids[0],
      garmentImageId: ids[1],
      title: item.name + " " + item.category,
      consent: true,
    }),
  );
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(id))
    throw Error("Missing job");
  for (let i = 0; i < 26; i++) {
    await sleep(2500);
    let job;
    try {
      job = await call("tryons/" + encodeURIComponent(id));
    } catch (e) {
      if (
        ![429, 500, 503].includes(e.statusCode) ||
        !(e.retry >= 0 && e.retry <= 10) ||
        signal.aborted
      )
        throw e;
      await sleep(e.retry * 1000);
      continue;
    }
    if (job?.id !== id || !["pending", "success"].includes(job.status))
      throw Error("Generation failed");
    if (job.status === "success") {
      if (typeof job.resultUrl !== "string") throw Error("Invalid result");
      if (!/^https:\/\//i.test(job.resultUrl) || /[\s\\]/.test(job.resultUrl))
        throw Error("Invalid result");
      const result = new URL(job.resultUrl);
      if (
        result.protocol !== "https:" ||
        result.username ||
        result.password ||
        result.port
      )
        throw Error("Invalid result");
      return job.resultUrl;
    }
  }
  throw Error("Timeout");
}

export async function hasCredit(key, send = fetch) {
  if (!key) return false;
  const r = await send("https://api.clothsyai.fabricvton.com/api/v1/account", {
    headers: { Authorization: "Bearer " + key },
    signal: AbortSignal.timeout(6000),
    redirect: "error",
  });
  if (!r.ok) return false;
  const { credits, scope } = await r.json();
  return (
    ["key", "account"].includes(scope) &&
    Number.isSafeInteger(credits) &&
    credits > 0
  );
}
