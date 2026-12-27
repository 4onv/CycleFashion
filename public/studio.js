import { art } from "./art.js";
const $ = (s) => document.querySelector(s),
  D = $("dialog"),
  main = $("main");
let S = {},
  tab = "Rail",
  slide = 0,
  selected,
  filters = {},
  pending = false,
  toast,
  offset = 0,
  renderId = 0;
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const B = (a, label, id = "", cls = "") =>
  `<button type="button" class="${cls}" data-a="${a}" data-id="${esc(id)}">${label}</button>`;
const P = (a, label, id = "") => B(a, label, id, "primary");
const pic = (i, cls = "") =>
  `<span aria-hidden="true" class="cut ${cls}">${typeof i === "object" && i.id >= 10 ? art(i) : `<span class="fabric" style="background-image:url(${(i.id ?? i) === 0 ? "jacket" : "rack"}.webp);background-size:${(i.id ?? i) === 0 ? "100%" : "300%"};background-position:${(((i.id ?? i) - 1) % 3) * 50}% ${Math.floor(((i.id ?? i) - 1) / 3) * 50}%"></span>`}</span>`;
const item = (id) => S.items.find((x) => x.id === id);
const closet = () => S.items.filter((x) => x.owner === S.who);
const offer = () => closet().find((x) => x.active);
const current = () => S.swaps.find((r) => r.status === "held");
const options = (list) =>
  list.map((x) => `<option>${esc(x)}</option>`).join("");
const sizes = ["XS", "S", "M", "L", "XL", "XXL"];
function say(msg) {
  clearTimeout(toast);
  const node = D.open ? $("#issue") : $("#message");
  node.textContent = msg;
  toast = setTimeout(() => (node.textContent = ""), 5000);
}
function show(title, html) {
  $("#panel").innerHTML = '<h2 id="title">' + title + "</h2>" + html;
  $("#issue").textContent = "";
  if (!D.open) D.showModal();
  D.scrollTop = 0;
  $("#close").focus();
}
function go(t) {
  D.close();
  tab = t;
  filters = {};
  draw();
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
}
// Another tab may replace the shared session with an identical alias and revision.
const binding = () => (S.viewTag ? { "X-Cycle-View": S.viewTag } : {});
const sessions =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("cycle-logout")
    : null;
if (sessions)
  sessions.onmessage = (e) => {
    if (S.viewTag && e.data === S.viewTag) accept({});
  };
