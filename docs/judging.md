# CycleFashion • Pass it on

**Fashion for Everyone**  /  HackTheFashion Global ’26

[Open the practice table](https://4onv.github.io/CycleFashion/) · [Watch the 2:36 walkthrough](https://4onv.github.io/CycleFashion/docs/walkthrough.mp4)  /  Clothsy generation awaits live validation

## Project abstract

You want Maya’s jacket. Maya wants Leo’s knit. Leo wants your hoodie. Nobody can make a direct swap. CycleFashion finds the three-way exchange and shows exactly what each person gives and receives.

Built for campus clothing exchanges of up to twelve members, the app lets people describe garments without posting personal photos, compare measurements, set minimum ratings and see how each proposed swap affects the group. An exact optimizer fits compatible two-, three- and four-person circles together. It maximizes participation, then the weakest accepted rating, then the total score. A coordinated hold reserves every selected circle in one transaction. Each circle transfers ownership only with unanimous consent.

In 180 simulated rooms, the optimizer matched 780 participant places against 585 for a direct-first baseline, a 33.3% relative increase. An independent exhaustive search agreed on the objective in every room. A separate paired sensitivity test found gains ranging from 5.8% to 32.5% as rating availability varied. The coverage objective can reduce the weakest rating within members’ limits. Actual reuse and avoided purchases remain unmeasured.

The application uses browser JavaScript, CSS, Node.js and SQLite. Its server-side Clothsy adapter is designed to preview a chosen item before the member rates it. Provider behavior has been tested with local fixtures. The rehearsal uses an illustrated silhouette and shows the offline status. An authorized live generation is still required.

## What a judge can reproduce now

1. Open the [browser practice table](https://4onv.github.io/CycleFashion/) for steps 1–3. To run all six steps, use Node 24+ and run `npm start` at the [repository root](https://github.com/4onv/CycleFashion). Open http://127.0.0.1:4178 and choose **Try a three-way swap**.
2. Enter 100 cm for a reference jacket. Inspect the illustration, then rate Harbour 5/5. The Leo route protects a 3/5 floor. The alternative through Nia drops it to 2/5.
3. Compare the room plan. Direct-first serves five at a 4/5 minimum. The joint plan serves six at 3/5. Coverage takes priority within each member’s minimum. Open the group ticket. Point out that you give the plum hoodie to Leo and receive the Harbour jacket from Maya. Reserve both circles, confirm as You, Maya and Leo in practice and inspect the new closets. The second circle stays independent.
4. Run `npm test` and `npm run benchmark`. The seeded comparison uses 4–6 owners, 1–3 offers each, 60% independent rating probability for other owners’ items, integer ratings 1–5 and personal floors 1–4. Seed 24680 fixes the sample. Greedy takes the shortest loops first, then higher minimum and sum. The relative change is (780 − 585) / 585. This is a comparison to one baseline on simulated preferences.

5. For separate memberships, use three browser profiles on one computer. The host creates a room and generates a fresh single-use invitation for each guest. Save the private credentials off camera. Add three template-based garments and rate them cyclically. Each profile can confirm its own part. After the last vote, refresh the closets and compare the short receipt in History with the private activity log.
6. Run `npm run sensitivity` and `npm run durability` for the paired density comparison and a two-process reservation race across a real SQLite file. [See the experimental setup and limits](engineering.md).

## A harder question for the demo

**Does a reservation force everyone in the projection to swap?** A projection describes what can still fit. A single reservation only holds the displayed circle. A group reservation requires opt-in and creates separate holds in one transaction. Every member still has a vote. [A six-profile browser rehearsal](engineering.md#reproducing-the-six-person-handoff) shows a pair cancelling while four other members finish. The pair retain their pieces and the fourth vote transfers exactly four items.

**What is Clothsy doing on screen?** The current style study is a local illustration. No person photo is requested offline. The server adapter checks credits, accepts two images with explicit consent, launches once and polls the matching job. The tests use fixtures only. Run `npm run test:clothsy` for that evidence. The next gate is official access and explicit authorization to test a generation. Do not describe an illustration or a fixture response as a live result.

## Sponsor readiness

**Ready for a controlled test**

- [x] The key stays in the server environment. Missing credentials keep the photo control hidden. The provider credit check runs again before forwarding images.
- [x] The UI requests adult consent and labels generated results. The server checks the session, listing revision, consent, file sizes and JPEG or PNG signatures. Consent and rights still require human verification.
- [x] Local tests cover account responses, two uploads, an authenticated idempotent launch, polling, rate limits, failure and timeout. A failed launch is never automatically retried.
- [x] Offline measurements, illustrations, matching and reservations work without a provider account.

**Outstanding before submission**

- [ ] Confirm an existing authorized key, remaining credits, validity period and actual service availability. Hackathon credit applications are closed. Registration does not supply credits. The disruption notice does not waive integration.
- [ ] With separate authorization for credit use, test one generation using a rights-cleared, non-private consenting adult demo image stripped of metadata and a synthetic garment. Verify the rendered garment, visible AI label, result access, failure recovery, credit change and end-to-end latency. Test visible details such as the collar and seams. Report distortions. Keep keys, photos and result URLs out of logs and public source.
- [ ] Verify free working access throughout January 22–29, 2027 via an appropriate build or link. The current loopback server is local. Keep credentials server-side and establish spending and abuse controls before considering a hosted service.
- [ ] Replace the offline preview portion with a verified live demonstration, keep the full English video between one and three minutes and make it publicly accessible on YouTube or Vimeo. The public GitHub Pages walkthrough documents the offline rehearsal and separate local server test.
- [ ] Confirm student eligibility, age of majority, location requirements, registration and the team representative. Include repository, licence, setup, enhancements during the submission period, project description, screenshots, demo and testing instructions. Verify rights and attribution before any submission.

## Official requirements

Registration and submission close **January 21, 2027 at 6:45 pm Waterloo time** (23:45 UTC). Stage one checks theme, Clothsy integration and submission requirements. Stage two assigns 25% each to technology, design and UX, impact, and originality. Technology breaks ties first. Model quality, latency and real-world reuse have no measured results in this build.

[Rules](https://hackthefashion-global-26.devpost.com/rules) · [Overview and tracks](https://hackthefashion-global-26.devpost.com/) · [Organizer updates](https://hackthefashion-global-26.devpost.com/updates) · [Clothsy documentation](https://clothsyai.fabricvton.com/docs/api/) · [Account endpoint](https://clothsyai.fabricvton.com/docs/api/endpoints/account)

Kun supplied the logo and selected the name. OpenAI Codex assisted with code, design, writing, tests and the walkthrough. Original synthetic clothing studies were generated with OpenAI image generation. The practice members are fictional. No personal photos, music or sponsor-generated output appear in the rehearsal.
