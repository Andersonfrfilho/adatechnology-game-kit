import type { Skeleton } from '../skeleton'
import type { GroundSequenceKey } from './clips'
import { GROUND_POSTURES } from './postures'
import type { GroundPostureId } from './postures'
import { solveGroundKey } from './solve'
import type { GroundKeySpec, Place, SolvedKey } from './solve'
import { ELEMENT_STRIDE, centreInto, partIndex } from './volume'
import type { GroundPart, GroundVolume } from './volume'

/**
 * The cycles of the body on the floor (owner, 2026-12-17: crawl on the hands and knees, crawl on the belly, breathe lying face down). A cycle is a gait of four limbs, each planted on the floor for a share
 * of the cycle (`duty`) while the body goes over it, and swung forward for the rest. Seen from the pelvis (the frame every cycle of the catalogue plays in: it stays in place, the floor goes under it) a planted limb
 * moves back at the speed the body goes, in a straight line, and a swinging one comes forward and a few centimetres off the floor. Every key of the cycle is the pose that puts each planted part on the floor at
 * the place its line gives and each swinging part at the height its swing gives, solved by the inverse kinematics of `solveGroundKey` (`GroundKeySpec.place`) from the key before, so the poses follow one another
 * and the last is the first again; the angles that are not asked for stay near the posture the cycle is made around.
 */
export type CycleLimb = {
  readonly id: string
  /** The parts whose mean centre is the limb's place (what the line is drawn for, and what the tests read). */
  readonly parts: readonly GroundPart[]
  /** The contacts that must touch the floor while the limb is planted (one entry per surface: a flat palm is the palm and the fingers). */
  readonly planted: readonly (readonly GroundPart[])[]
  /** The share of the cycle (0 to 1) at which the limb lands: the contralateral limbs land close together (the hand and the knee across from it), the pairs half a cycle apart. */
  readonly touchdown: number
  /** How high the limb goes in its swing, in metres of hip height. */
  readonly lift: number
  /** How far in front of where the posture has it the limb's stroke is centred, in metres of hip height (a hand ahead of the shoulder at mid-stance still has its wrist in range at the back of the stroke). */
  readonly lead?: number
}

export type CycleGait = {
  readonly id: string
  readonly posture: GroundPostureId
  readonly duration: number
  /** The share of the cycle each limb is planted for. */
  readonly duty: number
  /** The way a planted limb goes back over the floor in one stance, in metres of hip height. */
  readonly stride: number
  readonly limbs: readonly CycleLimb[]
}

/** A hand planted: the palm on the floor (the fingers may lift off it as the wrist runs out of its extension). */
const HAND = (side: 'L' | 'R'): readonly (readonly GroundPart[])[] => [[`hand${side}`]]

const LEAD = 0
const SMOOTH_PASSES = 2
const SMOOTH_PULL = 0.3

/** The crawl on the hands and the knees: the left hand lands with the right knee, then the right hand with the left (the contralateral pairs of a creeping child, a trot), 1.4 s a cycle. */
export const CRAWL_HANDS_KNEES: CycleGait = {
  id: 'crawl_hands_knees',
  posture: 'all_fours',
  duration: 1.4,
  duty: 0.65,
  stride: 0.12,
  limbs: [
    { id: 'handL', parts: ['handL', 'fingersL'], planted: HAND('L'), touchdown: 0, lift: 0.05, lead: LEAD },
    { id: 'kneeR', parts: ['kneeR'], planted: [['kneeR']], touchdown: 0.1, lift: 0.06 },
    { id: 'handR', parts: ['handR', 'fingersR'], planted: HAND('R'), touchdown: 0.5, lift: 0.05, lead: LEAD },
    { id: 'kneeL', parts: ['kneeL'], planted: [['kneeL']], touchdown: 0.6, lift: 0.06 },
  ],
}

/** The commando crawl (leopard crawl) on the belly: the forearm that reaches lands with the knee that is drawn up on the other side, 1.6 s a cycle, the chest a hand's breadth off the floor. */
export const CRAWL_PRONE: CycleGait = {
  id: 'crawl_prone',
  posture: 'crawl_low',
  duration: 1.6,
  duty: 0.6,
  stride: 0.1,
  limbs: [
    { id: 'forearmL', parts: ['forearmL', 'elbowL'], planted: [['forearmL'], ['elbowL'], ['handL']], touchdown: 0, lift: 0.035 },
    { id: 'kneeR', parts: ['kneeR'], planted: [['kneeR']], touchdown: 0.1, lift: 0.045 },
    { id: 'forearmR', parts: ['forearmR', 'elbowR'], planted: [['forearmR'], ['elbowR'], ['handR']], touchdown: 0.5, lift: 0.035 },
    { id: 'kneeL', parts: ['kneeL'], planted: [['kneeL']], touchdown: 0.6, lift: 0.045 },
  ],
}

