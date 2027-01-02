import { skeleton as pure } from '@adatechnology/game-characters'

import type { HeldAnchor, HeldDigit, HeldTool } from './held-tool'

/**
 * A hand that works a part of its tool alone (the safety of a pistol, its hammer, the other hand holding another gun): a thumb does not get there from the grip, so the hand goes round it
 * until the digit is on the part, works it and comes back, as a shooter does with one hand. Each of those grips is found once, the first time it is asked for.
 */
type Point = readonly [number, number, number]
type HandPoint = { position: [number, number, number]; quaternion: [number, number, number, number] }
type Closed = { readonly fist: pure.Closure; readonly digits: readonly pure.Closure[] }
type Part = NonNullable<NonNullable<HeldDigit['regrips']>[string]>
type Regrip = { readonly shift: readonly [number, number, number]; readonly turn: HeldAnchor['quaternion']; readonly from: Float64Array; readonly to: Float64Array; readonly gap: number; readonly place: RegripPlace; readonly slides: boolean; /** The hand closed again at each of `ON_THE_WAY`, for one that stays closed as it goes. */ readonly way: readonly Float64Array[] | null }

/** Where the hand is round its grip: turned about its lateral axis and rolled about the tool's length (radians), and moved along the tool, up and out of it (metres). */
export type RegripPlace = readonly [turn: number, roll: number, ahead: number, up: number, out: number]
/** The first step the hand is moved by on its way to the best place, and how many times it is halved. */
const STEPS = [0.2, 0.2, 0.012, 0.012, 0.012] as const, HALVES = 4
/** The places it starts from: the grip itself and the hand gone up, back, and over the back of the tool. */
const STARTS: readonly RegripPlace[] = [[0, 0, 0, 0, 0], [0, 0, 0.005, 0.02, 0.005], [-0.3, 0, -0.015, 0.01, 0], [0, -0.35, 0, 0.02, 0.01], [0.3, 0, 0, 0.02, 0], [-0.4, -0.3, -0.015, 0.02, 0.005]]
/** What a radian and a metre of that cost against a metre of the digit short of the part, and a metre of the hand in the tool. */
const TURN_COST = 0.02, MOVE_COST = 0.06, IN_COST = 3
/** The farthest the hand goes from its grip, metres, and turns, radians. */
const FARTHEST = 0.05, TURNED_MOST = 0.75

/** The thumb lifted off the tool, on its way from one side of it to another (degrees), and how much the other fingers loosen while the hand goes round. */
const LIFTED: Readonly<Record<string, number>> = { 'thumbCMC.flexion': 50, 'thumbCMC.abduction': 55 }
const LOOSENED = 0.23
/**
 * The thumb of a hand that stays closed (`firm`) as it goes round: it straightens out beside the grip, opens away from it and, with the hand nearly there, comes across behind it at once. Each joint has its
 * share of the way (from, to). Not before: with the hand less far round, the neck of the grip is between the thumb and the other side. Found by search, the drawn thumb against the drawn gun, a man's hand and a woman's.
 */
const COMES_ACROSS: Readonly<Record<string, readonly [from: number, to: number]>> = { 'thumbCMC.flexion': [0.833, 0.853], 'thumbCMC.abduction': [0.67, 0.915] }
const STRAIGHTENS: readonly [from: number, to: number] = [0.487, 0.767]
/** Where on its way a hand that stays closed (`firm`) is closed on the tool again: from one grip straight to the other its fingers would leave it. */
const ON_THE_WAY = [0.2, 0.4, 0.6, 0.8] as const
const ROUND_GRIP = /^(middle|ring|little)/

export type Regrips = {
  /** Where the hand is asked to be with what it has gone round of the grip: the grip's own frame when nothing. */
  gripped(asked: { readonly position: readonly number[]; readonly quaternion: readonly number[] }): HandPoint
  /** The fingers there, over the ones in `pose`. */
  close(pose: Float64Array): void
  /** Where the hand goes for a part and how far the digit stays from it, metres; null: the hand has no such grip. What a catalogue keeps (`place`), the search being slow. */
  of(name: string): { readonly place: RegripPlace; readonly gap: number } | null
}

