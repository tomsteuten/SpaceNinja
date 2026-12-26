# The design now, and why

How the game works today and the reason for each part, so that it can be changed on purpose. These are choices, not rules;
the few things that stay are in [AGENTS.md](../AGENTS.md). "Owner" and "playtest" say where a reason came from
([playtests](playtests.md)).

## The central moment

- **Up first, and then Earth turns.** The rocket goes, time runs on to the evening, and just before the Sun touches the ground
  everything stops. The camera goes up, in one shot, until Earth is a ball with the house on it. Only when it is still does
  Earth turn, by itself, and take the house into the dark, while the window shows the Sun set in the garden.
  Why one at a time: when the camera pulled back while Earth turned, silent viewers took it all for the camera moving
  ([blind test](blind-test-2026-12.md)). Why at all: in the version before, the child pulled the Sun across the sky, and beside Earth the camera
  followed the house, so what was seen was a Sun going round us, whatever the voice said (owner, December 2026).
- **So: while Earth turns the camera may not turn with it.** Beside Earth nothing about the camera depends on `turn`
  (`letgo.ts`). The Sun stays at the place in the picture where it set, for turning and for the Moon. `clearSun` tips the view
  up a little on the way, or the hills roll up over the Sun, which looks like a sunset again. It still grows, as if nearer.
- Sun on the right in the north, on the left in the south, on the ground and beside Earth. From the south Earth is
  south side up and turns clockwise. That is right, though a grown-up may think it a mistake. The garden is mirrored
  there, so that the house does not hide the sunset.
- **The rocket** roars, smokes and is out of the picture some seconds before the Sun stops, so it does not steal the look.
- **The window** shows the garden at that very moment, with a beam to the house it is seen from, to join the two views: that
  is what the research says helps ([research](research-children.md)). It is drawn on every second or third frame, without shadows.
- The child's own house stays whole and in the picture all the way, because it is the thing that moves. That is what limits how big Earth is on a phone.
- With reduced motion there is no flight: a dark cut, with the Sun in the same place before and after.

## Beside Earth

- **No finger moves the Sun, anywhere.** Touched, it wobbles, and stays. Nor does its face turn, or its surface move
  (`sunInSpace` in `sky.ts`): it used to turn with Earth, which drew the eye to it and was confusing (owner). Three pictures: turn Earth, take the Moon round it,
  take Earth round the Sun. A picture lights when it has been done, and stays lit (`spaceninja:pictures`).
- **Only the first turning of Earth comes by itself.** After it the pictures, the map and the way home are there at once, and one
  is suggested, never required. Why: a guided trip before "forced me to go back and forth" (owner). Later visits begin with everything open.
- **Earth is a heavy ball that rolls one way** (`heavy.ts`): it can be pushed back some 80 degrees, harder and harder, and
  rolls on forward when let go. Letting it run back freely would show the Sun rising in the west; a dead stop feels broken.
- **The Moon** may be taken either way, because looking for its shapes is a matter of here and there. Earth turns
  underneath so that the house is always where it is night with the Moon up, and the window is never untrue. When that is a long way round
  the window shuts meanwhile, or a whole day flashes by in it. Growing,
  the Moon is lit on the right in the north and on the left in the south. No shadow of Earth is drawn or named:
  few very young children think of it, so we must not plant it. Its last shape is tonight's real one (`tonight.ts`, no signal needed).
- **The year** is a different picture, so it is not taken for the day: from far away, no window, no houses, a cake at the place
  where it begins and one more candle when Earth is back. Its spin is only told. Seasons are left out: too much at once.
- **The house on the other side** has a blue roof, and comes only after the first morning and bedtime: in the first films it came round in bright
  sunshine while the child's own went into the dark, and could be taken for it (playtest). Tapping it shows that garden in the window, where it is the other time of day.
- **Home** is through the window, or the arrow: the garden opens at the time it really is, and the rocket lands after us.

## The trip

- **The first trip begins in the afternoon,** whatever the time, so that the Sun is there to be watched. Coming home from it is coming
  home to the time it really is. Later, from a night or a morning, the rocket goes and we come out beside Earth as it is now.
  Why: running on to the evening from there sent the Sun and the Moon racing right across the sky, the very idea this is
  meant to undo, and in winter most play is after dark.
- **After that the garden opens at the real time of day** for the device's time zone, by the Sun's real height, because the clock alone
  is wrong in June and December. Nothing there moves until the rocket goes. The real Moon is in the sky when it is up,
  with its sunny side towards the Sun. From up to two hours before sunset the Sun is held a little above the ground, so that there is
  an evening left to watch. Near the poles, where the Sun may not rise or set, day and night at home can be wrong.
- **What to touch next is worked out in one place** (`nextAt` in `goal.ts`), from where the child is and not from a stored step, so
  wandering or reloading cannot leave it wrong. Something `soft` is only pointed at after a wait, so exploring is not interrupted.
- **The map** has every world free. It starts close, with the Sun, the four nearest planets and our Moon drawn big enough
  for a small finger; zooming out or the "More" planet shows the rest. The arrow, top left, always goes one place back: world,
  map, Earth, garden. A finished game can be played again from the start screen.
- **Landings: the world turns by itself, and its morning comes** in about half a minute, with somebody to touch meanwhile. No finger
  moves the Sun there, and there is no extra step before landing. Why: it is true, and a second thing to learn to turn would not add to
  the first. From the ground it does look as if the Sun comes up, so the words say what turned.
