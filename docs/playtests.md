# Playtests

What happened when somebody played, newest first, and what changed because of it. Seeing a child play counts for most.
Say who played: a test by an assistant finds places to get stuck, not whether it is fun. What to ask a child, and what counts
as understood, is in [the test that can fail](test-of-the-idea.md).

## The game since the restart

### 25 December 2026: an assistant, watching silent frames of the turning Earth

- The letting go, the turning and the Moon read rightly, north and south.
- The house on the other side came into view in bright sunshine while the child's own slipped into the dark, and could be taken for it. It
  comes after the first morning and bedtime now.
- The child's house left the picture for a while, upright and sideways. It stays whole now. The Moon was very small on a phone; it is bigger.

### 25 December 2026: the owner, with the open map

- Looks and feels great, but fails at the main thing, teaching why the Sun rises and sets: it feels as if the Sun goes
  round Earth. It should show how Earth really spins and goes round the Sun, and why the Moon looks the way it does. It does
  not have to do that on every world. 
  **Led to:** Earth is what turns under the finger now, and the camera lets go of it at sunset. See [the design](design.md).

### 25 December 2026: an assistant, played from pictures, on three screen sizes

- Never stuck and never in a circle; the pictures alone led to the end.
- Touching the dog, the child or the rover did nothing. They hop and make a sound now.
- "The Sun is still shining, on the other side!" was said with no Sun in sight. The view now comes round until it shows.
- "The little windows are still dark" was a riddle. It says where it is dark now.
- The words covered the Sun and the house on some screens. They keep clear of them now.
- Not known: whether it is fun, smooth on a real phone, or understood. Not changed: see the open questions in
  [the design](design.md).

### December 2026: the owner, three times

- **First version:** the Sun could be pulled backwards, which teaches something wrong, and Earth and the Sun in space
  looked good but explained little. The Sun only goes forward now, and space became the real solar system.
- **With the solar system:** hard to know what to do or how to get back, nothing to show how to pull the Sun, and the inner
  planets too fast to tap. The Moon should look real. It got the hand and arrow, a voice, a calm map and the real ground.
- **With a guided first trip:** looked great, but "forced me to go back and forth". The guide was replaced by an open map
  with one goal.

## The old game

The player was the owner's son, in the 5–8 target range. Files named here are the old game's.

### Playtest 1 — 21–22 October 2026

**Build:** main before the quiet arrival (toys: Moon jump, Earth bedtime spin, Saturn bath).

- On arriving at a world he went straight for the gold rings. Finding places works.
- He was confused by how much was going on at once on arrival.

**Led to:** the quiet arrival. The toy and Journal stay hidden until the third find, then the
toy pops in as the next step (`setVisitStage` in `src/ui/ui.ts`, `e2e/quiet-arrival.pw.ts`).

### Playtest 2 — 22 October 2026

**Build:** tag `playtest-2` (main `36e99f7`): quiet arrival plus the Mars rover.

- **Mars rover confused him.** Commands floating down to Mars with a delay is a clever way to
  show signal delay, but probably too complex for this age.
- **After a world is complete, it is not clear what to do next.** He found the button back to
  the Space map, but then did not understand what to do, even though the narration said
  "X is ready". Spoken guidance alone was not enough.

**Owner's conclusion:** every change of state needs reviewing for whether a child can tell what
just happened and what they can do next, shown on screen rather than only said.

**Led to:** a state-change audit (`design/state-audit/`) and a ranked fix list before any new
toy. The Sun line-up waits until after playtest 3.

### Blind test — 25 December 2026

**Build:** `117e48c`, Earth turns and the Sun stays. Twelve AI viewers of silent frames, no child. Full report: [blind test](blind-test-2026-12.md).

- **Garden to space failed**, in London and Sydney: "I could not tell whether the Earth was turning or only the camera was moving."
- Turning Earth, the Moon and the year passed. Turning night into morning was the best moment.
- The hand went against its own arrow for the Moon, the Moon at home was lit from the wrong side, and a child was sent to look for a Moon that had set.

**Led to:** going up first and turning after, with the camera still; the hand and arrow sharing one direction; the Moon at home lit from
where the Sun is; "Earth turned your house", not "you", when nobody touched it.

**Round two,** four new viewers: passed in both places. "The sun doesn't go down; the Earth turns the house away from it." Weakest: the
turn was "slow and fairly small", so it now goes further and faster.
