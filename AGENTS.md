# Working on Space Ninja

Guidance for any assistant (Claude, Codex, Gemini) picking this project up cold; `CLAUDE.md`
points here. Space Ninja is a gentle 3D solar-system explorer for children roughly 5-8 (Vite,
TypeScript, Three.js; no backend; GitHub Pages from `main`). [`DECISIONS.md`](DECISIONS.md) is
the scope and `docs/current-implementation.md` the plan and progress. `README.md` is the
product overview; history is in `docs/decision-history.md`.

Work on a branch, never directly on `main`. Commit and push freely to your own branches. Merge
to `main` only when the branch's latest CI run has passed, then check the deploy run too. Ask
first before spending money or creating accounts. Owner's machine: Windows, PowerShell 5.1 (no
`&&`; Git Bash is also available), `gh` CLI installed. Playwright uses software WebGL, so
flights there take 1-2 minutes.

## The restart: garden and solar system (`index.html`, `src/garden/`, `src/space/`)

The game is being rebuilt around its first goal, why the Sun rises and sets. A garden, a blast-off, then
the whole solar system to fly round, on real NASA and USGS maps. It is the front page (owner, 2026-12-25).
The older game is kept at `classic.html`, with its query routes (`classic.html?grownups`); its rules fill the
rest of this file. The two share only the service worker (`sw/`, `src/session/offline.ts`). No toys.

- **Time only goes forward** (owner, after playing it): the Sun crosses the garden by itself, a drag
  only hurries it, and nothing may ever run it backwards. In space a drag moves the camera, never time.
The flow below is the current design, with the reason for each choice, so that it can be changed after the next playtest.

- **One goal: a morning for every world.** The child pulls the Sun down in the garden, blasts off, and arrives at the map
  with every world free to visit. Each landing has a little window on the map (`windows.ts`): night inside until its
  morning has been brought, then the Sun is up. When all are lit the house at the end of the row shines, and the last
  flight is home, for morning in the garden. Why: the guided trip before it "forced me to go back and forth" (owner),
  and without a guide the game "felt a bit pointless". The windows show a child who cannot read what is done and left.
- **What glows is worked out in one place** (`nextAt` in `goal.ts`), from where the child is and not from a stored step, so
  wandering or reloading cannot leave it wrong. Why: the button that glowed beside Earth used to lead home again, round
  in a circle. `goal.test.ts` follows the glow to the end, with landings that do not exist yet. It points and does not
  lock. Something `soft` does not glow and is only pointed at after a wait, so exploring is not interrupted.
- **Home** is the small house in the row, or on Earth itself, until every window is lit; a big button there pulled the child
  home too early. Going early is allowed, but does not light the house, because that is what the last flight is for.
  A finished game can be played again from the start screen.
- **The ride** (`rideRate`, `rideYaw` in `journey.ts`): on the way up, beside Earth, the house is seen carried round into the
  dark while the Sun stays put. It is the heart of the explanation, so it plays by itself, where every child sees it, and
  has no button, so it is not one more stop. The camera comes round the night side until the Sun shows behind Earth
  (`rideReach`), because "still shining, on the other side" was only words before (playtest). After the first time a touch
  cuts it short.
- **Touching somebody is answered** (`friends`, `hopping`): the dog, the child and the rover hop and make a sound. Before,
  every touch on the ground but one got "Pull the Sun up!", which teaches that touching is pointless (playtest).
- **Shown, not told** (`hint.ts`): a dotted path with an arrow for the Sun, and a hand that really pulls it, so
  a child who only watches gets there too. The same in the garden, on Mars and on the Moon. The hand still
  moves with reduced motion, because it is the instruction. Pulling the Sun down or up works as well as along.
- `turning.ts` holds the one number everything follows (`turn`); the garden and Earth in space are the
  same moment seen from two places and must never disagree (`garden.test.ts` checks this).