export const CYCLE_GAITS: readonly CycleGait[] = [CRAWL_HANDS_KNEES, CRAWL_PRONE]

/** Keys per cycle: one every 50 ms (the cycle is then a cubic through them, position and slope continuous across the seam). */
export const CYCLE_KEY_SECONDS = 0.05

/** How far through its own cycle a limb is at `phase` (0 to 1): 0 where it lands. */
const sinceTouchdown = (limb: CycleLimb, phase: number): number => (((phase - limb.touchdown) % 1) + 1) % 1

/** Whether the limb is planted at `phase` (0 to 1, wrapping). */
export const planted = (gait: CycleGait, limb: CycleLimb, phase: number): boolean => sinceTouchdown(limb, phase) < gait.duty

/**
 * Where the limb is along z (metres, in front of its mid-stance place) and how high at `phase`: planted, it goes back by `stride` at the speed of the body; in the swing it comes forward by a cubic Hermite
 * curve that leaves at the speed it was going back at and lands at that speed again (no jerk at either end), a sine squared of height.
 */
export const limbAt = (gait: CycleGait, limb: CycleLimb, stride: number, phase: number): { readonly z: number; readonly height: number } => {
  const tau = sinceTouchdown(limb, phase)
  if (tau < gait.duty) return { z: stride / 2 - (stride * tau) / gait.duty, height: 0 }
  const q = (tau - gait.duty) / (1 - gait.duty)
  // the speed of the plant, per unit of q (the swing is 1 - duty of a cycle)
  const m = (-stride / gait.duty) * (1 - gait.duty)
  const q2 = q * q
  const q3 = q2 * q
  const z = (2 * q3 - 3 * q2 + 1) * (-stride / 2) + (q3 - 2 * q2 + q) * m + (-2 * q3 + 3 * q2) * (stride / 2) + (q3 - q2) * m
  return { z, height: Math.sin(Math.PI * q) ** 2 }
}

const P = new Float64Array(3)

/** The mean centre (x, z) of the elements of `parts` of a posed body, relative to the pelvis joint. */
const centreOf = (volume: GroundVolume, posed: SolvedKey['posed'], parts: readonly GroundPart[]): [number, number] => {
  const wanted = parts.map(partIndex)
  const pelvis = volume.skeleton.index.get('pelvis')!
  let x = 0
  let z = 0
  let n = 0
  for (let e = 0; e < volume.count; e++) {
    if (!wanted.includes(volume.elements[e * ELEMENT_STRIDE + 13]!)) continue
    centreInto(volume, posed, e, P, 0)
    x += P[0]!
    z += P[2]!
    n++
  }
  return [x / n - posed.position[pelvis * 3]!, z / n - posed.position[pelvis * 3 + 2]!]
}

/** The mean centre of the elements of `parts` (x, z over the floor, not relative to anything): what the cycle's tests read. */
export const limbCentreOf = (volume: GroundVolume, posed: SolvedKey['posed'], parts: readonly GroundPart[], out: Float64Array): void => {
  const wanted = parts.map(partIndex)
  let x = 0
  let z = 0
  let n = 0
  for (let e = 0; e < volume.count; e++) {
    if (!wanted.includes(volume.elements[e * ELEMENT_STRIDE + 13]!)) continue
    centreInto(volume, posed, e, P, 0)
    x += P[0]!
    z += P[2]!
    n++
  }
  out[0] = x / n
  out[2] = z / n
}

/** The free angles of a posture by the names the solver takes, sided ones (the two sides of a cycle move apart), and the bounds the same way. */
const sidedOf = (skeleton: Skeleton, names: readonly string[]): string[] =>
  names.filter((name) => !name.startsWith('root.')).flatMap((name) => {
    const [joint, axis] = name.split('.') as [string, string]
    return skeleton.index.has(joint) ? [name] : [`${joint}L.${axis}`, `${joint}R.${axis}`]
  })
const sidedBounds = (skeleton: Skeleton, bounds: Readonly<Record<string, readonly [number, number]>>): Record<string, readonly [number, number]> => {
  const out: Record<string, readonly [number, number]> = {}
  for (const [name, range] of Object.entries(bounds)) for (const sided of sidedOf(skeleton, [name])) out[sided] = range
  return out
}

/**
 * The keys of a cycle for one body: the posture it is made around is solved by the ground's own solver (`base`, the grounded pose and its angles), then every key at its phase from there. The last key is
 * the first. `base` is a solved key of `gait.posture`.
 */
