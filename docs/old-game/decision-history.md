# Space Ninja decision history

This records consequential product and engineering reversals without turning every previous
solution into a permanent instruction. Current operating guidance lives in `AGENTS.md`.

## 2026-10-23 — One narration voice: ElevenLabs Emma

DECISIONS.md #5 said "Kokoro while building, a paid ElevenLabs pass later", so a child heard two
voices. All shipped narration is now ElevenLabs Emma, and the owner made that the rule: every
new cue is recorded in Emma with a plain generator run. Kokoro stays only as a keyless local
fallback for development.

## 2026-10-22 — A quieter arrival: the places first, the toy as the reward

The owner's first child playtest: on arrival the child went straight for the gold rings, so
finding them works, but was confused by how much was going on at once (five buttons, a
caption, a Words button, a counter and two queued voice lines). The owner chose progressive
disclosure and a quieter screen over more animation or narration: no pulsing rings, no
immediate pointing hand. During the hunt the row is Space map and Listen (Earth keeps Day &
night, its toy); the world's toy pops in after the third find and the Journal and Day & night
follow once it has been played. Held buttons keep their grid cells so Space map never moves.
Listen stays as the replay and the sound-off Words route; the heading loses its caption while
the hunt is on and its Words button goes quiet (hidden when sound is off). Only the arrival
welcome speaks at arrival: the find instruction is now a nudge after a quiet spell, never
queued behind the welcome. Child comprehension of the new arrival is unverified.

## 2026-10-20 — Toys first, instead of adding worlds in waves

The owner changed direction: stop adding worlds sideways and give each destination one
hands-on toy that teaches one big idea with real numbers. The Moon jump was the first, and
the Storybook crayons restyle was chosen as the visual style. Five worlds plus a growing
wave plan had produced breadth without a reason to come back; the toy is meant to be that
reason. `docs/toys.md` replaces the 15 October expansion handover. DECISIONS.md is now a
short list of current decisions (toys first, crayons style, real imagery, no invented ground
on giants, Kokoro while building). The old locks on map pages, the first-session rail, three
places per new world, writing `content/worlds.md` before code and once-per-wave visual
approval are no longer locked: the code keeps working as built, and visual changes are now
reviewed per screen. AGENTS.md drops the wave plan and the ban on new docs and prototypes,
and records the owner's standing permissions so every assistant follows them. No child
evidence yet; the next child playtest decides whether toys keep children coming back.

## 2026-10-19 — Finish Earth's feedback and distinguish design tests from invariants

The owner authorized the repository review's Earth improvements and clear-cut supporting
fixes. The review found the house small beside its gesture coach and the new activity cues
unrecorded. The house is enlarged, its lit windows and night outline strengthened, the coach
reduced and moved clear, and a current-state highlight distinguishes day, night and morning.
Four bundled local Kokoro cues complete the activity's essential spoken feedback; a new
state interrupts stale activity narration. Done and Space map remain immediate exits.

The expansion tests allowed a three-place authored set but still demanded four possible
arrivals and random variation. A single-set fixture now exercises the same reachability,
placement and selection checks while variety assertions apply only to multi-visit pools.
The original handover's hidden-map/full-turn instruction is replaced with the current
night-and-morning invitation. DECISIONS.md now permits explicit owner-authorized revisions
using browser/device evidence or owner judgement, with child evidence still strongest.
These changes do not claim child comprehension or target-tablet audio approval.

## 2026-10-17 — The map-return guard measures from the last press

The 14 October guard started its 1.2 seconds when the map appeared and blocked the old
footprint unconditionally until then. Deploy run 38669484382 failed eight browser checks on
tablet and short landscape: after an animated return, the first deliberate tap on whichever
destination sat under the old button was ignored, including a different world (the Sun on
short landscape). The window now runs from the press that returned, extended by each press
it rejects. During an animated return the destination buttons are not on screen, so a repeat
there cannot launch anything; for an instant return press and map coincide, so the double-tap
protection is unchanged. Tests that return and tap at once wait the guard out
(`settleMapReturn`), as `settlePanel` does for panels. Still a design choice for the tablet.

## 2026-10-14 — Repeated return taps and a visit's next step

An independent Claude browser review reported return taps launching Earth again, photo
words overlapping images at 1095×539, a vanished-arrow instruction, and a completed visit
that kept pointing back to the journal. Baseline captures from `91f27fa` reproduced these
behaviors; the narrower standard landscape layout did not reproduce the photo overlap.