D.addEventListener("close", () => {
  if (!D.open) $("#panel").replaceChildren();
});
async function request(body) {
  const response = await fetch(
    "/api/room",
    body
      ? {
          method: "POST",
          headers: { ...binding(), "Content-Type": "application/json" },
          body: JSON.stringify({ version: S.version, as: S.who, ...body }),
        }
      : { headers: binding() },
  );
  if (response.status === 412) {
    accept({});
    throw Error("Session replaced in another tab. Reload to continue.");
  }
  if (response.status === 401) return {};
  const state = await response.json();
  if (!response.ok) throw Error(state.error);
  return state;
}
function accept(s) {
  S = { ...s };
  delete S.recovery;
  if (s.now) offset = s.now - Date.now();
  if (!s.who) {
    tab = "Rail";
    filters = {};
    selected = undefined;
    $("#panel").replaceChildren();
    D.close();
  }
  draw();
}
async function send(body, next) {
  if (pending) return;
  pending = true;
  try {
    const previous = S.viewTag;
    const s = await request(body);
    if (previous && previous !== S.viewTag) return;
    if (body?.action === "leave") sessions?.postMessage(previous);
    D.close();
    accept(s);
    if (!s.who) return;
    if (next) next();
    if (s.recovery)
      show(
        "Keep your key",
        `<p>Save this private key before leaving. Return with your alias, room code and key. Only the code goes to friends.</p><label>Room code<input readonly value="${s.code}"></label><label>Private key for ${esc(s.who)}<input readonly value="${s.recovery}"></label>${P("closet", "Open closet →")}`,
      );
  } catch (e) {
    if (/changed|expired|available/.test(e.message)) {
      D.close();
      try {
        accept(await request());
      } catch {}
    }
    if (!S.who && !$("nav button"))
      main.innerHTML =
        '<div class="wrap guide"><h2>Room unavailable</h2>' +
        B("sync", "Try again") +
        "</div>";
    say(e.message);
  } finally {
    pending = false;
  }
}
function access(mode) {
  const join = mode !== "create",
    resume = mode === "resume";
  show(
    resume ? "Welcome back" : join ? "Join a room" : "Start a room",
    `<p>Local exchange for up to 12 browser profiles on this computer. Use an alias. Everyone inside can see active listings and invite others.</p>
 <form data-form="${mode}"><label>Alias<input name="name" maxlength="20" required autocomplete="off"></label>
 ${join ? '<label>Room code<input required name="code" maxlength="36" autocomplete="off"></label>' : ""}
 ${resume ? '<label>Private key<input type="password" name="recovery" required maxlength="36" autocomplete="off"></label>' : ""}
 <button class="primary">${resume ? "Return" : join ? "Join" : "Create"} →</button></form>${B(resume ? "join" : "resume", resume ? "Join instead" : "Already a member?")}`,
  );
}
function room() {
  if (!S.who)
    return show(
      "Room access",
      P("create", "New room") +
        B("join", "Join") +
        B("resume", "Return with key"),
    );
  show(
    S.demo ? "Practice studio" : "Your room",
    `<p>${S.demo ? "Practice profiles are fictional. Leaving starts fresh next time." : "Share only the room code. To return you need the private key shown when you joined."}</p>
 ${S.demo ? S.people.map((x) => B("switch", esc(x), x, x === S.who ? "active" : "")).join("") : `<label>Invite code<input readonly value="${S.code}"></label><p>${S.people.map(esc).join(" · ")}</p>`}
 <p>Other members see active offers, not your ratings. Aggregate scores may reveal preferences. The server keeps exchanges in local SQLite storage. Sessions expire after seven days.</p>${B("leave", "Leave session")}`,
  );
}
function hero() {
  const pieces = [0, 1, 2, 3, 8],
    n = pieces[slide],
    name = [
      "Harbour jacket",
      "Saffron stripe",
      "Fern varsity",
      "Petal pullover",
      "Plum hoodie",
    ][slide];
  return `<section class="cover" aria-label="Waterloo clothing exchange"><div class="press">
 <div class="plate"></div><div class="stitches"></div>
 <div class="mast"><small>WATERLOO &nbsp; / &nbsp; CAMPUS EXCHANGE</small><small>VOL. 01 &nbsp;—&nbsp; CIRCULATION</small></div>
 <h1 class="statement"><span>Pass</span> <i>it on.</i></h1>
 <div class="folio"><span>One jacket.</span><i>Two more pieces.</i></div>
 <div class="ending"><h2>One <i>circle.</i></h2><p>You want Maya’s denim. She wants Leo’s knit. Leo wants your hoodie.</p></div>
 <div class="garments" aria-hidden="true"><div id="hood">${pic(8)}</div><div id="knit">${pic(1)}</div><div id="turn">${n ? '<div class="featured">' + pic(0) + "</div>" : ""}${pic(n)}</div></div>
 <svg class="thread" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M5 9 C150 53 313 -12 487 17 Q500 21 513 17 C687 -12 850 53 995 9"/><g fill="currentColor"><circle cx="5" cy="9" r="4"/><circle cx="500" cy="19" r="4"/><circle cx="995" cy="9" r="4"/></g></svg>
 <div class="credits">${["You → Leo", "Leo → Maya", "Maya → You"].map((x, i) => `<span><small>0${i + 1}</small> ${x}</span>`).join("")}</div>
 <div class="label" aria-live="polite"><small>LOOK &nbsp; 0${slide + 1} / 05</small><b>${name}</b></div>
 <div class="deck"><div class="blurb">Give a piece. Find a favourite.<br>Swap with two, three or four people.</div>
 <div class="cta">${P("practice", "Try a three-way swap →")}${B("create", "Create room")}</div>
 <div class="controls"><button aria-label="Previous garment" data-a="prev">←</button><button aria-label="Next garment" data-a="next">→</button></div></div>
 <div class="selvedge"><small>01</small><div><span></span></div><small>03</small></div></div></section>`;
}
function draw() {
  renderId++;
  $("nav").innerHTML = (
    S.who
      ? ["Rail", "Closet", "Circles", "History"]
      : ["How it works", "Join room"]
  )
    .map((t) =>
      B(
        t,
        t +
          (t === "Circles" ? " (" + (S.busy ? 1 : S.choices.length) + ")" : ""),
        "",
        t === tab ? "active" : "",
      ),
    )
    .join("");
  $("#profile").innerHTML = S.who
    ? B("room", (S.demo ? "Practice · " : "") + esc(S.who) + " ◉")
    : B("resume", "Member login →");
  if (!S.who) {
    main.innerHTML =
      hero() +
      `<section class="wrap colophon"><small>THE EXCHANGE &nbsp; / &nbsp; FIELD GUIDE</small><h2>From your <i>closet.</i></h2>
 <ol><li><b>01 / Offer</b><p>Describe a piece, choose a silhouette and add its measurements. Keep your photos private.</p></li><li><b>02 / Choose</b><p>Rate only pieces you would accept. See how each possible exchange affects the entire room.</p></li><li><b>03 / Confirm</b><p>Reserve a circle for ten minutes. Every owner must agree before any item changes hands.</p></li></ol>
 ${P("practice", "Try a three-way swap →")} ${B("join", "Join with a room code")}<p>AI garment studies · Fictional practice profiles · No purchases.</p></section>`;
  } else {
    main.innerHTML = `<div class="wrap inner"><div class="strap"><small>${S.demo ? "PRACTICE ROOM · FICTIONAL PROFILES" : "LOCAL ROOM · " + S.people.length + " MEMBERS"}</small>${B("sync", "Refresh ↻")}</div>
   ${S.busy && tab !== "Circles" ? P("Circles", "Review active hold →") : ""}
   ${tab === "Rail" ? rail() : tab === "Closet" ? wardrobe() : tab === "Circles" ? circles() : history()}</div>`;
    if (tab === "Rail") results();
  }
  motion();
  tick();
}
function rail() {
  return `<div class="spread"><h1>The <i>rail.</i></h1>${offer() ? B("closet", pic(offer()) + closet().filter((x) => x.active).length + " on offer →", "", "offering") : P("closet", "Choose your offer →")}</div>
 <div class="search"><label>Search<input id="q" type="search" placeholder="Piece, owner, fabric" value="${esc(filters.q || "")}"></label>
 ${Object.entries({
   category: ["All pieces", "Jackets", "Knits", "Tops"],
   size: ["All sizes", ...sizes],
   sort: ["By listing", "Most wanted by me", "Chest · smallest first"],
 })
   .map(
     ([k, v]) => `<label>${k}<select id="${k}">${options(v)}</select></label>`,
   )
   .join("")}
 <label><input type="checkbox" id="saved"> Rated only</label></div>
 <div id="results"></div>`;
}
function results() {
  for (const k of ["q", "size", "sort", "category", "saved"]) {
    const input = $("#" + k);
    if (k === "saved") input.checked = !!filters[k];
    else if (filters[k]) input.value = filters[k];
    input.oninput = () => {
      filters[k] = k === "saved" ? input.checked : input.value;
      results();
    };
  }
  const xs = S.items.filter(
    (x) =>
      x.owner !== S.who &&
      x.active &&
      (!filters.saved || S.ratings[x.id]) &&
      (!$("#size").selectedIndex || x.size === filters.size) &&
      (!$("#category").selectedIndex || x.category === filters.category) &&
      [x.name, x.owner, x.note]
        .join(" ")
        .toLowerCase()
        .includes((filters.q || "").trim().toLowerCase()),
  );
  if ($("#sort").selectedIndex === 1)
    xs.sort((a, b) => (S.ratings[b.id] || 0) - (S.ratings[a.id] || 0));
  if ($("#sort").selectedIndex === 2) xs.sort((a, b) => a.chest - b.chest);
  const list = $("#results");
  list.innerHTML =
    `<p role="status">${xs.length} pieces · Select to inspect and rate</p>` +
    (xs.length
      ? `<div class="rail"><div>${xs.map((x) => B("detail", pic(x) + `<span><b>${esc(x.name)}</b><br>${esc(x.owner)} · ${x.size} · ${x.chest} cm chest</span><strong>${x.held ? "Held" : S.ratings[x.id] ? S.ratings[x.id] + "/5" : "→"}</strong>`, x.id, "line")).join("")}</div><div class="spot"></div></div>`
      : "<p>No pieces here yet. Clear filters or invite someone with a listing.</p>" +
        B("Rail", "Clear filters") +
        B("room", "Room access"));
  if (xs.length) {
    function spot(x) {
      $(".spot").innerHTML = pic(x) + "<small>" + esc(x.note) + "</small>";
    }
    spot(xs[0]);
    document
      .querySelectorAll(".line")
      .forEach(
        (b) => (b.onpointerenter = b.onfocus = () => spot(item(+b.dataset.id))),
      );
  }
}
function wardrobe() {
  return `<div class="spread"><h1>My <i>closet.</i></h1>${S.busy ? "" : P("list", "+ List a piece")}</div>
 <p>Offer up to three pieces. Only one can trade per round. Received pieces stay private until you list them.</p>
 ${
   closet()
     .map(
       (x) =>
         `<div class="line">${pic(x)}<div><b>${esc(x.name)}</b> · ${x.size}<br>${x.active ? "On offer" : "Private"} · ${x.chest} × ${x.length} cm</div><div>${S.busy ? (current().items.some((i) => i.id === x.id) ? "Held" : "Locked") : B(x.active ? "pause" : "offer", x.active ? "Pause" : "Offer", x.id) + (x.id >= 10 ? B("edit", "Edit", x.id) : "") + B("remove", "Remove", x.id)}</div></div>`,
     )
     .join("") || "<p>No listings yet. Add your first garment above.</p>"
 }
 ${B("Rail", "Browse the rail →")}`;
}
function list(x) {
  show(
    x ? "Edit your piece" : "List your piece",
    `<p>Use a representative illustration. No names, contact details or photos. ${x ? "Saving clears ratings for this piece." : closet().filter((i) => i.active).length >= 3 ? "Three offers are active. This piece will be private." : "This piece will go on the rail."}</p>
 <form data-form="${x ? "edit" : "list"}"><div class="sample" aria-hidden="true"></div><label>Piece name<input name="name" maxlength="36" required></label>
 <div class="fields"><label>Silhouette<select name="style">${options(["coat", "stripe", "tee", "varsity", "hood", "flower", "cardi", "rugby"])}</select></label>
 <label>Colour<input type="color" name="color" value="#743548"></label><label>Size<select name="size">${options(sizes)}</select></label>
 <label>Condition<select name="condition">${options(["Excellent", "Good", "Worn"])}</select></label>
 <label>Chest around (cm)<input type="number" min="20" max="250" name="chest" required></label><label>Length (cm)<input type="number" min="20" max="250" name="length" required></label></div>
 <label>Material and flaws<input name="note" required maxlength="90"></label><button class="primary">Save piece →</button></form>`,
  );
  const f = $("dialog form");
  if (x) {
    f.dataset.item = x.id;
    const parts = x.note.split(" · ");
    for (const k of [
      "style",
      "name",
      "color",
      "size",
      "length",
      "chest",
      "condition",
      "note",
    ])
      f.elements.namedItem(k).value =
        k === "note"
          ? (x.material ?? parts.slice(1).join(" · "))
          : k === "condition"
            ? (x.condition ?? parts[0])
            : x[k];
  }
  const update = () =>
    ($(".sample").innerHTML = art({
      style: f.elements.namedItem("style").value,
      color: f.elements.namedItem("color").value,
    }));
  f.oninput = update;
  update();
}
function detail(x) {
  selected = x;
  show(
    esc(x.name),
    `<div class="split"><div class="photo">${pic(x)}<small>${x.id < 10 ? "AI garment study" : "Illustrative template"}</small></div>
 <div><small>${esc(x.owner)} / ${x.size}</small><p>${esc(x.note)}</p><p>Chest ${x.chest} cm · Length ${x.length} cm</p>
 <label>Compare chest circumference (cm)<input id="measure" type="number" min="20" max="250" placeholder="Your favourite garment"></label>
 <p id="diff" role="status">Compare garment to garment. No fit guarantee.</p>
 ${B("preview", "Illustrated try-on →")}${S.live ? B("ai", "Check Clothsy access →") : "<p>Clothsy offline · No key configured. No photo sent.</p>"}</div></div>
 ${
   S.busy || x.held
     ? "<p>Reserved. Ratings locked for this exchange.</p>"
     : `<form data-form="rate"><label>How much do you want it? Ratings at or above ${S.minimum}/5 enter matching.<select name="score">${[5, 4, 3, 2, 1, 0].map((n) => `<option value="${n}" ${S.ratings[x.id] === n ? "selected" : ""}>${n ? n + "/5" + (n === 5 ? " · First choice" : "") : "Remove preference"}</option>`).join("")}</select></label>
 <button class="primary">Save & find circles →</button></form>`
 }`,
  );
  $("#measure").oninput = (e) => {
    const v = e.target.valueAsNumber,
      d = x.chest - v;
    $("#diff").textContent =
      e.target.validity.valid && v
        ? d
          ? Math.abs(d) + " cm " + (d > 0 ? "larger" : "smaller") + " around."
          : "Same chest circumference."
        : "Use 20–250 cm.";
  };
}
function preview() {
  const x = selected;
  show(
    "Style study",
    `<div class="model">${art(x, true)}</div><label>Model silhouette<select id="build"><option value="1">Regular</option><option value=".92">Narrow</option><option value="1.1">Broad</option></select></label><p>Illustration only. Details and proportions may vary. No photo processed.</p>${P("detail", "Back to piece", x.id)}`,
  );
  $("#build").onchange = (e) =>
    ($(".model").innerHTML = art(x, true, +e.target.value));
}
async function probe() {
  const previous = selected;
  show(
    "Clothsy AI",
    "<p>Checking available credits before asking for a photo…</p>" +
      B("detail", "Return to piece", selected.id),
  );
  const panel = $("#panel").firstChild;
  try {
    const r = await fetch("/api/credits", {
      method: "POST",
      headers: binding(),
      body: "{}",
    });
    if (!r.ok) throw Error("Offline");
    const { ready } = await r.json();
    if (panel.isConnected && D.open && previous === selected) {
      if (ready) ai();
      else throw Error("Unavailable");
    }
  } catch {
    if (panel.isConnected && D.open)
      show(
        "Clothsy unavailable",
        "<p>No authorized credit confirmed. No photo sent. The local illustration is still available.</p>" +
          P("preview", "Use illustration"),
      );
  }
}
function ai() {
  show(
    "Clothsy AI",
    `<p>Use one authorized, non-private adult demo photo. No minors. Your image and the garment will go to Clothsy. A finished generation uses one credit. Result links last 24 hours. Closing this view won’t cancel a sent job.</p><form data-form="ai"><label>JPEG or PNG under 4 MB<input required type="file" name="person" accept="image/jpeg,image/png"></label>
 <label><input type="checkbox" name="consent" value="true" required> I have rights to both images and explicit consent from the adult shown for this use.</label>
 <button class="primary">Generate once</button></form><div role="status" id="aiResult"></div>${B("detail", "Return to piece", selected.id)}`,
  );
}
async function generate(data, form) {
  const x = selected,
    output = $("#aiResult"),
    button = form.querySelector("button");
  if (data.get("person").size > 4000000) return say("Photo exceeds 4 MB.");
  button.disabled = true;
  output.textContent = "Preparing garment…";
  try {
    const im = new Image();
    im.src =
      x.id >= 10
        ? "data:image/svg+xml;charset=utf-8," + encodeURIComponent(art(x))
        : x.id
          ? "rack.webp"
          : "jacket.webp";
    await im.decode();
    const can = document.createElement("canvas");
    can.width = can.height = 900;
    const ctx = can.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 900, 900);
    if (x.id > 0 && x.id < 10) {
      const size = im.naturalWidth / 3;
      ctx.drawImage(
        im,
        ((x.id - 1) % 3) * size,
        Math.floor((x.id - 1) / 3) * size,
        size,
        size,
        20,
        20,
        860,
        860,
      );
    } else ctx.drawImage(im, 20, 20, 860, 860);
    data.set("garment", await new Promise((r) => can.toBlob(r)), "item.png");
    data.set("id", x.id);
    data.set("version", S.version);
    data.set("as", S.who);
    if (!output.isConnected || !D.open) return;
    output.textContent = "Waiting for Clothsy…";
    const r = await fetch("/api/try", {
      method: "POST",
      headers: binding(),
      body: data,
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error);
    if (!output.isConnected || !D.open) return;
    const out = new Image();
    out.referrerPolicy = "no-referrer";
    out.alt = "AI-generated style preview";
    out.src = result.url;
    await out.decode();
    output.textContent = "AI-generated · Appearance only";
    output.append(out);
    form.reset();
  } catch (e) {
    output.textContent =
      e.message + " Return to the illustration or try later.";
  } finally {
    button.disabled = false;
  }
}
function route(xs, yes = []) {
  xs = [xs[0], ...xs.slice(1).reverse()];
  return `<ol class="chain">${xs
    .map((x, i) => {
      const to = xs[(i + 1) % xs.length].owner;
      return `<li>${pic(x)}<small>${esc(x.owner)} → ${esc(to)}</small><b>${esc(x.name)}</b>${yes.includes(x.owner) ? "<strong>✓ Confirmed</strong>" : ""}</li>`;
    })
    .join("")}</ol>`;
}
function circles() {
  const r = current();
  if (r) {
    const next = r.people.find((x) => !r.yes.includes(x));
    return `<h1>On <i>hold.</i></h1><p>${r.yes.length} of ${r.people.length} confirmed · <span id="clock"></span> left</p>
 ${route(r.items, r.yes)}
 <p>Confirm as <b>${esc(S.who)}</b> only when you agree to transfer your piece. The last confirmation changes every owner together.</p>
 ${!r.yes.includes(S.who) ? P("confirm", "Confirm as " + esc(S.who), r.id) : S.demo ? P("switch", "Switch to " + esc(next) + " →", next) : "<p>Waiting for others. Refresh to check progress.</p>"}
 ${B("cancel", "Cancel hold", r.id)}`;
  }
  const choices = S.choices;
  return `<div class="spread plan"><h1>Find your <i>circle.</i></h1>${B("policy", "My minimum · " + S.minimum + "/5 →")}</div>
 <div class="ledger"><span><small>Available offers</small><b>${S.active}</b></span><span><small>Eligible loops</small><b>${S.examined}</b></span><span><small>Direct first</small><b>${S.greedy.count} people</b></span><span><small>Joint plan</small><b>${S.count} people</b></span></div>
 <details class="explain"><summary>Compare the room plan · ${S.groupSizes.length} circles</summary>
 <p>${S.conflicts} pairs of possible loops share someone and cannot both happen. No one trades twice. If you like several pieces from one person we use your highest eligible rating, breaking ties by the oldest item.</p>
 <table><thead><tr><th>Method</th><th>People</th><th>Lowest</th><th>Points</th></tr></thead><tbody><tr><th>Direct first</th><td>${S.greedy.count}</td><td>${S.greedy.floor}/5</td><td>${S.greedy.points}</td></tr><tr><th>Joint plan</th><td>${S.count}</td><td>${S.floor}/5</td><td>${S.points}</td></tr></tbody></table>
 <p>The direct-first approach takes short loops first, breaking ties by lowest rating, then total points. The joint plan maximizes the number of people, then the lowest rating, then the sum across everyone. Choosing another loop changes the best remaining plan.</p>
 <p>${S.groupSizes.length ? "Best compatible group sizes: " + S.groupSizes.join(" + ") + ". " : ""}A normal reservation holds one circle. Group holds require everyone selected to opt in.</p>${S.canBatch ? P("batch", "Reserve the joint plan →") : ""}</details>
 ${choices.length ? '<div id="choices"></div>' : "<p>" + (offer() ? "No closed path to your piece yet. Rate another piece, or switch your offer." : "Choose an active offer to close a loop.") + "</p>" + P(offer() ? "Rail" : "closet", offer() ? "Explore the rail" : "Choose an offer")}`;
}
function more() {
  const target = $("#choices");
  if (!target) return;
  target.querySelector("button.more")?.remove();
  let start = target.querySelectorAll("section").length;
  for (const [i, c] of S.choices.entries()) {
    if (i < start || i >= start + 6) continue;
    const xs = c.ids.map(item);
    const trade = c.recommended
      ? "Best available balance"
      : c.count < S.count
        ? S.count - c.count + " fewer people matched"
        : c.floor < S.floor
          ? "Minimum rating drops to " + c.floor + "/5"
          : c.points < S.points
            ? S.points - c.points + " fewer total points"
            : "Same optimal score";
    target.insertAdjacentHTML(
      "beforeend",
      `<section class="proposal"><small>${c.recommended ? "RECOMMENDED" : "OPTION " + (i + 1)} &nbsp; / &nbsp; ${c.ids.length} PEOPLE</small>
   <h2>Receive ${esc(xs[1].name)}</h2>${route(xs)}
   <p>${trade}. Excludes ${c.blocked} overlapping loop${c.blocked === 1 ? "" : "s"}. Room outcome: ${c.count} people, ${c.floor}/5 floor, ${c.points} total points.</p>
   ${P("reserve", "Reserve for 10 minutes →", i)}</section>`,
    );
  }
  if (start + 6 < S.choices.length)
    target.insertAdjacentHTML("beforeend", B("more", "Show more", "", "more"));
}
function history() {
  const completed = S.swaps.filter((x) => x.status === "completed");
  const count = completed.length,
    distinct = new Set(
      completed.map(
        (r) => r.items[(r.people.indexOf(S.who) + 1) % r.items.length].id,
      ),
    ).size;
  return `<h1>After <i>the swap.</i></h1><p>${count} recorded transfers to you across ${distinct} distinct pieces. Each completed circle counts once. Physical handoffs and purchase decisions are unverified.</p>
 <div class="impact"><label>What share might replace a new purchase? <output id="share">50%</output><input id="rate" data-max="${distinct}" type="range" min="0" max="100" value="50" step="5"></label><h2 id="estimate" aria-live="polite">${distinct * 0.5} possible purchases displaced</h2><p>Range 0–${distinct}. Scenario = distinct pieces × assumed replacement share. Repeat receipts count once. No carbon, water or waste savings are claimed.</p></div>
 ${S.swaps.map((r) => `<details ${r === S.swaps[0] ? "open" : ""}><summary>${esc(r.status)} · ${r.people.length} people · ${new Date(r.closed || r.until - 600000).toLocaleString()}</summary>${route(r.items, r.yes)}</details>`).join("") || B("Rail", "Browse the rail →")}`;
}
function tick() {
  const t = $("#clock");
  if (!t) return;
  const secs = Math.max(
    0,
    Math.ceil((current().until - Date.now() - offset) / 1000),
  );
  t.textContent =
    Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0");
  if (!secs && !pending && Date.now() > (tick.retry || 0)) {
    tick.retry = Date.now() + 5000;
    send();
  }
}
function motion() {
  if ($("#choices")) more();
  if ($("#rate"))
    $("#rate").oninput = (e) => {
      $("#share").textContent = e.target.value + "%";
      $("#estimate").textContent =
        Number(((e.target.dataset.max * e.target.value) / 100).toFixed(2)) +
        " possible purchases displaced";
    };
  choreograph();
}
const reduced = matchMedia(
  "(prefers-reduced-motion: reduce), (max-height: 560px)",
);
function choreograph() {
  const cover = $(".cover");
  if (!cover) return;
  const stage = $(".press");
  const width = stage.clientWidth,
    height = stage.clientHeight;
  const narrow = width < 740;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const smooth = (x) => {
    const u = clamp(x);
    return u * u * (3 - 2 * u);
  };
  const p = reduced.matches
    ? 0
    : clamp(
        -cover.getBoundingClientRect().top /
          Math.max(1, cover.offsetHeight - height),
      );
  const leave = smooth(p / 0.38),
    reveal = smooth((p - 0.18) / 0.45),
    finish = smooth((p - 0.5) / 0.43);
  const drape = Math.sin(Math.PI * p);
  const base = $("#turn").offsetWidth;
  const vars = {
    leave,
    reveal,
    finish,
    progress: p,
    beat: Math.sin(Math.PI * smooth((p - 0.18) / 0.455)),
    settle: smooth((p - 0.745) / 0.2),
    stitch: smooth((p - 0.79) / 0.205),
    return: smooth((p - 0.05) / 0.225),
    title: smooth((p - 0.625) / 0.245),
  };
  for (const [k, v] of Object.entries(vars))
    stage.style.setProperty("--" + k, v);

  const target =
    Math.min(width * (narrow ? 0.281 : 0.256), height * 0.317) / base;
  function place(id, x, y, r, size, spin = 0) {
    $(id).style.transform =
      "translate3d(" +
      x * width +
      "px," +
      y * height +
      "px,0) perspective(1100px) rotateY(" +
      spin +
      "deg) rotate(" +
      r +
      "deg) scale(" +
      size +
      ")";
  }
  const spread = narrow ? 0.32 : 0.294;
  const dx = narrow ? 0.255 : 0.215;
  const y = narrow ? -0.028 : -0.005;
  place(
    "#hood",
    -dx * reveal - (spread - dx) * finish,
    0.125 * reveal - 0.11 * finish + y * finish,
    -33 * reveal + 26 * finish,
    0.54 + 0.19 * reveal + (target - 0.73) * finish,
    -24 * drape,
  );
  place(
    "#knit",
    dx * reveal * (1 - finish),
    -0.045 * reveal + 0.06 * finish + y * finish,
    28 * reveal - 25 * finish,
    0.56 + 0.17 * reveal + (target - 0.73) * finish,
    30 * drape,
  );
  place(
    "#turn",
    spread * finish,
    -0.024 + (narrow ? 0.07 : 0.02) * drape + (0.039 + y) * finish,
    -9 + 28 * drape + 16 * finish,
    1 - 0.27 * reveal + (target - 0.73) * finish,
    38 * drape,
  );
  const controls = $(".controls");
  // Move focus before the controls fade. Keep the user's garment on reverse scroll.
  if (p > 0.24 && controls.contains(document.activeElement))
    $(".cta .primary").focus({ preventScroll: true });
  controls.inert = p > 0.24;
}
let frame;
addEventListener(
  "scroll",
  () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        choreograph();
      });
  },
  { passive: true },
);
addEventListener("resize", choreograph);
reduced.addEventListener("change", choreograph);
// Preserve focus and in-progress forms when another participant acts.
setInterval(async () => {
  if (document.hidden || pending || !S.who || S.demo || D.open) return;
  const rev = renderId;
  try {
    const latest = await request();
    if (rev !== renderId || pending || D.open) return;
    if (!latest.who) return accept(latest);
    if (latest.version !== S.version) {
      const refresh = $("[data-a=sync]");
      if (refresh && !refresh.classList.contains("changed")) {
        refresh.classList.add("changed");
        refresh.textContent = "Updates · Refresh";
        say("Another member changed the room. Refresh to review.");
      }
    }
  } catch {}
}, 6000);
$("#logo").onclick = () => go("Rail");
$("#room").onclick = room;
$("#close").onclick = () => D.close();
$("#help").onclick = () =>
  show(
    "How it works",
    "<p>01 · Choose a piece to give in Closet. Offer up to three and exchange one.</p><p>02 · Rate pieces on the rail. Ratings at or above your minimum qualify. The matcher finds compatible circles across the room. In practice, rate the Harbour jacket to compare two possible routes.</p><p>03 · Reserve one circle for ten minutes. Every member must confirm. Anyone in it can cancel before completion.</p><p>Only practice mode lets you switch identities. In a local room each person uses a separate browser profile. No payments or shipping.</p>" +
      (!S.who ? P("practice", "Start practice") : B("Rail", "Return to rail")),
  );
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target,
    data = new FormData(form),
    action = form.dataset.form;
  if (action === "ai") return generate(data, form);
  if (action === "rate")
    return send({ action, id: selected.id, score: +data.get("score") }, () =>
      go("Circles"),
    );
  const body = { action, ...Object.fromEntries(data) };
  if (action === "policy") {
    body.minimum = +body.minimum;
    body.batch = data.has("batch");
  }
  if (action === "edit") body.id = +form.dataset.item;
  if (action === "list" || action === "edit") {
    body.length = +body.length;
    body.chest = +body.chest;
  }
  send(body, () =>
    go(
      action === "policy"
        ? "Circles"
        : action === "list" || action === "edit"
          ? "Closet"
          : "Rail",
    ),
  );
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const { a, id } = b.dataset;
  if (["Rail", "Closet", "Circles", "History"].includes(a)) return go(a);
  switch (a) {
    case "How it works":
      return $("#help").click();
    case "room":
      return room();
    case "practice":
      return send({ action: "demo" }, () => {
        go("Rail");
        detail(item(0));
      });
    case "Join room":
      return access("join");
    case "create":
    case "join":
    case "resume":
      return access(a);
    case "next":
    case "prev":
      slide = (slide + (a === "next" ? 1 : 4)) % 5;
      $(".cover").outerHTML = hero();
      $("#turn").classList.add("change");
      choreograph();
      $('[data-a="' + a + '"]').focus({ preventScroll: true });
      return;
    case "switch":
      return send({ action: a, who: id }, () =>
        go(S.busy ? "Circles" : "Rail"),
      );
    case "sync":
      return send();
    case "leave":
      return show(
        "Leave this session?",
        "<p>" +
          (S.demo
            ? "This practice circle cannot be reopened."
            : "Keep your alias, room code and personal key to return. Any active reservation can still expire.") +
          "</p>" +
          P("logout", "Leave session"),
      );
    case "logout":
      return send({ action: "leave" });
    case "closet":
      return go("Closet");
    case "edit":
      return list(item(+id));
    case "list":
      return list();
    case "offer":
    case "pause":
      return send({ action: "offer", id: +id, pause: a === "pause" });
    case "remove":
      return show("Remove listing?", P("delete", "Remove from closet", id));
    case "delete":
      return send({ action: "remove", id: +id });
    case "detail":
      return detail(item(+id));
    case "preview":
      return preview();
    case "ai":
      return probe();
    case "more":
      return more();
    case "policy":
      return show(
        "Matching rules",
        `<form data-form="policy"><label>My minimum acceptable rating<select name="minimum">${[1, 2, 3, 4, 5].map((n) => '<option value="' + n + '" ' + (S.minimum === n ? "selected" : "") + ">" + n + " / 5</option>").join("")}</select></label><p>Only pieces you have rated at or above this threshold can match. Existing ratings are kept.</p>${S.demo ? "Practice members allow group reservations." : '<label><input type="checkbox" name="batch" ' + (S.batch ? "checked" : "") + "> Allow my offers to enter group reservations. Each person must still confirm.</label>"}<button class="primary">Apply rules</button></form>`,
      );
    case "batch":
      return show(
        "Reserve together?",
        `<p>Hold the recommended set of ${S.groupSizes.length} circles for ${S.count} people for ten minutes. Every participant has allowed group holds. Confirmations and cancellation are separate for each circle.</p>${P("batchGo", "Reserve all " + S.count + " places")}`,
      );
    case "batchGo":
      return send({ action: "batch" }, () => go("Circles"));
    case "reserve":
      return send({ action: a, ids: S.choices[+id].ids }, () => go("Circles"));
    case "cancel":
      return show(
        "Release all pieces?",
        '<p>Everyone in this circle keeps their piece. Any other circles stay reserved.</p><label><input type="checkbox" id="withdraw" ' +
          (S.demo ? "" : "checked") +
          "> Remove my rating for the incoming piece so this swap cannot be reserved again.</label>" +
          P("release", "Cancel this hold", id),
      );
    case "release":
      return send(
        { action: "cancel", id, withdraw: $("#withdraw").checked },
        () => go("History"),
      );
    case "confirm":
      return send({ action: a, id }, () => {
        if (!S.busy) {
          go("History");
          say("Circle complete. Your new piece is in Closet.");
        }
      });
  }
});
setInterval(tick, 1000);
send();