export function cycleKeysOf(skeleton: Skeleton, volume: GroundVolume, gait: CycleGait, base: SolvedKey & { readonly variant: number }): GroundSequenceKey[] {
  const hip = skeleton.measures.hipHeight
  const stride = gait.stride * hip
  const baseSpec = GROUND_POSTURES[gait.posture](skeleton.measures)[base.variant]!
  // the angles that move to keep the contacts: the arms' and legs' planes and the spine, not the rotations about the limbs' own axes (they only trade with each other and make the pose jitter)
  const loose = ['shoulder.internalRotation', 'forearm.pronation', 'wrist.radialDeviation']
  // a crawl turns the trunk with the strokes (the left hand back while the right goes forward): the pelvis' lateral flexion is a turn about the vertical axis when it lies horizontal, its twist a roll
  const turning = ['toes.extension', 'pelvis.lateralFlexion', 'pelvis.twist', 'lumbar.lateralFlexion', 'thoracic.lateralFlexion', 'thoracic.twist', 'hip.internalRotation']
  const free = sidedOf(skeleton, [...(baseSpec.free ?? []).filter((name) => !loose.includes(name)), ...turning])
  // the turning angles stay small (a crawl sways, it does not twist round), the hip does not splay past what it was made around, and a wrist keeps its extension
  const bounds = sidedBounds(skeleton, {
    ...(baseSpec.bounds ?? {}),
    'wrist.flexion': [-62, 20],
    'pelvis.lateralFlexion': [-20, 20],
    'pelvis.twist': [-10, 10],
    'lumbar.lateralFlexion': [-10, 10],
    'thoracic.lateralFlexion': [-12, 12],
    'thoracic.twist': [-15, 15],
    'hip.internalRotation': [-15, 15],
    'hip.abduction': [-5, 32],
    'hip.flexion': [20, 115],
    // the arm does not cross the chest further than the shoulder's range allows with the arm raised (the shoulder's flexion and abduction share one range)
    'shoulder.abduction': [-18, 90],
  })
  // where each limb sits at mid-stance: where the posture has it, from the pelvis
  const middle = gait.limbs.map((limb) => centreOf(volume, base.posed, limb.parts))
  const count = Math.round(gait.duration / CYCLE_KEY_SECONDS)
  const specs: { touch: (readonly GroundPart[])[]; place: Place[] }[] = []
  for (let i = 0; i < count; i++) {
    const phase = i / count
    const touch: (readonly GroundPart[])[] = []
    const place: Place[] = []
    gait.limbs.forEach((limb, k) => {
      const at = limbAt(gait, limb, stride, phase)
      const [x, z] = middle[k]!
      if (planted(gait, limb, phase)) touch.push(...limb.planted)
      place.push({ parts: limb.parts, x, z: z + (limb.lead ?? 0) * hip + at.z, ...(at.height > 0 ? { height: at.height * limb.lift * hip } : {}) })
    })
    specs.push({ touch, place })
  }
  // pass 0 solves every key from the one before it; the next passes solve each again with its declared angles set to the mean of its neighbours' (the cycle is periodic), so a key that hopped to another
  // branch of the solution (a knee that flexes the other way round) is pulled back to its neighbours' and the angles run smoothly
  let angles: Record<string, number>[] = []
  let solvedKeys: SolvedKey[] = []
  for (let pass = 0; pass <= SMOOTH_PASSES; pass++) {
    const next: SolvedKey[] = []
    let previous: SolvedKey = base
    for (let i = 0; i < count; i++) {
      const declared: Record<string, number> = { ...base.angles }
      // the wrist's deviation is held straight: its range narrows with the extension, and a hand planted flat has no use for it
      declared['wristL.radialDeviation'] = 0
      declared['wristR.radialDeviation'] = 0
      const start: Record<string, number> = {}
      for (const name of free) {
        if (pass > 0) {
          const before = angles[(i + count - 1) % count]![name] ?? 0
          const after = angles[(i + 1) % count]![name] ?? 0
          declared[name] = (before + 2 * (angles[i]![name] ?? 0) + after) / 4
          start[name] = declared[name]!
        } else start[name] = previous.angles[name] ?? base.angles[name] ?? 0
      }
      const spec: GroundKeySpec = { angles: declared, free, bounds, margin: 3, touch: specs[i]!.touch, place: [...(baseSpec.place ?? []), ...specs[i]!.place], start, pull: pass > 0 ? SMOOTH_PULL : 0.01 }
      const solved = solveGroundKey(volume, spec, 120, true)
      next.push(solved)
      previous = solved
    }
    solvedKeys = next
    angles = next.map((k) => k.angles)
  }
  const keys: GroundSequenceKey[] = solvedKeys.map((solved, i) => ({ t: (i * gait.duration) / count, angles: solved.angles, root: [0, solved.root[1], 0], posture: gait.posture, holdUntil: 0, anchor: null, anchorAt: [0, 0], between: false, dynamic: true, ...(i === 0 ? { label: gait.id } : {}) }))
  const first = keys[0]!
  keys.push({ ...first, t: gait.duration })
  return keys
}
