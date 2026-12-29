import { skeleton as pure } from '@adatechnology/game-characters'
import type { HandTargets, HoldFrame } from '@adatechnology/game-contracts'


import type { THREE_NS } from '../three'
import { VEST_AT_FLANK } from './carry-wear'
import { handAtRest } from './hand-at-rest'
import type { HeldAnchor, HeldDigit, HeldSolid, HeldTool } from './held-tool'
import type { Mannequin } from './mannequin'
import { createRegrips, type RegripPlace } from './regrip'

/** How near an arm came to the grip it was sent to; `carried`: how far the tool went with the working hand where that arm fell short (`HeldTool.goesWithHand`), metres. */
export type HeldReach = pure.ArmReach & { carried: number }
/**
 * A tool in the hands of a mannequin (PR 4 of the animation plan): the tool is placed from the body's shoulders through its blow (`HeldTool.place`, the placement the game gives a tool
 * on a body), the arm of each hand that holds it reaches for its grip by the skeleton's own inverse kinematics (`pure.createArmIk`: every range of the joints binds, a grip out of
 * reach is reported, never cut quietly), the fingers close on the haft (`pure.closureOf`: they wrap it and never go through it), and the model hangs on the wrist of the working
 * hand by the grip's own frame, so it goes wherever the hand goes. Nothing is made after the rig is: `apply` is the frame.
 */
export type HeldRig = {
  /** Where the working hand goes round its grip for a part it works alone, and how far its digit stays from it, metres (`HeldDigit.regrips`). */
  regrip(name: string): { readonly place: RegripPlace; readonly gap: number } | null
  readonly tool: HeldTool
  /** How near each arm came to its grip in the last `apply` (metres, radians); a hand the tool does not ask for keeps zeros. */
  readonly reach: { readonly R: HeldReach; readonly L: HeldReach }
  /** How closed the support fist is on its handle in the last `apply` (0 open: the arm fell short of it, 1 closed on it); 0 for a tool held in one hand. */
  readonly closed: () => number
  /** How far each digit laid on a point of the tool stays from it, metres: more than a few millimetres and the hand is not on the tool as it was made to be. */
  readonly misses: readonly { readonly side: 'R' | 'L'; readonly digit: string; readonly gap: number; /** The hold it is of; absent: the tool's own grip. */ readonly hold?: string }[]
  /**
   * Poses the arms and the fingers of `pose` on the tool for the share (0..1) of its blow and poses `posed` again. `pose` and `posed` are the body's after its clip, standing
   * (`pure.poseSkeleton` with the floor): the pose's root height is replaced by the one the body stood at, so the arms reach in the world the feet are in.
   */
  apply(pose: Float64Array, posed: pure.PosedSkeleton, motion: object | null, share: number): void
  /**
   * The body is down and no longer works the tool (called instead of `apply`, before the frame's pose is laid): the tool goes on with the body, in the working hand, whose fingers
   * stay as they were on it (the other hand is the fall's own); one in its holster stays in it. The next `apply` takes it back.
   */
  slack(pose: Float64Array): void
  /** How the arm of the working hand holds the tool now, for the rig that takes the same tool up after this one (`worn.hold`); null before the first `apply`. */
  readonly hold: pure.ArmHold | null
  /** The same of the support hand's arm (`worn.supportHold`). */
  readonly supportHold: pure.ArmHold | null
  dispose(): void
}

/** `v` turned by the unit quaternion (x, y, z, w) into `out`. */
const rotate = (x: number, y: number, z: number, w: number, vx: number, vy: number, vz: number, out: Float64Array): void => {
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  out[0] = vx + w * tx + y * tz - z * ty
  out[1] = vy + w * ty + z * tx - x * tz
  out[2] = vz + w * tz + x * ty - y * tx
}

/** How far (metres) the support hand may be from its grip and still close on it, and how far it is when it has let go. */
const HOLDS = 0.01
const LETS_GO = 0.04
/** How far (radians) the hand's turn may be from the grip's and still close. */
const HOLDS_TURN = 0.08
/** The same for a tool the hand fits one way only (`HeldTool.solids`, a pistol grip under the other hand): the wrist gives some of the turn at the ends of its range and the fingers still wrap, opening little by little between the two. */
const WRAPS_TURN = 0.5
const OPENS_TURN = 1

/**
 * A support hand whose wrist is at the end of its range (a gun drawn in before the chest, or looked down along) turns round what it holds instead of staying twisted on it with its fingers
 * through it: the turns about its own lateral axis its fist is closed for, radians, what it takes up of the turn the arm left in one solve, and what it gives back, a share of the most.
 */
const ROUND_TURNS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6] as const
const ROUND_TAKES = 0.15
/** The same while the tool leaves the place it is held at (`HeldTool.offGrip` growing): the turn asked for grows every frame, and taken up as slowly as at rest the hand is left askew, up to 17 mm in what it holds. */
const ROUND_TAKES_OFF = 0.8
const ROUND_GIVES = 0.003

/** Times a hand is seated on a tool and closed again there. */
const SEAT_ROUNDS = 4
const NEARER_ROUNDS = 4
/** The bones of a laid thumb that seat the hand with the palm, the metacarpal and the next: its base goes round behind the tool with the web of the hand. */
const THUMB_BASE = 2

/** The way a body faces in its own frame (`pure` bodies look to +z): the frames of a tool look down -z, so they are turned half round about y. */
const FACING: readonly [number, number, number, number] = [0, 1, 0, 0]
const SIDES = ['R', 'L'] as const

/** The arm's own half thickness and a vest's, metres: what is added round the chest for the arms to go clear of it. */
const ARM_AND_VEST = 0.05
/** An arm this far off the grip leaves the tool where it is, metres: under it nothing shows. */
const CARRIED_FROM = 0.001
/** An arm's half thickness round its bone, metres: what a piece of gear is made larger by for the arm to go clear of it. */
const ARM_ROUND = 0.04
/** The trunk between the waist and the armpits as the arms go round it. */
const trunkOf = (skeleton: pure.Skeleton, isPlated: boolean): pure.ArmObstacle => {
  const at = skeleton.index.get('thoracic')!
  const { chest } = skeleton.measures.sections.torso
  return { joint: 'thoracic', x: chest.breadth / 2 + ARM_AND_VEST * 0.6 + (isPlated ? VEST_AT_FLANK : 0), z: (chest.front + chest.back) / 2 + ARM_AND_VEST, ahead: (chest.front - chest.back) / 2, isWorn: isPlated, low: -(skeleton.measures.shoulderJointHeight * 0.3), high: skeleton.measures.shoulderJointHeight - skeleton.reference[at * 3 + 1]! - 0.07 }
}
/** A trunk turned less than this is left alone, degrees; the share of the turn back the loin gives (its range is a third of the chest's), and the neck's of the one that keeps the face where it was. */
const SQUARE_ENOUGH = 0.2, LOIN_TURNS = 0.2, NECK_TURNS = 0.6
/** An elbow on the floor: its middle over it, metres; and how far down the body is when it goes there. */
const ELBOW_ROUND = 0.05
const ON_ELBOWS = 0.3
/** How high over the floor a wrist stays on its way, metres: half a hand's breadth. */
const WRIST_ROUND = 0.05
/** How far the clavicle rises with a drawing hand, degrees (`joints.json` lets it 30). */
const SHRUG = 22
/** How far the clavicle of the support hand goes forward with its reach, degrees (`joints.json` lets it 25). */
const REACHES = 20
/**
 * The neck laid to a comb: the steps taken, the turn probed (degrees), the damping (metres squared per degree squared), and what each thing asked weighs against a metre of the eye off its place: a radian
 * of the face turned off the barrel (`gaze`) or nodded off it (`nod`), of the head tipped on its side (`upright`: it is held level, the gun comes up to it), and a joint at the end of its range (`eased`: the
 * neck and the head share the way, neither is folded for the other).
 */
