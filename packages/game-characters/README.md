# @adatechnology/game-characters

Living bodies for games, without an engine. Proportions (`GUIDE`, `TEAM_GAME`), a rig of 17 joints, the 17-segment tree (the 11 Arsenal kinds)
with the 6 crowd regions of the game, preset registries filled by content packs, and the damage model as a `DestructibleImpl`: protection,
penetration (`physical` P = √(E·m/A), or the game's `team-game` points), severity per segment, dismemberment, death rules and bleeding as
`leak` events. Engine units: joules, metres, seconds. Knows nothing about any game.

```ts
import { createCharacters } from '@adatechnology/game-characters'

const kit = createCharacters()
const person = kit.create({ seed: 1, kind: 'person' })
person.segments // 17 segments with hit points and status
person.state().body // { alive, vitality, missing, limp, crawl }
person.hit({ type: 'ballistic', point: [0, 1.7, 0], direction: [0, 0, -1], energy: 500, mass: 7.5, caliber: 9 }) // destruction events
person.lastHit // { points, killed, headshot, through, exitEnergy }
```

Plain script: `dist/index.global.js` exposes the `GameCharacters` global.

## Pose clips

Keyframed poses over the joint names of the rich body (`lean`, `twist`, `side`, `drop`, `headX/Y/Z`, `armL/R`, `elbL/R`, `armLz/Rz`, `legL/R`, `kneeL/R`; the character looks to +z, its left is +x and its right -x). `samplePoseClip(clip, t)` is
the Bestiário's `sample` (find the segment, clamp, smoothstep, `lerpPose`); `clipEventsBetween(clip, t0, t1)` gives the events crossed in `(t0, t1]` (`impact` for "the blow lands
now", `phase` with a locale key). `channels` says what a clip drives: `full`, `upper` (the legs keep walking) or `lower`. `POSE_CLIPS` has the two clips of the "grab and bite"
scene (`grabbed_bitten_human`, `grab_bite_zombie`, with `x` and `run` as extra channels), texts in `POSE_CLIP_LOCALES` (`pt-BR`, `en`). A game adds or replaces clips with
`createPoseClipRegistry(POSE_CLIPS).register(clip)`.

```ts
import { POSE_CLIPS, createPoseClipRegistry, samplePoseClip } from '@adatechnology/game-characters'

const clips = createPoseClipRegistry(POSE_CLIPS)
samplePoseClip(clips.get('grabbed_bitten_human')!, 2.5) // { lean, headY, armL, ... }
```

**Clip format (JSON).** A team can add clips, attacks included, as data and register them; the core has no clip of its own beyond the two Bestiário ones.

```json
{
  "id": "my_clip", "duration": 1.2, "loop": false, "channels": "upper",
  "keys": [{ "t": 0, "pose": { "armR": -0.1 } }, { "t": 0.4, "pose": { "armR": -1.6, "lean": 0.3 } }, { "t": 1.2, "pose": { "armR": -0.1 } }],
  "events": [{ "t": 0.4, "type": "impact", "data": { "kind": "blow" } }]
}
```

Event types: `impact` is the moment the blow, bite or hit lands (the game applies the damage when it fires); `phase` carries `data.label`, a locale key. Any other type is the game's.
`clipEventsBetween` returns an event once, for the interval it falls in `(t0, t1]`.

## Skeleton (`skeleton` namespace, spec 027 T1.1, built beside the old rig)

Not wired into the rig, the drawn body or damage yet; nothing that exists changes behaviour.

- `skeleton.bodyMeasuresOf({ stature, sex, age, build })`: bone lengths between joint centres, widths, reference heights, girths, head at the proportion of the age, mass and
  centre of mass per segment, from `src/data/anthropometry.json` (cited) and `src/skeleton/estimates.json` (declared estimates, each with its reason). `build` (thin to fat) and
  `muscularity` (`weak`/`medium`/`strong`, the people catalogue's strength) change the cross-sections and mass, never a bone length. `sections` gives the skin, per torso level
  (neck base, shoulders, chest, underbust, waist, iliac crest, hips), limb station (proximal, mid, distal), neck, head, hand, foot and joint (bone-end breadth), the breadth,
  depth and an elliptic girth; `girths` are read off those sections. Guards: `tests/skeleton-sections.test.ts`. `stackedStature` closes on the stature by construction.
- `skeleton.JOINT_DEFS` (`src/skeleton/joints.json`): 56 joints, parent, kind, axes and a range per axis; each range end cites a row of the table, is neutral by definition,
  or is an estimate with its reason. The right side is the left mirrored in code.
- `skeleton.buildSkeleton(measures)` and `skeleton.poseSkeleton(skeleton, pose, out)`: reference pose (y up, +z forward, left = +x), forward kinematics from swing-twist and
  hinge angles in degrees, clamped to the ranges (the swing to an elliptic cone); returns how many angles it clamped, no allocation per call.
- Heavy solves in a worker (CLAUDE.md §14), both on the entry `@adatechnology/game-characters/worker-kinds` (and in the kit worker of `game-kit-defaults`):
  `skeleton.groundKeysKind` (`characters.ground-keys`) solves a ground clip's keys for a body from its measures (0.05 s for a half crouch, 15 to 30 s for a belly crawl), and
  `skeleton.ground.seedGroundKeys(skeleton, clip, keys)` hands them to the body's own skeleton (`groundKeysReady` says whether they are there); `skeleton.stageInteractionKind`
  (`characters.stage-interaction`) stages an interaction named as plain data (`InteractionRef`: a catalogue id or a duel) for two bodies' measures, at a given distance or the
  mean of what other interactions ask (`MeanDistance`), and `skeleton.interaction.stagedInteractionOf(interaction, skeletons, keys)` places the bodies and compiles the keys.
  Lane `build`, `keep-waiting`; the same bytes as on the main thread (`tests/skeleton-worker-kinds.test.ts`, `checkTaskKind`).
- `skeleton.jointReachKind` (`characters.joint-reach`, lane `build`, `keep-waiting`, same entries) reads how far a body's joints go from its axis over every animation (`jointReachOf`, 2 to 3 s a body); `provisionalReachOf(skeleton)` covers it by stature, without reading any animation, until the answer comes (the mannequin area's row spacing).
- What any blow does to the body it touches (`skeleton/blow-reaction.ts`): `skeleton.blowReactionOf({ region, force, away, push, guard, mass })` turns it into the push of the head, the trunk, the guard's arm
  and the weight (numbers in `BLOW_REACTION_RULES`); `skeleton.createBlowReactionLayer(skeleton)` lays the blows playing over any pose, the feet planted, `skeleton.createHeadRoom(skeleton)` moves the hips back (feet planted, numbers in `HEAD_ROOM`) so a folding head does not go into the head or the camera of who struck it, and `skeleton.createPoseCarry(skeleton)` keeps the
  body from jumping when a blow changes what it plays.
- Blows to the body (`skeleton/body-blows.ts`): `skeleton.guardLevelOf(pitchDeg)` and `skeleton.blowHeightOf(pitchDeg)` (looking down past `LOW_LOOK` degrees, the guard and the
  punches go low); `skeleton.guardCoversBlow(level, height)` (the high guard covers the face, the low one the trunk); `skeleton.blowHeightFor(read)` (a high guard that stopped
  `HIGH_GUARD_TESTS` face blow, or `FACE_BLOCKS_TO_GO_LOW` face blows blocked in a row, send a fighter to the body), `skeleton.bodyLeadOf(reaching, last)` (it takes turns between the stomach and the ribs) and
  `skeleton.bodyComboOf(strike)` (the body blow, then the other hand to the face); `skeleton.bodyBlowPointOf` (the stomach or the ribs on the trunk's front), `skeleton.lowGuardPoseOf`
  (elbows on the flanks, forearms over the stomach, solved by reach) and `skeleton.lowBlockPointOf` (where a body blow stops on the forearm); `skeleton.createBodyBlowLayer(skeleton)`
  lays the reaction (`BODY_BLOW_REACTION`, degrees: to the stomach the trunk folds and the hips go back over still feet, to the ribs it bends over the side hit).
- The legs of a body that goes down over another one lying at its feet (`skeleton/legs-clear.ts`): `createLegsClear(skeleton, config?)` moves the feet over the floor, turns them on the ball, lifts them and shifts the body until the legs are out of a `BodySkin`. `solve(pose, stand, other, frame, stance, passes, ...)` goes on from the stance of the frame before (about 0.9 ms with 4 passes) and answers how deep the legs are left; `lay(pose, stand, stance)` draws it; `depth(...)` only measures.
- A hit on a shoulder or an arm (`skeleton/arm-hit.ts`): `skeleton.createArmHitLayer(skeleton)` throws that shoulder back and down with the trunk turning to its side (at its most 83 ms after
  the hit) and hangs the hurt arm; `skeleton.armHurtPlaceOf(skeleton, side)` is where the other hand holds it. The avatar takes it as the places `armL` and `armR` of `hitBy`; the numbers are `ARM_HIT`.
- An about-face with a weapon at the aim (`skeleton/about-face.ts`), of any weapon: `createAboutFace(rules?)` is the rule (`press(now, allowed, side)` twice within `doubleTap` starts it, `step(dt)` answers how
  much to turn the view by, half a turn in all; `gather(seconds)` gives the feet that long before the first step, `press`'s last argument moves when the eyes turn (`VIEW_BEHIND_SHIELD`); `guarding` says while when the weapon is in its guard) and `createAboutFaceBody(skeleton, rules?)` the pose: the head ahead of the trunk, the trunk ahead of
  the hips, the feet round in three steps with the standing one still on its ball, the pelvis sinking as each one lands, standing, crouched or up from a knee (`face.gather(body.begin(drawn, side, crouched, velocity))` from the pose as it is drawn, then `lay(pose, face)` every frame, posed with `stand` false: it says its own height; the body's root turned by `face.trunk`; no
  allocation). The numbers are one object, `ABOUT_FACE` (double press, seconds, when each part turns, the guard, the steps). It takes the feet, the pelvis and the speed as it finds them, in the middle of a stride forwards or backwards too: the farther they are, the longer they take to gather.
- A body that stoops to land a blow low (`skeleton/strike-stoop.ts`): `createStrikeStoop(skeleton)`, one per body, a layer over the pose of any blow. Given the point that strikes (a knuckle, a
  heel: a `ReachPoint` of the reference pose), the blow's pose at its contact and the target, the pelvis goes down and back, the knees bend over feet that stay on their place, the trunk
  leans and turns with the shoulder that strikes and the head looks at the target; down by the contact, up in the recovery, without a jump when it is interrupted or followed by another blow. A target
  at the chest or higher leaves the pose's own bytes (`stoopDepthOf`). It does not move the striking limb: the limb's own aiming runs after it, with `stoop.contact` as its point at the contact.
  The plan says what the body cannot do by itself, before the blow: `shortBy` (metres to step in), `nearBy` (metres to step back: a low target nearer than the front foot is struck through the body's own
  leg), `turnBy` (degrees to turn to it), `fits` (false: the legs, or a big belly, ended the stoop sooner; it may still reach). What the hand's own turn cannot do (a hook or an uppercut to the side) is
  the answer of `arm.aim`. For a body on the floor throw the rear fist: a jab gets there with the back bent and a centimetre or two short on a tall body.
  A blade is not there yet: the stoop takes its tip as the point and goes down for it, but `createStrikeArm` aims the middle knuckle, so the tip misses by its own length off the fist's line; it needs an
  arm aiming by `ReachPoint`.

  ```ts
  const stoop = skeleton.createStrikeStoop(body)            // once per body
  const j = body.index.get('middleMCPR')! * 3               // the point that strikes, in the reference pose
  const point = { joint: 'middleMCPR', at: [body.reference[j]!, body.reference[j + 1]!, body.reference[j + 2]!] } as const
  // the blow starts: `target` in the body's own frame. `down` is the seconds the body asks for from where it is now, also to come up for a high blow (a sooner contact looks hurried: hold the start)
  const { depth, shortBy, nearBy, turnBy, fits, down } = stoop.begin({ point, contactPose, target, contactIn, recoverIn })
  // every frame, on the pose of the blow (or of the guard after it)
  stoop.retarget(target)                                    // only while the target moves
  stoop.step(dt)
  stoop.apply(pose, true)
  arm.aim(pose, true, target, weight, stoop.contact)        // `createStrikeArm`; a kick: `createKickLeg(...).aim(pose, target, weight, stoop.contact)`
  // the blow was cut short: stoop.release()
  ```
- A blow from too near, and the arms kept out of the bodies (`skeleton/strike-close.ts`): **of the fist only**. `createFightArms(skeleton)` aims the fist of a blow and throws it short when it has no room;
  `createArmClearance(skeleton)` draws the arms back out of the heads and trunks near, the other arm and the body's own trunk, and holds the hand to `handSpeed` (`CLOSE_STRIKE_DEFAULTS`). `StrikeFist` and
  both of them measure from the shoulder to the middle knuckles: a blade, a hammer or a foot is neither aimed nor kept out by them. For those, what serves today is the step below (the reach is a number,
  from the shoulder or the hip to the part that hurts) and the stoop above (any `ReachPoint`, over the contact pose of any clip). Tests: `tests/strike-close.test.ts`.
- Right-handed and left-handed fighters (`skeleton/handedness.ts`): `Handedness` (`right` orthodox, the left fist and foot ahead; `left` southpaw, the right ones ahead), `leadOfHandedness`,
  `handednessOfSeed(seed, leftShare = LEFT_HANDED_SHARE)` (a body cast by its id is left-handed with the chance of `LEFT_HANDED_SHARE`, 0.11, the same each time) and `handedAnimationOf(animation, lead)`:
  the guard, the punches, the shove and the front kick are made once, orthodox, and a southpaw plays their mirror (`mirrorKeysOf`: left and right swap, the twist and the lateral flexion of the
  central joints and the root's sideways shift change sign; the mirror of the mirror is the clip; under the same id, so whatever reads the clip reads the southpaw's own arm: the hand that
  throws, the cone of the aim, the defence that meets it). `interaction.duelInteraction(attack, defence, skill, stance, { attacker, defender })` stages a duel with the lead of each fighter.
- Kicks (`skeleton/kicks.ts`, `skeleton/kick-fight.ts`): the front kick, the side kick, the roundhouse and the standing foot sweep, with either leg from either guard (`KICK_CLIPS`,
  `kickClipId(kind, leg, lead)`: `kick_front_R`, `kick_round_L_southpaw`...), each a clip made for the body's own skeleton by the inverse kinematics of both legs (`kickKeysOf`): the knee
  armed, the leg out, the knee armed again, the foot down on its guard spot, the pelvis over the foot stood on all through and that foot turning on its ball (degrees; the hips stay nearly
  square because the hip abducts 40 degrees at most, S8). `kickAnimationOf(skeleton, id)` reads one (solved on first use); `kickKeysKind` (`characters.kick-keys`, lane `build`, on the
  `worker-kinds` entry and in the kit worker) solves it off the frame and `seedKickKeys` hands the keys to the body. Measured on motion capture (only numbers are kept: `KICK_MEASURED`):
  the front kick takes 0.47 to 0.65 s, the ball of the foot at 0.61 to 0.82 of the stature, reaching about 0.6 of it, the toes at 10 to 13 m/s; the side kick about 0.8 s, the heel at about
  0.74; the roundhouse 0.74 to 0.83 s, the foot at 0.71 to 0.91, the foot stood on turning 27 to 111 degrees; every kick goes from the knee armed to its extension in about 0.1 s and back in
  0.3 to 0.6 s; the sweep is held to ACCAD G12 (a crescent kick: the foot about 0.12 m off the floor at 10.6 m/s), and a swept body falls with its pelvis under 45 % of its stature in about
  0.27 s (CMU 90_17, 90_18). Sources: CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu; The 100STYLE Dataset - Ian Mason (CC BY 4.0); ACCAD Open Motion Project, Ohio State
  (CC BY 3.0). In a fight: `createKickLeg(skeleton, leg, kind)` aims a kick as its clip plays (the hip and the knee, and a glide of the body of up to `KICK_GLIDE` along the floor for what
  the leg cannot do), `kickTargetOf(kind, low)` with `kickLooksLow(eye, pitch, distance, hip)` picks the trunk, the ribs (the roundhouse), the thigh (the look meets the opponent under its
  hips) or the loaded foot (the sweep, `sweptFootOf`), and `kickTargetPointOf` puts it on the opponent's body; `kickDefencesOf`/`kickDefenceOf(kind, target, roll)` meet it on the forearm,
  the raised shin (`kickCheckPoseOf`), a step back or aside (`stepAsideOf`), the lifted foot, or take it (`KICK_TAKEN`); `createKickReactionLayer` lays a kick taken (folded over the trunk,
  bent over the ribs, the leg giving, the swept leg carried out: `KICK_LEG_REACTION`, `KICK_PUSH`); a body that stays on its feet has two of its own: `createLegBlowLayer`
  (`LEG_BLOW`, `legBlowShareOf`: the thigh gives with both feet down and limps, the shin is swept back; a fist less than a foot, a fighter less than who never fought) and
  `createTrunkKickLayer` (`trunkKickOf`: the chest, the ribs and a roundhouse throw the shoulders the way of the blow, the belly folds with the hands on it; `trunkKickStepOf`: the step it takes); `sweepOutcomeOf(weightOnFoot, luck)` trips a body or takes it down, and
  the generic fall takes it down. Tests: `tests/kicks.test.ts`.
- The front kick to the groin (`skeleton/groin-kick.ts`, owner 2026-12-27): no key of its own. `aimsAtGroin(kind, body, eye, look, from)` says a front kick thrown from in front goes for the small zone low on
  the front of the pelvis (`GROIN_ZONE`, `groinPointOf`); `mayGroinKick(attacker, target, rule)` who may (`GROIN_KICK_RULE`: a woman, a man; a game passes its own, null takes it away; never on anybody nor by anybody
  under `GROIN_KICK_ADULT_AGE`, whatever the rule; `fallOf` has no such fall for them either). Clean, he `falls` by the cause `groin` (`GROIN_CLIPS`: folded to the side of the leg that kicked him, the hands at the belly, one knee and then the other, onto a side, `GROIN_LIE` s there and up slowly);
  a graze or a body turned away `folds` him (`groinKickOutcomeOf`). The two of a bout (`createBout`) do not throw it. Tests: `tests/groin-kick.test.ts`.
- Kicks at a body on the floor (`skeleton/ground-kick.ts`, owner 2026-12-21: "chutar quem está no chão"): two more kick clips made the same way, `kick_stomp_*` (the knee raised over the
  body, the heel driven down) and `kick_low_*` (the leg swung from behind, the instep at about 0.25 m; `GROUND_KICK_KINDS`, numbers CHOSEN inside the kicks' measured timing);
  `groundKickKindOf(distance)` stomps a body near and kicks low one farther (`GROUND_KICK`), `groundKickPointsOf(skeleton, posed)` gives the top of the head and of the ribs as the body lies,
  `groundKickRegionOf(eye, look, points)` the one under the look, `groundKickAimOf(kind, region, top, way)` where the foot goes (the stomp on the top, the low kick on the near side: it stops
  on the body, never in it), and `layGroundKickReaction(skeleton, pose, region, side, groundKickReactionWeightOf(t))` the body curling up (the ribs) or turning its head away (the head).
  Tests: `tests/ground-kick.test.ts`.
- Punches at a body on the floor (`skeleton/ground-punch.ts`, owner 2026-12-23: "o soco vai sempre na virilha"): `createGroundPunchAim()` lists the regions a fist finds bare as the body lies (not
  under an arm, another part or the floor), the nearest to the aim first; a look that passes over the body comes down in front of the feet. The host throws at the first one the fist gets to.
  What the body shows of it is `layGroundKickReaction` too, by `GroundBlowRegion`: the head and the ribs as under a kick, the hips turned under a chest that stays, the arm or the leg hit drawn in.
  `createStrikeTouch()` (`skeleton/strike-touch.ts`) says which part of a body the closed fist (`fistPointsOf`) is on: a blow stopped short of its point, on a hand or a forearm, still counts.
  Tests: `tests/ground-punch.test.ts`.
- A body struck as it gets up (`skeleton/fall-again.ts`, owner 2026-12-23): under `FALL_AGAIN.stands` of its hips' standing height (`hipsShareOf`) it goes back down. `fallAgainBy` says by which fall and which way (on
  its hands and knees, flat on its front), `fallAgainOf` joins that fall at the height the hips are at, blended from the pose it has; `keep` holds each placed frame to the fall's way over the floor. Over it, it
  answers as a body on its feet. Tests: `tests/fall-again.test.ts`.
- The step a body takes with a blow so that it lands (`skeleton/strike-step.ts`; owner, 2026-12-22: with somebody in reach a blow always lands). It knows no fist, kick, weapon or room: the reach comes in
  as a number. `strikeStepOf(from, reach, target)` is how far the shoulder or the hip still has to go; `createStrikeStep` shares that out up to the contact, read again every frame, never past `STRIKE_STEP.max`
  (0.6 m); `createStepFeet` keeps each foot where it stands until it steps, one at a time, and lowers the pelvis for the open legs. The caller moves the body by its own rules and tells what stopped it.

  ```ts
  const step = skeleton.createStrikeStep(), feet = skeleton.createStepFeet(body)
  step.begin(0.6)                                                           // the longest step of this blow
  feet.begin(drawn, frame, way)                                             // the feet as drawn last; the unit way over the floor
  // every frame until the contact, `arm + blade` for a weapon
  const left = skeleton.strikeStepOf(shoulder, arm + blade, target)
  const go = step.advance(left, elapsed / (contact - skeleton.STRIKE_STEP.ready), dt)
  step.stopped(go - move(way, go))                                          // walls, other bodies
  feet.lay(pose, true, frame, frameAhead(left), contactIn, dt)              // before the arm's own aiming
  ```

  A blow of the whole body has a nearest distance too: `strikeRoomStepOf(distance, { least, most })` is positive for a step in, negative for a step back. For a kick, `least` is `kickRoomOf(skeleton, kind,
  contactPose)` plus how far the other chest is in front of its place. `createPlantedKick(...).keepTrunkOut(pose, stand, skin, frame, x, z, landed?)` is for when there is no room to step back to, and for the body
  that falls by the leg going back.
- Two fighters right against each other (`skeleton/close-quarters.ts` decides, `skeleton/back-hop.ts` hops; owner, 2026-12-23: a body too near grabs or hops back and goes on). `closeActionOf` answers `hop` (and
  how far), `grab` or `none` from the distance, how long they have been close (`closeStateAfter`, close from `near` and until `clear`), the floor free behind, the tiredness, the temperament and the caller's
  seeded `roll`; numbers in `CLOSE_QUARTERS`. `createBackHop` is a hop back on both feet, from the guard to the guard, for a body of any height and age: its centre of mass falls with gravity in the air, the
  feet stay on the floor before and after. `BACK_HOP` holds its numbers (chosen, not measured); `backHopLongestOf` is the longest a body makes. The arms stay as the guard has them.

  ```ts
  state = skeleton.closeStateAfter({ state, distance, dt })
  const action = skeleton.closeActionOf({ state, distance, room, tiredness, temperament, busy, roll, longest: skeleton.backHopLongestOf(body.measures) })
  if (action.kind !== 'none') state = skeleton.closeStateActed(state)
  if (action.kind === 'hop') hop = skeleton.createBackHop({ skeleton: body, guard: pose, distance: action.distance, most: room })
  // every frame until `hop.plan.times.end`; it may strike from `times.ready`
  place = behind(start, hop.placeAt(t))                                     // metres back along the body's own facing
  hop.poseAt(t, pose)                                                       // drawn as it is: poseSkeleton(body, pose, posed, false)
  ```

- The standing clinch of two fighters (`skeleton/clinch.ts` the rule, `clinch-pose.ts` the pose, `clinch-move.ts` the two together; owner, 2026-12-28: "a pessoa ou agarra ou dá um pulo para trás e continua"):
  what `closeActionOf` answers as `grab`. `createClinch` holds for a short time and always ends, by a shove, a knee, letting go (`letGo`) or the held one breaking out (`pull`, by its tiredness); `lose(i)` is a body
  taken by something else. The taller holds over the arms, the other the upper arms from below; both lean in with the hips apart, turn and give ground in small steps. The poses are keyframes of this package solved
  with its own arms and legs (no recorded clip); the numbers were chosen and looked at, not measured. Tests: `tests/clinch.test.ts`, `clinch-move.test.ts`, `bout-clinch.test.ts`.
- The region under the aim (`skeleton/aim-region.ts`, owner 2026-12-22: the blows go where the aim points, "por região", and always land with somebody in reach). `createRegionAim()` keeps
  the body and the region picked (one per who strikes; `reset()` forgets them); `pick(bodies, line)` gives the body, the region, its `SegmentId`, whether the line itself meets the body on a region taken
  and in reach (`direct`: a fist acts either way, a weapon may choose to miss), the contact on the skin (the middle of the region on the side facing the blow, not the spot under the aim) and its normal, world; null only
  with nobody in reach. It knows no weapon: the reach (`min`, `max`) is counted from the blow's `origin`, apart from the `eye`; `regions` limits what the blow takes and the aim falls to the
  nearest taken. The regions (`AIM_REGIONS`) are the segments with the trunk split into `chest`, `ribsL`, `ribsR` and `stomach` (the places of a body blow); `AIM_REGION_SEGMENT` and
  `AIM_REGION_BODY` map them to the damage model and to the crowd's regions, `SEGMENT_OF_JOINT` any joint of the skeleton to its segment. A guard in front of the head or the trunk does not
  take the aim. `regions: []` takes none and a NaN reach reaches nobody: null. Bodies that share a `posed` need an `id` each. A pick every frame may change body or region while a blow is on its
  way (the body backs out of reach): follow the one the blow started at with a second aim, as below. The object returned is reused: read it before the next pick. Tests: `tests/aim-region.test.ts`.

  ```ts
  const aim = skeleton.createRegionAim<Body>() // Body: { skeleton, posed, frame }
  // a fist: from the shoulder, all but the arms and what is under the hips
  const fist = aim.pick(bodies, { eye, look, origin: shoulder, yaw, opening: 60, max: 0.95, regions: ['head', 'neck', 'chest', 'ribsL', 'ribsR', 'stomach', 'pelvis'] })
  if (fist) throwAt(fist.body, fist.region, fist.point)
  // a knife: from the hand's shoulder, longer, any region; it cuts only what the aim is really on
  const knife = aim.pick(bodies, { eye, look, origin: shoulder, yaw, opening: 45, min: 0.25, max: 1.15 })
  if (knife?.direct) cut(knife.body, knife.segment, knife.point, knife.normal)
  // the blow under way: the same body and region wherever they go, until the caller lets go (`body` and `region` kept from the pick it started at)
  const now = follow.pick([body], { eye, look, origin: shoulder, yaw, opening: 180, max: Infinity, regions: [region] }) // follow: a second createRegionAim()
  ```
- Kicks and the shove at a region (`skeleton/planted-kick.ts`, `kick-regions.ts`, `palm-push.ts`, `body-skin.ts`, owner 2026-12-22: "socos por região, chutes e todos golpes manuais").
  `KICK_REGIONS[kind]` is what each kick takes (the front, side and round kicks the trunk and the legs, the sweep the shins; the table and what an aim elsewhere becomes are in the file);
  `createPlantedKick(skeleton, leg, kind, config?)` takes the whole body of a kick to a point with the standing foot where it is: `begin(contactPose)` at its start, `attempt(way, point, normal,
  skin, frame)` looks for the posture of the contact (some milliseconds: one a frame, `attempts` ways to try) and says how far the foot stops, how deep the leg is in the other body, how far
  the weight is off the standing foot and how bent the knee is, `keep()` takes that posture, and `lay(pose, stand, point, normal, skin, frame, weight, follow?)` goes to it by `weight`, the leg
  kept out of the other body on its way. The striking part is one of `KICK_SURFACES[kind]` (`kickBallOf`); a region out of reach is the caller's to change for the next one.
  `createPalmPush(skeleton, config?)` does the same with both palms on `PushPlace`: `shoulders`, `chest` or `belly` (`pushPlaceOf(region)`, `PUSH_REGIONS`; the side of the body that
  faces the shove, so the back too). `palmAt(posed, side, out, spot?)` writes the middle of the palm's skin, or another of `PALM_SPOTS` (`PalmSpot`: `middle`, `index`, `little`, `heel`), and
  answers how far under the hand's skin that point is. `createBodySkin()` is the distance to a posed body's skin both read (`read(body)`, `distance(x, y, z)`), and `sweptPointOf` the point of the shin a sweep
  meets. The numbers are `PLANTED_KICK_DEFAULTS` and `PALM_PUSH_DEFAULTS`. Tests: `tests/kick-regions.test.ts`.

  ```ts
  const kick = skeleton.createPlantedKick(body, 'R', 'front')
  kick.begin(contactPose)
  skin.read({ skeleton: other, posed, frame: otherFrame })
  for (let way = 0; way < kick.attempts; way++) if (kick.attempt(way, point, normal, skin, me).shortBy < 0.02) { kick.keep(); break }
  const short = kick.lay(pose, true, point, normal, skin, me, weight) // every frame, weight 1 at the contact
  ```
- Falls and staggers (`skeleton/falls.ts`), one contract for every cause that takes a body off its feet: `fallOf(skeleton, { direction, cause, energy })` answers a `FallPlan` (the ground clips
  of the cause and the way it throws the body, `fallClipsOf(request)`; every one a cause may play, `fallClipIdsOf(cause)`; a sweep's are `SWEEP_CLIPS` by `sweepSideOf(direction)`: off the
  feet onto the back or a side, never face first nor on the hands and knees, and no fall plays `lie_down`; the way down played at `fallRateOf(skeleton, clip)`, lying `FALL_LIE` s; with
  `request.handedness` the rise is one leg after the other with the strong side's leg ahead most times (`RISE_FORM_RULES.oneLeg`, 0.8 rested), now and then the knee giving, or firm,
  through the full squat: `riseFormOf` by the seed, more on one leg when tired, old or weak, a knockout always on one leg; `plan.rise`, `plan.wobble`, the clips `ground.tiredRiseIdOf`, asked with `fallClipIdsOf(cause, side, handedness)`) and `staggerOf(request, leg?)` the stumble a body recovers from (`StaggerPlan`: angles
  for the leg that goes, the other and the trunk, and its seconds). Causes: `sweep`, `knockout`, `shove`, `bump` and `groin` (all made: `FALL_CAUSES_MADE`).
  A knockout falls limp to the side the blow pushes (`knockoutSideOf(direction)`: `KNOCKOUT_CLIPS` back, left or right; the knees give, the arms do not cushion, the head follows).
  A body knocked out in a crouch to a side has a fall of its own, from there down (`KNOCKOUT_CROUCHED_CLIPS`; no rise starts from it yet: the survivor who dies plays it). A knockout goes slightly
  slower than a sweep (`FALL_MEASURED_KNOCKOUT`: the pelvis under 45 % within 0.32 s, a body that does not brace), lies `KNOCKOUT_LIE` (4 s) and gets up slowly in 3.7 to 3.8 s
  (`knockout_get_up_back`, `_left`, `_right`); a sweep's `get_up` rises in 4.0 s (the owner's 3 to 5 s, near the 3.7 s lie-to-stand median of Schwickert 2016). `fallClipIdsOf(cause)` lists the
  clips a caller asks off the frame ahead of a fall; `fallReady(skeleton, cause)` says they are there. A rise is played with `createRiseMotion(skeleton, compiled, clip)`
  (`skeleton/rise-motion.ts`): one smooth curve through the keys (no stop at a posture a joint goes on through), the hip first and the trunk, the arms and the head after it (`RISE_DELAY`, off
  while a hand pushes on the floor or the body lies), the last push in its windows; a turn over on the floor rolls on what rests on it (`ground/contact-roll.ts`) instead of turning about the root.
- A bout of two bodies (`skeleton/bout.ts`, pure and seeded): `createBout({ seed, fighters, vitals, places?, centre?, moves?, fallTimes?, canStep? })` walks both to the middle (on the line
  between where they start), and each fights by its skill: jabs, crosses, hooks, uppercuts, blows to the body and kicks (`BOUT_MOVES`: zone, force, reach and clip times), blocks high or low,
  slips, steps in and out and pivots (`boutStepPlanOf`: the area's own steps), tires and is rocked, until one is knocked out by its vitals (a port, `BoutVitals`: game-player's
  `createFightVitals`); the loser falls the way the blow pushes (`boutPushOf`), lies, gets up, and the winner lets its guard down. The chosen numbers are `BOUT_RULES`; `step(dt)` answers its
  events (strike, defend, contact, knockout, step, rise, end).
  Held to CMU 90_17 and 90_18 (`FALL_MEASURED`: the pelvis under 45 % of the stature about 0.27 s after the body leaves its feet); `fallReady` says whether a body's fall clips are there (solve
  them off the frame with `groundKeysKind`). Besides the face-first falls, the shove's (`SHOVE_CLIPS`: `shove_fall_back`, `_flat`, `_left`, `_right`, `_forward` with their get-ups) go backwards, sideways or flat with the hands cushioning the floor.

### Solved once, remembered

`skeleton.sharedSequence(skeleton, animation)` is `compileSequence` once for all the bodies of the same measures (the answer is shared: nobody writes in it). `writeClipLegs()` gives the legs solved so far as text, `readClipLegs(text)` takes them in a page whose bodies are the same; `writeGrips()` and `readGrips(text)` do so for how the hands close on a tool. What is asked and was not brought is solved as ever.

**The run leaves the floor.** A `DemoSequence` with `push` (m/s², `RUN_PUSH`: the peak ground reaction of a runner, less the body's weight) is posed `'airborne'`: at the change of foot the soles are off the floor by the least height (1 to 2 cm) that keeps the legs from throwing the body up any harder (`gait-spring.ts`). Stood on its lowest sole in every frame, the run jolted the whole body, and whatever the hands held, by 9 g at each step.

## Wounds and what they stop (`damage/wound-capabilities.ts`)

`createWoundCapabilities({ rules })` adds up the wounds of one body by region and side and says what it can still do. It is the rule alone: the gait and the hands read it.

```ts
import { createWoundCapabilities, woundSeverityOf } from '@adatechnology/game-characters'

const wounds = createWoundCapabilities()
wounds.wound('shinL', woundSeverityOf({ region: 'shinL', cause: 'bullet', energy: 300, bone: 'broken' })) // a body hit by region (the mannequin)
wounds.readBody(person) // or, after each `hit`, a body of the damage model: only what is new counts
wounds.treat('shinL', 'splint')
wounds.step(dt)
wounds.capabilities // { run, walk: { gait: 'drag', side: 'L', ... }, hands, arms, reload, trunk, stagger }: one object, changed in place
```

| Where | Light | Grave (a broken bone) | Missing (`lose`) |
|---|---|---|---|
| thigh, shin, foot | `limp` on that side, runs slower | `drag`, no running; both legs: `crawl` | a foot: `drag`; more: `crawl` |
| forearm, hand | weaker hold | `canHold` false; `dropCount` goes up: drop the item | the same |
| upper arm | `aimShake` | `canRaise` false, `reload` one handed | the same, and holds nothing |
| stomach, ribs, pelvis | `trunk.bent`, slower, a free hand on it | the most of it | |
| head, jaw, neck | `stagger` seconds, by what the blows add up to | the longest (`head.mostSeconds`) | |

The regions are the `SegmentId`s and the `AimRegion`s; the chest alone changes nothing. A level is entered at one severity and left at a lower one, and a side is kept until the other is worse by `sideMargin`. Wounds heal with time, faster with a `bandage` or a `splint`; a new wound undoes the treatment unless it is under `treatmentHolds`; a missing limb never comes back. Every number (all *chosen*, none measured) is in `data/wound-capabilities.json`, and `rules` replaces any of them. A body of the damage model with one broken leg has `state().body.crawl` true: here it drags that leg, and crawls with both, or when it crawled for another reason.

### The walk of a wounded body (`skeleton/wound-gait.ts`)

`createWoundGait(skeleton)` turns those capabilities into a pose: `step(dt, capabilities)` once a frame, then `walk(clip, stride, phase, out)` in place of `samplePose` for the walk or the run (the phase moves on by the advance over `stride * strideOf(clip)`), `stand(pose)` standing and `layTrunk(pose, weight)` over either. `speed` holds the shares of the healthy speeds, `canRun` whether it runs, `hand` the hand on the belly (`bellyPlaceOf`). A foot on the floor goes back by exactly the body's advance and a change enters with the next swing (a dragged foot slides, and slides on to its place as the leg heals); while `isActive` is false play the clip as it is. The numbers (all *chosen*) are in `skeleton/wound-gait.json`; pass other rules as the second argument.

## Bumps (`bump.ts`)

Two bodies that meet on their feet (owner, 2026-12-20: "esbarrões"). `bumpOf(a, b)` takes each body's place, velocity, yaw, mass, whether it saw the contact coming (`prepared`) and its tiredness, and answers both reactions (the one who bumps feels it too): the impulse is the inelastic one along the line between them (reduced mass × closing speed) less the share the contact absorbs (`absorb`); each body's push is that impulse over its own mass as a shove's energy, less what its stride carries off when it walks into it (`stride`), read against its base (`bumpBaseOf`: braced when prepared, turned when hit from behind, on one leg when running). Friction along the tangent turns the trunk (`spin`): a grazing contact turns more and pushes less than a frontal one. `bumpOutcomeOf` reuses the shove's threshold (`shoveOutcomeOf`): under `twistBelow` of the margin it is a jolt the body walks through (`twist`: `bumpTwistOf`, trunk turned about the spine, head kept on the way, `bumpTwistWeightAt`), over it a stumble of 1 to 3 steps (`stepsUpTo`, the steps are the shove's `shoveRecoveryOf`), at the margin the shove's fall. `fallOf`/`staggerOf` with `cause: 'bump'` (and `spin`) give the plans. Every number is in `BUMP_RULES`, all *chosen*.

`steppingKeysKind` (`characters.stepping-keys`, lane `build`) solves a stepping plan's keys off the frame (a stumble's steps by way and count: `shoveSectorPlanOf`); the caller compiles them for its skeleton.

## Skinning (`skinning/`)

The pure half of the bodies drawn on the GPU (`mannequinGpu` of game-characters-three): `packBones(bind, posed, place, out)` writes a body's bones as 3x4 matrices (12 numbers each, the rows of a bone texture), `extendPose` adds the halfway helper bones at the folds, `skinVertex`/`transformByBone` move a vertex the way the shader does. `fitSkinWeights` fits each vertex's four bones and weights to where a rich mesh put it over training poses (non-negative least squares over the joint's neighbours, a ridge toward its own joint; `stats` counts the rigid, the fitted and the `failed` solves); it runs off the frame as `skinWeightsKind` (`characters.skin-weights`, lane `background`, priority 60, 120 frames, `keep-waiting`: CLAUDE.md §14), its main-thread fallback the same bytes (`tests/skinning.test.ts`, `checkTaskKind`).

## Shoves (`shove.ts`)

`fallOf`/`staggerOf` with `cause: 'shove'` and a `balance` (`{ base: 'guard' | 'standing' | 'one-leg' | 'turned', tiredness }`): `shoveOutcomeOf(energy, direction, balance)` says `resist` (a guard, a weak push), `stagger` (1 to 3 real steps from `stepping.ts`, the planted foot within 1 cm, arms opening and the trunk coming back: `shoveRecoveryOf`) or `fall` (sitting with the hands behind, flat from a ratio of 1.6, left or right with a hand propping, forward on all fours), not the limp knockout. The energy is impulse / mass / `fullSpeed`; the margin is the base's, times the direction's share (`back` 1, `side` 0.8, `forward` 0.62), cut by tiredness. `SHOVE_RULES` holds every number, all *chosen* (none measured). `npcWantsShove` decides a fighter or untrained body pressed against the player (< 0.6 m, in front, cooldown, breath) and `SHOVE_NPC` its impulses.