- `journey.ts` poses the climb as pure functions of `lift` (0 garden, 1 space). It ends exactly at the
  solar system's own view of Earth; `main.ts` then swaps scenes with nothing moving.
- `src/space/worlds.ts` is the data (sizes, orbits, tilts, facts), `system.ts` the scene, `view.ts` the
  camera and flights, `maps/README.md` the map credits. `landings.ts` lists the worlds to land on, with
  their words; `mars.ts` and `moon.ts` are their ground scenes, on what `ground.ts` shares.
- **The map is the middle**: trips come back to it, so there is one place to choose from. Tap a world, its name or its
  window to go; the arrow, top left, comes back, as does zooming right out. It starts close, with the Sun, the four nearest
  planets and our Moon drawn big enough for a small finger; zooming out or the "More" planet shows the rest. The big
  button is what comes next where the child is: up, land, or on the last flight the house beside Earth.
- Our Moon stands beside Earth on the close map (`MOON_ON_MAP`), not where its orbit has it, and goes to its orbit during
  the flight. On the map of every world there is no room for it, but its window is still in the row.
- **A new landing** needs `land: true` in `worlds.ts`, an entry in `landings.ts` (its place there is the order it is
  suggested in), its own ground scene, and only what is true of that sky. The goal, the window and the words follow
  from that, also for one on the far map. A finished game opens again with that one window dark.
- A world without a landing has no window, so it never looks unfinished: it has its fact, how often morning comes there
  because it turns (`morningLine`), its year and its moons.
- `localStorage` keeps `spaceninja:mornings`. `spaceninja:first-trip` is from the earlier version and is only read to
  bring its saves over (`readMornings`).
- The Moon has no air: black sky by day, no glow before sunrise, hard shadows, stars only in the dark.
  Earth hangs still there and is lit from where the Sun is (`earthLight` in `moon.ts`). It is drawn a
  little over twice as wide as the Sun, not the true nearly four times, or it would not fit.
- A flight between a planet and its moons goes round the planet (`round` in `view.ts`) and meets the moon from the side
  the child is on. Other flights use `between`. Neither may take the camera through a world.
- The Moon's ground is the real Taurus-Littrow valley, from orbiter measurements (`moonLand.ts`, files in
  `src/space/moon-land/`, made by `scripts/prepare-moon-land.py`, credits in `maps/README.md`). The files
  hold no sunlight; shadows come from the shape. Only rocks and craters under a few metres are made up.
- Beside Earth the game now and then asks "Will it be day or night at your house next?" and Earth's turning
  gives the answer. Nothing to press, no score.
- True: order, relative size, tilt, spin direction, which spins and orbits are faster. Squeezed:
  distances, the giants' sizes, day lengths. **Planets stay still** (owner: too fast to tap). A world's year
  is told on a visit, in birthdays, with a small picture of it and Earth going round at their true paces.
- Haumea, Makemake and Eris have never been photographed close up; the game says their picture is a guess.
- Voice (`voice.ts`), for now: the device's own voice reads every line by itself, and none of the old
  recordings play here, so a trip never has two voices. The real recordings come last. Browsers are silent
  until a touch, so everything begins with a big play button, and the first line is said from inside that tap.
  Lines are for listening: 16 words at most (`goal.test.ts` checks the ones kept as data). Without a voice the pictures must be enough.
- Keep both horizons clear: the Sun rises at one edge of the picture and sets at the other.
- `npm run build:garden` makes one self-contained file, `dist-garden/index.html`.
- In dev and playtest builds the console has `garden.hold(hour, lift, world, landHour)` to freeze a moment (`null`
  for the map; `landHour` stands on the world at that hour there), and
  `garden.run(seconds)` to skip ahead.

## Commands

```bash
npm install
npm run dev
npm run typecheck
npm test                            # vitest
npm run build                       # typecheck + vite build
npm run test:e2e                    # full Playwright suite: CI only
npm run narration:generate          # ElevenLabs (needs ELEVENLABS_API_KEY; --force, --only=<cue>)
```