The fix protects the old Space map button footprint (plus 12px tolerance)
for 1.2 seconds after the map appears. It catches both rapid and roughly one-second repeat
taps, including their trailing pointer/click events, while another location or keyboard
activation remains available immediately. This bounded interval is a design choice to
evaluate on the tablet, not a claim about children's tap timing.

Photo flex sizing now constrains the image itself when its figure shrinks, reserving space
for words and exits. Close controls retain contrasting backgrounds on hover. The last-place
instruction follows current visibility. Completion names this trip; after opening the
journal, emphasis moves to the existing Space map control. The journal explains that
further visits offer more places. Three-per-visit selection and all persisted facts stay
unchanged. This replaces the unconditional post-completion journal invitation, which the
review found led back to an already-seen screen.

Full-resolution local captures and automated geometry checks informed these repairs.
The owner granted advance visual approval, waived screenshot delivery and authorized
publication on 15 October.
No physical-tablet, listening or child test has been performed in this pass.

## 2026-10-12 — Keep the default map framing; restyle rather than promote the explorer

The owner observed that the close-flight explorer (`?explorer`) looks nicer for adults but
may not suit children. The [review](../../design/explorer-review-2026-10-12/index.html) agreed:
its play (low flight over real places, release to stop, open worlds) suits children, but its
presentation relies on reading, 9–10px decorative caps, thin look-alike icons, a worded exit
and a Places list that turns finding into choosing. Recommendation: keep the close flight
and adopt the adventure's controls, preferably as a mode on an arrived world rather than a
second app. Not yet implemented; no child or physical tablet has tested either judgement.

From the map study, the neighborhood model became the tested source of map membership, and
`childNeighborhoods()` ensures unbuilt fixtures never reach a child. A prototype applying the
study's framing to the default map was compared at scale 1
([captures](../../design/map-framing-2026-10-12/README.md)). It enlarged worlds on phone and
tablet but shrank them in short landscape, left Saturn overlapping Earth, made the camera
follow orbiting worlds and overrode map pinch-zoom. The default framing therefore stays; the
study framing should arrive with paging, when a Jupiter neighborhood exists.

## 2026-10-08 — Prototype neighborhoods without replacing the map

The owner authorized merging the journal-test fix and implementing the proposed map study.
The existing framing expands to the furthest revealed orbit, and its phone tray positions
the fourth and fifth worlds explicitly. Those constraints motivated an opt-in `?mapstudy`
route: page a bounded set of destinations while preserving the real scene, existing flights
and save IDs. Unbuilt worlds are unavailable presentation fixtures, never catalogue entries.

The first prototype uses camera cuts and labeled arrows rather than animated paging and
neighboring planet peeks. This tests capacity and camera handoffs with fewer moving parts;
it does not establish that children understand the paging cue. Full-resolution comparisons
are recorded under `design/map-study-2026-10-08/`. The default map remains the approved screen
while the owner reviews this one. Physical-tablet performance and child comprehension are
still unverified.

## 2026-10-06 — Connect Earth's discoveries to a readable world journal

The owner authorized the Earth-loop polish and continuing with AI/adult testing because
child testing is currently unavailable. Review of the implemented loop found no explicit
saved-place feedback on reward photos, a journal mixing discoveries from every world with
many question marks, and completion emphasizing departure before revisiting the finds.

Reward photos now identify the journal and visit count; the third find offers a direct
See discoveries route. Journal gains the completion emphasis while Space map keeps its
position. The journal's pictured world selectors open a six-place authored page. Unknown
places retain neutral symbols; found places open a dedicated story, with a clear route
back to all places, the real photo, and exploration. This replaces the expanded story
under a long global grid. Short-landscape words scroll within the story instead of
pushing the return below the viewport.

This is a local implementation with browser/screenshot evidence, not a claim of child
comprehension or a deployment. The existing saved progress, photo provenance, lazy loading,
and opening-tap guards remain the basis of the loop.

## 2026-10-05 — A clear first-Earth choice and hands-on day/night

The owner requested implementation of the strongest improvements from the product review.
The review found competing first-Earth invitations, an unimplemented invitation animation,
and an educational mismatch: the last-place arrow rotated the Night Side into daylight.

