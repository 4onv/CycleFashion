# CycleFashion 3 • Engineering notes

## What the server actually controls

The [entry point](../server.js) binds to IPv4 loopback. Use the same hostname and port in all browser profiles. A member is scoped to one room and authenticated by a random bearer session in an HttpOnly, SameSite=Strict cookie. This is a small, trusted, shared-computer installation. Anyone controlling the computer, browser profile, client code or database can bypass local privacy boundaries. Use a dedicated browser profile and avoid other untrusted localhost services, since cookies are not port-isolated. Keep the database outside the repository when possible.

| Method and route | Contract |
|---|---|
| GET /api/room | Empty state for a new visitor, otherwise the member’s authorized snapshot, plan, personal alternatives, server time, revision and tab binding |
| POST /api/room | JSON action. The server chooses the room and member by cookie. Supply the current `version` and `as` on room mutations. Responses can include one-time values during admission or key replacement. |
| GET /api/revision | Authenticated expiry check, returning server time and revision without a solver run |
| GET /api/events | Session holder’s most recent 128 events by insertion order, with event time, verb and optional ten-character receipt prefix |
| POST /api/credits | Local session required. Returns a readiness boolean. Missing credentials, invalid scope or missing balance fail closed. |
| POST /api/try | Multipart request containing one each of person, garment, id, as, version and explicit consent. An authenticated active listing and current snapshot are required. |

POST requires the matching loopback Origin. The app sends the non-credential `X-Cycle-View` binding to detect shared-cookie changes across tabs. The server rejects an inconsistent binding with 412. A missing or invalid session on a protected operation returns 401. Stale revisions and invalid transitions normally produce 409. Reload the current state before deciding whether to retry. Never retry an uncertain image launch automatically.

### Room actions

| Action | Inputs and effect |
|---|---|
| create, demo | An alias in `name` creates a host. Demo uses fictional identities and an independent, disposable room. |
| invite, revoke | Host-only. At most one unconsumed invitation is valid for 15 minutes. Reissuing replaces it. Only the issuing response contains the raw value. |
| join | New `name` and one-time invitation in `code`. Insertion and consumption share the transaction. A stable room ID cannot admit a guest. |
| resume, rotate, leave | Return with exact alias, room ID and private `recovery` key. Rotation requires the key and replaces all existing sessions. Leaving destroys the current session. Only demo supports switching members. |
| list, edit, offer, remove | Owner controls a 30-item closet, up to three active offers. Each listing has a name, style, template colour, size, condition, chest circumference, length and material or flaws. Editing clears previous interest. The first three available slots become active automatically. |
| rate, policy | Rate a visible eligible item 1–5, remove with 0, choose a minimum 1–5 or grant coordinated hold permission. A rating alone cannot transfer ownership. |
| reserve, batch | Provide the ordered item IDs for one cycle or request the recomputed joint plan. The server checks membership, eligibility, revision and disjointness. Every selected owner must allow a group hold. |
| confirm, cancel | Identify a hold with its full ID. Each member votes for themself. An owner can release a hold and withdraw the incoming preference. The last vote transfers all pieces of that circle atomically. |

[exchange.js](../exchange.js) opens SQLite in WAL mode with a three-second busy timeout. Inside BEGIN IMMEDIATE, it authenticates, loads the room, applies expiries, validates the revision and actor and recomputes proposed reservations. The room aggregate includes active listings, preferences, minimums, opt-ins, return key digests, hold snapshots and completed receipts. Independent tables hold session digests, invitation digests, practice expiry and member journal entries. A late vote commits expiry before rejection. A group reservation is all-or-none, followed by independent ten-minute lifecycles for each circle. A held owner cannot participate again, even via a second garment.

The terminal state is the software ownership record. No shipment, identity verification, physical handoff or real-world impact is inferred. The private activity journal stores a membership digest, event verb, timestamp and optional short receipt prefix. The prefix is for correlation only. It grants no access. The journal is not a tamperproof record, and the database still holds aliases, preferences, listings and exchange history in plaintext. Totals and proposed paths may reveal others’ ratings by inference.

### Operating bounds

