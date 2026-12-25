# Plan: teach that Earth turns

For the session that builds this. Written 25 December 2026, from filming the game and a prototype. No child has played either.

**Try it:** `npm run dev`, then `/turn.html`. Add `?way=window` or `?way=ride` for the two ways it was made from, and
`&zone=Australia/Sydney` for a house in the south. It is in dev and playtest builds only. Code: `src/garden/letgo.ts` (where
the camera is) and `turnEarth.ts` (the page).

## Why the game teaches the wrong thing now

The brief blamed pulling the Sun. That is right: the finger, the dotted path and the hand all move the Sun, even for a child
who only watches. **There is a second cause, and it is worse.** On the ride beside Earth the camera follows the house, so the house
stays still in the picture and the *Sun* sweeps in and slides behind Earth. The scene meant to correct the wrong idea is a film of it.

**So: while Earth turns, the camera may not turn with it. The Sun stays put in the picture.**

## What is known about children

[The research](research-children.md) is from abstracts only and thin for five-year-olds. Three things shaped this plan: seeing the ground and
space views matched up helps; turning and going round the Sun together puzzles them, so they are kept apart; few very
young children blame Earth's shadow for the Moon's shape, so we must not plant it.

## The central moment, and what was turned down

The Sun sinks over the garden. Just before it touches the ground **the camera lets go**: the Sun stops, and the garden tips off into
the dark, in one shot, until Earth is a ball with the house on it. A window opens from the house, showing the garden at that
moment. Then the finger turns Earth.

| Way | Seen as a film | |
|---|---|---|
| Window only: the garden shrinks into a window beside Earth | Clear once there, but it jumps at the very step that needs explaining | no |
| Flight only, no window | The strongest few seconds, but then nothing says what turning Earth does to the sky | no |
| **Flight, then window** | Each covers the other's gap | **yes** |

To keep when it is rebuilt:

- The Sun must stay in sight (`clearSun`) and end where it set (`layoutFor`). Early versions got both wrong. It still grows, as if nearer.
- The camera faces as it did at sunset: Sun on the right in the north, on the left in the south, in both views. From the south Earth is
  south side up and turns clockwise. That is right, though a grown-up may think it a mistake.
- At dawn the window's Sun is on the other side from the big one, because the house then faces us. True, perhaps confusing.
- The finger can turn Earth back a little, but it rolls on again: backwards would show the Sun rising in the west.

## What the child does

| Minute | Does | Should then believe |
|---|---|---|
| 0:00 | Presses play. The garden, at the real time of day. Touches the dog, the child | This is my house |
| 0:20 | Presses the rocket. Time runs on to the next sunset, the Sun sinks, the camera lets go | The Sun stopped. My garden is what moved |
| 0:45 | **Turns Earth to morning**, then to bedtime, with a hand to show how | I turn Earth, and that makes day and night |
| 2:00 | A second house on the far side. "It is lunch here. Who is asleep?" Taps it | It is always day somewhere |
| 2:45 | **The Moon.** Moves it round Earth; the window shows it in the garden's sky. Makes a round one, a thin one, then tonight's | The Sun lights half. We see it from different sides |
| 4:15 | **The year.** From further out, pulls Earth once round the Sun. Back at the start: a cake and one more candle | Once round is a birthday, not a day |
| 5:15 | Home through the window. Garden at the real time, with tonight's Moon if it is up | I can look out and check |
| after | The map is free: any world, any landing. Earth is the place to turn, any time | Other worlds turn too |

A child may leave at any step and come back to it. Later visits open with everything free. Nothing is scored.

**Moon.** The finger moves only the Moon, on a ring round Earth; Earth and the Sun hold still, and the Moon's lit half always faces the Sun.
The window shows it large, as seen from the child's half of the world: a growing Moon is lit on the right in the north, on the left in
the south. The ring is tilted so the full Moon passes *above* Earth's shadow, and no shadow is drawn. Tonight's shape comes from the date, with
no signal (`src/toys/moonPhase.ts` has the angles).

