/**
 * A family blow drawn as its attack says (specs/golpe-na-mira-design.md §2.3, §2.4 rev. 3 and rev. 4, §2.6): where it lands is decided once as the blow starts (`decideStrike`),
 * with the hands' path solved in the chest's frame (`solveHandPath`) as the probe of whether the body lands it; the body's own trials at the strike's start, the impact and just
 * before it lend the chest the path rides then. At the impact the tool is the one the drawn arm holds there with its edge (a thrust: its point) going the family's way, and the
 * sweep's plane is that held tool's: nothing turns the tool after it. The table is built once; each frame the tool is the stroke carried by the chest as the body has it now (`HoldFrame.chest`), from the hold's
 * rest through the windup, the strike and the follow-through and back to it, nothing blended in the world. The impact point is kept in the chest's frame, so a body that walks
 * through its blow carries it. Nothing is allocated per frame.
 */
import type * as THREE_NS from 'three'
import { DEFERRED_QUEUE_ID, HAND_STRIKE_TRACK_VERSION } from '@adatechnology/game-contracts'
import type { ArmShell, BlowPhases, BodyClearance, DeferredQueue, HandPose, HandStrike, HandStrikeTrack, HandTargets, HoldFrame, ReachTrial, ReachTrialOf, StrikeCommitShares, ToolHand, Vec3 } from '@adatechnology/game-contracts'
import { CHORD_LEAD, HAND_PATH_SAMPLES, HAND_PATH_SHAPES, createHandPath, createStrikeDecision, decideStrike, handPathSectionStart, solveHandPath } from '@adatechnology/game-weapons'
import type { HandPath, HandPathHold, HandPathInput, HandPathSample, MeleeAttack, StrikeFit, StrikeProbe, StrikeQuery } from '@adatechnology/game-weapons'

import { ARM_POSE_SIZE, ARM_RESIDUAL_SIZE, ARM_STATE_SIZE, ARM_TARGET_SIZE, armBlend, armForward, armStep } from '@adatechnology/game-characters'
import type { ArmChainSpec } from '@adatechnology/game-characters'
import { strikeArmSpecOf } from '@adatechnology/game-characters-three'
import { edgeDirectionOf, farQuarterOf, strikePointOf } from './strike-point'
import { createStrikeStroke, sweepInto } from './strike-stroke'

/** Turns of the held tool about its striking way tried round the whole circle at the impact (`holdAtImpact`), then halved this many times about the best. */
const HOLD_STEPS = 12
const HOLD_REFINE = 4
/** Steps each way of the wrist's cock tried about the best turn, out to half its range (`holdAtImpact`). */
const HOLD_COCKS = 4
/**
 * How far the arm may leave the working hand turned from a sample's tool and it still holds it (`HandPathHold.holds`), radians. Where the hand gets to is the shells' (the
 * decision's and the table's radii); the arm is asked the turn it gives, as the impact's hold asks it (`heldAt`).
 */
const HELD_TURN_SLACK = 0.01
/** Numbers a trial is read into (`ask`): the pose's place and turn, then the right and the left elbow's swivel (NaN when the arms do not say). */
const TRIAL_NUMBERS = 9
/** Times the impact's hold is asked again with the tool the arm gave, until the arm gives it back (`holdAtImpact`). */
const HOLD_SETTLE = 6
/** Numbers of the body's clearance in a key (`clearanceInto`): each sphere's middle and radius, each capsule's ends and radius, as many as a table takes. */
const CLEARANCE_KEY = HAND_PATH_SHAPES * 4 + HAND_PATH_SHAPES * 7
/**
 * Numbers of the inputs a decision reads (`keyInto`): the eye, the aim, both hold frames, the body's clearance, the hand group, the hold's targets, the grip and the body's chest
 * tried at two moments.
 */
const KEY_LENGTH = 16 + 3 + 2 * 27 + CLEARANCE_KEY + 16 + 14 + 3 + 14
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
/** The table's samples, all sections (`HandPathInput.hold`'s chests are tried once a sample). */
/** Samples the blow's arm is marched through (`HandStrikeTrack`), evenly over the blow: a 0.8 s blow is stepped every 8.5 ms, under a frame. */
const TRACK_SAMPLES = 96
/** The least the tool's tip keeps off a ball of the body (the head) past its radius, metres, in the march; and how many times a sample pushes its wrist out to keep it. */
const TRACK_TIP_CLEAR = 0.15
/**
 * The share of the arm's length (shoulder to wrist) the marched arm reaches with its shoulder blade at rest: a wrist the stroke draws farther off is reached by the blade sliding
 * toward it (`HandStrikeTrack.slides`), within the slide its shell counts, never by the arm stretched past its bones.
 */
const MARCH_REACH = 0.95
const TRACK_CLEAR_TRIES = 3
/**
 * The rolls of the hand about the tool's length tried at each sample of the march (`marchTrack`), evenly round the haft: rolling the fist round the haft keeps the tool's line, its
 * grip and its tip (the aim's), so only the forearm's twist and the wrist change. The arm takes, through the whole blow, the rolls it holds best nearest its neutral twist
 * (semi-pronation): the table no longer asks a twist past the arm's limit (golpe-antebraco passo 3, the hand left 58° off it).
 */
const TRACK_ROLLS = 24
/** The most the roll's choice moves between two samples, in steps of the roll's grid (15°). */
const TRACK_ROLL_REACH = 1
/**
 * What the roll's choice weighs against a radian of the hand left unmatched (`marchTrack`): a metre of the wrist left short, a radian of the forearm's twist off neutral, a radian
 * of the elbow folded past `TRACK_ELBOW_FOLD` (the wrist rolled round the haft comes nearer the shoulder), and a radian of roll between samples (the fist does not spin on the haft).
 */
const TRACK_WRIST_COST = 4
const TRACK_TWIST_COST = 0.3
const TRACK_ELBOW_COST = 3
const TRACK_ROLL_COST = 0.4
/** The elbow's flexion (radians from straight) past which the roll's choice pays for it: a little under the 130° a person's windup stays within. */
const TRACK_ELBOW_FOLD = (125 * Math.PI) / 180
const SAMPLE_COUNT = HAND_PATH_SAMPLES.windup + HAND_PATH_SAMPLES.strike + HAND_PATH_SAMPLES.follow + HAND_PATH_SAMPLES.recover + 4

