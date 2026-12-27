/**
 * A family blow drawn as its attack says (specs/golpe-na-mira-design.md §2.3, §2.4 rev. 3 and rev. 4, §2.6): where it lands is decided once as the blow starts (`decideStrike`),
 * with the hands' path solved in the chest's frame (`solveHandPath`) as the probe of whether the body lands it; the body's own trials at the strike's start, the impact and just
 * before it lend the chest the path rides then. At the impact the tool is the one the drawn arm holds there with its edge (a thrust: its point) going the family's way, and the
 * sweep's plane is that held tool's: nothing turns the tool after it. The table is built once; each frame the tool is the stroke carried by the chest as the body has it now (`HoldFrame.chest`), from the hold's
 * rest through the windup, the strike and the follow-through and back to it, nothing blended in the world. The impact point is kept in the chest's frame, so a body that walks
 * through its blow carries it. The working arm is a track of its own joints (`marchTrack`): the strike and the follow-through one sweep of them through the aimed point, the blade in the
 * plane its head goes in as the trunk turns (`strokeOver`, §13.12), the windup and the recovery swept round the body to and from it (`sweepOver`). Nothing is allocated per frame.
 */
import type * as THREE_NS from 'three'
import { DEFERRED_QUEUE_ID, HAND_FIST, HAND_STRIKE_TRACK_VERSION } from '@adatechnology/game-contracts'
import type { ArmBones, ArmShell, BlowPhases, BodyClearance, DeferredQueue, HandPose, HandStrike, HandStrikeTrack, HandTargets, HoldFrame, ReachTrial, ReachTrialOf, StrikeCommitShares, ToolHand, Vec3 } from '@adatechnology/game-contracts'
import { CHORD_LEAD, HAND_PATH_SAMPLES, HAND_PATH_SHAPES, createHandPath, createStrikeDecision, decideStrike, handPathSectionStart, segmentsApart, solveHandPath } from '@adatechnology/game-weapons'
import type { HandPath, HandPathHold, HandPathInput, HandPathSample, MeleeAttack, StrikeFit, StrikeProbe, StrikeQuery } from '@adatechnology/game-weapons'

import { ARM_JOINT_LIMITS, ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, ARM_THREAD_CELL, armBlend, armEasiest, armForward, armLay, armPinMarch, armPushAt, armReachOf, armStep, armSwivelBetween, armThread, strikeArmSpecOf } from '@adatechnology/game-characters'
import type { ArmChainSpec } from '@adatechnology/game-characters'
import { defaultWeaponProps } from '../weapon-item-model'
import { edgeDirectionOf, farQuarterOf, strikePointOf } from './strike-point'
import { createStrikeStroke, sweepInto } from './strike-stroke'

/** Turns of the held tool about its striking way tried round the whole circle at the impact (`holdAtImpact`), then halved this many times about the best. */
const HOLD_STEPS = 12
const HOLD_REFINE = 4
/** Steps each way of the wrist's cock tried about the best turn, out to half its range (`holdAtImpact`). */
const HOLD_COCKS = 4
/** The slants (radians, either way) the tool is asked at off square to its way when no hold square to it leads (`holdAtImpact`): to 45°, inside what `CHORD_LEAD` lets an edge lead by. */
const HOLD_SLANT = Math.PI / 12
const HOLD_SLANTS = 3
/** The most holds of the impact's search settled one by one, the best leading first, when the best one's does not lead once settled (`holdAtImpact`). */
const HOLD_RETRIES = 12
/** The ways between the sweep and the aim the edge is asked along then (the aim the last). */
const HOLD_OPEN = 2
/**
 * How far the arm may leave the working hand turned from a sample's tool and it still holds it (`HandPathHold.holds`), radians. Where the hand gets to is the shells' (the
 * decision's and the table's radii); the arm is asked the turn it gives, as the impact's hold asks it (`heldAt`).
 */
const HELD_TURN_SLACK = 0.01
/** How far (m) the chain's wrist may fall short of the wrist the impact's hold asks and the hold still be the arm's (§13.3.1: the striking point within 25 mm of the aim). */
const ON_CHAIN = 0.01
/** Numbers a trial is read into (`ask`): the pose's place and turn, then the right and the left elbow's swivel and the body's eye (NaN when it does not say). */
const TRIAL_NUMBERS = 15
/** Times the impact's hold is asked again with the tool the arm gave, until the arm gives it back (`holdAtImpact`). */
const HOLD_SETTLE = 24
/** Numbers of the body's clearance in a key (`clearanceInto`): each sphere's middle and radius, each capsule's ends and radius, as many as a table takes. */
const CLEARANCE_KEY = HAND_PATH_SHAPES * 4 + HAND_PATH_SHAPES * 7
/**
 * Numbers of the inputs a decision reads (`keyInto`): the eye, the aim, both hold frames, the body's clearance, the hand group, the hold's targets, the grip and the body's chest
 * tried at two moments.
 */
const KEY_LENGTH = 16 + 2 + 3 + 2 * 27 + CLEARANCE_KEY + 16 + 14 + 3 + 20
/** A body that names no head or trunk: the table keeps the tool out of nothing. */
const NO_CLEARANCE: BodyClearance = { spheres: [], capsules: [] }
/** Steps a second of the fixed clock the body and the blow are drawn on (`game-runtime`'s scheduler, the room's update). */
const STEPS_PER_SECOND = 60
/** Below this share of a step a time is on the step's grid (floating point only). */
const ON_STEP = 1e-6
/**
 * A clip's phases with its impact at the first step of the fixed clock that reaches it, the step the body fires the impact on, into `out`: a blow decided for the clip's own time
 * between two steps was drawn a step later, 3.3 ms past it (a stab 0.7 to 1 mm farther along its aim than decided). By division, so a time on the grid (0.2, 0.3) stays exact.
 */
export const impactOnStep = (phases: BlowPhases, out: { strike: number; impact: number; recover: number }): BlowPhases => {
  out.strike = phases.strike
  // never before the clip starts (an impact at 0 stays 0, not -0)
  out.impact = Math.max(0, Math.ceil(phases.impact * STEPS_PER_SECOND - ON_STEP)) / STEPS_PER_SECOND
  out.recover = phases.recover
  return out
}
/** What a key holds where an input is absent (no aim target, one hand). */
const ABSENT = -1e300
/** Thrown inside a prepared decision when its frame's time is spent (`StrikeBlow.queue`), caught where it was started: made once. */
const OUT_OF_TIME = new Error('strike-blow: the prepared decision ran out of its frame')
/** Below this turn (radians) a table holds no turn: neither a cock nor a hands' turn the arm gives (`fits` rejects it for a stroke that asks one). */
const NO_TURN = 1e-3
/**
 * The distances along the aim, in steps of `NEIGHBOUR_STEP` metres from the decided one, at which the arm is asked again when the decided table does not fit with it (`decide`):
 * nearer first. Only a blow in the air moves: one on a surface keeps its point.
 */
const NEIGHBOURS = [-1, 1, -2, 2] as const
const NEIGHBOUR_STEP = 0.04
/**
 * Halvings between a neighbour that fits and the one before it toward the decided distance that did not (0.04 m to 5 mm, the decision's own resolution): the arm's farthest is
 * kept, not cut by a whole step. A left-handed kabar whose arm let go a hair inside its reach struck 4 cm short, and its fist slid 2 cm off the haft.
 */
const NEIGHBOUR_HALVINGS = 3
/** Samples the blow's arm is marched through (`HandStrikeTrack`), evenly over the blow: a 0.8 s blow is stepped every 8.5 ms, under a frame. */
const TRACK_SAMPLES = 96
/** The least the tool's tip keeps off a ball of the body (the head) past its radius, metres, in the march: 15 cm, and the 9 cm the corners of the brow and the nape stand out of the ball that touches the head's sides; and how many times a sample pushes its wrist out to keep it. */
const TRACK_TIP_CLEAR = 0.24
const TRACK_CLEAR_TRIES = 3
/** The far share of a tool's length that may be a head, and how many times the tool's thickness across makes it one (an axe's, a pan's). */
const HEAD_SHARE = 0.25
const HEAD_WIDTHS = 2
/** The share of the view (half its height, half its width) a blow's working hand keeps in, as the arm is planned: what is drawn between two samples strays a few hundredths from it. */
const VIEW_SHARE = 0.85
/** How far (m) before the eye it keeps: nearer, a centimetre takes the hand out of the view; farther, a blow wound up beside the head has no room to come from (an axe's head at 4 m/s, not 7). */
const VIEW_NEAR = 0.18
/** The place among the view's planes of its lower side (`viewsOf`). */
const VIEW_BOTTOM = 2
/** Steps between two of the blow's phases the view is read at in the chest's frame (half as many cut the corner of a trunk turning 110° and lost the hand by up to 6 % of the view), and all of its moments. */
const VIEW_BETWEEN = 8
const VIEW_MOMENTS = VIEW_BETWEEN * 4 + 1
/** Times a hand carried into the view and its haft back to the other hand's reach are asked in turn. */
const VIEW_PASSES = 4
/** How far (m) past its own half width the whole tool keeps off the body's balls and trunk between the rest and the strike. */
const TRACK_BODY_CLEAR = 0.05
/** Half the forearm's thickness (m): what its bone keeps off the trunk on the way between the rest and the strike. */
const FOREARM_HALF = 0.04
/** The same for the upper arm, and the share of it (from the shoulder) past which it is asked out of the trunk: nearer than that it hangs from the trunk's own corner. */
const UPPER_HALF = 0.045
/** How far (m) past the head's ball the bones of an arm keep: the jaw and the brow stand out of it. */
const BONE_CORNER = 0.03
/** What a bone in the body costs in the first person, which draws neither head nor trunk: a share of what it does where they are seen, so the hand in the view comes first. */
const BONE_UNSEEN = 0.25
const UPPER_OFF_TRUNK = 0.6
/** The sine of how far behind the body the upper arm goes at no cost, 7° short of the shoulder's range (`ARM_JOINT_LIMITS.shoulderExtension`), and how much farther costs 1. */
const BEHIND_FREE = Math.sin(ARM_JOINT_LIMITS.shoulderExtension - (7 * Math.PI) / 180)
const BEHIND_SLACK = 0.02
/** How far past its wrist's ranges (radians) a support hand on the haft costs 1. */
const SUPPORT_SHORT = 0.2
/** The times the support hand is laid on the haft again with the turn its wrist has. */
const SUPPORT_LAID = 3
/** The most (radians) the wrist bends for the way the grip has the fingers on a round haft, before the fist turns on it. */
const SUPPORT_BEND = 0.6
/** The turn (radians) under which it is on it. */
const SUPPORT_SQUARE = 1e-4
/**
 * The way round between the rest and the strike (`sweepOver`): what the arm's joints (`ARM_STATE_SIZE`) are off the straight way at each of two holds, one nearer each end. The first
 * step of the search in each joint (metres, radians), the times it is halved, and the farthest (m) a hold may take the wrist off the straight way.
 */
const SWEEP_WAY = ARM_STATE_SIZE * 2
const SWEEP_STEPS = [0.12, 0.12, 0.12, 0.5, 0.5, 0.4, 0.4] as const
const SWEEP_HALVINGS = 3
const SWEEP_FARTHEST = 1
/** The moments of the way asked while it is searched for, and once it is refined. */
const SWEEP_POINTS = 8
const SWEEP_FINE = 24
/** The coarse net of ways round tried first: the wrist's places off the straight way (m, each axis), the elbow's and the forearm's turns (radians). */
const SWEEP_NET_PLACES = [-0.36, 0, 0.36] as const
const SWEEP_NET_TURNS = [-1, -0.5, 0, 0.5, 1] as const
/** The ways the search goes down from (the straight one and the cheapest of the net), and the most of them refined. */
const SWEEP_STARTS = 9
const SWEEP_REFINED = 3
/** What costs 1 (`sweepCost`): the tool or its tip this far (m) inside its clearance, the wrist this far nearer the shoulder than `SWEEP_ELBOW` lets it, the haft this far past the other hand's reach, the hand this far out of the view. */
const SWEEP_BODY_SLACK = 0.025
const SWEEP_SUPPORT_SLACK = 0.015
const SWEEP_VIEW_SLACK = 0.02
/** The most the elbow bends on the way up and back (radians): a person's windup is a bent elbow, not a forearm folded on the arm (spec 026: never past 130°, less what is drawn between samples). */
const SWEEP_ELBOW = (125 * Math.PI) / 180
/** What a first step off the straight way costs, and what a joint asked past `SWEEP_RATE` of the arm's rate does (each whole rate past it, squared). */
const SWEEP_FAR_COST = 0.02
const SWEEP_FAST_COST = 10
const SWEEP_RATE = 0.9
/** Under this cost a straight way brought down (`goDown`) is as good as any; over the other one, a way loses what it must keep and another is looked for. */
const SWEEP_BENT = 0.5
const SWEEP_KEPT = 4
/** The steps from the follow-through's end to its impact a recovery may start sooner by. */
const SWEEP_SOONER = 6
/**
 * The strike and its follow-through (`strokeOver`): the arm's joints at the impact, and what each is off them at the strike's start and at the follow-through's end. The moments of
 * the view's table a stroke is asked at (every other one), the first of them and the impact's.
 */
const STROKE_WAY = ARM_STATE_SIZE * 3
const STROKE_STRIDE = 2
const STROKE_FIRST = VIEW_BETWEEN
const STROKE_IMPACT = VIEW_BETWEEN * 2
const STROKE_LAST = VIEW_BETWEEN * 3
const STROKE_MOMENTS = (STROKE_LAST - STROKE_FIRST) / STROKE_STRIDE + 1
const STROKE_AT_IMPACT = (STROKE_IMPACT - STROKE_FIRST) / STROKE_STRIDE
/** The net of holds at the impact: shares of each joint's own range (the elbow's swivel, the forearm's twist, the wrist's two swings), and the whole turns of the tool (radians) a stroke is wound back by. */
const STROKE_NET = [[-0.8, -0.4, 0, 0.4, 0.8], [-0.9, -0.45, 0, 0.45, 0.9], [-0.6, 0, 0.6], [-0.6, 0, 0.6]] as const
/** Where the net's holds are looked for from: the elbow this bent (radians), the hand toward the aimed point and this much ahead of the body. */
const STROKE_BENT = (85 * Math.PI) / 180
const STROKE_BEFORE = 0.7
const STROKE_WINDS = [0.9, 1.6, 2.3] as const
/** The holds kept, all the net and the decision's own, and the numbers of each: what it costs alone and its joints. */
const STROKE_HOLDS = STROKE_NET.reduce((count, places) => count * places.length, 1) + 1
const STROKE_HOLD = ARM_STATE_SIZE + 1
const STROKE_STARTS = 8
const STROKE_HALVINGS = 4
/** The first of them, which each start is taken down by before the best is told. */
const STROKE_COARSE = 1
const IMPACTS_KEPT = 32
/** What costs 1: the blade this far (radians) past `STROKE_FLAT` off the plane its head goes in, the edge's lead this far under `STROKE_LEAD`, the head's way this far off the family's sweep (`STROKE_SWEEP`). */
const STROKE_FLAT = (6 * Math.PI) / 180
const STROKE_FLAT_SLACK = (3 * Math.PI) / 180
const STROKE_LEAD = 0.72
const STROKE_LEAD_SLACK = 0.08
const STROKE_SWEEP = 0.6
const STROKE_SWEEP_SLACK = 0.15
/** The least of a blunt tool's length that points at the aim at the impact (a cosine). */
const STROKE_AHEAD = 0.25
/** The share of what a stroke must keep whatever its blade does: out of the body, the haft in the other hand, the hand in the view. */
const STROKE_KEEP = 8
/** The hand in the view twice that: what the eye loses, it does not see at all. */
const STROKE_SEEN = STROKE_KEEP * 2
/** What a blunt head that comes at its target across it, or gets there behind the hand, costs by its own measure: it hits with the wrong side or the wrong end. */
const STROKE_BEHIND = 4
/** The share of its cost a step of the stroke's search has to bring it to: less than three hundredths off at each step is a crawl, not a way down. */
const STROKE_GAIN = 0.97
/** How many times the rate of a joint the hand itself may turn at, all of them together. */
const STROKE_HAND_RATE = 1.25
/** A moment's share of what is asked at each of them, what a step off the impact's joints costs, and what a joint that does not go through the impact at one speed does. */
const STROKE_SHARE = 0.5
const STROKE_FAR_COST = 0.004
const STROKE_JOLT_COST = 0.02
/** The most of the contract's turn (radians) a strike is asked to come from, the share it may fall short of it at the cost of 1, the metres a thrust is drawn back, and how much of the turn is carried on past the impact. */
const STROKE_WOUND = 1.2
const STROKE_WOUND_SLACK = 0.2
const STROKE_DRAWN = 0.25
const STROKE_CARRIED = 0.6
/** How far (m) over the shoulder the wrist of a level swing goes at no cost, and farther at the cost of 1. */
const STROKE_HANDS_OVER = 0.05
const STROKE_HANDS_SLACK = 0.1
/** How far (m) short of all it reaches a blow in the open air lands: half the shoulder blade's slide, and the elbow from locked to 30° bent. */
const STROKE_ROOM = 0.075
/** The shares of it tried in turn, where the arm has no hold at one of them. */
const STROKE_ROOMS = [1, 1.5, 2] as const
/** Under this cost a stroke keeps all it must, and no other start is taken down. Over the other one it loses some of it, and the next cheapest is refined too, so many at most. */
const STROKE_KEPT = 4
const STROKE_LOST = 30
const STROKE_REFINED = 3
/**
 * The terms a moment of the stroke adds to its cost, in the order they are added: the arm's rate from the moment before, the tool in the body, the support arm in it (`supportHeld`), the tool's tip by the head, the elbow's fold,
 * the wrist past the reach, the hands over the shoulders, the haft off the other hand and the hand out of the view.
 */
const STROKE_TERM = { rate: 0, body: 1, other: 2, tip: 3, fold: 4, wrist: 5, over: 6, support: 7, view: 8 } as const
const STROKE_TERMS = 9
/** The most the whole stroke's shape adds (`strokeShape`): the blade at each moment, three of the head's way at each after the first, two of a blunt head and the windup. */
const STROKE_SHAPES = STROKE_MOMENTS + (STROKE_MOMENTS - 1) * 3 + 3
/** The moments of a stroke from the impact out: where the hold costs too much it does at the impact first. */
const STROKE_ORDER = Array.from({ length: STROKE_MOMENTS }, (_, k) => STROKE_AT_IMPACT + (k & 1 ? -1 : 1) * ((k + 1) >> 1))
/** Terms added in another order than the cost's own are apart from it by the rounding alone: a sum this little under a cost is not under it. */
const ROUNDED = 1 - 1e-9
/** The sine of how far below the shoulder a blow is aimed for the trunk to bend all its commit: the trunk's own range over the hips (30°, `BODY_COMMIT.lean` of the body). */
const LEAN_WHOLE = 0.5
/** The striking part put on the aimed point (`ontoPoint`): within this (m), the tries, the step of its slopes and the farthest the wrist goes at a try. */
const ON_POINT = 1e-4
const ON_POINT_TRIES = 16
const ON_POINT_STEP = 1e-3
const ON_POINT_FARTHEST = 0.1
/** Turns of the inverse's power that find the plane a head goes in. */
const PLANE_TURNS = 6
/** The table's samples, all sections (`HandPathInput.hold`'s chests are tried once a sample). */
const SAMPLE_COUNT = HAND_PATH_SAMPLES.windup + HAND_PATH_SAMPLES.strike + HAND_PATH_SAMPLES.follow + HAND_PATH_SAMPLES.recover + 4

export interface StrikeSlide {
  /** The ends of the shaft the support hand slides on, and where it holds it, in the model's own space. */
  readonly from: THREE_NS.Vector3
  readonly to: THREE_NS.Vector3
  readonly rest: THREE_NS.Vector3
  /** The way the support hand's fingers point there (unit). */
  readonly fingers: THREE_NS.Vector3
  /** The way the haft runs (unit): the ends are places of the palm, on the far side of the haft from the working one, so the line between them is not the haft's. */
  readonly haft: THREE_NS.Vector3
}

export interface StrikeBlowOptions {
  readonly THREE: typeof THREE_NS
  readonly camera: THREE_NS.Object3D
  /** The hand that works the tool. */
  readonly working: () => ToolHand
  readonly aimTarget?: () => Vec3 | null
  readonly bodyHold?: () => HoldFrame | null
  /** The support arm's frame; null with the tool in one hand. */
  readonly supportBodyHold?: () => HoldFrame | null
  readonly trialReach?: (targets: HandTargets, who?: ReachTrialOf) => ReachTrial | null
  /** The targets of the hold as the tool is posed now (a scratch of the caller's, written in place). */
  readonly targetsNow: () => HandTargets | null
  /** The working grip of the blow in the model's own space, into `out`. */
  readonly gripNow: (out: THREE_NS.Vector3) => THREE_NS.Vector3 | null
  /** The shaft the support hand slides on (model space) into `out`; false with one hand. */
  readonly slideNow: (out: StrikeSlide) => boolean
  /** The blow is seen from the eye: the stroke is carried by a chest that moves unlike the body's trials, so the strike keeps its own turn (`StrokeBuild.strikeHeld`). */
  readonly firstPerson?: () => boolean
}

/** Where a decided blow lands: the point (world, as the chest carries it now), its distance along the aim from the eye at the decision and whether it is a surface. */
export interface StrikeLanding {
  readonly point: THREE_NS.Vector3
  readonly distance: number
  readonly onSurface: boolean
}

