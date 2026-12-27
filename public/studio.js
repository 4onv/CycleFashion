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
async function request(body) {
  const response = await fetch(
    "/api/room",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version: S.version, as: S.who, ...body }),
        }
      : {},
  );
  if (response.status === 401) return {};
  const state = await response.json();
  if (!response.ok) throw Error(state.error);
  return state;
}
function accept(s) {
  S = s;
  if (s.now) offset = s.now - Date.now();
  if (!s.who) {
    tab = "Rail";
    D.close();
  }
  draw();
}
async function send(body, next) {
  if (pending) return;
  pending = true;
  try {
    const s = await request(body);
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
 <p>Ratings are private, but match scores can reveal preferences. The server keeps exchanges in local SQLite storage. Sessions expire after seven days.</p>${B("leave", "Leave session")}`,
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
  return `<section class="cover"><div class="wrap scene">
 <div class="copy"><small><span class="dot"></span> WATERLOO &nbsp; / &nbsp; CLOTHING EXCHANGE</small>
 <h1>Wear it.<br><i>Pass it on.</i></h1>
 <p>Trade a piece you own for one you love. If two people can’t trade directly, find a circle of three or four.</p>
 <div>${P(S.who ? "rack" : "practice", S.who ? "Explore the rail ↓" : "Try a three-way swap →")}${B(S.who ? "closet" : "create", S.who ? "My closet" : "Create room")}</div>
 </div>
 <div class="stage"><div class="orbit"></div><div id="turn">${pic(n)}</div><div class="label" aria-live="polite"><small>Nº 0${slide + 1} / 05</small><b>${name}</b></div><div class="arrows"><button aria-label="Previous garment" data-a="prev">←</button><button aria-label="Next garment" data-a="next">→</button></div></div></div></section>`;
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
      `<section class="wrap guide"><small>THE HANDOFF &nbsp; / &nbsp; 01—03</small><h2>Three pieces. One circle.</h2><div class="handoff">${["You → Leo", "Leo → Maya", "Maya → You"].map((x, i) => `<div>${pic([8, 1, 0][i])}<b>${x}</b><p>${["Your hoodie starts the trade.", "Leo passes on the stripe knit.", "Maya’s denim ends up with you."][i]}</p></div>`).join("")}</div>${P("practice", "Open the practice rail →")} ${B("join", "Join with a room code")}<p>Original AI garment studies · Fictional practice profiles · No purchases.</p></section>`;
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
  return `<div class="spread"><h1>The <i>rail.</i></h1>${offer() ? B("closet", pic(offer()) + "Offering " + esc(offer().name) + " →", "", "offering") : P("closet", "Choose your offer →")}</div>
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
 <p>One active offer per person. Switching changes your possible circles. Received items stay private until you offer them.</p>
 ${
   closet()
     .map(
       (x) =>
         `<div class="line">${pic(x)}<div><b>${esc(x.name)}</b> · ${x.size}<br>${x.active ? "On offer" : "Private"} · ${x.chest} × ${x.length} cm</div><div>${S.busy ? "Held" : B(x.active ? "pause" : "offer", x.active ? "Pause" : "Offer", x.id) + B("remove", "Remove", x.id)}</div></div>`,
     )
     .join("") || "<p>No listings yet. Add your first garment above.</p>"
 }
 ${B("Rail", "Browse the rail →")}`;
}
function list() {
  show(
    "List your piece",
    `<p>Use a representative illustration. No names, contact details or photos. Members see this listing immediately.</p>
 <form data-form="list"><label>Piece name<input name="name" maxlength="36" required></label>
 <div class="fields"><label>Silhouette<select name="style">${options(["coat", "stripe", "tee", "varsity", "hood", "flower", "cardi", "rugby"])}</select></label>
 <label>Colour<input type="color" name="color" value="#743548"></label><label>Size<select name="size">${options(sizes)}</select></label>
 <label>Condition<select name="condition">${options(["Excellent", "Good", "Worn"])}</select></label>
 <label>Chest around (cm)<input type="number" min="20" max="250" name="chest" required></label><label>Length (cm)<input type="number" min="20" max="250" name="length" required></label></div>
 <label>Material and flaws<input name="note" required maxlength="90"></label><button class="primary">Make my active offer →</button></form>`,
  );
}
function detail(x) {
  selected = x;
  show(
    esc(x.name),
    `<div class="split"><div class="photo">${pic(x)}<small>${x.id < 10 ? "AI garment study" : "Illustrative template"}</small></div>
 <div><small>${esc(x.owner)} / ${x.size}</small><p>${esc(x.note)}</p><p>Chest ${x.chest} cm · Length ${x.length} cm</p>
 <label>Compare chest circumference (cm)<input id="measure" type="number" min="20" max="250" placeholder="Your favourite garment"></label>
 <p id="diff" role="status">Compare garment to garment. No fit guarantee.</p>
 ${B("preview", "Illustrated try-on →")}${S.live ? B("ai", "Clothsy AI →") : "<p>Clothsy offline · No photo sent</p>"}</div></div>
 ${
   S.busy || x.held
     ? "<p>Reserved. Ratings locked for this exchange.</p>"
     : `<form data-form="rate"><label>How much do you want it? Any rating accepts this piece for matching.<select name="score">${[5, 4, 3, 2, 1, 0].map((n) => `<option value="${n}" ${S.ratings[x.id] === n ? "selected" : ""}>${n ? n + "/5" + (n === 5 ? " · First choice" : "") : "Remove preference"}</option>`).join("")}</select></label>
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
    if (!output.isConnected || !D.open) return;
    output.textContent = "Waiting for Clothsy…";
    const r = await fetch("/api/try", { method: "POST", body: data });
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
  return `<h1>Find your <i>circle.</i></h1>
 <p>${S.examined} possible loops across ${S.active} available offers. The best set of separate swaps serves <b>${S.count} members</b>${S.count ? ", with a minimum rating of " + S.floor + "/5 and " + S.points + " total points" : ""}.</p>
 <details><summary>Why this ranking?</summary><p>Each person offers one item. Only rated pieces qualify. We maximize people matched across separate loops of two to four. Ties go to the highest lowest rating, then the highest sum. Exact ties use listing order. If you choose another loop we recalculate the best remaining set. Only the selected loop is held.</p></details>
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
   <p>${trade} · Room outcome if chosen: ${c.count} people, ${c.floor}/5 floor, ${c.points} total points.</p>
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
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
function choreograph() {
  const turn = $("#turn");
  if (!turn) return;
  const from = $(".stage").getBoundingClientRect(),
    target = $(".handoff>div:last-child .cut"),
    end = target.getBoundingClientRect();
  const dy = end.top + end.height / 2 - from.top - from.height / 2;
  const k =
    reduced.matches || slide !== 0
      ? 0
      : Math.min(
          1,
          Math.max(
            0,
            (scrollY -
              Math.max(
                0,
                from.top + scrollY + from.height / 2 - innerHeight * 0.55,
              )) /
              Math.max(1, dy - innerHeight * 0.14),
          ),
        );
  const progress = k;
  const lateral = innerWidth <= 700 ? Math.min(1, k * 2.5) : k;
  const dx = end.left + end.width / 2 - from.left - from.width / 2;

  const scale = target.offsetWidth / turn.offsetWidth;
  turn.style.transform =
    "translate3d(" +
    lateral * dx +
    "px," +
    progress * dy +
    "px,0) rotate(" +
    (-10 + progress * 12 + Math.sin(progress * Math.PI) * 20) +
    "deg) scale(" +
    (1 - lateral * (1 - scale)) +
    ")";
  target.style.opacity = k > 0 && k < 1 ? 0 : 1;
  turn.style.opacity = k === 1 ? 0 : 1;
  $(".guide").style.setProperty("--phase", Math.min(1, scrollY / 450));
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
    "<p>01 · Choose a piece to give in Closet. Only one can be active.</p><p>02 · Rate pieces on the rail. Any rating means you’d accept the trade. The matcher finds compatible circles across the room. In practice, rate the Harbour jacket to compare two possible routes.</p><p>03 · Reserve one circle for ten minutes. Every member must confirm. Anyone in it can cancel before completion.</p><p>Only practice mode lets you switch identities. In a local room each person uses a separate browser profile. No payments or shipping.</p>" +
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
  if (action === "list") {
    body.length = +body.length;
    body.chest = +body.chest;
  }
  send(body, () => go(action === "list" ? "Closet" : "Rail"));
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
      return ai();
    case "more":
      return more();
    case "reserve":
      return send({ action: a, ids: S.choices[+id].ids }, () => go("Circles"));
    case "cancel":
      return show("Release all pieces?", P("release", "Cancel this hold", id));
    case "release":
      return send({ action: "cancel", id }, () => go("History"));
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