## Testing

- Every commit: `npm run typecheck && npm test`.
- UI, gameplay, camera or layout change: run only the affected Playwright file(s) with
  `--project=phone`, e.g. `npx playwright test e2e/visit-shelf.pw.ts --project=phone`. New or
  changed specs run on all three projects (`phone`, `tablet`, `short-landscape`).
- The browser suite is a smoke set while the design moves (DECISIONS.md "Tests"): boot,
  lifecycle, offline, map keyboard (`accessibility`), the visit screen (`visit-shelf`), and the
  Moonlight and Far away toys.
- Never the full browser suite locally; CI runs it on every pushed branch (15-20 minutes).
- A failing browser test: rerun it alone once before diagnosing (load causes false timeouts).
- Playtest builds accept `?fast` for short flights; a normal build ignores it.
- Judge appearance from real screenshots: `VISIT_SHOTS=design/places/built npx playwright
  test e2e/visit-shelf.pw.ts -g pictures --project=phone --project=short-landscape` (full
  resolution; suite screenshots are half-size): each world's visit screen and its first two
  Places photos. `VISIT_SHOTS_OTHERS=<folder>` adds Mars, Saturn and the Sun;
  `STYLE_OUT=<folder>` with `e2e/paged-map-capture.pw.ts` pictures the map.
- Before screenshots: a temporary `git worktree` plus `npm ci`. Never junction or symlink
  `node_modules` into it: `git worktree remove` follows the link and deletes the real one.

## Narration

