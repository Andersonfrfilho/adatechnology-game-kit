import {
  POSE_CLIPS,
  REFERENCE_HEIGHT_METRES,
  assertHeight,
  clipEventsBetween,
  createPoseClipRegistry,
  createRng,
  filterPoseChannels,
  heightFactor,
  samplePoseClip,
  walkCadence,
  stepCascade,
  walkGait,
} from '@adatechnology/game-characters'
import type { GaitProfile, PoseClip, PoseClipEvent, PoseClipRegistry } from '@adatechnology/game-characters'
import { BODY_SQUAT, HAND_HOOK, PLUNGE_STROKE_SECONDS, squatHipDrop } from '@adatechnology/game-contracts'
import type { ArmShell, BlowPhases, BodyClearance, HandPose, HandStrike, HandTargets, StrikeCommitShares, Vec3 } from '@adatechnology/game-contracts'

import preset from '../presets/player-avatar.json'
import { createBodyFoam } from './body-foam'
import type { BodyFoamAmounts, BodyFoamSurface } from './body-foam'
import { createOutfit, type Outfit } from './outfit'
import { createBodySlots } from './body-slots'
import type { BodySlotName } from './body-slots'
import { buildHand, buildPalm } from '../rich/accessories/hands'
import { BUILDER_MOUTH, createBestBuilder, isShoeMesh, SHOE_ANKLE } from '../rich/best-builder'
import { createRigAnimator } from '../rich/animator'
import type { PacedPart, PoseTargets, RichRig } from '../rich/animator'
import type { Three, THREE_NS } from '../three'
import { ARM_REACH, createArmReach, type ArmShellSlot, type ReachEnvelope, type ReachEnvelopeQuery, type ReachView } from './arm-reach'
import { createUpdatedPose } from './updated-pose'
import { commitWeightsInto, createStrikeCommit, type CommitWeights, type StrikeCommitAsk } from './strike-commit'
import { createHandWater, palmFrameOf } from './hand-water'
import { createFingerWrap, type WrapFinger, type WrapHand } from './finger-wrap'
import { closeTrunk } from './close-trunk'
import { createEyeClip } from './eye-clip'
import { neckBendFor, trunkBowFor } from './gaze-nod'
import { createHeadHider } from './head-hiding'
import type { AvatarViewMode } from './head-hiding'

const TWO_PI = Math.PI * 2
/** How near the drawn hips are to where the pose puts them for the body to be posed (`PlayerAvatar.posed`), metres: still enough that the hand closing then is not carried on past it. */
const POSED_HIP = 0.003
/** How near the drawn trunk's bow is to where a look down puts it for the body to be posed, radians: the shoulders, ~0.45 m above the hips, within ~1.5 mm. */
const POSED_BOW = 0.003
/**
 * The rule of a paced part: a part of the pose a driver already moves at a body's pace (the squat and the rise, `createReachPosture` of game-player) is drawn where the driver says.
 * The cascade eases a pose's change once; its driver's change is carried through it (`RigAnimator.carry`), and only the rest of the change (a walk's swing, another pose) is eased.
 */
const PACED_BY_POSTURE = ['drop', 'lean', 'legR', 'legL', 'kneeR', 'kneeL'] as const satisfies readonly PacedPart[]
const MAX_GAIT = 1.4
const CLIP_BLEND = 0.12
const CLIP_CASCADE = 5
const FALL_SECONDS = 0.3
/** The builder's eyes in the head's own frame (best-builder: eyes at y 1.815, z about 0.16). */
const BUILDER_EYE = [0, 1.815, 0.16] as const
const EYE_OFFSET = [0, -0.068, 0] as const // brings the measured standing eye (1.768 m) to about 1.70 m
const EYE_BOB = 0.5

// Constants carried from the team game's GPU pose code, `BODY_CHUNK` (src/instanced/body-chunk.ts), whose line numbers are quoted below.
// Trunk pivot height, shoulder height and arm length are measured directly from the built rig (Spec 012 R3).
const WALK_ARM = 0.28 // arms swing naturally beside the hips, staying below the waist
const WALK_BOB = 0.035 // :71 `abs(sin(ph))*0.035*gait`
const WALK_LEAN = 0.04 // :64 `0.04*gait`
const RUN_LEAN = 0.16
const RUN_BOB = 0.05
const REST_ARM_Z = 0.18 // outward carrying angle: clears hips and pelvis comfortably
const CROUCH = { thigh: -0.95, thighWalk: 0.3, shin: 1.9, lean: 0.25, drop: -0.35 } // :29, :66, :71
/** The free arms in the deepest squat: forward over the knees and bent, off the floor (the working one is put on its point by the reach). */
const SQUAT_ARMS = { arm: -0.7, elbow: -1.0 }
/** Up on the toes: the rise the shoe's tip is laid for (m) and how far the shoe tips toe down at it (rad): its 13 cm half-length dips its toe that far. */
const TIPTOE_RISE = 0.1
const TIPTOE_SHOE = 0.9
/** A pose that already bends the back this far (a push, a plunge, a run) takes no bow on top. */
const BOW_POSE_LEAN = 0.3
/** The share of the body's commit to a blow (its step, turn and lean) the eye goes with: the first-person view follows the step a little (owner's choice, 2026-12-08). */
const EYE_FOLLOWS_COMMIT = 0.35
const AIMED = { shoulder: -1.42, perAim: 0.85, swing: 0.02, zLeft: -0.47, zRight: 0.29, elbowLeft: -0.04, elbowRight: -0.12 } // :45, :47
/** Hands together before the pelvis, the head down (peeing standing); bent over the bowl with both hands on a plunger's handle, low enough for its cup to reach the bowl's water, pumping. */
const RELIEVE = { arm: -0.1, armZ: -0.55, elbow: -0.6, head: 0.32, lean: 0.05 }
const PLUNGE = { arm: -0.72, armStroke: 0.16, armZ: -0.45, elbow: -0.55, elbowStroke: 0.35, lean: 0.55, leanStroke: 0.06, head: 0.3, knee: 0.4, kneeStroke: 0.12, drop: -0.06 }
/** On a ladder (`climbPose`): the arms raised before the body to the rails, the elbows bent, a stepping leg lifted 0.9 rad at the hip with the knee bent to the next rung, the trunk leaning out over the feet (the eyes stay back from the rails, the hands in their view). */
const CLIMB = { arm: -2.0, elbow: -0.7, hip: 0.95, knee: 1.5, lean: -0.1 }
/** Swimming (`swimPose`): the body pitched face down about the eyes (`prone` swimming, `tread` floating still), the head lifted to look ahead, the arms over the head and back to the hip in turn, a flutter kick; floating, the arms scull out to the sides and the knees bend. */
const SWIM = { prone: 1.3, tread: 0.2, head: -0.85, kick: 0.28, scullZ: 0.9, scullArm: -0.5, treadKnee: 0.6, elbow: -0.35 }
const SIT = { thigh: -1.5, lean: -0.08, arm: -0.45, armZ: 0.12, elbow: -0.75 }
const LIE = { knee: 0.08, armZ: 0.12, elbow: -0.1 }
const DOWN = { thighWalk: 0.5, shinSwing: 0.85, shinBend: 1.3, armHigh: -2.8, armLow: -0.35, armWave: 0.3, armZ: 0.5, armZWave: 0.3, tilt: 1.5, roll: 0.3, hipY: 0.16, hipZ: 0.6, hipZFlip: 1.2 } // :29-:47, :74
/** `playerHand()`: the elbow-to-hand offset of the weapon hand (the weapon hand is the puppet's right, at -x). */
const HAND_OFFSET = { x: 0, y: -0.33, z: 0.04 }
/** A number absent from a trial's key (`sameTrialKey`): never one the body has. */
const ABSENT = -1e300

/** Where a tried reach brings each hand, and for a blow tried at its impact where the shoulder joints are then (world space): the blow swings about them. */
export type TrialPoses = Readonly<Record<'R' | 'L', HandPose>> & { readonly shoulders?: Readonly<Record<'R' | 'L', Vec3>>; readonly chest?: HandPose; readonly eye?: Vec3; readonly head?: Vec3; readonly swivel?: Readonly<Record<'R' | 'L', number>> }

export type PlayerAvatarSpec = Record<string, unknown>

export type PlayerAvatarOptions = {
  /** The body spec for the rich builder (`createBestBuilder.build`). Default: the team game's player (`player-avatar.json`). Merged over the default. */
  readonly spec?: PlayerAvatarSpec
  /** Standing skull-top height in metres (validated by `assertHeight`). Default `REFERENCE_HEIGHT_METRES` (1.80 m). */
  readonly heightMetres?: number
  /** Shirt colour, 0xRRGGBB. Default the team game's `PLAYER_COR`. */
  readonly shirtColor?: number
  /** The clips `play(id)` finds. Default: a registry with `POSE_CLIPS`. */
  readonly clips?: PoseClipRegistry
  /** The blow phases a clip's own events mark (`phasesOfClip` of game-characters-people, which the composer gives: the body imports no content). Default: none, so a blow's commit does not move the body. */
  readonly phasesOfClip?: (clip: Pick<PoseClip, 'events'>) => BlowPhases | null
  /** Seconds to blend a clip in and out. Default 0.12. */
  readonly blend?: number
  /** Seconds the body takes to go down (the shader's `fk` smoothstep). 0 is instant. Default 0.3. */
  readonly fallSeconds?: number
  /** Smooth the joints with the Bestiário cascade (default true). */
  readonly cascade?: boolean
  /**
   * How many times faster the cascade follows while a clip that does not loop plays: a strike is over in a third of a second, and at the walk's pace the joints would
   * still be on their way when it ends (a punch that never reaches the shoulder). 1 keeps the walk's pace. Default 5.
   */
  readonly clipCascade?: number
  /** Where the eye sits against the builder's eye point, in the head's frame (so it follows the head's scale and turn). Default [0, -0.068, 0]: about 1.70 m standing. */
  readonly eyeOffset?: readonly [number, number, number]
  /** How much of the walking and running bob of the body reaches the eye: 0 none, 1 all of it. Default 0.5. */
  readonly eyeBob?: number
}

export type AvatarEvent = PoseClipEvent & { clip: string }

/**
 * A body on a ladder (`AvatarUpdate.climb`): `stride` the rungs climbed with the fraction of the next (the legs take turns by it), `progress` 0 to 1 of the climb
 * (the body leans out over its feet, the eyes back from the rails, and straightens as it steps off). The hands go to the rails by the host's reach.
 */
export type AvatarClimbPose = { readonly stride: number; readonly progress: number }

/** A body in the water (`AvatarUpdate.swim`): `stroke` the strokes swum with the fraction of the next (the arms and legs move by it), `moving` 0 floating still to 1 at a crawl's speed. */
export type AvatarSwimPose = { readonly stroke: number; readonly moving: number }

/** A body using a fixture standing (`AvatarUpdate.fixture`). */
export type AvatarFixturePose = { readonly pose: 'relieve_stand' | 'plunge'; readonly time: number; readonly progress: number }

/** Seconds of one push and pull of a plunger, the contracts' own: the strokes drawn are the ones the toilet counts. */
export { PLUNGE_STROKE_SECONDS }

export type AvatarItemUsePose = {
  readonly id: string
  readonly position: readonly [number, number, number]
  readonly rotation: readonly [number, number, number]
  /** How closed the other hand is (0 open to 1 closed) when it works on the item, as a hand turning a cap off opens between strokes; the room brings it there with `reach`. */
  readonly gripL?: number
  /**
   * Which arms the use takes (`HandUseDef.body` of game-items): the item to the `mouth` (a drink, a bite, a pill, a radio), `two_hands` together in front of the body (soap,
   * a dressing), the one `hand` raised before the chest (a flashlight, a lighter), that arm stretched out to `reach` ahead (a key to its lock), the hand going over the
   * other forearm, the chest and the belly (`body`, soap in the shower) or both hands up on the top of the head (`scalp`, shampoo). Left out, the drinks go to the
   * mouth by `id`.
   */
  readonly body?: 'mouth' | 'two_hands' | 'hand' | 'reach' | 'body' | 'scalp'
  /** The hand that holds the item: `L` takes the mirror image of the use's arms (the item's arm is the puppet's right one otherwise). */
  readonly hand?: 'L'
}

/** The arms of a use as pose targets: the item's arm (`armR`, the puppet's right at -x) and the other (`armL`). */
type ArmsPose = Pick<PoseTargets, 'armR' | 'armRz' | 'elbR' | 'armL' | 'armLz' | 'elbL'>

/** The arms of a pose for the other side of the body: the arms swap and the roll toward or away from the body changes sign. */
const mirrorArms = (pose: PoseTargets): PoseTargets => {
  const { armR, armRz, elbR, armL, armLz, elbL, ...rest } = pose
  return {
    ...rest,
    ...(armL !== undefined ? { armR: armL } : {}),
    ...(armLz !== undefined ? { armRz: -armLz } : {}),
    ...(elbL !== undefined ? { elbR: elbL } : {}),
    ...(armR !== undefined ? { armL: armR } : {}),
    ...(armRz !== undefined ? { armLz: -armRz } : {}),
    ...(elbR !== undefined ? { elbL: elbR } : {}),
  }
}

const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const mixArms = (a: Required<ArmsPose>, b: Required<ArmsPose>, k: number): Required<ArmsPose> => ({
  armR: mix(a.armR, b.armR, k),
  armRz: mix(a.armRz, b.armRz, k),
  elbR: mix(a.elbR, b.elbR, k),
  armL: mix(a.armL, b.armL, k),
  armLz: mix(a.armLz, b.armLz, k),
  elbL: mix(a.elbL, b.elbL, k),
})

/** Shampoo: each hand on its side of the top of the head (shoulder, roll toward the head, elbow), measured on the rig (`tests/washing-poses.test.ts`). */
const SCALP = { arm: -2.5, armZ: 0.45, elbow: -1.0 } as const

