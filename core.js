// Shared deterministic exchange rules for the server and the browser rehearsal.
// Credentials, membership, storage and transaction ownership stay in exchange.js.
import { catalog } from "./public/model.js";
import { optimize } from "./solver.js";
function requireThat(ok, message = "Action no longer available", status = 409) {
  if (!ok) throw Object.assign(Error(message), { status });
}
const clean = (s, len = 36) => {
  requireThat(
    typeof s === "string" &&
      s.trim() &&
      s.length <= len &&
      !/[<>\x00-\x1F\x7F\u202a-\u202e\u2066-\u2069]/.test(s),
    "Use a short plain text label.",
    400,
  );
  return s.trim();
};
const live = (r) => r.status === "held";
const held = (room, who) =>
  room.swaps.find((r) => live(r) && r.people.includes(who));
const available = (room) =>
  room.items.filter((x) => x.active && !held(room, x.owner));
const plan = (room, who) =>
  optimize(available(room), room.ratings, who, room.minimum);
const pick = (room, id) => room.items.find((x) => x.id === id);
const names = [
  "You",
  "Maya",
  "Leo",
  "Nia",
  "Jules",
  "Ari",
  "Bea",
  "Sam",
  "Noor",
];
function makeRoom(demo, name) {
  const room = {
    keys: {},
    demo,
    people: demo ? names : [name],
    items: [],
    ratings: {},
    swaps: [],
    version: 1,
  };
  if (demo) {
    room.items = catalog.map((x) => ({ ...x, active: x.id !== 9 }));
    // Directed wishes. Saving Maya closes the first triangle.
    room.ratings = {
      Maya: { 1: 5, 9: 4, 2: 2 },
      Leo: { 8: 5, 4: 2 },
      Nia: { 8: 3 },
      Jules: { 2: 5 },
      Ari: { 5: 5 },
      Bea: { 4: 4, 6: 3 },
      Sam: { 7: 5 },
      Noor: { 5: 4 },
    };
  }
  return room;
}
function mutate(room, who, b, now, ttl, rand) {
  const mine = room.items.filter((x) => x.owner === who);
  const item = pick(room, b.id);
  const free = () =>
    requireThat(
      !held(room, who),
      "Cancel the current hold before changing your offer.",
    );
  const clear = (id) =>
    Object.values(room.ratings).forEach((m) => delete m[id]);
  switch (b.action) {
    case "policy": {
      free();
      requireThat(
        Number.isInteger(b.minimum) &&
          b.minimum >= 1 &&
          b.minimum <= 5 &&
          typeof b.batch === "boolean",
      );
      (room.minimum ??= {})[who] = b.minimum;
      (room.batch ??= {})[who] = b.batch;
      break;
    }
    case "edit":
    case "list": {
      free();
      const edit = b.action === "edit";
      if (edit)
        requireThat(
          item?.owner === who && item.id >= 10,
          "Only custom pieces can be edited.",
        );
      requireThat(edit || mine.length < 30, "Closet limit reached.");
      const pattern = catalog.find((x) => x.style === b.style);
      requireThat(
        pattern &&
          ["XS", "S", "M", "L", "XL", "XXL"].includes(b.size) &&
          [b.length, b.chest].every(
            (x) => Number.isInteger(x) && x >= 20 && x <= 250,
          ) &&
          typeof b.color === "string" &&
          /^#[0-9a-f]{6}$/i.test(b.color) &&
          ["Excellent", "Good", "Worn"].includes(b.condition),
        "Check the garment details.",
        400,
      );
      const x = {
        ...pattern,
        id: edit ? item.id : (room.next ?? 10),
        name: clean(b.name),
        owner: who,
        size: b.size,
        length: b.length,
        chest: b.chest,
        color: b.color,
        condition: b.condition,
        material: clean(b.note, 90),
        note: b.condition + " · " + clean(b.note, 90),
        active: edit ? item.active : mine.filter((x) => x.active).length < 3,
      };
      if (edit) {
        clear(item.id);
        Object.assign(item, x);
        break;
      }
      room.next = x.id + 1;

      room.items.push(x);
      break;
    }
    case "offer":
      free();
      requireThat(
        typeof b.pause === "boolean",
        "Specify the offer status.",
        400,
      );
      requireThat(item && item.owner === who);
      requireThat(
        b.pause || item.active || mine.filter((x) => x.active).length < 3,
        "Pause one of your three offers first.",
      );
      item.active = !b.pause;
      break;
    case "remove":
      free();
      requireThat(item && item.owner === who);
      clear(item.id);
      room.items = room.items.filter((x) => x !== item);
      break;
    case "rate": {
      free();
      requireThat(
        item?.active &&
          item.owner !== who &&
          !held(room, item.owner) &&
          Number.isInteger(b.score) &&
          b.score >= 0 &&
          b.score <= 5,
      );
      const prefs = (room.ratings[who] ??= {});
      if (b.score) prefs[item.id] = b.score;
      else delete prefs[item.id];
      break;
    }
    case "batch":
    case "reserve": {
      free();
      const result = plan(room, who);
      let groups;
      if (b.action === "batch") {
        groups = result.optimum.plan;
        requireThat(
          groups.length > 1 &&
            groups.some((r) => r.owners.includes(who)) &&
            groups.every((r) =>
              r.owners.every((name) => room.demo || room.batch?.[name]),
            ),
          "All selected members must opt into group holds.",
        );
      } else {
        const candidate = result.choices.find(
          (c) => JSON.stringify(c.ids) === JSON.stringify(b.ids),
        );
        requireThat(candidate, "Match changed. Review the latest choices.");
        groups = [candidate];
      }
      const batchId = b.action === "batch" ? rand() : undefined;
      for (const c of groups) {
        const people = c.ids.map((id) => pick(room, id).owner);
        requireThat(people.every((name) => !held(room, name)));
        room.swaps.unshift({
          id: rand(),
          batchId,
          created: now,
          people,
          items: c.ids.map((id) => ({ ...pick(room, id) })),
          until: now + ttl,
          status: "held",
          yes: [],
        });
      }
      break;
    }
    case "confirm":
    case "cancel": {
      const r = room.swaps.find((r) => r.id === b.id);
      requireThat(
        r?.people.includes(who) && live(r),
        "Hold expired or closed. Check your history.",
      );
      if (b.action === "cancel") {
        if (b.withdraw === true) {
          const incoming =
            r.items[(r.people.indexOf(who) + 1) % r.items.length];
          delete room.ratings[who][incoming.id];
        }
        r.status = "cancelled";
        r.closed = now;
        break;
      }
      if (!r.yes.includes(who)) r.yes.push(who);
      if (r.yes.length === r.people.length) {
        r.items.forEach(({ id, owner }, i) => {
          const x = pick(room, id);
          requireThat(x?.active && x.owner === owner);
          x.owner = r.people[(i + r.people.length - 1) % r.people.length];
          x.active = false;
          clear(id);
        });
        r.status = "completed";
        r.closed = now;
      }
      break;
    }
    default:
      requireThat(false, "Unknown action", 400);
  }
}
function view(room, who, code, now) {
  const { items, people, demo, version } = room;
  const busy = held(room, who);
  const active = available(room);
  const {
    optimum: { count, points, floor, plan: chosen },
    greedy,
    conflicts,
    choices,
    examined,
  } = plan(room, who);
  return {
    who,
    host: !demo && people[0] === who,
    inviteUntil:
      !demo && people[0] === who && room.invite?.until > now
        ? room.invite.until
        : null,
    people,
    demo,
    code,
    now,
    version,
    items: items
      .filter((x) => x.active || x.owner === who)
      .map((x) => ({ ...x, held: !!held(room, x.owner) })),
    swaps: room.swaps
      .filter((r) => r.people.includes(who))
      .map(({ batchId, ...swap }) => ({ ...swap, joint: !!batchId })),
    busy: !!busy,
    minimum: room.minimum?.[who] ?? 1,
    batch: !!room.batch?.[who],
    groupSizes: chosen.map((x) => x.ids.length),
    canBatch:
      chosen.length > 1 &&
      chosen.some((r) => r.owners.includes(who)) &&
      chosen.every((r) =>
        r.owners.every((name) => room.demo || room.batch?.[name]),
      ),
    greedy: { count: greedy.count, floor: greedy.floor, points: greedy.points },
    conflicts,
    ratings: room.ratings[who] || {},
    choices,
    examined,
    count,
    points,
    floor,
    active: active.length,
  };
}

export { clean, requireThat, makeRoom, live, held, mutate, view };
