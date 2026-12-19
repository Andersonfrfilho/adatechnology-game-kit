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
- Blows to the body (`skeleton/body-blows.ts`): `skeleton.guardLevelOf(pitchDeg)` and `skeleton.blowHeightOf(pitchDeg)` (looking down past `LOW_LOOK` degrees, the guard and the
  punches go low); `skeleton.guardCoversBlow(level, height)` (the high guard covers the face, the low one the trunk); `skeleton.blowHeightFor(read)` (a high guard that stopped
  `HIGH_GUARD_TESTS` face blow, or `FACE_BLOCKS_TO_GO_LOW` face blows blocked in a row, send a fighter to the body), `skeleton.bodyLeadOf(reaching, last)` (it takes turns between the stomach and the ribs) and
  `skeleton.bodyComboOf(strike)` (the body blow, then the other hand to the face); `skeleton.bodyBlowPointOf` (the stomach or the ribs on the trunk's front), `skeleton.lowGuardPoseOf`
  (elbows on the flanks, forearms over the stomach, solved by reach) and `skeleton.lowBlockPointOf` (where a body blow stops on the forearm); `skeleton.createBodyBlowLayer(skeleton)`
  lays the reaction (`BODY_BLOW_REACTION`, degrees: to the stomach the trunk folds and the hips go back over still feet, to the ribs it bends over the side hit).