/** Soap in the shower: the arms at each place the item goes, measured on the rig (`tests/washing-poses.test.ts`). */
const SOAPING: Readonly<Record<'rest' | 'hands' | 'forearm' | 'chest' | 'belly', Required<ArmsPose>>> = {
  rest: { armR: -0.45, armRz: 0.22, elbR: -1.05, armL: 0, armLz: 0.18, elbL: -0.12 },
  hands: { armR: -0.25, armRz: 0.95, elbR: -1.0, armL: -0.3, armLz: -0.9, elbL: -1.0 },
  forearm: { armR: -0.3, armRz: 1.05, elbR: -1.1, armL: -0.05, armLz: -0.7, elbL: -1.6 },
  chest: { armR: -0.35, armRz: 1.15, elbR: -1.3, armL: 0, armLz: 0.25, elbL: -0.3 },
  belly: { armR: -0.25, armRz: 0.7, elbR: -0.7, armL: 0, armLz: 0.25, elbL: -0.3 },
}

/** The fluid uses that take the item to the mouth when the use does not say (`AvatarItemUsePose.body`). */
const MOUTH_USES: ReadonlySet<string> = new Set(['drink', 'sip', 'chug', 'eat'])

export type AvatarUpdate = {
  /** Ground speed, m/s. Ties cadence and swing to the ground (the game's `walkCad` and `walkGait`). */
  speed?: number
  /** Accepted for the game's state; the gait depends on the speed alone, as in the team game. */
  running?: boolean
  crouch?: boolean
  /**
   * How deep the body squats to get a hand down to a low point, 0 standing to 1 the deepest (`planReach` of game-player: the shoulder goes `REACH.squat` down and forward at 1).
   * Paced: its driver already moves it at a body's pace (`createReachPosture`), so the body draws it as given, the cascade not easing it again (`PACED_BY_POSTURE`).
   */
  squat?: number
  /** How far the body is risen on its toes, metres (a hand reaching above the head): the body goes up, the heels off the floor. Paced, as `squat`. */
  rise?: number
  down?: boolean
  /**
   * Which way a body going `down` falls: true face down (pushed from behind, tripped), false on its back (pushed from the front, a blast it faced).
   * Left out, the game's own pick by the phase of the stride.
   */
  fallForward?: boolean
  /** Weapon in hand: both arms follow the aim (the game's arm code). Default false. */
  armed?: boolean
  /** The camera pitch the game's `playerArmCode()` reads (`view.pitch`). */
  pitch?: number
  /** The pitch is moved by a paced driver (a reach's nod, game-player `ReachBodyPort.look`): the trunk bows over it as it is, not eased again. Left out, it is eased (a look of the mouse). */
  pitchPaced?: boolean
  /** Leg yaw toward the step while armed (the game's `P.hip`, radians). */
  hip?: number
  /** Whether the player is carrying an item in the right hand. */
  holding?: boolean
  /** Active scripted item use (`drink`, `sip`, `chug`, `pour`, `open`, `close`, `tilt`). */
  itemUse?: AvatarItemUsePose | null
  /** Foam on each washed surface of the body, 0..1 (the host's foam state, which the water rinses); left out, none. */
  foam?: BodyFoamAmounts
  /** Hands on a piece of furniture: `grip` closes on it with `progress`, `push` walks with it, `strain` strains against what does not give. */
  push?: { readonly phase: 'grip' | 'push' | 'strain'; readonly progress: number } | null
  /**
   * On a seat (`recline`: the backrest's lean back from upright, radians, which the trunk takes): `surface` is the height (metres above the feet) of what the body rests on. `sit` puts the hip joint above it by the body's own thigh, the legs forward;
   * `lie` lays the body face up on it, the pelvis there and the head behind the facing. `progress` goes 0 (on the feet) to 1 (seated): sitting down and getting up
   * pass through it, and lying down sits first and then lies back. Default 1.
   */
  seat?: { readonly pose: 'sit' | 'lie'; readonly surface: number; readonly progress?: number; readonly recline?: number } | null
  /**
   * A hand on a door, lid or drawer: `reach` to the handle, `swing` with it (`pull` toward the body or pushed away), `release` back, `rattle` on a locked one.
   * `height` is the hand over the feet, metres (a fridge handle, a car door, a low drawer).
   */
  door?: { readonly phase: 'reach' | 'swing' | 'push' | 'release' | 'rattle'; readonly progress: number; readonly height: number; readonly pull: boolean } | null
  /**
   * Using a fixture standing (`ControlBodyAction` of game-contracts, the seated ones are `seat`): `relieve_stand` faces a toilet with the hands together before the
   * pelvis and the head a little down (discreet: no more than the posture); `plunge` holds a plunger's handle in both hands before the body and pumps it down and up,
   * a stroke every `PLUNGE_STROKE_SECONDS`. `time` is the seconds since it began, `progress` 0 to 1 of its length (the body eases in and out of it).
   */
  fixture?: AvatarFixturePose | null
  /** On a ladder: the legs step up rung by rung, the arms up to the rails, the trunk leaning out over the feet (`AvatarClimbPose`). Over a seat and the gait. */
  climb?: AvatarClimbPose | null
  /** Swimming: the body face down in the water, the arms stroking and the legs kicking, or upright and sculling when it floats still (`AvatarSwimPose`). Over a seat and the gait. */
  swim?: AvatarSwimPose | null
  /**
   * How fast a clip plays against `dt`: the world's time scale when the body walks in real time but the world is slowed (a strike and the tool it swings stay on one clock, so a
   * shovelful's body and blade move together in slow motion). Default 1.
   */
  clipRate?: number
}

export type PlayPoseOptions = {
  onEvent?: (event: AvatarEvent) => void
  /** Overrides the avatar's blend for this clip. */
  blend?: number
}

/** How the first-person view draws the body: `arms` hides the body's arms from the eye too, for a view that draws arms of its own (the first-person arms of the viewmodel). */
export type AvatarViewOptions = { readonly arms?: boolean }

/** The colours the body was drawn with, for whatever has to match it (the first-person arms): skin, shirt, trousers and shoes as 0xRRGGBB, and whether the sleeves cover the forearms. */
export type PlayerAvatarColors = { skin: number; shirt: number; trousers: number; shoes: number; longSleeves: boolean }

export type PlayerAvatar = {
  root: THREE_NS.Object3D
  rig: RichRig
  /** Declared standing skull-top height in metres (Spec 012 R2/R3). */
  readonly heightMetres: number
  /** The body's sex, from its spec (`fem`): how it uses a toilet. */
  readonly sex: 'male' | 'female'
  /** What the body wears, read from the body itself. */
  readonly colors: PlayerAvatarColors
  /** The three.js namespace the body was made with, so what is made to fit it (the first-person arms) uses the same one. */
  readonly three: Three
  update(dt: number, state?: AvatarUpdate): void
  /**
   * The world position of the eyes, as `update` left them: sampled at its end, before any `reach()` (which turns the chest and would swing the head), and kept in the
   * body's own frame so it stays right when the host moves `root` afterwards. With `out` it fills that vector instead of making one.
   */
  eye(out?: THREE_NS.Vector3): THREE_NS.Vector3
  /** The world position of the mouth, from the head's own measure (`BUILDER_MOUTH`): where food and drink are taken to, after the pose `update` and `reach` left. */
  mouth(out?: THREE_NS.Vector3): THREE_NS.Vector3
  /**
   * The eye drawn back until it stands no more than `ahead` metres in front of the body's middle (across the ground), as a person whose face meets something
   * does: first the neck straightens (the bend of a look down comes off), then the back straightens, the eye turning back about the hips, at most until it
   * stands over them (as close as the body lets it come). The way back stays in the head and the neck, never in the trunk. The eye itself when it is already that close. With `out`
   * it fills that vector.
   */
  eyeWithin(ahead: number, out?: THREE_NS.Vector3): THREE_NS.Vector3
  /** In 'first' with a camera, the head and neck are not drawn for that camera only (shadows, mirrors and every other camera still see them); 'third' draws them. */
  setView(mode: AvatarViewMode, camera: THREE_NS.Object3D | null, options?: AvatarViewOptions): void
  play(clip: string | PoseClip, options?: PlayPoseOptions): void
  stop(): void
  readonly playing: string | null
  /** A socket at the hand: 'R' is the weapon hand (the puppet's right, at -x), 'L' the other one. */
  hand(side: 'R' | 'L'): THREE_NS.Object3D
  /** A place on the body that takes a weapon put away (`hip` a holster on the weapon side, `back` a sling): a socket in the body's own turn, its origin just off the cloth. */
  slot(name: BodySlotName): THREE_NS.Object3D
  /** What the body wears (`Outfit`): garments drawn on the parts they cover, riding the bones in both views. */
  readonly outfit: Outfit
  /**
   * The joint of a shoulder ('R' the weapon side, at -x): where a long gun's stock rests, just inside it. Where `update` posed it, not where a reach slid it toward a far hand: a reach
   * planned from the slid shoulder of a bow's drawing arm stood the body 15 cm too near the thing to take, under the eye.
   */
  shoulder(side: 'R' | 'L'): THREE_NS.Object3D
  /** The joint of a shoulder as the body is drawn now, the reach's slide of the shoulder blade in: the first-person arms take the body's shoulders through a blow from it. */
  drawnShoulder(side: 'R' | 'L'): THREE_NS.Object3D
  /** The chest the shoulders hang from (the bone a blow's commit turns and leans): a blow's hands ride its frame (`HoldFrame.chest`). */
  chest(): THREE_NS.Object3D
  /** Where that arm delivers the palm in a blow, about its shoulder in the chest's frame (`ArmShell`, `ArmReach.shell`): the same object per side, written in place. */
  armShell(side: 'R' | 'L'): ArmShell
  /**
   * The head and the trunk a blow's tool keeps out of, in the chest's frame (`BodyClearance`): the head a ball about the middle of its meshes, as wide as their widest side; the
   * trunk two rods side by side, as deep as its meshes and reaching their width and height. The same object, written in place.
   */
  clearance(): BodyClearance
  /** That arm's length from the shoulder joint to the middle of the palm, stretched, metres of the world: a shorter body (or arm) reaches less far. */
  armLength(side: 'R' | 'L'): number
  /** How near and how far from its shoulder joint that arm delivers the palm (`ArmReach.envelope`): exactly where `reach` stops the hand. */
  reachEnvelope(side: 'R' | 'L', query?: ReachEnvelopeQuery): ReachEnvelope
  /**
   * Brings the hands to where the tool in them asks (`HandTargets`, world space) after `update`: shoulder, elbow and wrist each bend inside the human range, the chest turns and the shoulder
   * blade slides toward a hand out of reach. Null, a strike playing (but one of `body` channels, which leaves the arms to the tool) or the body going down leave
   * the arms as `update` posed them. Call it after the tool is placed and the root moved.
   * `view` (given on each call, as the camera moves) is for the body seen from its own eyes: the elbows keep their bend and the hands stay out of walls; without it nothing changes.
   */
  reach(targets: HandTargets | null, view?: ReachView | null): void
  /** Where the hand is after `update` and `reach` (world space, `HandPose`): on its target, or as far as the arm took it, or where a strike's clip has it; null for a hand the last `reach` asked nothing of. */
  reached(side: 'R' | 'L'): HandPose | null
  /**
   * The body as drawn has come to the pose `update` was given: its hips within `POSED_HIP` of where the pose puts them, its trunk within `POSED_BOW` of its bow over a look down.
   * The joints ease toward a pose (the cascade): a paced part is drawn as its driver gives it (`PACED_BY_POSTURE`), the rest of a change eases after it was asked; a hand worked
   * from the body waits for this, not only for the posture it asked.
   */
  posed(): boolean
  /**
   * Where `reach(targets, view)` would bring each hand now, the arms put back after (`ArmReach.trial`): a tool asks it before the reach, so it asks the hands only for what the arms give.
   * Null where `reach` would leave the arms to the pose (a strike playing, the body going down). Asked after a `reach`, it answers for the body `update` left (`whileUpdated`).
   * `planned`: the clip `HandStrike.clip` names, as the caller plays it (a left hand's mirrored); absent, the clip of that id the body knows.
   */
  trialReach(targets: HandTargets, view?: ReachView | null, planned?: PoseClip | null): TrialPoses | null
  /** `read` on the body as `update` left it: after a `reach`, put back to its pose before that reach for the call, then to the reached one, number for number (`updated-pose`). */
  whileUpdated<T>(read: () => T): T
  /**
   * Closes the fingers of a hand `reach` brought to a thing on that thing as drawn (`held`, world space, already put in the hand): each finger until it touches its surface
   * (`createFingerWrap`). Null, or a hand `reach` asked nothing of, leaves the fingers as `reach` closed them. Call it after the thing was seated in the hand.
   */
  grasp(side: 'R' | 'L', held: THREE_NS.Object3D | null): void
  /** The foam bubbles drawn now on each surface (`AvatarUpdate.foam`). */
  foam(): Readonly<Record<BodyFoamSurface, number>>
  /** How full the water drawn now in the cupped hands is, 0..1 (`HandTargets.water` of the last `reach`). */
  handWater(): number
  on(type: 'event', listener: (event: AvatarEvent) => void): () => void
  dispose(): void
}

const hexOf = (value: unknown): number => (typeof value === 'string' ? Number.parseInt(value, 16) : (value as number))
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))
/** The body on its feet at rest, where sitting down starts and getting up ends. */
const STANDING_POSE: Readonly<Record<string, number>> = { legR: 0, legL: 0, kneeR: 0, kneeL: 0, lean: 0, drop: 0, armL: 0, armR: 0, armLz: REST_ARM_Z, armRz: -REST_ARM_Z, elbL: -0.12, elbR: -0.12 }
/** The pose `k` of the way from `from` to `to`, for the joints `to` sets. */
const blendPose = (from: Readonly<Record<string, number>>, to: PoseTargets, k: number): PoseTargets => {
  const out: Record<string, number> = {}
  for (const [name, value] of Object.entries(to)) {
    if (value === undefined) continue
    const start = from[name] ?? value
    out[name] = start + (value - start) * k
  }
  return out as PoseTargets
}
const fract = (value: number): number => value - Math.floor(value)

type ClipRun = { clip: PoseClip; time: number; weight: number; target: 0 | 1; blend: number; onEvent?: (event: AvatarEvent) => void }