**Year.** A different picture, so it is not taken for the day: from high above, Earth small, no window, no house going dark. Its spin is not
drawn; the voice says "it spins 365 times on the way". Seasons are left out: I agree with the brief.

**Real time.** Our sunrise is always near six, so the clock alone would be wrong in June and December. Open in day, evening or night by the
real Sun's height for that date and place, with no clock on the screen.

## Kept, changed, removed

- **Kept:** the garden, blast-off, the map, both landings, the voice, touching friends, `turning.ts`.
- **Changed:** blast-off *is* the letting go; the rocket leaves the picture first, so it does not steal the look. On landings the child turns
  the *world* from beside it, then watches its morning. In the south the garden is the other way round, or the house hides the sunset on a phone.
- **Removed:** pulling the Sun, everywhere, with its path and hand; `rideYaw` and `rideReach`; "a morning for every world". Its row of windows
  becomes three pictures that light up: turn, Moon, year.

## Not true to scale, and how that is kept honest

- The Sun is far too small and near, the house far too big, the Moon too near. Light is drawn as if the Sun were far away, so half of each
  ball is lit. Said once: "The Sun is really much bigger, and very far away."
- The garden's Sun crosses a narrower sky than the real one, but sets at the right turn. Days are always 12 hours, and time is squeezed.

## Order to build in, riskiest first

1. **Put the prototype before a child, or three.** Ask the first question below. If they still say the Sun moves, stop and rethink.
2. The moment inside the real game, with the rocket, on a real phone: the window draws the garden twice each frame.
3. Stop pulling the Sun in the garden and on landings. Until then the rest of the game argues against the new part.
4. The Moon: next most likely to mislead. Film it, north and south, before adding words.
5. The second house, real time and tonight's Moon.
6. The year. Drop it if it blurs the first idea.
7. The three pictures in place of the windows; then docs and tests.

## The test that can fail

**Asking a child**, some minutes after playing, without the game in sight and without helping. Give two balls and a lamp for the first two; what they
do counts for more than what they say. Do not say "turn", "spin" or "move" first.

| | Ask | Right | The usual wrong answer |
|---|---|---|---|
| Day | "It is getting dark at your house. Show me why." | Turns the Earth ball, lamp left alone. "We turned away" | Moves the lamp, or "the Sun went down / to bed / behind the hills" |
| Year | "You are five. What does Earth do before you are six?" | Takes the ball round the lamp, once | Spins it once; or "it gets dark" (day and year mixed) |
| Moon | "Sometimes the Moon is a thin smile. Where did the rest go?" | "It's still there, but dark", or "the Sun shines on its side" | "Clouds", "it broke", "Earth's shadow" |

"Earth spins" with the lamp then carried round is a **fail**: it is the words without the idea. The Day question passes if at least
four of five children get it. Fewer means the central moment does not work, whatever else is liked.

**Silent frames**, shown to somebody who has not read this. Ask only "What is moving? What is staying still?"

| Frames | Must say | Fails if they say |
|---|---|---|
| Garden to space | The ground, or Earth, tips or turns, carrying the house; the Sun stays | The Sun goes down, away, round or behind |
| Turning Earth | The ball turns; the Sun does not | The Sun moves (in the big picture), or the light goes round |
| The Moon | The Moon goes round Earth; the same side is always lit | Earth's shadow covers it; the Moon's light switches on and off |
| The year | Earth goes round the Sun, once | It gets dark; the Sun goes round |

In the first garden frames, before letting go, "the Sun goes down" is right: that is what it looks like. **Any one fail, on any screen, in
London or Sydney, fails that part.** Also fails: the Sun's middle shifts by more than a twentieth of the picture's longer side after letting go, or
is hidden at any moment before the window opens.

## Least certain

- Whether a five-year-old joins the window to the ball. The tail between them and the shared house are all that say so.
- Whether 15 seconds of watching before the first turn is too long.
- Three ideas in five minutes may be two too many. If so, keep the first, and give the Moon and the year their own visits.
