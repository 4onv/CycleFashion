import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { exchange } from "./exchange.js";
import { generate, hasCredit } from "./clothsy.js";
// Non-secret tab binding. The HttpOnly cookie remains the sole credential.
const tag = (token) =>
  token
    ? createHash("sha256")
        .update("view/" + token)
        .digest("hex")
        .slice(0, 24)
    : "";
import { limiter } from "./limits.js";
const limit = limiter();
const port = Number(process.env.PORT || 4178),
  key = process.env.CLOTHSY_API_KEY;
const bank = exchange(process.env.CYCLE_DB || "cycle.sqlite");
const files = [
  "show.html",
  "style.css",
  "show.css",
  "CycleFashion.png",
  "art.js",
  "textile.js",
  "studio.js",
  "rack.webp",
  "jacket.webp",
];
let busy = false;
createServer(async (req, res) => {
  const json = (code, obj) =>
    res
      .writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(obj));
  const host = req.headers.host;
  if (!["localhost:" + port, "127.0.0.1:" + port].includes(host))
    return json(403, { error: "Local only" });
  const token =
    (req.headers.cookie || "").match(
      /(?:^|; )cycle=([a-f0-9]{36})(?:;|$)/,
    )?.[1] || "";
  const cookie = (value, ttl) =>
    res.setHeader(
      "Set-Cookie",
      "cycle=" + value + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" + ttl,
    );
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const limited = (kind, subject) => {
    const seconds = limit(kind, subject);
    if (!seconds) return false;
    res.setHeader("Retry-After", String(seconds));
    json(429, {
      error: "Too many requests. Try again in " + seconds + " seconds.",
    });
    return true;
  };
  if (req.url.startsWith("/api/") && limited("total")) return;
  const binding = req.headers["x-cycle-view"];
  if (binding !== undefined && binding !== tag(token))
    return json(412, {
      error: "Session replaced. Reload to open the current session.",
    });
  try {
    if (req.method === "POST") {
      if (req.headers.origin !== "http://" + host)
        return json(403, { error: "Local only" });
      if (limited("write", tag(token))) return;
      const image = req.url === "/api/try";
      if (!(Number(req.headers["content-length"]) <= (image ? 8100000 : 4096)))
        return json(413, { error: "Size limit" });
      const request = new Request("http://" + host, {
        method: "POST",
        headers: req.headers,
        body: req,
        duplex: "half",
      });
      if (req.url === "/api/credits") {
        bank.revision(token);
        if (limited("credits", tag(token))) return;
        return json(200, { ready: await hasCredit(key).catch(() => false) });
      }
      if (image) {
        if (limited("try", tag(token))) return;
        bank.revision(token);
        if (!key || busy)
          return json(503, { error: "Provider unavailable or busy." });
        if (limited("provider")) return;
        busy = true;
        try {
          const form = await request.formData();
          const { state } = bank.call(token);
          if (
            ["person", "garment", "consent", "id", "version", "as"].some(
              (k) => form.getAll(k).length !== 1,
            ) ||
            !/^(0|[1-9]\d*)$/.test(form.get("id"))
          )
            return json(400, { error: "Missing or ambiguous preview fields." });
          if (
            form.get("version") !== String(state.version) ||
            form.get("as") !== state.who
          )
            return json(409, {
              error: "Room changed. Refresh before sending any image.",
            });
          const x = state.items.find(
            (x) => x.id === Number(form.get("id")) && x.active,
          );
          if (!x || form.get("consent") !== "true")
            return json(400, { error: "Check the active item and consent." });
          if (!(await hasCredit(key).catch(() => false)))
            return json(503, {
              error: "No credit confirmed. No image sent to Clothsy.",
            });
          if (bank.revision(token).version !== state.version)
            return json(409, {
              error: "Room changed before upload. No photo sent to Clothsy.",
            });
          // Up to and including launch, require the exact scene the
          // member reviewed. Once launched, allow unrelated room updates
          // but never release a private provider URL to a revoked session.
          function authorize(path) {
            const current = bank.previewSession(token);
            if (
              current.who !== state.who ||
              ((path === "tryons" || path === "images") &&
                state.version !== current.version)
            )
              throw Error("Preview authorization changed");
          }
          const url = await generate(
            form,
            key,
            fetch,
            undefined,
            {
              name: x.style,
              category: x.category,
              id: x.id,
            },
            authorize,
          );
          authorize("result");
          return json(200, { url });
        } catch (e) {
          return json(502, {
            error:
              {
                402: "Credits exhausted.",
                429: "Rate limit reached. Please wait.",
                422: "Image rejected. Check the garment and adult demo photo.",
                401: "Key unavailable.",
              }[e.statusCode] ||
              "No preview returned. Check the service before retrying.",
          });
        } finally {
          busy = false;
        }
      }
      if (req.url !== "/api/room") return json(404, { error: "Missing" });
      const body = await request.json();
      if (!body || Array.isArray(body) || typeof body !== "object")
        return json(400, { error: "Use a room request." });
      if (
        ["demo", "create", "join", "resume"].includes(body.action) &&
        limited("start")
      )
        return;
      if (body.action === "leave") {
        bank.leave(token);
        cookie("", 0);
        return json(200, {});
      }
      const result = bank.call(token, body);
      if (result.token) cookie(result.token, 604800);
      return json(200, {
        ...result.state,
        viewTag: tag(result.token || token),
        recovery: result.recovery,
        invitation: result.invitation,
        live: !!key,
      });
    }
    if (req.url.startsWith("/api/")) {
      if (req.method !== "GET")
        return json(405, { error: "Method not allowed." });
      if (limited("read", tag(token))) return;
      if (req.url === "/api/events")
        return json(200, { events: bank.events(token) });
      if (req.url === "/api/revision") return json(200, bank.revision(token));
    }
    if (req.url === "/api/room") {
      if (!token) return json(200, {});
      return json(200, {
        ...bank.call(token).state,
        viewTag: tag(token),
        live: !!key,
      });
    }
    const file = req.url === "/" ? "show.html" : req.url.slice(1);
    if (req.method !== "GET" || !files.includes(file))
      return json(404, { error: "Missing" });
    const type = {
      png: "image/png",
      webp: "image/webp",
      html: "text/html",
      css: "text/css",
      js: "text/javascript",
    }[file.split(".").pop()];
    const bytes = await readFile(new URL("./public/" + file, import.meta.url));
    res
      .writeHead(200, {
        "Content-Type": type,
        "Content-Security-Policy":
          "default-src 'self'; img-src https: data: 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      })
      .end(bytes);
  } catch (e) {
    json(e.status || 400, {
      error: e.status ? e.message : "Could not process request.",
    });
  }
}).listen(port, "127.0.0.1", () =>
  console.log("CycleFashion at http://127.0.0.1:" + port),
);
