# @adatechnology/game-characters-three

three.js presentation for `@adatechnology/game-characters`. three.js is passed in by the host (`import * as THREE from 'three'`), so the same code runs from a bundler or from a plain script (`dist/index.global.js` exposes the `GameCharactersThree` global).

**Instanced crowd body** (literal port of the game's, G 65336-65541):

- `buildInstancedBody(THREE, { segments, body? })`: the merged geometry (torso, head, hair, jaw, eyes, arms, legs) tagged with bone, pivot and material; 16, 10 and 5 segments are the three levels of detail. `body` defaults to `TEAM_GAME`; any `BodySpec` moves the joints.
- `BODY_CHUNK` / `createBodyChunk`: the GPU pose chunk, byte for byte from the game (only the hip joint is a parameter). `createBodyMaterial` adds the tints and glowing eyes.
- `createBodyBatch`: `begin`, `push` per body, `end`; one draw call for a whole variant.
- `bakeBody` and `bakeVariants`: bake a rich body into an instanceable geometry; the three variants rule of the game (`7000 + c·101 + v·13`).
- `createFlyingLimbs`: 40 torn-off pieces that fly, bounce and stay, with injected blood effects.

```ts
import * as THREE from 'three'
import { buildInstancedBody, createBodyBatch } from '@adatechnology/game-characters-three'

const time = { value: 0 }
const batch = createBodyBatch(THREE, buildInstancedBody(THREE, { segments: 10 }), { max: 700, time })
scene.add(batch.mesh)
batch.begin()
batch.push({ a: [x, z, yaw, phase], b: [1.8, 1, stride, 0], c: [missingMask, infection, 1, skinTone], color: { r: 0.3, g: 0.4, b: 0.5 }, eye: { r: 1, g: 0.2, b: 0.1 } })
batch.end()
time.value += dt
```

**Sound and blood of the bodies** (on `@adatechnology/game-audio` and the running film of `@adatechnology/game-fluids-three`):

- `createCharacterSound(host.audio, { style? })`: `voice(typeId, 'idle' | 'alert' | 'special', position)` for the 13 undead types (`UNDEAD_VOICES`: the game's groans and scream, the art scene's `voice` groan, scream and leap, with the class rule of the page for the types it does not have), `body(event, position)` (wound = flesh, cut = sever, burst or split = gore), `player('grab' | 'bite' | 'hurt')`. The 16 recipes (`CHARACTER_SOUND_BANK`) leave the same trace as the team code.
- `createFluidsBridge({ sink, film })` and `bloodLookOfAge(age)`: a `body` event throws drops of blood into the film, in the fresh and dry colours of the infection age (`ages.json`), `old_blood` for the thin ones.

**Player avatar.** `createPlayerAvatar(THREE, options?)` is the team game's player body: the rich human of the Bestiário/Elenco built from `presets/player-avatar.json`
(`{ type: 'Lento', human: true, seed: 4242, skin, hs: 'short', hair }`, shirt `0x3d5a73`), overridable with `{ spec, shirtColor, clips, blend, fallSeconds, cascade, clipCascade }` (`clipCascade`, default 5: how many times faster the joints follow while a clip that does not loop plays, so a strike reaches its pose by its impact).

```ts
const player = createPlayerAvatar(THREE)
scene.add(player.root)
player.update(dt, { speed, crouch, down, armed, pitch, hip }) // the gait is tied to the ground speed (cadence and swing from `walkCadence`/`walkGait`)
player.hand('R').add(weaponMesh) // a socket at the weapon hand
player.play('grabbed_bitten_human', { onEvent: (event) => event.type === 'impact' && applyBlow() }) // or player.play(myClip); player.on('event', fn); player.stop()
```

Crouch, down and the aimed arms are derived literally from the game's GPU pose code (`BODY_CHUNK`, lines quoted in `src/player/avatar.ts`): crouch is thigh `-0.95`, knee `1.9`, trunk `+0.25`, hip `-0.35`;
down turns the body about the hip (`±1.5` rad, face up or down by the phase) with the limbs of pose 2; `armed` follows `(pitch + 1) / 3`. `play` overlays a `PoseClip` of `@adatechnology/game-characters`
(`channels: 'upper'` leaves the legs to the gait; while crouched only a kick takes the legs, so a punch or the guard stays low) with a 0.12 s blend, and fires its events (`impact`, `phase`) once through `onEvent` and `on('event')`. `hand('R')` is the weapon hand (the puppet's right, at -x). A pose clip's channels are named by the side of the body they move (the character looks to +z, its left is +x, its right -x: `armL`, `armR`, `legL`, `legR`, and the rig's named fields `rig.armL`...), so `punch_right` and `front_kick` of `ATTACK_CLIPS` drive `armR` and `legR`, the same arm and leg the first-person view shows.

**In the test room.** `room.setAvatar(toRoomAvatar(player, { strikeClips: ATTACK_CLIPS }))` (or `defaultCharacterClips()` of `game-kit-defaults`, which also has the first-person clips) shows the body at the player's feet (`toRoomAvatar` only flips the pitch: the room counts a look up as positive, the team game a look down) and V switches between the first and the third person of
`@adatechnology/game-test-room`. `createAvatarTestModule({ avatar, camera, state })` is the module of the area `avatar_area` (`AVATAR_AREA_ID`): bench buttons for the view (1st/3rd person), crouch, stand, fall, get up, armed on/off,
one button per registered clip (`Tocar: grabbed_bitten_human`, `grab_bite_zombie`, and with `clips: [...POSE_CLIPS, ...ATTACK_CLIPS]` the punch, shove, kick and the recoils; `clipLocales` gives the phase texts) and stop; metrics for the camera, the clip playing, the last clip event and the joints. Every action is a JSON line in the room log (`{"type":"avatar","action":"play_clip","clip":...}`), clip events included, and an `impact` event also gets its own `{"action":"impact","clip":...,"t":...}` line.
The module takes the body, the view (`camera: { mode, set }`) and the state (`state: { set }`) by option and imports only `@adatechnology/game-contracts`.

`toRoomAvatar` also gives the room `strike(clipId)`, which plays the attack clip on the body (the only source of a strike, first and third person) and answers the seconds to the impact read from that clip (the same in both views). `strike(clip, { leg: 'left' })` kicks with the left leg and `strike(clip, { hand: 'left' })` punches with the left hand: the mirror of the clip on the body (`mirrorPoseClip`, id `<clip>_left`). After a punch (an `impact` of kind `punch`) the body holds the guard (`guardClip`, default `'fight_guard'`, `false` for none) for
`guardHold` seconds (default 1.2) while it stands still, so a combo goes guard, punch, guard; the punch blends in over `punchBlend` (default 0.05 s). Walking, running, a weapon or a held item drop the guard.

**First-person arms.** `createFirstPersonArms(THREE, { colors?, rig?, stances?, clips?, blend?, bob? })` builds sleeves (upper arm, forearm, elbow, cuff) and hands of skin (palm, four fingers of three segments, a thumb that close on a grip) drawn in the camera's space, plus the right leg that only shows during a kick. `arms.update(dt, { camera, targets, stance, speed, running, crouch, contact? })`: the `relaxed` and `fists` stances are rest poses (`FIRST_PERSON_STANCES`, from `presets/first-person-arms.json`), `hold` follows the `HandTargets` of `game-contracts` (world space) with a two-bone IK from fixed shoulders, the elbow bending down and out; a target out of reach is clamped (the shoulder moves `reachShift` toward it first). `arms.play('punch_right' | 'shove_two_hands' | 'front_kick')` overlays a `FirstPersonClip` (`FIRST_PERSON_CLIPS` of `game-characters-people`, same durations and impact seconds as the attack clips); `arms.on('event', fn)` gives its `impact`; `arms.handPose(side)` reads where a hand is drawn. `contact(origin, direction, maxDistance)` (optional; distance to the first surface or null) makes the hands and the kick foot stop a few millimetres before a surface along the camera forward (the elbow bends); `arms.play('front_kick', { leg: 'left' })` kicks with the left leg and `arms.play('punch_right', { hand: 'left' })` punches with the left hand (the hands of the clip in a mirror). Hand frame: x wrist to knuckles, y back of the hand, z little-finger side; a left hand is the right one mirrored.

## Kicks in the play mode

In the play mode of the mannequin area the player kicks with either leg (the guard is orthodox): K the front kick with the rear leg, K twice quickly (within 0.25 s, before the contact) the side kick, Shift+K the roundhouse, J the foot sweep, Alt with any of them the lead leg (listed in F1). Each kick is the body's own clip (`skeleton.kickAnimationOf`, its keys solved off the frame by the kit worker) thrown through the fighting layer (`createFight`: `isFightKick`, `Fight.footOf`, `Fight.morph`), aimed at the body in reach (below). A body that sees it in time meets it (`skeleton.kickDefenceOf`): the forearm (its low guard), the shin raised, a step back, a step out to the side, the foot lifted from a sweep; otherwise it takes it: the chest thrown back, the belly folded with a step (`skeleton.createTrunkKickLayer`), the leg giving (`skeleton.createLegBlowLayer`), bent over the ribs (`skeleton.createKickReactionLayer`). A sweep trips a body whose weight was off the swept foot (or a lucky one) and takes the others down to the floor through the generic fall (`skeleton.fallOf` with the cause `sweep`: `lie_down` at the measured fall, then `get_up`; a body's ground clips take seconds to solve, so they are asked once the player squares up to it, in guard or kicking within 2 m, and `npcOf(id).kick.fallReady` tells they are there). Fighters kick the player too, by the same initiative as their punches (every third blow they throw first; out of punching reach with a kick in reach, the step in for a punch and the kick take turns, and the kick alone when a step would not bring a punch); a kick that lands is the room's (`MannequinPlayerSlot.struck`: the first-person view jolts, down for a kick to the trunk), and the player's low guard stops it. `MannequinPlay.kick(kind, lead)`, `fight.kicks`, `npcOf(id).kick` and `setKickRoll` (the tests pick the rolls) are the mode's own; `tests/mannequin-kicks.test.ts` and `examples/characters-test-area/chutes.mjs` (prints) check it.

The player's kicks and shove go to the region under the aim as the punches do (`mannequin-kick-aim.ts`, `mannequin-shove-aim.ts`): picked at the press among those the blow takes (`skeleton.KICK_REGIONS`,
`skeleton.PUSH_REGIONS`) and followed to the contact, the standing foot where it is and the leg out of the other body; one the limb does not get to from where the bodies stand gives way to the next nearest.
The sweep takes the leg under the aim with the player's leg on its side; the shove puts both palms on the shoulders, the chest or the belly, from the back too. The blow lands only with the skin of the foot or of both
palms within 3 cm of the body's (`KICK_CONTACT`). `fight.kick` and `fight.shove` say where the last went and how far the skins were; `tests/mannequin-*-region*.test.ts` measure them on the bodies as drawn.

The player's punches of the play mode go to the region of the body under the aim (`mannequin-punch-aim.ts`): the body and the region are picked at the press (`skeleton.createRegionAim`, the regions
each punch takes in `skeleton.PUNCH_PLACES`) and kept to the contact, the point following the body; with a body within the arm's reach a punch always goes to it, on the nearest region it takes,
and only with nobody there in the air. The reaction, the sound, the damage and the guard that stops it (the high one the head, the low one the trunk) are the region's.
Aimed at the hips or a leg the punch takes the player's body down and lands there (`mannequin-stoop.ts`, over `skeleton.createStrikeStoop`): the body turns to a target beside it, the clip waits for the body to
get down, and it comes back up to the guard; where the fist asked for does not get, the straight of the rear hand goes, and else the punch lands on the nearest region it takes standing.

