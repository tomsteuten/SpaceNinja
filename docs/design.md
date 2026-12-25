# The design now, and why

How the game works today and the reason for each part, so that it can be changed on purpose. These are choices, not rules;
the few things that stay are in [AGENTS.md](../AGENTS.md). "Owner" and "playtest" say where a reason came from
([playtests](playtests.md)).

## Being changed: what the finger moves

The owner played this version (25 December 2026): it looks and feels great, but does not teach why the Sun rises and
sets, and feels as if the Sun goes round Earth. The likely reason is that the main thing a child does is pull the Sun across
the sky, so the finger says the Sun moves, whatever the voice says. Next: Earth is what turns under the finger, its year
round the Sun and the Moon's changing shape are shown too, and not every world needs a morning. The Sun may be moved in
either direction, if that feels natural and what is seen is right. Guided freedom is fine. The parts below about pulling
the Sun, about time, and about the one goal are open until that is done.
The plan, with a prototype of the central moment, is in [plan-teaching](plan-teaching.md).

## The trip

- **Time** goes forward by itself, slowly, and pulling the Sun hurries it. In space a drag moves the camera, so that one
  finger does one thing there. Turning Earth itself forward by hand is untried, and might explain more.
- **One goal: a morning for every world.** The child pulls the Sun down in the garden, blasts off, and arrives at the map
  with every world free to visit. Each landing has a little window on the map (`windows.ts`): night inside until its
  morning has been brought, then the Sun is up. When all are lit the house at the end of the row shines, and the last
  flight is home, for morning in the garden. Why: the guided trip before it "forced me to go back and forth" (owner),
  and without a guide the game "felt a bit pointless". The windows show a child who cannot read what is done and left.
- **What glows is worked out in one place** (`nextAt` in `goal.ts`), from where the child is and not from a stored step, so
  wandering or reloading cannot leave it wrong. Why: the button that glowed beside Earth used to lead home again, round
  in a circle. `goal.test.ts` follows the glow to the end, with landings that do not exist yet. It points and does not
  lock. Something `soft` does not glow and is only pointed at after a wait, so exploring is not interrupted.
- **The map is the middle**: trips come back to it, so there is one place to choose from. Tap a world, its name or its
  window to go; the arrow, top left, comes back, as does zooming right out. It starts close, with the Sun, the four nearest
  planets and our Moon drawn big enough for a small finger; zooming out or the "More" planet shows the rest. The big
  button is what comes next where the child is: up, land, or on the last flight the house beside Earth.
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
- Voice (`voice.ts`), for now: the device's own voice reads every line by itself, and none of the old
  recordings play here, so a trip never has two voices. Browsers are silent until a touch, so everything begins with a big play button, and the first line is said from inside that tap.
  Lines are for listening: 16 words at most (`goal.test.ts` checks the ones kept as data). The real recordings are left until the design has settled (owner).
- Beside Earth the game now and then asks "Will it be day or night at your house next?" and Earth's turning
  gives the answer. Nothing to press, no score.
- `localStorage` keeps `spaceninja:mornings`. `spaceninja:first-trip` is from the earlier version and is only read to
  bring its saves over (`readMornings`).

## The worlds

- True: order, relative size, tilt, spin direction, which spins and orbits are faster. Squeezed:
  distances, the giants' sizes, day lengths. On the map the planets do not go round, because when
  they did the inner ones were too fast to tap (owner). Slowly, or when asked to, is untried. A world's year
  is told on a visit, in birthdays, with a small picture of it and Earth going round at their true paces.
- Haumea, Makemake and Eris have never been photographed close up; the game says their picture is a guess.
- **A new landing** needs `land: true` in `worlds.ts`, an entry in `landings.ts` (its place there is the order it is
  suggested in), its own ground scene, and only what is true of that sky. The goal, the window and the words follow
  from that, also for one on the far map. A finished game opens again with that one window dark.
- A world without a landing has no window, so it never looks unfinished: it has its fact, how often morning comes there
  because it turns (`morningLine`), its year and its moons.
- Our Moon stands beside Earth on the close map (`MOON_ON_MAP`), not where its orbit has it, and goes to its orbit during
  the flight. On the map of every world there is no room for it, but its window is still in the row.
- The Moon has no air: black sky by day, no glow before sunrise, hard shadows, stars only in the dark.
  Earth hangs still there and is lit from where the Sun is (`earthLight` in `moon.ts`). It is drawn a
  little over twice as wide as the Sun, not the true nearly four times, or it would not fit.
- The Moon's ground is the real Taurus-Littrow valley, from orbiter measurements (`moonLand.ts`, files in
  `src/space/moon-land/`, made by `scripts/prepare-moon-land.py`, credits in `maps/README.md`). The files
  hold no sunlight; shadows come from the shape. Only rocks and craters under a few metres are made up.

## How it is built

- `turning.ts` holds the one number everything follows (`turn`); the garden and Earth in space are the
  same moment seen from two places and must never disagree (`garden.test.ts` checks this).
- `journey.ts` poses the climb as pure functions of `lift` (0 garden, 1 space). It ends exactly at the
  solar system's own view of Earth; `main.ts` then swaps scenes with nothing moving.
- `src/space/worlds.ts` is the data (sizes, orbits, tilts, facts), `system.ts` the scene, `view.ts` the
  camera and flights, `maps/README.md` the map credits. `landings.ts` lists the worlds to land on, with
  their words; `mars.ts` and `moon.ts` are their ground scenes, on what `ground.ts` shares.
- A flight between a planet and its moons goes round the planet (`round` in `view.ts`) and meets the moon from the side
  the child is on. Other flights use `between`. Neither may take the camera through a world.
- Both horizons are kept clear, because the Sun rises at one edge of the picture and sets at the other.
- In dev and playtest builds the console has `garden.hold(hour, lift, world, landHour)` to freeze a moment (`null`
  for the map; `landHour` stands on the world at that hour there), and
  `garden.run(seconds)` to skip ahead.
- **Sizes that matter:** the first visit downloads both games for playing offline (about 13 MB), which could be cut by
  leaving the old one out. The Moon's ground is the heaviest scene; `SPOKES` and `RINGS` in `moonLand.ts` make it lighter.

## Open questions

- A few facts use numbers a five-year-old may not hold, such as 117 days.
- Is it smooth on a real phone, above all on the Moon? Is the voice clear?

## Next, once the flow feels right

- Mercury, where the Sun is huge, and Pluto, where it is a bright star, so that each morning is different.
- Mars on its real ground, the way the Moon's was made.
- The recorded voice, last.