[limits.js](../limits.js) uses process-local token buckets. The overall API burst is 300 with 10 requests/second replenishment. New admissions and returns share 30 with one every four seconds. Per session, read capacity is 90 with two per second and writes are 60 with one per second. Try-on requests use three with one per minute, account probes eight with one per ten seconds, and launches share eight with one per thirty seconds. One generation at a time per process. A rejected bucket returns HTTP 429 and Retry-After. The limiter caps its table at 2,048 entries. Requests require a declared length of at most 4,096 bytes or 8,100,000 for try-on. Individual images must be JPEG or PNG up to 4,000,000 bytes.

These are local guardrails. They reset on restart, are independent across processes and are **not a financial spending cap**. An enabled key is shared with authenticated practice and local profiles. Never expose that configuration to untrusted users. The adapter checks metadata, consent fields, byte signatures, job identity and HTTPS output structure. It cannot prove the image is the right garment, verify rights or age, strip metadata, or control provider retention. No live result was generated.

## Exact matching evidence

Run `npm run benchmark` for the 180-room fixed comparison in the [README](../README.md). Run `npm run sensitivity` for the separate paired sweep in [sensitivity.js](../sensitivity.js). Each row uses the same 240 simulated room draws, 60 per seed (3191, 9187, 18771, 57037). Sizes cycle through four, five and six members. Each offers one to three pieces and has a minimum of 1–4. Every other garment gets a uniform 1–5 value and an independent visibility draw. Only the rating visibility threshold varies between rows. These are correlated scenarios, not 1,440 independent groups of people.

The optimizer prioritizes count, then floor, then total. The independent [item-assignment oracle](../evaluation.js) also scores two alternate priorities. Sum-first orders by total, count, floor. Floor-first orders by floor, count, total. Direct-first greedily takes short compatible cycles, then higher floors and totals. Values below are participant places, including zero for rooms without an exchange. Relative gain uses direct-first as the denominator.

| Rating probability | No swap | Direct first | Joint | Gain | Sum first | Floor first | Rooms with lower joint floor than direct |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 10% | 193 | 104 | 110 | 5.8% | 110 | 101 | 2 |
| 25% | 84 | 396 | 485 | 22.5% | 482 | 391 | 27 |
| 40% | 40 | 581 | 770 | 32.5% | 763 | 523 | 66 |
| 60% | 12 | 773 | 1,013 | 31.0% | 1,003 | 681 | 79 |
| 80% | 3 | 907 | 1,142 | 25.9% | 1,138 | 740 | 78 |
| 100% | 1 | 968 | 1,171 | 21.0% | 1,168 | 796 | 57 |

The oracle agreed on the three-part objective, candidate count and conflict count in all 1,440 evaluations. At 60% density, the joint plan served more people in 155 rooms. It had a lower rating total than direct-first in four. Compared with prioritizing sum first, ten additional places cost 27 aggregate rating points. Maximizing participation does not guarantee the best individual outcome. Explicit personal floors, the option to decline and the displayed comparison matter. Real preferences may cluster, change over time or be strategic. Neither simulation establishes a general effect size.

### Larger rooms

A separate run uses 12 owners, 36 offers, all floors set to one, seed 19023, five warmups and 40 timed optimizations per density. Times are milliseconds on one cloud Node 24 run, excluding HTTP and SQLite.

| Density | Mean cycles | Most viewer alternatives | Median | p95 |
|---:|---:|---:|---:|---:|
| 10% | 29.5 | 29 | 0.34 | 0.50 |
| 40% | 1,368.15 | 675 | 10.44 | 24.36 |
| 70% | 3,054.825 | 1,092 | 34.10 | 58.47 |
| 100% | 3,476 | 1,111 | 33.28 | 46.82 |

The fully connected case has 4,945,765 implicit conflicts. The test checks disjointness, coverage against greedy and dense-case counts, without a twelve-owner exhaustive item oracle. Five score thresholds each require at most 2^n mask states, scanning eligible cycles incident on a chosen owner. Cycle enumeration is bounded by the two-to-four-person limit. The 12-member room cap is deliberate. Wall time varies with host load.

### Concurrent ownership and restart test

`npm run durability` starts two local Node processes on temporary ports against one temporary database. Twelve separate cookie jars enter via the real HTTP server and offer garments. Twelve same-revision coordinated reservations compete for four triangles. Exactly one succeeds. The test races duplicate last votes, a final vote against cancellation, and checks an independent cancellation, a server restart and every member’s resulting ownership and private terminal event.

