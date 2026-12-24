/**
 * The stroke of a melee blow drawn from its hands' path (specs/golpe-na-mira-design.md §2.4 rev. 3): the table `solveHandPath` (game-weapons) solved in the chest's frame is
 * read at the blow's time and carried by the chest as it is then, `chest · local(table(u))`, so the trunk's turn moves the hands and the arms' reach, fixed in that frame, bounds
 * them. Through the strike the hands turn about the arc's axis (fastest at the impact) and the wrist uncocks the tool (gone at the impact with no speed); a thrust drives the grip
 * along the aim. The edge is laid along the striking part's velocity at the impact, computed from the schedule and the trunk's motion there: it leads by construction. Windup and
 * recovery run on the table's own samples from and back to the hold's rest. Nothing is allocated after `createStrikeStroke`.
 */
import type * as THREE_NS from 'three'
import type { BlowPhases, Vec3 } from '@adatechnology/game-contracts'
import { CHORD_LEAD, handPathSectionStart, HAND_PATH_SAMPLES } from '@adatechnology/game-weapons'
import type { HandPath, HandPathInput, HandPathSample, HandPathSection } from '@adatechnology/game-weapons'

type V3 = THREE_NS.Vector3
type Q = THREE_NS.Quaternion

/** A pose of the chest (world, or any frame the stroke is carried in). */
export interface ChestPose {
  readonly position: V3
  readonly quaternion: Q
}

/** A tool pose: where its working grip is, where the support hand holds it, and how the model is turned. */
export interface StrokePose {
  readonly grip: V3
  readonly support: V3
  readonly quaternion: Q
}

/** What a stroke is built from: the solved table, the blow's timing, the model's own measures, the chest at the impact and just before it. */
export interface StrokeBuild {
  readonly input: HandPathInput
  readonly path: HandPath
  readonly phases: BlowPhases
  /** The blow's whole length, seconds. */
  readonly duration: number
  /** In the model's own space: the striking point, the working grip and the way the edge faces. */
  readonly strikeLocal: V3
  readonly gripLocal: V3
  readonly edgeLocal: V3
  /** The chest at the impact and `before` seconds earlier (the body's trials): the trunk's share of the striking part's velocity. */
  readonly impactChest: ChestPose
  readonly beforeImpactChest: ChestPose
  readonly before: number
  /** The model's turn at rest in the chest's frame (the hold's pose as the blow starts); absent, the windup keeps the stroke's start turn. */
  readonly rest?: Q | null
  /** The table's samples were asked of the working arm (`HandPathInput.hold`): its windup's and recovery's tools and edges are the turns the arm holds, drawn as they are. */
  readonly armAsked?: boolean
  /**
   * The strike and follow-through are drawn on the table's tools and edges too, the turns the arm holds there (third person), where its edge leads the strike's chord; absent, they
   * keep the stroke's own turn, the edge laid along the impact's velocity.
   */
  readonly strikeHeld?: boolean
  /**
   * The tool's edge at the impact as the decision found the arm holding it (chest-local): the impact is drawn on it, so the arm marched to the impact is the arm it was decided
   * on. Absent, the edge is laid along the impact's velocity.
   */
  readonly impactEdge?: Vec3
}

export interface StrikeStroke {
  /** Builds the stroke once per blow: the impact's turn (edge along the impact's velocity) and the windup's ends. */
  build(build: StrokeBuild): void
  /** The pose at `time` seconds into the blow in the chest's frame, into `out`. */
  localAt<T extends StrokePose>(time: number, out: T): T
  /** The pose at `time` carried by `chest` as it is then (world), into `out`. */
  at<T extends StrokePose>(time: number, chest: ChestPose, out: T): T
  /** The striking part's velocity at the impact the edge was laid along, chest-local (m/s). */
  readonly impactVelocity: V3
}

/**
 * The world direction a blow sweeps for an aim along `forward`: `right` and `up` shares of the striker's view (the level right, and the up the aim's pitch tilts), mirrored for a
 * left hand. Into `out`.
 */
export const sweepInto = (share: { readonly right: number; readonly up: number }, forward: V3, mirrored: boolean, out: V3): V3 => {
  const flat = Math.hypot(forward.x, forward.z)
  if (flat < 1e-6) return out.set(0, 0, 0)
  // the level right of the aim, then the view's up: right × forward
  const rx = -forward.z / flat, rz = forward.x / flat
  const ux = -rz * forward.y, uy = rz * forward.x - rx * forward.z, uz = rx * forward.y
  const right = mirrored ? -share.right : share.right
  return out.set(rx * right + ux * share.up, uy * share.up, rz * right + uz * share.up).normalize()
}