export interface StrikeBlow {
  /**
   * Starts a blow of `attack` lasting `duration` seconds with the clip's phases, struck with `model` (weapon `id`) hanging in `hand`, before the body plays its clip. Where it lands
   * is the decision `prepare` made for it when every input it reads is the same, else it is decided now (`decisions`).
   */
  begin(attack: MeleeAttack, phases: BlowPhases, duration: number, model: THREE_NS.Object3D, id: string, hand: THREE_NS.Object3D): void
  /**
   * The blow the attack would start now, while the tool is held and no blow is drawn (null: none): its decision is made ahead in `queue`, in the host's budget, on the inputs it reads
   * then; a changed input starts it again.
   */
  prepare(attack: MeleeAttack | null, phases: BlowPhases | null, duration: number, model: THREE_NS.Object3D | null, id: string, hand: THREE_NS.Object3D | null): void
  /** The prepared decision as a deferred job (`DeferredQueue`): a unit runs it on, the trials it already asked kept, until the frame's time is spent. */
  readonly queue: DeferredQueue
  /** Blows begun with the prepared decision, blows decided at the attack (none prepared, or an input changed), and the milliseconds the last `begin` took. */
  decisions(): { readonly prepared: number; readonly late: number; readonly beginMs: number }
  end(): void
  /** Whether a family blow is being drawn. */
  readonly active: boolean
  /** Puts `hand` (the group `model` hangs in) where the stroke has the tool at `time` seconds into the blow; false when it cannot (no chest, no decision). */
  place(time: number, hand: THREE_NS.Object3D): boolean
  /** The blow as the body is asked to commit to it (`HandTargets.strike`), or null. */
  handStrike(): HandStrike | null
  /**
   * How far (world) the support hand's place on the haft is from the hold's own, as the stroke's table slides it at the last `place` (`HandPathSample.slide` against the authored
   * spacing), into `out`; false with no drawn blow or one hand.
   */
  supportShift(out: THREE_NS.Vector3): boolean
  /** Where the marched support arm has its hand at the last `place` (world, the same object each call), its fist on the haft; null with no such arm (`HandStrikeTrack.support`). */
  supportPose(): HandPose | null
  /** Where the decided blow lands, or null before the decision or with no blow. */
  landing(): StrikeLanding | null
  /** The stroke's turn the decided blow keeps and the one its contract asks (radians; a thrust: shares of the arm's range): `Θ_eff` and `Θ`. */
  turns(): { readonly effective: number; readonly asked: number } | null
}

type Writable<T> = { -readonly [K in keyof T]: T[K] }
type ChestScratch = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }

/** The angle of `turn`'s part about the unit `axis` (swing–twist), in (−π, π]. */
const twistAbout = (turn: THREE_NS.Quaternion, axis: THREE_NS.Vector3): number => {
  const angle = 2 * Math.atan2(turn.x * axis.x + turn.y * axis.y + turn.z * axis.z, turn.w)
  return angle > Math.PI ? angle - 2 * Math.PI : angle <= -Math.PI ? angle + 2 * Math.PI : angle
}

const shellInto = (out: Writable<ArmShell> & { joint: Vec3; cock: number }, from: ArmShell): void => {
  out.joint[0] = from.joint[0]
  out.joint[1] = from.joint[1]
  out.joint[2] = from.joint[2]
  out.near = from.near
  out.far = from.far
  out.cock = from.cock ?? 0
}

/** What the stroke's search knows of one moment of a stroke, for the arm `state` there: what it worked out once stands while the arm is that one. */
const strokeMoment = (THREE: typeof THREE_NS) => ({
  state: new Float64Array(ARM_STATE_SIZE), terms: new Float64Array(STROKE_TERMS), fk: new Float64Array(ARM_POSE_SIZE), grip: new THREE.Vector3(), quaternion: new THREE.Quaternion(),
  head: new THREE.Vector3(), tool: new THREE.Vector3(), edge: new THREE.Vector3(), blade: new THREE.Vector3(),
  /** Which arm it is (counted up), the one before it `terms.rate` is from, and which of its other terms are worked out. */
  id: 0, after: 0, held: false, clear: false,
})
type StrokeMoment = ReturnType<typeof strokeMoment>

const viewPlanes = (): Array<{ normal: Vec3; offset: number }> => Array.from({ length: 5 }, () => ({ normal: [0, 0, 0] as Vec3, offset: 0 }))