export const createRegrips = (options: {
  readonly skeleton: pure.Skeleton
  readonly tool: HeldTool
  /** The working grip as the tool asks for it, before the hand is seated: the frame of the points of its digits. */
  readonly asked: HeldAnchor
  /** The places of the working hand's fingers in a pose. */
  readonly slots: Int32Array
  closed(anchor: HeldAnchor, targets: readonly HeldDigit[]): Closed
  /** How far the digit laid on a point stays from it, and how deep the digit and the palm are in the tool, with the hand on `anchor`, metres. */
  alone(anchor: HeldAnchor, target: HeldDigit): { readonly short: number; readonly deep: number }
}): Regrips => {
  const { skeleton, tool, asked, slots } = options
  const { working } = tool
  const lifted = Float64Array.from(slots, () => NaN)
  for (const joint of ['thumbCMC', 'thumbMCP', 'thumbIP']) for (const { name } of skeleton.defs[skeleton.index.get(`${joint}${tool.side}`)!]!.axes) lifted[slots.indexOf(pure.poseSlot(skeleton, `${joint}${tool.side}`, name))] = LIFTED[`${joint}.${name}`] ?? 0
  /** The share of the way each slot of the thumb goes in (`COMES_ACROSS`); null: not of the thumb. */
  const across: (readonly [number, number] | null)[] = Array.from(slots, () => null)
  for (const joint of ['thumbCMC', 'thumbMCP', 'thumbIP']) for (const { name } of skeleton.defs[skeleton.index.get(`${joint}${tool.side}`)!]!.axes) across[slots.indexOf(pure.poseSlot(skeleton, `${joint}${tool.side}`, name))] = COMES_ACROSS[`${joint}.${name}`] ?? STRAIGHTENS
  const roundGrip = Array.from(slots, () => false)
  skeleton.defs.forEach(({ id }, i) => {
    if (ROUND_GRIP.test(id) && id.endsWith(tool.side)) for (let k = 0; k < skeleton.slotCount[i]!; k++) roundGrip[slots.indexOf(skeleton.slot[i]! + k)] = true
  })
  const targets = tool.digits?.working ?? []
  const found = new Map<string, Regrip | null>()
  const anglesOf = ({ fist, digits }: Closed): Float64Array => {
    const pose = pure.createPose(skeleton)
    for (const closure of [fist, ...digits]) pure.applyClosure(closure, pose)
    return Float64Array.from(slots, (slot) => pose[slot]!)
  }
  /** A point of the grip as it was asked for, in the frame of the hand on `anchor`. */
  const from = (point: Point, anchor: HeldAnchor): Point =>
    asked.offset.clone().set(point[0], point[1], point[2]).applyQuaternion(asked.quaternion).add(asked.offset).sub(anchor.offset).applyQuaternion(anchor.quaternion.clone().invert()).toArray() as [number, number, number]
  const along = (way: Point, anchor: HeldAnchor): Point =>
    asked.offset.clone().set(way[0], way[1], way[2]).applyQuaternion(asked.quaternion).applyQuaternion(anchor.quaternion.clone().invert()).toArray() as [number, number, number]
  const outward = tool.side === 'R' ? 1 : -1
  const anchorAt = ([turn, roll, ahead, up, out]: RegripPlace): HeldAnchor => {
    const { along: inHand, depth } = tool.hafts.working
    const middle = working.offset.clone().set(inHand, -depth, 0)
    const about = working.quaternion.clone().set(0, 0, Math.sin(-turn / 2), Math.cos(turn / 2))
    const offset = middle.clone().sub(middle.clone().applyQuaternion(about)).applyQuaternion(working.quaternion)
    const pivot = middle.applyQuaternion(working.quaternion).add(working.offset)
    const rolled = working.quaternion.clone().set(Math.sin((roll * outward) / 2), 0, 0, Math.cos(roll / 2))
    offset.add(working.offset).sub(pivot).applyQuaternion(rolled).add(pivot)
    offset.x += ahead
    offset.y += up
    offset.z += out * outward
    return { offset, quaternion: rolled.multiply(working.quaternion).multiply(about) }
  }
  const costOf = ([turn, roll, ahead, up, out]: RegripPlace): number => {
    const far = Math.hypot(ahead, up, out)
    return far > FARTHEST || Math.abs(turn) > TURNED_MOST || Math.abs(roll) > TURNED_MOST ? Infinity : (Math.abs(turn) + Math.abs(roll)) * TURN_COST + far * MOVE_COST
  }
  /** How far short of the part the digit ends with the hand there, and how deep it is in the tool. */
  const shortOf = (own: HeldDigit, part: Part, place: RegripPlace): { readonly short: number; readonly deep: number } => {
    const anchor = anchorAt(place)
    const both = [part.from, part.to].map((end) => options.alone(anchor, { digit: own.digit, at: from(end, anchor) }))
    return { short: Math.max(...both.map(({ short }) => short)), deep: Math.max(...both.map(({ deep }) => deep)) }
  }
  const searched = (own: HeldDigit, part: Part): RegripPlace => {
    const at = (place: RegripPlace): number => {
      const apart = costOf(place)
      if (apart === Infinity) return Infinity
      const { short, deep } = shortOf(own, part, place)
      return short + deep * IN_COST + apart
    }
    const first = STARTS.map((place) => ({ place, cost: at(place) })).sort((one, other) => one.cost - other.cost).slice(0, 3)
    return first.map(({ place: start, cost: from }) => {
      const place = [...start] as [number, number, number, number, number]
      let cost = from
      for (let half = 0, steps: readonly number[] = STEPS; half < HALVES; half++, steps = steps.map((step) => step / 2)) for (let moved = true, rounds = 0; moved && rounds < 6; rounds++) {
        moved = false
        for (let axis = 0; axis < place.length; axis++) for (const way of [1, -1]) {
          const was = place[axis]!
          place[axis] = was + way * steps[axis]!
          const next = at(place)
          if (next < cost - 1e-5) [cost, moved] = [next, true]
          else place[axis] = was
        }
      }
      return { place, cost }
    }).sort((one, other) => one.cost - other.cost)[0]!.place
  }
  const wayTo = (anchor: HeldAnchor): Float64Array[] => ON_THE_WAY.map((share) => anglesOf(options.closed({
    offset: working.offset.clone().add(anchor.offset.clone().sub(working.offset).multiplyScalar(share)), quaternion: working.quaternion.clone().slerp(anchor.quaternion, share),
  }, [])))
  /** An angle that goes from `now` by the ones of `way` to `there`. */
  const goneBy = (way: readonly Float64Array[], i: number, now: number, there: number, share: number): number => {
    const next = ON_THE_WAY.findIndex((at) => at > share), after = next < 0 ? way.length : next
    const from = after === 0 ? 0 : ON_THE_WAY[after - 1]!, to = after === way.length ? 1 : ON_THE_WAY[after]!
    const start = after === 0 ? now : way[after - 1]![i]!, end = after === way.length ? there : way[after]![i]!
    return start + ((end - start) * (share - from)) / (to - from)
  }
  const gripFor = (own: HeldDigit, part: Part, place: RegripPlace): Regrip => {
    const anchor = anchorAt(place)
    // the index keeps off the trigger meanwhile, and the thumb where it holds the tool alone
    const laid = (point: Point): HeldDigit[] => targets.map((target) => (target.digit === own.digit
      ? { digit: own.digit, at: from(point, anchor) }
      : { digit: target.digit, at: from((part.keeps ? target.pressed : target.clear) ?? target.alone ?? target.at, anchor), ...(target.along && !target.clear ? { along: along(target.along, anchor) } : {}) }))
    const [ready, worked] = [part.from, part.to].map((point) => options.closed(anchor, laid(point))) as [Closed, Closed]
    return { shift: anchor.offset.clone().sub(working.offset).applyQuaternion(working.quaternion.clone().invert()).toArray() as [number, number, number], turn: working.quaternion.clone().invert().multiply(anchor.quaternion), from: anglesOf(ready), to: anglesOf(worked), gap: shortOf(own, part, place).short, place, slides: part.slides ?? false, way: part.firm ? wayTo(anchor) : null }
  }
  const regripOf = (name: string): Regrip | null => {
    const known = found.get(name)
    if (known !== undefined) return known
    const own = targets.find(({ regrips }) => regrips?.[name]), part = own?.regrips?.[name]
    const grip = own && part ? gripFor(own, part, part.place ?? searched(own, part)) : null
    found.set(name, grip)
    return grip
  }
  const now = working.quaternion.clone(), part = working.quaternion.clone()
  const at: HandPoint = { position: [0, 0, 0], quaternion: [0, 0, 0, 1] }
  return {
    gripped({ position, quaternion }) {
      const { regrip } = tool
      const grip = regrip && regrip.share > 0 ? regripOf(regrip.name) : null
      const [x, y, z, w] = quaternion as readonly [number, number, number, number]
      const share = grip ? regrip!.share : 0
      const [a, b, c] = grip?.shift ?? [0, 0, 0]
      const vx = a * share, vy = b * share, vz = c * share
      const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx)
      at.position[0] = position[0]! + vx + w * tx + y * tz - z * ty
      at.position[1] = position[1]! + vy + w * ty + z * tx - x * tz
      at.position[2] = position[2]! + vz + w * tz + x * ty - y * tx
      now.set(x, y, z, w)
      if (grip) now.multiply(part.identity().slerp(grip.turn, share))
      now.toArray(at.quaternion)
      return at
    },
    close(pose) {
      const { regrip } = tool
      const grip = regrip && regrip.share > 0 ? regripOf(regrip.name) : null
      if (!grip) return
      const { share, along: gone } = regrip!, midway = 4 * share * (1 - share)
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i]!, there = grip.from[i]! + (grip.to[i]! - grip.from[i]!) * gone, up = lifted[i]!
        const now = pose[slot]! + (there - pose[slot]!) * share
        const window = grip.way ? across[i] : null
        if (window) {
          pose[slot] = pose[slot]! + (there - pose[slot]!) * Math.min(1, Math.max(0, (share - window[0]) / (window[1] - window[0])))
          continue
        }
        pose[slot] = grip.way && roundGrip[i] ? goneBy(grip.way, i, pose[slot]!, there, share) : grip.slides ? now : Number.isNaN(up) ? now * (1 - LOOSENED * midway) : now + (up - now) * midway
      }
    },
    of: regripOf,
  }
}