/** What of a sample is interpolated: its radius, cock, slide, offset, or a coordinate of its grip. */
const FIELD = { radius: 0, cock: 1, slide: 2, offset: 3, gripX: 4, gripY: 5, gripZ: 6 } as const
type Field = (typeof FIELD)[keyof typeof FIELD]

const valueOf = (sample: Readonly<HandPathSample>, field: Field): number => {
  switch (field) {
    case FIELD.radius: return sample.radius
    case FIELD.cock: return sample.cock
    case FIELD.slide: return sample.slide
    case FIELD.offset: return sample.offset
    case FIELD.gripX: return sample.grip[0]
    case FIELD.gripY: return sample.grip[1]
    default: return sample.grip[2]
  }
}

/** The slope at knot `k` of a section's samples (Fritsch–Butland: a monotone cubic never overshoots its samples). */
const slopeAt = (samples: readonly HandPathSample[], start: number, count: number, k: number, field: Field): number => {
  const here = valueOf(samples[start + k]!, field)
  const left = k > 0 ? (here - valueOf(samples[start + k - 1]!, field)) * count : Number.NaN
  const right = k < count ? (valueOf(samples[start + k + 1]!, field) - here) * count : Number.NaN
  if (Number.isNaN(left)) return right
  if (Number.isNaN(right)) return left
  if (left * right <= 0) return 0
  return (2 * left * right) / (left + right)
}

/** A section's `field` at `share` of it, on the monotone cubic through its samples. */
const interpolate = (samples: readonly HandPathSample[], section: HandPathSection, share: number, field: Field): number => {
  const count = HAND_PATH_SAMPLES[section]
  const start = handPathSectionStart(section)
  const at = Math.max(0, Math.min(1, share)) * count
  const k = Math.min(count - 1, Math.floor(at))
  const t = at - k
  const h = 1 / count
  const t2 = t * t
  const t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * valueOf(samples[start + k]!, field) + (t3 - 2 * t2 + t) * h * slopeAt(samples, start, count, k, field)
    + (-2 * t3 + 3 * t2) * valueOf(samples[start + k + 1]!, field) + (t3 - t2) * h * slopeAt(samples, start, count, k + 1, field)
}

/** Below this angle (radians) the table's turn of a windup or recovery sample is the stroke's own. */
const SAME_TURN = 1e-6

const smooth = (k: number): number => {
  const c = Math.max(0, Math.min(1, k))
  return c * c * (3 - 2 * c)
}