The map now suggests Earth first with its already-recorded cue. Its first arrival offers
Turn Earth or Find places; the latter immediately starts exploration and suppresses repeated
lesson invitations. Space map remains available. In the Earth lesson, dragging turns the
surface under fixed sunlight; tapping the canvas or the accessible Turn Earth control
requests a gentle quarter turn. The surface stops when the gesture stops. Done restores
the initial hunt orientation. Other worlds retain their timed day turns.

This revises the equal-cell row for two explicit contexts rather than imposing a linear
game. The controls use rounded tactile surfaces and larger pictured actions. Listen now
replays directly; a visible Words entry preserves written facts. The hunt arrow orbits the
viewpoint rather than changing the world's illumination. No new recordings or save schema
were required. The changes are local and require real-device child observation; no new
deployment or owner visual approval is claimed.

## 2026-10-04 — Reconcile active documentation with the implemented game

The documentation/comment review found completed September plans still presented as next
steps, contradictory route and narration descriptions, and copyable restyle prompts that
would reverse the approved October row. Source confirmed catalogue framing, a generic
orbiting-body builder and derived badges/explorer were already implemented; the Sun was
already visitable. Copy and reveal gates still live in config, and expansion retains manual
body-id, test-radius, responsive-layout and explorer/offline dependencies.

The active roadmap now describes those actual interfaces and a one-world checklist. Old
Moon/Jupiter prompts are retired, including the invalid ring-plane representation of a
shadow on a body. Parented moons and map composition alternatives remain proposals. The
current checkpoint is short; September details moved to dated implementation history, and
baseline-specific handoffs explicitly identify their historical scope. README, narration
notes and comments now describe per-cue playback, deliberate Listen/Words panels, shared
lifecycle ownership and precached thumbnails versus lazy full photographs.

This is documentation and comment cleanup, not a new product decision or game behavior
change. Dated reviews and regression evidence remain. No asset regeneration or visual
approval is implied; target-device listening and child comprehension remain unverified.

## 2026-10-03 — One aligned action row and deliberate reading panels

Child feedback found both discovery exits and the route back to the space map unclear.
The subsequent pictured exits and Sun visit were successful, but the owner found the
button layout untidy and the operating-system emoji visually inconsistent. A clickable
study kept one bottom row rather than scattering navigation into opposite corners. The
owner approved its screenshots and authorized implementation and publication.

Space map and Journal anchor opposite ends of equal cells; Listen and supported Day &
night sit between them. Stop changes within its existing cell. Activities appear from
settled arrival so the row does not rearrange halfway through exploring. The persistent
fact card and Earth-only About control are replaced by one deliberate reading/listening
panel. Muting labels that entry Words; it never removes the written facts. Real world
pictures and lazy discovery thumbnails replace emoji in these UI surfaces. Photographs
retain their immediate X and guarded pictured return, including the fresh-pointer
backdrop invariant. The journal preserves the full collection and its counts.

This reverses the serif world names and compact folded fact card of the September theme.
Those were design choices; large touch areas, low reading burden, visible gold targets,
escape routes and narration/lifecycle correctness remain constraints. The camera reserves
the approved row through its projection rather than by shifting the canvas. The layout
has a single CSS owner instead of another layer of screen-specific overrides.

The deployment gate caught a resize race in that projection: applying the row offset
could publish a new camera aspect before the renderer applied its matching field of
view, leaving Earth too small after rotating back to portrait. Stage now owns both
viewport sizing and projection offsets, so reframing sees a consistent lens. The
existing phone rotation check reproduced the failure locally before this correction.

Two subsequent landscape failures passed in isolated reruns. Their traces exposed
driver timing assumptions rather than game failures: the pictured return was pressed
inside its intentional opening guard, and a skipped day turn's held angle was read
before the following world frame presented it. The driver now waits for those existing
preconditions while retaining the dismissal and exact full-turn assertions. Game
behavior and the half-second guard are unchanged.

The owner also reported a preview stuck on loading. The real startup shell now handles
script failures independently of the game bundle and offers a retry after failed or
prolonged loading. The offline shell is restricted to actual game routes so a nested
preview cannot receive the game's HTML at the wrong base URL. A browser regression
deliberately blocks the main bundle and verifies retry into the real game.