const CHEEK = { rounds: 10, probe: 1, damping: 2e-6, eases: 0.3, stiffens: 8, gaze: 0.0328, nod: 0.0172, upright: 0.0385, eased: 0.0029, along: 0.1 } as const
/** What is asked of the head: where the eye is (3), the way it faces (3), that it does not lie on its side (1); each joint of the neck adds one, that it stays off its end. */
const HEAD_ASKS = 7
const EYE = { up: 25, down: 25, turn: 38 } as const
/** The joints of an arm from the shoulder to the finger tips: what a hand that lets go of the tool gives back to the body. */
const ARM = /^(shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)/
/** An arm let go `folded`: how much sooner than the hand its upper arm goes, and how much later its elbow opens (powers of the share let go). */
const UPPER_FIRST = 3
const ELBOW_LAST = 4
/** How late in letting go a hand takes the bend of rest (a power of the share let go): an arm on its way stays as it goes. */
const RESTS_LAST = 8
/** The share of the bend of rest a free hand takes in a second, and gives back when there is something to do: sooner, the arm is on its way at once. */
const RESTS_IN = 3, RESTS_OUT = 12
/** The share let go of from which an arm is held out by the whole of what it hangs over. */
const HANGS_FROM = 0.25
const HAND = /^(thumb|index|middle|ring|little)/