`npm run durability -- --expiry-rounds 1` additionally waits through a production ten-minute deadline. Both servers restart during a hold. Every twenty seconds the test checks membership revisions from both processes until near expiry. A final late vote must receive HTTP 409, and all three participants must retain their garments. Use 18 rounds for a three-hour soak. No provider account, uploaded photos, system clock edits or shortened expiry intervals are used.

## Browser and presentation checks

The 3.0 release was opened through `npm start` using Node 24.24 and a temporary SQLite file. After the Chromium journeys, the server was stopped and started again on that file. Three isolated browser profiles created, edited, rated and exchanged synthetic garments. The tests also exercised a revoked invitation, a replaced key while another profile had its private journal open, login recovery, keyboard controls, reduced motion, filters and an unavailable provider. A pixel check compared all eight template alpha masks with the original catalog silhouettes. The automated axe audit found no violations of its WCAG 2.0 A/AA and 2.1 AA tags in 16 snapshots. Manual assistive-technology and real-device tests remain outstanding.

The earlier fade allowed two headlines to overlap while pausing the scroll. The revised poses bring one solid garment forward before the other exits. The next headline replaces the old one on the same beat. [cadence.py](../cadence.py) checks for exactly one visible chapter and hit-tests both actions throughout 90 animation frames at each viewport. Three consecutive runs after restart passed the controls and headline checks.

| Chromium viewport | Median frame interval, ms | p95 range, ms | Minimum action clearance at bottom, px |
|---|---:|---:|---:|
| 1440 × 900 | 50.0 | 99.9–166.6 | 97 |
| 768 × 1024 | 33.3–33.4 | 83.2–83.3 | 61 |
| 390 × 844 | 16.7 | 33.3–66.7 | 50 |
| 320 × 640 | 16.7 | 16.7–33.3 | 36 |

These are requestAnimationFrame intervals on a shared cloud host with GPU acceleration disabled. Large frames sometimes stuttered. A diagnostic run hiding the outer fabric strip shortened desktop frame intervals but removed the material close-up. Testing alternative colour blends did not reliably preserve both appearance and speed. The full texture is retained. The private walkthrough uses real browser frames at controlled scroll positions for its opening sequence, followed by a recording of the local application and a simulation chart. Its playback cadence is editorial.

## Real deadline verification

On December 27, 2026, one uninterrupted run of `npm run durability -- --expiry-rounds 18` passed **18/18** rounds. The first post-restart check began at 2026-12-27T06:16:54.384Z and the last verified outcome was recorded at 2026-12-27T09:17:08.445Z. The run made **9,504 local HTTP requests**, including **6,264 revision checks**. The servers used their real ten-minute deadline. The test restarted both processes in every round against one database. No provider was configured.

Each round involved 12 distinct test members and four three-person circles. Of 12 coordinated reservation requests with the same version, exactly one was accepted. The four independent outcomes in every round were a duplicate final vote with one transfer, a final vote racing a cancellation, a hold with two votes that expired and rejected a late third vote, and a separate cancellation. The vote-versus-cancellation race ended in 9 completions and 9 cancellations. This split is incidental. The invariant is one terminal state, the correct owner of every item and one terminal event per participant. Across all rounds, 27 circles completed, 27 were cancelled and 18 expired. These synthetic transactions are independent of the matching benchmark.

| Round | Final vote vs cancel | Cumulative HTTP requests | Cumulative revision probes |
|---:|---|---:|---:|
| 1 | completed | 528 | 348 |
| 2 | completed | 1056 | 696 |
| 3 | cancelled | 1584 | 1044 |
| 4 | cancelled | 2112 | 1392 |
| 5 | completed | 2640 | 1740 |
| 6 | cancelled | 3168 | 2088 |
| 7 | completed | 3696 | 2436 |
| 8 | completed | 4224 | 2784 |
| 9 | completed | 4752 | 3132 |
| 10 | cancelled | 5280 | 3480 |
| 11 | cancelled | 5808 | 3828 |
| 12 | completed | 6336 | 4176 |
| 13 | cancelled | 6864 | 4524 |
| 14 | completed | 7392 | 4872 |
| 15 | cancelled | 7920 | 5220 |
| 16 | completed | 8448 | 5568 |
| 17 | cancelled | 8976 | 5916 |
| 18 | cancelled | 9504 | 6264 |