Screenshots document the implemented phone, tablet and short-landscape screens in
`design/ui-implementation-2026-10-03/`. Physical-tablet listening/performance and whether
children understand Listen and the pictured map are still observational questions.

## 2026-09-26 — Show the source of daylight during the child's day turn

The side-on teaching view showed the terminator, but left the Sun outside the frame. The
owner approved a visible Sun pass while retaining the child-triggered activity. The real
Sun sits 105 Earth radii away, almost 90 degrees from this view: fitting it directly would
sacrifice either the readable globe or its visible night hemisphere.

The activity now uses a small, deliberately scale-compressed Sun visual along the same
`SUN_DIRECTION` as the lighting and night-light shader. It shares the world's existing
textures, adds two draw calls while active, and temporarily replaces the distant Sun's
visuals without moving its light. Surface coordinates, held rotation and one full day
remain unchanged. Camera framing accounts for the world's tilted axis and ring silhouette;
portrait puts the Sun above the globe, short landscape uses the horizontal space, and tablet
uses a diagonal composition. Reduced motion cuts the camera move and keeps the nine-second
surface turn. Completion and skip restore the prior view and enter the existing guided hunt.

The owner authorized implementation and a push once verified. Full-resolution before/after
captures are in `design/day-sun-2026-09-26/`; geometry and lifecycle unit tests and the focused
Earth browser checks cover framing and return behavior. Appearance, narration and performance
on the actual Android tablet still require owner observation.

## 2026-09-12 — Rule hierarchy audit

### Why the rules changed

`AGENTS.md` had grown to about 980 lines. It mixed verified correctness constraints, current UI
choices, old environment limitations, completed work, suggested work and several superseded
rules. The file itself noted the failure mode: individually defensible prohibitions had
optimized the project for avoiding old mistakes rather than for being good to play.

New user feedback supplied direct counter-evidence: the menus felt visually incoherent and the
day/night activity, despite several carefully protected affordances, was still difficult to
notice and understand. Some operational notes were also demonstrably stale—for example, they
said twelve photographs still needed sourcing after all discovery photographs were installed.

### What remains strict

- Child safety, forgiving interaction, immediate touch feedback and a dependable way home.
- Privacy, offline behavior and narrow progress reset.
- Real, credited discovery photography; no generated documentary substitutes.
- Tested coordinate, occlusion, input, camera-ownership, audio-lifecycle, texture-pairing,
  service-worker and Android photo-dismissal behavior.
- Responsive browser playthroughs and screenshot review for gameplay/UI changes.

### What was relaxed or reclassified

- `main.ts` no longer has to be the literal reset caller. One lifecycle coordinator is still
  required, but it may become a `GameSession` or state machine.
- “Destinations are data” is a preference for common behavior, not a ban on explicit body
  capabilities where Saturn or a future world genuinely differs.
- The destination bar, fact card, journal, spin and Fly Home positions are revisable. Their
  outcomes—legibility, playfield clearance, navigation and escape—remain required.
- Day/night need not remain an unlabeled optional icon forever, and a carefully bounded,
  interruptible first-Earth invitation is allowed. The rejected design was a repeated long,
  automatic sequence, not all forms of guidance.
- A hidden discovery on every visit is now a testable progression hypothesis rather than a
  universal requirement. Real coordinates and far-side occlusion remain strict.
- “Show the gesture” no longer bans short reinforcing labels. Children may use image, motion,
  narration and words together; the action must not rely on reading alone.
- Manual flight remains an experiment but is allowed in the deployed build through a deliberate
  grown-up entry and keyboard shortcut. It must also provide a clear return route.
- Real images may be sourced by an assistant when authoritative archives are reachable and
  provenance is verified. The old person-only restriction described one blocked environment,
  not an ethical or architectural requirement.
- Historical bug narratives move here or into focused code/test comments instead of expanding
  the active rulebook indefinitely.

### Decisions not made by this audit

The audit does not automatically put manual steering into the main child loop, remove the
scripted flight, eliminate hidden discoveries or impose a new day/night tutorial. Those are
product experiments to implement and evaluate on the target tablet. The audit permits better
alternatives; it does not pretend they have already been validated.

## 2026-09-12 — First-find photo postcard