- **Touching somebody is answered** (`friends`, `hopping`): the dog, the child and the rover hop and make a sound. Before,
  every touch on the ground but one was told what to do instead, which teaches that touching is pointless (playtest).
- **Shown, not told** (`hint.ts`): a dotted path with an arrow, and a hand that really turns Earth along it, so
  a child who only watches gets there too. The hand still moves with reduced motion, because it is the instruction.
- Voice (`voice.ts`), for now: the device's own voice reads every line by itself. Browsers are silent until a touch, so
  everything begins with a big play button, and the first line is said from inside that tap.
  Lines are for listening: 16 words at most. The real recordings are left until the design has settled (owner).
- Saves from before (`spaceninja:mornings`, `spaceninja:first-trip`) asked for other things, so they are removed and everybody begins at the beginning.

## Not true to scale, and how that is kept honest

- Beside Earth the Sun is far too small and near, the houses far too big, the Moon too big and near, and its ring is tipped 18
  degrees instead of 5, to keep a full Moon plainly clear of Earth's shadow. Light is drawn as if the Sun were far away, so half
  of each ball is lit. Said once: "The Sun is really much bigger, and very, very far away."
- Days are always 12 hours, and time is squeezed. The real day and night are fitted into those hours when the garden opens.
- The garden's Sun crosses a narrower sky than the real one, but sets at the right moment of Earth's turn.
- The other house is exactly opposite, wherever that is, also in the sea. Its garden is made up.

## The worlds

- True: order, relative size, tilt, spin direction, which spins and orbits are faster. Squeezed:
  distances, the giants' sizes, day lengths. On the map the planets do not go round, because when
  they did the inner ones were too fast to tap (owner). Slowly, or when asked to, is untried. A world's year
  is told on a visit, in birthdays, with a small picture of it and Earth going round at their true paces.
- Haumea, Makemake and Eris have never been photographed close up; the game says their picture is a guess.
- **A new landing** needs `land: true` in `worlds.ts`, an entry in `landings.ts`, its own ground scene, and only what is true of that sky.
- A world without a landing has no astronaut by its name, so it never looks unfinished: it has its fact, how often morning comes there
  because it turns (`morningLine`), its year and its moons.
- Our Moon stands beside Earth on the close map (`MOON_ON_MAP`), not where its orbit has it, and goes to its orbit during
  the flight. On the map of every world there is no room for it.
- The Moon has no air: black sky by day, no glow before sunrise, hard shadows, stars only in the dark.
  Earth hangs still there and is lit from where the Sun is (`earthLight` in `moon.ts`). It is drawn a
  little over twice as wide as the Sun, not the true nearly four times, or it would not fit.
- The Moon's ground is the real Taurus-Littrow valley, from orbiter measurements (`moonLand.ts`, files in
  `src/space/moon-land/`, made by `scripts/prepare-moon-land.py`, credits in `maps/README.md`). The files
  hold no sunlight; shadows come from the shape. Only rocks and craters under a few metres are made up.

## How it is built

- `turning.ts` holds the one number everything follows (`turn`); the garden and Earth in space are the
  same moment seen from two places and must never disagree (`garden.test.ts` checks this).
- `letgo.ts` is where the camera is, from the lawn to beside Earth and for each picture, as pure functions in space's frame, where standing
  still really is standing still (`letgo.test.ts`). `nearby.ts` draws it, `beside.ts` is what happens there and what a finger does,
  `main.ts` is the places and the way between them. `journey.ts` is the view from the lawn on each shape of screen.
- A flight to or from Earth begins or ends in exactly the picture seen beside it. The near Sun goes to its place on the map meanwhile (`sunAt` in `system.ts`).
- `src/space/worlds.ts` is the data (sizes, orbits, tilts, facts), `system.ts` the scene, `view.ts` the
  camera and flights, `maps/README.md` the map credits. `landings.ts` lists the worlds to land on, with
  their words; `mars.ts` and `moon.ts` are their ground scenes, on what `ground.ts` shares.
- A flight between a planet and its moons goes round the planet (`round` in `view.ts`) and meets the moon from the side
  the child is on. Other flights use `between`. Neither may take the camera through a world.
- Both horizons are kept clear, because the Sun rises at one edge of the picture and sets at the other.
- In dev and playtest builds `?now=2026-12-25T21:00Z` sets the clock, and the console has `garden.run(seconds)` to skip
  ahead and `garden.state()`.
- **Sizes that matter:** the first visit downloads both games for playing offline (about 13 MB), which could be cut by
  leaving the old one out. The Moon's ground is the heaviest scene; `SPOKES` and `RINGS` in `moonLand.ts` make it lighter.

## Open questions

- Does it teach? No child has been asked yet. [The test that can fail](test-of-the-idea.md) says how to.
- Does a five-year-old join the window to the ball? The beam and the shared house are all that say so.
- At dawn the window's Sun is on the other side from the big one, because the house then faces us. True, perhaps confusing.
- Is it too long before the first turn, or three ideas too many for one sitting?
- A few facts use numbers a five-year-old may not hold, such as 117 days.
- Is it smooth on a real phone, above all with the window open and on the Moon? Is the voice clear?

## Next, once the flow feels right

- Mercury, where the Sun is huge, and Pluto, where it is a bright star, so that each morning is different.
- Mars on its real ground, the way the Moon's was made.
- The recorded voice, last.