New lines are script-only for now (DECISIONS.md #9): write them to
`src/audio/narration-script.json`, show them as words, generate no audio until the owner
approves the final recording pass.

## Invariants

- **Lifecycle:** every stateful subsystem owns a reset/dispose. One coordinator
  (`src/session/lifecycle.ts`) handles Fly Home, progress reset, crash and teardown; none
  partially resets. A persisted `pagehide` suspends; a real exit disposes.
- **Camera:** ownership is exclusive during flight, home return and day turn; orbit input must
  not fight it. Reduced motion cuts or drops motion, never plays the sweep faster.
- **Surfaces:** place lat/long are genuine and the place mark sits on the surface. Earth, Moon
  and Mars axial tilt sits above the rotating surface. A visit holds its world's surface from
  arrival to Fly Home (`holdSurface()` in main.ts); `DayTurn` and the Places turn advance the
  held value instead of fighting it.
- **Moon:** tidal lock comes from scene-graph inheritance (constant local rotation). No
  independent Moon spin.
- **Places:** the Places card (owner's pick B, `design/places/places-B.png`) turns the surface
  about its own axis and tilts the camera only part way (`src/places/placeTurn.ts`), so a place
  ends up on the lit face. Nothing is found, counted or collected (no hunt, DECISIONS.md).
- **Framing:** accounts for the current UI footprint and the body's visible silhouette (Saturn's
  `viewRadius` includes its rings), including the place photo while it is up
  (`playfieldView(w, h, photo)`). Unusual bodies expose capabilities, not one-off branches.
- **Ship:** authored forward is +Z; adapt a replacement model at the model boundary.
- **Rendering:** goes through `EffectComposer`. Earth colour and roughness maps are a pair
  (`resolveEarthMaps()`). Coarse pointers start at the medium tier; measure on a phone first.
- **Assets:** everything in `public/` ships (reference art goes in `design/`). Full place
  photos are lazy: fetched only when the Places card shows them; thumbnails precache
  separately. A missing photo gives an intentional no-photo state (the name stays). Provenance
  is in `public/assets/discoveries/README.txt`.
- **Input:** touch drag applies each pointer delta once; inertia is time-based. Hit targets may
  exceed drawn controls but far-side occlusion still applies. Keep the centre playfield clear;
  controls have names, focus behaviour and large touch areas; no route depends on reading.
- **Panels:** never add a backdrop `click` handler (Android compatibility clicks closed panels
  at once). Guarded closes share `src/ui/panelGuard.ts` (nothing within 0.5 s of opening, nor
  from the opening press). X buttons and keyboard closes are immediate. An open toy makes the
  visit screen `inert`, so Tab stays inside the toy.
- **Audio:** in the older game only bundled authored narration autoplays (the garden reads aloud, above); SpeechSynthesis is a manual fallback; a
  missing clip never silences another. Written words exist in every audio mode. Continuous
  sounds follow the visual value per frame and stop on reset, crash and background.
- **Persistence:** visits and settings are separate facts; progress is only the worlds
  visited (old saves' finds and stickers are ignored). Adult reset removes only visits (not
  sound choices, grown-up acknowledgement or caches). The grown-ups panel opens on first load,
  by `?grownups`, or by holding a visit's Listen button for two seconds.
- **Service worker:** generated from `sw/sw.js` by `sw/build.ts`. Shell cache version includes
  the contents of both pages; media has a separate stable cache. Dev does not register it. An update
  may reload at the settled title, never during play.
- **Failure:** a frame-loop error stops the loop, silences audio and shows the crash screen;
  a frozen last frame is never acceptable.
- **Playtest:** the `VITE_PLAYTEST=1` scene snapshot never ships in a normal build.

## Visual style

"Storybook crayons" (`src/ui/storybook.css`, loaded after `adventure.css`; Patrick Hand and
Andika bundled via `@fontsource`): paper, ink outlines, flat offset shadows, tilted photo
snapshots. One crayon colour per control everywhere, so a pre-reader can say "the yellow one".
New controls take a variable from the top of `storybook.css`; add them here. Control pictures
are Fluent Emoji flat (Microsoft, MIT) in `src/pictures/`, kept byte for byte; toy cards
compose them (`src/ui/visitPictures.ts`).

The visit screen is the toy shelf (owner's pick, `design/visit-screen/visit-B.png`;
`src/ui/visit.css`): everything is on screen from arrival and never moves. `src/ui/viewport.ts`
mirrors its sizes for the camera's playfield; change the two together.

| Control | Crayon |
| --- | --- |
| Space map (big, top left), Keep exploring (any way back) | sky |
| Listen (small), panel replay | grape |
| Day & night card (Mars, Saturn) and its Stop state; done tick on map cards; the place photo's Next arrow | grass |
| Jump card, Start playing, next-world arrows | sun |
| Turn Earth card (teal), Bath card/Plop! (bubble), Rover card (lime), Moonlight card/Move Moon (moon, silver), Far away card (star, indigo) | per toy |
| Places card | tomato |
| Toy shelf, name chip, panels | paper |

## Architecture map

```text
sw/              generated offline worker and tests
public/          shipped manifest, icons and real media
src/main.ts      adventure wiring, visit reset, frame orchestration
src/config.ts    destination data and scene constants
src/session/     browser lifecycle, failure screen, offline registration
src/map/         paged neighbourhood map model and framing
src/worlds/      world catalogue (docs/worlds-roadmap.md)
src/scene/       renderer, worlds, ship, sky, textures, day turn
src/controls/ flight/ audio/   orbit input, cinematics and home return, narration and sound
src/places/      the Places card's turn-to-a-place maths and the place mark
src/toys/        hands-on toys (Moon jump and Moonlight, Earth bedtime spin, Sun Far away, Saturn bath, Mars rover)
src/ui/          DOM interface, visit screen (toy shelf), styles, grown-ups panel, photos
src/pictures/    Fluent Emoji flat control pictures (MIT, byte for byte)
src/state/       progress, replay, settings
content/ design/ e2e/ docs/    world data, unshipped reference, Playwright, plan and ideas
```