A first-time discovery now opens its verified photograph as a large postcard once the lazy
image has decoded. The previous thumbnail-only treatment made a successful tap feel like an
abstract yellow ring and narration, especially on phones; expecting a pre-reader to notice and
operate a small magnifier was too much. Repeated finds remain compact so familiar places do not
turn replay into a chain of interruptions. The postcard retains a plainly labelled exit and
does not bypass lazy loading, missing-photo handling, or the Android dismissal guard.

## 2026-10-03 — Contextual controls and optional day/night invitation

The September feedback identified incoherent menus and a day/night activity that was still
hard to notice. Inspecting the current phone view confirmed the activity was an unlabelled
globe beside controls with different shapes, and its invitation required a completed hunt.
The visit now groups Journal, Fly Home and Day & night in one consistently styled row.
Facts remain above it on phones and share the bottom band when compact on landscape screens.
The day/night globe has a turn arrow and visible words, and becomes an explicit Stop control
during the activity. Fly Home stays available and silences continuous sound immediately.
The hunt caption gives way to a small day/night legend during a turn, and opening the
written fact keeps the controls anchored in the same place.

Earth can offer a quiet invitation after a find while another visible target remains;
it does not compete with the hidden-target drag lesson, photos, narration or open words.
Only one coach/activity invitation is shown at a time, and trying the activity suppresses
further invitations for that visit. Resting globes no longer animate continuously.
The activity remains opt-in: no automatic arrival sequence or extra modal was introduced.

Browser verification covers responsive control bounds, keyboard start/stop, restored surface
orientation, canvas skip and home interruption. These establish behavior and layout, not
child comprehension or older Android performance. The earlier invitation is an experiment
to retain or revise after observing a child and the target tablet.

## 2026-10-03 — Child feedback: pictured exits and a Sun journey

A child could not see how to leave a discovered location's box, and children who could not
read did not understand the route back to the map. They also asked to travel to the Sun.
This is fresh child observation and revises the previous choice of a worded postcard exit
and a rocket-only return icon.

The postcard now has a large arrow with the visited world's picture on its primary exit,
and a larger X. Journal photographs offer a book-return picture. Both explicit buttons
remain immediate; guarded fresh backdrop pointer dismissal still protects against Android
compatibility clicks. Keyboard focus stays inside the photograph until it closes.
The stable return button is labelled Space map and pictures the Sun, Earth and Moon beside
an arrow. It uses a contrasting colour so it remains recognizable without reading.

The Sun is a fifth destination, available immediately, using the ordinary flight and reset
coordinator. An explicit emissive-body approach capability brings the ship to its near side;
camera distance scales to its radius. The visit offers looking around and a narrated fact,
without invented surface discoveries, collection slots, stickers or a day/night activity.
The existing four collections and saved discovery IDs are unchanged. The new welcome uses
the same locally generated Kokoro voice and offline asset pipeline. Educational copy is
grounded in https://science.nasa.gov/sun/facts/; its surface texture remains an illustration.

Browser checks cover pictorial exits, keyboard focus, compatibility clicks, control bounds,
Sun travel and return, persistence and onward planet travel. A sampled flight geometry test
checks the camera and ship remain outside the Sun. Screenshots establish rendering and
responsive layout; a further child check should establish whether the pictured exits are
understood without an adult prompt.

## 2026-09-14 — Shared browser lifetime for both routes

Code review found three inconsistent lifetime paths: adventure resumed its stage on visibility
without remembering a crash; free flight never suspended its loop on visibility and used only a
hint for crashes; both disposed GPU resources on every `pagehide`, including cached history
navigation. The latter can restore an already-disposed scene when navigating back.

`src/session/lifecycle.ts` now owns browser pause/resume, terminal crash and final disposal for
both routes. Persisted history navigation suspends and retains resources, while ordinary exit
disposes once. Interrupted input is released without resetting the camera or changing its owner.
Adventure restart delegates to the existing ordered reset callback; it does not write progress.
Free flight uses the reusable crash screen and registers offline support after its first frame,
with automatic update reload disabled during the experiment.

This extracts a tested ownership boundary without replacing the adventure's mission/camera
orchestration with an unproven state-machine rewrite. Unit tests exercise crash permanence,
history retention, hidden startup and idempotent disposal. Browser checks exercise the actual
route integrations, interrupted steering and an adventure trip after exiting free flight.
Manual flight remains an explicitly entered experiment.


## 2026-09-14 — Postcard clearance in short landscape

