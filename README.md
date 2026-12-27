<img src="public/CycleFashion.png" alt="CycleFashion" width="300">

# A campus clothing exchange for two or three people

Maya wants Leo’s knit. Leo wants your hoodie. You want Maya’s jacket. No pair can trade on its own, but all three can leave with a different piece.

**HackTheFashion Global ’26 · Fashion for Everyone**  
Local prototype with fictional Waterloo swap members. No accounts, payments or communications. The illustrations work offline. Live Clothsy generation remains unverified.

![The swap rack with original illustrated pieces](rack.png)

## Run

Use Node.js 22 or newer. There are no runtime dependencies.

```sh
npm test
npm run bundle
npm start
```

Open http://127.0.0.1:4178 or open the generated offline.html directly for the illustration-only version. Use a regular browser rather than a file preview that blocks JavaScript. If local storage is unavailable, progress lasts for the session.

## Demo in 90 seconds

1. **0–15 s** Choose “Try a three-way swap”. Your sample offer is the Plum hoodie.
2. **15–35 s** Inspect Maya’s Harbour jacket. Change the model build. Check the garment measurements against a jacket you own. This illustration shows style only.
3. **35–60 s** Save the jacket to see the exchange. Maya gives you the jacket, you give Leo the hoodie, Leo gives Maya the knit.
4. **60–75 s** Confirm your part and simulate both other confirmations. Reload and check Swaps.
5. **75–90 s** Reset, choose My offer → Sky tee and open the same jacket. Maya now accepts a direct swap.

<img src="mobile.png" width="290" alt="Mobile illustrated fitting room">

### How matching works

Each vertex offers one piece. An edge from A to B means A would accept B’s piece. The app builds edges from saved items, the selected offer and fictional members’ preferences. A bounded depth-first search starts at You and returns simple cycles of length two or three. The handoff direction is the reverse of each preference. Multiple proposals may share items, so confirming one locks this local session until reset. To see a missing match, save only Noor’s coat with the hoodie offered.

The intended benefit is to make more trades possible at a campus swap without requiring cash. No waste reduction or adoption figures have been measured. This is a single-browser simulation. Listings are fixed, confirmations are role-played, and there is no shared inventory, account system or real-world reservation.

## Optional Clothsy adapter

Read the [API reference](https://clothsyai.fabricvton.com/docs/api/) and [event updates](https://hackthefashion-global-26.devpost.com/updates). Only use an authorized key with available free credits. Set CLOTHSY_API_KEY through a secure server environment before starting. Never put it in a file served to the browser. An enabled status only means a key is configured.

Open a piece, choose Try with Clothsy AI and use a non-private, authorized public demo photograph of one consenting adult in JPEG or PNG format under 4 MB. Never use minors. Confirm rights and consent. An actual request transmits that image and a PNG of the illustrated garment to Clothsy and can consume a credit. Illustration acceptance is unverified. The server sends two multipart uploads, creates one job and polls at 2.5 second intervals. HTTPS previews are visibly labeled. Image IDs and result links last 24 hours under the documented API. The app does not persist photos or result URLs. Closing a dialog does not cancel a submitted job.

The local-only server checks request origin and size and allows a single generation at a time. Keep it on loopback. Before public deployment add authentication, quotas, content screening, privacy review and shared transactional state. A mock is insufficient under the [event rules](https://hackthefashion-global-26.devpost.com/rules). A genuine successful try-on, accessible judging build and public video are outstanding.

## Verification

Node tests exercise matching, malformed inputs, consent, mocked successful uploads, job completion, timeouts, failures and provider errors. For optional end-to-end tests, install Python Playwright and its Chromium browser, run npm run bundle, and keep npm start running without a key. Run python smoke.py in another terminal. CHROME may specify an alternative Chromium executable. CAPTURE=1 refreshes the two demo screenshots. Outage tests intercept the request locally using the logo as a dummy file. They never send a real photo.

## Credits and disclosure

Kun selected the project and supplied the CycleFashion logo. OpenAI Codex assisted with ideation, implementation, original SVG illustrations, fictional data, testing and documentation. Demo pictures are procedural illustrations. No third-party product photos, private user data or live Clothsy images are bundled. Clothsy is an external service. The code licence excludes the supplied brand artwork.