### Mobile evidence

The separate [browser check](../hold_browser.py) used three isolated profiles and loopback HTTP. The 390 × 844 viewport used reduced motion. Two members voted. The first member saw the other vote without manually reloading. The hold elapsed after ten real minutes and every original owner still held their piece after reloading. The test reserved the triangle again, confirmed via the keyboard and checked all three new owners after reload. All five decision-state snapshots passed the selected axe rules. The reservation control, terms, live roster, countdown and confirmation actions precede the garment display. Live updates are polled while the tab is visible. A stale vote remains subject to the server’s membership, version and deadline checks.

The unique triangle has one possible circle and both strategies match all three people. The result is a tie. In the practice room the joint plan instead matches six versus five with the shortest loops first. The comparison is based on the current room. The UI distinguishes additional coverage, an improved minimum at equal coverage, a higher total after the first two criteria tie, and an equal score.

## Reproducing the six-person handoff

Start a clean local server with no provider key, then run `python handoff_browser.py` using the Chromium setup in the README. The test uses real loopback requests in separate cookie jars for fixture setup. The browser opens Circles and carries out the decisions. All names and pieces are fictional.

| Member | Offered piece | Eligible incoming ratings |
|---|---|---|
| Ada | Mulberry fleece | Both of Bo’s stripes at 4 |
| Bo | Sunset stripe and Night stripe | Ada’s fleece at 5 and Cia’s coat at 4 |
| Cia | Lake chore coat | Dev’s varsity at 5 |
| Dev | Pine varsity | Ada’s fleece at 5 |
| Eve | Oat cardigan | Finn’s rugby at 5 |
| Finn | Berry rugby | Eve’s cardigan at 5 |

Everyone sets a 4/5 minimum and opts into coordinated holds. Ada’s 3 for the varsity is ineligible. Her two equal ratings for Bo resolve to the earlier Sunset stripe. Choosing Ada and Bo directly leaves Cia and Dev stranded. With Eve and Finn, that matches four people at a floor of 4 for 19 points. The joint solution matches six at the same floor for 28 points. The four-way flow of garments is Bo → Ada → Dev → Cia → Bo. The other pair can decide independently.

The test leaves a settings dialog open in one guest profile and puts focus on a reserve button in another. The hold must appear without stealing a confirmation, interrupting the dialog or losing the guest’s handoff selection when votes arrive. After three votes the pair cancels. Cia then completes the four-way transfer. The test checks the resulting closets after reload, the unused second stripe and the scope of each profile’s receipts. HTTP 409 remains possible for simultaneous writes. Review fresh terms before acting again.

### What each proposed hold means

A proposal fixes one directed loop. The score for that option includes the **best compatible continuation** under the fixed loop’s rating floor. The server sends the remaining sizes as `otherSizes`, without the other participants’ names or ratings. A single hold does not reserve those remaining places. Future choices and revisions can change the continuation. Even with no changes, solving a separate subsequent round can prefer a higher floor over more points once the first loop has been removed.

[The independent check](../alternatives.test.js) tries each eligible incoming item and the option to sit out, rejects repeated donors and requires that the active donors equal the recipients. It rejects cycles longer than four. It then groups **complete assignments** by every rotation of each constituent garment cycle. For seed 96126 across 72 rooms of four to six people and one to three offers each, all 360 viewer projections agreed on the objective, eligible owner sequences and highest-rated item with the lowest ID on ties. All 3,524 proposed loops agreed on the forced score and a feasible set of remaining circle sizes. Of these, 1,568 had a nonempty continuation. Seven member views had options but no place in the selected plan. These are simulated tests of correctness, separate from the coverage benchmark.

### Offline provider boundary

`npm run test:clothsy` runs the HTTP and adapter fixture tests. A child process replaces outbound fetch before importing the server. The only multipart images in the test are copies of the project logo. One test pauses a successful fixture poll, signs the member out over loopback and then delivers the fixture response. The local server suppresses the result URL. Other checks cover authorization changes between uploads, duplicated image identifiers, malformed URLs, job mismatches, bounded polling and an uncertain launch. Session checks happen before each provider request and before the result leaves the server. The reviewed revision must still match before upload and launch. After launch other members can continue to use the room. A request already in flight cannot be recalled. Fixtures cannot establish provider availability, latency, credit accounting or try-on quality.