export interface StrikeSlide {
  /** The ends of the shaft the support hand slides on, and where it holds it, in the model's own space. */
  readonly from: THREE_NS.Vector3
  readonly to: THREE_NS.Vector3
  readonly rest: THREE_NS.Vector3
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
  /**
   * The working hand that holds the tool as the last `place` drew it from the blow's joint track (world: the middle of the palm and the hand's turn, as `HandTargets` lays a hand),
   * into `out`; false with no track drawn. Through such a blow the tool is seated in the drawn hand at this hold, not at the rest's.
   */
  heldHand(out: { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }): boolean
  /** The blow as the body is asked to commit to it (`HandTargets.strike`), or null. */
  handStrike(): HandStrike | null
  /**
   * How far (world) the support hand's place on the haft is from the hold's own, as the stroke's table slides it at the last `place` (`HandPathSample.slide` against the authored
   * spacing), into `out`; false with no drawn blow or one hand.
   */
  supportShift(out: THREE_NS.Vector3): boolean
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
  }
  const local = {
    strike: new THREE.Vector3(), grip: new THREE.Vector3(), edge: new THREE.Vector3(), along: new THREE.Vector3(), restTurn: new THREE.Quaternion(), point: new THREE.Vector3(),
    edgeSquare: new THREE.Vector3(),
  }
  const slide: StrikeSlide = { from: new THREE.Vector3(), to: new THREE.Vector3(), rest: new THREE.Vector3() }
  const q = { a: new THREE.Quaternion(), b: new THREE.Quaternion(), model: new THREE.Quaternion() }
  const basis = new THREE.Matrix4()
  const kept = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  /** The impact's hold search (`holdAtImpact`): the way the striking part goes in, two axes across it, and whether no hold it tried was in the arms' reach. */
  const hold = { way: new THREE.Vector3(), first: new THREE.Vector3(), second: new THREE.Vector3(), unreached: false }
  const pose = { grip: new THREE.Vector3(), support: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const workingShell = { joint: [0, 0, 0] as Vec3, near: 0, far: 0, cock: 0 }
  const supportShell = { joint: [0, 0, 0] as Vec3, near: 0, far: 0, cock: 0 }
  const slideRange = { min: 0, max: 0, rest: 0 }
  const restPose = { grip: [0, 0, 0] as Vec3, tool: [0, 0, 0] as Vec3 }
  const impact = { grip: [0, 0, 0] as Vec3, tool: [0, 0, 0] as Vec3 }
  const trunkMotion = { turn: [0, 0, 0, 1] as [number, number, number, number], shift: [0, 0, 0] as Vec3 }
  const tool = { length: 0, butt: 0, halfWidth: 0 }
  const turn: Writable<HandPathInput['turn']> = { windUp: 0, follow: 0, trunk: 0, trunkFollow: 0, wristLag: 0, wristRange: 0, minTurnShare: 0 }
  const input: Writable<HandPathInput> & { centre: Vec3; axis: Vec3; aim: Vec3 } = {
    path: 'arc', working: workingShell, support: null, slide: null, tool, impact, centre: [0, 0, 0], axis: [1, 0, 0], aim: [0, 0, -1], turn,
    clearance: NO_CLEARANCE, view: null, rest: null, trunkMotion,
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
    slides: new Float64Array(TRACK_SAMPLES * 3), shoulder: [0, 0, 0], bones: { upper: 0, fore: 0, palm: 0, right: [1, 0, 0] }, reference: [0, 0, 1], time: 0, chest: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
  }
  const marched: { spec: ArmChainSpec | null; ready: boolean } = { spec: null, ready: false }
  // the hand rigid on the tool (`toward`): the middle of the palm and the hand's turn in the tool's frame (grip and `pose.quaternion`)
  const handInTool = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), inverse: new THREE.Quaternion() }
  /**
   * The two grips the hand moves between through a blow (`gripAt`): the one the arm makes at rest (`rest`: the hold's hand asked a turn past the joints, so the tool drawn in the
   * arm's hand starts the blow where the body draws it now) and the one the impact's hold was laid for (`asked`, `holdAtImpact`).
   */
  const grips = {
    rest: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() },
    asked: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() },
  }
  const marchScratch = {
    target: new Float64Array(ARM_TARGET_SIZE), seed: new Float64Array(ARM_STATE_SIZE), fk: new Float64Array(ARM_POSE_SIZE),
    pose: { grip: new THREE.Vector3(), support: new THREE.Vector3(), quaternion: new THREE.Quaternion() },
    aimed: { grip: new THREE.Vector3(), support: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, hand: new THREE.Vector3(), turn: new THREE.Quaternion(), tip: new THREE.Vector3(),
    push: new THREE.Vector3(), roll: new THREE.Quaternion(), trial: new Float64Array(ARM_STATE_SIZE), residual: new Float64Array(ARM_RESIDUAL_SIZE), blend: new Float64Array(ARM_STATE_SIZE), shoulder: [0, 0, 0] as Vec3, slide: 0,
    chest: chestOf(), axis: new THREE.Vector3(), edge: new THREE.Vector3(), want: new THREE.Vector3(), normal: new THREE.Vector3(), mean: new THREE.Vector3(),
    tips: Array.from({ length: TRACK_SAMPLES }, () => new THREE.Vector3()), axes: Array.from({ length: TRACK_SAMPLES }, () => new THREE.Vector3()),
    edges: Array.from({ length: TRACK_SAMPLES }, () => new THREE.Vector3()), cov: new Float64Array(9), still: new THREE.Vector3(), plane: new THREE.Vector3(),
    chains: new Float64Array(TRACK_ROLLS * ARM_STATE_SIZE), moved: new Float64Array(TRACK_ROLLS * ARM_STATE_SIZE), cost: new Float64Array(TRACK_ROLLS), next: new Float64Array(TRACK_ROLLS),
    from: new Int8Array(TRACK_SAMPLES * TRACK_ROLLS), rolls: new Float64Array(TRACK_SAMPLES),
  }
  /** The tool's roll in the fist through the blow (`gripRoll`, radians about its length): the grip on the haft the march chose so the edge lies in the arc the arm swings. */
  const gripRoll = { angle: 0 }
  /** The working hand as `place` last drew it (world: the middle of the palm and its turn), the hand the tool is seated in through a blow with its track (`StrikeBlow.heldHand`). */
  const drawnHand = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), drawn: false }
  const trial: { weight: number; commitStep: number; commit: StrikeCommitShares; at: number; clip: string; clipHand: ToolHand; swivel: { R?: number; L?: number } | undefined } = {
    weight: 1, commitStep: 0, commit, at: 0, clip: '', clipHand: 'R', swivel: undefined,
  }
  /**
   * Where each elbow went round in the trial of each sample, at the trial step it was asked (`HandStrike.swivel`): a sample starts its elbows from a neighbour already asked, so the
   * table is reached on one continuous elbow along the path, not on a swivel found afresh per sample that folds between two of them (specs/golpe-na-mira-design.md §12.13).
   */
  const sampleSwivels = Array.from({ length: SAMPLE_COUNT }, () => ({ R: 0, L: 0, step: Number.NaN }))
  const swivelSeed = { R: 0, L: 0 }
  const landing = { point: new THREE.Vector3(), distance: 0, onSurface: false }
  const decidedProbe: StrikeProbe = { choke: 0, commitStep: 0, close: false }
  // the phases a blow is drawn on (`impactOnStep`), the blow's and the prepared one's own
  const onStep = { blow: { strike: 0, impact: 0, recover: 0 }, prep: { strike: 0, impact: 0, recover: 0 } }
  const blow = { attack: null as MeleeAttack | null, phases: null as BlowPhases | null, duration: 0, model: null as THREE_NS.Object3D | null, hand: null as THREE_NS.Object3D | null, id: '', decided: false, failed: false }
  const reach = { surface: null as number | null, near: 0, far: 0, step: 0, trialStep: Number.NaN, twoHands: false }
  const turns = { effective: 0, asked: 0 }
  /** The support hand's shift along the haft at the last `place` (world). */
  const placed = { shift: new THREE.Vector3(), drawn: false }

  /**
   * The prepared decision (`prepare`, `queue`): the blow it is for, the inputs it read (`key`), and the trials it asked, kept in order (`journal`), so a unit that runs out of its
   * frame starts the decision again on the same inputs and asks the body only past them. `ready`: the decision is made for `key`. `checked`: the key was read again since the
   * last update (`prepare`), which is the queue's work too: read in `pending`, outside the frame's budget, it cost 0.24 ms a frame.
   */
  const prep = {
    attack: null as MeleeAttack | null, phases: null as BlowPhases | null, clipPhases: null as BlowPhases | null, duration: 0, model: null as THREE_NS.Object3D | null, id: '',
    hand: null as THREE_NS.Object3D | null, keyLength: 0, ready: false, checked: false, decided: false, on: false, calls: 0, kept: 0, fresh: 0, deadline: 0, clock: null as (() => number) | null,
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
   * Every input a decision reads, into `out`: the eye, the aim, both hold frames, the hand group the tool hangs in, the hold's targets and the grip; and, for what of the body the
   * frames don't show (the clip it plays and how far it has come in), its chest tried on the blow `attack` at the clip's start and at its strike.
   */
  const keyInto = (out: Float64Array, hand: THREE_NS.Object3D, model: THREE_NS.Object3D, attack: MeleeAttack, phases: BlowPhases): boolean => {
    camera.updateWorldMatrix(true, false)
    let k = 0
    for (let i = 0; i < 16; i++) out[k++] = camera.matrixWorld.elements[i]!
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
    commit.hipTurn = attack.commit.hipTurn
    commit.chestTurn = attack.commit.chestTurn
    commit.lean = attack.commit.lean
    commit.followTurn = attack.commit.followTurn
    probe.clip = attack.clip
    probe.clipHand = options.working()
    for (let moment = 0; moment < 2; moment++) {
      probe.at = moment === 0 ? 0 : phases.strike
      targets.strike = probe
      const chestThen = options.trialReach?.(targets, 'body')?.chest
      targets.strike = null
      for (let i = 0; i < 3; i++) out[k++] = chestThen ? chestThen.position[i]! : ABSENT
      for (let i = 0; i < 4; i++) out[k++] = chestThen ? chestThen.quaternion[i]! : ABSENT
    }
    return k === KEY_LENGTH
  }
  const keyIsKept = (): boolean => {
    for (let i = 0; i < KEY_LENGTH; i++) if (liveKey[i] !== prepKey[i]) return false
    return true
  }
  const forgetPrepared = (): void => {
    prep.ready = false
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
      prep.kept = 0
    }
    return !prep.ready
  }
  /** One unit of the prepared decision: it runs on from the trials it kept until it is made or the frame's time is spent. */
  const runPrepared = (deadline: number, clock: () => number): number => {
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
      prep.decided = decide(hand)
      prep.ready = true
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
    pending: () => (prep.attack && prep.hand && prep.model && prep.phases && !blow.attack && options.trialReach && (!prep.checked || !prep.ready) ? 1 : 0),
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
    targets.strike = trial
    const tried = ask(targets, 'body')
    targets.strike = null
    if (!tried) return false
    out.position.fromArray(tried, 0)
    out.quaternion.fromArray(tried, 3)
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
    reach.twoHands = options.slideNow(slide)
    if (!reach.twoHands) {
      input.slide = null
      return
    }
    // the support hand holds the haft `σ` from the working grip toward the butt (`HandPathInput.slide`)
    const from = v.a.copy(local.grip).sub(slide.from).dot(local.along)
    const to = v.b.copy(local.grip).sub(slide.to).dot(local.along)
    slideRange.min = Math.min(from, to)
    slideRange.max = Math.max(from, to)
    slideRange.rest = Math.max(slideRange.min, Math.min(slideRange.max, v.a.copy(local.grip).sub(slide.rest).dot(local.along)))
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
    const leads = holdAtImpact(attack, probe.commitStep)
    impact.tool[0] = v.tool.x
    impact.tool[1] = v.tool.y
    impact.tool[2] = v.tool.z
    impact.grip[0] = v.grip.x
    impact.grip[1] = v.grip.y
    impact.grip[2] = v.grip.z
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
    // a table fits when the path does (`HandPath.fits`: reached, every sample held when the arm is asked) and swings as its stroke asks: one that holds none of a turn asked is no blow
    if (handPath.fits && (turn.windUp <= NO_TURN || handPath.turnEffective > NO_TURN) && leads) return 'fits'
    // no hold of the tool on the point is in the arms' reach: the point is past them
    if (hold.unreached) return 'too-far'
    return beyondReach(v.grip) ? 'too-far' : 'too-near'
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
    // the way the striking part goes in (`hold.way`) and two axes across it, the first from the radius (a thrust: the sweep across the aim)
    if (thrust) hold.way.fromArray(input.aim)
    else hold.way.copy(v.sweep)
    hold.first.copy(thrust ? v.sweep : v.a.copy(local.point).sub(v.centre)).addScaledVector(hold.way, -hold.first.dot(hold.way))
    if (hold.first.lengthSq() < 1e-10) hold.first.set(0, 1, 0).addScaledVector(hold.way, -hold.way.y)
    hold.first.normalize()
    hold.second.crossVectors(hold.way, hold.first)
    holdTurned(thrust, 0, 0)
    hold.unreached = false
    const hand = blow.hand
    if (!options.trialReach || !hand) return true
    kept.position.copy(hand.position)
    kept.quaternion.copy(hand.quaternion)
    // round the whole circle, nearest the radius first (a tie keeps it), then halving about the best
    let best = Number.NaN
    let bestLead = -Infinity
    for (let k = 0; k < HOLD_STEPS; k++) {
      const angle = ((k + 1) >> 1) * (k & 1 ? 1 : -1) * ((2 * Math.PI) / HOLD_STEPS)
      const lead = heldLead(thrust, angle, 0, step)
      if (lead > bestLead + 1e-9) {
        bestLead = lead
        best = angle
      }
    }
    for (let refine = 1, size = Math.PI / HOLD_STEPS; refine <= HOLD_REFINE && !Number.isNaN(best); refine++, size /= 2) {
      const from = best
      for (let sign = -1; sign <= 1; sign += 2) {
        const lead = heldLead(thrust, from + sign * size, 0, step)
        if (lead > bestLead + 1e-9) {
          bestLead = lead
          best = from + sign * size
        }
      }
    }
    // then the wrist's cock about that turn, within its range (`ArmShell.cock`)
    let bestCock = 0
    for (let k = 1; k <= HOLD_COCKS && !Number.isNaN(best); k++) {
      for (let sign = -1; sign <= 1; sign += 2) {
        const cock = (sign * k * workingShell.cock) / (2 * HOLD_COCKS)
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
      // the held tool asked with its head on the point, and laid as the arm holds it there, until the arm gives back the tool it is asked (the table's samples are asked the same):
      // nothing turns it after this
      heldInto()
      for (let settle = 0; settle < HOLD_SETTLE; settle++) {
        leads = heldAt(hand, step)
        if (!leads) break
        heldInto()
        if (2 * Math.acos(Math.min(1, Math.abs(q.a.w))) <= HELD_TURN_SLACK) break
      }
      leads = leads && heldInShells(v.grip, v.tool) && (thrust ? v.tool.dot(hold.way) : v.edge.dot(hold.way)) >= CHORD_LEAD
    } else holdTurned(thrust, 0, 0)
    hand.position.copy(kept.position)
    hand.quaternion.copy(kept.quaternion)
    hand.updateMatrixWorld(true)
    return leads
  }
  /** The tool asked at the impact turned `angle` round its striking way (`hold`): its length, edge and grip into `v.tool`, `v.edge`, `v.grip`. */
  const holdTurned = (thrust: boolean, angle: number, cock: number): void => {
    v.cocked.copy(hold.first).multiplyScalar(Math.cos(angle)).addScaledVector(hold.second, Math.sin(angle))
    if (thrust) {
      v.tool.copy(hold.way)
      v.edge.copy(v.cocked)
    } else {
      v.tool.copy(v.cocked)
      v.edge.copy(hold.way)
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
    if (!heldInShells(v.b.copy(local.point).addScaledVector(v.held, -tool.length), v.held)) return -Infinity
    return thrust ? v.held.dot(hold.way) : v.heldEdge.dot(hold.way) / Math.max(1e-9, Math.sqrt(1 - Math.min(1, v.heldEdge.dot(v.held) ** 2)))
  }
  /**
   * Whether a tool held at `grip` along `along` (chest-local, unit) is in the arms' reach: the grip in the working arm's shell and, with two hands, some place on the haft the support
   * slides to (`slideRange`) in the support's.
   */
  const heldInShells = (grip: THREE_NS.Vector3, along: THREE_NS.Vector3): boolean => {
    const working = grip.distanceTo(v.a.fromArray(workingShell.joint))
    if (working > workingShell.far || working < workingShell.near) return false
    if (!input.support || !input.slide) return true
    // the support's distance from its shoulder over the haft is least at the place nearest it and most at an end of the slide
    v.a.fromArray(supportShell.joint).sub(grip)
    const nearest = Math.max(slideRange.min, Math.min(slideRange.max, -v.a.dot(along)))
    const least = v.c.copy(v.a).addScaledVector(along, nearest).length()
    const most = Math.max(v.c.copy(v.a).addScaledVector(along, slideRange.min).length(), v.c.copy(v.a).addScaledVector(along, slideRange.max).length())
    return least <= supportShell.far && most >= supportShell.near
  }
  /** Poses the impact asked (`v.grip`, `v.tool`, `v.edge`) and reads the tool the arm holds there into `v.held` and `v.heldEdge` (chest-local), the arm's turn of the hand into `q.a`; false when the body does not answer. */
  const heldAt = (hand: THREE_NS.Object3D, step: number): boolean => {
    pose.quaternion.setFromRotationMatrix(basis.makeBasis(v.tool, v.up.crossVectors(v.edge, v.tool), v.edge)).multiply(q.model).premultiply(chest.impact.quaternion)
    pose.grip.copy(v.grip).applyQuaternion(chest.impact.quaternion).add(chest.impact.position)
    toward(hand)
    const targets = options.targetsNow()
    const asked = targets?.[options.working()]
    if (!targets || !asked) return false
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
    // the support's nearest place on the haft to its shoulder
    v.a.fromArray(impact.tool)
    v.b.fromArray(supportShell.joint).sub(grip)
    const along = Math.max(input.slide.min, Math.min(input.slide.max, -v.b.dot(v.a)))
    return v.b.addScaledVector(v.a, along).length() > supportShell.far
  }

  /** The aim's line from the eye, the surface it is on within the stepping reach, and the bracket of the search along it. */
  const readAim = (working: HoldFrame): boolean => {
    if (!working.strike) return false
    const attack = blow.attack!
    camera.getWorldPosition(v.origin)
    const target = options.aimTarget?.() ?? null
    if (target) v.direction.fromArray(target).sub(v.origin)
    else camera.getWorldDirection(v.direction)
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
    input.clearance = working.clearance ?? NO_CLEARANCE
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
  const askSample = (sample: Readonly<HandPathSample>): boolean => {
    const hand = blow.hand!
    const step = reach.trialStep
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
  const readChest = (from: HandPose, out: ChestScratch): void => {
    out.position.fromArray(from.position)
    out.quaternion.fromArray(from.quaternion)
  }

  /**
   * The hand on the tool at `time` into the blow (`handInTool`): the arm's rest grip through the windup's start, the impact's by the strike's start and through it, back to the
   * rest's by the blow's end, eased between (the fist working round the haft as the windup gathers, never a jump).
   */
  const gripAt = (time: number): void => {
    const phases = blow.phases!
    const share = time < phases.strike ? time / Math.max(1e-6, phases.strike) : time > phases.recover ? (blow.duration - time) / Math.max(1e-6, blow.duration - phases.recover) : 1
    const clamped = Math.max(0, Math.min(1, share))
    const eased = clamped * clamped * (3 - 2 * clamped)
    handInTool.position.copy(grips.rest.position).lerp(grips.asked.position, eased)
    handInTool.quaternion.copy(grips.rest.quaternion).slerp(grips.asked.quaternion, eased)
    handInTool.inverse.copy(handInTool.quaternion).invert()
  }
  /** The tool's pose (`out`: grip and turn, chest-local) the arm's pose `fk` (`armForward`) holds at `time`, the hand rigid on it (`handInTool`, `gripAt`). */
  const toolOfArm = (fk: Float64Array, time: number, out: { grip: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }): void => {
    gripAt(time)
    const turn = marchScratch.turn.set(fk[6]!, fk[7]!, fk[8]!, fk[9]!)
    // the middle of the palm: the palm's length on from the wrist along the hand's x
    const palm = marchScratch.hand.set(1, 0, 0).applyQuaternion(turn).multiplyScalar(track.bones.palm).add(v.a.set(fk[3]!, fk[4]!, fk[5]!))
    out.quaternion.copy(turn).multiply(handInTool.inverse)
    out.grip.copy(handInTool.position).applyQuaternion(out.quaternion).negate().add(palm)
  }

  /**
   * The wrist and the hand's turn (`marchScratch.target`, chest-local) that hold the tool as the stroke draws it at `time`, the tool turned `roll` in the arc's plane about
   * the point it strikes with (`marchScratch.plane`: its edge kept in it), the wrist pushed by `push`.
   */
  const targetAt = (time: number, push: THREE_NS.Vector3, roll: number): void => {
    gripAt(time)
    const drawn = stroke.localAt(time, marchScratch.pose)
    if (roll !== 0) {
      // turned about the point it strikes with, so that point keeps the stroke's path (the aim's, the arc's) and only the haft's line moves
      const pivot = marchScratch.axis.subVectors(local.strike, local.grip).applyQuaternion(drawn.quaternion).add(drawn.grip)
      marchScratch.roll.setFromAxisAngle(marchScratch.plane, roll)
      drawn.grip.sub(pivot).applyQuaternion(marchScratch.roll).add(pivot)
      drawn.quaternion.premultiply(marchScratch.roll)
    }
    const turn = marchScratch.turn.copy(drawn.quaternion).multiply(handInTool.quaternion)
    const palm = marchScratch.hand.copy(handInTool.position).applyQuaternion(drawn.quaternion).add(drawn.grip)
    // the wrist: the palm's length back from the middle of the palm along the hand's x
    palm.addScaledVector(v.a.set(1, 0, 0).applyQuaternion(turn), -track.bones.palm).add(push)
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
  const tipInside = (at: number, time: number): number => {
    armForward(marched.spec!, marchScratch.shoulder, track.states, at, marchScratch.fk, 0)
    toolOfArm(marchScratch.fk, time, marchScratch.pose)
    const tip = marchScratch.tip.copy(local.along).multiplyScalar(tool.length).applyQuaternion(marchScratch.pose.quaternion).add(marchScratch.pose.grip)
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

  /**
   * The blow's working arm marched once through the stroke just built (`HandStrikeTrack`, golpe-antebraco 2026-12-11): the hand rigid on the tool as `toward` lays it, each sample's
   * wrist and turn asked of the arm chain stepped from the sample before (the first from rest, solved free), within the arm's ranges and rate, so one blow is one arm with no
   * branch changed between frames. Where the arm's tip would come within `TRACK_TIP_CLEAR` of a ball of the body (the head), the sample's wrist is pushed out and the step taken
   * again from the same state. Runs inside the decision (already the deferred `BLOW_DECISION` job): no worker category of its own. False with no arm to march (a body with no bones).
   */
  /**
   * The shoulder sample `k` hangs from (`marchScratch.shoulder`) and its slide (`track.slides`): the shoulder blade slid toward the wrist asked (`marchScratch.target`) by what it lies
   * past `MARCH_REACH` of the arm, at most `marchScratch.slide`.
   */
  const slideTo = (k: number): void => {
    const target = marchScratch.target
    const dx = target[0]! - track.shoulder[0]
    const dy = target[1]! - track.shoulder[1]
    const dz = target[2]! - track.shoulder[2]
    const off = Math.sqrt(dx * dx + dy * dy + dz * dz)
    const slid = off > 1e-9 ? Math.min(marchScratch.slide, Math.max(0, off - MARCH_REACH * (track.bones.upper + track.bones.fore))) / off : 0
    for (let i = 0; i < 3; i++) {
      const by = (i === 0 ? dx : i === 1 ? dy : dz) * slid
      track.slides[k * 3 + i] = by
      marchScratch.shoulder[i] = track.shoulder[i]! + by
    }
  }

  /** The shoulder (`out`, chest-local) the track's arm hangs from `share` of the way from sample `k` to the next: the hold's shoulder and its slide between them. */
  const slidShoulder = (k: number, share: number, out: Vec3): Vec3 => {
    const next = Math.min(k + 1, track.count - 1)
    for (let i = 0; i < 3; i++) out[i] = track.shoulder[i]! + track.slides[k * 3 + i]! + (track.slides[next * 3 + i]! - track.slides[k * 3 + i]!) * share
    return out
  }

  const marchTrack = (hand: THREE_NS.Object3D, working: HoldFrame): boolean => {
    marched.ready = false
    const bones = working.shell?.bones
    if (!bones || !working.chest) return false
    // the hand on the tool, measured once: the tool laid at the blow's start, the hand the body is asked at for it
    readChest(working.chest, chest.live)
    stroke.at(0, chest.live, pose)
    heldKept.position.copy(hand.position)
    heldKept.quaternion.copy(hand.quaternion)
    toward(hand)
    const asked = options.targetsNow()?.[options.working()]
    hand.position.copy(heldKept.position)
    hand.quaternion.copy(heldKept.quaternion)
    hand.updateMatrixWorld(true)
    if (!asked) return false
    q.a.copy(pose.quaternion).invert()
    grips.asked.position.fromArray(asked.position).sub(pose.grip).applyQuaternion(q.a)
    grips.asked.quaternion.copy(q.a).multiply(q.b.fromArray(asked.quaternion))
    grips.rest.position.copy(grips.asked.position)
    grips.rest.quaternion.copy(grips.asked.quaternion)
    track.hand = options.working()
    track.bones.upper = bones.upper
    track.bones.fore = bones.fore
    track.bones.palm = bones.palm
    for (let i = 0; i < 3; i++) {
      track.bones.right[i] = bones.right[i]!
      track.shoulder[i] = working.shell!.joint[i]!
    }
    const states = track.states
    const target = marchScratch.target
    const count = TRACK_SAMPLES
    // the swivel's reference: the mean of the blow's shoulder-to-wrist lines, so none comes near its opposite
    v.c.set(0, 0, 0)
    marchScratch.push.set(0, 0, 0)
    for (let k = 0; k < count; k++) {
      targetAt((blow.duration * k) / (count - 1), marchScratch.push, 0)
      marchScratch.tip.set(target[0]! - track.shoulder[0], target[1]! - track.shoulder[1], target[2]! - track.shoulder[2])
      if (marchScratch.tip.lengthSq() > 1e-12) v.c.add(marchScratch.tip.normalize())
    }
    if (v.c.lengthSq() < 1e-12) return false
    v.c.normalize()
    track.reference[0] = v.c.x
    track.reference[1] = v.c.y
    track.reference[2] = v.c.z
    const spec = strikeArmSpecOf(track.hand, track.bones, track.reference)
    marched.spec = spec
    // the most the shoulder blade slides: what the shell counts past the bones' reach and the palm
    marchScratch.slide = Math.max(0, working.shell!.far - bones.palm - MARCH_REACH * (bones.upper + bones.fore))
    // the hand on the tool at rest is the one the arm can make there: the hold's hand asked a turn past the joints (the forearm's twist at its limit and the hand still 0.8 rad
    // off on a two-handed club), so the tool drawn in the arm's hand would have started the blow turned that far
    targetAt(0, marchScratch.still, 0)
    slideTo(0)
    marchScratch.seed.fill(0)
    marchScratch.seed[0] = target[0]!
    marchScratch.seed[1] = target[1]!
    marchScratch.seed[2] = target[2]!
    armStep(spec, marchScratch.shoulder, marchScratch.seed, 0, target, 0, Infinity, marchScratch.trial, 0, null, 0)
    armForward(spec, marchScratch.shoulder, marchScratch.trial, 0, marchScratch.fk, 0)
    stroke.localAt(0, pose)
    q.a.copy(pose.quaternion).invert()
    const fk = marchScratch.fk
    grips.rest.quaternion.set(fk[6]!, fk[7]!, fk[8]!, fk[9]!)
    grips.rest.position.set(1, 0, 0).applyQuaternion(grips.rest.quaternion).multiplyScalar(track.bones.palm).add(v.a.set(fk[3]!, fk[4]!, fk[5]!)).sub(pose.grip).applyQuaternion(q.a)
    grips.rest.quaternion.premultiply(q.a)
    if (strokePlaneOf()) rollsOf(spec, count)
    else marchScratch.rolls.fill(0)
    for (let k = 0; k < count; k++) {
      const time = (blow.duration * k) / (count - 1)
      track.times[k] = time
      const at = k * ARM_STATE_SIZE
      const roll = marchScratch.rolls[k]!
      v.c.set(0, 0, 0)
      for (let tries = 0; ; tries++) {
        targetAt(time, v.c, roll)
        slideTo(k)
        if (k === 0) {
          // from rest: every joint at zero, the wrist where it is asked
          marchScratch.seed.fill(0)
          marchScratch.seed[0] = target[0]!
          marchScratch.seed[1] = target[1]!
          marchScratch.seed[2] = target[2]!
          armStep(spec, marchScratch.shoulder, marchScratch.seed, 0, target, 0, Infinity, states, at, null, 0)
        } else {
          // the sample before carried along by the shoulder blade's slide since it, so its joints are the same arm about the shoulder they step from
          for (let i = 0; i < ARM_STATE_SIZE; i++) marchScratch.seed[i] = states[at - ARM_STATE_SIZE + i]!
          for (let i = 0; i < 3; i++) marchScratch.seed[i] = marchScratch.seed[i]! + track.slides[k * 3 + i]! - track.slides[(k - 1) * 3 + i]!
          armStep(spec, marchScratch.shoulder, marchScratch.seed, 0, target, 0, time - track.times[k - 1]!, states, at, null, 0)
        }
        const inside = tipInside(at, time)
        if (inside <= 0 || tries >= TRACK_CLEAR_TRIES) break
        v.c.addScaledVector(marchScratch.push, inside)
      }
    }
    track.count = count
    track.id++
    marched.ready = true
    gripRollOf()
    return true
  }

  /**
   * The hand's roll about the haft at each of the march's samples (`marchScratch.rolls`, radians, unwrapped): every roll of the grid is held by its own arm through the blow, each
   * sample laid at once from its own last (the joints' rate aside, so the choice sees where the arm can be, not how fast); the rolls through the blow are the cheapest path
   * (`TRACK_*_COST`) moving at most `TRACK_ROLL_REACH` steps a sample, from the hold's own roll the least away.
   */
  const rollsOf = (spec: ArmChainSpec, count: number): void => {
    const m = marchScratch
    const step = (2 * Math.PI) / TRACK_ROLLS
    const target = m.target
    // each roll's path carries the arm it steps (the joints' rate bound and the twist's branch the march itself will meet), from the cheapest of its neighbours before
    for (let k = 0; k < count; k++) {
      const time = (blow.duration * k) / (count - 1)
      const dt = k === 0 ? Infinity : time - (blow.duration * (k - 1)) / (count - 1)
      for (let j = 0; j < TRACK_ROLLS; j++) {
        const roll = j <= TRACK_ROLLS / 2 ? j * step : (j - TRACK_ROLLS) * step
        const at = j * ARM_STATE_SIZE
        targetAt(time, m.still, roll)
        slideTo(k)
        const shoulder = m.shoulder
        let best = Infinity
        let from = j
        for (let d = k === 0 ? 0 : -TRACK_ROLL_REACH; d <= (k === 0 ? 0 : TRACK_ROLL_REACH); d++) {
          const i = (j + d + TRACK_ROLLS) % TRACK_ROLLS
          if (k === 0) {
            m.seed.fill(0)
            m.seed[0] = target[0]!
            m.seed[1] = target[1]!
            m.seed[2] = target[2]!
            armStep(spec, shoulder, m.seed, 0, target, 0, dt, m.trial, 0, m.residual, 0)
          } else armStep(spec, shoulder, m.chains, i * ARM_STATE_SIZE, target, 0, dt, m.trial, 0, m.residual, 0)
          // the elbow's flexion from the shoulder-to-wrist reach
          const reach = Math.hypot(m.trial[0]! - shoulder[0], m.trial[1]! - shoulder[1], m.trial[2]! - shoulder[2])
          const upper = track.bones.upper
          const fore = track.bones.fore
          const inner = Math.acos(Math.max(-1, Math.min(1, (upper * upper + fore * fore - reach * reach) / (2 * upper * fore))))
          const here =
            m.residual[1]! + TRACK_WRIST_COST * m.residual[0]! + TRACK_TWIST_COST * Math.abs(m.trial[4]!) + TRACK_ELBOW_COST * Math.max(0, Math.PI - inner - TRACK_ELBOW_FOLD)
          const cost = (k === 0 ? TRACK_ROLL_COST * Math.abs(roll) : m.cost[i]! + TRACK_ROLL_COST * Math.abs(d) * step) + here
          if (cost < best) {
            best = cost
            from = i
            for (let n = 0; n < ARM_STATE_SIZE; n++) m.moved[at + n] = m.trial[n]!
          }
        }
        m.next[j] = best
        m.from[k * TRACK_ROLLS + j] = from
      }
      m.cost.set(m.next)
      m.chains.set(m.moved)
    }
    let j = 0
    for (let i = 1; i < TRACK_ROLLS; i++) if (m.cost[i]! < m.cost[j]!) j = i
    // back from the cheapest end, then unwrapped from the start so a roll never jumps a turn
    for (let k = count - 1; k >= 0; k--) {
      m.rolls[k] = j
      if (k > 0) j = m.from[k * TRACK_ROLLS + j]!
    }
    let last = 0
    for (let k = 0; k < count; k++) {
      const index = m.rolls[k]!
      const wrapped = index <= TRACK_ROLLS / 2 ? index * step : (index - TRACK_ROLLS) * step
      const roll = k === 0 ? wrapped : last + Math.atan2(Math.sin(wrapped - last), Math.cos(wrapped - last))
      m.rolls[k] = roll
      last = roll
    }
  }

  /** The chest at `time` between the strike's start and the recovery (world): the body's trials at the strike, just before the impact, at it and at the recovery, turned between. */
  const chestBetween = (time: number, out: ChestScratch): void => {
    const phases = blow.phases!
    const before = phases.impact - (phases.impact - phases.strike) / HAND_PATH_SAMPLES.strike
    const knots = time <= before ? [phases.strike, before, chest.strike, chest.before] as const : time <= phases.impact ? [before, phases.impact, chest.before, chest.impact] as const : [phases.impact, phases.recover, chest.impact, chest.recover] as const
    const span = knots[1] - knots[0]
    const share = span > 0 ? Math.max(0, Math.min(1, (time - knots[0]) / span)) : 0
    out.position.copy(knots[2].position).lerp(knots[3].position, share)
    out.quaternion.copy(knots[2].quaternion).slerp(knots[3].quaternion, share)
  }

  /**
   * The tool's roll in the fist for the blow (`gripRoll`): the arc is the one the marched arm swings, not one the family asks. The tip the arm's tool sweeps from the strike's start
   * to the recovery (world, the chest of each moment) is fitted a plane; through the impact and the follow-through the edge is wanted in it, square to the tool's length and going the
   * way the tip goes, and the grip on the haft is the mean roll that lays it there (the edge comes from the grip, never from a twist past the forearm's limit). A thrust or a tool whose
   * tip sweeps no plane keeps the hold's grip.
   */
  /** The least-squares plane's normal (`out`, unit) of `marchScratch.tips[first..last]`; false for fewer than three or all in one place. */
  const planeOf = (first: number, last: number, out: THREE_NS.Vector3): boolean => {
    const m = marchScratch
    const n = last - first + 1
    if (n < 3) return false
    m.mean.set(0, 0, 0)
    for (let k = first; k <= last; k++) m.mean.add(m.tips[k]!)
    m.mean.divideScalar(n)
    // the covariance's least eigenvector (power iteration on its trace less it)
    const c = m.cov
    c.fill(0)
    for (let k = first; k <= last; k++) {
      v.a.copy(m.tips[k]!).sub(m.mean)
      const x = v.a.x
      const y = v.a.y
      const z = v.a.z
      c[0] = c[0]! + x * x
      c[1] = c[1]! + x * y
      c[2] = c[2]! + x * z
      c[4] = c[4]! + y * y
      c[5] = c[5]! + y * z
      c[8] = c[8]! + z * z
    }
    c[3] = c[1]!
    c[6] = c[2]!
    c[7] = c[5]!
    const trace = c[0]! + c[4]! + c[8]!
    if (trace < 1e-8) return false
    for (let i = 0; i < 9; i++) c[i] = (i % 4 === 0 ? trace : 0) - c[i]!
    out.set(0.3, 0.5, 0.8).normalize()
    for (let i = 0; i < 200; i++) {
      out.set(c[0]! * out.x + c[1]! * out.y + c[2]! * out.z, c[3]! * out.x + c[4]! * out.y + c[5]! * out.z, c[6]! * out.x + c[7]! * out.y + c[8]! * out.z)
      if (out.lengthSq() < 1e-30) return false
      out.normalize()
    }
    return true
  }
  /**
   * The plane the stroke's tip sweeps through the strike (`marchScratch.plane`, chest-local): the march turns the tool only in it, so the arm takes the tool's line it can hold
   * and the edge stays in the arc. False when the strike draws no plane (the march then takes the table's turn).
   */
  const strokePlaneOf = (): boolean => {
    const phases = blow.phases!
    const m = marchScratch
    let first = -1
    let last = -1
    for (let k = 0; k < TRACK_SAMPLES; k++) {
      const time = (blow.duration * k) / (TRACK_SAMPLES - 1)
      if (time < phases.strike || time > phases.recover) continue
      const drawn = stroke.localAt(time, m.pose)
      m.tips[k]!.copy(local.along).multiplyScalar(tool.length).applyQuaternion(drawn.quaternion).add(drawn.grip)
      if (first < 0) first = k
      last = k
    }
    return first >= 0 && planeOf(first, last, m.plane)
  }
  const gripRollOf = (): void => {
    gripRoll.angle = 0
    const phases = blow.phases!
    const spec = marched.spec!
    const m = marchScratch
    const first = track.times.findIndex((time) => time >= phases.strike)
    let last = first
    if (first < 0) return
    for (let k = first; k < track.count && track.times[k]! <= phases.recover; k++) {
      armForward(spec, slidShoulder(k, 0, m.shoulder), track.states, k * ARM_STATE_SIZE, m.fk, 0)
      toolOfArm(m.fk, track.times[k]!, m.pose)
      chestBetween(track.times[k]!, m.chest)
      m.axes[k]!.copy(local.along).applyQuaternion(m.pose.quaternion).applyQuaternion(m.chest.quaternion)
      m.edges[k]!.copy(local.edgeSquare).applyQuaternion(m.pose.quaternion).applyQuaternion(m.chest.quaternion)
      m.tips[k]!.copy(local.along).multiplyScalar(tool.length).applyQuaternion(m.pose.quaternion).add(m.pose.grip).applyQuaternion(m.chest.quaternion).add(m.chest.position)
      last = k
    }
    if (!planeOf(first, last, m.normal)) return
    const normal = m.normal
    // the way the edge faces along the arc: the side the tip goes
    let way = 0
    for (let k = first + 1; k < last; k++) {
      v.b.subVectors(m.tips[k + 1]!, m.tips[k - 1]!)
      way += m.want.crossVectors(normal, m.axes[k]!).dot(v.b)
    }
    const sign = way >= 0 ? 1 : -1
    let sin = 0
    let cos = 0
    for (let k = first; k <= last; k++) {
      if (track.times[k]! < phases.impact) continue
      const axis = m.axes[k]!
      const want = m.want.crossVectors(normal, axis).multiplyScalar(sign)
      // a tool along the plane's normal has no edge in it: it weighs nothing
      const weight = want.length()
      if (weight < 1e-6) continue
      want.divideScalar(weight)
      const edge = m.edge.copy(m.edges[k]!)
      sin += weight * v.a.crossVectors(edge, want).dot(axis)
      cos += weight * edge.dot(want)
    }
    if (sin * sin + cos * cos < 1e-12) return
    gripRoll.angle = Math.atan2(sin, cos)
  }
  /** The grip's roll at `time` into the blow: none at rest, the blow's from the strike's start to the recovery, eased in through the windup and out through the recovery. */
  const gripRollAt = (time: number): number => gripRoll.angle * blowShareAt(time)
  /** 0 at rest, 1 from the strike's start to the recovery, eased in through the windup and out through the recovery. */
  const blowShareAt = (time: number): number => {
    const phases = blow.phases!
    const share = time < phases.strike ? time / Math.max(1e-6, phases.strike) : time > phases.recover ? (blow.duration - time) / Math.max(1e-6, blow.duration - phases.recover) : 1
    const eased = Math.max(0, Math.min(1, share))
    return eased * eased * (3 - 2 * eased)
  }

  const decide = (hand: THREE_NS.Object3D): boolean => {
    const attack = blow.attack!
    blow.hand = hand
    const working = options.bodyHold?.()
    if (!working || !options.gripNow(local.grip)) return false
    measureTool(blow.model!)
    if (!readBody(hand, working) || !readAim(working)) return false
    const thrust = attack.stroke.path === 'thrust'
    // the body is tried on the blow's clip, which it plays only once the attack has started it (`HandStrike.clip`)
    trial.clip = attack.clip
    trial.clipHand = options.working()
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
      const query: StrikeQuery = { surface: reach.surface, bounds: { near: reach.near, far: reach.far }, stepRange: reach.step, fits }
      decideStrike(query, decision)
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
      strikeHeld: armAsked && options.firstPerson?.() !== true,
    })
    marchTrack(hand, working)
    return true
  }

  /** Puts `hand` so the model's grip is at `pose.grip` and the model turned as `pose.quaternion`. */
  const toward = (hand: THREE_NS.Object3D): void => {
    const model = blow.model!
    hand.quaternion.copy(pose.quaternion).multiply(q.b.copy(model.quaternion).invert())
    hand.position.set(0, 0, 0)
    hand.updateMatrixWorld(true)
    model.localToWorld(v.drawn.copy(local.grip))
    hand.position.copy(pose.grip).sub(v.drawn)
    hand.updateMatrixWorld(true)
  }
  return {
    begin(attack, phases, duration, model, id, hand) {
      const started = performance.now()
      // the prepared decision is the blow's when it was made for this blow on the inputs it reads now
      const prepared =
        prep.ready && prep.decided && prep.attack === attack && prep.model === model && prep.id === id && prep.hand === hand && prep.duration === duration &&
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
      commit.hipTurn = attack.commit.hipTurn
      commit.chestTurn = attack.commit.chestTurn
      commit.lean = attack.commit.lean
      commit.followTurn = attack.commit.followTurn
      strike.commitStep = 0
      blow.hand = hand
      if (prepared) {
        counts.prepared++
        blow.decided = true
        strike.commitStep = decision.commitStep
        counts.beginMs = performance.now() - started
        return
      }
      // decided now, on the hold as the attack finds it (the body not yet playing the blow's clip, `HandStrike.clip`)
      counts.late++
      blow.decided = decide(hand)
      blow.failed = !blow.decided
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
      const live = options.bodyHold?.()?.chest
      if (!live) return false
      readChest(live, chest.live)
      drawnHand.drawn = false
      if (marched.ready && marched.spec) {
        // the tool where the marched arm holds it (the table asks only what the arm gives): the joints blended at `time` between the two samples about it, the tool rigid in the
        // fist at the blow's grip (`gripRollAt`), the support on the haft where the table slides it; carried by the chest as it is now, which the arm that draws the track reads too
        stroke.localAt(time, pose)
        const slid = v.b.subVectors(pose.grip, pose.support).dot(v.a.copy(local.along).applyQuaternion(pose.quaternion))
        const last = track.count - 1
        const at = Math.max(0, Math.min(blow.duration, time))
        let k = 0
        while (k < last - 1 && track.times[k + 1]! <= at) k++
        const span = track.times[k + 1]! - track.times[k]!
        const share = span > 0 ? Math.min(1, Math.max(0, (at - track.times[k]!) / span)) : 0
        const shoulder = slidShoulder(k, share, marchScratch.shoulder)
        armBlend(marched.spec, shoulder, track.states, k * ARM_STATE_SIZE, track.states, (k + 1) * ARM_STATE_SIZE, share, marchScratch.blend, 0)
        armForward(marched.spec, shoulder, marchScratch.blend, 0, marchScratch.fk, 0)
        toolOfArm(marchScratch.fk, at, pose)
        const fk = marchScratch.fk
        drawnHand.quaternion.set(fk[6]!, fk[7]!, fk[8]!, fk[9]!)
        drawnHand.position.set(1, 0, 0).applyQuaternion(drawnHand.quaternion).multiplyScalar(track.bones.palm).add(v.c.set(fk[3]!, fk[4]!, fk[5]!))
        drawnHand.position.applyQuaternion(chest.live.quaternion).add(chest.live.position)
        drawnHand.quaternion.premultiply(chest.live.quaternion)
        drawnHand.drawn = true
        // the point it strikes with on the stroke's (the aim's) through the strike: the hand turns the haft about the fist onto it, the arm's reach short of it left
        const onto = blowShareAt(at)
        if (onto > 0) {
          const aimed = marchScratch.aimed
          stroke.localAt(at, aimed)
          v.a.subVectors(local.strike, local.grip).applyQuaternion(aimed.quaternion).add(aimed.grip).sub(pose.grip)
          v.b.subVectors(local.strike, local.grip).applyQuaternion(pose.quaternion)
          if (v.a.lengthSq() > 1e-12 && v.b.lengthSq() > 1e-12) {
            marchScratch.roll.setFromUnitVectors(v.b.normalize(), v.a.normalize())
            pose.quaternion.premultiply(q.b.identity().slerp(marchScratch.roll, onto))
          }
        }
        v.a.copy(local.along).applyQuaternion(pose.quaternion)
        // the blow's grip: the fist rolled round the haft so the edge lies in the arm's arc
        pose.quaternion.premultiply(marchScratch.roll.setFromAxisAngle(v.a, gripRollAt(at)))
        pose.support.copy(pose.grip).addScaledVector(v.a, -slid)
        pose.grip.applyQuaternion(chest.live.quaternion).add(chest.live.position)
        pose.support.applyQuaternion(chest.live.quaternion).add(chest.live.position)
        pose.quaternion.premultiply(chest.live.quaternion)
        track.time = time
        for (let i = 0; i < 3; i++) track.chest.position[i] = live.position[i]!
        for (let i = 0; i < 4; i++) track.chest.quaternion[i] = live.quaternion[i]!
      } else stroke.at(time, chest.live, pose)
      toward(hand)
      // the support's place on the haft (the table's slide) against the authored one, along the tool's length
      v.a.copy(local.along).applyQuaternion(pose.quaternion)
      placed.shift.copy(v.a).multiplyScalar(slideRange.rest - v.b.subVectors(pose.grip, pose.support).dot(v.a))
      placed.drawn = true
      return true
    },
    heldHand(out) {
      if (!blow.attack || blow.failed || !drawnHand.drawn) return false
      out.position.copy(drawnHand.position)
      out.quaternion.copy(drawnHand.quaternion)
      return true
    },
    handStrike() {
      if (!blow.attack || blow.failed) return null
      strike.track = blow.decided && marched.ready ? track : null
      return strike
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
