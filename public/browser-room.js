// Practice only. A tab holds a single fictional room. There is intentionally
// no login, network, account key, provider request or shared-device security.
import { makeRoom, mutate, view, requireThat } from "../core.js";
const storageKey = "cyclefashion:rehearsal:1";
const tenMinutes = 600000;
const id = () => crypto.randomUUID().replaceAll("-", "");
export function rehearsal(storage, clock = Date.now) {
  let saved;
  try {
    const temp = JSON.parse(storage?.getItem(storageKey) ?? "null");
    if (
      temp?.room?.demo === true &&
      temp.room.people.includes(temp.who) &&
      temp.room.people.length <= 12 &&
      temp.room.items.length <= 360 &&
      temp.room.swaps.length <= 128
    ) {
      view(temp.room, temp.who, null, clock());
      saved = temp;
    }
  } catch {}
  let persistent = !!storage;
  function commit(next) {
    saved = next;
    try {
      if (next) storage?.setItem(storageKey, JSON.stringify(next));
      else storage?.removeItem(storageKey);
    } catch {
      persistent = false;
      try {
        storage?.removeItem(storageKey);
      } catch {}
    }
  }
  return (body = {}) => {
    const now = clock();
    if (body.action === "leave") {
      commit(null);
      return {};
    }
    if (body.action === "demo" || body.action === "table") {
      const room = makeRoom(true);
      if (body.action === "table") {
        requireThat(
          Number.isInteger(body.seats) && body.seats >= 2 && body.seats <= 12,
        );
        room.people = [...room.people, "Tala", "Kai", "Eli"].slice(
          0,
          body.seats,
        );
        room.items = [];
        room.ratings = {};
      }
      commit({ room, who: room.people[0] });
    } else if (!saved) return {};
    else {
      const next = structuredClone(saved);
      const { room, who } = next;
      let expired = false;
      for (const r of room.swaps)
        if (r.status === "held" && r.until <= now) {
          r.status = "expired";
          r.closed = r.until;
          expired = true;
        }
      if (expired) {
        room.version++;
        commit(next);
        if (body.action)
          throw Error("Hold expired. Review the refreshed exchange.");
      }
      if (body.action) {
        requireThat(
          body.as === who && body.version === room.version,
          "Room changed. Review the refreshed exchange.",
        );
        if (body.action === "switch") {
          requireThat(room.people.includes(body.who));
          next.who = body.who;
        } else {
          mutate(room, who, body, now, tenMinutes, id);
          let closed = 0;
          room.swaps = room.swaps.filter(
            (r) => r.status === "held" || ++closed <= 122,
          );
        }
        room.version++;
        commit(next);
      }
    }
    return {
      ...view(saved.room, saved.who, null, now),
      persistent,
      live: false,
    };
  };
}
let storage;
try {
  storage = window.sessionStorage;
} catch {}
export const localRoom = rehearsal(storage);
