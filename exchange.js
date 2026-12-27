import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import {
  clean,
  requireThat,
  makeRoom,
  live,
  held,
  mutate,
  view,
} from "./core.js";
const rand = () => randomBytes(18).toString("hex");
const digest = (x) => createHash("sha256").update(x).digest("hex");
const day = 86400000;
const inviteTTL = 15 * 60000;
const memberId = (code, who) => digest(JSON.stringify([code, who]));
const normalized = (s) =>
  s.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
const badInvite = "Invitation invalid, expired or already used.";
export function exchange(file = ":memory:", ttl = 600000) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,code TEXT,pseudonym TEXT,expires INTEGER);
 CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
 CREATE TABLE IF NOT EXISTS admission(code TEXT PRIMARY KEY,hash TEXT NOT NULL UNIQUE,until INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS journal(seq INTEGER PRIMARY KEY AUTOINCREMENT,member TEXT NOT NULL,at INTEGER NOT NULL,kind TEXT NOT NULL,ref TEXT);
 CREATE INDEX IF NOT EXISTS private_journal ON journal(member,seq);
 CREATE TABLE IF NOT EXISTS rehearsals(code TEXT PRIMARY KEY,expires INTEGER NOT NULL);`);
  function transaction(work) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw e;
    }
  }
  function auth(token, now) {
    return (
      token &&
      db
        .prepare("SELECT * FROM sessions WHERE hash=? AND expires>?")
        .get(digest(token), now)
    );
  }
  // Write only allowlisted verbs and short receipt references. No free text,
  // room codes, garment details, ratings, names, keys or provider payloads.
  function record(code, who, at, kind, swap) {
    const member = memberId(code, who);
    db.prepare("INSERT INTO journal(member,at,kind,ref) VALUES(?,?,?,?)").run(
      member,
      at,
      kind,
      swap ? swap.id.slice(0, 10) : null,
    );
    db.prepare(
      "DELETE FROM journal WHERE member=? AND seq <= (SELECT seq FROM journal WHERE member=? ORDER BY seq DESC LIMIT 1 OFFSET 128)",
    ).run(member, member);
  }
  function events(token, clock = Date.now) {
    const session = auth(token, clock());
    requireThat(session, "Start a session.", 401);
    return db
      .prepare(
        "SELECT at,kind,ref FROM journal WHERE member=? ORDER BY seq DESC",
      )
      .all(memberId(session.code, session.pseudonym));
  }
  function prune(now) {
    db.prepare("DELETE FROM sessions WHERE expires<=?").run(now);
    db.prepare("DELETE FROM admission WHERE until<=?").run(now);
    db.prepare(
      "DELETE FROM rooms WHERE code IN (SELECT code FROM rehearsals WHERE expires<=?)",
    ).run(now);
    db.prepare("DELETE FROM rehearsals WHERE expires<=?").run(now);
  }
  function call(token, b = {}, clock = Date.now, revisionOnly = false) {
    const result = transaction(() => {
      const now = clock(),
        session = auth(token, now);
      let code = session?.code,
        who = session?.pseudonym,
        newToken,
        invitation,
        recovery;
      const start = ["demo", "create", "join", "resume"].includes(b.action);
      if (start) {
        requireThat(!session, "Leave this session first.");
        prune(now);
        who = b.action === "demo" ? "You" : clean(b.name, 20);
        requireThat(
          !(who in Object.prototype) &&
            normalized(who).length &&
            !/[\u200b-\u200f\ufeff]/.test(who),
          "Choose a different alias.",
          400,
        );
        if (b.action === "join") {
          const invite = db
            .prepare("SELECT code FROM admission WHERE hash=? AND until>?")
            .get(digest(clean(b.code, 40)), now);
          requireThat(invite, badInvite, 403);
          code = invite.code;
        } else if (b.action === "resume") {
          code = clean(b.code, 40);
        } else {
          code = rand();
          const practice = b.action === "demo";
          if (practice) {
            requireThat(
              db.prepare("SELECT count(*) AS n FROM rehearsals").get().n < 128,
              "Practice room capacity reached.",
              429,
            );
            db.prepare("INSERT INTO rehearsals VALUES(?,?)").run(
              code,
              now + day * 7,
            );
          }
          db.prepare("INSERT INTO rooms VALUES(?,?)").run(
            code,
            JSON.stringify(makeRoom(practice, who)),
          );
        }
        newToken = rand();
      } else requireThat(session, "Start a session.", 401);
      const row = db.prepare("SELECT data FROM rooms WHERE code=?").get(code);
      requireThat(
        row,
        b.action === "resume" ? "Invalid member key." : "Room unavailable.",
        403,
      );
      const room = JSON.parse(row.data);
      const log = (kind, participant = who, swap, when = now) => {
        if (!room.demo) record(code, participant, when, kind, swap);
      };
      function persist() {
        room.version++;
        let closed = 0;
        room.swaps = room.swaps.filter(
          (s) => live(s) || s.status === "completed" || ++closed <= 100,
        );
        db.prepare("UPDATE rooms SET data=? WHERE code=?").run(
          JSON.stringify(room),
          code,
        );
      }
      if (b.action === "resume") {
        requireThat(
          !room.demo && room.keys[who] === digest(clean(b.recovery, 40)),
          "Invalid member key.",
          403,
        );
      }
      let dirty = false;
      for (const r of room.swaps)
        if (live(r) && r.until <= now) {
          r.status = "expired";
          r.closed = r.until;
          for (const person of r.people) log("expired", person, r, r.until);
          dirty = true;
        }
      if (dirty && !start && b.action && b.action !== "switch") {
        persist();
        return { expired: true };
      }
      if (b.action === "join") {
        requireThat(!room.demo && room.people.length < 12, "Room full.");
        requireThat(
          !room.people.some((x) => normalized(x) === normalized(who)),
          "Alias already taken.",
        );
        room.people.push(who);
        db.prepare("DELETE FROM admission WHERE code=?").run(code);
        delete room.invite;
        log("admitted", room.people[0]);
      }
      if (["create", "join"].includes(b.action)) {
        recovery = rand();
        room.keys[who] = digest(recovery);
        dirty = true;
      }
      if (start) {
        // Limit the number of active sessions per member, retaining the newest.
        db.prepare(
          "DELETE FROM sessions WHERE hash IN (SELECT hash FROM sessions WHERE code=? AND pseudonym=? ORDER BY expires DESC,rowid DESC LIMIT -1 OFFSET 3)",
        ).run(code, who);
        db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run(
          digest(newToken),
          code,
          who,
          now + day * 7,
        );
        log(b.action);
      } else if (b.action === "switch") {
        requireThat(
          room.demo && room.people.includes(b.who),
          "Only practice profiles can switch.",
          403,
        );
        who = b.who;
        db.prepare("UPDATE sessions SET pseudonym=? WHERE hash=?").run(
          who,
          digest(token),
        );
      } else if (b.action) {
        requireThat(b.as === who, "Profile changed. Refresh and try again.");
        requireThat(
          room.version === b.version,
          "Room changed. Review the refreshed exchange.",
        );
        if (["invite", "revoke"].includes(b.action)) {
          requireThat(
            !room.demo && who === room.people[0],
            "Only the room host can invite.",
            403,
          );
          db.prepare("DELETE FROM admission WHERE code=?").run(code);
          delete room.invite;
          if (b.action === "invite") {
            requireThat(room.people.length < 12, "Room full.");
            invitation = rand();
            room.invite = { until: now + inviteTTL };
            db.prepare("INSERT INTO admission VALUES(?,?,?)").run(
              code,
              digest(invitation),
              room.invite.until,
            );
          }
          log(b.action);
        } else if (b.action === "rotate") {
          requireThat(
            !room.demo && room.keys[who] === digest(clean(b.recovery, 40)),
            "Invalid member key.",
            403,
          );
          recovery = rand();
          room.keys[who] = digest(recovery);
          db.prepare("DELETE FROM sessions WHERE code=? AND pseudonym=?").run(
            code,
            who,
          );
          newToken = rand();
          db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run(
            digest(newToken),
            code,
            who,
            now + day * 7,
          );
          log("rotate");
        } else {
          const old = room.swaps.length,
            active = held(room, who),
            voted = active?.yes.includes(who);
          mutate(room, who, b, now, ttl, rand);
          if (room.swaps.length > old) {
            for (const r of room.swaps.slice(0, room.swaps.length - old))
              for (const name of r.people)
                log(r.batchId ? "batch" : "reserve", name, r);
          } else if (b.action === "confirm" || b.action === "cancel") {
            if (b.action === "confirm" && !voted) log("confirm", who, active);
            if (!live(active))
              for (const name of active.people)
                log(active.status, name, active);
          } else log(b.action === "offer" && b.pause ? "pause" : b.action);
        }
        dirty = true;
      }
      if (dirty) persist();
      return { room, who, code, now, recovery, invitation, newToken };
    });
    requireThat(
      !result.expired,
      "Hold expired. Review the refreshed exchange.",
    );
    const { room, who, code, now, recovery, invitation, newToken } = result;
    if (revisionOnly) return { version: room.version, now, who };
    return {
      recovery,
      invitation,
      state: view(room, who, room.demo ? null : code, now),
      token: newToken,
    };
  }
  return {
    call,
    events,
    revision: (token, clock) => {
      const { version, now } = call(token, {}, clock, true);
      return { version, now };
    },
    previewSession: (token) => call(token, {}, undefined, true),
    close: () => db.close(),
    leave: (token) =>
      transaction(() => {
        const session = auth(token, Date.now());
        if (
          session &&
          !db.prepare("SELECT 1 FROM rehearsals WHERE code=?").get(session.code)
        )
          record(session.code, session.pseudonym, Date.now(), "leave");
        db.prepare("DELETE FROM sessions WHERE hash=?").run(digest(token));
      }),
  };
}