export const createHeldRig = (skeleton: pure.Skeleton, mannequin: Mannequin, tool: HeldTool, worn?: { /** The body's sockets by name (`createCarrySockets`), each a child of a joint. */ readonly sockets: Readonly<Record<string, THREE_NS.Object3D>>; /** What the arms go round, as it lies in the frame of the joint that carries it (`gearBlock`). */ readonly gear?: readonly pure.ArmBlock[]; /** How far each arm hangs out for what `outward` does not read (the strap of a slung gun between the arm and the flank), degrees. */ readonly aside?: { readonly R?: number; readonly L?: number }; /** Whether the hands have nothing to do and the body is on its feet: a free one then takes the bend of rest (`handAtRest`). */ readonly isResting?: () => boolean; /** A plate carrier is worn. */ readonly isPlated?: boolean; /** How far it and what is on it stand off the chest, metres (`offChest`). */ readonly bulk?: number; /** How far more an arm that hangs free is held out by what is worn under it as it is posed (`createArmsOffWorn`), radians. */ readonly outward?: (side: 'R' | 'L', posed: pure.PosedSkeleton, isHanging: boolean) => number; /** How the working arm held the same tool in the rig before this one (`HeldRig.hold`): it goes on from there. */ readonly hold?: pure.ArmHold | null; /** And the support hand's, on a gun it goes from one grip to another of. */ readonly supportHold?: pure.ArmHold | null }): HeldRig => {
  const workingSide = tool.side
  const supportSide = workingSide === 'R' ? 'L' : 'R'
  // a tool carried on the body is reached for round the trunk; one simply held keeps the arms before it
  const trunk = worn ? [trunkOf(skeleton, worn.isPlated ?? false), ...(worn.gear ?? []).map((block) => ({ ...block, isWorn: true, half: block.half.map((half) => half + ARM_ROUND) as [number, number, number] }))] : []
  const pace = worn ? 'steady' : 'free'
  const ik = { R: pure.createArmIk(skeleton, 'R', trunk, pace), L: pure.createArmIk(skeleton, 'L', trunk, pace) }
  if (worn?.hold) ik[workingSide].goOn(worn.hold)
  if (worn?.supportHold) ik[supportSide].goOn(worn.supportHold)
  const palm = { R: pure.palmOfWrist(skeleton, 'R'), L: pure.palmOfWrist(skeleton, 'L') }
  const shoulder = { R: skeleton.index.get('shoulderR')!, L: skeleton.index.get('shoulderL')! }
  const girdle = { R: skeleton.parent[shoulder.R]!, L: skeleton.parent[shoulder.L]! }
  const shrugSlot = pure.poseSlot(skeleton, `clavicle${workingSide}`, 'elevation')
  const reachSlot = pure.poseSlot(skeleton, `clavicle${supportSide}`, 'protraction')
  // the pocket the grips are measured in (`HoldFrame.position`) is at the acromion, over the glenohumeral centre the arm reaches from (`HoldFrame.joint`): carried by the girdle
  const pocketAbove = skeleton.measures.shoulderHeight - skeleton.measures.shoulderJointHeight
  /** A bone of the model's frame in the frame of the hand on `anchor`, and back. */
  const capsuleIn = (anchor: HeldTool['working'], { a, b, radius }: pure.Capsule): pure.Capsule => {
    const inverse = anchor.quaternion.clone().invert()
    const across = (point: readonly number[]): [number, number, number] => anchor.offset.clone().set(point[0]!, point[1]!, point[2]!).sub(anchor.offset).applyQuaternion(inverse).toArray() as [number, number, number]
    return { a: across(a), b: across(b), radius }
  }
  const boneOnTool = (anchor: HeldTool['working'], { a, b, radius }: pure.Capsule): pure.Capsule => {
    const across = (point: readonly number[]): [number, number, number] => anchor.offset.clone().set(point[0]!, point[1]!, point[2]!).applyQuaternion(anchor.quaternion).add(anchor.offset).toArray() as [number, number, number]
    return { a: across(a), b: across(b), radius }
  }
  /** A block of the tool in the frame of the hand on `anchor`. */
  const blockIn = (anchor: HeldTool['working'], { center, half, axes }: NonNullable<HeldTool['solids']>[number]): pure.Block => {
    const inverse = anchor.quaternion.clone().invert()
    const vector = anchor.offset.clone()
    const turned = (axis: readonly number[]): [number, number, number] => vector.set(axis[0]!, axis[1]!, axis[2]!).applyQuaternion(inverse).toArray() as [number, number, number]
    return {
      center: vector.set(center[0], center[1], center[2]).sub(anchor.offset).applyQuaternion(inverse).toArray() as [number, number, number], half,
      axes: [turned(axes[0]), turned(axes[1]), turned(axes[2])],
    }
  }
  /**
   * The fist of a hand and its digits laid on their points: round the haft, or over the tool's solids and over the other hand (`over`, in the model's frame). Over solids the hand is seated
   * first: its anchor is moved off what the palm or a knuckle would be in, and the fist closed again there.
   */
  const closedOn = (at: 'R' | 'L', anchor: HeldTool['working'], haft: HeldTool['hafts']['working'], targets: NonNullable<HeldTool['digits']>['working'], over: readonly pure.Capsule[], given: readonly HeldSolid[] | undefined = tool.solids, rounds = SEAT_ROUNDS): { fist: pure.Closure; digits: pure.Closure[]; pressed: (pure.Closure | null)[]; clear: (pure.Closure | null)[]; clearBy: (pure.Closure | null)[]; alone: (pure.Closure | null)[]; levers: Readonly<Record<string, { from: pure.Closure; to: pure.Closure }>>[] } => {
    const among = at === workingSide ? given?.filter(({ passed }) => !passed) : given
    if (!among) return { fist: pure.closureOf(skeleton, at, haft), digits: targets.map((target) => pure.digitTo(skeleton, at, target)), pressed: targets.map(() => null), clear: targets.map(() => null), clearBy: targets.map(() => null), alone: targets.map(() => null), levers: [] }
    const around = (): pure.HandSolid[] => [...among.map((solid) => blockIn(anchor, solid)), ...over.map((bone) => capsuleIn(anchor, bone))]
    const laid = new Set<string>(targets.map(({ digit }) => digit))
    const start = anchor.offset.clone()
    let solids = around()
    let fist = pure.closeOver(skeleton, at, solids)
    // the points the digits are laid on stay on the tool, wherever the hand goes
    const laidOn = (digit: 'index' | 'thumb', point: readonly [number, number, number], solid: readonly pure.HandSolid[], along?: readonly [number, number, number]): pure.Closure => {
      const [mx, my, mz] = anchor.offset.clone().sub(start).applyQuaternion(anchor.quaternion.clone().invert()).toArray() as [number, number, number]
      return pure.digitTo(skeleton, at, { digit, at: [point[0] - mx, point[1] - my, point[2] - mz], ...(along ? { along } : {}) }, solid)
    }
    for (let round = 0; round < rounds; round++) {
      const thumb = over.length ? undefined : targets.find(({ digit }) => digit === 'thumb')
      const base = thumb ? [thumb.at, ...(thumb.alone ? [thumb.alone] : [])].flatMap((point) => pure.handCapsules(skeleton, at, [laidOn('thumb', point, solids, thumb.along)], (digit) => digit === 'thumb').slice(0, THUMB_BASE)) : []
      const [x, y, z] = pure.seatHand([...pure.handCapsules(skeleton, at, [fist], (digit) => !laid.has(digit)), ...base], solids)
      if (Math.hypot(x, y, z) < 2e-4) break
      anchor.offset.add(anchor.offset.clone().set(x, y, z).applyQuaternion(anchor.quaternion))
      solids = around()
      fist = pure.closeOver(skeleton, at, solids)
    }
    const firm = solids.filter((_, i) => !among[i]?.gives)
    return { fist, digits: targets.map(({ digit, at: point, along }) => laidOn(digit, point, solids, along)), pressed: targets.map(({ digit, pressed }) => (pressed ? laidOn(digit, pressed, firm) : null)), clear: targets.map(({ digit, clear }) => (clear ? laidOn(digit, clear, solids) : null)), clearBy: targets.map(({ digit, clearBy }) => (clearBy ? laidOn(digit, clearBy, solids) : null)), alone: targets.map(({ digit, alone, along }) => (alone ? laidOn(digit, alone, solids, along) : null)), levers: targets.map(({ digit, levers = {} }) => Object.fromEntries(Object.entries(levers).flatMap(([name, lever]) => (lever ? [[name, { from: laidOn(digit, lever.from, solids), to: laidOn(digit, lever.to, solids) }]] : [])))) }
  }
  /** Takes a hand as much nearer as a digit laid on a point falls short of it: moves `anchor`; the targets as they are from there. */
  const nearer = (at: 'R' | 'L', anchor: HeldTool['working'], targets: NonNullable<HeldTool['digits']>['working']): NonNullable<HeldTool['digits']>['working'] => {
    let laid = targets
    for (let round = 0; round < NEARER_ROUNDS; round++) {
      const short = laid.map((target) => {
        const tip = pure.digitTipOf(skeleton, at, target.digit, [pure.digitTo(skeleton, at, target)])
        return target.at.map((value, axis) => value - tip[axis]!)
      })[0]
      if (!short || Math.hypot(...short) < 1e-3) break
      const [x, y, z] = short as [number, number, number]
      anchor.offset.add(anchor.offset.clone().set(x, y, z).applyQuaternion(anchor.quaternion))
      laid = laid.map((target) => ({ ...target, at: [target.at[0] - x, target.at[1] - y, target.at[2] - z] as [number, number, number] }))
    }
    return laid
  }
  const { support } = tool
  /** The grip as the tool asks for it, before the hand is seated on it: what the points of its digits are given in. */
  const asked = { offset: tool.working.offset.clone(), quaternion: tool.working.quaternion.clone() }
  const workingHand = closedOn(workingSide, tool.working, tool.hafts.working, tool.digits?.working ?? [], [])
  /** The working hand's bones as they lie on the tool. */
  const workingBones = tool.solids ? pure.handCapsules(skeleton, workingSide, [workingHand.fist, ...workingHand.digits]).map((bone) => boneOnTool(tool.working, bone)) : []
  const supportHand = support && tool.hafts.support
    ? closedOn(supportSide, support, tool.hafts.support, tool.digits?.support ?? [],
      workingBones)
    : null
  const missesOf = (side: 'R' | 'L', digits: readonly pure.Closure[]): { side: 'R' | 'L'; digit: string; gap: number }[] => digits.flatMap(({ gaps }) => Object.entries(gaps).map(([digit, gap]) => ({ side, digit, gap: gap ?? 0 })))
  const misses: { side: 'R' | 'L'; digit: string; gap: number; hold?: string }[] = [...missesOf(workingSide, workingHand.digits), ...missesOf(supportSide, supportHand?.digits ?? [])]
  for (const levers of workingHand.levers) for (const [name, way] of Object.entries(levers)) for (const end of ['from', 'to'] as const) for (const miss of missesOf(workingSide, [way[end]])) misses.push({ ...miss, hold: `${name}:${end}` })
  const slotsUnder = (side: 'R' | 'L', of: RegExp): Int32Array => Int32Array.from(skeleton.defs.flatMap(({ id }, i) => (of.test(id) && id.endsWith(side) ? Array.from({ length: skeleton.slotCount[i]! }, (_, k) => skeleton.slot[i]! + k) : [])))
  const armSlots = { R: slotsUnder('R', ARM), L: slotsUnder('L', ARM) }
  const asideAt = { R: armSlots.R.indexOf(pure.poseSlot(skeleton, 'shoulderR', 'abduction')), L: armSlots.L.indexOf(pure.poseSlot(skeleton, 'shoulderL', 'abduction')) }
  const bendAt = { R: armSlots.R.indexOf(pure.poseSlot(skeleton, 'elbowR', 'flexion')), L: armSlots.L.indexOf(pure.poseSlot(skeleton, 'elbowL', 'flexion')) }
  const handSlots = slotsUnder(supportSide, HAND)
  const isFinger = { R: Array.from(armSlots.R, (slot) => slotsUnder('R', HAND).includes(slot)), L: Array.from(armSlots.L, (slot) => slotsUnder('L', HAND).includes(slot)) }
  const atRest = { R: handAtRest(skeleton, 'R', armSlots.R, pure.poseSlot), L: handAtRest(skeleton, 'L', armSlots.L, pure.poseSlot) }
  const regrips = createRegrips({ skeleton, tool, asked, slots: slotsUnder(workingSide, HAND), closed: (anchor, targets) => closedOn(workingSide, anchor, tool.hafts.working, targets, [], tool.solids, 0), alone: (anchor, target) => {
    const blocks = (tool.solids ?? []).map((solid) => blockIn(anchor, solid))
    const digit = pure.digitTo(skeleton, workingSide, target, blocks)
    const bones = pure.handCapsules(skeleton, workingSide, [digit], (of) => of === target.digit)
    return { short: digit.gaps[target.digit] ?? Infinity, deep: Math.max(0, ...bones.flatMap((bone) => blocks.map((block) => -pure.solidGap(bone, block, 0)))) }
  } })
  const own = { R: new Float64Array(armSlots.R.length), L: new Float64Array(armSlots.L.length) }
  /** The support hand's fingers in each hold, over `handSlots`; `free` is written every frame from the body's own pose. */
  const holdAngles = new Map<string, Float64Array>()
  const angledBy = (laid: readonly pure.Closure[]): Float64Array => {
    const pose = pure.createPose(skeleton)
    for (const closure of laid) pure.applyClosure(closure, pose)
    return Float64Array.from(handSlots, (slot) => pose[slot]!)
  }
  if (tool.holds && supportHand) {
    holdAngles.set('grip', angledBy([supportHand.fist, ...supportHand.digits]))
    holdAngles.set('free', new Float64Array(handSlots.length))
    const bonesAside = pure.handCapsules(skeleton, workingSide, [workingHand.fist, ...workingHand.digits.map((digit, i) => workingHand.alone[i] ?? digit)]).map((bone) => boneOnTool(tool.working, bone))
    for (const [name, { anchor, solids, onTool, aside, flat, digits: laid = [] }] of Object.entries(tool.holds)) {
      const hand = closedOn(supportSide, anchor, { along: 0, depth: 0, half: 0 }, nearer(supportSide, anchor, laid), onTool ? (aside ? bonesAside : workingBones) : [], solids)
      holdAngles.set(name, flat ? new Float64Array(handSlots.length) : angledBy([hand.fist, ...hand.digits]))
      for (const miss of missesOf(supportSide, hand.digits)) misses.push({ ...miss, hold: name })
    }
  }
  /** The support fist closed for each of `ROUND_TURNS`: how far its anchor goes in the hand's own frame, and its fingers. */
  const roundsOf = (support: HeldAnchor, haft: HeldTool['hafts']['working'], held: NonNullable<typeof supportHand>, digits: readonly HeldDigit[], among: readonly HeldSolid[] | undefined) =>
    ROUND_TURNS.map((turn) => {
        const own = support.offset.clone().set(haft.along, -haft.depth, 0)
        const about = support.quaternion.clone().set(0, 0, Math.sin(-turn / 2), Math.cos(turn / 2))
        const anchor = { offset: own.clone().sub(own.clone().applyQuaternion(about)).applyQuaternion(support.quaternion).add(support.offset), quaternion: support.quaternion.clone().multiply(about) }
        const targets = digits.map((target) => {
          const into = (point: readonly [number, number, number], from: THREE_NS.Vector3 | null): [number, number, number] => {
            const at = own.clone().set(point[0], point[1], point[2]).applyQuaternion(support.quaternion)
            if (from) at.add(support.offset).sub(from)
            return at.applyQuaternion(anchor.quaternion.clone().invert()).toArray() as [number, number, number]
          }
          return { ...target, at: into(target.at, anchor.offset), ...(target.along ? { along: into(target.along, null) } : {}) }
        })
        const laid = turn === 0 ? held : closedOn(supportSide, anchor, haft, targets, workingBones, among)
        return { shift: anchor.offset.clone().sub(support.offset).applyQuaternion(support.quaternion.clone().invert()), angles: angledBy([laid.fist, ...laid.digits]) }
      })
  const ownRounds = tool.solids && tool.placed && support && tool.hafts.support && tool.roundsGrip ? roundsOf(support, tool.hafts.support, supportHand!, tool.digits?.support ?? [], tool.solids) : null
  let rounds = ownRounds
  /** What the support hand has instead of its own grip (`HeldTool.supported`), and its fist round each such thing, closed the first time it is taken. */
  let supported: NonNullable<HeldTool['supported']> | null = null
  const roundsOn = new WeakMap<NonNullable<HeldTool['supported']>, NonNullable<typeof ownRounds>>()
  const takeSupport = (next: NonNullable<HeldTool['supported']> | null): void => {
    if (!ownRounds || next === supported) return
    if (!supported && hasHome) {
      ownArm.angles.set(homeArm.angles)
      ownArm.round = roundAt
    }
    isBack = next === null
    supported = next
    if (next && !roundsOn.has(next)) roundsOn.set(next, roundsOf(next.anchor, next.haft, closedOn(supportSide, next.anchor, next.haft, [], workingBones, next.solids), [], next.solids))
    rounds = next ? roundsOn.get(next)! : ownRounds
    roundAt = roundOn = isBack ? ownArm.round : 0
    if (isBack) homeArm.angles.set(ownArm.angles)
    hasHome = isBack
  }
  /** Where between `ROUND_TURNS` the support hand is now, 0..last. */
  let roundAt = 0
  /** Where it was before the hand went off its grip (`HeldTool.offGrip`), and how far off that was in the last frame. */
  let roundOn = 0, wasOff = 0
  /** The support arm as it held the grip then, degrees, and how much of the way back to it is taken in this frame, 0..1: left to itself it comes back in the posture the last thing it did left it in. */
  const homeArm = { angles: new Float64Array(7), share: 0 }
  let hasHome = false
  /** How the support arm held the tool's own grip when it left it for something else (`HeldTool.supported`): it comes back to that, not to the posture the other thing left it in. */
  const ownArm = { angles: new Float64Array(7), round: 0 }
  let isBack = false
  const socketsAt = Object.entries(tool.sockets ?? {}).map(([name, into]) => {
    const socket = worn?.sockets[name]
    const joint = socket?.parent ? skeleton.index.get(socket.parent.name) : undefined
    if (!socket || joint === undefined) throw new Error(`createHeldRig: the body has no socket "${name}"`)
    return { socket, joint, into }
  })
  const digits = { working: workingHand.digits, support: supportHand?.digits ?? [] }
  const closures = { working: workingHand.fist, support: supportHand?.fist ?? null }
  /** The body as `apply` was given it: what an arm asked about (`HoldFrame.handAt`) hangs from. */
  let bodyNow: Float64Array | null = null
  const askedPose = pure.createPose(skeleton), askedPosed = pure.createPosedSkeleton(skeleton)
  /** The arm's angles in a pose, in the order of `ArmIk.led`. */
  const ledSlotsOf = (side: 'R' | 'L'): number[] => [['shoulder', 'flexion'], ['shoulder', 'abduction'], ['shoulder', 'internalRotation'], ['elbow', 'flexion'], ['forearm', 'pronation'], ['wrist', 'flexion'], ['wrist', 'radialDeviation']].map(([joint, axis]) => pure.poseSlot(skeleton, `${joint}${side}`, axis!))
  const homeSlots = ledSlotsOf(supportSide)
  const handAtOf = (side: 'R' | 'L'): NonNullable<HoldFrame['handAt']> => {
    const slots = ledSlotsOf(side)
    const wrist = skeleton.index.get(`wrist${side}`)!
    const [fx, fy, fz, fw] = pure.handFrameQuaternion(side)
    return (angles, position, quaternion) => {
      askedPose.set(bodyNow!)
      for (let k = 0; k < slots.length; k++) askedPose[slots[k]!] = angles[k]!
      pure.poseSkeleton(skeleton, askedPose, askedPosed, false)
      const o = askedPosed.orientation, at = wrist * 4
      const x = o[at]!, y = o[at + 1]!, z = o[at + 2]!, w = o[at + 3]!
      quaternion[0] = w * fx + x * fw + y * fz - z * fy
      quaternion[1] = w * fy - x * fz + y * fw + z * fx
      quaternion[2] = w * fz + x * fy - y * fx + z * fw
      quaternion[3] = w * fw - x * fx - y * fy - z * fz
      // the middle of the palm hangs under the wrist by its own length
      rotate(x, y, z, w, 0, -palm[side], 0, carried)
      for (let k = 0; k < 3; k++) position[k] = askedPosed.position[wrist * 3 + k]! + carried[k]!
    }
  }
  const armLength = (side: 'R' | 'L'): number => skeleton.measures.upperArm + skeleton.measures.forearm + palm[side]
  const bonesOf = (side: 'R' | 'L'): HoldFrame['bones'] => ({ upper: skeleton.measures.upperArm, fore: skeleton.measures.forearm, palm: palm[side] })
  const frames: { R: HoldFrame & { position: [number, number, number] }; L: HoldFrame & { position: [number, number, number] } } = {
    R: { position: [0, 0, 0], quaternion: [FACING[0], FACING[1], FACING[2], FACING[3]], reach: armLength('R'), bones: bonesOf('R'), bulk: worn?.bulk ?? 0, handAt: handAtOf('R'), joint: [0, 0, 0], eye: [0, 0, 0] },
    L: { position: [0, 0, 0], quaternion: [FACING[0], FACING[1], FACING[2], FACING[3]], reach: armLength('L'), bones: bonesOf('L'), bulk: worn?.bulk ?? 0, handAt: handAtOf('L'), joint: [0, 0, 0], eye: [0, 0, 0] },
  }
  const eyes = { R: skeleton.index.get('eyeR')! * 3, L: skeleton.index.get('eyeL')! * 3 }
  const reach = { R: { positionError: 0, angleError: 0, iterations: 0, carried: 0 }, L: { positionError: 0, angleError: 0, iterations: 0, carried: 0 } }
  const gripNow = new Float64Array(handSlots.length)
  const fingersIn = (hold: string): Float64Array | undefined => (rounds && hold === 'grip' ? gripNow : holdAngles.get(hold))
  const eyesMoved: [number, number, number] = [0, 0, 0]
  const wristPosition = new Float64Array(3)
  const wristQuaternion = new Float64Array(4)
  const gripAt: [number, number, number] = [0, 0, 0]
  const gripTurn: [number, number, number, number] = [0, 0, 0, 1]
  const inModel = new Float64Array(3)
  const inModelTurn = new Float64Array(4)
  let closed = 0
  /** How much of the bend of rest a free hand has now, 0..1. */
  let rested = 0, hasPosed = false
  const carried = new Float64Array(3)
  const supportAt: [number, number, number] = [0, 0, 0]
  const supportTurn: [number, number, number, number] = [0, 0, 0, 1]
  /** Solves the arm of `side` for the wrist in `wristPosition`/`wristQuaternion`. */
  const reachOf = (side: 'R' | 'L', pose: Float64Array): void => {
    const forearm = side === workingSide ? tool.elbow ?? null : null
    ik[side].elbowHeight = (tool.lying ?? 0) > ON_ELBOWS ? ELBOW_ROUND : null
    ik[side].elbowAt = forearm
    const led = (side === workingSide ? tool.led : tool.ledSupport) ?? null
    ik[side].led = led ?? (side === supportSide && homeArm.share > 0 ? homeArm : null)
    // on its way round the body the elbow is off the floor
    if (led) ik[side].elbowHeight = null
    // a hand may roll about a round haft; one closed over a tool's solids fits them one way only
    const solved = tool.solids || forearm !== null ? ik[side].solve(pose, wristPosition, wristQuaternion, undefined, tool.elapsed) : ik[side].solve(pose, wristPosition, wristQuaternion, pure.HAND_FRAME[side].z)
    reach[side].positionError = solved.positionError
    reach[side].angleError = solved.angleError
    reach[side].iterations = solved.iterations
    reach[side].carried = 0
  }
  /** The working arm stopped short of the grip (a limit, or on its way from one posture to another): the tool goes with the hand instead of floating out of it, and the other hand after it. */
  const carryTool = (pose: Float64Array, posed: pure.PosedSkeleton, other: HandTargets['R']): void => {
    const arm = reach[workingSide]
    if (arm.positionError <= CARRIED_FROM) return
    pure.poseSkeleton(skeleton, pose, posed, false)
    const at = wristAt[workingSide] * 3
    const share = 1 - CARRIED_FROM / arm.positionError
    const x = (posed.position[at]! - wristPosition[0]!) * share, y = (posed.position[at + 1]! - wristPosition[1]!) * share, z = (posed.position[at + 2]! - wristPosition[2]!) * share
    const { offset } = tool.placed!
    offset.x += x
    offset.y += y
    offset.z += z
    if (other) {
      other.position[0] += x
      other.position[1] += y
      other.position[2] += z
    }
    arm.carried = arm.positionError * share
    arm.positionError = CARRIED_FROM
  }
  const wristAt = { R: skeleton.index.get('wristR')!, L: skeleton.index.get('wristL')! } as const
  const supportWrist = skeleton.index.get(`wrist${supportSide}`)! * 4
  const followed = support ? { offset: support.offset.clone(), quaternion: support.quaternion.clone() } : null
  const askedTurn = support?.quaternion.clone()
  const lateral = pure.HAND_FRAME[supportSide].z
  /** How far the support wrist stayed behind the turn asked for (`wristQuaternion`) about the hand's lateral axis, radians, the way `ROUND_TURNS` go. */
  const lateralLeft = (posed: pure.PosedSkeleton, pose: Float64Array): number => {
    pure.poseSkeleton(skeleton, pose, posed, false)
    const o = posed.orientation, q = supportWrist
    const ax = -wristQuaternion[0]!, ay = -wristQuaternion[1]!, az = -wristQuaternion[2]!, aw = wristQuaternion[3]!
    const bx = o[q]!, by = o[q + 1]!, bz = o[q + 2]!, bw = o[q + 3]!
    const x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by + ay * bw + az * bx - ax * bz, z = aw * bz + az * bw + ax * by - ay * bx
    const w = aw * bw - ax * bx - ay * by - az * bz
    return -2 * (x * lateral[0] + y * lateral[1] + z * lateral[2]) * Math.sign(w || 1)
  }
  /** The working hand's laid digits moved from where they lie toward `to`, by its share. */
  const towards = (pose: Float64Array, to: readonly (pure.Closure | null)[], share: number, /** What a digit goes by on its way. */ by?: readonly (pure.Closure | null)[]): void => {
    if (share <= 0) return
    for (let i = 0; i < digits.working.length; i++) {
      const own = digits.working[i]!, over = by?.[i], last = to[i]
      if (!last) continue
      const first = over && share > 0.5 ? over : own, end = over && share <= 0.5 ? over : last
      const part = !over ? share : share > 0.5 ? share * 2 - 1 : share * 2
      for (let k = 0; k < own.slots.length; k++) pose[own.slots[k]!] = first.angles[k]! + (end.angles[k]! - first.angles[k]!) * part
    }
  }
  /** The digit that works a lever, from where it lies now to the lever and with it. */
  const onLever = (pose: Float64Array): void => {
    const { lever } = tool
    if (!lever?.name || lever.reach <= 0) return
    for (const levers of workingHand.levers) {
      const way: { readonly from: pure.Closure; readonly to: pure.Closure } | undefined = levers[lever.name]
      if (way) for (let k = 0; k < way.from.slots.length; k++) {
        const slot = way.from.slots[k]!, end = way.from.angles[k]! + (way.to.angles[k]! - way.from.angles[k]!) * lever.turned
        pose[slot] = pose[slot]! + (end - pose[slot]!) * lever.reach
      }
    }
  }
  const wrist = mannequin.nodes.get(`wrist${workingSide}`)!
  // a tool placed on the body stands in the body's frame (the mannequin's root); any other hangs on the working wrist
  const holder = tool.placed ? mannequin.root : wrist
  holder.add(tool.model)
  /** What the model is a child of: `holder` while the body works it, the wrist or the holster's socket while it is down (`slack`). */
  let carrier: THREE_NS.Object3D = holder
  const torso = mannequin.nodes.get('thoracic')
  const fingerSlots = slotsUnder(workingSide, HAND)
  const onGrip = new Float64Array(fingerSlots.length)
  let hasGripped = false

  /** The model on the working wrist: the frame of the grip (the hand's) in the model, inverted. */
  const onWrist = (): void => {
    const grip = tool.workingNow
    gripAt[0] = grip.offset.x
    gripAt[1] = grip.offset.y
    gripAt[2] = grip.offset.z
    gripTurn[0] = grip.quaternion.x
    gripTurn[1] = grip.quaternion.y
    gripTurn[2] = grip.quaternion.z
    gripTurn[3] = grip.quaternion.w
    // the wrist joint in the model's frame, then the model in the wrist's
    pure.wristOfHand(palm[workingSide], workingSide, gripAt, gripTurn, inModel, inModelTurn)
    const qx = -inModelTurn[0]!, qy = -inModelTurn[1]!, qz = -inModelTurn[2]!, qw = inModelTurn[3]!
    const px = inModel[0]!, py = inModel[1]!, pz = inModel[2]!
    // -rotate(conj(q), p)
    const tx = 2 * (qy * pz - qz * py)
    const ty = 2 * (qz * px - qx * pz)
    const tz = 2 * (qx * py - qy * px)
    tool.model.position.set(-(px + qw * tx + qy * tz - qz * ty), -(py + qw * ty + qz * tx - qx * tz), -(pz + qw * tz + qx * ty - qy * tx))
    tool.model.quaternion.set(qx, qy, qz, qw)
  }
  const hang = (): void => {
    if (!tool.placed) return onWrist()
    tool.model.position.copy(tool.placed.offset)
    tool.model.quaternion.copy(tool.placed.quaternion)
  }

  const [hips = 0, loin = 0, chest = 0, neck = 0, head = 0] = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head'].map((joint) => pure.poseSlot(skeleton, joint, 'twist'))
  const square = (pose: Float64Array, posed: pure.PosedSkeleton, share: number): void => {
    const turned = (pose[hips]! + pose[loin]! + pose[chest]!) * share
    if (Math.abs(turned) < SQUARE_ENOUGH) return
    pose[loin] = pose[loin]! - turned * LOIN_TURNS
    pose[chest] = pose[chest]! - turned * (1 - LOIN_TURNS)
    pose[neck] = pose[neck]! + turned * NECK_TURNS
    pose[head] = pose[head]! + turned * (1 - NECK_TURNS)
    pure.poseSkeleton(skeleton, pose, posed, false)
  }

  /** The joints that take the eye to the comb and keep the head looking down the barrel, and how far each goes in all, degrees (just inside its range in `joints.json`). */
  const CHEEK_JOINTS = [['neck', 'flexion', 29, 15], ['neck', 'lateralFlexion', 28, 0], ['neck', 'twist', 38, 2 / 3], ['head', 'flexion', 14, -7], ['head', 'twist', 19, 1 / 3], ['head', 'lateralFlexion', 14, 0]] as const
  const cheekSlots = CHEEK_JOINTS.map(([joint, axis]) => pure.poseSlot(skeleton, joint, axis))
  const headAt = skeleton.index.get('head')! * 4, chestAt = skeleton.index.get('thoracic')! * 4
  const CHEEK_ASKS = HEAD_ASKS + CHEEK_JOINTS.length
  const cheekBase = new Float64Array(cheekSlots.length), cheekTurns = new Float64Array(cheekSlots.length)
  const cheekMiss = new Float64Array(CHEEK_ASKS), cheekSeen = new Float64Array(CHEEK_ASKS), cheekWay = cheekSlots.map(() => new Float64Array(CHEEK_ASKS))
  const cheekSystem = cheekSlots.map(() => new Float64Array(cheekSlots.length + 1))
  const cheekStep = new Float64Array(cheekSlots.length), cheekHeld = new Uint8Array(cheekSlots.length), cheekKept = new Float64Array(cheekSlots.length)
  let cheekDamping: number = CHEEK.damping
  /** The step of the joints not held at an end (`cheekHeld`) toward `cheekMiss`; true when it took one of them to its end: the rest are to be asked again. */
  const stepCheek = (): boolean => {
    const n = cheekSlots.length
    for (let r = 0; r < n; r++) {
      const row = cheekSystem[r]!
      row.fill(0)
      row[r] = cheekDamping
      if (cheekHeld[r]) {
        row[r] = 1
        row[n] = cheekStep[r]!
        continue
      }
      for (let i = 0; i < CHEEK_ASKS; i++) {
        let miss = cheekMiss[i]!
        for (let c = 0; c < n; c++) {
          if (cheekHeld[c]) miss -= cheekWay[c]![i]! * cheekStep[c]!
          else row[c] = row[c]! + cheekWay[r]![i]! * cheekWay[c]![i]!
        }
        row[n] = row[n]! + cheekWay[r]![i]! * miss
      }
    }
    // symmetric and positive (the damping): no pivoting needed
    for (let p = 0; p < n; p++) for (let r = 0; r < n; r++) {
      if (r === p) continue
      const by = cheekSystem[r]![p]! / cheekSystem[p]![p]!
      for (let c = p; c <= n; c++) cheekSystem[r]![c] = cheekSystem[r]![c]! - by * cheekSystem[p]![c]!
    }
    let worst = -1, past = 1e-9
    for (let j = 0; j < n; j++) {
      if (cheekHeld[j]) continue
      cheekStep[j] = cheekSystem[j]![n]! / cheekSystem[j]![j]!
      const turned = cheekTurns[j]! + cheekStep[j]!
      const over = Math.abs(cheekBase[j]! + turned) - CHEEK_JOINTS[j]![2]
      if (over > past) {
        worst = j
        past = over
      }
    }
    if (worst < 0) return false
    const end = CHEEK_JOINTS[worst]![2]
    cheekStep[worst] = (cheekBase[worst]! + cheekTurns[worst]! + cheekStep[worst]! > 0 ? end : -end) - cheekBase[worst]! - cheekTurns[worst]!
    cheekHeld[worst] = 1
    return true
  }
  const eyeSlots = (['R', 'L'] as const).map((side) => ({ at: skeleton.index.get(`eye${side}`)! * 4, elevation: pure.poseSlot(skeleton, `eye${side}`, 'elevation'), adduction: pure.poseSlot(skeleton, `eye${side}`, 'adduction') }))
  /** Both eyes turned in the head to look the way of the barrel, as far as they go: the head lies to the comb, the look does not. */
  const look = (pose: Float64Array, posed: pure.PosedSkeleton, way: readonly [number, number, number], share: number): void => {
    for (const eye of eyeSlots) {
      const base = [pose[eye.elevation]!, pose[eye.adduction]!] as const
      let up = 0, inward = 0
      const see = (more: number, over: number): [number, number, number] => {
        pose[eye.elevation] = base[0] + up + more
        pose[eye.adduction] = base[1] + inward + over
        pure.poseSkeleton(skeleton, pose, posed, false)
        const o = posed.orientation
        const x = o[eye.at]!, y = o[eye.at + 1]!, z = o[eye.at + 2]!, w = o[eye.at + 3]!
        return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
      }
      for (let round = 0; round < 3; round++) {
        const seen = see(0, 0), a = see(CHEEK.probe, 0), b = see(0, CHEEK.probe)
        let aa = 1e-9, bb = 1e-9, ab = 0, ae = 0, be = 0
        for (let i = 0; i < 3; i++) {
          const da = (a[i]! - seen[i]!) / CHEEK.probe, db = (b[i]! - seen[i]!) / CHEEK.probe, miss = way[i]! - seen[i]!
          aa += da * da; bb += db * db; ab += da * db; ae += da * miss; be += db * miss
        }
        const det = aa * bb - ab * ab
        up = Math.min(EYE.up, Math.max(-EYE.down, up + (bb * ae - ab * be) / det))
        inward = Math.min(EYE.turn, Math.max(-EYE.turn, inward + (aa * be - ab * ae) / det))
      }
      pose[eye.elevation] = base[0] + up * share
      pose[eye.adduction] = base[1] + inward * share
    }
    pure.poseSkeleton(skeleton, pose, posed, false)
  }
  /**
   * The head laid to the comb: the working eye at `point` and the face the way of the barrel (`way`), or as near as the joints go. A damped least-squares step repeated a few times from the
   * pose the body came with, so it is the same every frame for the same pose.
   */
  const lay = (pose: Float64Array, posed: pure.PosedSkeleton, { point, way, slides, share }: NonNullable<HeldTool['cheek']>): void => {
    const eye = eyes[workingSide], slack = slides * (1 - CHEEK.along)
    const n = cheekSlots.length
    for (let j = 0; j < n; j++) cheekBase[j] = pose[cheekSlots[j]!]!
    const put = (scale: number, probed = -1): void => {
      for (let j = 0; j < n; j++) pose[cheekSlots[j]!] = cheekBase[j]! + cheekTurns[j]! * scale + (j === probed ? CHEEK.probe : 0)
      pure.poseSkeleton(skeleton, pose, posed, false)
    }
    /** Where the eye is (metres) and where the face points (a unit way, weighed as metres). */
    const see = (out: Float64Array): void => {
      let ahead = 0
      for (let i = 0; i < 3; i++) ahead += (posed.position[eye + i]! - point[i]!) * way[i]!
      for (let i = 0; i < 3; i++) out[i] = posed.position[eye + i]! - ahead * slack * way[i]!
      const o = posed.orientation
      const x = o[headAt]!, y = o[headAt + 1]!, z = o[headAt + 2]!, w = o[headAt + 3]!
      out[3] = 2 * (x * z + w * y) * CHEEK.gaze
      out[4] = 2 * (y * z - w * x) * CHEEK.nod
      out[5] = (1 - 2 * (x * x + y * y)) * CHEEK.gaze
      out[6] = 2 * (x * y + w * z) * CHEEK.upright
      for (let j = 0; j < n; j++) out[HEAD_ASKS + j] = (pose[cheekSlots[j]!]! / CHEEK_JOINTS[j]![2]) * CHEEK.eased
    }
    const asked = (i: number): number => (i < 3 ? point[i]! : i === 4 ? way[1] * CHEEK.nod : i < 6 ? way[i - 3]! * CHEEK.gaze : 0)
    // begun with the face turned to the barrel and the neck a little forward, as a shooter's is: from the pose the body came with, bent back by its lean, the steps end with the neck folded on its side
    const q = chestAt
    const cx = -posed.orientation[q]!, cy = -posed.orientation[q + 1]!, cz = -posed.orientation[q + 2]!, cw = posed.orientation[q + 3]!
    rotate(cx, cy, cz, cw, way[0], way[1], way[2], carried)
    const facing = (Math.atan2(carried[0]!, carried[2]!) * 180) / Math.PI
    for (let j = 0; j < n; j++) {
      const [, axis, most] = CHEEK_JOINTS[j]!
      const begun = axis === 'twist' ? facing * CHEEK_JOINTS[j]![3] : CHEEK_JOINTS[j]![3]
      cheekTurns[j] = Math.min(most, Math.max(-most, begun)) - cheekBase[j]!
    }
    cheekKept.set(cheekTurns)
    cheekDamping = CHEEK.damping
    let least = Infinity
    for (let round = 0; round < CHEEK.rounds; round++) {
      put(1)
      see(cheekSeen)
      let miss = 0
      for (let i = 0; i < CHEEK_ASKS; i++) miss += (asked(i) - cheekSeen[i]!) ** 2
      if (miss < least) {
        least = miss
        cheekKept.set(cheekTurns)
        cheekDamping *= CHEEK.eases
        for (let i = 0; i < CHEEK_ASKS; i++) cheekMiss[i] = asked(i) - cheekSeen[i]!
        for (let j = 0; j < n; j++) {
          put(1, j)
          see(cheekWay[j]!)
          for (let i = 0; i < CHEEK_ASKS; i++) cheekWay[j]![i] = (cheekWay[j]![i]! - cheekSeen[i]!) / CHEEK.probe
        }
      } else {
        // at the end of their ranges a full step goes past the best place and back: a shorter one from there
        cheekTurns.set(cheekKept)
        cheekDamping *= CHEEK.stiffens
      }
      cheekHeld.fill(0)
      // a joint that would pass its end is put there and the others take up what it leaves: cut one by one instead, they stop short of what they could still give
      for (let left = n; left > 0; left--) if (!stepCheek()) break
      for (let j = 0; j < n; j++) cheekTurns[j] = cheekTurns[j]! + cheekStep[j]!
    }
    cheekTurns.set(cheekKept)
    put(share)
    look(pose, posed, way, share)
  }

  return {
    tool,
    reach,
    regrip: regrips.of,
    misses,
    closed: () => closed,
    slack(pose) {
      const holster = tool.holstered ? socketsAt[0]?.socket : tool.hung ? torso : undefined
      if (!tool.holstered && !tool.hung && hasGripped) for (let i = 0; i < fingerSlots.length; i++) pose[fingerSlots[i]!] = onGrip[i]!
      const next = holster ?? wrist
      if (carrier === next) return
      carrier = next
      // the holster keeps the gun as it lay in it; the hand takes it by its grip, wherever the arm had got to
      if (holster) holster.attach(tool.model)
      else {
        wrist.add(tool.model)
        onWrist()
      }
    },
    apply(pose, posed, motion, share) {
      if (carrier !== holder) {
        carrier = holder
        holder.add(tool.model)
      }
      // the arms reach in the world the feet stand in: the root height the standing pose used
      pose[1] = posed.angles[1]!
      if (tool.squared) square(pose, posed, Number(tool.squared) * (1 - (tool.released?.working ?? 0)))
      // a hand that goes to the hip or into the armpit takes its shoulder up with it
      if (tool.shrug || tool.reaching) {
        pose[shrugSlot] = pose[shrugSlot]! + SHRUG * (tool.shrug ?? 0)
        pose[reachSlot] = pose[reachSlot]! + REACHES * (tool.reaching ?? 0)
        pure.poseSkeleton(skeleton, pose, posed, false)
      }
      for (const side of SIDES) {
        const at = shoulder[side] * 3
        const frame = frames[side]
        const joint = frame.joint!
        joint[0] = posed.position[at]!
        joint[1] = posed.position[at + 1]!
        joint[2] = posed.position[at + 2]!
        const eye = frame.eye!
        for (let i = 0; i < 3; i++) eye[i] = posed.position[eyes[side] + i]!
        // the girdle's up (its turn of the reference y) times the acromion's height over the joint
        const q = girdle[side] * 4
        const qx = posed.orientation[q]!
        const qy = posed.orientation[q + 1]!
        const qz = posed.orientation[q + 2]!
        const qw = posed.orientation[q + 3]!
        frame.position[0] = joint[0] + pocketAbove * 2 * (qx * qy - qw * qz)
        frame.position[1] = joint[1] + pocketAbove * (1 - 2 * (qx * qx + qz * qz))
        frame.position[2] = joint[2] + pocketAbove * 2 * (qy * qz + qw * qx)
      }
      for (const { socket, joint, into } of socketsAt) {
        const q = joint * 4
        into.quaternion.set(posed.orientation[q]!, posed.orientation[q + 1]!, posed.orientation[q + 2]!, posed.orientation[q + 3]!)
        into.offset.copy(socket.position).applyQuaternion(into.quaternion)
        into.offset.x += posed.position[joint * 3]!
        into.offset.y += posed.position[joint * 3 + 1]!
        into.offset.z += posed.position[joint * 3 + 2]!
        into.quaternion.multiply(socket.quaternion)
      }
      for (const side of SIDES) {
        for (let i = 0; i < own[side].length; i++) own[side][i] = pose[armSlots[side][i]!]!
        own[side][asideAt[side]]! += (worn?.aside?.[side] ?? 0) * (tool.strapAside ?? 1)
      }
      bodyNow = pose
      takeSupport(tool.supported ?? null)
      const targets = tool.place(frames[workingSide], tool.hands === 2 ? frames[supportSide] : null, motion, share)
      if (tool.cheek) {
        for (let i = 0; i < 3; i++) eyesMoved[i] = -(posed.position[eyes.R + i]! + posed.position[eyes.L + i]!) / 2
        lay(pose, posed, tool.cheek)
        for (let i = 0; i < 3; i++) eyesMoved[i] = eyesMoved[i]! + (posed.position[eyes.R + i]! + posed.position[eyes.L + i]!) / 2
        const went = tool.sighted?.(eyesMoved)
        if (went) for (const side of SIDES) for (let i = 0; i < 3; i++) {
          const position = targets[side]?.position
          if (position) position[i] = position[i]! + went[i]!
        }
      }
      const worked = targets[workingSide]
      // a hand that has let go altogether is the body's own: its arm is not solved
      if (worked && (tool.released?.working ?? 0) < 1) {
        const { position, quaternion } = regrips.gripped(worked)
        pure.wristOfHand(palm[workingSide], workingSide, position, quaternion, wristPosition, wristQuaternion)
        reachOf(workingSide, pose)
        if (tool.goesWithHand && tool.placed && !(tool.released && tool.released.working > 0)) carryTool(pose, posed, targets[supportSide])
      }
      // the tool is carried by the working hand, so the support hand closes on the tool where it really is (the working arm may fall short of its target), not where it was meant to be
      // a hand that has let go altogether is the body's own: its arm is not solved
      const support = tool.hands === 2 && (tool.released?.support ?? 0) < 1 ? tool.support : null
      const supportTarget = targets[supportSide]
      // a hand that has let go takes the grip again as it first did: the turn taken up round it, gathered while the arm was short, would not come undone
      if ((tool.released?.support ?? 0) > 0) roundAt = 0
      if (tool.placed && support && supportTarget) {
        // the tool is where it was placed: the support hand goes to its grip there
        pure.wristOfHand(palm[supportSide], supportSide, supportTarget.position, supportTarget.quaternion, wristPosition, wristQuaternion)
        let turned = 0
        let share = 0
        const { offGrip = 0 } = tool, isLeaving = offGrip > wasOff
        if (rounds) {
          const { fingers } = tool
          homeArm.share = isBack ? 1 : hasHome && offGrip < wasOff ? 1 - offGrip / wasOff : 0
          isBack = false
          if (offGrip < wasOff) roundAt = roundOn + ((roundAt - roundOn) * offGrip) / wasOff
          else if (offGrip === 0) roundOn = roundAt
          wasOff = offGrip
          share = !fingers ? 1 : fingers.from === 'grip' ? 1 - fingers.share : fingers.to === 'grip' ? fingers.share : 0
          const k = Math.min(rounds.length - 2, Math.floor(roundAt)), part = roundAt - k
          turned = share * (ROUND_TURNS[k]! + (ROUND_TURNS[k + 1]! - ROUND_TURNS[k]!) * part)
          const a = rounds[k]!.shift, b = rounds[k + 1]!.shift
          const [x, y, z, w] = supportTarget.quaternion
          rotate(x, y, z, w, share * (a.x + (b.x - a.x) * part), share * (a.y + (b.y - a.y) * part), share * (a.z + (b.z - a.z) * part), carried)
          for (let i = 0; i < 3; i++) supportAt[i] = supportTarget.position[i]! + carried[i]!
          const sin = Math.sin(-turned / 2), cos = Math.cos(turned / 2)
          supportTurn[0] = x * cos + y * sin
          supportTurn[1] = y * cos - x * sin
          supportTurn[2] = z * cos + w * sin
          supportTurn[3] = w * cos - z * sin
          pure.wristOfHand(palm[supportSide], supportSide, supportAt, supportTurn, wristPosition, wristQuaternion)
        }
        reachOf(supportSide, pose)
        homeArm.share = 0
        if (rounds && share > 0.99) {
          if (wasOff === 0) {
            for (let k = 0; k < homeSlots.length; k++) homeArm.angles[k] = pose[homeSlots[k]!]!
            hasHome = true
          }
          // what is left of the turn, which `ik` could not give, is taken up round the grip until the hand is past it about its own lateral axis: an arm short of any of the turn has more to spare from there
          const last = ROUND_TURNS.length - 1
          const lateralTurn = lateralLeft(posed, pose)
          // a hand that does not get to its grip is not helped by turning round it, and what it turned would stay
          const left = reach[supportSide].positionError > HOLDS ? -ROUND_TURNS[1] : lateralTurn < 0 ? lateralTurn : Math.max(lateralTurn, reach[supportSide].angleError)
          roundAt = Math.min(last, Math.max(0, roundAt + ((isLeaving ? ROUND_TAKES_OFF : ROUND_TAKES) * left / ROUND_TURNS[last]!) * last - ROUND_GIVES * last))
        }
      } else if (support && supportTarget) {
        pure.poseSkeleton(skeleton, pose, posed, false)
        hang()
        const wristAt = skeleton.index.get(`wrist${workingSide}`)! * 3
        const o = posed.orientation
        const q = wristAt / 3 * 4
        // world frame of the model: the working wrist's, then the model's own on it
        const lx = tool.model.position.x, ly = tool.model.position.y, lz = tool.model.position.z
        const wx = o[q]!, wy = o[q + 1]!, wz = o[q + 2]!, ww = o[q + 3]!
        const mx = wx * tool.model.quaternion.w + ww * tool.model.quaternion.x + wy * tool.model.quaternion.z - wz * tool.model.quaternion.y
        const my = wy * tool.model.quaternion.w + ww * tool.model.quaternion.y + wz * tool.model.quaternion.x - wx * tool.model.quaternion.z
        const mz = wz * tool.model.quaternion.w + ww * tool.model.quaternion.z + wx * tool.model.quaternion.y - wy * tool.model.quaternion.x
        const mw = ww * tool.model.quaternion.w - wx * tool.model.quaternion.x - wy * tool.model.quaternion.y - wz * tool.model.quaternion.z
        rotate(wx, wy, wz, ww, lx, ly, lz, carried)
        const px = posed.position[wristAt]! + carried[0]!, py = posed.position[wristAt + 1]! + carried[1]!, pz = posed.position[wristAt + 2]!+ carried[2]!
        rotate(mx, my, mz, mw, support.offset.x, support.offset.y, support.offset.z, carried)
        supportAt[0] = px + carried[0]!
        supportAt[1] = py + carried[1]!
        supportAt[2] = pz + carried[2]!
        const a = support.quaternion
        supportTurn[0] = mw * a.x + mx * a.w + my * a.z - mz * a.y
        supportTurn[1] = mw * a.y + my * a.w + mz * a.x - mx * a.z
        supportTurn[2] = mw * a.z + mz * a.w + mx * a.y - my * a.x
        supportTurn[3] = mw * a.w - mx * a.x - my * a.y - mz * a.z
        pure.wristOfHand(palm[supportSide], supportSide, supportAt, supportTurn, wristPosition, wristQuaternion)
        reachOf(supportSide, pose)
      }
      pure.applyClosure(closures.working, pose)
      for (const digit of digits.working) pure.applyClosure(digit, pose)
      towards(pose, workingHand.pressed, tool.press ?? 0)
      towards(pose, workingHand.clear, tool.clear ?? 0, workingHand.clearBy)
      towards(pose, workingHand.alone, tool.single ?? 0)
      onLever(pose)
      regrips.close(pose)
      // the support fist closes while its arm holds the tool (within `HOLDS` of the grip, the haft within `HOLDS_TURN` of the hand's axis) and opens as the arm falls short (past `LETS_GO`): a hand never closes on the air
      if (closures.support && support) {
        const arm = reach[supportSide]
        const turned = tool.solids ? Math.min(1, Math.max(0, (OPENS_TURN - arm.angleError) / (OPENS_TURN - WRAPS_TURN))) : arm.angleError < HOLDS_TURN ? 1 : 0
        closed = turned * Math.min(1, Math.max(0, (LETS_GO - arm.positionError) / (LETS_GO - HOLDS)))
        pure.applyClosure(closures.support, pose, closed)
        for (const digit of digits.support) pure.applyClosure(digit, pose, closed)
        if (rounds) {
          const k = Math.min(rounds.length - 2, Math.floor(roundAt)), part = roundAt - k
          const a = rounds[k]!.angles, b = rounds[k + 1]!.angles
          for (let i = 0; i < handSlots.length; i++) {
            gripNow[i] = a[i]! + (b[i]! - a[i]!) * part
            pose[handSlots[i]!] = gripNow[i]! * closed
          }
        }
        const { fingers } = tool
        const from = fingers && fingersIn(fingers.from), to = fingers && fingersIn(fingers.to)
        if (from && to) {
          const free = holdAngles.get('free')!
          for (let i = 0; i < handSlots.length; i++) free[i] = own[supportSide][armSlots[supportSide].indexOf(handSlots[i]!)]!
          for (let i = 0; i < handSlots.length; i++) pose[handSlots[i]!] = from[i]! + (to[i]! - from[i]!) * fingers.share
        }
      }
      // the bend of rest is for hands with nothing to do: it comes and goes eased, never on an arm on its way
      const resting = worn?.isResting?.() ? 1 : 0, dt = tool.elapsed ?? 1 / 60
      rested = hasPosed ? rested + Math.max(-dt * RESTS_OUT, Math.min(dt * RESTS_IN, resting - rested)) : resting
      hasPosed = true
      if (tool.released) for (const [side, share, open] of [[workingSide, tool.released.working, tool.released.opened?.working], [supportSide, tool.released.support, tool.released.opened?.support]] as const) {
        const upper = tool.released.folded ? 1 - (1 - share) ** UPPER_FIRST : share, elbow = tool.released.folded ? share ** ELBOW_LAST : share
        if (share > 0) for (let i = 0; i < own[side].length; i++) {
          const goes = own[side][i]! + Math.max(0, atRest[side][i]! - own[side][i]!) * rested * share ** RESTS_LAST
          pose[armSlots[side][i]!]! += (goes - pose[armSlots[side][i]!]!) * (i === bendAt[side] ? elbow : open !== undefined && isFinger[side][i] ? 0 : upper)
        }
        // fingers that open on their own close to the very end and are then those of a hand at rest, wherever the arm is
        if (open) for (let i = 0; i < own[side].length; i++) if (isFinger[side][i]) pose[armSlots[side][i]!]! += (Math.max(own[side][i]!, atRest[side][i]!) - pose[armSlots[side][i]!]!) * open
      }
      pure.poseSkeleton(skeleton, pose, posed, false)
      if (tool.released && worn?.outward && (tool.lying ?? 0) <= ON_ELBOWS) {
        let isOut = false
        for (const [side, share] of [[workingSide, tool.released.working], [supportSide, tool.released.support]] as const) {
          if (share <= 0) continue
          const slot = armSlots[side][asideAt[side]]!
          const out = worn.outward(side, posed, share >= 1) * Math.min(1, share / HANGS_FROM)
          if (out <= 0) continue
          pose[slot] = pose[slot]! + (out * 180) / Math.PI
          isOut = true
        }
        if (isOut) pure.poseSkeleton(skeleton, pose, posed, false)
      }
      if (tool.released && (tool.lying ?? 0) > ON_ELBOWS) for (const [side, share] of [[workingSide, tool.released.working], [supportSide, tool.released.support]] as const) {
        const p = wristAt[side] * 3
        if (share <= 0 || share >= 1 || posed.position[p + 1]! >= WRIST_ROUND) continue
        // halfway between two poses over the floor an arm goes through it
        const o = wristAt[side] * 4
        wristPosition[0] = posed.position[p]!
        wristPosition[1] = WRIST_ROUND
        wristPosition[2] = posed.position[p + 2]!
        for (let i = 0; i < 4; i++) wristQuaternion[i] = posed.orientation[o + i]!
        reachOf(side, pose)
        pure.poseSkeleton(skeleton, pose, posed, false)
      }
      hang()
      if (followed && askedTurn && tool.placed && tool.follow && support && supportTarget) {
        const o = supportWrist, p = supportWrist / 4 * 3
        followed.quaternion.set(posed.orientation[o]!, posed.orientation[o + 1]!, posed.orientation[o + 2]!, posed.orientation[o + 3]!)
        followed.quaternion.multiply(askedTurn.set(-wristQuaternion[0]!, -wristQuaternion[1]!, -wristQuaternion[2]!, wristQuaternion[3]!))
        followed.offset.set(-wristPosition[0]!, -wristPosition[1]!, -wristPosition[2]!).applyQuaternion(followed.quaternion)
        followed.offset.x += posed.position[p]!
        followed.offset.y += posed.position[p + 1]!
        followed.offset.z += posed.position[p + 2]!
        tool.follow(followed)
      }
      if (!((tool.released?.working ?? 0) > 0)) {
        for (let i = 0; i < fingerSlots.length; i++) onGrip[i] = pose[fingerSlots[i]!]!
        hasGripped = true
      }
    },
    get hold() {
      return ik[workingSide].hold
    },
    get supportHold() {
      return ik[supportSide].hold
    },
    dispose() {
      carrier.remove(tool.model)
      tool.dispose()
    },
  }
}