The screenshot review at 844 by 390 exposed discovery text behind the fixed Keep exploring
button, although the button remained clickable and the prior browser suite passed. Short
viewports now reserve an exit row and cap photo height against the remaining vertical space.
A browser assertion checks the full text ends above the exit in every tested viewport. Photo
loading, first-find behavior and the Android backdrop dismissal guard are unchanged.


## 2026-09-24 — Restore the guided home map's staged opening

The pre-home-review branch revealed all four worlds immediately and always framed the outer
orbit. Full-resolution captures from untouched commit `6f86ca5` show Saturn's suggestion halo
overlapping the much smaller Earth, on both phone and tablet. The live `?classic` route still
shows a more readable Earth/Moon opening (the live root URL currently opens the explorer).

Restore the existing visit gates for scene visibility, launch eligibility and camera framing
together: visiting Moon reveals Mars; visiting Mars reveals Saturn. Collection is not a gate.
The four world thumbnails remain in the home tray, and pressing a future world answers with a
lock icon, a visible refusal and the prerequisite. Remove the broad suggestion halo at home:
it dominates Saturn and clips at the phone edge around Moon. The light destination pill and
ship direction now carry that suggestion; actual discovery markers remain gold to match audio.

The home restyle stays in `theme.css`, with home-only positioning for the journal and hint.
The owner must judge the phone/tablet comparisons before another screen is redesigned.
This restores a composition that fits the current guided game, rather than ruling out a freely
accessible solar-system map if a future design and device observation support one.

## 2026-09-24 — Integrate the newer explorer without changing the chosen game

Remote `main` developed a close-flight explorer after this branch split and made it the root
route. The owner's later direction selected the guided adventure as the game, with UI polish
screen by screen. The merge retains the explorer and its assets at `?explorer`, while the
guided adventure remains the default. This preserves the newer work for comparison without
reversing the owner's current product choice. Real-device evaluation is still pending.

## 2026-10-03 — Integrate the child-navigation iteration for Pages

The publishing checkout predated 47 commits already on main. The combined version preserves
its shared lifecycle, explorer/outing experiments, catalogue-built worlds, owner-selected
ElevenLabs pack and visible teaching Sun. The pictured discovery return and map exit remain
in one stable visit row; Earth's About control joins its small heading so it does not become
a fourth control in that row. The large photo X remains immediate, while the pictured return
and backdrop preserve their opening-press guards. The Sun arrival has an explicit Kokoro
fallback provenance exception until that one cue can be regenerated in the newer pack voice.
The owner explicitly requested publishing this iteration to GitHub Pages.

## 2026-10-04 — The map never suggests the Sun

Driving the real build with every planet visited showed the map hint reading "Tap Sun"
and the ship's nose aimed at the Sun, while no Sun is drawn on the home map: it sits
behind the camera. A pre-reader was being told to tap something that was not on screen.
`nextWorld` now suggests only worlds with places to find; the Sun's destination button,
flight and narration are unchanged. Drawing a small Sun on the map remains a possible
later composition change, to be judged on screenshots.

The same pass fixed two layout faults (the finale's badge grid collapsing to one column,
and journal tile names clipping on tablet) and shortened the grown-ups splash, ordering
it sound, progress, what it teaches, device notes, then the manual-flight experiment.

## 2026-10-04 — Emphasis follows the task, a smaller parked ship, shorter hunt line

Three small observations from driving the real build, taken as one pass.

The gold emphasis no longer sits on Day & night for a whole Earth visit. While the hunt
runs it stays on Day & night (the invitation); once every place is found, a new
`.is-complete` state moves the cream onto Space map, the only useful action left, and
clears it from Day & night. The state is raised in `completeMission` and dropped on the
next arrival, flight or reset.

The ship no longer looms translucent and huge beside a small body. The parked ship is a
fixed size in world units, so the close arrival distance at the Moon and Mars made it read
as a rendering fault. The parking depth now has a floor that caps the ship's on-screen size
to about nine degrees; pushing it further behind shrinks it without moving its screen
position. A large body never reaches the floor, so Earth and Saturn park unchanged.

The hunt caption is now "One more! Tap the arrow." on every world, one line on a phone,
instead of "One more! Tap the arrow, or swipe, to look around <world>." The pulsing arrow
button and the coach hand carry the gesture; the caption only has to say there is one left.
