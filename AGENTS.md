# Working on Space Ninja

For any assistant or person picking this up cold; `CLAUDE.md` points here. A 3D game for a child of about five, who
probably cannot read yet, about **why the Sun rises and sets**, and why the Moon changes shape. A garden, a blast-off, then the solar system on real NASA
and USGS maps. Vite, TypeScript, Three.js, no backend.

## What stays true

Five things. If one seems to be in the way, ask the owner.

1. **It teaches its one thing.** After playing, a child should have the feeling that Earth is turning and the Sun is not
   going round us. Looking good is not enough: judge a change by what somebody who only watched and played would believe.
2. **What it shows is true.** Where something is squeezed or guessed, it does not mislead, and the game or the docs say so.
3. **It works without reading,** and with the voice off: pictures and pointing are enough.
4. **A child is never stuck.** There is always something to do next and a way back, from anywhere.
5. **It works with no signal** after the first visit.

## Everything else is a current choice

[`docs/design.md`](docs/design.md) has the design as it is now, with the reason for each part. Change any of it when the
reason no longer holds or something works better. Then change the reason too, and any test that only pinned the old choice.

- **What to add.** The game was restarted because it had grown toys in too many directions. Before adding something, ask
  whether it helps a child see how Earth, the Sun and the Moon really move, or makes them want to look at another world. If neither, leave it.
- **Feedback is about what was played.** Fix that, and write down what happened and what was changed. Do not turn it into
  a ban: "the planets went too fast to tap" is about tapping, not a rule that planets may never move.
- **Writing rules.** Prefer a reason to a "never". A rule nobody can give a reason for can go. Keep this file to one page.
- What a child does counts for more than anybody's opinion, including the assistant's. Keep [`docs/playtests.md`](docs/playtests.md).

## Working

- Work on a branch. `main` is the public site: a push there goes live once its checks pass. Merge only when the branch's
  latest run has passed, then see that the deploy did too.
- Ask first before spending money or creating accounts.
- Every commit: `npm run typecheck && npm test` (seconds).
- After changing how something looks or plays, look at it: real screenshots on a phone, a tablet and a phone on its side,
  in London and in Sydney, where the Sun goes the other way. Then the browser tests, on one screen size to be quick:
  `npx playwright test --project=phone`. GitHub runs all three on every push (10-20 minutes).
- A browser test that fails: run it alone once more first. A busy machine causes false timeouts.
- Watch it as a film of silent frames too, and ask what somebody would say is moving. If "the Sun goes round us" is possible,
  fix that first. While Earth turns, the camera must not turn with it.
- Tests are for the five things above and for bugs that must not come back. Judge a flow by whether the goal is reached,
  not by its route or its words, so that the design stays free to change.
- Nothing here replaces a real phone and a real child. Say what has not been tried on one.
- The owner's machine is Windows with PowerShell 5.1 (no `&&`) and Git Bash.

```bash
npm install
npm run dev
npm run typecheck
npm test                    # unit tests
npm run test:e2e            # browser tests of the game
npm run test:e2e:old        # browser tests of the old game
npm run build               # what goes live
npm run build:garden        # the whole game in one file, dist-garden/index.html
```

## Where things are

```text
index.html, src/garden/   the game: garden, beside Earth (beside.ts), camera (letgo.ts), places and words (main.ts)
src/space/                worlds, maps, camera, landings
e2e/garden.pw.ts          its browser tests
sw/, src/session/offline.ts, src/pictures/   shared with the old game
docs/design.md            the design now, and why
docs/playtests.md         what happened when somebody played
docs/test-of-the-idea.md  how to find out whether it teaches: what to ask a child, and frames to watch in silence
classic.html, the rest of src/, content/, design/, e2e/old-game/, docs/old-game/   the old game
```

**The old game** is kept playable at `classic.html` and is not being built. Its plans, history and rules are in
[`docs/old-game/`](docs/old-game/) and do not apply to this one. Its browser tests run on their own (`old-game.yml`), when
something it uses changes, and do not hold up a deploy.