A blow at a body past the arm or the leg is stepped in for (`mannequin-stride.ts`, over `skeleton.strikeStepOf`, `createStrikeStep` and `createStepFeet`): the punches, the kicks, the sweep and the shove take
the body up to `strikeStep` metres (default `skeleton.STRIKE_STEP.max`, 0.6; 0 strikes on the spot) to where they land, there by the contact, one foot at a time and the other on the floor; a kick steps before
its clip starts. What is in reach is the limb and that step. The room moves the player (`MannequinPlayerSlot.view.moveBy`: its walls and the other bodies stop it; without it nobody steps), and its keys go first:
walking away calls the step off. A kick or a sweep from too near steps back first, as far as its clip's trunk needs (`skeleton.kickRoomOf`); with a wall behind, the sweep goes with the lead leg, which leaves the
trunk where it is. At a body on the floor the sweep's key is the kick at who lies there. A weapon uses the same: `strikeStepOf(shoulder, arm + blade, target)` says how far, `MannequinAvatar.strideStrikes` who moves the body.

## Vitals, knockouts and the bout in the play mode

Every blow of the play mode counts on the vitals of the body it reaches (`createFightVitals` of `game-player`: health, stamina, stun): the player's punches and kicks on a body about, and that body's on
the player, by zone (face, stomach, ribs, thigh) and force (`skeleton.BOUT_MOVES`); a blocked blow takes little, throwing and blocking spend stamina, and blows to the head in a row stun. At
zero health or full stun the body is knocked out: it falls the way the blow pushes (a cross backwards, a hook to the side: `skeleton.fallOf` with the cause `knockout`), lies 4 s and gets up.
The player knocked out falls the same way in the third person (`MannequinAvatar.setDown`), and the room lays the first-person view on the floor and darkens the screen
(`MannequinPlayerSlot.knocked`: `TestRoom.knockOutPlayer`). Shift+L (or the bench's `PLAY_BOUT` button) starts a bout of two bodies about (`createMannequinBout` over `skeleton.createBout`): they walk
ahead of the player and fight seriously until one is knocked out and gets up; the vitals of both show at the top of the screen (`createVitalsHud`), and of the player and the body it faces while
it fights. `MannequinPlay.toggleBout`, `bout`, `fightVitals(id)`, `playerDown`, `npcOf(id).vitals` and `fight.knockouts` are the mode's own; `tests/mannequin-bout-sim.test.ts` and
`examples/characters-test-area/nocaute.mjs` (prints) check it.

A fighting body with the player right against it (within `skeleton.CLOSE_QUARTERS.near`), its guard up, hops back to its range and goes on (`mannequin-back-hop.ts`, over `skeleton.closeActionOf`
and `skeleton.createBackHop`; `npcOf(id).hopping`), and so do the two of a bout against each other. It hops only with floor free behind: walls, the player, the other bodies and a body lying, where it
is drawn. Without it a crowded body steps back as before. A fall, a knockout, a shove, a bout or a staged action in the middle of a hop takes the body from the height it is at, by gravity, with a
little of the way back it still had, and its bent legs straighten no faster than the hop's own do. A blow taken in the air leaves the feet on the floor once they land. `tests/mannequin-back-hop.test.ts` checks it.

Some of the times (more of them the more tired it is, and always with no floor behind) it grabs instead: a standing clinch (`mannequin-clinch.ts` for two bodies about and a bout's, `mannequin-player-clinch.ts` for the player; `npcOf(id).clinching`,
`clinch: false` in the module's options turns it off). It lasts a second or two and ends by a shove, a knee or letting go. Held, the player gets out with any blow (a punch or a shove pushes, a kick is a knee), or with
S, the down arrow or Space (a few presses or held); it throws nothing else meanwhile, and in the first person the view stays 13 cm behind the eyes so that it is never in the other's head. A fall, a knockout, a blow by a
third, a gun drawn, a hand that does not hold (`capabilities.hands`), a bout or the way out of the mode lets both go. `tests/mannequin-clinch.test.ts` and `tests/mannequin-player-clinch*.test.ts` check it.

## Wounds in the walk

`avatar.setWounds(capabilities)` (`createWoundCapabilities` of game-characters) makes the mannequin limp, drag a leg, walk bent with a hand on the belly or stagger; `gaits()` and `woundSpeed` give the slower speeds. `test-area/mannequin-wounds.ts` keeps one tracker a body in the play mode and the range, fed by rounds, blows (at the region they were thrown at, also on a body on the floor) and falls: getting up heals nothing, a full reset does. A leg gravely hurt kicks nobody, and a hurt body about steps in, back and round slower. With both legs grave the player falls and crawls, and a body about stays down; felled or knocked out that way, the player goes from its belly (or its hands and knees) straight to the crawl, once a two-body action it is in is over. Limits: the step aside has no limp of its own, only its speed; a wound that comes when the player is past its belly on the way up lets it stand first; a body about still checks and lifts its shin against a kick on a hurt leg. A hand gravely hurt lets go of its handgun or shield at once, and of a reload with it (`let_go`); a hurt arm shakes the gun and spreads the player's rounds (`stance` with `unsteadyDeg`), never the view; a fighter with no arm keeps the range of its front kick. Long guns are held as ever. The bench sets a wound by place (`woundControls`); `examples/characters-test-area/mancar.mjs` prints the walks.

`test-area/mannequin-hands.ts` is the one place that reads the hands of a wounded body: `handsUseOf(capabilities)` says, live, whether a hand keeps a gun (`keeps`), whether an arm helps, strikes or pushes (`works`), how much of the grip is left (`strength`), how much the aim shakes (`shake`) and whether both hands hold and both arms raise (`both`: what takes two hands asks only this). `blowByArms` gives the blow that is thrown when one is asked: the same, the straight of the other arm, or null (a kick). A gun let go of falls from where it is drawn (`letFall`); the shake turns the gun about the grip (`strain`), so the camera never moves with it.

## Anatomical mannequin

The character test area exposes five body levels in order: skeleton, muscles with bones, organs with translucent bones, bones with muscles and organs, and the complete mannequin. The same selector applies to the stage and the row of bodies. The SDK also exposes a translucent skin view for diagnostics.

Use `mannequin.setLevel(id)` to switch levels and await `mannequin.levelReady()` before reading or capturing the anatomy meshes. The upper trunk and neck share one skin boundary that follows the neck in a pose. The character room uses the same mannequin builder as the SDK.

The neck uses cross-sections from BodyParts3D, scaled by the breadth and depth in `BodyMeasures.sections.neck`. The base follows the sternal notch in front and C7 behind. In profile, the underside of the jaw rises from the chin toward the skull base, where it meets the neck. On adults the front of the throat curves into the underside of the jaw behind the tip of the chin. The renderer samples that curve directly on the upper trunk mesh and applies the existing jaw weights. The neck recedes at the nape and opens into the upper chest and back. The upper trapezius shapes the slope from the back of the neck to the shoulders. The upper neck follows the head during animation. `skeleton.neckSectionOf` and `skeleton.jawLineOf` expose the measured section and jaw border for other renderers. [BodyParts3D](https://lifesciencedb.jp/bp3d/) · [Anthropometric neck models](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0219954)

For adult female mannequins, the renderer tapers the lower jaw and shoulder slope, narrows the nose and rounds the upper breast contour. It samples the fold beneath the breast more densely to smooth the transition into the torso. The gluteal contour preserves the measured hip and thigh rings and adds fullness between them. The additional volume fades as either hip bends, reaching zero at 60 degrees. These adjustments use the existing skin and pose controls.

### Adult mannequin controls

The bench starts with `chestProfile: 'auto'` on both the stage and the comparison row. In automatic mode the male profile follows build and muscularity. Only strong bodies get the defined, muscular or bulky profile. The female profile starts with the teardrop shape fitted to the body's measures. Manual controls change the stage and keep the current animation time. Switch back to **Automático pelo corpo** to compare builds. SDK callers who omit the profile retain the original measured chest.

| Bench control | Option in `createMannequin` | Values |
| --- | --- | --- |
| `female` | `chestProfile` | auto, measured, teardrop, round, asymmetric, relaxed, spaced, lateral |
| `male` | `chestProfile` | auto, measured, natural, lean, defined, muscular, bulky, soft, heavy |
| `chest_spacing` | `chestSpacing` | −0.2 to 0.3 times the breast half base per side, negative moves inward |
| `chest_lower_curve` | `chestLowerCurve` | 0 to 3 for the lifted profile. Default 1 |
| `chest_volume` | `chestVolume` | 0.6 to 1.6 times the profile projection |
| `chest_motion` | `chestMotion` | 0 to 2, zero disables secondary motion |
| `glute_volume` | `gluteVolume` | 0 to 1.6 times the additional female gluteal contour |
| `intimate_parts` | `showIntimateParts` | Boolean, initially on. Applies across the stage, row and pair |

The adult-only pelvic details are stylised. The complete mannequin shows the penis and scrotum or the vulva shaped directly on the pelvic skin. The organ and combined levels show the penis and testes or the vaginal canal. Call `mannequin.setLevel('skin', { intimateParts: false })` to hide these details across subsequent levels. Setting it to true restores them. No such details are built below age 18.

Pass frame time in seconds as the fifth argument to `mannequin.apply(posed, inhale, bounce, sway, frameSeconds)` to let the skin react to changes in the pose. The room also supplies footfall signals for gaits. With a stationary pose the response settles on its own. Pass zero or omit frame time to reset the response when seeking. Explicit bounce and sway are still available to callers. Shape controls change the rendered surface and leave the skeleton, reference measurements and mass unchanged.

## Bullet ray against the skin

`mannequin.shot.ray({ origin, direction, maxDistance, pass?, ignored? })` (the `SurfaceRay` of `game-contracts`, world space) answers the first pass through the drawn skin in the current pose: the entry (`part`, `point`, `normal`, `distance`, `pathLen`), the `exit` on the far side, every `parts` crossed, and a skin `anchor` for each side (piece id, triangle, barycentric weights, rest position and normal). `mannequin.shot.resolve(anchor)` gives the anchor's point and normal in whatever pose the body is now. Only the shown pieces the body was built with are read (no hair, organs, anatomy or held tools); nothing runs until a ray is asked. `restPosition` is in the frame of the body as built, before any pose (the inner thighs' press is not in it).

`mannequin.holes.addShot({ hit, calibre })` (or `add({ anchor, calibre, kind })`) draws bullet holes in the skin's shader, no geometry cut: an entry is the bullet across with a narrow collar; the hole has depth (the normal is bent down a funnel, `DENT`, and the black bottom shifts with the angle of view; two screen derivatives per skin pixel, no geometry, nothing per frame on the CPU); an exit, only when the bullet goes through, is wider with the energy left, ragged and stained. At most `MAX_BULLET_HOLES` (16) per body, the oldest replaced; `clear()` takes them off. A body never shot gets no attribute and no material patch. The patched shader programs are linked at load, not at the first shot: the body carries its warm-up probes (`WARM_UP_PROBES_KEY` in `root.userData`), which the warm-up of any host draws with the scene (`game-render-three`); the first hole on each body still builds its rest attributes on the spot (about 7 ms measured). In the characters area, the bench's 'Atirar 9 mm' (crosshair) or the `.` key (pointer, when the mouse is free) shoots whatever mannequin is aimed at.

`mannequin.holes.addBlow({ anchor, wound })` draws the mark of a blunt blow with the same shader and in the same places (`wound`: `bluntWoundOf({ energy, face, onBone })` of `game-characters`): a bruise, red at once and purple in 25 s, and over bone near the skin (the skull) a split that bleeds down the face. It is generic: a fist, a club or a shield can leave it. The shooting range (`mannequin-range`) uses it for the blow with the butt of a pistol: G strikes the region under the aim (`createWhipAim`: head, neck, chest, ribs, belly, upper arms), with a step in when the arm does not get there and a step back once it has landed; the target answers there, two on the head have it down, and only the head bleeds (drops on the floor too).

In the same range, S (or the down arrow) pressed twice with the pistol at the aim turns the body about (`mannequin-about-face.ts`, over `skeleton.createAboutFace`): the gun goes in to its high guard, the body turns head first with the feet in steps, the view turns with it in both cameras on top of the mouse, and the gun comes back to the aim facing the other way, in about a second. Held, S backs away facing ahead as before. It works with one or two hands on the gun, a pair or a shield, standing, walking, crouched or on a knee (up into the crouch, round, and down on the knee again); sitting on the heel, lying, in a guard or with the hands at work it does nothing. No shot leaves meanwhile. The host gives `player.turnView(yaw)`; without it there is no about-face. `createAboutFaceTurn({ avatar, side, turnView, rules })` is the piece to reuse for another weapon: ask it `guarding` and hold the weapon in its own guard, turned by `lead` ahead of the chest so the eyes, which go first, keep it in sight.

## Geometry

The builders (`createPersonBuilder`, `createBestBuilder`, `bakeBody`, `buildInstancedBody`, `createFlyingLimbs`, `createEye`) draw with
`shapeGeometries(host)` of [`game-shapes-three`](../game-shapes-three): boxes, cylinders, cones, spheres, circles, rings, lathes and tori come
from game-shapes with the same bytes; dodecahedron, shape and capsule geometries are three's. `tests/exact-golden.test.ts` holds every bit as
the old path made them.

## A pistol in the mannequin's hands (the shooting range)

`createMannequinRangeModule` is the range: targets at 3, 7 and 9.5 m and, with `player`, the player's own body as a mannequin (`createMannequinGunner`) with the guns the page lends (`GunnerGuns`, made by `createBodyGuns` of `game-weapons-three`; this package never imports the weapons). `carryPlan` says where each gun and its magazines go, `createCarrySockets` and `createCarryWear` read those places and the belt, vest, straps and shield sling off the drawn skin of that very body, and `createHeldRig` lays the arms on the gun. Its `guard` (`high`, `low` or null, the aim) is where the pistol is carried: walking both hands stay on it, running it leaves the aim by itself (the low guard, unless another is set) and the hand that only steadies it swings. `createDisarmer` is a body that seizes the player's gun, knocks it out of their hand or holds one at them (`arm`); `createRetaker` is the player taking it from that body. Both use `wrest.ts`, so a gun changes hands the same way whoever takes it. `createGunsAhead` makes the guns one a frame before the body is dressed with them. The ballistic shield is a line of the weapons menu: Shift+J (with no gun of the other hand), its number with J held, or a click take it and let go of it; let go of, it falls to the floor as a piece of the world, and the same keys, or E beside it, have the body step to where the bar is under its hand with no foot on it (`standByShield`), stoop and bring that very shield up, holes and all. Its blow (G) steps in, stops at the first body or shield before it (`MannequinTarget.aheadOf`, `ShieldInHand.against`) and lands only on contact; who is struck gives way in steps (`shoved`, newton-seconds, the shove of `game-characters`).

What is solved once for a body can come with the page, so nothing stands still at its first use: `falls` (`solveRangeFalls`), `clips` (`solveRangeClips`: the legs of the walking clips, a quarter of a second for each sideways one) and `grips` (`skeleton.writeGrips`). `examples/characters-test-area/build.mjs` bakes the three; absent, they are solved as the area gets ready. `ready()` resolves when the targets can be shot and every body's walk is compiled.

**Steady in the hand.** The view of the body's own eyes is smoothed (`viewEye`). What the hands hold in that view is laid on the eye of the same frame: a held rig passes the eye of the pose it is given through `avatar.steadiedEye(eye)`. Laid on the camera of the frame before, the gun trembled at every step.

## Places for a weapon put away

`PlayerAvatar.slot('hip' | 'back' | 'sling')` is a socket on the body where a weapon put away is drawn (`createBodySlots`, `body-slots.ts`): the hip on the weapon side at the belt, the back between the shoulder blades, the sling point on the front of the chest a little to the weapon side (a rifle hangs from it), each read off the body's own surface at rest and `BODY_SLOT_CLEARANCE` (6 mm) off the cloth, in the body's turn (+z its front, -x the weapon side). The test room answers `ModuleHost.bodySlot` from them.

## The street in the play mode (bumps)

`aimReadout: true` (`MannequinTestOptions`; the page `examples/characters-test-area`: `?mira=1`) reads the region of the body under the aim in the play mode: its name below the crosshair and a dot on
the point of contact, green where the line meets the region, amber where it is only the nearest (`skeleton.createRegionAim` of game-characters). Off by default; it moves no blow. `mira.mjs` prints it.

The bench's "Rua: pedestres (esbarrões)" (`street`: 10, 30 or 60) enters the play mode with the player's body alone and lays a street of walking mannequins in front of it (`src/test-area/mannequin-street.ts`, `__mannequin.street`): the flow is `createPedestrianFlow` of `game-crowd` (the walkers are capsules of the room's physics loop, `host.physics`), the ground is game-kit-scene's `attachStreetStretch` handed in by the page (`streetGround`), the drawing plays each walker's walk at its speed and the reaction the SDK made for a bump (the jolt of the trunk over the walk, the steps of a stumble solved in the worker by `steppingKeysKind`, the shove's fall and getting up by `groundKeysKind`) and the look at whoever bumped it (`lookWanted`, `stepGaze`, `applyGazeToward`). The player walks or runs through: a walker bumping it pushes it (`play.pushPlayer`: a jolt sways the view, a stumble or a fall as a shove's). `kinds`, `behaviour` and `bodyOf` of `createMannequinStreet` are the point of extension (hordes, undead types, a rush). `street.stats.timing` measures the main thread (flow, pose and `Mannequin.apply` per body); prints and the 10/30/60 table: `examples/characters-test-area/esbarroes.mjs`.

## The mannequin on the GPU (crowds and hordes)

`mannequinGpu` (`src/mannequin-gpu/`) draws many anatomical mannequins with the pose on the GPU. A bake (`startBake`, `bakeMannequin` at once) takes the very mannequin of `createMannequin` once per kind of body (skeleton, hair and extra clips) and merges its 113 pieces into one geometry in the body's space, the colour per vertex, two surfaces (the matte front and the double-sided dark). Each vertex gets four bones and weights fitted off the rich mannequin itself: the rich mannequin is shown the demo clips and some poses within the ranges, and the weights put each vertex nearest where it went (`skinning.fitSkinWeights` of game-characters). A vertex of a piece that only went where its joint took it (or a piece of hair, by its name) is that joint's alone. Halfway helper bones sit at the hips, the waist and the neck (`MANNEQUIN_HELPERS`, `skinning.extendPose`).

The bake runs off the frame (CLAUDE.md §14): slices of at most 8 ms between frames (building the rich mannequin is one slice), and the fit goes to the worker as `skinning.skinWeightsKind` through the area's `solve`. `crowd.warm(skeleton, look)` (the street's `warm()`, called when the area opens) starts it before the bodies are wanted; `add` gives null until it is done.

The bake ends with the levels of detail (`lod.ts`, `MANNEQUIN_LEVELS`, one slice each): the same vertices clustered in cells of 4.5, 6 and 12 cm within the regions of the bones (a bone shorter than 10 to 16 cm joins its parent's region: the fingers merge into the hand), never across colours (hair and scalp, eyes and face, cloth and skin) nor, at the near level, across the octants of the normals (the two faces of a thin shell), each cluster drawn by one of its own vertices, so a level keeps the fit's bones and weights and differs only by its index; the folds a collapse leaves (two triangles on one plane over each other) are found by the kit's z-fighting guard (`coincidentFaces`) and one of each pair goes, as do triangles of no area. The average man is 54,028 triangles at full, 4,976, 1,553 and 501 at the levels (`characters/mannequin-gpu:*` in the shapes-bench cost).

`createSkinnedBatch` draws every body of a kind in one call per surface and level of detail: a float texture with a row of bones per body (`packBones`, three texels a bone), read through the per-instance row `gRow` in the vertex shader of three's own `MeshStandardMaterial`. `commit(count, view)` puts each body at the level of its distance to the view (full up to 8 m, then 20 and 50 m: `LEVEL_DISTANCES`, a band of 10 % each way so a body at the edge does not flip, `LEVEL_HYSTERESIS`); without a view every body is the full mesh. Only the `fullBudget` nearest moving bodies keep the full level (`FULL_LEVEL_BUDGET`, 20; the crowd counts its batches together, `budgetFullLevel`; one that has it keeps it while among the nearest budget plus a quarter), the others in its range take level 1; a still body (`setStill`: the horde's corpses) is drawn a level lower. Level 1 is not the full mesh's equal at 3 m (the hairline and the waist show), so the full level stays to 8 m. Only the bone rows written since the last frame among the drawn ones go to the GPU, one `texSubImage2D` before the first level draws (`uploadedBytes`), nothing when no body moved; the texture stays 32-bit (a half float cannot hold a place some hundred metres out to the centimetre). Each level is culled by a sphere around its bodies' places; the batch ignores rays. `createMannequinCrowd(THREE, scene, { solve, maxRows })` (`commit(view)`: the camera, for the levels; `triangles`, `uploadedBytes` of the last frame) keeps the bakes per skeleton and the batches per kind: a kind gets another batch past `maxRows` bodies (the bone texture's rows: give it the renderer's `capabilities.maxTextureSize`, default 2048, the least WebGL2 allows). `remove(body)` moves the last body of the batch into its row. The batches of a kind share the bake's attributes, which go when the last batch leaves.

The bake also records chest and glute displacement from the adult mannequin for vertical bounce and lateral sway. Pass elapsed seconds as the fourth argument to `crowd.set(body, posed, place, dt)` each frame to enable the same damped pose response as the rich mannequin. The street does this for each walker, including the dense crowd preset. The vertex shader applies the two per-body coefficients before bone skinning in the same draw calls. Omitting the elapsed time resets the motion for static or seeked poses.

**Fallback.** Without WebGL2 (no float texture read by `texelFetch`), a batch reports `supported: false` after its first frame and the street draws every walker rich instead (`drawing: 'rich'`). The whole bone texture goes up on each frame with bodies: three r160 has no partial texture upload.

The street draws on it by default (`drawing: 'gpu'`; `'rich'` the mannequin per body, `'both'` for a comparison with `showDrawing`; `pin(id, { clip, t })` holds a walker in a demo pose for the prints): 60 walkers are 10 draw calls instead of ~6 800.

What differs from the rich mannequin:
- the lower trunk's fold is linear blend skinning: a millimetre or so, the crotch line up to a few centimetres in the walk and more in a deep crouch;
- the hair does not swing with gravity;
- the lids do not blink.

Numbers, prints and the method: `docs/desempenho-pedestres-esbarroes.md`, `examples/characters-test-area/hordas-gpu.mjs`.

## Shoves in the play mode

Shift + left click shoves the body in front within reach (`play.shove({ impulse? })`); a fighter or untrained body pressed against the player (< 0.6 m) may shove it (`play.shoveFrom`). The body stumbles in real steps (`stance:shove:<sector>:<count>` plans over the step clips), stands firm in a guard or falls with its hands out (`pure.shoveOutcomeOf`; code in `src/test-area/mannequin-shove.ts`). The player takes it too: its body in third person (`avatar.setStumble`, the fall through `setDown`), the room's view in first person (`room.shovePlayer`: recoil and sway, then the floor). Numbers on `play.shoves`, `play.shovedOf(id)`, `play.playerStumble`.