export const createStrikeStroke = (THREE: typeof THREE_NS): StrikeStroke => {
  const built = {
    ready: false, thrust: false, strike: 0, impact: 0, recover: 0, duration: 0, handsTurn: 0, followTurn: 0, input: null as HandPathInput | null, path: null as HandPath | null,
    hasRest: false, armAsked: false,
  }
  const local = {
    centre: new THREE.Vector3(), axis: new THREE.Vector3(), radial: new THREE.Vector3(), aim: new THREE.Vector3(), impactGrip: new THREE.Vector3(), impactTool: new THREE.Vector3(),
    alongModel: new THREE.Vector3(), restTool: new THREE.Vector3(), startTool: new THREE.Vector3(), followTool: new THREE.Vector3(),
  }
  const turn = { impact: new THREE.Quaternion(), rest: new THREE.Quaternion(), start: new THREE.Quaternion(), end: new THREE.Quaternion(), swing: new THREE.Quaternion(), part: new THREE.Quaternion() }
  const v = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), point: new THREE.Vector3(), edge: new THREE.Vector3(), up: new THREE.Vector3() }
  const impactVelocity = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  const modelTurn = new THREE.Quaternion()
  const scratch = { grip: new THREE.Vector3(), support: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  /**
   * Per sample, the turn from the stroke's own (between the windup's and recovery's ends, the arc's in the strike and follow-through) to the table's (its tool and edge, as
   * the arm holds them): identity where the table keeps the stroke's, so the drawn turn is the table's at every sample and eased between them.
   */
  const toTable = {
    windup: Array.from({ length: HAND_PATH_SAMPLES.windup + 1 }, () => new THREE.Quaternion()),
    strike: Array.from({ length: HAND_PATH_SAMPLES.strike + 1 }, () => new THREE.Quaternion()),
    follow: Array.from({ length: HAND_PATH_SAMPLES.follow + 1 }, () => new THREE.Quaternion()),
    recover: Array.from({ length: HAND_PATH_SAMPLES.recover + 1 }, () => new THREE.Quaternion()),
  }

  /** The arc's (or thrust's) grip and turn at a share of the strike or follow-through, chest-local. */
  const strokeInto = (section: 'strike' | 'follow', share: number, out: StrokePose): void => {
    const path = built.path!
    const samples = path.samples
    const hands = section === 'strike' ? built.handsTurn * (1 - share * share) : -built.followTurn * (1 - (1 - share) * (1 - share))
    const cock = interpolate(samples, section, share, FIELD.cock)
    if (built.thrust) {
      out.grip.copy(local.impactGrip).addScaledVector(local.aim, -interpolate(samples, section, share, FIELD.radius))
      out.quaternion.copy(turn.impact)
    } else {
      v.a.copy(local.radial).applyAxisAngle(local.axis, hands)
      out.grip.copy(local.centre).addScaledVector(v.a, interpolate(samples, section, share, FIELD.radius)).addScaledVector(local.axis, interpolate(samples, section, share, FIELD.offset))
      out.quaternion.copy(turn.impact).premultiply(turn.swing.setFromAxisAngle(local.axis, hands + cock))
    }
    out.quaternion.premultiply(towardTable(section, share))
    supportOf(out, interpolate(samples, section, share, FIELD.slide))
  }
  /** The turn onto the table's at `share` of a section: its samples' `toTable`, slerped. */
  const towardTable = (section: HandPathSection, share: number): THREE_NS.Quaternion => {
    const count = HAND_PATH_SAMPLES[section]
    const at = Math.max(0, Math.min(1, share)) * count
    const k = Math.min(count - 1, Math.floor(at))
    return turn.part.slerpQuaternions(toTable[section][k]!, toTable[section][k + 1]!, at - k)
  }
  /** A windup or recovery: the grip on the table's samples, the model turning between the section's ends, then onto the table's turn at its samples. */
  const betweenInto = (section: 'windup' | 'recover', share: number, out: StrokePose): void => {
    endsInto(section, share, out)
    out.quaternion.premultiply(towardTable(section, share))
    supportOf(out, interpolate(built.path!.samples, section, share, FIELD.slide))
  }
  /** The table's turn of a windup or recovery sample: the model laid on its tool and edge (chest-local). */
  const sampleTurnInto = (sample: Readonly<HandPathSample>, out: THREE_NS.Quaternion): THREE_NS.Quaternion => {
    v.a.fromArray(sample.tool).normalize()
    v.c.fromArray(sample.edge).addScaledVector(v.a, -v.c.dot(v.a)).normalize()
    v.up.crossVectors(v.c, v.a)
    return out.setFromRotationMatrix(basis.makeBasis(v.a, v.up, v.c)).multiply(modelTurn)
  }
  /** A windup's or recovery's grip on the table's samples, the model turning between the section's ends. */
  const endsInto = (section: 'windup' | 'recover', share: number, out: StrokePose): void => {
    const samples = built.path!.samples
    out.grip.set(interpolate(samples, section, share, FIELD.gripX), interpolate(samples, section, share, FIELD.gripY), interpolate(samples, section, share, FIELD.gripZ))
    out.quaternion.slerpQuaternions(section === 'windup' ? turn.rest : turn.end, section === 'windup' ? turn.start : turn.rest, share)
    // the tool's length on the great circle the table's samples were solved on (the support's place on the haft is theirs): the turn about it is the slerp's
    const from = section === 'windup' ? local.restTool : local.followTool
    const to = section === 'windup' ? local.startTool : local.restTool
    turn.part.identity().slerp(turn.swing.setFromUnitVectors(from, to), share)
    v.a.copy(from).applyQuaternion(turn.part)
    v.b.copy(local.alongModel).applyQuaternion(out.quaternion)
    out.quaternion.premultiply(turn.swing.setFromUnitVectors(v.b, v.a))
  }
  const supportOf = (out: StrokePose, slide: number): void => {
    v.b.copy(local.alongModel).applyQuaternion(out.quaternion)
    out.support.copy(out.grip).addScaledVector(v.b, -slide)
  }
  /** The model's turn at the impact: its length along the tool's axis there, its edge along the striking part's velocity across that axis. */
  const impactTurn = (build: StrokeBuild): void => {
    const { input, path } = build
    const strikeTime = Math.max(1e-6, build.phases.impact - build.phases.strike)
    const length = local.alongModel.copy(build.strikeLocal).sub(build.gripLocal).length()
    local.alongModel.normalize()
    v.point.copy(local.impactGrip).addScaledVector(local.impactTool, length)
    // the hands: the turn running down to the impact at its fastest (2·turn per strike), or the thrust's grip driving on along the aim
    if (built.thrust) impactVelocity.copy(local.aim).multiplyScalar((2 * path.drawBack) / strikeTime)
    else impactVelocity.copy(v.a.copy(v.point).sub(local.centre)).cross(local.axis).multiplyScalar((2 * path.handsTurn) / strikeTime)
    // the trunk: the chest's motion just before the impact carries the striking part, read back in the chest's frame at the impact
    v.b.copy(v.point).applyQuaternion(build.impactChest.quaternion).add(build.impactChest.position)
    v.c.copy(v.point).applyQuaternion(build.beforeImpactChest.quaternion).add(build.beforeImpactChest.position)
    v.b.sub(v.c).divideScalar(Math.max(1e-6, build.before)).applyQuaternion(modelTurn.copy(build.impactChest.quaternion).invert())
    impactVelocity.add(v.b)
    if (build.impactEdge) v.edge.fromArray(build.impactEdge)
    else v.edge.copy(impactVelocity)
    v.edge.addScaledVector(local.impactTool, -v.edge.dot(local.impactTool))
    if (v.edge.lengthSq() < 1e-10 * Math.max(1e-12, build.impactEdge ? 1 : impactVelocity.lengthSq())) edgeFallback(input)
    v.edge.normalize()
    v.up.crossVectors(v.edge, local.impactTool)
    turn.impact.setFromRotationMatrix(basis.makeBasis(local.impactTool, v.up, v.edge))
    // the model's own frame: its length (grip → striking point), its edge square to it
    v.c.copy(build.edgeLocal).addScaledVector(local.alongModel, -build.edgeLocal.dot(local.alongModel))
    if (v.c.lengthSq() < 1e-10) v.c.set(0, 0, 1).addScaledVector(local.alongModel, -local.alongModel.z)
    v.c.normalize()
    v.up.crossVectors(v.c, local.alongModel)
    modelTurn.setFromRotationMatrix(basis.makeBasis(local.alongModel, v.up, v.c))
    turn.impact.multiply(modelTurn.invert())
  }
  /** A velocity along the tool (a thrust): the edge stands up in the chest, or across the arc's axis when the tool is upright. */
  const edgeFallback = (input: HandPathInput): void => {
    v.edge.set(0, 1, 0).addScaledVector(local.impactTool, -local.impactTool.y)
    if (v.edge.lengthSq() < 1e-8) v.edge.fromArray(input.axis).cross(local.impactTool)
  }

  /** The turns from the stroke's windup or recovery onto the table's samples (`toTable`), once per blow: an arm that is not asked leaves them identity. */
  const tableTurns = (section: HandPathSection): void => {
    const count = HAND_PATH_SAMPLES[section]
    const start = handPathSectionStart(section)
    for (let k = 0; k <= count; k++) {
      const out = toTable[section][k]!
      out.identity()
      // the windup's and recovery's ends are the hold's rest, drawn by the hold, and the strike's start and follow-through's end, the table's already: its turn joins them
      if (!built.armAsked || ((section === 'windup' || section === 'recover') && (k === 0 || k === count))) continue
      if (section === 'windup' || section === 'recover') endsInto(section, k / count, scratch)
      else strokeInto(section, k / count, scratch)
      sampleTurnInto(built.path!.samples[start + k]!, out).multiply(scratch.quaternion.invert())
      // the table keeps the stroke's turn there (to the arithmetic's last places): drawn as it was
      if (2 * Math.acos(Math.min(1, Math.abs(out.w))) < SAME_TURN) out.identity()
    }
  }

  /**
   * Whether the table's edge at the impact leads the striking part's chord over the strike by `CHORD_LEAD` (edge-forward's measure), the strike drawn on the table's tools: the
   * striking part at the strike's start carried into the impact's chest by the trunk's motion (`HandPathInput.trunkMotion`; told none, wound back by its turn about the axis).
   */
  const tableLeads = (input: HandPathInput, path: HandPath): boolean => {
    const first = path.samples[handPathSectionStart('strike')]!
    const last = path.samples[handPathSectionStart('strike') + HAND_PATH_SAMPLES.strike]!
    const length = input.tool.length
    v.point.fromArray(last.grip).addScaledVector(v.a.fromArray(last.tool), length)
    v.c.fromArray(first.grip).addScaledVector(v.a.fromArray(first.tool), length)
    const motion = input.trunkMotion ?? null
    if (motion) v.c.applyQuaternion(turn.part.fromArray(motion.turn)).add(v.a.fromArray(motion.shift))
    else v.c.sub(local.centre).applyAxisAngle(local.axis, input.turn.trunk).add(local.centre)
    v.c.subVectors(v.point, v.c)
    if (v.c.lengthSq() < 1e-12) return true
    return v.a.fromArray(last.edge).normalize().dot(v.c.normalize()) >= CHORD_LEAD
  }

  const localAt = <T extends StrokePose>(time: number, out: T): T => {
    if (!built.ready) return out
    if (time < built.strike) betweenInto('windup', smooth(time / Math.max(1e-6, built.strike)), out)
    else if (time < built.impact) strokeInto('strike', (time - built.strike) / Math.max(1e-6, built.impact - built.strike), out)
    else if (time < built.recover) strokeInto('follow', (time - built.impact) / Math.max(1e-6, built.recover - built.impact), out)
    else betweenInto('recover', smooth((time - built.recover) / Math.max(1e-6, built.duration - built.recover)), out)
    return out
  }

  return {
    impactVelocity,
    build(build) {
      const { input, path, phases } = build
      built.input = input
      built.path = path
      built.thrust = input.path === 'thrust'
      built.strike = phases.strike
      built.impact = phases.impact
      built.recover = phases.recover
      built.duration = build.duration
      built.handsTurn = path.handsTurn
      built.followTurn = path.followTurn
      local.centre.fromArray(input.centre)
      local.axis.fromArray(input.axis).normalize()
      local.radial.fromArray(path.radial)
      local.aim.fromArray(input.aim).normalize()
      local.impactGrip.fromArray(input.impact.grip)
      local.impactTool.fromArray(input.impact.tool).normalize()
      impactTurn(build)
      built.ready = true
      built.armAsked = build.armAsked ?? false
      for (const section of ['strike', 'follow'] as const) for (const t of toTable[section]) t.identity()
      // the table's turn is drawn through the strike and the follow-through only where its edge leads the strike's chord as drawn with it; else the edge laid along the impact's
      // velocity stays (the edge-leads rule over the held turn: specs/golpe-na-mira-design.md §12.15)
      if (build.strikeHeld === true) {
        for (const section of ['strike', 'follow'] as const) tableTurns(section)
        if (!tableLeads(input, path)) for (const section of ['strike', 'follow'] as const) for (const t of toTable[section]) t.identity()
      }
      // the windup's ends: the rest, and the stroke's start as the table has it
      strokeInto('strike', 0, scratch)
      turn.start.copy(scratch.quaternion)
      strokeInto('follow', 1, scratch)
      turn.end.copy(scratch.quaternion)
      turn.rest.copy(build.rest ?? turn.start)
      // the tool's length at the windup's and the recovery's ends, as the table solved them
      local.startTool.fromArray(path.samples[handPathSectionStart('strike')]!.tool)
      local.followTool.fromArray(path.samples[handPathSectionStart('follow') + HAND_PATH_SAMPLES.follow]!.tool)
      local.restTool.fromArray(input.rest ? input.rest.tool : path.samples[handPathSectionStart('strike')]!.tool).normalize()
      for (const section of ['windup', 'recover'] as const) tableTurns(section)
    },
    localAt,
    at(time, chest, out) {
      localAt(time, out)
      out.grip.applyQuaternion(chest.quaternion).add(chest.position)
      out.support.applyQuaternion(chest.quaternion).add(chest.position)
      out.quaternion.premultiply(chest.quaternion)
      return out
    },
  }
}