export const createStrikeBlow = (options: StrikeBlowOptions): StrikeBlow => {
  const { THREE, camera } = options
  const stroke = createStrikeStroke(THREE)
  const decision = createStrikeDecision()
  const handPath: HandPath = createHandPath()
  const chestOf = (): ChestScratch => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
  const chest = { now: chestOf(), strike: chestOf(), impact: chestOf(), before: chestOf(), recover: chestOf(), live: chestOf(), inverse: new THREE.Quaternion() }
  const v = {
    origin: new THREE.Vector3(), direction: new THREE.Vector3(), pivot: new THREE.Vector3(), other: new THREE.Vector3(), point: new THREE.Vector3(), a: new THREE.Vector3(),
    b: new THREE.Vector3(), grip: new THREE.Vector3(), edge: new THREE.Vector3(), up: new THREE.Vector3(), held: new THREE.Vector3(), heldEdge: new THREE.Vector3(),
    c: new THREE.Vector3(), across: new THREE.Vector3(), cocked: new THREE.Vector3(), sweep: new THREE.Vector3(), axis: new THREE.Vector3(), tool: new THREE.Vector3(), centre: new THREE.Vector3(), drawn: new THREE.Vector3(),
    haft: new THREE.Vector3(), beside: new THREE.Vector3(), shell: new THREE.Vector3(),
  }
  const local = {
    strike: new THREE.Vector3(), end: new THREE.Vector3(), grip: new THREE.Vector3(), edge: new THREE.Vector3(), along: new THREE.Vector3(), restTurn: new THREE.Quaternion(), point: new THREE.Vector3(),
    edgeSquare: new THREE.Vector3(),
    /** The tool's own length, butt to tip (unit, model space): a blade's plane is it and the edge, not the grip's line to the striking part. */
    whole: new THREE.Vector3(1, 0, 0),
  }
  const slide: StrikeSlide = { from: new THREE.Vector3(), to: new THREE.Vector3(), rest: new THREE.Vector3(), fingers: new THREE.Vector3(), haft: new THREE.Vector3() }
  const q = { a: new THREE.Quaternion(), b: new THREE.Quaternion(), model: new THREE.Quaternion(), haft: new THREE.Quaternion() }
  const basis = new THREE.Matrix4()
  const kept = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  /** The impact's hold search (`holdAtImpact`): the way the striking part goes in, the way the edge is asked along (that way, or one from it round to the aim), two axes across it, and whether no hold it tried was in the arms' reach. */
  const hold = { way: new THREE.Vector3(), ask: new THREE.Vector3(), first: new THREE.Vector3(), second: new THREE.Vector3(), unreached: false, settled: false, turn: 0 }
  /** The holds the search has asked, in order (`noteHold`): kept, their records reused. */
  const holds: Array<{ angle: number; cock: number; turn: number; lead: number; open: number }> = []
  const noted = { count: 0 }
  /** The impacts the decision has asked (`fits`): how the arm holds the tool at a distance is the same each time it is asked there, whatever else the table is asked. Kept for one bracket of one decision, the last ones asked. */
  const impacts = {
    count: 0,
    all: Array.from({ length: IMPACTS_KEPT }, () => ({ distance: 0, step: 0, leads: false, unreached: false, verdict: null as StrikeFit | null, tool: new THREE.Vector3(), edge: new THREE.Vector3(), grip: new THREE.Vector3() })),
  }
  const pose = { grip: new THREE.Vector3(), support: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const workingShell = { joint: [0, 0, 0] as Vec3, near: 0, far: 0, cock: 0 }
  const supportShell = { joint: [0, 0, 0] as Vec3, near: 0, far: 0, cock: 0 }
  /** The haft in the hands (`HandPathInput.slide`): its way and the support's wrist off the working grip chest-local at the impact, and both in the model's own space (`haftOnTool`). */
  const slideRange = { min: 0, max: 0, rest: 0, haft: [1, 0, 0] as Vec3, aside: [0, 0, 0] as Vec3 }
  const haftOnTool = { way: new THREE.Vector3(), aside: new THREE.Vector3() }
  const restPose = { grip: [0, 0, 0] as Vec3, tool: [0, 0, 0] as Vec3 }
  const impact = { grip: [0, 0, 0] as Vec3, tool: [0, 0, 0] as Vec3 }
  const keptClearance = { spheres: [] as BodyClearance['spheres'][number][], capsules: [] as BodyClearance['capsules'][number][] }
  const trunkMotion = { turn: [0, 0, 0, 1] as [number, number, number, number], shift: [0, 0, 0] as Vec3 }
  const tool = { length: 0, butt: 0, halfWidth: 0, edged: false, rodCount: 0, rods: Array.from({ length: 3 }, () => ({ from: new THREE.Vector3(), to: new THREE.Vector3() })) }
  const turn: Writable<HandPathInput['turn']> = { windUp: 0, follow: 0, trunk: 0, trunkFollow: 0, wristLag: 0, wristRange: 0, minTurnShare: 0 }
  const input: Writable<HandPathInput> & { centre: Vec3; axis: Vec3; aim: Vec3 } = {
    path: 'arc', working: workingShell, support: null, slide: null, tool, impact, centre: [0, 0, 0], axis: [1, 0, 0], aim: [0, 0, -1], turn,
    clearance: NO_CLEARANCE, view: null, rest: null, trunkMotion,
  }
  /**
   * The first person's view as the chest has it at `VIEW_MOMENTS` of the blow (`viewsOf`) and at a time between them (`at`, laid in `between` by `momentAt`): the trunk turns under an eye that hardly does (`tried`: the last trial's), so the view goes round the
   * chest. Its four sides, a little inside them (`VIEW_SHARE`), and a plane before the eye (`VIEW_NEAR`). Off in the third person.
   */
  const view = {
    on: false, times: new Float64Array(VIEW_MOMENTS), planes: Array.from({ length: VIEW_MOMENTS }, viewPlanes), at: viewPlanes(), between: viewPlanes(), chest: chestOf(), eye: new THREE.Vector3(), tried: new THREE.Vector3(), head: new THREE.Vector3(), turn: new THREE.Quaternion(),
  }
  /** The body's chest at each moment of the view's table, in the frame of the impact's (`viewsOf`): the trunk's own motion, which carries the stroke's head as much as the arm does. */
  const trunk = Array.from({ length: VIEW_MOMENTS }, chestOf)
  /** The middle of the head's ball in the chest of each moment: the head turns and nods on the chest through a blow. */
  const heads = Array.from({ length: VIEW_MOMENTS }, () => new THREE.Vector3())
  /** The head's ball and the view's sides at the moments a search asks again and again (`momentsAt`): the stroke's, and a way round's on its coarse points and its fine ones. */
  const momentTable = (count: number) => ({ balls: new Float64Array(count * 3), planes: Array.from({ length: count }, viewPlanes) })
  const moments = { stroke: momentTable(STROKE_MOMENTS), coarse: momentTable(SWEEP_POINTS), fine: momentTable(SWEEP_FINE) }
  /**
   * Each moment of the stroke tried, two arms remembered (`strokeMoment`): the kept stroke's and the last other one's. A step in one joint of the way up leaves the way on as it was,
   * and the search asks only the moments it moves. `used`: which of the two the last stroke asked is; `count` the arms met.
   */
  const strokes = { moments: Array.from({ length: STROKE_MOMENTS }, () => [strokeMoment(THREE), strokeMoment(THREE)] as const), kept: new Uint8Array(STROKE_MOMENTS), used: new Uint8Array(STROKE_MOMENTS), shapes: new Float64Array(STROKE_SHAPES), count: 0 }
  /** The stroke searched for (`strokeOver`): the way being tried and the ones kept, the head and the blade's plane at each moment, and the plane the head goes in. */
  const swing = {
    way: new Float64Array(STROKE_WAY), tried: new Float64Array(STROKE_WAY), starts: Array.from({ length: STROKE_STARTS }, () => new Float64Array(STROKE_WAY)), costs: new Float64Array(STROKE_STARTS), holds: new Float64Array(STROKE_HOLDS * STROKE_HOLD),
    heads: Array.from({ length: STROKE_MOMENTS }, () => new THREE.Vector3()), blades: Array.from({ length: STROKE_MOMENTS }, () => new THREE.Vector3()), edges: Array.from({ length: STROKE_MOMENTS }, () => new THREE.Vector3()),
    tools: Array.from({ length: STROKE_MOMENTS }, () => new THREE.Vector3()), plane: new THREE.Vector3(), mean: new THREE.Vector3(), step: new THREE.Vector3(), spread: new THREE.Matrix3(), aim: new THREE.Vector3(), turn: new THREE.Quaternion(),
    axis: new THREE.Vector3(), grip: new THREE.Vector3(), tip: new THREE.Vector3(), edge: new THREE.Vector3(), square: new THREE.Vector3(), jacobian: new THREE.Matrix3(), off: new THREE.Vector3(), support: 0,
  }
  /** The body's arm asked of each sample (`HandPathHold`): the chest of each sample's moment, tried once a step, and the hand put back after each trial. */
  const sampleChests = Array.from({ length: SAMPLE_COUNT }, () => ({ ...chestOf(), step: Number.NaN }))
  const heldKept = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const holdPort: Writable<HandPathHold> & { impactEdge: Vec3; restEdge: Vec3 } = { impactEdge: [0, 0, 1], restEdge: [0, 0, 1], holds: (sample) => sampleHeld(sample), lay: (sample) => layHeld(sample) }
  const commit: Writable<StrikeCommitShares> = { hipTurn: 0, chestTurn: 0, lean: 0, followTurn: 0 }
  const strike: { weight: number; commitStep: number; commit: StrikeCommitShares; track: HandStrikeTrack | null } = { weight: 1, commitStep: 0, commit, track: null }
  // the blow's working arm marched once (`marchTrack`) and played back by `place`; `marched` the arm it was marched with
  const track: { -readonly [K in keyof HandStrikeTrack]: HandStrikeTrack[K] } & { shoulder: Vec3; reference: Vec3; bones: { upper: number; fore: number; palm: number; right: Vec3 } } = {
    version: HAND_STRIKE_TRACK_VERSION, id: 0, hand: 'R', count: 0, times: new Float64Array(TRACK_SAMPLES), states: new Float64Array(TRACK_SAMPLES * ARM_STATE_SIZE),
    shoulder: [0, 0, 0], bones: { upper: 0, fore: 0, palm: 0, right: [1, 0, 0] }, reference: [0, 0, 1], time: 0, chest: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
  }
  /**
   * The arm that supports the tool, marched after the working one on the same samples (`supportMarched`): its hand on the haft where that arm swings it (`inTool`: the palm and the
   * hand's turn in the tool's frame, at the slide's rest), its elbow on one way through the whole blow (`armThread`). Its own place on the haft is `slideInReach` of that rest.
   */
  const supported = {
    on: false, ready: false, round: false, spec: null as ArmChainSpec | null,
    arm: { hand: 'L' as ToolHand, states: new Float64Array(TRACK_SAMPLES * ARM_STATE_SIZE), shoulder: [0, 0, 0] as Vec3, reference: [0, 0, 1] as Vec3, bones: { upper: 0, fore: 0, palm: 0, right: [1, 0, 0] as Vec3 } },
    inTool: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, hollow: new THREE.Vector3(), targets: new Float64Array(TRACK_SAMPLES * ARM_TARGET_SIZE), cells: new Float64Array(TRACK_SAMPLES * ARM_THREAD_CELL), held: new Float64Array(ARM_TARGET_SIZE), elbow: new Uint8Array(1), first: 0, moment: -1,
    fk: new Float64Array(ARM_POSE_SIZE), turn: new THREE.Quaternion(), authored: new THREE.Quaternion(), asked: new THREE.Quaternion(), palm: new THREE.Vector3(), fist: new THREE.Vector3(),
    /** How far round a round haft (radians, from the grip's own turn) the fingers would point along the forearm, sample by sample, run on from one to the next. */
    rounds: new Float64Array(TRACK_SAMPLES),
    /** The hand as the last `place` drew it, on the hand that holds the tool: whoever moves the tool on from there moves both. And in the world, as asked (`supportPose`). */
    onHand: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() },
    pose: { position: [0, 0, 0] as Vec3, quaternion: [0, 0, 0, 1] as [number, number, number, number] },
  }
  const marched: { spec: ArmChainSpec | null; ready: boolean; work: Generator<void, void> | null } = { spec: null, ready: false, work: null }
  /**
   * The impact's hold asked of the chain the arm draws (specs/golpe-na-mira-design.md §13.3.1): its spec and shoulder (chest-local) for the decided blow, the state solved free, its
   * hand (`armForward`) and what it left of the hand asked. Null spec: a body whose arm says no bones, asked of the body's trial instead.
   */
  const impactArm = {
    spec: null as ArmChainSpec | null, reference: [0, 0, 1] as Vec3, shoulder: [0, 0, 0] as [number, number, number], palm: 0, target: new Float64Array(ARM_TARGET_SIZE),
    seed: new Float64Array(ARM_STATE_SIZE), state: new Float64Array(ARM_STATE_SIZE), fk: new Float64Array(ARM_POSE_SIZE), residual: new Float64Array(ARM_RESIDUAL_SIZE),
    hand: new THREE.Vector3(), turn: new THREE.Quaternion(), gripOff: new THREE.Vector3(),
  }
  // the hand rigid on the tool (`toward`): the middle of the palm and the hand's turn in the tool's frame (grip and `pose.quaternion`)
  const handInTool = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), inverse: new THREE.Quaternion() }
  const marchScratch = {
    target: new Float64Array(ARM_TARGET_SIZE), seed: new Float64Array(ARM_STATE_SIZE), fk: new Float64Array(ARM_POSE_SIZE),
    pose: { grip: new THREE.Vector3(), support: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, hand: new THREE.Vector3(), turn: new THREE.Quaternion(), tip: new THREE.Vector3(),
    push: new THREE.Vector3(),
    /** Each sample's target as marched (`armPinAt` re-marches on them), the march back from the impact, and the state a frame draws between two samples. */
    targets: new Float64Array(TRACK_SAMPLES * ARM_TARGET_SIZE), back: new Float64Array(TRACK_SAMPLES * ARM_STATE_SIZE), now: new Float64Array(ARM_STATE_SIZE),
    /** The way round between the rest and the strike (`sweepOver`), and the one being tried. */
    round: new Float64Array(SWEEP_WAY), tried: new Float64Array(SWEEP_WAY), netted: new Float64Array(SWEEP_WAY), starts: Array.from({ length: SWEEP_STARTS }, () => new Float64Array(SWEEP_WAY)), startCosts: new Float64Array(SWEEP_STARTS),
    before: new Float64Array(ARM_STATE_SIZE), ends: [0, 0] as [number, number], tips: [0, 0] as [number, number], bodies: [0, 0] as [number, number], others: [0, 0] as [number, number], drift: new Float64Array(ARM_STATE_SIZE),
    /** No push at any sample (`armPushAt` then only holds the move to the arm's rate). */
    pushes: new Float64Array(TRACK_SAMPLES * 3),
  }
  const trial: { weight: number; commitStep: number; commit: StrikeCommitShares; at: number; clip: string; clipHand: ToolHand; swivel: { R?: number; L?: number } | undefined } = {
    weight: 1, commitStep: 0, commit, at: 0, clip: '', clipHand: 'R', swivel: undefined,
  }
  /**
   * Where each elbow went round in the trial of each sample, at the trial step it was asked (`HandStrike.swivel`): a sample starts its elbows from a neighbour already asked, so the
   * table is reached on one continuous elbow along the path, not on a swivel found afresh per sample that folds between two of them (specs/golpe-na-mira-design.md §12.13).
   */
  const sampleSwivels = Array.from({ length: SAMPLE_COUNT }, () => ({ R: 0, L: 0, step: Number.NaN }))
  const swivelSeed = { R: 0, L: 0 }
  /** What the body's chest is tried with (`chestAt`): no hand asked, so no arm is reached for a pose of the trunk alone. */
  const bodyAsk: HandTargets = { R: null, L: null }
  const landing = { point: new THREE.Vector3(), distance: 0, onSurface: false }
  const decidedProbe: StrikeProbe = { choke: 0, commitStep: 0, close: false }
  // the phases a blow is drawn on (`impactOnStep`), the blow's and the prepared one's own
  const onStep = { blow: { strike: 0, impact: 0, recover: 0 }, prep: { strike: 0, impact: 0, recover: 0 } }
  const blow = { attack: null as MeleeAttack | null, phases: null as BlowPhases | null, duration: 0, model: null as THREE_NS.Object3D | null, hand: null as THREE_NS.Object3D | null, id: '', decided: false, failed: false }
  const reach = { surface: null as number | null, near: 0, far: 0, step: 0, trialStep: Number.NaN, twoHands: false, trunkSwings: false }
  const turns = { effective: 0, asked: 0 }
  /** The support hand's shift along the haft at the last `place` (world). */
  const placed = { shift: new THREE.Vector3(), slide: 0, drawn: false }

  /**
   * The prepared decision (`prepare`, `queue`): the blow it is for, the inputs it read (`key`), and the trials it asked, kept in order (`journal`), so a unit that runs out of its
   * frame starts the decision again on the same inputs and asks the body only past them. `marching`: the decision is made for `key`, its march's ways round still being looked for (`marchOn`); `ready`: those too. `checked`: the key was read again since the
   * last update (`prepare`), which is the queue's work too: read in `pending`, outside the frame's budget, it cost 0.24 ms a frame.
   */
  const prep = {
    attack: null as MeleeAttack | null, phases: null as BlowPhases | null, clipPhases: null as BlowPhases | null, duration: 0, model: null as THREE_NS.Object3D | null, id: '',
    hand: null as THREE_NS.Object3D | null, keyLength: 0, ready: false, marching: false, checked: false, decided: false, on: false, calls: 0, kept: 0, fresh: 0, deadline: 0, clock: null as (() => number) | null,
  }
  const prepKey = new Float64Array(KEY_LENGTH)
  const liveKey = new Float64Array(KEY_LENGTH)
  const counts = { prepared: 0, late: 0, beginMs: 0 }
  /** Each trial a decision asked: whether the body answered, and what it read of the answer (a body's chest: position and turn; the working hand: position and turn). */
  const journal: Array<{ ok: boolean; numbers: Float64Array }> = []
  const asked = { ok: false, numbers: new Float64Array(TRIAL_NUMBERS) }
  const preparedHand = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  /**
   * The body's trial for `targets` (`ModuleHost.trialReach`), read into numbers: the chest with `body`, the working hand with `drawn`; null where it does not answer. In a prepared
   * decision a trial already asked is read back, and a new one past the frame's time stops it (`OUT_OF_TIME`).
   */
  const ask = (targets: HandTargets, who: ReachTrialOf): Float64Array | null => {
    const at = prep.on ? prep.calls++ : -1
    if (at >= 0 && at < prep.kept) {
      const kept = journal[at]!
      return kept.ok ? kept.numbers : null
    }
    if (at >= 0 && prep.fresh > 0 && prep.clock!() >= prep.deadline) {
      // the unit stops inside the sample asking: its elbows' seed goes with it, or the next decision's unseeded trials would start from it (where the frame's time ran out)
      targets.strike = null
      trial.swivel = undefined
      throw OUT_OF_TIME
    }
    const tried = options.trialReach!(targets, who)
    const out = at >= 0 ? (journal[at] ??= { ok: false, numbers: new Float64Array(TRIAL_NUMBERS) }) : asked
    const pose = who === 'body' ? tried?.chest : tried?.[options.working()]
    out.ok = !!pose
    if (pose) {
      for (let i = 0; i < 3; i++) out.numbers[i] = pose.position[i]!
      for (let i = 0; i < 4; i++) out.numbers[3 + i] = pose.quaternion[i]!
      out.numbers[7] = tried?.swivel?.R ?? Number.NaN
      out.numbers[8] = tried?.swivel?.L ?? Number.NaN
      for (let i = 0; i < 3; i++) out.numbers[9 + i] = tried?.eye?.[i] ?? Number.NaN
      for (let i = 0; i < 3; i++) out.numbers[12 + i] = tried?.head?.[i] ?? Number.NaN
    }
    if (at >= 0) {
      prep.kept++
      prep.fresh++
    }
    return out.ok ? out.numbers : null
  }
  /** The numbers of the body's clearance into the key at `k` (`CLEARANCE_KEY` of them, `ABSENT` for a shape it lacks); the next index. */
  const clearanceInto = (out: Float64Array, k: number, clearance: BodyClearance | undefined): number => {
    for (let i = 0; i < HAND_PATH_SHAPES; i++) {
      const sphere = clearance?.spheres[i]
      for (let j = 0; j < 3; j++) out[k++] = sphere ? sphere.centre[j]! : ABSENT
      out[k++] = sphere ? sphere.radius : ABSENT
    }
    for (let i = 0; i < HAND_PATH_SHAPES; i++) {
      const capsule = clearance?.capsules[i]
      for (let j = 0; j < 3; j++) out[k++] = capsule ? capsule.from[j]! : ABSENT
      for (let j = 0; j < 3; j++) out[k++] = capsule ? capsule.to[j]! : ABSENT
      out[k++] = capsule ? capsule.radius : ABSENT
    }
    return k
  }
  /** The numbers of a hold frame into the key at `k` (27 of them, `ABSENT` for what it lacks); the next index. */
  const frameInto = (out: Float64Array, k: number, frame: HoldFrame | null | undefined): number => {
    for (let i = 0; i < 3; i++) out[k++] = frame?.position[i] ?? ABSENT
    for (let i = 0; i < 4; i++) out[k++] = frame?.quaternion[i] ?? ABSENT
    for (let i = 0; i < 3; i++) out[k++] = frame?.joint?.[i] ?? ABSENT
    out[k++] = frame?.reach ?? ABSENT
    for (let i = 0; i < 3; i++) out[k++] = frame?.chest?.position[i] ?? ABSENT
    for (let i = 0; i < 4; i++) out[k++] = frame?.chest?.quaternion[i] ?? ABSENT
    for (let i = 0; i < 3; i++) out[k++] = frame?.shell?.joint[i] ?? ABSENT
    out[k++] = frame?.shell?.near ?? ABSENT
    out[k++] = frame?.shell?.far ?? ABSENT
    out[k++] = frame?.shell?.cock ?? ABSENT
    out[k++] = frame?.strike?.near ?? ABSENT
    out[k++] = frame?.strike?.far ?? ABSENT
    out[k++] = frame?.strike?.step ?? ABSENT
    return k
  }
  const probe: { weight: number; commitStep: number; commit: StrikeCommitShares; at: number; clip: string; clipHand: ToolHand } = { weight: 1, commitStep: 0, commit, at: 0, clip: '', clipHand: 'R' }
  /**
   * Every input a decision reads, into `out`: the eye, its lens, the aim, both hold frames, the hand group the tool hangs in, the hold's targets and the grip; and, for what of the body the
   * frames don't show (the clip it plays and how far it has come in), its chest and its eye tried on the blow `attack` at the clip's start and at its strike.
   */
  const keyInto = (out: Float64Array, hand: THREE_NS.Object3D, model: THREE_NS.Object3D, attack: MeleeAttack, phases: BlowPhases): boolean => {
    camera.updateWorldMatrix(true, false)
    let k = 0
    for (let i = 0; i < 16; i++) out[k++] = camera.matrixWorld.elements[i]!
    const lens = camera as THREE_NS.PerspectiveCamera
    out[k++] = lens.fov ?? ABSENT
    out[k++] = lens.aspect ?? ABSENT
    const target = options.aimTarget?.() ?? null
    for (let i = 0; i < 3; i++) out[k++] = target ? target[i]! : ABSENT
    const working = options.bodyHold?.()
    k = frameInto(out, k, working)
    k = frameInto(out, k, options.supportBodyHold?.())
    k = clearanceInto(out, k, working?.clearance)
    hand.updateMatrixWorld(true)
    for (let i = 0; i < 16; i++) out[k++] = model.matrixWorld.elements[i]!
    const targets = options.targetsNow()
    for (const side of ['R', 'L'] as const) {
      const pose = targets?.[side]
      for (let i = 0; i < 3; i++) out[k++] = pose ? pose.position[i]! : ABSENT
      for (let i = 0; i < 4; i++) out[k++] = pose ? pose.quaternion[i]! : ABSENT
    }
    if (!options.gripNow(v.c) || !targets) return false
    out[k++] = v.c.x
    out[k++] = v.c.y
    out[k++] = v.c.z
    commitTo(attack)
    probe.clip = attack.clip
    probe.clipHand = options.working()
    for (let moment = 0; moment < 2; moment++) {
      probe.at = moment === 0 ? 0 : phases.strike
      targets.strike = probe
      const then = options.trialReach?.(targets, 'body')
      const chestThen = then?.chest
      targets.strike = null
      for (let i = 0; i < 3; i++) out[k++] = chestThen ? chestThen.position[i]! : ABSENT
      for (let i = 0; i < 4; i++) out[k++] = chestThen ? chestThen.quaternion[i]! : ABSENT
      for (let i = 0; i < 3; i++) out[k++] = then?.eye?.[i] ?? ABSENT
    }
    return k === KEY_LENGTH
  }
  /**
   * The body's commit to `attack` as it is aimed now. The trunk bends over the hips to bring the shoulders down to what is below them: at a point `LEAN_WHOLE` below the shoulder it bends all
   * its contract says, at one level with it or above not at all. Bent whatever the aim, a level swing had the shoulders 14 cm down and the hands over them.
   */
  const commitTo = (attack: MeleeAttack): void => {
    commit.hipTurn = attack.commit.hipTurn * attack.commit.turnShare
    commit.chestTurn = attack.commit.chestTurn * attack.commit.turnShare
    commit.followTurn = attack.commit.followTurn
    commit.lean = attack.commit.lean
    const working = options.bodyHold?.()
    if (!working?.strike) return
    camera.getWorldPosition(v.origin)
    const target = options.aimTarget?.() ?? null
    if (target) v.direction.fromArray(target).sub(v.origin)
    else camera.getWorldDirection(v.direction)
    const seen = target ? v.direction.length() : Infinity
    v.direction.normalize()
    v.pivot.fromArray(working.joint ?? working.position)
    const along = Math.min(seen, alongTo(working.strike.far))
    const below = v.pivot.y - (v.origin.y + v.direction.y * along)
    commit.lean *= Math.max(0, Math.min(1, below / working.strike.far / LEAN_WHOLE))
  }
  const keyIsKept = (): boolean => {
    for (let i = 0; i < KEY_LENGTH; i++) if (liveKey[i] !== prepKey[i]) return false
    return true
  }
  const forgetPrepared = (): void => {
    prep.ready = false
    prep.marching = false
    prep.kept = 0
    prep.keyLength = 0
  }
  /** Whether the prepared decision has work left: its inputs read again, and started over on a change. */
  const preparing = (): boolean => {
    if (!prep.attack || !prep.hand || !prep.model || !prep.phases || blow.attack || !options.trialReach) return false
    if (!keyInto(liveKey, prep.hand, prep.model, prep.attack, prep.phases)) return false
    if (prep.keyLength === 0 || !keyIsKept()) {
      prepKey.set(liveKey)
      prep.keyLength = KEY_LENGTH
      prep.ready = false
      prep.marching = false
      prep.kept = 0
    }
    return !prep.ready
  }
  /** One unit of the prepared decision: it runs on from the trials it kept until it is made or the frame's time is spent. */
  const runPrepared = (deadline: number, clock: () => number): number => {
    // the recovery of a blow that started before its march was done
    if (blow.attack) {
      marchOn(deadline, clock)
      return 1
    }
    prep.checked = true
    if (!preparing()) return 1
    const hand = prep.hand!
    preparedHand.position.copy(hand.position)
    preparedHand.quaternion.copy(hand.quaternion)
    blow.attack = prep.attack
    blow.phases = impactOnStep(prep.phases!, onStep.blow)
    blow.duration = prep.duration
    blow.model = prep.model
    blow.id = prep.id
    strikePointOf(THREE, prep.model!, prep.attack!.with, local.strike)
    edgeDirectionOf(THREE, prep.model!, prep.id, local.edge)
    prep.on = true
    prep.calls = 0
    prep.fresh = 0
    prep.deadline = deadline
    prep.clock = clock
    try {
      if (!prep.marching) prep.decided = decide(hand)
      prep.marching = true
      prep.ready = marchOn(deadline, clock)
    } catch (error) {
      if (error !== OUT_OF_TIME) throw error
    } finally {
      prep.on = false
      prep.clock = null
      blow.attack = null
      blow.model = null
      blow.hand = null
      hand.position.copy(preparedHand.position)
      hand.quaternion.copy(preparedHand.quaternion)
      hand.updateMatrixWorld(true)
    }
    return 1
  }
  const clockNow = (): number => performance.now()
  const queue: DeferredQueue = {
    id: DEFERRED_QUEUE_ID.BLOW_DECISION,
    // the key is read in `run`, on the frame's budget: here only whether a read or a decision is due
    pending: () => (blow.attack ? (marched.work ? 1 : 0) : prep.attack && prep.hand && prep.model && prep.phases && options.trialReach && (!prep.checked || !prep.ready) ? 1 : 0),
    run: (deadline, clock) => runPrepared(deadline, clock),
    flush: () => {
      runPrepared(Infinity, clockNow)
    },
  }

  /** The chest the body has at `at` seconds into the blow, committed with the hips stepped in by `step`: the body's own trial. */
  const chestAt = (at: number, step: number, out: ChestScratch): boolean => {
    const targets = options.targetsNow()
    if (!targets || !options.trialReach) return false
    trial.at = at
    trial.commitStep = step
    bodyAsk.working = targets.working
    bodyAsk.strike = trial
    const tried = ask(bodyAsk, 'body')
    bodyAsk.strike = null
    if (!tried) return false
    out.position.fromArray(tried, 0)
    out.quaternion.fromArray(tried, 3)
    view.tried.fromArray(tried, 9)
    view.head.fromArray(tried, 12)
    return true
  }
  /** The chests of the blow's moments for a step: tried once per step (the decision probes a few distances at the same one). */
  const triedFor = (step: number): void => {
    if (step === reach.trialStep) return
    reach.trialStep = step
    const phases = blow.phases!
    const before = (phases.impact - phases.strike) / HAND_PATH_SAMPLES.strike
    // a body that lends no trial is the chest as it is now through the whole blow: the trunk gives none of the stroke's turn
    for (const [at, out] of [[phases.strike, chest.strike], [phases.impact, chest.impact], [phases.impact - before, chest.before], [phases.recover, chest.recover]] as const) {
      if (!chestAt(at, step, out)) {
        out.position.copy(chest.now.position)
        out.quaternion.copy(chest.now.quaternion)
      }
    }
  }
  /** The chests of the decided blow's moments (`trunk`), the body tried at each, and the first person's view as they see it; no view in the third person or with a camera that is no perspective one. */
  const viewsOf = (): void => {
    const lens = camera as THREE_NS.PerspectiveCamera
    view.on = options.firstPerson?.() === true && lens.isPerspectiveCamera === true
    camera.getWorldPosition(view.eye)
    camera.getWorldQuaternion(view.turn)
    const tanV = Math.tan((lens.fov * Math.PI) / 360) * VIEW_SHARE
    const phases = blow.phases!
    const marks = [0, phases.strike, phases.impact, phases.recover, blow.duration] as const
    q.b.copy(chest.impact.quaternion).invert()
    const inverse = swing.turn.copy(q.b)
    for (let k = 0; k < VIEW_MOMENTS; k++) {
      const mark = Math.min(marks.length - 2, Math.floor(k / VIEW_BETWEEN))
      const time = marks[mark]! + ((marks[mark + 1]! - marks[mark]!) * (k - mark * VIEW_BETWEEN)) / VIEW_BETWEEN
      view.times[k] = time
      const at = k === 0 || k === VIEW_MOMENTS - 1 || !chestAt(time, decision.commitStep, view.chest) ? chest.now : view.chest
      trunk[k]!.quaternion.copy(inverse).multiply(at.quaternion)
      trunk[k]!.position.copy(at.position).sub(chest.impact.position).applyQuaternion(inverse)
      const ball = input.clearance.spheres[0]
      if (at !== chest.now && !Number.isNaN(view.head.x)) pointIn(at, view.head, heads[k]!)
      else if (ball) heads[k]!.fromArray(ball.centre)
      if (!view.on) continue
      // the eye goes with the body in part, as the body says it then
      pointIn(at, at === chest.now || Number.isNaN(view.tried.x) ? view.eye : view.tried, v.b)
      for (let i = 0; i < 5; i++) {
        const side = i % 2 === 0 ? 1 : -1
        v.a.set(i < 2 ? side : 0, i === 2 || i === 3 ? side : 0, i === 4 ? -1 : -(i < 2 ? tanV * lens.aspect : tanV)).normalize().applyQuaternion(view.turn)
        const plane = view.planes[k]![i]!
        directionIn(at, v.a, v.a).toArray(plane.normal)
        plane.offset = -v.a.dot(v.b) - (i === 4 ? VIEW_NEAR : 0)
      }
    }
  }
  /** The head's ball (`input.clearance`) and the view's sides (`view.at`) at `time` seconds into the blow: between the two moments tried around it. */
  const momentAt = (time: number): void => {
    let k = 1
    while (k < VIEW_MOMENTS - 1 && view.times[k]! < time) k++
    const span = view.times[k]! - view.times[k - 1]!
    const share = span > 0 ? Math.max(0, Math.min(1, (time - view.times[k - 1]!) / span)) : 1
    const ball = input.clearance.spheres[0]
    if (ball) v.b.lerpVectors(heads[k - 1]!, heads[k]!, share).toArray(ball.centre)
    if (!view.on) return
    view.at = view.between
    for (let i = 0; i < view.at.length; i++) {
      const plane = view.at[i]!
      const from = view.planes[k - 1]![i]!
      const to = view.planes[k]![i]!
      for (let j = 0; j < 3; j++) plane.normal[j] = from.normal[j]! + (to.normal[j]! - from.normal[j]!) * share
      plane.offset = from.offset + (to.offset - from.offset) * share
    }
  }
  /** `momentAt` at `time` kept as moment `k` of `table`, for `momentOf`. */
  const keepMoment = (table: typeof moments.stroke, k: number, time: number): void => {
    momentAt(time)
    const ball = input.clearance.spheres[0]
    if (ball) for (let i = 0; i < 3; i++) table.balls[k * 3 + i] = ball.centre[i]!
    if (!view.on) return
    for (let i = 0; i < view.at.length; i++) {
      const plane = table.planes[k]![i]!
      for (let j = 0; j < 3; j++) plane.normal[j] = view.at[i]!.normal[j]!
      plane.offset = view.at[i]!.offset
    }
  }
  /** What `momentAt` says at moment `k` of `table`, read back. */
  const momentOf = (table: typeof moments.stroke, k: number): void => {
    const centre = input.clearance.spheres[0]?.centre as Writable<Vec3> | undefined
    if (centre) for (let i = 0; i < 3; i++) centre[i] = table.balls[k * 3 + i]!
    if (view.on) view.at = table.planes[k]!
  }
  /** Takes the working palm `palm` (chest-local) into the view of `momentAt`, straight to the side it is past: how far it was out of it (metres), 0 inside. */
  const intoView = (palm: THREE_NS.Vector3): number => {
    let most = 0
    for (const { normal, offset } of view.at) {
      const past = -(palm.x * normal[0] + palm.y * normal[1] + palm.z * normal[2] + offset)
      if (past <= 0) continue
      most = Math.max(most, past)
      palm.addScaledVector(v.a.fromArray(normal), past / v.a.lengthSq())
    }
    return most
  }
  /** How far (m) the palm `palm` could come down before it is out of the view of `momentAt`: with the eye turned up, the lowest a hand is seen at is over the shoulders already. */
  const overView = (palm: THREE_NS.Vector3): number => {
    if (!view.on) return Infinity
    const { normal, offset } = view.at[VIEW_BOTTOM]!
    return normal[1] > 0 ? (palm.x * normal[0] + palm.y * normal[1] + palm.z * normal[2] + offset) / normal[1] : 0
  }
  /** `world` into the frame of the chest `c` (a point), into `out`. */
  const pointIn = (c: ChestScratch, world: THREE_NS.Vector3, out: THREE_NS.Vector3): THREE_NS.Vector3 => out.copy(world).sub(c.position).applyQuaternion(chest.inverse.copy(c.quaternion).invert())
  const directionIn = (c: ChestScratch, world: THREE_NS.Vector3, out: THREE_NS.Vector3): THREE_NS.Vector3 => out.copy(world).applyQuaternion(chest.inverse.copy(c.quaternion).invert())

  /** The tool's own measures from the model: length to the striking point, back to the butt, half its width, the support hand's slide along it. */
  const measureTool = (model: THREE_NS.Object3D): void => {
    local.along.copy(local.strike).sub(local.grip)
    tool.length = local.along.length()
    local.along.normalize()
    // the model's own frame: its length, its edge square to it (as the stroke lays it, `createStrikeStroke`)
    v.edge.copy(local.edge).addScaledVector(local.along, -local.edge.dot(local.along))
    if (v.edge.lengthSq() < 1e-10) v.edge.set(0, 0, 1).addScaledVector(local.along, -local.along.z)
    v.edge.normalize()
    local.edgeSquare.copy(v.edge)
    q.model.setFromRotationMatrix(basis.makeBasis(local.along, v.up.crossVectors(v.edge, local.along), v.edge)).invert()
    const box = farQuarterOf(THREE, model, -Infinity)
    let butt = 0
    for (let corner = 0; corner < 8; corner++) {
      v.a.set(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z)
      butt = Math.max(butt, v.b.copy(local.grip).sub(v.a).dot(local.along))
    }
    tool.butt = butt
    box.getSize(v.a)
    tool.halfWidth = Math.min(v.a.x, v.a.y, v.a.z) / 2
    // the tool as rods, on its own middle and not on the grip's line to its striking point (an axe's is a hand off its haft): the haft end to end and, where the far end is a head, two across it
    const long = v.a.x >= v.a.z ? 'x' : 'z'
    const [haft, near, far] = tool.rods
    haft!.from.copy(local.grip)[long] = box.min[long]
    haft!.to.copy(local.grip)[long] = box.max[long]
    strikePointOf(THREE, model, 'point', local.end)
    local.whole.copy(local.end).sub(strikePointOf(THREE, model, 'pommel', v.b)).normalize()
    tool.edged = !!defaultWeaponProps().get(blow.id)?.edge
    tool.rodCount = 1
    if (long === 'x') {
      const head = farQuarterOf(THREE, model, box.max.x - v.a.x * HEAD_SHARE)
      const across = head.max.y - head.min.y >= head.max.z - head.min.z ? 'y' : 'z'
      if (head.max[across] - head.min[across] > HEAD_WIDTHS * 2 * tool.halfWidth) {
        tool.rodCount = 3
        for (const [part, share] of [[near!, 0.25], [far!, 0.75]] as const) {
          head.getCenter(part.from).setX(head.min.x + (head.max.x - head.min.x) * share)
          part.to.copy(part.from)[across] = head.max[across]
          part.from[across] = head.min[across]
        }
      }
    }
    reach.twoHands = options.slideNow(slide)
    if (!reach.twoHands) {
      input.slide = null
      return
    }
    const palm = options.supportBodyHold?.()?.shell?.bones?.palm ?? 0
    // the support hand holds the haft `σ` from the working grip toward the butt, along the haft and on its own side of it (`HandPathSlide`)
    haftOnTool.way.copy(slide.haft)
    const from = v.a.copy(local.grip).sub(slide.from).dot(slide.haft)
    const to = v.b.copy(local.grip).sub(slide.to).dot(slide.haft)
    slideRange.min = Math.min(from, to)
    slideRange.max = Math.max(from, to)
    const rest = v.a.copy(local.grip).sub(slide.rest).dot(slide.haft)
    slideRange.rest = Math.max(slideRange.min, Math.min(slideRange.max, rest))
    // reached for with the wrist, a palm's length back along the fingers of the hand as it closes on the haft
    haftOnTool.aside.copy(slide.rest).addScaledVector(slide.haft, rest).sub(local.grip).addScaledVector(slide.fingers, -palm)
    input.slide = slideRange
  }

  /** The hands' path that lands the striking part `distance` along the aim, solved into `handPath`, and whether the body lands it. */
  const fits = (distance: number, probe: Readonly<StrikeProbe>): StrikeFit => {
    const attack = blow.attack!
    triedFor(probe.commitStep)
    const thrust = attack.stroke.path === 'thrust'
    v.point.copy(v.origin).addScaledVector(v.direction, distance)
    pointIn(chest.impact, v.point, local.point)
    directionIn(chest.impact, v.direction, v.a)
    input.aim[0] = v.a.x
    input.aim[1] = v.a.y
    input.aim[2] = v.a.z
    v.centre.fromArray(workingShell.joint)
    if (attack.stroke.pivot === 'shoulders' && input.support) v.centre.add(v.b.fromArray(supportShell.joint)).multiplyScalar(0.5)
    input.centre[0] = v.centre.x
    input.centre[1] = v.centre.y
    input.centre[2] = v.centre.z
    // the tool as the working arm holds it on the point (§2.4 rev. 4); the sweep's plane is the held tool's length and its edge. No hold the arm gives leads with its edge (a
    // thrust: its point): the impact is past or inside the arm, as its grip says
    const asked = impactAt(distance, probe.commitStep) ?? impacts.all[impacts.count++ % IMPACTS_KEPT]!
    if (asked.distance === distance && asked.step === probe.commitStep) {
      sweepOf(attack)
      v.tool.copy(asked.tool)
      v.edge.copy(asked.edge)
      v.grip.copy(asked.grip)
      hold.unreached = asked.unreached
    } else {
      asked.distance = Number.NaN
      asked.verdict = null
      asked.leads = holdAtImpact(attack, probe.commitStep)
      asked.distance = distance
      asked.step = probe.commitStep
      asked.unreached = hold.unreached
      asked.tool.copy(v.tool)
      asked.edge.copy(v.edge)
      asked.grip.copy(v.grip)
    }
    const { leads } = asked
    impact.tool[0] = v.tool.x
    impact.tool[1] = v.tool.y
    impact.tool[2] = v.tool.z
    impact.grip[0] = v.grip.x
    impact.grip[1] = v.grip.y
    impact.grip[2] = v.grip.z
    if (input.slide) {
      haftOf(v.tool, v.edge)
      v.haft.toArray(slideRange.haft)
      v.beside.toArray(slideRange.aside)
    }
    if (thrust) axisOf(v.tool)
    else axisAcross()
    holdPort.impactEdge[0] = v.edge.x
    holdPort.impactEdge[1] = v.edge.y
    holdPort.impactEdge[2] = v.edge.z
    turn.trunk = twistAbout(q.a.copy(chest.impact.quaternion).invert().multiply(chest.strike.quaternion), v.axis)
    turn.trunkFollow = twistAbout(q.a.copy(chest.impact.quaternion).invert().multiply(chest.recover.quaternion), v.axis)
    // the chest at the strike's start as the impact's chest sees it: the trunk's own motion over the strike
    q.a.copy(chest.impact.quaternion).invert().multiply(chest.strike.quaternion)
    trunkMotion.turn[0] = q.a.x
    trunkMotion.turn[1] = q.a.y
    trunkMotion.turn[2] = q.a.z
    trunkMotion.turn[3] = q.a.w
    pointIn(chest.impact, chest.strike.position, v.a)
    trunkMotion.shift[0] = v.a.x
    trunkMotion.shift[1] = v.a.y
    trunkMotion.shift[2] = v.a.z
    // each table's elbows start from the arm's own, not from another distance's samples
    for (const sampled of sampleSwivels) sampled.step = Number.NaN
    solveHandPath(input, handPath)
    blow.hand?.updateMatrixWorld(true)
    // a table fits when the path does (`HandPath.fits`: reached, every sample held when the arm is asked) and swings as its stroke asks: one that holds none of a turn asked is no blow
    let verdict: StrikeFit
    if (handPath.fits && (turn.windUp <= NO_TURN || handPath.turnEffective > NO_TURN || reach.trunkSwings) && leads) verdict = 'fits'
    // no hold of the tool on the point is in the arms' reach: the point is past them
    else if (hold.unreached) verdict = 'too-far'
    else verdict = beyondReach(v.grip) ? 'too-far' : 'too-near'
    if (!input.hold && !reach.trunkSwings) asked.verdict = verdict
    return verdict
  }
  /** The impact already asked at `distance` with the hips stepped in by `step` (`impacts`), or none. */
  const impactAt = (distance: number, step: number): (typeof impacts.all)[number] | undefined => {
    for (let i = Math.min(impacts.count, IMPACTS_KEPT) - 1; i >= 0; i--) if (impacts.all[i]!.distance === distance && impacts.all[i]!.step === step) return impacts.all[i]
    return undefined
  }
  /** No impact asked: the aim's line, or the body it is asked of, is another. */
  const forgetImpacts = (): void => {
    impacts.count = 0
    for (const each of impacts.all) each.distance = Number.NaN
  }
  /** The family's sweep at the impact, chest-local, into `v.sweep`. */
  const sweepOf = (attack: MeleeAttack): void => {
    if (attack.stroke.sweep) sweepInto(attack.stroke.sweep, v.direction, options.working() === 'L', v.sweep)
    else v.sweep.set(0, 1, 0)
    directionIn(chest.impact, v.sweep, v.sweep)
  }
  /**
   * The tool at the impact as the working arm holds it (§2.4 rev. 4), chest-local: its length `v.tool`, its edge `v.edge`, the grip `v.grip` behind the point on it; true when its edge
   * goes the family's way (a thrust: its point along the aim) by at least `CHORD_LEAD`. A swing asks the edge along the family's sweep with the tool turned round it, a thrust the point
   * along the aim with the edge turned round it; the arm (the body's trial at the impact: its reach, the wrist's cock and swing limits, the forearm's twist) answers each with the turn
   * it holds, and the answer whose edge (point) leads most, its grip behind the point inside the arm's shell, is asked once more with its head on the point and laid as the arm holds
   * it then. A body that lends no trial holds it along the arc's radius (a thrust: the aim) with the edge along the sweep.
   */
  const holdAtImpact = (attack: MeleeAttack, step: number): boolean => {
    const thrust = attack.stroke.path === 'thrust'
    sweepOf(attack)
    // the way the striking part goes in (`hold.way`)
    if (thrust) hold.way.fromArray(input.aim)
    else hold.way.copy(v.sweep)
    askAlong(thrust, 0)
    holdTurned(thrust, 0, 0)
    hold.unreached = false
    const hand = blow.hand
    if (!options.trialReach || !hand) return true
    kept.position.copy(hand.position)
    kept.quaternion.copy(hand.quaternion)
    // round the whole circle, nearest the radius first (a tie keeps it), then halving about the best
    noted.count = 0
    let best = Number.NaN
    let bestLead = -Infinity
    for (let k = 0; k < HOLD_STEPS; k++) {
      const angle = ((k + 1) >> 1) * (k & 1 ? 1 : -1) * ((2 * Math.PI) / HOLD_STEPS)
      const lead = noteHold(thrust, angle, 0, step)
      if (lead > bestLead + 1e-9) {
        bestLead = lead
        best = angle
      }
    }
    // no hold square to the way leads: the tool aslant to it, the edge still leading (a chop drawn as it lands), round the circle again at each slant, the least first
    let slant = 0
    for (let k = 1; k <= HOLD_SLANTS && bestLead < CHORD_LEAD; k++) {
      for (let sign = -1; sign <= 1; sign += 2) {
        for (let j = 0; j < HOLD_STEPS; j++) {
          const angle = ((j + 1) >> 1) * (j & 1 ? 1 : -1) * ((2 * Math.PI) / HOLD_STEPS)
          const lead = noteHold(thrust, angle, sign * k * HOLD_SLANT, step)
          if (lead > bestLead + 1e-9) {
            bestLead = lead
            best = angle
            slant = sign * k * HOLD_SLANT
          }
        }
      }
    }
    for (let refine = 1, size = Math.PI / HOLD_STEPS; refine <= HOLD_REFINE && !Number.isNaN(best); refine++, size /= 2) {
      const from = best
      for (let sign = -1; sign <= 1; sign += 2) {
        const lead = heldLead(thrust, from + sign * size, slant, step)
        if (lead > bestLead + 1e-9) {
          bestLead = lead
          best = from + sign * size
        }
      }
    }
    // then the wrist's cock about that turn, within its range (`ArmShell.cock`)
    let bestCock = slant
    for (let k = 1; k <= HOLD_COCKS && !Number.isNaN(best); k++) {
      for (let sign = -1; sign <= 1; sign += 2) {
        const cock = slant + (sign * k * workingShell.cock) / (2 * HOLD_COCKS)
        const lead = heldLead(thrust, best, cock, step)
        if (lead > bestLead + 1e-9) {
          bestLead = lead
          bestCock = cock
        }
      }
    }
    let leads = bestLead > -Infinity
    hold.unreached = !leads
    if (leads) {
      heldLead(thrust, best, bestCock, step)
      leads = settleHold(thrust, step, false)
      // the best hold once settled may not lead (the wrist moves round the point with the tool): the next best ones, on the sweep, then on the ways open round to the aim
      for (let open = 0; open < (thrust ? 1 : 2) && !leads; open++) {
        // no edge asked near the sweep comes out ahead: the ones between it and the aim are asked too
        for (let k = 1; k <= HOLD_OPEN && open; k++) {
          askAlong(thrust, (k * Math.PI) / (2 * HOLD_OPEN))
          for (let j = 0; j < HOLD_STEPS; j++) for (let i = -HOLD_SLANTS; i <= HOLD_SLANTS; i++) noteHold(thrust, (j * 2 * Math.PI) / HOLD_STEPS, i * HOLD_SLANT, step)
        }
        for (let tries = 0; tries < HOLD_RETRIES && !leads; tries++) {
          let next = -1
          for (let i = 0; i < noted.count; i++) {
            const lead = open ? holds[i]!.open : holds[i]!.lead
            if (lead >= CHORD_LEAD && (next < 0 || lead > (open ? holds[next]!.open : holds[next]!.lead))) next = i
          }
          if (next < 0) break
          const { angle, cock, turn } = holds[next]!
          askAlong(thrust, turn)
          if (open) holds[next]!.open = -Infinity
          else holds[next]!.lead = -Infinity
          heldLead(thrust, angle, cock, step)
          leads = settleHold(thrust, step, open === 1)
        }
      }
      // none leads: the best one, as the arm holds it
      if (!leads) {
        askAlong(thrust, 0)
        heldLead(thrust, best, bestCock, step)
        settleHold(thrust, step, false)
      }
    } else holdTurned(thrust, 0, 0)
    hand.position.copy(kept.position)
    hand.quaternion.copy(kept.quaternion)
    hand.updateMatrixWorld(true)
    return leads
  }
  /** The search asks the edge (a thrust: the point) along the way turned `turn` from the sweep to the aim (`hold.ask`), with two axes across it, the first from the radius (a thrust: the sweep). */
  const askAlong = (thrust: boolean, turn: number): void => {
    hold.turn = turn
    hold.ask.copy(hold.way).multiplyScalar(Math.cos(turn)).addScaledVector(v.a.fromArray(input.aim), Math.sin(turn)).normalize()
    hold.first.copy(thrust ? v.sweep : v.a.copy(local.point).sub(v.centre)).addScaledVector(hold.ask, -hold.first.dot(hold.ask))
    if (hold.first.lengthSq() < 1e-10) hold.first.set(0, 1, 0).addScaledVector(hold.ask, -hold.ask.y)
    hold.first.normalize()
    hold.second.crossVectors(hold.ask, hold.first)
  }
  /**
   * How far the held edge (`edge`, unit) leads the way the striking part may go in: the family's sweep, or, `open`, any way from it round to the aim. A chop on a point at the
   * height of the face comes in down and forward: with the fist over the shoulder no arm holds the edge straight down there, it holds it ahead. A tool whose striking end is held
   * behind the fist (`length`, unit, against the aim) leads less than any whose end is ahead: it would meet what is aimed at with the hand.
   */
  const leadOf = (edge: THREE_NS.Vector3, length: THREE_NS.Vector3, open: boolean): number => {
    const behind = v.across.fromArray(input.aim).dot(length) < 0 ? 1 : 0
    const along = edge.dot(hold.way)
    const ahead = open ? edge.dot(v.across) : 0
    return (ahead <= 0 ? along : along <= 0 ? ahead + along : Math.sqrt(along * along + ahead * ahead)) - behind
  }
  /** Notes a hold of the impact's search and how far it leads (`heldLead`): on the sweep, and on the ways open round to the aim. */
  const noteHold = (thrust: boolean, angle: number, cock: number, step: number): number => {
    const lead = heldLead(thrust, angle, cock, step)
    if (lead === -Infinity) return lead
    const at = (holds[noted.count] ??= { angle: 0, cock: 0, turn: 0, lead: 0, open: 0 })
    noted.count++
    at.angle = angle
    at.cock = cock
    at.turn = hold.turn
    at.lead = lead
    at.open = thrust ? lead : leadOf(v.heldEdge, v.held, true)
    return lead
  }
  /**
   * The hold asked (`v.tool`, `v.edge`, `v.grip`) asked again with its head on the point and laid as the arm holds it there, until the arm gives back the tool it is asked (the
   * table's samples are asked the same): nothing turns it after this. Whether it leads then (`leadOf`).
   */
  const settleHold = (thrust: boolean, step: number, open: boolean): boolean => {
    heldInto()
    hold.settled = false
    for (let settle = 0; settle < HOLD_SETTLE; settle++) {
      if (!heldAt(blow.hand!, step)) return false
      heldInto()
      if (2 * Math.acos(Math.min(1, Math.abs(q.a.w))) > HELD_TURN_SLACK) continue
      hold.settled = true
      break
    }
    return hold.settled && heldInShells(v.grip, v.tool, v.edge) && (thrust ? v.tool.dot(hold.way) : leadOf(v.edge, v.tool, open)) >= CHORD_LEAD
  }
  /** The tool asked at the impact turned `angle` round its striking way (`hold`): its length, edge and grip into `v.tool`, `v.edge`, `v.grip`. */
  const holdTurned = (thrust: boolean, angle: number, cock: number): void => {
    v.cocked.copy(hold.first).multiplyScalar(Math.cos(angle)).addScaledVector(hold.second, Math.sin(angle))
    if (thrust) {
      v.tool.copy(hold.ask)
      v.edge.copy(v.cocked)
    } else {
      v.tool.copy(v.cocked)
      v.edge.copy(hold.ask)
    }
    // the wrist's cock turns the tool and its edge together about the fist's axis across both
    if (cock !== 0) {
      v.across.crossVectors(v.edge, v.tool).normalize()
      v.tool.applyAxisAngle(v.across, cock)
      v.edge.applyAxisAngle(v.across, cock)
    }
    v.grip.copy(local.point).addScaledVector(v.tool, -tool.length)
  }
  /** The tool the arm held (`heldAt`) laid as asked: its length, its edge square to it, its grip behind the point. */
  const heldInto = (): void => {
    v.tool.copy(v.held)
    v.edge.copy(v.heldEdge).addScaledVector(v.tool, -v.heldEdge.dot(v.tool)).normalize()
    v.grip.copy(local.point).addScaledVector(v.tool, -tool.length)
  }
  /**
   * How far the edge (a thrust: the point) of the tool the working arm holds, asked at `angle` (`holdTurned`), leads the way the striking part goes in; the held tool in `v.held`,
   * `v.heldEdge`. −Infinity where the arm does not answer or the grip behind the point on the held tool is outside its shell.
   */
  const heldLead = (thrust: boolean, angle: number, cock: number, step: number): number => {
    holdTurned(thrust, angle, cock)
    if (!heldAt(blow.hand!, step)) return -Infinity
    // the arm asked again for the tool it gave holds it only with its wrist, carried round the point with the tool, still in reach
    if (impactArm.spec && !wristInReach(impactArm.hand.sub(local.point).applyQuaternion(q.a).add(local.point))) return -Infinity
    // its edge square to its length, as it is laid (`heldInto`)
    v.heldEdge.addScaledVector(v.held, -v.heldEdge.dot(v.held)).normalize()
    if (!heldInShells(v.b.copy(local.point).addScaledVector(v.held, -tool.length), v.held, v.heldEdge)) return -Infinity
    return thrust ? v.held.dot(hold.way) : leadOf(v.heldEdge, v.held, false)
  }
  /** The haft's way and the support's wrist off the working grip (`haftOnTool`) with the tool turned as `turn` (chest-local, the model's), into `v.haft` and `v.beside`. */
  const haftTurned = (turn: THREE_NS.Quaternion): void => {
    v.haft.copy(haftOnTool.way).applyQuaternion(turn)
    v.beside.copy(haftOnTool.aside).applyQuaternion(turn)
  }
  /** The same for a tool of length `along` and edge `edge` (chest-local, unit, square). */
  const haftOf = (along: THREE_NS.Vector3, edge: THREE_NS.Vector3): void =>
    haftTurned(q.haft.setFromRotationMatrix(basis.makeBasis(along, v.up.crossVectors(edge, along), edge)).multiply(q.model))
  /** How far the support's wrist is past its arm's reach at the place of the haft (`v.haft`, `v.beside`) nearest its shoulder, the working grip at `grip`; 0 within it. */
  const supportShort = (grip: THREE_NS.Vector3): number => {
    v.a.copy(grip).add(v.beside).sub(v.shell.fromArray(supportShell.joint))
    const nearest = Math.max(slideRange.min, Math.min(slideRange.max, v.a.dot(v.haft)))
    return Math.max(0, v.a.addScaledVector(v.haft, -nearest).length() - supportShell.far)
  }
  /**
   * Whether a tool held at `grip` along `along` with its edge `edge` (chest-local, unit) is in the arms' reach: the grip in the working arm's shell and, with two hands, some place on the haft the support
   * slides to (`slideRange`) in the support's.
   */
  const heldInShells = (grip: THREE_NS.Vector3, along: THREE_NS.Vector3, edge: THREE_NS.Vector3): boolean => {
    const working = grip.distanceTo(v.a.fromArray(workingShell.joint))
    if (working > workingShell.far || working < workingShell.near) return false
    if (!input.support || !input.slide) return true
    haftOf(along, edge)
    if (supportShort(grip) > 0) return false
    return supportFolded(grip) <= 0
  }
  /** Poses the impact asked (`v.grip`, `v.tool`, `v.edge`) and reads the tool the arm holds there into `v.held` and `v.heldEdge` (chest-local), the arm's turn of the hand into `q.a`; false when the body does not answer. */
  const heldAt = (hand: THREE_NS.Object3D, step: number): boolean => {
    pose.quaternion.setFromRotationMatrix(basis.makeBasis(v.tool, v.up.crossVectors(v.edge, v.tool), v.edge)).multiply(q.model).premultiply(chest.impact.quaternion)
    pose.grip.copy(v.grip).applyQuaternion(chest.impact.quaternion).add(chest.impact.position)
    toward(hand)
    const targets = options.targetsNow()
    const asked = targets?.[options.working()]
    if (!targets || !asked) return false
    if (impactArm.spec) return heldOnChain(asked)
    trial.at = blow.phases!.impact
    trial.commitStep = step
    targets.strike = trial
    const gave = ask(targets, 'drawn')
    targets.strike = null
    if (!gave) return false
    q.a.fromArray(gave, 3).multiply(q.b.fromArray(asked.quaternion).invert())
    directionIn(chest.impact, v.held.copy(v.tool).applyQuaternion(chest.impact.quaternion).applyQuaternion(q.a), v.held).normalize()
    directionIn(chest.impact, v.heldEdge.copy(v.edge).applyQuaternion(chest.impact.quaternion).applyQuaternion(q.a), v.heldEdge).normalize()
    return true
  }
  /** Whether the chain's wrist gets to `wrist` (chest-local) within `ON_CHAIN`: the arm with its elbow at its least bend and the shoulder blade slid, or folded. */
  const wristInReach = (wrist: THREE_NS.Vector3): boolean => {
    const spec = impactArm.spec!
    const off = Math.hypot(wrist.x - impactArm.shoulder[0], wrist.y - impactArm.shoulder[1], wrist.z - impactArm.shoulder[2])
    return off <= armReachOf(spec, spec.bendMin) + (spec.protraction ?? 0) + ON_CHAIN && off >= armReachOf(spec, spec.bendMax) - ON_CHAIN
  }
  /**
   * `heldAt` on the chain the arm draws (§13.3.1): the hand asked for the impact's tool (`asked`, world) in the impact's chest, solved free on the working arm's chain
   * (`armStep`, dt = Infinity, the joints' limits and reach); the tool that hand holds into `v.held`, `v.heldEdge` and the hand's turn gap into `q.a`, as `heldAt` gives them. False
   * where the chain's wrist falls short of the asked one by more than `ON_CHAIN`: the impact is out of the arm, and the decision moves it (the body's step, then along the aim).
   */
  const heldOnChain = (asked: Readonly<HandPose>): boolean => {
    const arm = impactArm
    pointIn(chest.impact, arm.hand.fromArray(asked.position), arm.hand)
    arm.turn.copy(chest.impact.quaternion).invert().multiply(q.b.fromArray(asked.quaternion))
    // the wrist: the palm's length back from the middle of the palm along the hand's x
    arm.hand.addScaledVector(v.a.set(1, 0, 0).applyQuaternion(arm.turn), -arm.palm)
    if (!wristInReach(arm.hand)) return false
    const target = arm.target
    target[0] = arm.hand.x
    target[1] = arm.hand.y
    target[2] = arm.hand.z
    target[3] = arm.turn.x
    target[4] = arm.turn.y
    target[5] = arm.turn.z
    target[6] = arm.turn.w
    // the swivel counted on the impact's own line, as the march counts it (`marchTrack`): the same arm in the same ranges
    lineInto(target, arm.shoulder, arm.reference)
    arm.seed.fill(0)
    arm.seed[0] = target[0]!
    arm.seed[1] = target[1]!
    arm.seed[2] = target[2]!
    armStep(arm.spec!, arm.shoulder, arm.seed, 0, target, 0, Infinity, arm.state, 0, arm.residual, 0)
    armForward(arm.spec!, arm.shoulder, arm.state, 0, arm.fk, 0)
    q.a.set(arm.fk[6]!, arm.fk[7]!, arm.fk[8]!, arm.fk[9]!).multiply(q.b.copy(arm.turn).invert())
    v.held.copy(v.tool).applyQuaternion(q.a).normalize()
    v.heldEdge.copy(v.edge).applyQuaternion(q.a).normalize()
    return true
  }
  /** The unit line from `shoulder` to the wrist of `target` into `out`; false where they are one point (`out` kept). */
  const lineInto = (target: Float64Array, shoulder: Readonly<Vec3>, out: Vec3): boolean => {
    const x = target[0]! - shoulder[0]
    const y = target[1]! - shoulder[1]
    const z = target[2]! - shoulder[2]
    const length = Math.sqrt(x * x + y * y + z * z)
    if (length < 1e-6) return false
    out[0] = x / length
    out[1] = y / length
    out[2] = z / length
    return true
  }
  /** The swing's axis across the held tool and its edge (`ê × û`): the striking part comes into the impact along the edge. */
  const axisAcross = (): void => {
    v.axis.crossVectors(v.edge, v.tool).normalize()
    input.axis[0] = v.axis.x
    input.axis[1] = v.axis.y
    input.axis[2] = v.axis.z
  }
  /** The arc's axis (chest-local, into `v.axis` and the input): turning about it by a positive angle winds the hands back against the sweep. */
  const axisOf = (radial: THREE_NS.Vector3): void => {
    v.axis.crossVectors(v.sweep, radial)
    // a sweep along the radius (a thrust's none) turns about any line across it
    if (v.axis.lengthSq() < 1e-10) v.axis.set(1, 0, 0).cross(radial)
    if (v.axis.lengthSq() < 1e-10) v.axis.set(0, 0, 1).cross(radial)
    v.axis.normalize()
    input.axis[0] = v.axis.x
    input.axis[1] = v.axis.y
    input.axis[2] = v.axis.z
  }
  /** Whether an impact the arms do not land is past them (else inside their fold): the working grip `grip` (chest-local) against its shell, then the haft against the support's. */
  const beyondReach = (grip: THREE_NS.Vector3): boolean => {
    const working = grip.distanceTo(v.a.fromArray(workingShell.joint))
    if (working > workingShell.far) return true
    if (working < workingShell.near || !input.support || !input.slide) return false
    haftOf(v.held.fromArray(impact.tool), v.edge)
    return supportShort(grip) > 0
  }

  /** The aim's line from the eye at the impact, the surface it is on within the stepping reach, and the bracket of the search along it. */
  const readAim = (working: HoldFrame): boolean => {
    if (!working.strike) return false
    const attack = blow.attack!
    camera.getWorldPosition(v.origin)
    const target = options.aimTarget?.() ?? null
    // the eye goes with the body through the blow, and the room strikes from where it is at the impact: in the first person the crosshair goes with it, looking the same way; in the
    // third its camera hangs from the player, so the crosshair stays on its point and the eye turns onto it
    const first = options.firstPerson?.() === true
    if (target && first) v.direction.fromArray(target).sub(v.origin)
    else if (!target) camera.getWorldDirection(v.direction)
    if (chestAt(blow.phases!.impact, 0, view.chest) && !Number.isNaN(view.tried.x)) v.origin.copy(view.tried)
    if (target && !first) v.direction.fromArray(target).sub(v.origin)
    const seen = target ? v.direction.length() : null
    v.direction.normalize()
    v.pivot.fromArray(working.joint ?? working.position)
    const support = reach.twoHands ? options.supportBodyHold?.() : null
    if (attack.stroke.pivot === 'shoulders' && support) v.pivot.add(v.other.fromArray(support.joint ?? support.position)).multiplyScalar(0.5)
    reach.step = attack.commit.step === 'never' ? 0 : (working.strike.step ?? 0)
    reach.near = alongTo(working.strike.near + tool.length)
    reach.far = alongTo(working.strike.far + tool.length)
    reach.surface = seen !== null && seen <= alongTo(working.strike.far + tool.length + reach.step) ? seen : null
    return true
  }
  /** Distance along the aim from the eye to where it leaves the sphere of `radius` about the pivot. */
  const alongTo = (radius: number): number => {
    const toPivot = v.other.copy(v.pivot).sub(v.origin)
    const along = toPivot.dot(v.direction)
    const aside = toPivot.lengthSq() - along * along
    return along + Math.sqrt(Math.max(0, radius * radius - aside))
  }

  /** The body's frames as the blow starts: the shells, the chest now, and the hold's rest (the tool's pose now) in the chest's frame. */
  const readBody = (hand: THREE_NS.Object3D, working: HoldFrame): boolean => {
    if (!working.chest || !working.shell) return false
    const support = reach.twoHands ? options.supportBodyHold?.() : null
    if (reach.twoHands && !support?.shell) return false
    shellInto(workingShell, working.shell)
    input.support = support?.shell ? (shellInto(supportShell, support.shell), supportShell) : null
    // to its wrist, as `slideRange.aside` says where that is: the palm is a palm's length on from it only with the hand in the arm's line, and a hand closed on a haft is across it
    supportShell.near -= support?.shell?.bones?.palm ?? 0
    supportShell.far -= support?.shell?.bones?.palm ?? 0
    readChest(working.chest, chest.now)
    const model = blow.model!
    hand.updateMatrixWorld(true)
    pointIn(chest.now, model.localToWorld(v.a.copy(local.grip)), v.b)
    restPose.grip[0] = v.b.x
    restPose.grip[1] = v.b.y
    restPose.grip[2] = v.b.z
    model.getWorldQuaternion(q.a)
    directionIn(chest.now, v.a.copy(local.along).applyQuaternion(q.a), v.b)
    restPose.tool[0] = v.b.x
    restPose.tool[1] = v.b.y
    restPose.tool[2] = v.b.z
    input.rest = restPose
    // the head and the trunk the tool keeps out of, in the chest's frame as the shells are (specs/golpe-na-mira-design.md §2.4 rev. 3, R7)
    keepClearance(working.clearance ?? NO_CLEARANCE)
    local.restTurn.copy(chest.now.quaternion).invert().multiply(q.a)
    v.a.copy(local.edgeSquare).applyQuaternion(local.restTurn)
    holdPort.restEdge[0] = v.a.x
    holdPort.restEdge[1] = v.a.y
    holdPort.restEdge[2] = v.a.z
    return true
  }
  /** Seconds into the blow of a sample's moment, as the stroke draws it (`createStrikeStroke`: the windup and the recovery eased). */
  const timeOf = (sample: Readonly<HandPathSample>): number => {
    const phases = blow.phases!
    const eased = (share: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * Math.max(0, Math.min(1, share))) / 3)
    if (sample.section === 'windup') return eased(sample.share) * phases.strike
    if (sample.section === 'strike') return phases.strike + sample.share * (phases.impact - phases.strike)
    if (sample.section === 'follow') return phases.impact + sample.share * (phases.recover - phases.impact)
    return phases.recover + eased(sample.share) * (blow.duration - phases.recover)
  }
  /**
   * Whether the arm the player sees holds the tool as `sample` has it (`HandPathHold.holds`): the model laid on the sample's tool and edge in the chest of its moment, the hand that
   * holds it asked of the body's trial then, held when the arm turns the hand as asked (`HELD_TURN_SLACK`).
   */
  const sampleHeld = (sample: Readonly<HandPathSample>): boolean => {
    if (!blow.hand || !options.trialReach) return true
    return askSample(sample) && asking.angle <= HELD_TURN_SLACK
  }
  /** The working hand's turn the arm gave for the one a sample asked (world, `asking.turn`), their angle, and the chest of the sample's moment. */
  const asking = { angle: 0, turn: new THREE.Quaternion(), moment: null as ChestScratch | null }
  /** Lays a windup's or a recovery's `sample` as the arm holds it (`HandPathHold.lay`): its tool and edge turned by the turn the arm gave, in the chest of its moment. */
  const layHeld = (sample: HandPathSample): boolean => {
    if (!blow.hand || !options.trialReach || !askSample(sample)) return false
    const moment = asking.moment!
    directionIn(moment, v.held.fromArray(sample.tool).applyQuaternion(moment.quaternion).applyQuaternion(asking.turn), v.held).normalize()
    directionIn(moment, v.heldEdge.fromArray(sample.edge).applyQuaternion(moment.quaternion).applyQuaternion(asking.turn), v.heldEdge)
    v.heldEdge.addScaledVector(v.held, -v.heldEdge.dot(v.held)).normalize()
    v.held.toArray(sample.tool)
    v.heldEdge.toArray(sample.edge)
    return true
  }
  /** Asks the body's trial for the working hand holding `sample`'s tool (`asking`); false when it does not answer. */
  /** The elbows a sample's trial starts from: the sample before it along the path, else the one after, asked at this trial step; none, the arm's own (undefined). */
  const seedFrom = (index: number, step: number): typeof swivelSeed | undefined => {
    const seed = sampleSwivels[index - 1]?.step === step ? sampleSwivels[index - 1]! : sampleSwivels[index + 1]?.step === step ? sampleSwivels[index + 1]! : null
    if (!seed) return undefined
    swivelSeed.R = seed.R
    swivelSeed.L = seed.L
    return swivelSeed
  }
  /**
   * `askSample` on the chain the arm draws, as the impact is asked (`heldOnChain`): the table and its shells are the chest's, so a sample is the arm's joints alone, whatever the
   * chest does then, and no trial of the body is asked.
   */
  const askChain = (sample: Readonly<HandPathSample>): boolean => {
    const hand = blow.hand!
    heldKept.position.copy(hand.position)
    heldKept.quaternion.copy(hand.quaternion)
    v.a.fromArray(sample.tool)
    v.b.fromArray(sample.edge)
    pose.quaternion.setFromRotationMatrix(basis.makeBasis(v.a, v.up.crossVectors(v.b, v.a), v.b)).multiply(q.model).premultiply(chest.impact.quaternion)
    pose.grip.fromArray(sample.grip).applyQuaternion(chest.impact.quaternion).add(chest.impact.position)
    toward(hand)
    const asked = options.targetsNow()?.[options.working()]
    const answered = !!asked && heldOnChain(asked)
    hand.position.copy(heldKept.position)
    hand.quaternion.copy(heldKept.quaternion)
    if (!answered) return false
    asking.moment = chest.impact
    asking.angle = 2 * Math.acos(Math.min(1, Math.abs(q.a.w)))
    // the turn in the world, as a trial gives it
    asking.turn.copy(chest.impact.quaternion).multiply(q.a).multiply(q.b.copy(chest.impact.quaternion).invert())
    return true
  }
  const askSample = (sample: Readonly<HandPathSample>): boolean => {
    const hand = blow.hand!
    const step = reach.trialStep
    if (impactArm.spec) return askChain(sample)
    const at = timeOf(sample)
    const index = handPathSectionStart(sample.section) + Math.round(sample.share * HAND_PATH_SAMPLES[sample.section])
    const moment = sampleChests[index]!
    if (moment.step !== step) {
      if (!chestAt(at, step, moment)) {
        moment.position.copy(chest.now.position)
        moment.quaternion.copy(chest.now.quaternion)
      }
      moment.step = step
    }
    v.a.fromArray(sample.tool)
    v.b.fromArray(sample.edge)
    pose.quaternion.setFromRotationMatrix(basis.makeBasis(v.a, v.up.crossVectors(v.b, v.a), v.b)).multiply(q.model).premultiply(moment.quaternion)
    pose.grip.fromArray(sample.grip).applyQuaternion(moment.quaternion).add(moment.position)
    heldKept.position.copy(hand.position)
    heldKept.quaternion.copy(hand.quaternion)
    toward(hand)
    const targets = options.targetsNow()
    const asked = targets?.[options.working()]
    let answered = false
    asking.moment = moment
    if (targets && asked) {
      trial.at = at
      trial.commitStep = step
      trial.swivel = seedFrom(index, step)
      targets.strike = trial
      const gave = ask(targets, 'drawn')
      targets.strike = null
      trial.swivel = undefined
      if (gave && !Number.isNaN(gave[7]!) && !Number.isNaN(gave[8]!)) {
        const kept = sampleSwivels[index]!
        kept.R = gave[7]!
        kept.L = gave[8]!
        kept.step = step
      }
      if (gave) {
        q.a.fromArray(gave, 3)
        q.b.fromArray(asked.quaternion)
        asking.angle = q.a.angleTo(q.b)
        asking.turn.copy(q.a).multiply(q.b.invert())
        answered = true
      }
    }
    hand.position.copy(heldKept.position)
    hand.quaternion.copy(heldKept.quaternion)
    hand.updateMatrixWorld(true)
    return answered
  }
  /**
   * The body's clearance as the decision reads it, into `input.clearance`: the body writes its own again each time it is asked, and the recovery's way round may be looked for with
   * the blow already drawn (`marchOn`): it was looked for in the head's and the trunk's place of that moment, another way than the one a prepared blow took.
   */
  const keepClearance = (from: BodyClearance): void => {
    keptClearance.spheres.length = 0
    keptClearance.capsules.length = 0
    for (const { centre, radius } of from.spheres) keptClearance.spheres.push({ centre: [...centre], radius })
    for (const { from: start, to, radius } of from.capsules) keptClearance.capsules.push({ from: [...start], to: [...to], radius })
    input.clearance = keptClearance
  }
  const readChest = (from: HandPose, out: ChestScratch): void => {
    out.position.fromArray(from.position)
    out.quaternion.fromArray(from.quaternion)
  }

  /** The tool's pose (`out`: grip and turn, chest-local) the arm's pose `fk` (`armForward`) holds, the hand rigid on it (`handInTool`). */
  const toolOfArm = (fk: Float64Array, out: { grip: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }): void => {
    const turn = marchScratch.turn.set(fk[6]!, fk[7]!, fk[8]!, fk[9]!)
    // the middle of the palm: the palm's length on from the wrist along the hand's x
    const palm = marchScratch.hand.set(1, 0, 0).applyQuaternion(turn).multiplyScalar(track.bones.palm).add(v.a.set(fk[3]!, fk[4]!, fk[5]!))
    out.quaternion.copy(turn).multiply(handInTool.inverse)
    out.grip.copy(handInTool.position).applyQuaternion(out.quaternion).negate().add(palm)
  }

  /** The wrist and the hand's turn (`marchScratch.target`, chest-local) that hold the tool as the stroke draws it at `time`, the wrist pushed by `push`. */
  const targetAt = (time: number, push: THREE_NS.Vector3): void => {
    const drawn = stroke.localAt(time, marchScratch.pose)
    const turn = marchScratch.turn.copy(drawn.quaternion).multiply(handInTool.quaternion)
    const palm = marchScratch.hand.copy(handInTool.position).applyQuaternion(drawn.quaternion).add(drawn.grip).add(push)
    // the first person sees its hand all through the blow: carried, pushed as it is, into the view, the impact stays where it is aimed
    if (view.on && time !== blow.phases!.impact) {
      momentAt(time)
      const grip = v.b.copy(handInTool.position).applyQuaternion(drawn.quaternion)
      haftTurned(drawn.quaternion)
      for (let pass = 0; pass < VIEW_PASSES; pass++) {
        intoView(palm)
        if (!input.support || !input.slide) break
        // and the haft stays in the other hand: back toward its shoulder by what it is past it
        const short = supportShort(marchScratch.pose.grip.copy(palm).sub(grip))
        if (short > 0) palm.addScaledVector(v.a.normalize(), -short)
      }
    }
    // the wrist: the palm's length back from the middle of the palm along the hand's x
    palm.addScaledVector(v.a.set(1, 0, 0).applyQuaternion(turn), -track.bones.palm)
    const target = marchScratch.target
    target[0] = palm.x
    target[1] = palm.y
    target[2] = palm.z
    target[3] = turn.x
    target[4] = turn.y
    target[5] = turn.z
    target[6] = turn.w
  }

  /** How far the tool's tip the arm's state at `at` holds is inside the body's balls by `TRACK_TIP_CLEAR`, and which way out (`marchScratch.push`, unit); 0 clear. */
  const tipInside = (at: number): number => {
    armForward(marched.spec!, track.shoulder, track.states, at, marchScratch.fk, 0)
    toolOfArm(marchScratch.fk, marchScratch.pose)
    return tipOfPose()
  }
  /** The same for the tool as `toolOfArm` last laid it (`marchScratch.pose`). */
  const tipOfPose = (): number => {
    const tip = marchScratch.tip.copy(local.end).sub(local.grip).applyQuaternion(marchScratch.pose.quaternion).add(marchScratch.pose.grip)
    let deepest = 0
    for (const sphere of input.clearance.spheres) {
      v.b.set(sphere.centre[0], sphere.centre[1], sphere.centre[2])
      const off = tip.distanceTo(v.b)
      const inside = sphere.radius + TRACK_TIP_CLEAR - off
      if (inside <= deepest) continue
      deepest = inside
      if (off > 1e-9) marchScratch.push.subVectors(tip, v.b).divideScalar(off)
      else marchScratch.push.set(0, 1, 0)
    }
    return deepest
  }

  const rod = { from: [0, 0, 0] as Vec3, to: [0, 0, 0] as Vec3 }
  /** How far the whole tool the arm's state at `at` of `states` holds is inside the body's balls and trunk by `TRACK_BODY_CLEAR`, or its forearm inside the trunk by `FOREARM_HALF`; 0 clear. */
  const toolInside = (at: number, states: Float64Array = track.states): number => {
    armForward(marched.spec!, track.shoulder, states, at, marchScratch.fk, 0)
    toolOfArm(marchScratch.fk, marchScratch.pose)
    return poseInside(marchScratch.fk, marchScratch.pose)
  }
  /** The same for the tool held in `held` by the arm posed as `fk` (`armForward`). */
  const poseInside = (fk: Readonly<Float64Array>, held: { readonly grip: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }): number => {
    const { grip, quaternion } = held
    let deepest = 0
    const keep = tool.halfWidth + TRACK_BODY_CLEAR
    for (let i = 0; i < tool.rodCount; i++) {
      v.a.copy(tool.rods[i]!.from).sub(local.grip).applyQuaternion(quaternion).add(grip).toArray(rod.from)
      v.a.copy(tool.rods[i]!.to).sub(local.grip).applyQuaternion(quaternion).add(grip).toArray(rod.to)
      for (const { centre, radius } of input.clearance.spheres) deepest = Math.max(deepest, radius + keep - segmentsApart(centre, centre, rod.from, rod.to))
      for (const { from, to, radius } of input.clearance.capsules) deepest = Math.max(deepest, radius + keep - segmentsApart(rod.from, rod.to, from, to))
    }
    for (let i = 0; i < 3; i++) {
      rod.from[i] = fk[i]!
      rod.to[i] = fk[3 + i]!
    }
    for (const { from, to, radius } of input.clearance.capsules) deepest = Math.max(deepest, radius + FOREARM_HALF - segmentsApart(rod.from, rod.to, from, to))
    return deepest
  }

  /** How far the bones of an arm hung at `shoulder` and posed as `fk` (`armForward`) are inside the body: the forearm and the whole upper arm in the head, the upper arm's far part in the trunk. */
  const bonesInside = (fk: Readonly<Float64Array>): number => {
    let deepest = 0
    // the corners of a head that is drawn: the first person's is not, and the room for them pushed the hand out of the view of a shorter body
    const corner = view.on ? 0 : BONE_CORNER
    for (let i = 0; i < 3; i++) {
      rod.from[i] = fk[i]!
      rod.to[i] = fk[3 + i]!
    }
    for (const { centre, radius } of input.clearance.spheres) deepest = Math.max(deepest, radius + corner + FOREARM_HALF - segmentsApart(centre, centre, rod.from, rod.to))
    for (let i = 0; i < 3; i++) rod.to[i] = fk[10 + i]!
    for (const { centre, radius } of input.clearance.spheres) deepest = Math.max(deepest, radius + corner + UPPER_HALF - segmentsApart(centre, centre, rod.from, rod.to))
    for (let i = 0; i < 3; i++) rod.to[i] = fk[10 + i]! + (fk[i]! - fk[10 + i]!) * UPPER_OFF_TRUNK
    for (const { from, to, radius } of input.clearance.capsules) deepest = Math.max(deepest, radius + UPPER_HALF - segmentsApart(rod.from, rod.to, from, to))
    return deepest
  }
  /** What an upper arm posed as `fk` (`armForward`) costs by how far behind the body it goes; 0 inside the shoulder's range. */
  const behindCost = (fk: Readonly<Float64Array>, bones: ArmBones): number => {
    const back = (fk[2]! - fk[12]!) * bones.right[0]! - (fk[0]! - fk[10]!) * bones.right[2]!
    return (Math.max(0, back / bones.upper - BEHIND_FREE) / BEHIND_SLACK) ** 2
  }

  /** How far the whole haft (`v.haft`, `v.beside`), the working grip at `grip`, is inside the support elbow's fold, its farthest place asked; 0 with some of it out. */
  const supportFolded = (grip: THREE_NS.Vector3): number => {
    v.a.copy(grip).add(v.beside).sub(v.shell.fromArray(supportShell.joint))
    const farthest = Math.max(v.c.copy(v.a).addScaledVector(v.haft, -slideRange.min).length(), v.c.copy(v.a).addScaledVector(v.haft, -slideRange.max).length())
    return Math.max(0, supportShell.near - farthest)
  }

  /** Metres of haft off the support arm's shell where its hand would hold it best, the tool as `toolInside` last laid it (`marchScratch.pose`); 0 within it, or with one hand. */
  const supportPast = (): number => {
    if (!input.support || !input.slide) return 0
    haftTurned(marchScratch.pose.quaternion)
    return supportShort(marchScratch.pose.grip) + supportFolded(marchScratch.pose.grip)
  }

  /**
   * The arm `share` of the way from the state at `from` to the one at `to` (both of `track.states`), each joint its own eased way, carried by the way round `round`
   * (`SWEEP_WAY`): what its joints are off the straight way at its peak, and where the peak is. Into `marchScratch.now`, inside the joints' ranges.
   */
  const sweptInto = (from: number, to: number, share: number, round: Readonly<Float64Array>): void => {
    const spec = marched.spec!
    const { now, drift } = marchScratch
    const { states } = track
    const eased = share * share * (3 - 2 * share)
    // out of the middle of the follow-through the hand is already on its way: it leaves at the speed it comes with
    const carried = share * (1 - share) * (1 - share)
    // the two holds the way is drawn toward, one nearer each end (a cubic's inner two)
    const early = 4 * eased * (1 - eased) * (1 - eased)
    const late = 4 * eased * eased * (1 - eased)
    for (let i = 0; i < ARM_STATE_SIZE; i++) now[i] = states[from + i]! + (states[to + i]! - states[from + i]!) * eased + round[i]! * early + round[ARM_STATE_SIZE + i]! * late + drift[i]! * carried
    now[3] = Math.max(-spec.swivel, Math.min(spec.swivel, now[3]!))
    now[4] = Math.max(-spec.twist, Math.min(spec.twist, now[4]!))
    const past = Math.hypot(now[5]! / (now[5]! >= 0 ? spec.swing.towardY : spec.swing.awayY), now[6]! / (now[6]! >= 0 ? spec.swing.towardZ : spec.swing.awayZ))
    if (past > 1) for (let i = 5; i < ARM_STATE_SIZE; i++) now[i] = now[i]! / past
  }

  /** What the way round `round` costs between the two states: the tool inside the body and the haft past the support hand along it, and how far it takes the arm. */
  const sweepCost = (from: number, to: number, seconds: number, round: Readonly<Float64Array>, most: number, points: number): number => {
    let cost = 0
    for (let i = 0; i < SWEEP_WAY; i++) cost += SWEEP_FAR_COST * (round[i]! / SWEEP_STEPS[i % ARM_STATE_SIZE]!) ** 2
    const { now, before, ends, tips, bodies, others } = marchScratch
    const table = points === SWEEP_FINE ? moments.fine : moments.coarse
    // what the arm turns between two of the moments asked
    const share = SWEEP_POINTS / points
    const step = (marched.spec!.rate * seconds) / points
    const nearest = armReachOf(marched.spec!, SWEEP_ELBOW)
    for (let i = 0; i < ARM_STATE_SIZE; i++) before[i] = track.states[from + i]!
    for (let i = 1; i <= points && cost < most; i++) {
      sweptInto(from, to, i / points, round)
      const turned = Math.max(armSwivelBetween(marched.spec!, track.shoulder, before, 0, now, 0), Math.abs(now[4]! - before[4]!), Math.hypot(now[5]! - before[5]!, now[6]! - before[6]!))
      cost += (SWEEP_FAST_COST * Math.max(0, turned / step - SWEEP_RATE)) ** 2
      before.set(now)
      if (i === points) break
      momentOf(table, i)
      cost += share * (toolInside(0, marchScratch.now) / SWEEP_BODY_SLACK) ** 2
      cost += share * ((Math.max(0, bonesInside(marchScratch.fk) - bodies[0] - (bodies[1] - bodies[0]) * (i / points)) / SWEEP_BODY_SLACK) ** 2 + behindCost(marchScratch.fk, track.bones))
      // a rest that has the tip nearer the head than a blow may (a bat over the shoulder) is left away from it, never by it
      cost += share * (Math.max(0, tipOfPose() - tips[0] - (tips[1] - tips[0]) * (i / points)) / SWEEP_BODY_SLACK) ** 2
      cost += share * (Math.max(0, nearest - Math.hypot(now[0]! - track.shoulder[0], now[1]! - track.shoulder[1], now[2]! - track.shoulder[2])) / SWEEP_BODY_SLACK) ** 2
      cost += share * (Math.max(0, supportPast() - ends[0] - (ends[1] - ends[0]) * (i / points)) / SWEEP_SUPPORT_SLACK) ** 2
      if (cost < most) cost += share * Math.max(0, supportHeld() - others[0] - (others[1] - others[0]) * (i / points))
      if (!view.on) continue
      const past = intoView(marchScratch.hand.copy(handInTool.position).applyQuaternion(marchScratch.pose.quaternion).add(marchScratch.pose.grip))
      cost += share * (past / SWEEP_VIEW_SLACK) ** 2
    }
    return cost
  }

  /** Goes down from the way round `round` (written in place) to the cheapest beside it, a step in one joint at a time, the steps halved as none is cheaper: what it costs. */
  const goDown = (from: number, to: number, seconds: number, round: Float64Array, cost: number, first: number, halvings: number, points: number): number => {
    const { tried } = marchScratch
    let best = cost
    // the steps asked in turn since the last one taken: once each has been, the rest of the round is asked already
    let asked = 0
    for (let halving = 0, scale = first; halving < halvings && best > 0; ) {
      let better = false
      // each joint of the one hold, of the other, and of both at once
      for (let i = 0; i < SWEEP_WAY + ARM_STATE_SIZE && asked < SWEEP_WAY + ARM_STATE_SIZE; i++) {
        asked++
        const joint = i % ARM_STATE_SIZE
        for (let side = -1; side <= 1; side += 2) {
          tried.set(round)
          const step = side * scale * SWEEP_STEPS[joint]!
          if (i < ARM_STATE_SIZE || i >= SWEEP_WAY) tried[joint] = tried[joint]! + step
          if (i >= ARM_STATE_SIZE) tried[ARM_STATE_SIZE + joint] = tried[ARM_STATE_SIZE + joint]! + step
          if (joint < 3 && Math.max(Math.abs(tried[joint]!), Math.abs(tried[ARM_STATE_SIZE + joint]!)) > SWEEP_FARTHEST) continue
          const next = sweepCost(from, to, seconds, tried, best, points)
          if (next >= best) continue
          best = next
          round.set(tried)
          better = true
          asked = 0
          break
        }
      }
      if (better) continue
      asked = 0
      halving++
      scale /= 2
    }
    return best
  }

  /**
   * The arm between its rest and the strike's start (samples `first` to `last`), or between the follow-through's end and its rest: from the one's joints to the other's, each joint its
   * own way. The table lays a windup by the tool, turned between its two ends, and the arm that follows it changes branch on the way: the hand left the table by up to 40 cm there and
   * the haft the other hand. Swept joint by joint the arm is on one branch, inside its ranges all along; where the straight way takes the tool through the body or the haft off the
   * other hand, the way round is the cheapest a search of the joints finds (`sweepCost`, halving its steps), both kept at once. The ends, and the strike between them, stay.
   */
  const sweepOver = function* (first: number, last: number, most: number): Generator<void, number> {
    const { round, netted, now, ends, tips, bodies, others, drift, starts, startCosts } = marchScratch
    const { states, times } = track
    const from = first * ARM_STATE_SIZE
    const to = last * ARM_STATE_SIZE
    const seconds = times[last]! - times[first]!
    for (let i = 0; i < ARM_STATE_SIZE; i++) drift[i] = first === 0 ? 0 : ((states[from + i]! - states[from - ARM_STATE_SIZE + i]!) / (times[first]! - times[first - 1]!)) * seconds
    // what the haft is past the support's shell at the ends themselves (a rest the body holds with its shoulder come forward) is not the way's
    momentAt(times[first]!)
    toolInside(from)
    tips[0] = tipOfPose()
    bodies[0] = bonesInside(marchScratch.fk)
    ends[0] = supportPast()
    others[0] = supportHeld()
    momentAt(times[last]!)
    toolInside(to)
    tips[1] = tipOfPose()
    bodies[1] = bonesInside(marchScratch.fk)
    ends[1] = supportPast()
    others[1] = supportHeld()
    for (let i = 1; i < SWEEP_POINTS; i++) keepMoment(moments.coarse, i, times[first]! + (seconds * i) / SWEEP_POINTS)
    for (let i = 1; i < SWEEP_FINE; i++) keepMoment(moments.fine, i, times[first]! + (seconds * i) / SWEEP_FINE)
    // the search goes down from the straight way and from the cheapest few of a coarse net of ways round: beside the head there is a way on either side of it
    startCosts.fill(Infinity)
    starts[0]!.fill(0)
    const straight = sweepCost(from, to, seconds, starts[0]!, Infinity, SWEEP_POINTS)
    // the straight way comes down first: where a bend of it keeps all it must, no other side is looked for
    const bent = (startCosts[0] = goDown(from, to, seconds, starts[0]!, straight, 1, 1, SWEEP_POINTS))
    const places = SWEEP_NET_PLACES.length
    for (let cell = 0; bent > SWEEP_BENT && cell < places ** 3; cell++) {
      let worst = 1
      for (let k = 2; k < SWEEP_STARTS; k++) if (startCosts[k]! > startCosts[worst]!) worst = k
      netted.fill(0)
      for (const hold of [0, ARM_STATE_SIZE]) for (let i = 0; i < 3; i++) netted[hold + i] = SWEEP_NET_PLACES[Math.floor(cell / places ** i) % places]!
      for (const swivel of SWEEP_NET_TURNS) {
        for (const twist of SWEEP_NET_TURNS) {
          netted[3] = netted[ARM_STATE_SIZE + 3] = swivel
          netted[4] = netted[ARM_STATE_SIZE + 4] = twist
          const cost = sweepCost(from, to, seconds, netted, startCosts[worst]!, SWEEP_POINTS)
          if (cost >= startCosts[worst]!) continue
          startCosts[worst] = cost
          starts[worst]!.set(netted)
        }
      }
      yield
    }
    for (let k = 1; k < SWEEP_STARTS; k++) {
      if (startCosts[k] === Infinity) continue
      startCosts[k] = goDown(from, to, seconds, starts[k]!, startCosts[k]!, 1, 1, SWEEP_POINTS)
      yield
    }
    // the cheapest refined on finer moments; where it then loses what the coarse ones did not see, the next ones too
    let best = Infinity
    for (let tries = 0; tries < SWEEP_REFINED && best > SWEEP_KEPT; tries++) {
      let least = 0
      for (let k = 1; k < SWEEP_STARTS; k++) if (startCosts[k]! < startCosts[least]!) least = k
      if (startCosts[least] === Infinity) break
      startCosts[least] = Infinity
      const start = starts[least]!
      const cost = goDown(from, to, seconds, start, sweepCost(from, to, seconds, start, Infinity, SWEEP_FINE), 0.5, SWEEP_HALVINGS, SWEEP_FINE)
      if (cost < best) {
        best = cost
        round.set(start)
      }
      yield
    }
    if (best >= most) return best
    for (let k = first + 1; k < last; k++) {
      sweptInto(from, to, (times[k]! - times[first]!) / seconds, round)
      states.set(now, k * ARM_STATE_SIZE)
    }
    return best
  }

  /** The arm `share` of the way out of the impact (0) to the start of the strike or the end of the follow-through (1, at rest there) of the stroke `way`, into `marchScratch.now`, inside its ranges. */
  const strokeInto = (way: Readonly<Float64Array>, follow: boolean, share: number): void => {
    const spec = marched.spec!
    const { now } = marchScratch
    const from = follow ? ARM_STATE_SIZE * 2 : ARM_STATE_SIZE
    // the fastest at the impact, still at the far end
    const eased = share * (2 - share)
    for (let i = 0; i < ARM_STATE_SIZE; i++) now[i] = way[i]! + way[from + i]! * eased
    now[3] = Math.max(-spec.swivel, Math.min(spec.swivel, now[3]!))
    now[4] = Math.max(-spec.twist, Math.min(spec.twist, now[4]!))
    const past = Math.hypot(now[5]! / (now[5]! >= 0 ? spec.swing.towardY : spec.swing.awayY), now[6]! / (now[6]! >= 0 ? spec.swing.towardZ : spec.swing.awayZ))
    if (past > 1) for (let i = 5; i < ARM_STATE_SIZE; i++) now[i] = now[i]! / past
  }

  /** The striking point (chest-local) of the tool the arm holds at `states`' first state, into `out`; the tool stays in `marchScratch.pose`. */
  const headOfArm = (states: Float64Array, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    armForward(marched.spec!, track.shoulder, states, 0, marchScratch.fk, 0)
    toolOfArm(marchScratch.fk, marchScratch.pose)
    return out.copy(local.strike).sub(local.grip).applyQuaternion(marchScratch.pose.quaternion).add(marchScratch.pose.grip)
  }
  /**
   * Whether the aimed point is nearer the shoulder, or farther from it, than the striking part ever is with the hand on the forearm as `headOfArm` just laid it, by more than a hold may
   * leave (`ON_CHAIN`): then no wrist puts it there, and none is looked for. With the wrist's joints kept that distance is the elbow's bend's alone, whatever way the arm goes: the sum of the upper arm
   * and what is past the elbow, `h`, squared, `u² + h² + 2u (h along the forearm · cos + h across it in the hinge's plane · sin)`, within the elbow's range, and the shoulder blade's slide on a
   * straight arm.
   */
  const pointPast = (): boolean => {
    const spec = marched.spec!
    const { fk } = marchScratch
    const fore = v.a.set(fk[3]! - fk[0]!, fk[4]! - fk[1]!, fk[5]! - fk[2]!).normalize()
    const across = v.b.set(fk[0]! - fk[10]!, fk[1]! - fk[11]!, fk[2]! - fk[12]!)
    across.addScaledVector(fore, -across.dot(fore))
    // a straight arm has no hinge to read
    if (across.lengthSq() < 1e-8) return false
    across.normalize()
    const past = v.c.copy(local.point).add(swing.off).sub(v.shell.set(fk[0]!, fk[1]!, fk[2]!))
    const [along, aside, square] = [past.dot(fore), past.dot(across), spec.upper * spec.upper + past.lengthSq()]
    const from = (bend: number): number => Math.sqrt(Math.max(0, square + 2 * spec.upper * (along * Math.cos(bend) + aside * Math.sin(bend))))
    const [straight, folded] = [from(spec.bendMin), from(spec.bendMax)]
    const slid = spec.protraction ?? 0
    let near = Math.min(straight - slid, folded)
    let far = Math.max(straight + slid, folded)
    const peak = Math.atan2(aside, along)
    if (peak > spec.bendMin && peak < spec.bendMax) far = Math.max(far, from(peak))
    const least = peak > 0 ? peak - Math.PI : peak + Math.PI
    if (least > spec.bendMin && least < spec.bendMax) near = Math.min(near, from(least))
    const off = Math.hypot(local.point.x - track.shoulder[0], local.point.y - track.shoulder[1], local.point.z - track.shoulder[2])
    return off > far + ON_CHAIN + ON_POINT || off < near - ON_CHAIN - ON_POINT
  }
  /**
   * Puts the wrist of the stroke `way` at the impact where its joints have the striking part on the aimed point: the joints say how the arm holds the tool, the point says where the
   * hand is. False where the arm does not get there (`ON_POINT`), the elbow never asked past its fold.
   */
  const ontoPoint = (way: Float64Array): boolean => {
    const e = swing.jacobian.elements
    for (let tries = 0; tries < ON_POINT_TRIES; tries++) {
      const off = headOfArm(way, swing.off).sub(local.point)
      if (off.lengthSq() < ON_POINT * ON_POINT) return wristInReach(v.a.set(way[0]!, way[1]!, way[2]!))
      if (tries === 0 && pointPast()) return false
      for (let i = 0; i < 3; i++) {
        const kept = way[i]!
        way[i] = kept + ON_POINT_STEP
        const moved = headOfArm(way, swing.step).sub(local.point).sub(off).divideScalar(ON_POINT_STEP)
        e[i * 3] = moved.x
        e[i * 3 + 1] = moved.y
        e[i * 3 + 2] = moved.z
        way[i] = kept
      }
      if (Math.abs(swing.jacobian.determinant()) < 1e-6) return false
      off.applyMatrix3(swing.jacobian.invert())
      const far = off.length()
      if (far > ON_POINT_FARTHEST) off.multiplyScalar(ON_POINT_FARTHEST / far)
      way[0] = way[0]! - off.x
      way[1] = way[1]! - off.y
      way[2] = way[2]! - off.z
    }
    // at the end of the reach the shoulder blade stops: as near as a hold is asked to be
    return headOfArm(way, swing.off).sub(local.point).length() < ON_CHAIN && wristInReach(v.a.set(way[0]!, way[1]!, way[2]!))
  }

  /** The unit normal of the plane the stroke's head goes in (`swing.heads`, least squares), into `swing.plane`, from the blade's own at the impact where the head goes straight. */
  const planeOfHeads = (): void => {
    const { heads, mean, step, spread, plane } = swing
    mean.set(0, 0, 0)
    for (const head of heads) mean.add(head)
    mean.divideScalar(heads.length)
    const e = spread.elements
    e.fill(0)
    for (const head of heads) {
      step.subVectors(head, mean)
      e[0]! += step.x * step.x
      e[4]! += step.y * step.y
      e[8]! += step.z * step.z
      e[1]! += step.x * step.y
      e[2]! += step.x * step.z
      e[5]! += step.y * step.z
    }
    // the least spread way: the inverse's power, kept regular by a hair of its trace
    const hair = (e[0]! + e[4]! + e[8]!) * 1e-7 + 1e-15
    e[0]! += hair
    e[4]! += hair
    e[8]! += hair
    e[3] = e[1]!
    e[6] = e[2]!
    e[7] = e[5]!
    spread.invert()
    if (tool.edged) plane.copy(swing.blades[STROKE_AT_IMPACT]!)
    else plane.set(0.3, 0.5, 0.8)
    for (let i = 0; i < PLANE_TURNS; i++) plane.applyMatrix3(spread).normalize()
  }

  /** The moment `k` of a stroke with the arm in `marchScratch.now`: one of the two remembered where it is that arm, or worked out (its tool and its head) in the one not kept. */
  const strokeMomentOf = (k: number): StrokeMoment => {
    const { now } = marchScratch
    const pair = strokes.moments[k]!
    for (let side = 0; side < 2; side++) {
      const at = side ^ strokes.kept[k]!
      const { state } = pair[at]!
      let same = true
      for (let i = 0; i < ARM_STATE_SIZE && same; i++) same = state[i] === now[i]
      if (!same) continue
      strokes.used[k] = at
      return pair[at]!
    }
    const at = 1 - strokes.kept[k]!
    strokes.used[k] = at
    const moment = pair[at]!
    moment.state.set(now)
    moment.id = ++strokes.count
    moment.after = 0
    moment.held = false
    moment.clear = false
    armForward(marched.spec!, track.shoulder, now, 0, moment.fk, 0)
    toolOfArm(moment.fk, moment)
    // the head and the blade in the impact's chest: the trunk's motion with the arm's
    const body = trunk[STROKE_FIRST + k * STROKE_STRIDE]!
    moment.head.copy(local.strike).sub(local.grip).applyQuaternion(moment.quaternion).add(moment.grip).applyQuaternion(body.quaternion).add(body.position)
    moment.tool.copy(local.whole).applyQuaternion(moment.quaternion).applyQuaternion(body.quaternion)
    moment.edge.copy(swing.square).applyQuaternion(moment.quaternion).applyQuaternion(body.quaternion)
    moment.blade.crossVectors(moment.tool, moment.edge)
    return moment
  }
  /** What the moment `k` of a stroke costs by where the arm holds the tool, but for the body (`strokeClear`), into its terms. */
  const strokeHeld = (moment: StrokeMoment, k: number): void => {
    if (moment.held) return
    moment.held = true
    const spec = marched.spec!
    const { state, terms } = moment
    const { stroke: asked } = blow.attack!
    momentOf(moments.stroke, k)
    marchScratch.pose.grip.copy(moment.grip)
    marchScratch.pose.quaternion.copy(moment.quaternion)
    terms[STROKE_TERM.tip] = STROKE_SHARE * (tipOfPose() / SWEEP_BODY_SLACK) ** 2
    terms[STROKE_TERM.fold] = STROKE_SHARE * (Math.max(0, armReachOf(spec, SWEEP_ELBOW) - Math.hypot(state[0]! - track.shoulder[0], state[1]! - track.shoulder[1], state[2]! - track.shoulder[2])) / SWEEP_BODY_SLACK) ** 2
    terms[STROKE_TERM.wrist] = STROKE_SHARE * (Math.max(0, wristPast(state)) / SWEEP_BODY_SLACK) ** 2
    // a level swing goes round at the shoulders' height or under it, the tool raised to what is over them; a chop comes down from above
    const palm = marchScratch.hand.copy(handInTool.position).applyQuaternion(moment.quaternion).add(moment.grip)
    const over = Math.min(state[1]! - track.shoulder[1] - STROKE_HANDS_OVER, overView(palm))
    terms[STROKE_TERM.over] = asked.path === 'thrust' || over <= 0 ? 0 : STROKE_SHARE * (1 - Math.abs(asked.sweep?.up ?? 1)) * (over / STROKE_HANDS_SLACK) ** 2
    terms[STROKE_TERM.support] = STROKE_KEEP * (supportPast() / SWEEP_SUPPORT_SLACK) ** 2
    terms[STROKE_TERM.view] = view.on ? STROKE_SEEN * (intoView(palm) / SWEEP_VIEW_SLACK) ** 2 : 0
  }
  /** What the moment `k` of a stroke costs by its tool and its forearm in the body, into its terms: the dearest to work out. */
  const strokeClear = (moment: StrokeMoment, k: number): void => {
    if (moment.clear) return
    moment.clear = true
    momentOf(moments.stroke, k)
    moment.terms[STROKE_TERM.body] = STROKE_KEEP * ((poseInside(moment.fk, moment) / SWEEP_BODY_SLACK) ** 2 + (view.on ? BONE_UNSEEN : 1) * (bonesInside(moment.fk) / SWEEP_BODY_SLACK) ** 2 + behindCost(moment.fk, track.bones))
    marchScratch.pose.grip.copy(moment.grip)
    marchScratch.pose.quaternion.copy(moment.quaternion)
    moment.terms[STROKE_TERM.other] = STROKE_KEEP * supportHeld()
  }
  /** What the arm's rate from the moment `before` to `moment`, `seconds` after it, costs, into the terms of `moment`. */
  const strokePaced = (moment: StrokeMoment, before: StrokeMoment, seconds: number): void => {
    if (moment.after === before.id) return
    moment.after = before.id
    const spec = marched.spec!
    const [from, to] = [before.state, moment.state]
    // and the hand's own turn: three joints each inside its rate, all one way, turned it 80° in a frame
    let same = 0
    for (let i = 6; i < 10; i++) same += before.fk[i]! * moment.fk[i]!
    const hand = 2 * Math.acos(Math.min(1, Math.abs(same)))
    const turned = Math.max(armSwivelBetween(spec, track.shoulder, from, 0, to, 0), Math.abs(to[4]! - from[4]!), Math.hypot(to[5]! - from[5]!, to[6]! - from[6]!), hand / STROKE_HAND_RATE)
    moment.terms[STROKE_TERM.rate] = (SWEEP_FAST_COST * Math.max(0, turned / (spec.rate * seconds) - SWEEP_RATE)) ** 2
  }
  /** What a blunt head held behind the hand at the impact costs: it gets there ahead of the hand. */
  const headBehind = (atImpact: StrokeMoment): number => STROKE_BEHIND * (Math.max(0, STROKE_AHEAD - atImpact.tool.dot(swing.aim) * swing.support) / STROKE_LEAD_SLACK) ** 2

  /** What the way the stroke's head goes costs (`swing.heads`, `strokeMomentOf`), term by term into `strokes.shapes`, in the order they are added: how many, the rest of the way straight. */
  const strokeShape = (): number => {
    const { heads, blades, edges, tools, plane, step } = swing
    const { shapes } = strokes
    const attack = blow.attack!
    const thrust = attack.stroke.path === 'thrust'
    const edged = attack.with === 'edge'
    let count = 0
    planeOfHeads()
    for (let k = 0; k < STROKE_MOMENTS; k++) {
      const off = tool.edged ? Math.acos(Math.min(1, Math.abs(blades[k]!.dot(plane)))) : Math.asin(Math.min(1, Math.abs(tools[k]!.dot(plane))))
      shapes[count++] = (k < STROKE_AT_IMPACT ? STROKE_SHARE : 1) * (Math.max(0, off - STROKE_FLAT) / STROKE_FLAT_SLACK) ** 2
    }
    for (let k = 1; k < STROKE_MOMENTS; k++) {
      step.subVectors(heads[k]!, heads[k - 1]!)
      const far = step.length()
      if (far < 1e-6) continue
      step.divideScalar(far)
      // into the impact and out of it the head goes the blow's way, as the edge does
      const near = k === STROKE_AT_IMPACT || k === STROKE_AT_IMPACT + 1
      if (near) shapes[count++] = (Math.max(0, STROKE_SWEEP - step.dot(thrust ? swing.aim : v.sweep)) / STROKE_SWEEP_SLACK) ** 2
      if (edged) shapes[count++] = (near ? 1 : STROKE_SHARE) * (Math.max(0, STROKE_LEAD - step.dot(edges[k]!)) / STROKE_LEAD_SLACK) ** 2
      if (thrust && k <= STROKE_AT_IMPACT) shapes[count++] = STROKE_SHARE * (Math.max(0, STROKE_LEAD - tools[k]!.dot(swing.aim) * swing.support) / STROKE_LEAD_SLACK) ** 2
    }
    // the head comes from as far as the contract winds it back
    const wound = thrust ? heads[0]!.distanceTo(heads[STROKE_AT_IMPACT]!) / STROKE_DRAWN : tools[0]!.angleTo(tools[STROKE_AT_IMPACT]!) / Math.min(STROKE_WOUND, turn.windUp)
    // a blunt head comes at what it hits from behind it, not across it, and gets there ahead of the hand
    if (!thrust && !edged) {
      shapes[count++] = STROKE_BEHIND * (Math.max(0, STROKE_SWEEP - step.subVectors(heads[STROKE_AT_IMPACT]!, heads[0]!).normalize().dot(swing.aim)) / STROKE_LEAD_SLACK) ** 2
      shapes[count++] = headBehind(strokes.moments[STROKE_AT_IMPACT]![strokes.used[STROKE_AT_IMPACT]!]!)
    }
    shapes[count++] = (Math.max(0, 1 - wound) / STROKE_WOUND_SLACK) ** 2
    return count
  }

  /**
   * What the stroke `way` costs, all through the strike and the follow-through as the trunk carries it: the blade (a round tool: its length) off the plane its head goes in, the edge
   * not ahead of the head's way, that way off the family's sweep, a swing shorter than its contract asks, and what the ways up and back ask too (`sweepCost`): the body clear, the
   * elbow open, the haft in the other hand, the hand in view, the arm's rate. One that comes to `most` is let go as soon as it does, the terms that take the least work asked first;
   * one under it is added up in one order, whatever was asked first. `moved`: the side of the impact it is not the kept stroke on.
   */
  const strokeCost = (way: Readonly<Float64Array>, most: number, moved: 'all' | 'up' | 'on' = 'all'): number => {
    const { heads, blades, edges, tools } = swing
    const { shapes, used } = strokes
    const phases = blow.phases!
    const strikeTime = phases.impact - phases.strike
    const followTime = phases.recover - phases.impact
    let far = 0
    for (let i = 0; i < ARM_STATE_SIZE; i++) {
      const size = SWEEP_STEPS[i]!
      far += STROKE_FAR_COST * ((way[ARM_STATE_SIZE + i]! / size) ** 2 + (way[ARM_STATE_SIZE * 2 + i]! / size) ** 2)
      // through the impact at one speed
      far += STROKE_JOLT_COST * ((way[ARM_STATE_SIZE + i]! * followTime + way[ARM_STATE_SIZE * 2 + i]! * strikeTime) / ((strikeTime + followTime) * size)) ** 2
    }
    if (far >= most) return far
    let least = far
    // the kept stroke's side is known already, all of it
    for (let k = 0; k < STROKE_MOMENTS && moved !== 'all'; k++) {
      if (moved === 'up' ? k < STROKE_AT_IMPACT : k > STROKE_AT_IMPACT) continue
      used[k] = strokes.kept[k]!
      const moment = strokes.moments[k]![used[k]!]!
      for (let i = STROKE_TERM.body; i < STROKE_TERMS; i++) least += moment.terms[i]!
    }
    if (least * ROUNDED >= most) return least
    for (const k of STROKE_ORDER) {
      const follow = k > STROKE_AT_IMPACT
      if (moved === 'up' ? k >= STROKE_AT_IMPACT : moved === 'on' && !follow) continue
      strokeInto(way, follow, follow ? (k - STROKE_AT_IMPACT) / (STROKE_MOMENTS - 1 - STROKE_AT_IMPACT) : 1 - k / STROKE_AT_IMPACT)
      const moment = strokeMomentOf(k)
      strokeHeld(moment, k)
      for (let i = STROKE_TERM.tip; i < STROKE_TERMS; i++) least += moment.terms[i]!
      if (least * ROUNDED >= most) return least
    }
    for (let k = 0; k < STROKE_MOMENTS; k++) {
      const moment = strokes.moments[k]![used[k]!]!
      heads[k] = moment.head
      tools[k] = moment.tool
      edges[k] = moment.edge
      blades[k] = moment.blade
    }
    const count = strokeShape()
    for (let i = 0; i < count; i++) least += shapes[i]!
    if (least * ROUNDED >= most) return least
    for (let k = 1; k < STROKE_MOMENTS; k++) {
      const moment = strokes.moments[k]![used[k]!]!
      strokePaced(moment, strokes.moments[k - 1]![used[k - 1]!]!, k > STROKE_AT_IMPACT ? followTime / (STROKE_MOMENTS - 1 - STROKE_AT_IMPACT) : strikeTime / STROKE_AT_IMPACT)
      least += moment.terms[STROKE_TERM.rate]!
    }
    for (let k = 0; k < STROKE_MOMENTS && least * ROUNDED < most; k++) {
      if (moved === 'up' ? k >= STROKE_AT_IMPACT : moved === 'on' && k <= STROKE_AT_IMPACT) continue
      const moment = strokes.moments[k]![used[k]!]!
      strokeClear(moment, k)
      least += moment.terms[STROKE_TERM.body]! + moment.terms[STROKE_TERM.other]!
    }
    if (least * ROUNDED >= most) return least
    let cost = far
    for (let k = 0; k < STROKE_MOMENTS; k++) {
      const { terms } = strokes.moments[k]![used[k]!]!
      for (let i = k > 0 ? 0 : STROKE_TERM.body; i < STROKE_TERMS; i++) cost += terms[i]!
    }
    for (let i = 0; i < count; i++) cost += shapes[i]!
    return cost
  }
  /** What any stroke through the hold of `way` at the impact costs at the least: that moment's own terms. */
  const strokeLeast = (way: Readonly<Float64Array>): number => {
    const attack = blow.attack!
    strokeInto(way, false, 0)
    const moment = strokeMomentOf(STROKE_AT_IMPACT)
    strokeHeld(moment, STROKE_AT_IMPACT)
    strokeClear(moment, STROKE_AT_IMPACT)
    let least = attack.stroke.path !== 'thrust' && attack.with !== 'edge' ? headBehind(moment) : 0
    for (let i = STROKE_TERM.body; i < STROKE_TERMS; i++) least += moment.terms[i]!
    return least
  }

  /** How far the wrist of `state` is past the arm stretched out and the shoulder blade slid. */
  const wristPast = (state: Readonly<Float64Array>): number => {
    const spec = marched.spec!
    return Math.hypot(state[0]! - track.shoulder[0], state[1]! - track.shoulder[1], state[2]! - track.shoulder[2]) - armReachOf(spec, spec.bendMin) - (spec.protraction ?? 0)
  }

  /**
   * The stroke of `way`'s hold at the impact wound back by `wind` and carried on past it, the tool turned about the plane its edge goes in (a thrust: drawn back along the aim) and the
   * arm asked for it in the chest of each end: where a search starts from.
   */
  const strokeFrom = (way: Float64Array, wind: number): void => {
    const attack = blow.attack!
    const thrust = attack.stroke.path === 'thrust'
    const { target } = marchScratch
    headOfArm(way, swing.tip)
    const held = marchScratch.pose
    swing.edge.copy(local.whole).applyQuaternion(held.quaternion)
    if (attack.with === 'edge') swing.step.copy(local.edge).applyQuaternion(held.quaternion)
    else swing.step.copy(v.sweep)
    swing.axis.crossVectors(swing.step, swing.edge).normalize()
    swing.grip.copy(held.grip)
    const heldTurn = heldKept.quaternion.copy(held.quaternion)
    for (const follow of [false, true]) {
      const body = trunk[follow ? STROKE_LAST : STROKE_FIRST]!
      const angle = follow ? -wind * STROKE_CARRIED : wind
      swing.turn.setFromAxisAngle(swing.axis, thrust ? 0 : angle)
      q.b.copy(body.quaternion).invert()
      const grip = pose.grip.copy(swing.grip).sub(v.a.fromArray(track.shoulder)).applyQuaternion(swing.turn)
      if (thrust) grip.addScaledVector(swing.aim, follow ? 0 : -STROKE_DRAWN * wind)
      grip.applyQuaternion(q.b).add(v.a.fromArray(track.shoulder))
      const turned = q.a.copy(q.b).multiply(swing.turn).multiply(heldTurn)
      const palm = marchScratch.hand.copy(handInTool.position).applyQuaternion(turned).add(grip)
      const hand = turned.multiply(handInTool.quaternion)
      palm.addScaledVector(v.a.set(1, 0, 0).applyQuaternion(hand), -track.bones.palm)
      palm.toArray(target)
      hand.toArray(target, 3)
      armStep(marched.spec!, track.shoulder, way, 0, target, 0, Infinity, marchScratch.now, 0, null, 0)
      const at = follow ? ARM_STATE_SIZE * 2 : ARM_STATE_SIZE
      for (let i = 0; i < ARM_STATE_SIZE; i++) way[at + i] = marchScratch.now[i]! - way[i]!
    }
  }

  /**
   * The strike and the follow-through (samples `first` to `last`, the impact at `pin`): one sweep of the arm's own joints through the aimed point. The table lays a stroke in the chest's
   * frame, and the trunk turns up to 110° meanwhile: the head went round with the chest while the blade was laid for the arm's arc alone, 24 to 88° off the way it cut. The joints are
   * inside their ranges by construction, and what is looked for is the hold and the way through it whose blade lies in the plane its head really goes in, the edge first
   * (`strokeCost`): from a net of the holds the arm has at the point, down from the cheapest. A few holds a piece: a piece is what a frame may wait for past its budget.
   */
  const strokeOver = function* (first: number, pin: number, last: number): Generator<void, void> {
    const { starts, costs, holds, tried, way } = swing
    const { states, times } = track
    const spec = marched.spec!
    const phases = blow.phases!
    swing.aim.fromArray(input.aim)
    // the end that goes in a thrust is the one ahead of the grip (a pommel's is behind the tool's own way)
    swing.support = local.whole.dot(local.along) < 0 ? -1 : 1
    swing.square.copy(local.edge).addScaledVector(local.whole, -local.edge.dot(local.whole)).normalize()
    // what is known of an arm is this blow's
    for (let k = 0; k < STROKE_MOMENTS; k++) {
      keepMoment(moments.stroke, k, view.times[STROKE_FIRST + k * STROKE_STRIDE]!)
      for (const moment of strokes.moments[k]!) moment.state.fill(Number.NaN)
    }
    costs.fill(Infinity)
    const swings = [spec.swing.awayY, spec.swing.towardY, spec.swing.awayZ, spec.swing.towardZ] as const
    // every hold's own cost first, and the cheapest wound back first: what winding one back costs is the most of the search, and it ends at the first hold that costs as much alone
    let held = 0
    const keepHold = (): void => {
      const at = held++ * STROKE_HOLD
      holds[at] = strokeLeast(way) * ROUNDED
      for (let i = 0; i < ARM_STATE_SIZE; i++) holds[at + 1 + i] = way[i]!
    }
    /** Winds the cheapest hold left back; false with none that can come to anything. */
    const windBack = (): boolean => {
      let least = 0
      for (let k = 1; k < held; k++) if (holds[k * STROKE_HOLD]! < holds[least * STROKE_HOLD]!) least = k
      const own = held > 0 ? holds[least * STROKE_HOLD]! : Infinity
      if (own === Infinity) return false
      holds[least * STROKE_HOLD] = Infinity
      way.fill(0)
      for (let i = 0; i < ARM_STATE_SIZE; i++) way[i] = holds[least * STROKE_HOLD + 1 + i]!
      for (const wind of STROKE_WINDS) {
        let worst = 0
        for (let k = 1; k < STROKE_STARTS; k++) if (costs[k]! > costs[worst]!) worst = k
        // the hold alone costs as much already, however it is wound back, and so does any left
        if (own >= costs[worst]!) return false
        strokeFrom(way, wind)
        const cost = strokeCost(way, costs[worst]!)
        if (cost >= costs[worst]!) continue
        costs[worst] = cost
        starts[worst]!.set(way)
      }
      return true
    }
    // the hold the decision found at the point, and the net of the others the arm has there
    way.fill(0)
    for (let i = 0; i < ARM_STATE_SIZE; i++) way[i] = states[pin * ARM_STATE_SIZE + i]!
    if (ontoPoint(way)) keepHold()
    // the same joints put the striking part on the point from two places, with the elbow nearly straight and well bent: looked for from the hand held before the chest toward the
    // point, not from where the decision had it, which aimed high was over the head and all the net with it, the forearm through the face
    const toPoint = v.held.copy(local.point).sub(v.a.fromArray(track.shoulder)).normalize()
    toPoint.x += track.bones.right[2]! * STROKE_BEFORE
    toPoint.z -= track.bones.right[0]! * STROKE_BEFORE
    toPoint.setLength(armReachOf(spec, STROKE_BENT)).add(v.a.fromArray(track.shoulder))
    for (const swivel of STROKE_NET[0]) {
      for (const twist of STROKE_NET[1]) {
        for (const bent of STROKE_NET[2]) {
          for (const aside of STROKE_NET[3]) {
            way.fill(0)
            toPoint.toArray(way)
            way[3] = swivel * spec.swivel
            way[4] = twist * spec.twist
            way[5] = bent * (bent < 0 ? swings[0] : swings[1])
            way[6] = aside * (aside < 0 ? swings[2] : swings[3])
            if (ontoPoint(way)) keepHold()
          }
          yield
        }
      }
    }
    while (windBack()) yield
    /** Goes down from `start`, which costs `cost`, joint by joint, from the halving `from` to the one before `to`: what it comes to. */
    const descend = function* (start: Float64Array, cost: number, from: number, to: number): Generator<void, number> {
      strokeCost(start, Infinity)
      strokes.kept.set(strokes.used)
      // the joints asked in turn since the last step taken: once each has been, the rest of the round is asked already
      let asked = 0
      for (let halving = from, scale = 0.5 ** (from + 1); halving < to; ) {
        let better = false
        for (let i = 3; i < STROKE_WAY && asked < STROKE_WAY - 3; i++) {
          asked++
          for (let side = -1; side <= 1; side += 2) {
            tried.set(start)
            tried[i] = tried[i]! + side * scale * SWEEP_STEPS[i % ARM_STATE_SIZE]!
            if (i < ARM_STATE_SIZE) {
              strokeInto(tried, false, 0)
              for (let j = 3; j < ARM_STATE_SIZE; j++) tried[j] = marchScratch.now[j]!
              if (!ontoPoint(tried)) continue
            }
            const next = strokeCost(tried, cost * STROKE_GAIN, i < ARM_STATE_SIZE ? 'all' : i < ARM_STATE_SIZE * 2 ? 'up' : 'on')
            if (next >= cost * STROKE_GAIN) continue
            cost = next
            start.set(tried)
            strokes.kept.set(strokes.used)
            better = true
            asked = 0
            // again the same way in the fine steps, while it helps; a long step that did leaves the others to say which way next
            if (from === 0) break
            side -= 2
          }
          yield
        }
        if (better) continue
        asked = 0
        halving++
        scale /= 2
      }
      return cost
    }
    // each start goes down by its long steps, until one comes to keep all it must; the short ones are the best one's, and another's only where that one still loses what it must keep
    let best = Infinity
    for (let k = 0; k < STROKE_STARTS && best > STROKE_KEPT; k++) {
      if (costs[k] === Infinity) continue
      costs[k] = yield* descend(starts[k]!, costs[k]!, 0, STROKE_COARSE)
      best = Math.min(best, costs[k]!)
    }
    best = Infinity
    for (let tries = 0; tries < STROKE_REFINED && best > STROKE_LOST; tries++) {
      let least = 0
      for (let k = 1; k < STROKE_STARTS; k++) if (costs[k]! < costs[least]!) least = k
      if (costs[least] === Infinity) break
      const cost = yield* descend(starts[least]!, costs[least]!, STROKE_COARSE, STROKE_HALVINGS)
      costs[least] = Infinity
      if (cost >= best) continue
      best = cost
      way.set(starts[least]!)
    }
    if (best === Infinity) return
    for (let k = first; k <= last; k++) {
      const time = times[k]!
      if (k <= pin) strokeInto(way, false, Math.max(0, Math.min(1, (phases.impact - time) / (phases.impact - phases.strike))))
      else strokeInto(way, true, Math.max(0, Math.min(1, (time - phases.impact) / (phases.recover - phases.impact))))
      states.set(marchScratch.now, k * ARM_STATE_SIZE)
    }
  }

  /**
   * The blow's working arm marched once through the stroke just built (`HandStrikeTrack`, golpe-antebraco 2026-12-11): the hand rigid on the tool as `toward` lays it, each sample's
   * wrist and turn asked of the arm chain stepped from the sample before (the first from rest, solved free), within the arm's ranges and rate, so one blow is one arm with no
   * branch changed between frames. Where the arm's tip would come within `TRACK_TIP_CLEAR` of a ball of the body (the head), the sample's wrist is pushed out and the step taken
   * again from the same state. Runs inside the decision (already the deferred `BLOW_DECISION` job): no worker category of its own. False with no arm to march (a body with no bones).
   */
  const marchTrack = (hand: THREE_NS.Object3D, working: HoldFrame): boolean => {
    marched.ready = false
    marched.work = null
    const bones = working.shell?.bones
    if (!bones || !working.chest) return false
    // the hand on the tool, measured once: the tool laid at the blow's start, the hand the body is asked at for it
    readChest(working.chest, chest.live)
    stroke.at(0, chest.live, pose)
    heldKept.position.copy(hand.position)
    heldKept.quaternion.copy(hand.quaternion)
    toward(hand)
    const asked = options.targetsNow()?.[options.working()]
    if (asked) {
      handInTool.position.fromArray(asked.position)
      handInTool.quaternion.fromArray(asked.quaternion)
    }
    // while the tool is laid there, as the hand that holds it: put back, it is wherever the last frame drew it, in the first person the view's hold
    supportOnTool(working)
    hand.position.copy(heldKept.position)
    hand.quaternion.copy(heldKept.quaternion)
    hand.updateMatrixWorld(true)
    if (!asked) return false
    q.a.copy(pose.quaternion).invert()
    handInTool.position.sub(pose.grip).applyQuaternion(q.a)
    handInTool.quaternion.premultiply(q.a)
    handInTool.inverse.copy(handInTool.quaternion).invert()
    track.hand = options.working()
    track.bones.upper = bones.upper
    track.bones.fore = bones.fore
    track.bones.palm = bones.palm
    for (let i = 0; i < 3; i++) {
      track.bones.right[i] = bones.right[i]!
      track.shoulder[i] = working.shell!.joint[i]!
    }
    viewsOf()
    const states = track.states
    const target = marchScratch.target
    const count = TRACK_SAMPLES
    // the swivel's reference: the impact's own shoulder-to-wrist line, the one the impact was decided on (`heldOnChain`), so the arm marched there has the ranges it was decided in
    marchScratch.push.set(0, 0, 0)
    targetAt(blow.phases?.impact ?? 0, marchScratch.push)
    if (!lineInto(target, track.shoulder, track.reference)) return false
    const spec = strikeArmSpecOf(track.hand, track.bones, track.reference)
    marched.spec = spec
    // the impact is a sample of its own, at the clip's impact on the clock's step: the arm is pinned there (§13.4)
    const pin = Math.min(count - 1, Math.max(1, Math.round(((blow.phases?.impact ?? 0) / blow.duration) * (count - 1))))
    for (let k = 0; k < count; k++) {
      const time = k === pin ? (blow.phases?.impact ?? 0) : (blow.duration * k) / (count - 1)
      track.times[k] = time
      const at = k * ARM_STATE_SIZE
      marchScratch.push.set(0, 0, 0)
      v.c.set(0, 0, 0)
      for (let tries = 0; ; tries++) {
        targetAt(time, v.c)
        if (k === 0) {
          // from rest: every joint at zero, the wrist where it is asked
          marchScratch.seed.fill(0)
          marchScratch.seed[0] = target[0]!
          marchScratch.seed[1] = target[1]!
          marchScratch.seed[2] = target[2]!
          armStep(spec, track.shoulder, marchScratch.seed, 0, target, 0, Infinity, states, at, null, 0)
        } else {
          armStep(spec, track.shoulder, states, at - ARM_STATE_SIZE, target, 0, time - track.times[k - 1]!, states, at, null, 0)
        }
        const inside = tipInside(at)
        // the impact is where it is aimed
        if (inside <= 0 || k === pin || tries >= TRACK_CLEAR_TRIES) break
        v.c.addScaledVector(marchScratch.push, inside)
      }
      marchScratch.targets.set(target, k * ARM_TARGET_SIZE)
    }
    // the path goes through the aimed impact: the arm solved free on the impact's hold there, marched back to the windup and on to the recovery within its rate (§13.4)
    // through the strike and the follow-through the arm is on the table; it crosses from its rest over the windup and back to it over the recovery
    const strikeFrom = Math.min(pin, Math.max(1, Math.floor(((blow.phases?.strike ?? 0) / blow.duration) * (count - 1))))
    const recoverFrom = Math.min(count - 2, Math.max(pin, Math.ceil(((blow.phases?.recover ?? blow.duration) / blow.duration) * (count - 1))))
    armPinMarch(spec, track.shoulder, marchScratch.targets, track.times, count, pin, states, marchScratch.back, null)
    // the recovery ends in the arm at rest (`armPinMarch`), and the whole move keeps the arm's rate
    states.set(marchScratch.back.subarray((count - 1) * ARM_STATE_SIZE, count * ARM_STATE_SIZE), (count - 1) * ARM_STATE_SIZE)
    // the strike is the march back from the impact: the one out of the rest may hold the impact on another branch
    states.set(marchScratch.back.subarray(strikeFrom * ARM_STATE_SIZE, pin * ARM_STATE_SIZE), strikeFrom * ARM_STATE_SIZE)
    track.count = count
    track.id++
    marched.work = sweepsOf(strikeFrom, pin, recoverFrom, count)
    return true
  }

  /** The support hand on the tool as it is laid now (`pose`), and the arm it is asked of; none with the tool in one hand or a body with no bones. */
  const supportOnTool = (working: HoldFrame): void => {
    supported.on = false
    supported.ready = false
    track.support = null
    const shell = options.supportBodyHold?.()?.shell
    const bones = shell?.bones
    if (!bones || !working.chest || !input.support || !input.slide) return
    const targets = options.targetsNow()
    const side = options.working() === 'L' ? 'R' : 'L'
    const asked = targets?.[side]
    if (!asked) return
    const { inTool, arm, hollow } = supported
    q.a.copy(pose.quaternion).invert()
    inTool.position.fromArray(asked.position).sub(pose.grip).applyQuaternion(q.a)
    inTool.quaternion.copy(q.a).multiply(q.b.fromArray(asked.quaternion))
    const fist = targets?.slideL?.hollow ?? HAND_FIST
    hollow.set(fist.along, -fist.depth, 0)
    supported.round = targets?.slideL?.round === true
    arm.hand = side
    arm.bones.upper = bones.upper
    arm.bones.fore = bones.fore
    arm.bones.palm = bones.palm
    for (let i = 0; i < 3; i++) {
      arm.bones.right[i] = bones.right[i]!
      arm.shoulder[i] = shell.joint[i]!
      // ahead of the body: the elbow's zero is the pole's whatever line it is counted on
      arm.reference[i] = [bones.right[2]!, 0, -bones.right[0]!][i]!
    }
    supported.spec = strikeArmSpecOf(side, arm.bones, arm.reference, true)
    supported.on = true
  }
  /** The wrist and the turn asked of the support hand at the samples `first` to `last`, the working arm's states known there. */
  const supportAsked = (first: number, last: number): void => {
    for (let k = first; k <= last; k++) {
      armForward(marched.spec!, track.shoulder, track.states, k * ARM_STATE_SIZE, marchScratch.fk, 0)
      toolOfArm(marchScratch.fk, marchScratch.pose)
      supportOf(supported.targets, k)
    }
  }
  /** The wrist and the turn of the support hand on the tool in `marchScratch.pose`, into the sample `k` of `targets`. */
  const supportOf = (targets: Float64Array, k: number): void => {
    const { inTool, asked, palm } = supported
    const { grip, quaternion } = marchScratch.pose
    const place = slideInReach(slideRange.rest)
    asked.copy(quaternion).multiply(inTool.quaternion)
    palm.copy(inTool.position).applyQuaternion(quaternion).add(grip).addScaledVector(v.haft, slideRange.rest - place)
    supportTarget(targets, k)
  }
  /** What the support arm costs with its hand on the tool in `marchScratch.pose`, on the elbow that costs least; 0 with the tool in one hand. */
  const supportHeld = (): number => {
    if (!supported.on) return 0
    const { spec, arm, held, elbow, round } = supported
    supportOf(held, 0)
    return armEasiest(spec!, arm.shoulder, held, 0, round, supportCost, elbow)
  }
  /** The wrist of the support hand turned as `supported.asked` with its palm at `supported.palm`, into the sample `k` of `targets`. */
  const supportTarget = (targets: Float64Array, k: number): void => {
    const { arm, asked, palm } = supported
    const at = k * ARM_TARGET_SIZE
    v.a.set(1, 0, 0).applyQuaternion(asked).multiplyScalar(-arm.bones.palm).add(palm).toArray(targets, at)
    asked.toArray(targets, at + 3)
  }
  const supportCost = (fk: Float64Array, short: number): number => (bonesInside(fk) / SWEEP_BODY_SLACK) ** 2 + forearmInTrunk(fk) + behindCost(fk, supported.arm.bones) + (short / SUPPORT_SHORT) ** 2
  /** The same at the sample `supported.first + k`, the head where it is then. */
  const supportCostAt = (k: number, fk: Float64Array, short: number): number => {
    if (k !== supported.moment) momentAt(track.times[supported.first + (supported.moment = k)]!)
    return supportCost(fk, short)
  }
  /** What a forearm posed as `fk` costs in the trunk. */
  const forearmInTrunk = (fk: Readonly<Float64Array>): number => {
    let deepest = 0
    for (let i = 0; i < 3; i++) {
      rod.from[i] = fk[i]!
      rod.to[i] = fk[3 + i]!
    }
    for (const { from, to, radius } of input.clearance.capsules) deepest = Math.max(deepest, radius + FOREARM_HALF - segmentsApart(rod.from, rod.to, from, to))
    return (deepest / SWEEP_BODY_SLACK) ** 2
  }
  /**
   * The support arm through the samples `first` to `last` of a move whose impact is at `pin` (`first` there: that sample is drawn already and stays): the hand on the haft at each, the elbow on the one way round
   * that costs least over them all. Where the wrist is short of the turn asked, the fist stays closed round the haft with the turn it has; a round haft turns in it.
   */
  const supportMarched = (first: number, last: number, pin: number): void => {
    if (!supported.on) return
    const drawn = first === pin
    supportAsked(first, last)
    const { spec, arm, targets, cells, fk, turn, authored, asked, palm, fist, hollow, rounds } = supported
    const { states } = arm
    if (!spec) return
    const from = first * ARM_STATE_SIZE
    const count = last - first + 1
    supported.first = first
    supported.moment = -1
    // the hand goes from the impact outward, as the working arm does
    const held = pin - first
    armThread(spec, arm.shoulder, targets.subarray(first * ARM_TARGET_SIZE), track.times.subarray(first), count, drawn ? states[from + 3]! : Number.NaN, held, supported.round, supportCostAt, states.subarray(from), cells)
    for (let n = drawn ? 1 : 0; n < count; n++) {
      const k = first + (n <= held ? held - n : n)
      const beside = k < pin ? k + 1 : k - 1
      const step = spec.rate * Math.abs(track.times[k]! - track.times[beside]!)
      const at = k * ARM_STATE_SIZE
      const aim = k * ARM_TARGET_SIZE
      authored.fromArray(targets, aim + 3)
      palm.set(1, 0, 0).applyQuaternion(authored).multiplyScalar(arm.bones.palm).add(v.a.fromArray(targets, aim))
      fist.copy(hollow).applyQuaternion(authored).add(palm)
      for (let laid = 0; laid < SUPPORT_LAID; laid++) {
        armForward(spec, arm.shoulder, states, at, fk, 0)
        turn.set(fk[6]!, fk[7]!, fk[8]!, fk[9]!)
        if (supported.round && laid < SUPPORT_LAID - 1) {
          // a round haft (the hand's z) turns in the fist: the fingers point along the forearm to within the wrist's bend, the turn kept as it runs on from the sample beside, so
          // the hand asked half a turn round never changes sides
          v.a.fromArray(fk, 3).sub(v.b.fromArray(fk)).applyQuaternion(q.a.copy(authored).invert())
          let round = Math.atan2(v.a.y, v.a.x)
          if (n > 0) round += 2 * Math.PI * Math.round((rounds[beside]! - round) / (2 * Math.PI))
          rounds[k] = round
          const about = (round + Math.max(-SUPPORT_BEND, Math.min(SUPPORT_BEND, -round))) / 2
          asked.copy(authored).multiply(q.a.set(0, 0, Math.sin(about), Math.cos(about)))
        } else asked.copy(turn)
        if (turn.angleTo(asked) < SUPPORT_SQUARE) break
        palm.copy(hollow).applyQuaternion(asked).negate().add(fist)
        supportTarget(targets, k)
        if (n === 0) armLay(spec, arm.shoulder, targets, aim, states[at + 3]!, states, at)
        else armLay(spec, arm.shoulder, targets, aim, states[at + 3]!, states, at, beside * ARM_STATE_SIZE, step)
      }
    }
    supported.ready = true
    track.support = arm
  }

  /**
   * What is left of the march, a piece at a time: the windup's way round, at whose end the blow can be drawn up to its impact (`marched.ready`), and the recovery's. After each its
   * side of the impact is held to the arm's rate.
   */
  const sweepsOf = function* (strikeFrom: number, pin: number, recoverFrom: number, count: number): Generator<void, void> {
    const { states, times } = track
    const spec = marched.spec!
    const { pushes, back } = marchScratch
    // each side of the impact on its own: the recovery's way is found with the windup already drawn, which nothing may touch again
    const windupPaced = (): void => armPushAt(spec, track.shoulder, pushes, times, pin + 1, pin, states, back)
    const recoveryPaced = (): void => armPushAt(spec, track.shoulder, pushes, times.subarray(pin), count - pin, 0, states.subarray(pin * ARM_STATE_SIZE), back)
    yield* strokeOver(strikeFrom, pin, recoverFrom)
    yield* sweepOver(0, strikeFrom, Infinity)
    windupPaced()
    recoveryPaced()
    supportMarched(0, recoverFrom, pin)
    marched.ready = true
    yield
    // the recovery starts as the follow-through ends; where no way back from there keeps all it must (the trunk turned the hand out of the view), from sooner in it
    const followed = recoverFrom
    let left = yield* sweepOver(followed, count - 1, Infinity)
    for (let sooner = 1; sooner < SWEEP_SOONER && left > SWEEP_KEPT; sooner++) left = Math.min(left, yield* sweepOver(Math.round(followed + ((pin - followed) * sooner) / SWEEP_SOONER), count - 1, left))
    recoveryPaced()
    supportMarched(pin, count - 1, pin)
  }
  /** Runs the march's work on, a piece at least, until it is done (true) or `deadline`; with `playable`, only until the blow can be drawn up to its impact. */
  const marchOn = (deadline: number, clock: () => number, playable = false): boolean => {
    while (marched.work && !(playable && marched.ready)) {
      if (marched.work.next().done) marched.work = null
      else if (clock() >= deadline) return !marched.work
    }
    return true
  }

  const decide = (hand: THREE_NS.Object3D): boolean => {
    const attack = blow.attack!
    blow.hand = hand
    const working = options.bodyHold?.()
    if (!working || !options.gripNow(local.grip)) return false
    measureTool(blow.model!)
    // the body is tried on the blow's clip, which it plays only once the attack has started it (`HandStrike.clip`)
    trial.clip = attack.clip
    trial.clipHand = options.working()
    if (!readBody(hand, working) || !readAim(working)) return false
    // the impact is held on the chain the arm draws (§13.3.1), the shoulder where the working shell has it
    const bones = working.shell?.bones
    impactArm.spec = bones ? { ...strikeArmSpecOf(options.working(), bones), reference: impactArm.reference } : null
    impactArm.palm = bones?.palm ?? 0
    for (let i = 0; i < 3; i++) impactArm.shoulder[i] = workingShell.joint[i]!
    const thrust = attack.stroke.path === 'thrust'
    input.path = attack.stroke.path
    turn.windUp = attack.stroke.windUpTurn
    turn.follow = attack.stroke.followTurn
    turn.wristLag = thrust ? 0 : attack.stroke.wristLag
    turn.wristRange = working.shell?.cock ?? 0
    reach.trialStep = Number.NaN
    for (const sampled of sampleChests) sampled.step = Number.NaN
    // aimed past the reach (R3, specs/golpe-na-mira-design.md §0): when no hold the arm gives lands anywhere on the aim's line (a short body under a view aimed over its
    // shoulder), the blow is decided once more along the same way from its pivot, so it swings through the air at its reach toward what is aimed at, not from the bracket's
    // near end behind the eye
    for (let pass = 0; pass < 2; pass++) {
      // the decision probes distances on the shells and the impact's hold; the arm is asked of the strike's samples once, as the decided impact's table is built
      input.hold = null
      reach.trunkSwings = false
      forgetImpacts()
      const query: StrikeQuery = { surface: reach.surface, bounds: { near: reach.near, far: reach.far }, stepRange: reach.step, fits }
      decideStrike(query, decision)
      // nowhere on the aim do the hands wind up: the farthest hold with the edge leading, swung by the chest's own turn, before one the arm only reaches
      if (!decision.onSurface && impactArm.spec) {
        decidedProbe.commitStep = decision.commitStep
        // the decision's own verdict there, where it asked it: the table is laid again below
        if ((impactAt(decision.distance, decision.commitStep)?.verdict ?? fits(decision.distance, decidedProbe)) !== 'fits') {
          reach.trunkSwings = true
          decideStrike(query, decision)
        }
      }
      // the table is the decided impact's (the last probe may have been another distance)
      decidedProbe.commitStep = decision.commitStep
      // the arm is asked only for the decided table, and for its neighbours when it does not fit with it; none fitting, the decided table is drawn
      input.hold = options.trialReach ? holdPort : null
      if (fits(decision.distance, decidedProbe) !== 'fits' && input.hold && !decision.onSurface) {
        let found = false
        for (const step of NEIGHBOURS) {
          const distance = decision.distance + step * NEIGHBOUR_STEP
          if (distance < reach.near || distance > reach.far) continue
          if (fits(distance, decidedProbe) === 'fits') {
            let good = distance
            let bad = distance - Math.sign(step) * NEIGHBOUR_STEP
            let last = true
            for (let i = 0; i < NEIGHBOUR_HALVINGS; i++) {
              const middle = (good + bad) / 2
              last = fits(middle, decidedProbe) === 'fits'
              if (last) good = middle
              else bad = middle
            }
            // the table drawn is the one that fits (the last halving may have tried another)
            if (!last) fits(good, decidedProbe)
            decision.distance = good
            found = true
            break
          }
        }
        if (!found) fits(decision.distance, decidedProbe)
      }
      if (pass > 0 || !hold.unreached || reach.surface !== null) break
      v.origin.copy(v.pivot)
      reach.near = alongTo(working.strike!.near + tool.length)
      reach.far = alongTo(working.strike!.far + tool.length)
    }
    // the last centimetres of the reach leave the arm one hold, the elbow locked and the hand where it falls: in the open air the blow lands short of them, where the arm has a swing
    if (!decision.onSurface && !hold.unreached) {
      let room = 0
      for (const share of STROKE_ROOMS) {
        const distance = decision.distance - share * STROKE_ROOM
        if (distance <= reach.near || fits(distance, decidedProbe) !== 'fits') continue
        room = share * STROKE_ROOM
        break
      }
      decision.distance -= room
      // the table drawn is the decided one's (the last try may have been another)
      if (room === 0) fits(decision.distance, decidedProbe)
    }
    const armAsked = input.hold !== null
    input.hold = null
    strike.commitStep = decision.commitStep
    landing.distance = decision.distance
    landing.onSurface = decision.onSurface
    turns.effective = handPath.turnEffective
    turns.asked = turn.windUp
    stroke.build({
      input, path: handPath, phases: blow.phases!, duration: blow.duration, strikeLocal: local.strike, gripLocal: local.grip, edgeLocal: local.edge,
      impactChest: chest.impact, beforeImpactChest: chest.before, before: (blow.phases!.impact - blow.phases!.strike) / HAND_PATH_SAMPLES.strike, rest: local.restTurn, armAsked,
      strikeHeld: armAsked && options.firstPerson?.() !== true, ...(impactArm.spec ? { impactEdge: holdPort.impactEdge } : {}),
    })
    marchTrack(hand, working)
    return true
  }

  /** The support hand's place on the haft (σ) nearest `place` that its arm reaches on the tool in `marchScratch.pose`; none, the one nearest its shoulder. */
  const slideInReach = (place: number): number => {
    haftTurned(marchScratch.pose.quaternion)
    v.a.copy(marchScratch.pose.grip).add(v.beside).sub(v.shell.fromArray(supportShell.joint))
    const nearest = v.a.dot(v.haft)
    const aside = v.a.lengthSq() - nearest ** 2
    const reach = Math.sqrt(Math.max(0, supportShell.far ** 2 - aside))
    const held = Math.max(slideRange.min, Math.min(slideRange.max, Math.max(nearest - reach, Math.min(nearest + reach, place))))
    // nor in the elbow's fold: to the nearer way out of it the haft has
    const fold = Math.sqrt(Math.max(0, supportShell.near ** 2 - aside))
    if (Math.abs(held - nearest) >= fold) return held
    const [down, up] = [nearest - fold, nearest + fold]
    if (down < slideRange.min) return Math.min(slideRange.max, up)
    if (up > slideRange.max) return down
    return held < nearest ? down : up
  }

  /**
   * The tool where the marched arm holds it at `time` (§13.4): the arm's state between its two samples (`armBlend`), its hand (`armForward`) and the tool rigid in it
   * (`toolOfArm`), carried by the chest as it is now. The tool has no path of its own: the stroke's table is what the arm was asked, the arm's answer is what is drawn, so the
   * palm never leaves the handle and the tool never turns in the hand. The support keeps its place on the haft the table gave it, or the
   * nearest its arm reaches (`slideInReach`).
   */
  const drawnByArm = (time: number): void => {
    const times = track.times
    const last = track.count - 1
    let k = Math.min(last - 1, Math.max(0, Math.floor((time / blow.duration) * last)))
    while (k > 0 && times[k]! > time) k--
    while (k < last - 1 && times[k + 1]! <= time) k++
    const span = times[k + 1]! - times[k]!
    const share = span > 0 ? Math.min(1, Math.max(0, (time - times[k]!) / span)) : 0
    armBlend(marched.spec!, track.shoulder, track.states, k * ARM_STATE_SIZE, track.states, (k + 1) * ARM_STATE_SIZE, share, marchScratch.now, 0)
    armForward(marched.spec!, track.shoulder, marchScratch.now, 0, marchScratch.fk, 0)
    toolOfArm(marchScratch.fk, marchScratch.pose)
    if (input.support && input.slide) placed.slide = slideInReach(supported.ready ? slideRange.rest : placed.slide)
    pose.quaternion.copy(chest.live.quaternion).multiply(marchScratch.pose.quaternion)
    pose.grip.copy(marchScratch.pose.grip).applyQuaternion(chest.live.quaternion).add(chest.live.position)
    if (!supported.ready) return
    const { arm, spec, fk, turn, palm } = supported
    armBlend(spec!, arm.shoulder, arm.states, k * ARM_STATE_SIZE, arm.states, (k + 1) * ARM_STATE_SIZE, share, marchScratch.now, 0)
    armForward(spec!, arm.shoulder, marchScratch.now, 0, fk, 0)
    turn.set(fk[6]!, fk[7]!, fk[8]!, fk[9]!)
    // the fist stays closed round the haft, whatever the two arms' blends between two samples or an arm short of it by a hair leave between them
    const { inTool, asked, fist, hollow } = supported
    asked.copy(marchScratch.pose.quaternion).multiply(inTool.quaternion)
    fist.copy(hollow).applyQuaternion(asked).add(palm.copy(inTool.position).applyQuaternion(marchScratch.pose.quaternion)).add(marchScratch.pose.grip).addScaledVector(v.haft, slideRange.rest - placed.slide)
    palm.copy(hollow).applyQuaternion(turn).negate().add(fist)
    palm.applyQuaternion(chest.live.quaternion).add(chest.live.position)
    turn.premultiply(chest.live.quaternion)
  }

  /**
   * Puts `hand` so the model's grip is at `pose.grip` and the model turned as `pose.quaternion`. Its nodes' world matrices are left to who reads them: a decision asks the arm for a
   * hundred tools, and each question reads the few nodes the hands hold (`targetsNow`, which brings their own way up to date), never the whole model's.
   */
  const toward = (hand: THREE_NS.Object3D): void => {
    const model = blow.model!
    hand.quaternion.copy(pose.quaternion).multiply(q.b.copy(model.quaternion).invert())
    hand.position.set(0, 0, 0)
    model.localToWorld(v.drawn.copy(local.grip))
    hand.position.copy(pose.grip).sub(v.drawn)
  }
  return {
    begin(attack, phases, duration, model, id, hand) {
      const started = performance.now()
      // the prepared decision is the blow's when it was made for this blow on the inputs it reads now
      const prepared =
        prep.marching && prep.decided && prep.attack === attack && prep.model === model && prep.id === id && prep.hand === hand && prep.duration === duration &&
        prep.clipPhases !== null && prep.clipPhases.strike === phases.strike && prep.clipPhases.impact === phases.impact && prep.clipPhases.recover === phases.recover &&
        keyInto(liveKey, hand, model, attack, impactOnStep(phases, onStep.blow)) && keyIsKept()
      forgetPrepared()
      prep.attack = null
      blow.attack = attack
      blow.phases = impactOnStep(phases, onStep.blow)
      blow.duration = duration
      blow.model = model
      blow.id = id
      blow.decided = false
      blow.failed = false
      placed.drawn = false
      strikePointOf(THREE, model, attack.with, local.strike)
      edgeDirectionOf(THREE, model, id, local.edge)
      commitTo(attack)
      strike.commitStep = 0
      blow.hand = hand
      if (prepared) {
        counts.prepared++
        blow.decided = true
        strike.commitStep = decision.commitStep
        marchOn(Infinity, clockNow, true)
        counts.beginMs = performance.now() - started
        return
      }
      // decided now, on the hold as the attack finds it (the body not yet playing the blow's clip, `HandStrike.clip`)
      counts.late++
      blow.decided = decide(hand)
      blow.failed = !blow.decided
      marchOn(Infinity, clockNow, true)
      counts.beginMs = performance.now() - started
    },
    prepare(attack, phases, duration, model, id, hand) {
      prep.checked = false
      if (attack === prep.attack && phases === prep.clipPhases && duration === prep.duration && model === prep.model && id === prep.id && hand === prep.hand) return
      forgetPrepared()
      prep.attack = attack
      prep.clipPhases = phases
      prep.phases = phases ? impactOnStep(phases, onStep.prep) : null
      prep.duration = duration
      prep.model = model
      prep.id = id
      prep.hand = hand
    },
    queue,
    decisions: () => counts,
    end() {
      forgetPrepared()
      marched.work = null
      blow.attack = null
      blow.model = null
      blow.hand = null
      blow.decided = false
      blow.failed = false
    },
    get active() {
      return blow.attack !== null && !blow.failed
    },
    place(time, hand) {
      if (!blow.attack || !blow.model || blow.failed) return false
      if (!blow.decided) {
        blow.decided = decide(hand)
        blow.failed = !blow.decided
        if (blow.failed) return false
      }
      // the windup's way at the least, and past the impact the recovery's too
      if (marched.work) marchOn(Infinity, clockNow, time < blow.phases!.impact)
      const live = options.bodyHold?.()?.chest
      if (!live) return false
      readChest(live, chest.live)
      stroke.at(time, chest.live, pose)
      // the support's place on the haft (the table's slide), as the stroke carries it down the tool's length
      placed.slide = v.b.subVectors(pose.grip, pose.support).dot(v.a.copy(local.along).applyQuaternion(pose.quaternion))
      if (marched.ready) {
        // the track plays at the blow's time, carried by the chest as it is now (the arm that draws it reads both, `HandStrikeTrack`)
        track.time = time
        for (let i = 0; i < 3; i++) track.chest.position[i] = live.position[i]!
        for (let i = 0; i < 4; i++) track.chest.quaternion[i] = live.quaternion[i]!
        drawnByArm(time)
      }
      toward(hand)
      hand.updateMatrixWorld(true)
      if (supported.ready) {
        hand.worldToLocal(supported.onHand.position.copy(supported.palm))
        supported.onHand.quaternion.copy(hand.getWorldQuaternion(q.a).invert()).multiply(supported.turn)
      }
      placed.shift.copy(slide.haft).applyQuaternion(pose.quaternion).multiplyScalar(slideRange.rest - placed.slide)
      placed.drawn = true
      return true
    },
    handStrike() {
      if (!blow.attack || blow.failed) return null
      strike.track = blow.decided && marched.ready ? track : null
      return strike
    },
    supportPose() {
      if (!blow.attack || !blow.hand || blow.failed || !blow.decided || !marched.ready || !supported.ready || !placed.drawn) return null
      const { onHand } = supported
      blow.hand.localToWorld(v.a.copy(onHand.position)).toArray(supported.pose.position)
      blow.hand.getWorldQuaternion(q.a).multiply(onHand.quaternion).toArray(supported.pose.quaternion)
      return supported.pose
    },
    supportShift(out) {
      if (!blow.attack || blow.failed || !blow.decided || !reach.twoHands || !placed.drawn) return false
      out.copy(placed.shift)
      return true
    },
    landing() {
      if (!blow.decided) return null
      const live = options.bodyHold?.()?.chest
      if (live) readChest(live, chest.live)
      landing.point.copy(local.point).applyQuaternion(chest.live.quaternion).add(chest.live.position)
      return landing
    },
    turns: () => (blow.decided ? turns : null),
  }
}