/**
 * The player's body: the rich human of the Bestiário/Elenco, built with the team game's player spec (data, overridable), walking with the engine's gait tied
 * to the ground speed, with the crouch and the knock-down of the game's GPU pose code (`BODY_CHUNK`) and a pose-clip overlay (`play`).
 */
export const createPlayerAvatar = (THREE: Three, options: PlayerAvatarOptions = {}): PlayerAvatar => {
  const pose = {
    armR: 0,
    armL: 0,
    elbR: -0.08,
    elbL: -0.08,
    lean: 0.04,
    headX: 0,
    headZ: 0,
    ...(preset.spec as { pose?: Record<string, number> }).pose,
    ...(options.spec?.pose as Record<string, number> | undefined),
  }
  const spec = { ...preset.spec, ...options.spec, pose } as Record<string, unknown>
  const heightMetres = assertHeight(options.heightMetres ?? (typeof spec.heightMetres === 'number' ? spec.heightMetres : REFERENCE_HEIGHT_METRES))
  const heightScale = heightFactor(heightMetres)
  spec.heightMetres = heightMetres
  for (const key of ['skin', 'hair']) if (typeof spec[key] === 'string') spec[key] = hexOf(spec[key])
  const best = createBestBuilder(THREE, { types: [{ name: String(spec.type), eye: 0 }], random: createRng(Number(spec.seed ?? 1)) })
  const body = best.build(spec) as THREE_NS.Object3D
  best.topM()?.color.setHex(options.shirtColor ?? hexOf(preset.shirtColor)) // set by the build above
  const rig = body.userData.rig as RichRig
  /** The shoes of the legs it has (a tiptoe tips them). */
  const shoes: THREE_NS.Object3D[] = []
  body.traverse((object) => void (isShoeMesh(object) && shoes.push(object)))
  /** Where each shoe sits as built, from the ankle it turns about (`SHOE_ANKLE`). */
  const shoeFromAnkle = shoes.map((shoe) => [shoe.position.y - SHOE_ANKLE[1], shoe.position.z - SHOE_ANKLE[2]] as const)

  // walk: the profile follows the speed (arm swing and bob are the shader's numbers times the stride)
  const profile: { -readonly [K in keyof GaitProfile]: GaitProfile[K] } = { f: 1.1, a: 0.28, k: 0.35, arm: WALK_ARM, bob: WALK_BOB }
  const animator = createRigAnimator({ gaits: { [rig.type]: profile } })
  const clips = options.clips ?? createPoseClipRegistry(POSE_CLIPS)
  const blendDefault = options.blend ?? CLIP_BLEND
  const phasesOf = options.phasesOfClip ?? ((): BlowPhases | null => null)
  const fallSeconds = options.fallSeconds ?? FALL_SECONDS
  const smooth = options.cascade ?? true
  const clipCascade = options.clipCascade ?? CLIP_CASCADE
  const eyeBob = options.eyeBob ?? EYE_BOB
  const eyeOffset = options.eyeOffset ?? EYE_OFFSET

  const root = new THREE.Group()
  const tilt = new THREE.Group()
  tilt.add(body)
  root.add(tilt)
  const colorOf = (object: THREE_NS.Object3D | undefined): number | undefined => ((object as THREE_NS.Mesh | undefined)?.material as THREE_NS.MeshLambertMaterial | undefined)?.color?.getHex()
  const meshesOf = (node: THREE_NS.Object3D): THREE_NS.Mesh[] => node.children.filter((child) => (child as THREE_NS.Mesh).isMesh) as THREE_NS.Mesh[]
  // the trousers are the first mesh of the thigh, the shoe the flattened long ball on the shin, the sleeve (or the skin of a bare arm) the first mesh of the forearm
  const shirt = options.shirtColor ?? hexOf(preset.shirtColor)
  const shoe = meshesOf(rig.legR.kn as unknown as THREE_NS.Object3D).find((mesh) => mesh.scale.z > 1.5)
  const forearm = colorOf(meshesOf(rig.armR.el as unknown as THREE_NS.Object3D)[0])
  const colors: PlayerAvatarColors = {
    skin: Number(spec.skin),
    shirt,
    trousers: colorOf(meshesOf(rig.legR.g as unknown as THREE_NS.Object3D)[0]) ?? 0x2d3440,
    shoes: colorOf(shoe) ?? 0x1c1a1a,
    longSleeves: forearm === shirt,
  }
  const sockets = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  // the right arm is at -x: the weapon hand of the game (`playerHand`: shoulder at -x); the left is at +x
  const armOf = { R: rig.armR, L: rig.armL }
  // the shoulders as `update` posed them, kept as a reach moves them (`shoulder`): world space, on objects of their own
  const posedShoulder = { R: new THREE.Object3D(), L: new THREE.Object3D() }
  let shouldersReached = false
  const trialJoint = new THREE.Vector3()
  const shellSlot = (): ArmShellSlot => ({ joint: [0, 0, 0], near: 0, far: 0, cock: 0, bones: { upper: 0, fore: 0, palm: 0, right: [0, 0, 0] } })
  const shells = { R: shellSlot(), L: shellSlot() }
  // the head and the trunk a blow's tool keeps out of (`clearance`): measured once from the meshes, in the head's and the chest's own frames, then carried into the chest's frame.
  // Measured down the nodes' own matrices, never through the world's: by where the body stood when first asked, its last bits changed, and with them a blow decided before the attack
  // from the same one decided at it
  const clearanceOut = {
    spheres: [{ centre: [0, 0, 0] as [number, number, number], radius: 0 }],
    capsules: [0, 1].map(() => ({ from: [0, 0, 0] as [number, number, number], to: [0, 0, 0] as [number, number, number], radius: 0 })),
  }
  const clearanceScratch = { measured: false, head: new THREE.Vector3(), headHalf: 0, trunk: new THREE.Box3(), at: new THREE.Vector3(), point: new THREE.Vector3(), turn: new THREE.Quaternion(), scale: new THREE.Vector3() }
  const measureClearance = (): void => {
    const upper = rig.upper as unknown as THREE_NS.Object3D
    const headG = rig.headG as unknown as THREE_NS.Object3D
    const arms = rig.arms.map((arm) => arm.g as unknown as THREE_NS.Object3D)
    upper.updateWorldMatrix(true, true)
    const box = new THREE.Box3()
    const unionInto = (into: THREE_NS.Box3, frame: THREE_NS.Object3D, skip: readonly THREE_NS.Object3D[]): void => {
      const point = new THREE.Vector3()
      // each vertex carried into the frame (a mesh's own box turned with it would be wider than the mesh)
      const visit = (node: THREE_NS.Object3D, toFrame: THREE_NS.Matrix4): void => {
        if (skip.includes(node)) return
        const mesh = node as THREE_NS.Mesh
        const position = mesh.isMesh ? mesh.geometry?.getAttribute('position') : undefined
        if (position) {
          for (let i = 0; i < position.count; i++) into.expandByPoint(point.fromBufferAttribute(position, i).applyMatrix4(toFrame))
        }
        for (const child of node.children) visit(child, toFrame.clone().multiply(child.matrix))
      }
      visit(frame, new THREE.Matrix4())
    }
    unionInto(box.makeEmpty(), headG, [])
    const size = box.getSize(new THREE.Vector3())
    box.getCenter(clearanceScratch.head)
    clearanceScratch.headHalf = Math.max(size.x, size.y, size.z) / 2
    unionInto(clearanceScratch.trunk.makeEmpty(), upper, [...arms, headG])
    clearanceScratch.measured = true
  }
  /** The middle of the head's ball (`clearanceOf`) in the pose as it is, world space. */
  const headMiddle = (out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    if (!clearanceScratch.measured) measureClearance()
    return (rig.headG as unknown as THREE_NS.Object3D).localToWorld(out.copy(clearanceScratch.head))
  }
  const clearanceOf = (): BodyClearance => {
    if (!clearanceScratch.measured) measureClearance()
    const { at, turn, scale, trunk } = clearanceScratch
    const upper = rig.upper as unknown as THREE_NS.Object3D
    upper.updateWorldMatrix(true, false)
    upper.getWorldPosition(at)
    upper.getWorldQuaternion(turn).invert()
    // the head's middle, world, then in the chest's frame (position and turn only)
    const head = clearanceOut.spheres[0]!
    const centre = headMiddle(clearanceScratch.point).sub(at).applyQuaternion(turn)
    head.centre[0] = centre.x
    head.centre[1] = centre.y
    head.centre[2] = centre.z
    head.radius = clearanceScratch.headHalf * (rig.headG as unknown as THREE_NS.Object3D).getWorldScale(scale).y
    // the trunk: its box in the chest's own frame, scaled to metres; two rods as deep as it, their sides at its sides, their ends at its top and bottom
    upper.getWorldScale(scale)
    const s = scale.y
    const halfWidth = ((trunk.max.x - trunk.min.x) / 2) * s
    const radius = Math.min(halfWidth, ((trunk.max.z - trunk.min.z) / 2) * s)
    const middleX = ((trunk.max.x + trunk.min.x) / 2) * s
    const middleZ = ((trunk.max.z + trunk.min.z) / 2) * s
    const bottom = trunk.min.y * s + radius
    const top = Math.max(bottom, trunk.max.y * s - radius)
    for (let i = 0; i < 2; i++) {
      const rod = clearanceOut.capsules[i]!
      const x = middleX + (i === 0 ? -1 : 1) * (halfWidth - radius)
      rod.from[0] = x
      rod.from[1] = bottom
      rod.from[2] = middleZ
      rod.to[0] = x
      rod.to[1] = top
      rod.to[2] = middleZ
      rod.radius = radius
    }
    return clearanceOut
  }
  const trialChest = { at: new THREE.Vector3(), turn: new THREE.Quaternion() }
  const atTrial: CommitWeights = { turn: 0, step: 0 }
  /**
   * The body a trial reached on, kept for the next one while nothing it reads has changed (a blow's decision asks the arm hundreds of times at one moment of its clip): the moment asked
   * and the blow's commit, the clip as it runs, the live commit, the body's frames from its parent to each hand (place, turn, scale), and a count every call that changes the body
   * moves on (`poseEpoch`). Equal keys reach on the frames the last trial read (`ArmReach.trial` `reuse`), with the shoulders and the chest it read: the same answers.
   */
  let poseEpoch = 0
  const trialKey = { now: new Float64Array(0), last: new Float64Array(0), has: false, run: null as ClipRun | null, clip: null as PoseClip | null, ask: null as unknown }
  const trialKept = { eye: [0, 0, 0] as Vec3, head: [0, 0, 0] as Vec3, shoulders: { R: [0, 0, 0] as Vec3, L: [0, 0, 0] as Vec3 }, chest: { position: [0, 0, 0] as Vec3, quaternion: [0, 0, 0, 1] as [number, number, number, number] } }
  for (const side of ['R', 'L'] as const) {
    sockets[side].name = `hand_${side}`
    sockets[side].position.set(HAND_OFFSET.x, HAND_OFFSET.y, HAND_OFFSET.z)
    ;(armOf[side].el as unknown as THREE_NS.Object3D).add(sockets[side])
  }

  // Replace the single flattened sphere hand of the zombie builder on the player body with the articulated palm, four two-jointed fingers and thumb (`buildHand` of Retratos do Vale)
  const addMesh = (parent: THREE_NS.Object3D, geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE_NS.Mesh => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  // the closure of an index finger fully pulled on a trigger, as the grip of a held tool closes the others
  const TRIGGER_CURL = 1.22
  type ThirdPersonHand = { side: 1 | -1; hg: THREE_NS.Group; fingers: THREE_NS.Object3D[]; th: THREE_NS.Object3D | null }
  const hands: ThirdPersonHand[] = []
  rig.arms.forEach((arm) => {
    const el = arm.el as unknown as THREE_NS.Object3D
    const side: 1 | -1 = arm.s > 0 ? 1 : -1
    const oldHand = meshesOf(el).find((mesh) => Math.abs(mesh.position.y + 0.33) < 0.025)
    const handMaterial = (oldHand?.material as THREE_NS.Material | undefined) ?? new THREE.MeshLambertMaterial({ color: colors.skin })
    if (oldHand) {
      oldHand.geometry?.dispose()
      el.remove(oldHand)
    }
    const hg = new THREE.Group()
    hg.name = side > 0 ? 'hand_group_L' : 'hand_group_R'
    hg.position.set(0, -0.3, 0)
    el.add(hg)
    buildPalm({ THREE, add: addMesh, hg, handM: handMaterial })
    const built = buildHand({ THREE, add: addMesh, hg, handM: handMaterial, s: side, detailed: true })
    hands.push({ side, hg, fingers: built.fingers as THREE_NS.Object3D[], th: built.th as THREE_NS.Object3D | null })
  })
  // the hands the last `reach` asked for: only those hold a tool to seat
  const asked = { R: false, L: false }
  const reachHands = { R: hands.find((hand) => hand.side < 0)!.hg, L: hands.find((hand) => hand.side > 0)!.hg }
  const armReach = createArmReach(THREE, rig, reachHands)
  type HandStrikeKept = { weight: number; commitStep: number; commit: StrikeCommitShares | null }
  // the blow's commit (`HandTargets.strike`): the last one the hands were asked with, kept for the blow's clip, and its weights now
  const strikeCommit = createStrikeCommit(THREE, rig)
  const committed: { ask: { strike: HandStrikeKept; working: 'R' | 'L' } | null; weights: CommitWeights; live: boolean } = { ask: null, weights: { turn: 0, step: 0 }, live: false }
  const eyeUncommitted = new THREE.Vector3()
  const trialEye = new THREE.Vector3()
  /** The eye of the pose as it is, in the body's frame. */
  const eyeOfPose = (out: THREE_NS.Vector3): THREE_NS.Vector3 => root.worldToLocal(eyeSocket.getWorldPosition(out))
  /** `eye` (`eyeOfPose`) as the view has it: with a commit, only `EYE_FOLLOWS_COMMIT` of the way from the eye of the pose without it (`eyeUncommitted`); and the gait's bob eased. */
  const eyeWithCommit = (eye: THREE_NS.Vector3, live = true): void => {
    if (live) eye.lerp(eyeUncommitted, 1 - EYE_FOLLOWS_COMMIT)
    eye.y -= (1 - eyeBob) * bob
  }
  const phasesByClip = new Map<string, BlowPhases | null>()
  const keepStrike = (strike: HandStrike, working: 'R' | 'L'): void => {
    committed.ask ??= { strike: { weight: 0, commitStep: 0, commit: null }, working }
    committed.ask.working = working
    committed.ask.strike.weight = strike.weight
    committed.ask.strike.commitStep = strike.commitStep
    committed.ask.strike.commit = strike.commit ?? null
  }
  /** The commit of the blow the body is playing, at the clip's time (`commitWeightsInto`), over the pose `update` left. */
  const commitLive = (): void => {
    committed.live = false
    const ask = committed.ask
    if (!run || !ask?.strike.commit) {
      committed.ask = run ? committed.ask : null
      return
    }
    let phases = phasesByClip.get(run.clip.id)
    if (phases === undefined) phasesByClip.set(run.clip.id, (phases = phasesOf(run.clip)))
    if (!phases) return
    commitWeightsInto(phases, run.clip.duration, run.time, ask.strike.commit.followTurn, committed.weights)
    strikeCommit.apply(ask as StrikeCommitAsk, committed.weights)
    committed.live = true
  }
  const closeFingers = (hand: ThirdPersonHand, grip: number): void => {
    hand.fingers.forEach((finger, j) => {
      finger.rotation.z = -hand.side * grip * (j % 2 ? 1.1 : 0.9)
    })
    if (hand.th) hand.th.rotation.z = -hand.side * (0.32 + grip * 0.25)
  }
  const setHandGrip = (hand: ThirdPersonHand, grip: number, wristX = 0): void => {
    closeFingers(hand, grip)
    hand.hg.rotation.x = wristX
  }

  /** How far past its open turn a thumb may close round a thing it holds (radians): the grip's own 0.25 at a full closure leaves it standing off a bottle. */
  const THUMB_WRAP = 1.1
  /** How far it may open back off a broad thing lying in the palm (a block of cheese), of `THUMB_WRAP`: it lies on the thing's face beside the palm. */
  const THUMB_OPENS = 2
  const fingerWrap = createFingerWrap(THREE)
  const wrapOf = new Map<ThirdPersonHand, WrapHand>()
  const wrapHandOf = (hand: ThirdPersonHand): WrapHand => {
    const known = wrapOf.get(hand)
    if (known) return known
    const fingers: WrapFinger[] = [0, 1, 2, 3].map((f) => ({ joints: [hand.fingers[f * 2]!, hand.fingers[f * 2 + 1]!], rest: [0, 0], full: [-hand.side * FULL_GRIP * 0.9, -hand.side * FULL_GRIP * 1.1] }))
    if (hand.th) fingers.push({ joints: [hand.th], rest: [-hand.side * 0.32], full: [-hand.side * (0.32 + THUMB_WRAP)], opens: -THUMB_OPENS })
    const made = { hand: hand.hg, fingers }
    wrapOf.set(hand, made)
    return made
  }
  /** The closure `reach` asked of each hand this frame (`HandTargets.grip`), for `grasp`. */
  const askedGrip: { R: number | null; L: number | null } = { R: null, L: null }
  /** Whether `reach` hooked each hand on a bowstring this frame (`HandTargets.fingers.hook`, `fingersL.hook`): its fingers keep the hook, `grasp` closes them on nothing else. */
  const hooked: { R: boolean; L: boolean } = { R: false, L: false }
  /**
   * The turn about the vertical the last `reach` asked the body to stand side-on by (`HandTargets.sideOn`, radians: the supporting shoulder toward the aim), which the next `update`
   * gives the whole body, and the head's turn back to the aim on top of it, which that update takes off again before it poses the body.
   */
  const sideOn = { wanted: 0, head: 0 }
  /** The way of the shaft the support hand slides along (`HandTargets.slideL`, world), for its wrap; null on a hand that does not slide. */
  const askedSlide: { R: [number, number, number] | null; L: [number, number, number] | null } = { R: null, L: null }
  const slideWays = { R: [0, 0, 0] as [number, number, number], L: [0, 0, 0] as [number, number, number] }

  /** The closure `update` gave each hand this frame, which `reach` raises for a hand that holds something. */
  const gripNow = new Map<ThirdPersonHand, number>()
  /** One unit of `HandTargets.grip` in the closure of a hand (the armed hand's 1.22 is a full grip). */
  const FULL_GRIP = 1.22

  const eyeSocket = new THREE.Object3D()
  eyeSocket.name = 'eye'
  eyeSocket.position.set(BUILDER_EYE[0] + eyeOffset[0], BUILDER_EYE[1] + eyeOffset[1], BUILDER_EYE[2] + eyeOffset[2])
  ;(rig.headG as unknown as THREE_NS.Object3D).children[0]!.add(eyeSocket)
  const mouthSocket = new THREE.Object3D()
  mouthSocket.name = 'mouth'
  mouthSocket.position.set(BUILDER_MOUTH[0], BUILDER_MOUTH[1], BUILDER_MOUTH[2])
  ;(rig.headG as unknown as THREE_NS.Object3D).children[0]!.add(mouthSocket)
  // the neck closes the trunk's collar on a whole body and the hips its hem; the first-person view hides the neck and looks under a leaning trunk, so both are closed
  if (rig.neck) {
    const trunks: THREE_NS.Mesh[] = []
    for (const child of (rig.neck as unknown as THREE_NS.Object3D).parent?.children ?? []) if ((child as THREE_NS.Mesh).isMesh && (child as THREE_NS.Mesh).geometry.type === 'LatheGeometry') trunks.push(child as THREE_NS.Mesh)
    for (const trunk of trunks) closeTrunk(THREE, trunk)
  }
  // foam on the body goes in before the hiders and the eye clip take their drawables, so the head's foam is hidden from the eyes like the head
  const bodyFoam = createBodyFoam(THREE, {
    root,
    head: rig.headG as unknown as THREE_NS.Object3D,
    upper: rig.upper as unknown as THREE_NS.Object3D,
    forearm: rig.armL.el as unknown as THREE_NS.Object3D,
    handR: sockets.R,
    handL: sockets.L,
  })
  // the water caught in the cupped hands, on frames at the palms' middles as the reach reads the hands
  const handWater = createHandWater(THREE, {
    R: { hand: hands.find((hand) => hand.side < 0)!.hg, palm: palmFrameOf(THREE, 'R', ARM_REACH.palm) },
    L: { hand: hands.find((hand) => hand.side > 0)!.hg, palm: palmFrameOf(THREE, 'L', ARM_REACH.palm) },
  })
  const headHider = createHeadHider([rig.headG as unknown as THREE_NS.Object3D, ...(rig.neck ? [rig.neck as unknown as THREE_NS.Object3D] : [])])
  // the body's arms, from the shoulders: hidden from the eye when the view draws arms of its own (`AvatarViewOptions.arms`)
  const armsHider = createHeadHider(rig.arms.map((arm) => arm.g as unknown as THREE_NS.Object3D))
  // the pools join the hands only while there is water, after the hider took the arms: hidden from the eye with them all the same
  for (const pool of handWater.pools) armsHider.track(pool)
  const outfit = createOutfit(THREE, rig, root, { hiders: { head: headHider.track, arms: armsHider.track }, faceEye: BUILDER_EYE })
  // the whole body below the head: the upper body, the hips drawn on the figure itself and the legs, cut alike so they meet as one body for the eye
  const hips = (rig.fig as unknown as THREE_NS.Object3D).children.filter((child) => (child as THREE_NS.Mesh).isMesh)
  const eyeClip = createEyeClip(THREE, { roots: [rig.upper as unknown as THREE_NS.Object3D, ...hips, ...rig.legs.map((leg) => leg.g as unknown as THREE_NS.Object3D)], neck: rig.headG as unknown as THREE_NS.Object3D })
  const eyeLocal = new THREE.Vector3()
  const baseLocal = new THREE.Vector3() // the base of the neck in the body's frame, as `update` left it (`eyeWithin`)
  const bendAxisLocal = new THREE.Vector3(1, 0, 0) // the axis the neck bends about, in the body's frame
  const rootInverse = new THREE.Matrix4()
  const drawn = new THREE.Vector3()
  const hipLocal = new THREE.Vector3() // the joint the trunk turns on (the hips), in the body's frame, as `update` left it
  /** The eye with the neck's bend eased off by `ease` radians, in the body's frame. */
  const easedEye = (ease: number, out: THREE_NS.Vector3): THREE_NS.Vector3 => out.copy(eyeLocal).sub(baseLocal).applyAxisAngle(bendAxisLocal, -ease).add(baseLocal)
  const across = (point: THREE_NS.Vector3): number => Math.hypot(point.x, point.z)
  let bob = 0 // the vertical bob the gait adds to the hips target, taken off the eye by `1 - eyeBob`
  /** How far the drawn hips are from where the pose puts them, after the cascade (`posed`). */
  let hipLag = 0
  /** How far the drawn trunk's bow over a look down is from where the look puts it, radians (`posed`). */
  let bowLag = 0
  let hipWithoutBob: number | null = null // the hips' cascade run again on the target with no bob, so the bob left after smoothing can be told apart

  const legRestX = { L: rig.legL.g.position.x, R: rig.legR.g.position.x }
  /**
   * How far the hip joint stands off the cushion, measured on the drawn body: the thigh's thickness under its bone, the thigh turned forward as it sits.
   */
  const restingClearance = (): { sitClearance: number } => {
    const leg = rig.legR
    const thigh = leg.g as unknown as THREE_NS.Object3D
    const knee = leg.kn as unknown as THREE_NS.Object3D
    const saved = thigh.rotation.x
    thigh.rotation.x = SIT.thigh
    root.updateMatrixWorld(true)
    const joint = thigh.getWorldPosition(new THREE.Vector3()).y
    const under = new THREE.Box3()
    thigh.traverse((node) => {
      if (!(node as THREE_NS.Mesh).isMesh) return
      for (let up: THREE_NS.Object3D | null = node; up && up !== thigh; up = up.parent) if (up === knee) return
      under.expandByObject(node)
    })
    thigh.rotation.x = saved
    root.updateMatrixWorld(true)
    return { sitClearance: under.isEmpty() ? 0 : Math.max(0, joint - under.min.y) }
  }
  /** Measured once with the body upright: trunk pivot height, leg segments, shoulder height and arm reach to the palm (Spec 012 R3). */
  const rigMeasures = (() => {
    const upper = rig.upper as unknown as THREE_NS.Object3D
    const thigh = rig.legR.g as unknown as THREE_NS.Object3D
    const shin = rig.legR.kn as unknown as THREE_NS.Object3D
    const shoulder = armOf.R.g as unknown as THREE_NS.Object3D
    const elbow = armOf.R.el as unknown as THREE_NS.Object3D
    const rightHand = hands.find((hand) => hand.side < 0)!.hg
    root.updateMatrixWorld(true)
    const hipHeight = upper.getWorldPosition(new THREE.Vector3()).y
    const hipY = thigh.getWorldPosition(new THREE.Vector3()).y
    const kneeY = shin.getWorldPosition(new THREE.Vector3()).y
    const shoulderPos = shoulder.getWorldPosition(new THREE.Vector3())
    const elbowPos = elbow.getWorldPosition(new THREE.Vector3())
    const palmPos = rightHand.localToWorld(new THREE.Vector3(0, -0.042, 0))
    return {
      hipHeight,
      eyeHeight: eyeSocket.getWorldPosition(new THREE.Vector3()).y,
      ...restingClearance(),
      hipBelowTrunk: hipHeight - hipY,
      thigh: hipY - kneeY,
      shin: kneeY - new THREE.Box3().setFromObject(shin).min.y,
      doorShoulder: shoulderPos.y,
      doorArm: shoulderPos.distanceTo(elbowPos) + elbowPos.distanceTo(palmPos),
    }
  })()
  const hipHeight = rigMeasures.hipHeight
  const bendAxis = new THREE.Vector3(1, 0, 0)
  /** Turns the head and the neck by `angle` about the base of the neck (positive bends forward); the next call with `-angle` takes it back off. */
  const bendNeck = (angle: number): void => {
    if (!neckBend || angle === 0) return
    for (const part of [neckBend.head, neckBend.neck]) {
      part.position.sub(neckBend.base).applyAxisAngle(bendAxis, angle).add(neckBend.base)
      part.rotation.x += angle
    }
  }
  // the neck bends at its base, where it meets the trunk (the cervical spine): the head and the neck turn about it, in the frame they both hang from
  const neckBend = (() => {
    const neck = rig.neck as unknown as THREE_NS.Mesh | undefined
    const head = rig.headG as unknown as THREE_NS.Object3D
    if (!neck || !neck.parent || neck.parent !== head.parent) return null
    neck.geometry.computeBoundingBox()
    const base = neck.parent.worldToLocal(neck.localToWorld(new THREE.Vector3(0, neck.geometry.boundingBox!.min.y, 0)))
    return { base, neck, head, frame: neck.parent }
  })()
  const legLengths = rigMeasures
  const legSide = (side: 'L' | 'R'): number => (side === 'R' ? 1 : -1) // the shader's `legS`: +1 for the leg at -x (the right)
  let cycles = 0 // the game's `player.ph`: gait cycles
  let nod = 0 // radians the head is bent forward on top of the pose to look down (`neckBendFor`)
  let bow = 0 // radians the trunk bows forward on top of the pose to look down (`trunkBowFor`)
  let time = 0
  let fall = 0
  let run: ClipRun | null = null
  const liveRun = (): ClipRun | null => run
  // the run `play` would start now, for a trial of a blow whose clip the body does not play yet (`HandStrike.clip`): one scratch, written in place
  const planned: ClipRun = { clip: null as unknown as PoseClip, time: 0, weight: 0, target: 1, blend: 0 }
  const plannedRun = (clip: PoseClip): ClipRun => {
    planned.clip = clip
    planned.time = 0
    planned.weight = run?.weight ?? 0
    planned.target = 1
    planned.blend = blendDefault
    return planned
  }
  const listeners = new Set<(event: AvatarEvent) => void>()

  const emit = (event: AvatarEvent, onEvent?: (event: AvatarEvent) => void): void => {
    onEvent?.(event)
    for (const listener of listeners) listener(event)
  }

  const readPose = (): Record<string, number> => ({
    lean: rig.upper.rotation.x,
    twist: rig.upper.rotation.y,
    side: rig.upper.rotation.z,
    drop: rig.fig.position.y - rig.dropBase,
    headX: rig.headG.rotation.x,
    headY: rig.headG.rotation.y,
    headZ: rig.headG.rotation.z,
    armL: rig.armL.g.rotation.x,
    armR: rig.armR.g.rotation.x,
    elbL: rig.armL.el.rotation.x,
    elbR: rig.armR.el.rotation.x,
    armLz: rig.armL.g.rotation.z,
    armRz: rig.armR.g.rotation.z,
    legR: rig.legR.g.rotation.x,
    legL: rig.legL.g.rotation.x,
    kneeR: rig.legR.kn.rotation.x,
    kneeL: rig.legL.kn.rotation.x,
  })

  /** Arms and legs of the armed human (`:45`, `:47`, `:53`): both hands on the weapon, the arms follow the aim. */
  const armed = (pitch: number, gait: number, hip: number): PoseTargets => {
    const aim = clamp((pitch + 1) / 3, 0, 0.99) * 3 - 1 // `(playerArmCode() - 2) * 3 - 1`
    const shoulder = AIMED.shoulder + aim * AIMED.perAim + AIMED.swing * Math.sin(cycles * TWO_PI) * gait
    for (const side of ['L', 'R'] as const) {
      const leg = side === 'L' ? rig.legL : rig.legR
      const x = legRestX[side]
      leg.g.rotation.y = hip
      leg.g.position.x = x * Math.cos(hip)
      leg.g.position.z = -x * Math.sin(hip)
    }
    // the left arm is the support hand (+x), the right the weapon hand (-x)
    return { armL: shoulder, armR: shoulder, armLz: AIMED.zLeft, armRz: AIMED.zRight, elbL: AIMED.elbowLeft, elbR: AIMED.elbowRight }
  }

  /** The stretched arms of `shove_two_hands` (attack clips) held on the piece, the body leaning into it; straining, the legs brace and the arms shake. */
  const pushingPose = (push: NonNullable<AvatarUpdate['push']>): PoseTargets => {
    const on = push.phase === 'grip' ? Math.min(1, push.progress * 2.2) : 1
    const strain = push.phase === 'strain' ? 1 : 0
    const shake = strain * Math.sin(time * 40) * 0.025
    const raise = -1.5 * on
    const elbow = -0.9 + 0.72 * (push.phase === 'grip' ? push.progress : 1) + strain * 0.12
    return {
      lean: (0.2 + 0.2 * strain) * on,
      headX: (0.05 + 0.08 * strain) * on,
      armL: raise + shake,
      armR: raise - shake,
      armLz: -0.08 * on,
      armRz: 0.08 * on,
      elbL: elbow,
      elbR: elbow,
      ...(strain ? { legR: -0.5, legL: 0.4, kneeR: 0.55, kneeL: 0.08, drop: -0.05 } : {}),
    }
  }

  /**
   * The right arm on a handle: raised toward the hand's height, the elbow bending as the leaf comes toward the body (pulled) or straightening as it goes away (pushed),
   * shaking on a locked one; the body leans back pulling and into it pushing, and bends to a low handle.
   */
  const doorPose = (door: NonNullable<AvatarUpdate['door']>): PoseTargets => {
    const { phase, progress } = door
    const on = phase === 'reach' ? progress : phase === 'release' ? 1 - progress : 1
    const swing = phase === 'swing' ? progress : phase === 'push' ? 0.7 + 0.3 * progress : phase === 'release' ? 1 : 0
    const shake = phase === 'rattle' ? Math.sin(time * 55) * 0.06 * (1 - progress) : 0
    // Shoulder height and arm reach measured from this person's rig (Spec 012 R3).
    const drop = clamp((rigMeasures.doorShoulder - door.height) / rigMeasures.doorArm, -0.9, 1)
    const low = clamp((hipHeight * 0.85 - door.height) / (rigMeasures.doorArm * 0.8), 0, 1)
    const raise = -Math.acos(clamp(drop, -1, 1)) * on - 0.35 * low * on
    const elbow = door.pull ? -0.35 - 0.75 * swing : -0.95 + 0.75 * swing
    return {
      armL: raise + shake,
      armLz: REST_ARM_Z * (1 - on) + 0.05 * on,
      elbL: -0.12 + (elbow + 0.12) * on,
      armRz: -REST_ARM_Z,
      elbR: -0.12,
      lean: ((door.pull ? -0.06 : 0.1) * swing + 0.35 * low) * on,
      headX: 0.06 * on + 0.2 * low * on,
    }
  }

  /** Both hands up on the top of the head, rubbing side to side with the item's sway (shampoo): the hands rise as the item goes above the eye. */
  const scalpPose = (position: readonly [number, number, number]): PoseTargets => {
    const raise = clamp((position[1] + 0.2) / 0.3, 0, 1)
    const rub = clamp(position[0] / 0.05, -1, 1) * raise
    return {
      armR: -0.45 + (SCALP.arm + 0.45) * raise,
      armRz: 0.22 + (SCALP.armZ - 0.22) * raise + 0.1 * rub,
      elbR: -1.05 + (SCALP.elbow + 1.05) * raise,
      armL: SCALP.arm * raise,
      armLz: REST_ARM_Z + (-SCALP.armZ - REST_ARM_Z) * raise + 0.1 * rub,
      elbL: -0.12 + (SCALP.elbow + 0.12) * raise,
      headX: 0.12 * raise,
    }
  }

  /**
   * Soap in the shower, by where the item is: rubbed between the hands before the belly, then on the other forearm held out across the front (item to the left),
   * then on the chest and down the belly. The pose eases in from the carry as the item leaves the hand's rest.
   */
  const soapingPose = (position: readonly [number, number, number]): PoseTargets => {
    const into = clamp((0.22 - position[0]) / 0.2, 0, 1)
    const arm = clamp((-0.12 - position[0]) / 0.08, 0, 1)
    const torso = clamp((-0.26 - position[1]) / 0.06, 0, 1) * (1 - arm)
    const low = clamp((-0.32 - position[1]) / 0.18, 0, 1)
    const front = mixArms(SOAPING.hands, SOAPING.forearm, arm)
    const washed = mixArms(front, mixArms(SOAPING.chest, SOAPING.belly, low), torso)
    const pose = mixArms(SOAPING.rest, washed, into)
    return { ...pose, headX: 0.25 * into }
  }

  /**
   * Climbing a ladder (`AvatarUpdate.climb`): each rung one leg lifts with the knee bent to the next rung while the other straightens on the one it stands on, the
   * arms reach up before the body to the rails, and the trunk leans out over the feet; eased in over the first tenth and out over the last.
   */
  const climbPose = (climb: AvatarClimbPose): PoseTargets => {
    const on = clamp(Math.min(climb.progress * 10, (1 - climb.progress) * 10), 0, 1)
    // one step a rung: the left leg up on even rungs, the right on odd ones
    const phase = climb.stride * Math.PI
    const left = Math.max(0, Math.sin(phase)) * on
    const right = Math.max(0, -Math.sin(phase)) * on
    return {
      armL: CLIMB.arm * on,
      armR: CLIMB.arm * on,
      armLz: REST_ARM_Z * (1 - on),
      armRz: -REST_ARM_Z * (1 - on),
      elbL: -0.12 + (CLIMB.elbow + 0.12) * on,
      elbR: -0.12 + (CLIMB.elbow + 0.12) * on,
      legL: -CLIMB.hip * left,
      legR: -CLIMB.hip * right,
      kneeL: CLIMB.knee * left,
      kneeR: CLIMB.knee * right,
      lean: CLIMB.lean * on,
      headX: -0.15 * on,
    }
  }

  /** Swimming (`AvatarUpdate.swim`): a crawl at speed, each arm from the hip over the head and back in turn with the other, a flutter kick; floating still, the arms scull out to the sides. */
  const swimPose = (swim: AvatarSwimPose): PoseTargets => {
    const moving = clamp(swim.moving, 0, 1)
    const phase = swim.stroke * TWO_PI
    const crawl = (offset: number): number => -Math.PI / 2 - (Math.PI / 2) * Math.cos(phase + offset)
    const kick = SWIM.kick * Math.sin(phase * 2) * moving
    return {
      armL: crawl(0) * moving + SWIM.scullArm * (1 - moving),
      armR: crawl(Math.PI) * moving + SWIM.scullArm * (1 - moving),
      armLz: REST_ARM_Z + (SWIM.scullZ - REST_ARM_Z) * (1 - moving),
      armRz: -REST_ARM_Z - (SWIM.scullZ - REST_ARM_Z) * (1 - moving),
      elbL: SWIM.elbow,
      elbR: SWIM.elbow,
      legL: kick - (SWIM.treadKnee / 2) * (1 - moving),
      legR: -kick - (SWIM.treadKnee / 2) * (1 - moving),
      kneeL: SWIM.treadKnee * (1 - moving) + Math.max(0, kick),
      kneeR: SWIM.treadKnee * (1 - moving) + Math.max(0, -kick),
      lean: 0,
      headX: SWIM.head * moving,
    }
  }

  /** The body in the water pitched face down about its eyes, which stay where they stand (the view is theirs): upright floating still, near flat at a crawl. */
  const swimBody = (moving: number): void => {
    tilt.rotation.set(SWIM.tread + (SWIM.prone - SWIM.tread) * clamp(moving, 0, 1), 0, 0, 'XYZ')
    const eye = new THREE.Vector3(0, rigMeasures.eyeHeight, 0)
    tilt.position.copy(eye).sub(eye.clone().applyEuler(tilt.rotation))
  }

  /** A fixture used standing (`AvatarUpdate.fixture`): eased in over the first fifth and out over the last tenth of its length. */
  const fixturePose = (fixture: AvatarFixturePose): PoseTargets => {
    const on = clamp(Math.min(fixture.progress * 5, (1 - fixture.progress) * 10), 0, 1)
    if (fixture.pose === 'relieve_stand') {
      return {
        armL: RELIEVE.arm * on,
        armR: RELIEVE.arm * on,
        armLz: REST_ARM_Z + (RELIEVE.armZ - REST_ARM_Z) * on,
        armRz: -REST_ARM_Z - (RELIEVE.armZ - REST_ARM_Z) * on,
        elbL: -0.12 + (RELIEVE.elbow + 0.12) * on,
        elbR: -0.12 + (RELIEVE.elbow + 0.12) * on,
        headX: RELIEVE.head * on,
        lean: RELIEVE.lean * on,
      }
    }
    const stroke = Math.sin((fixture.time / PLUNGE_STROKE_SECONDS) * TWO_PI) * on
    const arm = (PLUNGE.arm + PLUNGE.armStroke * stroke) * on
    const elbow = -0.12 + (PLUNGE.elbow + 0.12 + PLUNGE.elbowStroke * stroke) * on
    const knee = (PLUNGE.knee + PLUNGE.kneeStroke * stroke) * on
    return {
      armL: arm,
      armR: arm,
      armLz: REST_ARM_Z + (PLUNGE.armZ - REST_ARM_Z) * on,
      armRz: -REST_ARM_Z - (PLUNGE.armZ - REST_ARM_Z) * on,
      elbL: elbow,
      elbR: elbow,
      lean: (PLUNGE.lean + PLUNGE.leanStroke * stroke) * on,
      headX: PLUNGE.head * on,
      legR: -knee / 2,
      legL: -knee / 2,
      kneeR: knee,
      kneeL: knee,
      drop: PLUNGE.drop * on - 0.03 * stroke,
    }
  }

  /** Right-hand carry and item-use poses in third person (`armR` is the puppet's right arm at `-x`, `armL` the left arm at `+x`). */
  const holdingPose = (gait: number, itemUse?: AvatarItemUsePose | null): PoseTargets => {
    const bob = Math.sin(cycles * TWO_PI) * 0.05 * gait
    if (!itemUse) {
      return { armR: -0.45 + bob, armRz: 0.22, elbR: -1.05 }
    }
    const { id, position, rotation } = itemUse
    const body = itemUse.body ?? (MOUTH_USES.has(id) ? 'mouth' : undefined)
    if (body === 'two_hands') {
      // both hands together before the belly, the other hand meeting the one that holds the item, and rubbing side to side with it
      const reach = clamp((0.22 - position[0]) / 0.2, 0, 1)
      const rub = clamp(position[0] / 0.08, -1, 1)
      return {
        armR: -0.45 - 0.55 * reach,
        armRz: 0.22 + 0.32 * reach + 0.08 * rub,
        elbR: -1.05 - 0.45 * reach,
        armL: -0.95 * reach,
        armLz: -0.42 * reach + 0.08 * rub,
        elbL: -1.45 * reach,
        headX: 0.22 * reach,
      }
    }
    if (body === 'scalp') return scalpPose(position)
    if (body === 'body') return soapingPose(position)
    if (body === 'mouth') {
      const raise = clamp((position[1] + 0.2) / 0.22, 0, 1)
      const tilt = clamp(Math.abs(rotation[0]) / 1.22, 0, 1.15)
      return {
        armR: -0.45 - 0.95 * raise - 0.22 * tilt,
        armRz: 0.22 + 0.44 * raise,
        elbR: -1.05 - 0.85 * raise + 0.12 * tilt,
        headX: -0.26 * tilt,
      }
    }
    if (body === 'reach') {
      // the arm carried out ahead at chest height, the elbow straightening as the item goes farther from the eye
      const out = clamp((-position[2] - 0.4) / 0.2, 0, 1)
      return { armR: -0.45 - 1.0 * out, armRz: 0.22 + 0.12 * out, elbR: -1.05 + 0.85 * out }
    }
    if (body === 'hand' && position[1] < -0.3) {
      // the arm lowered to the foot (a shoe pulled on), the trunk bent over it
      const low = clamp((-0.3 - position[1]) / 0.5, 0, 1)
      return { armR: -0.45 * (1 - low) + 0.1 * low, armRz: 0.22 * (1 - low), elbR: -1.05 * (1 - low), lean: 0.5 * low, headX: 0.3 * low }
    }
    if (id === 'open' || id === 'close' || itemUse.gripL !== undefined) {
      const reach = clamp((0.22 - position[0]) / 0.12, 0, 1)
      return {
        armR: -0.45 - 0.35 * reach,
        armRz: 0.22 + 0.28 * reach,
        elbR: -1.05 - 0.25 * reach,
        armL: -0.78 * reach,
        armLz: -0.48 * reach,
        elbL: -1.25 * reach,
      }
    }
    // pour, pour_out, tilt
    const raise = clamp((position[1] + 0.2) / 0.25, 0, 1)
    const tilt = clamp(Math.abs(rotation[0]) / 1.75, 0, 1.2)
    const ext = Math.max(raise, tilt * 0.75)
    return {
      armR: -0.45 - 0.48 * ext,
      armRz: 0.22 + 0.08 * ext,
      elbR: -1.05 + 0.38 * ext,
    }
  }
  const resetLegYaw = (): void => {
    for (const side of ['L', 'R'] as const) {
      const leg = side === 'L' ? rig.legL : rig.legR
      leg.g.rotation.y = 0
      leg.g.position.x = legRestX[side]
      leg.g.position.z = 0
    }
  }

  /** Running gait: forward torso lean, pronounced body drop, higher knee lift and bent-elbow arm pumping. */
  const runningPose = (gait: number, busyHands = false): PoseTargets => {
    const ph = cycles * TWO_PI
    const sine = Math.sin(ph)
    const cosine = Math.cos(ph)
    const legR = sine * 0.65 * gait
    const legL = -sine * 0.65 * gait
    const kneeR = Math.max(0, -cosine) * 1.15 * gait
    const kneeL = Math.max(0, cosine) * 1.15 * gait
    const targets: PoseTargets = {
      lean: RUN_LEAN * Math.min(1, gait),
      drop: Math.abs(cosine) * RUN_BOB * gait,
      legR,
      legL,
      kneeR,
      kneeL,
    }
    if (!busyHands) {
      targets.armL = -0.32 - sine * 0.65 * gait
      targets.armR = -0.32 + sine * 0.65 * gait
      targets.elbL = -1.25 + Math.max(0, sine) * 0.3 * gait
      targets.elbR = -1.25 + Math.max(0, -sine) * 0.3 * gait
      targets.armLz = 0.22
      targets.armRz = -0.22
    }
    return targets
  }

  const crouchPose = (gait: number): PoseTargets => {
    const swing = (side: 'L' | 'R'): number => {
      const legS = legSide(side)
      return CROUCH.thigh - Math.sin(cycles * TWO_PI) * legS * CROUCH.thighWalk * gait
    }
    return {
      legR: swing('R'),
      legL: swing('L'),
      kneeR: CROUCH.shin,
      kneeL: CROUCH.shin,
      lean: WALK_LEAN * gait + CROUCH.lean,
      drop: (Math.abs(Math.sin(cycles * TWO_PI)) * WALK_BOB * gait + CROUCH.drop) * heightScale,
    }
  }

  /**
   * The feet of a reach: up on the toes by `rise` metres (a hand reaching above the head: the body goes up, each shoe tips toe down, the heel off the floor) or flat on the
   * floor in a squat `squat` deep (the shin leans back over the foot, so the shoe turns back by as much and stays flat).
   */
  // the squat and the rise last drawn by their driver (`carryPaced`); null while a pose over them had the parts
  let pacedSquat: number | null = null
  let pacedRise: number | null = null
  /** How much a paced part moves when the squat goes from `from` to `to` (`squatPose`, its parts linear in the depth but the drop of the hips). */
  const squatStep = (part: PacedPart, from: number, to: number): number => {
    const { legL, legR } = rig
    const step = to - from
    if (part === 'drop') return -(squatHipDrop(to) - squatHipDrop(from)) * heightScale
    if (part === 'lean') return BODY_SQUAT.lean * step
    if (part === 'legR' || part === 'legL') return -((part === 'legR' ? legR : legL).base + BODY_SQUAT.thigh) * step
    return (2 * BODY_SQUAT.thigh - (part === 'kneeR' ? legR : legL).kBase) * step
  }
  /** Carries what the squat's and the rise's driver moved since the last frame through the cascade (`RigAnimator.carry`), and through the hips' bob-free twin. */
  const carryPaced = (squat: number | null, rise: number | null): void => {
    let drop = rise !== null && pacedRise !== null ? (rise - pacedRise) * heightScale : 0
    if (squat !== null && pacedSquat !== null && squat !== pacedSquat) {
      for (const part of PACED_BY_POSTURE) {
        if (part === 'drop') drop += squatStep(part, pacedSquat, squat)
        else animator.carry(rig, part, squatStep(part, pacedSquat, squat))
      }
    }
    if (drop) {
      animator.carry(rig, 'drop', drop)
      if (hipWithoutBob !== null) hipWithoutBob += drop
    }
    pacedSquat = squat
    pacedRise = rise
  }

  const placeFeet = (rise: number, squat: number): void => {
    const share = Math.min(1, Math.max(0, rise / TIPTOE_RISE))
    rig.fig.position.y += rise * heightScale
    const tip = TIPTOE_SHOE * share - BODY_SQUAT.thigh * squat
    const cos = Math.cos(tip)
    const sin = Math.sin(tip)
    // about the ankle, not the shoe's middle: the foot stays on the end of the shin
    for (let index = 0; index < shoes.length; index++) {
      const shoe = shoes[index]!
      const [y, z] = shoeFromAnkle[index]!
      shoe.rotation.x = tip
      shoe.position.y = SHOE_ANKLE[1] + y * cos - z * sin
      shoe.position.z = SHOE_ANKLE[2] + y * sin + z * cos
    }
  }

  /** The squat of a hand reaching low, `depth` deep (`BODY_SQUAT` of game-contracts, the geometry the reach plans with): thighs forward, knees bent twice as far, the trunk over them. */
  const squatPose = (depth: number): PoseTargets => {
    const { legL, legR } = rig
    const thigh = BODY_SQUAT.thigh * depth
    return {
      legR: legR.base * (1 - depth) - thigh,
      legL: legL.base * (1 - depth) - thigh,
      kneeR: legR.kBase * (1 - depth) + 2 * thigh,
      kneeL: legL.kBase * (1 - depth) + 2 * thigh,
      lean: BODY_SQUAT.lean * depth,
      drop: -squatHipDrop(depth) * heightScale,
    }
  }
  /** The free arms of a squat `depth` deep: forward over the knees, bent, off the floor. */
  const squatArms = (depth: number): PoseTargets => ({ armL: SQUAT_ARMS.arm * depth, armR: SQUAT_ARMS.arm * depth, elbL: SQUAT_ARMS.elbow * depth, elbR: SQUAT_ARMS.elbow * depth })

  /** The knocked-down limbs (`:26-:31`, `:40-:43`, `:47`) with the stride at 1, as the game pushes it while down. */
  const downPose = (): PoseTargets => {
    const ph = cycles * TWO_PI
    const gait = 1
    const leg = (side: 'L' | 'R'): { hip: number; knee: number } => {
      const legS = legSide(side)
      const walkS = Math.sin(ph) * legS
      const bend = fract(cycles * 3) * legS > 0.3 ? fract(cycles * 3) * DOWN.shinBend : Math.max(0, Math.cos(ph + (legS > 0 ? 0 : Math.PI))) * DOWN.shinSwing * gait
      return { hip: -walkS * DOWN.thighWalk * gait, knee: bend }
    }
    const arm = (which: 'L' | 'R'): { shoulder: number; z: number; elbow: number } => {
      const side = which === 'L' ? 1 : -1 // the left arm is at +x
      const armS = Math.sin(ph) * (side > 0 ? 1 : -1)
      const shoulder = fract(cycles * 5) > 0.5 && side > 0 ? DOWN.armHigh : DOWN.armLow + DOWN.armWave * Math.sin(cycles * 5 + side)
      return { shoulder, z: side * (DOWN.armZ + DOWN.armZWave * Math.sin(cycles * 3)), elbow: -0.35 - Math.max(0, armS) * 0.4 * gait }
    }
    const [l, r] = [leg('R'), leg('L')]
    const [a0, a1] = [arm('L'), arm('R')]
    return {
      legR: l.hip,
      kneeR: l.knee,
      legL: r.hip,
      kneeL: r.knee,
      armL: a0.shoulder,
      armLz: a0.z,
      elbL: a0.elbow,
      armR: a1.shoulder,
      armRz: a1.z,
      elbR: a1.elbow,
      lean: WALK_LEAN * gait,
      drop: Math.abs(Math.sin(ph)) * WALK_BOB * gait,
    }
  }

  /** The hip joint over a cushion `surface` metres above the feet; the knee opens until the sole reaches the floor: a low seat sends the shins forward, a high one lets them hang straight down. */
  const sitPose = (surface: number, recline = 0): PoseTargets => {
    const hip = surface + legLengths.sitClearance
    const knee = hip - legLengths.hipBelowTrunk - legLengths.thigh * Math.cos(SIT.thigh)
    const shinFromVertical = Math.acos(clamp(knee / legLengths.shin, 0, 1))
    const bend = -SIT.thigh - shinFromVertical
    return {
    legR: SIT.thigh,
    legL: SIT.thigh,
    kneeR: bend,
    kneeL: bend,
    lean: SIT.lean - recline,
    drop: hip - hipHeight,
    armL: SIT.arm,
    armR: SIT.arm,
    armLz: SIT.armZ,
    armRz: -SIT.armZ,
    elbL: SIT.elbow,
    elbR: SIT.elbow,
    }
  }
  const liePose = (): PoseTargets => ({ legR: 0, legL: 0, kneeR: LIE.knee, kneeL: LIE.knee, lean: 0, drop: 0, armL: 0, armR: 0, armLz: LIE.armZ, armRz: -LIE.armZ, elbL: LIE.elbow, elbR: LIE.elbow })
  /**
   * Lying face up, how far the trunk pivot stands off the mattress: the lie pose put on the drawn body once, at build (the body still at the origin), and the
   * lowest point of its back, the head and the heels included, measured behind the pivot.
   */
  const lieClearance = ((): number => {
    const saved = readPose()
    animator.setPose(rig, liePose())
    root.updateMatrixWorld(true)
    const back = new THREE.Box3().setFromObject(body)
    animator.setPose(rig, saved as PoseTargets)
    root.updateMatrixWorld(true)
    return back.isEmpty() ? 0 : Math.max(0, -back.min.z)
  })()
  /**
   * Face up on a mattress `surface` metres above the feet, `lay` of the way (0 still seated, 1 flat): a turn about the hip, head toward -z. The pivot is the hip where
   * the seated pose left it, and it goes down to the pelvis over the mattress as the body lies back.
   */
  const layBody = (surface: number, lay: number): void => {
    tilt.rotation.set((-Math.PI / 2) * lay, 0, 0, 'XYZ')
    const seated = surface + legLengths.sitClearance
    const flat = surface + lieClearance
    const drop = (seated - hipHeight) * (1 - lay)
    const pivot = new THREE.Vector3(0, hipHeight + drop, 0).applyEuler(tilt.rotation)
    tilt.position.set(0, seated + (flat - seated) * lay, 0).sub(pivot)
  }
  /** The pose of a seat `progress` of the way from the pose the body has now (on its feet) to the seated one; lying sits for the first half and lies back in the second. */
  const seatPose = (seat: NonNullable<AvatarUpdate['seat']>): { pose: PoseTargets; lay: number } => {
    const progress = clamp(seat.progress ?? 1, 0, 1)
    const sitting = sitPose(seat.surface, seat.recline)
    const lay = seat.pose === 'lie' ? clamp(progress * 2 - 1, 0, 1) : 0
    const toward = seat.pose === 'lie' ? blendPose(sitting, { ...liePose(), drop: 0 }, lay) : sitting
    if (seat.pose === 'lie' && lay > 0) return { pose: { ...toward, drop: (sitting.drop ?? 0) * (1 - lay) }, lay }
    const reach = seat.pose === 'lie' ? clamp(progress * 2, 0, 1) : progress
    return { pose: blendPose(STANDING_POSE, toward, reach), lay }
  }

  const placeBody = (progress: number, forward?: boolean): void => {
    // `:74`: the whole body turns about the hip (face down or face up by the phase) and the hip drops to the ground
    const fk = progress * progress * (3 - 2 * progress)
    // flip 0 turns the head to -z, behind the facing (on the back); 1 to +z (face down)
    const flip = forward === undefined ? (fract(cycles * 1.7) >= 0.5 ? 1 : 0) : forward ? 1 : 0
    tilt.rotation.set((-DOWN.tilt + flip * 2 * DOWN.tilt) * fk, 0, Math.sin(cycles * 7) * DOWN.roll * fk, 'XYZ')
    const hip = new THREE.Vector3(0, hipHeight, 0)
    const target = new THREE.Vector3(0, DOWN.hipY * heightScale, (-DOWN.hipZ + flip * DOWN.hipZFlip) * heightScale)
    const place = new THREE.Vector3(0, hipHeight * (1 - fk), 0).addScaledVector(target, fk)
    tilt.position.copy(place.sub(hip.applyEuler(tilt.rotation)))
  }

  const fireClipEvents = (r: ClipRun, from: number, to: number): void => {
    for (const event of clipEventsBetween(r.clip, from, to)) emit({ ...event, clip: r.clip.id }, r.onEvent)
  }

  const stepClip = (dt: number, down: boolean, crouch: boolean): void => {
    if (!run) return
    const r = run
    const from = r.time
    r.time += dt
    const { duration } = r.clip
    if (r.clip.loop && r.time > duration) {
      fireClipEvents(r, from, duration)
      r.time -= duration * Math.floor(r.time / duration)
      fireClipEvents(r, -1e-9, r.time)
    } else {
      fireClipEvents(r, from, Math.min(r.time, duration))
      if (r.time >= duration && !r.clip.loop) r.target = 0
    }
    r.weight = r.blend <= 0 ? r.target : clamp(r.weight + (r.target ? dt : -dt) / r.blend, 0, 1)
    if (r.target === 0 && r.weight <= 0) {
      run = null
      return
    }
    if (down) return
    // a crouched body keeps its legs bent under a punch or the guard: only a kick needs them
    const keepsCrouch = crouch && !r.clip.events?.some((event) => event.data?.kind === 'kick')
    const channels = r.clip.channels ?? 'full'
    const sampled = filterPoseChannels(filterPoseChannels(samplePoseClip(r.clip, Math.min(r.time, duration)), channels), keepsCrouch ? 'upper' : 'full')
    const current = readPose()
    const blended: Record<string, number> = {}
    for (const [name, value] of Object.entries(sampled)) if (name in current) blended[name] = current[name]! + (value - current[name]!) * r.weight
    animator.setPose(rig, blended as PoseTargets)
  }

  // the places a weapon is put away, read off the body at rest before it ever moves
  const slots = createBodySlots(THREE, rig, root, heightScale)

  // the objects a trial reads, from the chest up to the root and from each hand up to the chest (`trialKey`)
  const trialObjects: THREE_NS.Object3D[] = []
  const objectsOfTrial = (): THREE_NS.Object3D[] => {
    if (trialObjects.length) return trialObjects
    const chest = rig.upper as unknown as THREE_NS.Object3D
    for (let at: THREE_NS.Object3D | null = chest; at; at = at === root ? null : at.parent) trialObjects.push(at)
    for (const side of ['R', 'L'] as const) for (let at: THREE_NS.Object3D | null = reachHands[side] as unknown as THREE_NS.Object3D; at && at !== chest; at = at.parent) trialObjects.push(at)
    return trialObjects
  }
  /** Writes what a trial at `strike` reads of the body into `trialKey.now`; true when it is what the last trial read. An absent number is written as `ABSENT`. */
  const sameTrialKey = (strike: HandStrike | null | undefined, working: 'R' | 'L', tried: boolean, run: ClipRun | null): boolean => {
    const objects = objectsOfTrial()
    const size = 34 + objects.length * 10
    if (trialKey.now.length !== size) {
      trialKey.now = new Float64Array(size)
      trialKey.last = new Float64Array(size)
      trialKey.has = false
    }
    const key = trialKey.now
    let k = 0
    key[k++] = poseEpoch
    key[k++] = tried ? 1 : 0
    key[k++] = working === 'L' ? 1 : 0
    key[k++] = strike?.weight ?? ABSENT
    key[k++] = strike?.commitStep ?? ABSENT
    key[k++] = strike?.at ?? ABSENT
    const commit = strike?.commit
    key[k++] = commit ? commit.hipTurn : ABSENT
    key[k++] = commit ? commit.chestTurn : ABSENT
    key[k++] = commit ? commit.lean : ABSENT
    key[k++] = commit ? commit.followTurn : ABSENT
    key[k++] = fall
    key[k++] = run ? run.time : ABSENT
    key[k++] = run ? run.weight : ABSENT
    key[k++] = run ? run.target : ABSENT
    key[k++] = run ? run.blend : ABSENT
    key[k++] = committed.live ? 1 : 0
    key[k++] = committed.weights.turn
    key[k++] = committed.weights.step
    const parent = root.parent
    for (let i = 0; i < 16; i++) key[k++] = parent ? parent.matrixWorld.elements[i]! : ABSENT
    for (const at of objects) {
      key[k++] = at.position.x
      key[k++] = at.position.y
      key[k++] = at.position.z
      key[k++] = at.quaternion.x
      key[k++] = at.quaternion.y
      key[k++] = at.quaternion.z
      key[k++] = at.quaternion.w
      key[k++] = at.scale.x
      key[k++] = at.scale.y
      key[k++] = at.scale.z
    }
    let same = trialKey.has && trialKey.run === run && trialKey.clip === (run?.clip ?? null) && trialKey.ask === committed.ask
    for (let i = 0; same && i < size; i++) same = key[i] === trialKey.last[i]
    return same
  }
  /** Keeps the key `sameTrialKey` last wrote, for the trial that read the body. */
  const keepTrialKey = (run: ClipRun | null): void => {
    trialKey.last.set(trialKey.now)
    trialKey.has = true
    trialKey.run = run
    trialKey.clip = run?.clip ?? null
    trialKey.ask = committed.ask
  }

  const trialOnPose = (targets: HandTargets, view: ReachView | null | undefined, planned: PoseClip | null | undefined): TrialPoses | null => {
    const jointOf = (side: 'R' | 'L'): Vec3 => (armOf[side].g as unknown as THREE_NS.Object3D).getWorldPosition(trialJoint).toArray() as unknown as Vec3
    const strike = targets.strike
    // a blow whose clip the body does not play yet is tried as `play` would start it now (`HandStrike.clip`)
    const clip = strike?.clip ? (planned ?? clips.get(strike.clip) ?? null) : null
    const run = clip && clip !== liveRun()?.clip ? plannedRun(clip) : liveRun()
    if ((run && (run.clip.channels ?? 'full') !== 'body') || fall > 0) return null
    // a blow is tried on the body it will have at the moment asked (`HandStrike.at`; absent, its impact, committed by the weight asked), then put back as it is now
    const tried = !!strike?.commit && strike.weight > 0
    // the body as the last trial read it: reached on again, posed and put back not again
    if (sameTrialKey(strike, targets.working === 'L' ? 'L' : 'R', tried, run)) {
      const again = armReach.trial(targets, view, true)
      if (!again || !tried) return again
      return { ...again, shoulders: { R: [...trialKept.shoulders.R] as unknown as Vec3, L: [...trialKept.shoulders.L] as unknown as Vec3 }, eye: [...trialKept.eye] as unknown as Vec3, head: [...trialKept.head] as unknown as Vec3, chest: { position: [...trialKept.chest.position] as unknown as Vec3, quaternion: [...trialKept.chest.quaternion] as [number, number, number, number] } }
    }
    // and on the clip's own pose at that moment: its trunk turns and bends between now and then too (read and put back once per blow, not per frame)
    if (tried) strikeCommit.restore()
    const phases = tried && run ? phasesOf(run.clip) : null
    // the head's bend to look down goes over the clip's pose, as `update` puts it: off while the poses are read and set
    const nodded = tried && phases && run ? nod : 0
    bendNeck(-nodded)
    const before = phases && run ? readPose() : null
    if (tried) {
      const at = strike.at ?? phases?.impact
      if (before && phases && run && at !== undefined) {
        const sampled = filterPoseChannels(samplePoseClip(run.clip, at), run.clip.channels ?? 'full')
        const blended: Record<string, number> = {}
        // the clip's weight as it will be then (`stepClip` takes it in by the clip's own time): a blow tried as it starts has its clip still coming in. It goes over the pose
        // under the clip, which the pose now holds with the clip in at its weight now
        const weight = run.blend <= 0 ? run.target : clamp(run.weight + ((run.target ? 1 : -1) * (at - run.time)) / run.blend, 0, 1)
        const now = run.weight > 0 && run.weight < 1 ? filterPoseChannels(samplePoseClip(run.clip, run.time), run.clip.channels ?? 'full') : null
        for (const [name, value] of Object.entries(sampled)) {
          if (!(name in before)) continue
          const under = now && name in now ? (before[name]! - now[name]! * run.weight) / (1 - run.weight) : before[name]!
          blended[name] = under + (value - under) * weight
        }
        animator.setPose(rig, blended as PoseTargets)
      }
      bendNeck(nodded)
      // the commit as the live blow has it then (`commitLive`), or the impact's at the weight asked
      if (strike.at !== undefined && phases && run && strike.commit) commitWeightsInto(phases, run.clip.duration, strike.at, strike.commit.followTurn, atTrial)
      else {
        atTrial.turn = strike.weight
        atTrial.step = strike.weight
      }
      eyeOfPose(eyeUncommitted)
      strikeCommit.apply({ strike, working: targets.working === 'L' ? 'L' : 'R' }, atTrial)
      eyeWithCommit(eyeOfPose(trialEye))
    }
    root.updateMatrixWorld(true)
    const trial = armReach.trial(targets, view)
    let poses: TrialPoses | null = trial
    if (tried && trial) {
      const chest = rig.upper as unknown as THREE_NS.Object3D
      chest.getWorldPosition(trialChest.at)
      chest.getWorldQuaternion(trialChest.turn)
      poses = {
        ...trial,
        shoulders: { R: jointOf('R'), L: jointOf('L') },
        eye: root.localToWorld(trialEye).toArray() as Vec3,
        head: headMiddle(trialJoint).toArray() as Vec3,
        chest: { position: [trialChest.at.x, trialChest.at.y, trialChest.at.z], quaternion: [trialChest.turn.x, trialChest.turn.y, trialChest.turn.z, trialChest.turn.w] },
      }
      for (const side of ['R', 'L'] as const) for (let i = 0; i < 3; i++) (trialKept.shoulders[side] as unknown as number[])[i] = poses.shoulders![side][i]!
      for (let i = 0; i < 3; i++) (trialKept.eye as unknown as number[])[i] = poses.eye![i]!
      for (let i = 0; i < 3; i++) (trialKept.head as unknown as number[])[i] = poses.head![i]!
      for (let i = 0; i < 3; i++) (trialKept.chest.position as unknown as number[])[i] = poses.chest!.position[i]!
      for (let i = 0; i < 4; i++) trialKept.chest.quaternion[i] = poses.chest!.quaternion[i]!
    }
    // a trial of the body alone (no hand asked) reads no arm: the next one has no frames of it to reach on again
    if (trial && (targets.R || targets.L)) keepTrialKey(run)
    else trialKey.has = false
    if (tried) {
      strikeCommit.restore()
      bendNeck(-nodded)
      if (before) animator.setPose(rig, before as PoseTargets)
      bendNeck(nodded)
      if (committed.live && committed.ask) strikeCommit.apply(committed.ask as StrikeCommitAsk, committed.weights)
      root.updateMatrixWorld(true)
    }
    return poses
  }

  // the body as `update` left it, kept at the first `reach` after the update: a trial or a read after that reach answers for it (`whileUpdated`)
  const updatedPose = createUpdatedPose(root, armReach)
  return {
    root,
    rig,
    heightMetres,
    sex: spec.fem === true ? 'female' : 'male',
    colors,
    three: THREE,
    get playing() {
      return run ? run.clip.id : null
    },
    update(dt, state = {}) {
      poseEpoch++
      updatedPose.updated()
      armReach.restore()
      shouldersReached = false
      strikeCommit.restore()
      bodyFoam.update(state.foam)
      rig.headG.rotation.y -= sideOn.head
      bendNeck(-nod)
      rig.upper.rotation.x -= bow
      const speed = state.speed ?? 0
      const moving = speed >= 0.05 // the game: `spd < 0.05 ? 0 : walkCad(spd)`
      const down = !!state.down
      const running = Boolean(state.running && moving && !down && !state.crouch)
      if (moving) cycles += dt * (running ? walkCadence(speed) * 1.3 : walkCadence(speed))
      const gait = Math.min(MAX_GAIT, walkGait(speed, heightScale))
      profile.arm = (running ? 0.55 : WALK_ARM) * gait
      profile.bob = (running ? RUN_BOB : WALK_BOB) * gait * heightScale
      time = cycles / (walkCadence(Math.max(speed, 0)) * (running ? 1.3 : 1))
      // the trunk's lean starts each update at rest: the gait writes no lean, so the lean of a pose left behind (a crouch, a seat) would stay on the standing body
      rig.upper.rotation.x = rig.leanBase
      animator.animate(body, time, { speed, height: heightScale })
      bob = rig.fig.position.y - rig.dropBase
      fall = fallSeconds <= 0 ? (down ? 1 : 0) : clamp(fall + (down ? dt : -dt) / fallSeconds, 0, 1)
      resetLegYaw()
      const seat = down ? null : (state.seat ?? null)
      if (down) {
        animator.setPose(rig, downPose())
        bob = rig.fig.position.y - rig.dropBase
      } else if (seat) {
        animator.setPose(rig, seatPose(seat).pose)
        bob = 0
      }
      else {
        if (running) {
          animator.setPose(rig, runningPose(gait, Boolean(state.armed || state.holding || state.itemUse)))
          bob = rig.fig.position.y - rig.dropBase
        }
        const squat = Math.min(1, Math.max(0, state.squat ?? 0))
        if (state.crouch) {
          animator.setPose(rig, crouchPose(gait))
          bob = rig.fig.position.y - rig.dropBase - CROUCH.drop * heightScale
        } else if (squat > 0) {
          animator.setPose(rig, squatPose(squat))
          bob = rig.fig.position.y - rig.dropBase + squatHipDrop(squat) * heightScale
        }
        if (state.swim) animator.setPose(rig, swimPose(state.swim))
        else if (state.climb) animator.setPose(rig, climbPose(state.climb))
        else if (state.fixture) animator.setPose(rig, fixturePose(state.fixture))
        else if (state.push) animator.setPose(rig, pushingPose(state.push))
        else if (state.door) animator.setPose(rig, doorPose(state.door))
        else if (state.armed) animator.setPose(rig, armed(state.pitch ?? 0, gait, state.hip ?? 0))
        else if (state.holding || state.itemUse) animator.setPose(rig, state.itemUse?.hand === 'L' ? mirrorArms(holdingPose(gait, state.itemUse)) : holdingPose(gait, state.itemUse))
        else if (!running) {
          animator.setPose(rig, {
            armLz: REST_ARM_Z,
            armRz: -REST_ARM_Z,
            elbL: -0.12,
            elbR: -0.12,
          })
        }
        // arms that work nothing do not hang through the floor in a deep squat
        if (squat > 0 && !state.climb && !state.fixture && !state.push && !state.door && !state.armed && !state.holding && !state.itemUse) animator.setPose(rig, squatArms(squat))
      }
      const lay = seat?.pose === 'lie' ? clamp((seat.progress ?? 1) * 2 - 1, 0, 1) : 0
      if (seat && lay > 0) layBody(seat.surface, lay)
      else if (state.swim && !down && !seat) swimBody(state.swim.moving)
      else placeBody(fall, state.fallForward)
      placeFeet(down || seat ? 0 : (state.rise ?? 0), down || seat || state.crouch ? 0 : Math.min(1, Math.max(0, state.squat ?? 0)))
      const clipDt = dt * (state.clipRate ?? 1)
      stepClip(clipDt, down, Boolean(state.crouch || seat))
      if (!down) commitLive()
      const cascadeDt = run && !run.clip.loop ? clipDt * clipCascade : dt
      const targetWithoutBob = rig.fig.position.y - bob
      // the squat and the rise were eased by their driver: carried through the cascade, not eased twice (`PACED_BY_POSTURE`); a pose over them (a climb, a door) is not theirs
      const posedOver = down || seat || state.crouch || state.climb || state.swim || state.fixture || state.push || state.door
      if (smooth) carryPaced(posedOver ? null : Math.min(1, Math.max(0, state.squat ?? 0)), down || seat ? null : (state.rise ?? 0))
      if (smooth) animator.cascade(rig, cascadeDt)
      // looking down the head bends forward on the neck, as a person's does to see their own body: on top of the pose, smoothed like the head, taken off again
      // at the start of the next update so the pose and its smoothing never carry it. Lying face up the face's level is the ceiling: a look toward the feet is that
      // far below it, and the head lifts off the bed, chin to chest, to see over the chest (the trunk lies on the bed and does not bow)
      const nodTarget = neckBend && !down ? neckBendFor((state.pitch ?? 0) + (Math.PI / 2) * lay) : 0
      nod = smooth ? stepCascade(nod, nodTarget, dt, 'head') : nodTarget
      bendNeck(nod)
      // side-on (an archer's stance): the whole body turns about the vertical through the hips, feet and all, and the head turns back to the aim, so the eyes look where they looked
      sideOn.head = down || seat ? 0 : -sideOn.wanted
      tilt.rotation.y = -sideOn.head
      rig.headG.rotation.y += sideOn.head
      const bowTarget = nodTarget > 0 && lay === 0 ? trunkBowFor(state.pitch ?? 0) * Math.max(0, 1 - rig.upper.rotation.x / BOW_POSE_LEAN) : 0
      bow = smooth && !state.pitchPaced ? stepCascade(bow, bowTarget, dt, 'head') : bowTarget
      bowLag = Math.abs(bowTarget - bow)
      rig.upper.rotation.x += bow
      hipWithoutBob = smooth && hipWithoutBob !== null ? stepCascade(hipWithoutBob, targetWithoutBob, cascadeDt, 'hip') : targetWithoutBob
      hipLag = Math.abs(targetWithoutBob - hipWithoutBob)
      bob = rig.fig.position.y - hipWithoutBob
      // the hands close for a punch and open for a shove, whatever the clip is called (a combo has a jab, a cross, a hook, an uppercut); a clip with no impact,
      // such as the fighting guard, closes them with a `grip` event
      const blow = run?.clip.events?.find((event) => (event.type === 'impact' || event.type === 'grip') && event.data?.kind)?.data?.kind
      const ph = cycles * TWO_PI
      hands.forEach((hand) => {
        const isRight = hand.side < 0
        const holdRight = isRight && (!!state.holding || (!!state.itemUse && state.itemUse.hand !== 'L'))
        const holdLeft = !isRight && (state.itemUse?.hand === 'L' || state.itemUse?.id === 'open' || state.itemUse?.id === 'close' || state.itemUse?.gripL !== undefined || state.itemUse?.body === 'two_hands')
        const grip =
          state.fixture?.pose === 'plunge'
            ? 1.22
            : !isRight && state.itemUse?.gripL !== undefined
            ? 1.22 * state.itemUse.gripL
            : blow === 'punch'
            ? 1.4
            : blow === 'shove'
              ? 0.15
              : state.armed || holdRight || holdLeft
                ? 1.22
                : running
                  ? 0.85
                  : 0.12
        const wristSwing = holdRight || state.armed || running ? 0 : -Math.min(1, gait) * Math.sin(ph - 0.6) * 0.12 * hand.side
        gripNow.set(hand, grip)
        setHandGrip(hand, grip, wristSwing)
      })
      root.updateMatrixWorld(true)
      eyeOfPose(eyeLocal)
      // the eye goes with the body's commit to a blow only by `EYE_FOLLOWS_COMMIT` (owner, 2026-12-08: the view follows the step a little, it does not lurch)
      if (committed.live && committed.ask) {
        strikeCommit.restore()
        root.updateMatrixWorld(true)
        eyeOfPose(eyeUncommitted)
        strikeCommit.apply(committed.ask as StrikeCommitAsk, committed.weights)
        root.updateMatrixWorld(true)
      }
      eyeWithCommit(eyeLocal, committed.live && committed.ask !== null)
      // what `eyeWithin` draws the eye back along: the base of the neck and the axis it bends about, in the body's frame
      if (neckBend) {
        root.worldToLocal(neckBend.frame.localToWorld(baseLocal.copy(neckBend.base))).y -= (1 - eyeBob) * bob
        bendAxisLocal.set(1, 0, 0).transformDirection(neckBend.frame.matrixWorld).transformDirection(rootInverse.copy(root.matrixWorld).invert())
      }
      root.worldToLocal((rig.upper as unknown as THREE_NS.Object3D).getWorldPosition(hipLocal))
    },
    eye(out = new THREE.Vector3()) {
      root.updateWorldMatrix(true, false)
      return root.localToWorld(out.copy(eyeLocal))
    },
    mouth(out = new THREE.Vector3()) {
      mouthSocket.updateWorldMatrix(true, false)
      return mouthSocket.getWorldPosition(out)
    },
    eyeWithin(ahead, out = new THREE.Vector3()) {
      root.updateWorldMatrix(true, false)
      if (across(eyeLocal) <= ahead) return root.localToWorld(out.copy(eyeLocal))
      const bent = neckBend ? nod : 0
      const straight = easedEye(bent, drawn)
      if (across(straight) <= ahead) {
        // part of the bend comes off: the least that brings the eye that close
        let low = 0
        let high = bent
        for (let i = 0; i < 24; i++) {
          const middle = (low + high) / 2
          if (across(easedEye(middle, drawn)) <= ahead) high = middle
          else low = middle
        }
        return root.localToWorld(easedEye(high, out))
      }
      // the neck straight, the back straightens: the eye turns back about the hips, keeping its height over the trunk, at most until it stands over them
      const lean = Math.atan2(straight.z - hipLocal.z, straight.y - hipLocal.y)
      const leanedBack = (angle: number, into: THREE_NS.Vector3): THREE_NS.Vector3 => into.copy(straight).sub(hipLocal).applyAxisAngle(bendAxisLocal, -angle).add(hipLocal)
      if (lean <= 0 || across(leanedBack(lean, out)) >= ahead) return root.localToWorld(leanedBack(Math.max(0, lean), out))
      let low = 0
      let high = lean
      for (let i = 0; i < 24; i++) {
        const middle = (low + high) / 2
        if (across(leanedBack(middle, out)) <= ahead) high = middle
        else low = middle
      }
      return root.localToWorld(leanedBack(high, out))
    },
    setView: (mode, camera, viewOptions) => {
      headHider.setView(mode, camera)
      eyeClip.setView(mode, camera)
      armsHider.setView(viewOptions?.arms ? mode : 'third', camera)
    },
    play(clip, playOptions = {}) {
      poseEpoch++
      const found = typeof clip === 'string' ? clips.get(clip) : clip
      if (!found) throw new Error(`Unknown pose clip: ${String(clip)}`)
      run = { clip: found, time: 0, weight: run?.weight ?? 0, target: 1, blend: playOptions.blend ?? blendDefault, ...(playOptions.onEvent ? { onEvent: playOptions.onEvent } : {}) }
      fireClipEvents(run, -1e-9, 0) // events at t = 0 fire on the first frame
      run.time = 0
    },
    stop() {
      poseEpoch++
      if (run) run.target = 0
    },
    hand: (side) => sockets[side],
    slot: (name) => slots[name],
    outfit,
    shoulder: (side) => (shouldersReached ? posedShoulder[side] : (armOf[side].g as unknown as THREE_NS.Object3D)),
    drawnShoulder: (side) => armOf[side].g as unknown as THREE_NS.Object3D,
    chest: () => rig.upper as unknown as THREE_NS.Object3D,
    armShell: (side) => armReach.shell(side, shells[side]),
    clearance: clearanceOf,
    reached: (side) => (asked[side] ? armReach.handPose(side) : null),
    posed: () => hipLag <= POSED_HIP && bowLag <= POSED_BOW,
    armLength: (side) => armReach.length(side),
    reachEnvelope(side, query) {
      const arm = armReach.envelope(side, query)
      return query?.strike ? { near: arm.near, far: arm.far, step: strikeCommit.stepRange() } : arm
    },
    trialReach(targets, view, planned) {
      const back = updatedPose.toUpdated()
      const poses = trialOnPose(targets, view, planned)
      if (back) updatedPose.backToReached()
      return poses
    },
    whileUpdated(read) {
      const back = updatedPose.toUpdated()
      try {
        return read()
      } finally {
        if (back) updatedPose.backToReached()
      }
    },
    reach(targets, view) {
      poseEpoch++
      updatedPose.reaching()
      if (targets?.strike && targets.strike.weight > 0) keepStrike(targets.strike, targets.working === 'L' ? 'L' : 'R')
      handWater.update(targets?.water)
      // side-on, the supporting hand's shoulder goes toward the aim: the left one (a turn of -pi/2 brings the body's +x round to its front) for a right-handed hold
      sideOn.wanted = (targets?.working === 'L' ? 1 : -1) * (Math.PI / 2) * Math.min(1, Math.max(0, targets?.sideOn ?? 0))
      asked.R = !!targets?.R
      asked.L = !!targets?.L
      askedGrip.R = targets?.R ? (targets.grip ?? 1) : null
      askedGrip.L = targets?.L ? (targets.gripL ?? targets.grip ?? 1) : null
      const slideSide = targets?.working === 'L' ? 'R' : 'L'
      askedSlide.R = null
      askedSlide.L = null
      if (targets?.slideL) {
        const way = slideWays[slideSide]
        for (let i = 0; i < 3; i++) way[i] = targets.slideL.to[i]! - targets.slideL.from[i]!
        askedSlide[slideSide] = way
      }
      // a clip that drives the arms (a punch) keeps them; one that leaves them (`body`: a shovel's dig) lets the hands stay on the tool
      if ((run && (run.clip.channels ?? 'full') !== 'body') || fall > 0) return
      root.updateMatrixWorld(true)
      // a second reach in the frame keeps the shoulders the first one found: they are the posed ones
      if (!shouldersReached) {
        ;(armOf.R.g as unknown as THREE_NS.Object3D).getWorldPosition(posedShoulder.R.position)
        ;(armOf.L.g as unknown as THREE_NS.Object3D).getWorldPosition(posedShoulder.L.position)
      }
      shouldersReached = true
      armReach.apply(targets, view)
      // a hand a tool asks for closes around it, whatever the tool is: a knife, a sword or a bar has no firearm pose to close the fingers for it
      for (const hand of hands) {
        const isRight = hand.side < 0
        const asked = isRight ? targets?.R : targets?.L
        const grip = isRight ? targets?.grip : (targets?.gripL ?? targets?.grip)
        if (!asked || grip === undefined) continue
        const wanted = FULL_GRIP * grip
        if (wanted > (gripNow.get(hand) ?? 0)) setHandGrip(hand, wanted, hand.hg.rotation.x)
      }
      // the index finger of a hand on a trigger curls by itself (`HandTargets.fingers` for the right hand, `fingersL` for the left), the other fingers keep the grip
      for (const hand of hands) {
        const curl = hand.side < 0 ? targets?.fingers?.index : targets?.fingersL?.index
        if (curl === undefined || !hand.fingers[1]) continue
        const k = TRIGGER_CURL * Math.min(1, Math.max(0, curl))
        hand.fingers[0]!.rotation.z = -hand.side * k * 0.9
        hand.fingers[1]!.rotation.z = -hand.side * k * 1.1
      }
      // a hand on a bowstring hooks it (`HAND_HOOK`, the left hand's the mirror image): the index, middle and ring fingers hooked, the little finger and the thumb closed out of the way
      hooked.R = !!targets?.R && targets.fingers?.hook === true
      hooked.L = !!targets?.L && targets.fingersL?.hook === true
      for (const hand of hands) {
        if (!hooked[hand.side < 0 ? 'R' : 'L'] || hand.fingers.length < 8) continue
        for (let finger = 0; finger < 3; finger++) {
          hand.fingers[finger * 2]!.rotation.z = -hand.side * HAND_HOOK.near
          hand.fingers[finger * 2 + 1]!.rotation.z = -hand.side * HAND_HOOK.far
        }
        hand.fingers[6]!.rotation.z = -hand.side * FULL_GRIP * 0.9
        hand.fingers[7]!.rotation.z = -hand.side * FULL_GRIP * 1.1
        if (hand.th) hand.th.rotation.z = -hand.side * (0.32 + THUMB_WRAP)
      }
    },
    grasp(side, held) {
      const grip = askedGrip[side]
      const hand = hands.find((each) => (each.side < 0 ? 'R' : 'L') === side)
      if (!held || grip === null || !hand || (run && (run.clip.channels ?? 'full') !== 'body') || fall > 0 || hooked[side]) return
      fingerWrap.wrap(wrapHandOf(hand), held, grip, askedSlide[side])
    },
    foam: () => bodyFoam.shown(),
    handWater: () => handWater.shown(),
    on(_type, listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    dispose() {
      run = null
      listeners.clear()
      bodyFoam.dispose()
      handWater.dispose()
      body.traverse((object) => {
        const mesh = object as THREE_NS.Mesh
        mesh.geometry?.dispose()
        const material = mesh.material as THREE_NS.Material | THREE_NS.Material[] | undefined
        if (Array.isArray(material)) material.forEach((m) => m.dispose())
        else material?.dispose()
      })
      root.removeFromParent()
    },
  }
}