### Browser and server checks on this revision

On December 27, 2026, all 37 Node tests passed. The separate 181-request SQLite durability test exercised simultaneous writers, independent decisions and restart. The historical 18-round expiry soak above was not repeated. The standard browser suite and the new six-member flow passed against `npm start` without credentials. Axe-core 4.14.1 reported no violations of the selected WCAG 2.0 A/AA and 2.1 AA rules across 16 standard and 10 additional snapshots. This is limited automated coverage. No hardware phone, screen reader or live Clothsy test was available.

The initial review found that reduced motion removed four chapters, short viewports clipped the actions, and a legacy fixed aspect ratio inflated the desktop ownership receipt. The revised chapter controls and action hit targets were checked at 1366 × 768 and 375 × 667 with scrolling, and at 390 × 844, 844 × 390, 320 × 568 and 667 × 375 with reduced motion. Arrow keys, Home and End work within the story controls. The receipt now follows its contents. The six-member test also checks that a selected garment retains keyboard focus as votes arrive.

The final headless Chromium probe decoded all three opening assets and sampled 90 animation callbacks at each size. Both actions stayed reachable with exactly one visible chapter across the 360 samples. Desktop software rendering still stutters, especially under concurrent load. The 39-second silent product clip uses snapshots of the running software at controlled scroll positions with editorial holds. Its 24 fps playback is independent of the interactive timings below.

| Viewport | Decode, ms | Median / p95 interval, ms | Minimum action clearance, px |
|---|---:|---:|---:|
| 1440 × 900 | 534 | 50.0 / 133.2 | 97 |
| 390 × 844 | 845 | 16.7 / 66.7 | 65 |
| 768 × 1024 | 1449 | 33.4 / 100.0 | 79 |
| 320 × 640 | 444 | 16.7 / 33.3 | 58 |

## GitHub Pages edition

The project site uses the repository root on main with `.nojekyll`. [index.html](../index.html) loads the same showroom module as the loopback server under the repository subpath. [core.js](../core.js) holds shared validation, inventory, preferences, atomic plan selection, votes, transfer and projection logic. The server keeps its own authentication, write transactions, expiry persistence and private activity logs in [exchange.js](../exchange.js). [browser-room.js](../public/browser-room.js) applies a change to a copy of a fictional room, then retains successful operations in session storage, falling back to memory when storage fails. The client clock drives expiry. It keeps at most 122 closed receipts plus all current holds. The static page disables outbound API connections and exposes no upload or login. Its per-tab state is mutable by the visitor. Treat it as a rehearsal with no identity assurances. The linked film clearly separates browser activity and local server captures.

### Scroll profiling

At 1440 × 900 in headless Chromium with GPU acceleration disabled, a DevTools timeline on the earlier build showed heavy raster work, particularly on the moving magnified textile background. Temporarily hiding that strip sped up scrolling but removed the close-up. The revised code decodes the two existing garment assets, draws each tinted background study once at a bounded resolution (at most 640 × 1000 pixels per canvas), then slides a single plane. Study changes follow the chapter headline. The cutouts retain their original perspective, rotations, scale and transitions. The orbit stays fixed and the weave repeats in a small tile. Geometry is measured at layout changes and reused while scrolling. The existing CSS is the fallback if canvas preparation fails.

The paired test used the same Chromium process, viewport, app server and 90 equally spaced scroll positions per fresh context. The baseline used the published studio.js and show.css from 56620fb. Each pair alternated order. Values are requestAnimationFrame intervals in milliseconds.

| Trial | Original median / p95 | Revised median / p95 |
|---|---|---|
| 1 | 66.7 / 200.0 | 33.4 / 133.4 |
| 2 | 66.7 / 200.0 | 50.0 / 100.0 |
| 3 | 66.6 / 150.1 | 50.0 / 166.6 |

Median elapsed time per 90 callbacks fell from 8.10 s to 5.15 s. The third trial's p95 was worse. Frame pacing varies with cloud load. Separate diagnostic traces including navigation recorded approximately 9.18 and 5.54 seconds of aggregate raster task time across threads. Trace timings overlap and cannot be read as elapsed times. These measurements do not establish real phone or GPU performance. Run `python cadence.py` with the local server running for fresh viewport and hit-test results.
