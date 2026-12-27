<img src="public/CycleFashion.png" width="280" alt="CycleFashion">

# A clothing exchange where a third person can unblock a trade

You want Maya’s jacket. She wants Leo’s knit. Leo wants your hoodie. CycleFashion finds the three-way trade and holds all three pieces until everyone confirms.

[**Open CycleFashion on GitHub Pages**](https://4onv.github.io/CycleFashion/) · [Watch the 2:36 walkthrough](https://4onv.github.io/CycleFashion/docs/walkthrough.mp4) · [Read the transcript](docs/walkthrough.txt)

Use **Try a three-way swap** to begin with an existing closet. The top-right walkthrough shows the decisions in order. **New table** starts an empty rehearsal for 2–12 profiles. Add a piece in Closet, switch to a different fictional member via the profile menu and rate garments on the Rail. The site runs the shared exchange rules, matching and ten-minute holds in your browser. No account or install is needed.

The public rehearsal is limited to one tab. Everyone using the tab can switch profiles. Use sample data only. With session storage enabled, reloading keeps the table. Leaving the session clears it. The Pages host cannot run the Node and SQLite service. Use the setup below for authenticated invitations, separate member sessions and durable storage.

**HackTheFashion Global ’26 · Fashion for Everyone** · Local, persistent software for a small campus exchange. Live Clothsy generation and full-service judging access remain unverified. [Rules](https://hackthefashion-global-26.devpost.com/rules) · [Service updates](https://hackthefashion-global-26.devpost.com/updates)

[Read the project abstract, judging guide and Clothsy readiness checklist](docs/judging.md)

![Waterloo showroom](docs/showroom.webp)

## Start in under a minute

Use Node.js 24 or newer with built-in SQLite. No runtime packages, accounts, network or API key needed for local matching. Run from the repository root.

```sh
npm start
```

Open **http://127.0.0.1:4178**. Choose **Try a three-way swap** for an isolated rehearsal with fictional members, or **Create room** for a shared local exchange. The app listens on loopback only. PORT changes the port. CYCLE_DB changes the storage file, with `:memory:` for a disposable session. The default is cycle.sqlite in the launch directory. Do not use an existing unrelated database.

### A 90-second walkthrough

1. **0–15 s** Scroll through the denim, stripe and fleece handoffs or select a chapter. Focus a chapter and use Left, Right, Home or End to jump directly. Start practice. Nobody in this triangle can trade directly with you for that jacket.
2. **15–30 s** Enter 100 cm as the chest circumference of a jacket you already own. Harbour is 10 cm larger around. Inspect the illustrated style study. It cannot predict fit. Without a configured key no photo is requested.
3. **30–45 s** Save the jacket at 5/5. Compare two ways of receiving it. Both serve six people across the room, but the route through Leo preserves a minimum rating of 3/5. The route through Nia lowers it to 2/5.
4. **45–70 s** Open **Compare the room plan** to see why direct-first serves five while the exact plan serves six. Reserve the first circle or reserve both together. Confirm as You, then switch to Maya and Leo in practice. Each member must confirm. Only the last vote transfers all three items.
5. **70–90 s** Review History, change the assumed purchase replacement share, and inspect Leo’s new hoodie in Closet. No real-world savings are inferred. Switch back to You to see the jacket.

![Ranked exchange and handoffs](docs/match.webp)

### Try a real local room

Use **three separate browser profiles or containers** on the same computer, all on the same server. Tabs sharing cookies are one participant. Give the first profile an alias, create a room and privately retain its return key. Keep the room ID, exact alias and key for **Member login**. The room ID does not grant admission.

1. On the host profile choose **Invite guest → Make an invitation**. Give that invitation privately to one guest. In another browser profile choose **Join room** and enter it with a new alias.
2. Once the guest has joined, refresh the host and repeat for the second guest. Only one unused invitation can be open per room. It lasts 15 minutes. A replacement invalidates the previous one.
3. Each guest must keep their own room ID, alias and key. Sign out through the profile menu. **Replace key** requires the current key, signs out the other sessions and shows the new key once. There is no lost-key recovery. The first member is the host, including in an existing local room from 2.1.1.

Each member lists one item under Closet. Each then refreshes the Rail and rates the next member’s item, closing the loop. Refresh Circles and make a reservation from one profile. Members already on Circles see a new hold at the next check. Other views show a refresh prompt. Finish or dismiss any open dialog first. In **Circles**, the reservation button states the ten-minute limit. The active hold shows the deadline countdown, the two garments, and the names of members who have confirmed or are still deciding. While Circles is open, vote updates appear on the next membership check, normally within six seconds. Each member can confirm only their own side. Try cancelling after two confirmations. No ownership changes. Restore the withdrawn rating if needed, reserve again, confirm all three and reload Closet. Completed pieces become private until explicitly relisted.

The previous one-file illustration demo is preserved via `npm run bundle` → offline.html. It is a separate legacy simulation with local storage and no server. Use **npm start** for the current optimizer, persistent rooms and transactions.

![The same exchange reserved, partly confirmed, expired and completed on a fresh hold](docs/hold.webp)

### Inventory and coordinated reservations

Each member can offer three pieces simultaneously, but only one can trade in a round. Inventory beyond three active pieces stays private until an offer is paused. Editing a custom piece invalidates other members’ ratings for it. The Closet shows a template preview without requesting a photo.

In **Circles → My minimum**, choose a threshold from 1–5. Below-threshold ratings are retained but excluded. Here members can opt into coordinated holds. Under **Compare the room plan**, a member in the selected plan can reserve every recommended circle together if at least two circles exist and every selected member opts in. Practice profiles allow this automatically. The server reserves the entire set in one transaction. Before reserving, review your outgoing and incoming pieces, counterparties, rating, circle sizes and deadline. Subsequent votes and cancellations are independent per circle. The projection below a single proposal includes possible follow-on trades. Only the selected circle is held when using the single reservation button.

![A four-member hold within a six-place plan, showing exactly what Ada would exchange](docs/ticket.webp)

### Safeguards in 3.0

- The browser attaches a session-specific view identifier to protect against stale tabs after another login. The server checks it before processing requests. The cookie authenticates the member. Browser tabs that support BroadcastChannel clear their view on logout. Closing a dialog removes its file input and key fields. Visible local member tabs check room revisions every six seconds and on visibility changes. A revoked session clears private views on the next successful check, including any open dialog. Ordinary room changes prompt a refresh without replacing a form.
- Each expiry detected by a late vote is saved before the vote is rejected. Another request cannot revive the hold by reading an earlier clock. Cancelling in a shared room defaults to removing the incoming rating so the same exchange cannot immediately be reserved again. Other eligible offers can still match. In practice the rating is retained by default so the rehearsal can be repeated.
- A stale listing revision or changed actor blocks a try-on request. The server checks the member and revision before each upload and launch. It checks membership before each poll and before returning a result. Revocation cannot recall an upload or undo a submitted job.
- If the shortest-first and joint methods tie, the room summary says so. For a room with just one qualifying triangle there is no optimizer gain. The comparison also distinguishes an improved minimum or higher total when coverage is tied.
- A reverse scroll restores the previously selected garment. Controls hand off keyboard focus before becoming inert. The handoff sequence in Circles is interactive. Selecting a garment brings it forward and shows its route. The comparison now shows both scores beside their explanation on wide screens.

## What changed since the original build

The original direct/three-way demonstration at [719c2ef](https://github.com/4onv/CycleFashion/commit/719c2ef193f94544c70e57670252eb4a23ce9861) remains available. This revision adds member-owned listings, weighted preferences, global packing, alternative scores, private room sessions, timed holds, durable ownership history, a new responsive showroom, synthetic apparel, an environmental scenario tool and contract tests.

### Exact matching for a small exchange

- For each directed recipient → owner edge, keep the highest-rated eligible item. On ties use the lowest item ID. This contraction is exact because every owner trades once at most, and eligibility is independent of what the recipient gives. Substituting a better item from the same owner cannot reduce utility or invalidate a different exchange. Conditional bundles and unequal item valuations would break that assumption. A zero removes the preference. Ratings never authorize automatic transfers.
- [solver.js](solver.js) enumerates simple directed cycles of length 2–4, starting each at its lowest index to eliminate rotations. Opposite orientations are different trades. The arrows in the interface follow the **garment**, so their direction reverses the preference graph.
- For each minimum acceptable score from 1 to 5, a memoized subset solver picks the lowest remaining owner and either skips them or removes an admissible cycle containing them. This exhausts disjoint packings. Each subproblem maximizes coverage, then total score. Pick the highest threshold that retains maximum coverage. Separating thresholds prevents a high-floor subplan from hiding a higher-sum solution when another loop already limits the floor.
- For every candidate involving the viewer, force that candidate, solve its complement and cap the threshold at the candidate’s minimum. The displayed count, floor and sum describe the whole room if that option is chosen. Single-loop holds reserve just that loop. Coordinated holds use the global optimum. Exact ties use stable enumeration order and can favor earlier listings. Ratings are self-reported, and a common 1–5 scale is an assumption.
- Each candidate cycle is a vertex of an implicit conflict graph. A shared owner creates an edge, even if different items are involved. The solver packs a maximum-coverage independent set. A subset sum transform counts how many cycles fit inside the complement of each owner mask. Subtract that count and the cycle itself from all cycles for the number of overlapping alternatives. Half the sum of those degrees is the number of conflict edges.
- At most 12 participants. The fully connected case has 3,476 directed cycles and 1,111 options for a given participant. At most five tables of 2^12 masks, with a scan of eligible incident cycles at each visited mask. Results are paginated in the UI. This exact solver is unsuitable for a citywide pool without partitioning or a different optimization backend.

### State and trust boundaries

[exchange.js](exchange.js) stores each room as one SQLite aggregate plus a session table. A write obtains BEGIN IMMEDIATE, loads the current room, expires holds and checks actor, revision, ownership, membership and eligibility. The server recomputes candidate IDs before reserving. Any change in room revision invalidates stale proposals. A ten-minute hold locks the people and their active listings. A single cancellation releases the items of that circle. Expiry is checked on access using server time. The final vote changes every owner, pauses the received items and clears affected ratings inside the same transaction. The history snapshot survives later relisting and removal. SQLite serializes writes across rooms. It is optimized for integrity at small local events.

Sessions use random 144-bit tokens in HttpOnly SameSite=Strict cookies for seven days. Database session tokens and personal return keys are hashed. Admission uses separate one-time 144-bit random invitations, stored as digests. The host can replace or revoke an open invitation. Returning as an existing member requires the room ID, exact alias and personal key. Four sessions per membership are allowed. Practice is a separate single-controller simulation. Each member sees the active catalogue, their own private pieces and ratings, room-level scores, and exchanges in which they participate. Aggregates and proposed loops can reveal preferences in small groups. Anyone holding an unused invitation can pass it on. Neither a key nor an alias establishes a real identity. Use aliases and non-sensitive listing descriptions.

The application checks request host, mutation origin and request sizes, serves a file allowlist and sends no-store on API responses. Local SQLite is persistent and unencrypted. Deleting a listing does not erase past completed records. Completed transfers and local rooms persist. The 100 most recent cancelled or expired holds per room and 128 activity events per member are retained. New admissions prune expired sessions and week-old practice rooms. Use a disposable database for demonstrations. Do not expose the server to the internet. A public service would need TLS, abuse controls, identity recovery, moderation, shared rate and spending controls, retention controls and load testing.

[Read the HTTP and storage contract, security boundaries and stress-test notes](docs/engineering.md).

### Environmental assumptions

History counts distinct item IDs received in completed exchanges. The slider models **possible displaced purchases = distinct receipts × assumed replacement fraction**. The range runs from zero to one new purchase per distinct item. The 50% starting point is a hypothetical scenario. The app cannot observe real handoff, usage, condition, alternative purchases, rebound effects or transportation. It does not convert activity into carbon, water or waste savings.

## Optional Clothsy path

The app starts in local mode without a key. To enable the provider control, supply an authorized **CLOTHSY_API_KEY** to the Node process through your private server environment. A configured key does not prove valid credits or service availability. The rules still require genuine integration. The [organizer's disruption notice](https://hackthefashion-global-26.devpost.com/updates/48457-important-update-hackthefashion-global-26-api-services-hackathon-extension) provides no mock-only exception.

On a listing, choose Check Clothsy access. The server checks [account credits](https://clothsyai.fabricvton.com/docs/api/endpoints/account) before requesting a photo and again before sending either image to the provider. Missing, malformed or unavailable credit information fails closed. Successful preflight alone does not establish service availability. Use only a rights-cleared public demo photo of a consenting adult. Never send a private photo or an image of a minor. Explicit consent is required. A generation can consume one credit. The browser rasterizes the selected synthetic garment and sends both images to the local server. [clothsy.js](clothsy.js) follows the [API contract](https://clothsyai.fabricvton.com/docs/api/) with two multipart uploads, one authenticated creation request carrying an idempotency key, and 2.5-second polling with bounded backoff on transient polling errors. Unknown launch outcomes are never automatically resubmitted. A failed, timed-out or rejected request allows returning to the illustration. The provider has not been tested with the generated cutouts.

The app validates size and file signatures, which cannot establish age, rights or suitability. The provider receives the original selected image including possible metadata. Remove metadata before use. The app does not deliberately persist photos or output links. [Results](https://clothsyai.fabricvton.com/docs/api/ai-label) are directly displayed with visible AI labeling, and anyone possessing a result URL can view it during its validity period. Provider retention is separate. Closing the UI does not cancel a submitted job.

## Evidence and reproduction

```sh
npm test
npm run test:clothsy  # optional offline HTTP and provider fixture subset
npm run benchmark
npm run sensitivity
npm run durability
```

- [Optimizer and lifecycle tests](exchange.test.js) compare the solver against an independent permutation oracle in 120 deterministic small graphs and 1,289 forced choices. Also covers four-way exchanges, stale revisions, cancellation, repeated votes, member isolation, key recovery and expiry across two file-backed connections.
- [HTTP tests](http.test.js) race eight concurrent reservations at the same revision. Exactly one succeeds, seven receive 409. Additional tests check cross-origin rejection, private file isolation, consent, throttling, rejected inputs, unavailable service and bounded polling. All provider fixtures are local.

The previous release check completed **18 real ten-minute rounds** with 9,504 HTTP requests, including 6,264 revision probes. In the independent mobile journey, two votes expired with all three owners unchanged. A fresh unanimous hold transferred the three garments. See [the verification record](docs/engineering.md#real-deadline-verification).

### Comparison with a local decision rule

Run `npm run benchmark`. [evaluation.js](evaluation.js) fixes seed 24680 and generates 180 synthetic rooms with 4–6 owners, 1–3 offers apiece, 60% independent rating probability, uniform integer ratings from 1–5 and personal minimums from 1–4. Direct-first greedily accepts short cycles first, then higher minimum and total scores. The independent oracle enumerates explicit garment assignments or abstention for each person, checks the resulting ownership permutations and enumerates conflicting loop pairs directly. It shares no contraction, masks or packing recursion with the optimizer.

| Measurement | Reproduced result |
|---|---:|
| Plans agreeing with oracle score | 180 / 180 |
| Candidate owner cycles / overlapping pairs | 2,401 / 29,539 |
| Participant places, exact / direct-first | 780 / 585 |
| More people served | 124 rooms |
| Equal coverage, higher minimum | 10 rooms |
| Equal coverage and minimum, higher total | 3 rooms |
| Identical objective | 43 rooms |

These simulations compare one baseline on a fixed distribution. They cannot establish adoption, physical handoffs or an environmental effect.

In a second paired experiment across six rating densities, the coverage gain ranged from **5.8% to 32.5%**. At 60% density the joint plan matched more people in 155 of 240 rooms, but its minimum accepted rating was lower than direct-first in 79. The exact outcome depends on the choice of objective. See [the independent oracle comparisons and twelve-member stress measurements](docs/engineering.md).

For the optional browser suite, start the server without a provider key in one terminal. In a separate test environment with Python 3.12, run the following commands.

```sh
python -m pip install playwright
python -m playwright install chromium
python smoke.py
PAGES_URL=https://4onv.github.io/CycleFashion/ python pages_browser.py
python handoff_browser.py
python cadence.py
```

For a separate ten-minute mobile deadline check, run `python hold_browser.py` against the same test server. It keeps two votes pending until real server expiry, verifies all three original owners, then confirms a new hold and verifies the three new owners. Set CAPTURE to an existing directory to save the decision, countdown, waiting, expiry and success screens. No credentials are captured.

The browser scripts open clean contexts. [The handoff suite](handoff_browser.py) checks all five chapters at six sizes, then uses six authenticated profiles, seven pieces and two disjoint circles. One circle cancels while the other completes. It verifies the directions of all six offers, independent receipts and every closet after reload. [The item-level oracle](alternatives.test.js) checks 3,524 proposed trades across 360 member views, including tie-breaking and the remaining circle sizes. See [the verification notes](docs/engineering.md#reproducing-the-six-person-handoff). Use a throwaway database because it creates practice rooms and fictional listings. Set CHROME to an alternate Chromium executable if needed. Set CAPTURE to an existing screenshot directory. To repeat the accessibility audit, install axe-core 4.14.1 separately and set AXE to the local axe.min.js path. No audit dependency ships in the app.

Chromium at 1440 × 900 and 390 × 900 covers search, filters, measurement comparison, keyboard confirmation, reduced motion, cancellation, reload and final ownership. A second scenario uses three isolated sessions, creates three listings and verifies each resulting closet. Additional profiles test invitation revocation, logout, key replacement, stale private views and return login. The provider failure test intercepts all upload traffic with a fixture and uses a logo as its dummy file. Automated checks cannot establish full WCAG conformance or guarantee real-device behavior.

[Cadence probe](cadence.py) samples 90 scrolling animation frames per viewport in headless Chromium. It reports time through local image decoding, callback intervals and both buttons’ clearance and hit testing throughout the sequence. CPU load, caching and browser configuration influence these measurements. They do not measure GPU presentation or real phone performance.

## Art direction and credits

![Mobile exchange sequence](docs/phone.webp)

The [Aplomb project description](https://dribbble.com/shots/27725641-Aplomb-Editorial-Fashion-Ecommerce-Website-Animation) informed the persistent product index and preview. [Exoform](https://dribbble.com/shots/27442966-Exoform-Website-3D-scrolling-animation) informed the connection between scroll position, depth and narrative progression. No reference assets or code were used. The old three-across layout left the garments small on phones. The new sequence starts with an off-axis denim portrait, pushes into a close crop, passes through two individual knits and closes on a layered exchange. Fabric details in the outer margin move at a different speed. The same garment ticket, material colours and cropped silhouettes appear in the live inventory and interactive handoff. A native sticky section uses scroll position without capturing the wheel or touch. Practice and room creation remain immediately reachable. Reduced motion and short screens display all five poses as stills selected with the chapter controls. Only the current chapter is exposed to assistive technology. The visual study uses original assets and interpretation of the requested product-driven pacing. The referenced mojito clip was unavailable.

Kun selected the project name and supplied the CycleFashion logo. OpenAI Codex assisted with architecture, code, tests, fixture data, procedural illustrations, art direction and documentation. OpenAI image generation produced the original synthetic garment studies. They depict fictional examples. The logo remains outside the MIT code licence. The screenshots show local server and browser rehearsals. The silent, captioned walkthrough combines real app frames with timed holds, followed by a separate authenticated six-profile test. Playback cadence is editorial. Root-level rack.png and mobile.png preserve the earlier prototype.

**Remaining competition work**

Verify a real authorized generation and its latency and quality, provide safe free judging access and a public English 1–3 minute demo showing that live path. This repository does not constitute an event submission.
