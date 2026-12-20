import type { Skeleton } from '../skeleton'
import type { GroundSequenceKey } from './sequence-key'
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
  /** Parts that skim the floor with the limb in its swing, at the same height as it (the hand at the end of a forearm that swings, so its fingers do not drag ahead of the forearm): only the height. */
  readonly skim?: readonly GroundPart[]
  /**
   * The planted limb holds its place along the body (z) but not across it: it slides sideways over the floor as it goes back. A splayed leg's knee on the floor goes round the hip on the thigh's arc
   * (its distance from the hip is the thigh's), so a knee held still on the floor could not go back by a stroke: it drags out and in, as a leopard crawler's inner knee does.
   */
  readonly slide?: boolean
  /** Parts held no higher than `height` (hip heights) over the floor through the whole cycle, and clear of it while they are not a contact: the foot of a splayed leg. */
  readonly low?: { readonly parts: readonly GroundPart[]; readonly height: number }
  /**
   * Parts held no higher than `height` (hip heights) through the whole cycle, touching or not: the heel of a splayed leg, so the ankle stays down and the shin lies along the floor (a cap on the foot's
   * lowest point alone let the toes point down to the floor under an ankle 20 cm up, the shin rising 28 degrees).
   */
  readonly flat?: { readonly parts: readonly GroundPart[]; readonly height: number }
  /** A contact made in the last part of the stance only (from `share` of it on): the foot of a leg that pushes from drawn up to nearly straight, its inner border coming down onto the floor behind. */
  readonly late?: { readonly parts: readonly GroundPart[]; readonly share: number }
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
  /** Where the free angles of the gait may go (by base joint for both sides, as the postures name them), on top of the posture's own: what keeps the gait in its own shape (the knees of a creep under the hips, the legs of a leopard crawl splayed and turned out). */
  readonly bounds: Readonly<Record<string, readonly [number, number]>>
  /**
   * How much harder a part's depth under the floor weighs than a contact's gap in the keys (`GroundKeySpec.floor`, default 1). The leopard crawl's six contacts share what they cannot all meet; weighed
   * up, what is left stays above the floor. Not the creep: its palm stops 6 mm short of the floor where the wrist's extension runs out and the forearm's end touches, and weighing that end harder only
   * lifts the palm further.
   */
  readonly floor?: number
}

/** A hand planted: the palm on the floor (the fingers may lift off it as the wrist runs out of its extension). */
const HAND = (side: 'L' | 'R'): readonly (readonly GroundPart[])[] => [[`hand${side}`]]

const LEAD = 0
const SMOOTH_PASSES = 2
const SMOOTH_PULL = 0.15
/** How close a key's contacts must come before its search stops, metres: a fifth of the touch band, so the curve between two keys stays inside the band. */
const WITHIN = 0.002
/** The solver's iterations per key (its polish takes twice as many): the key where a limb lands changes the most at once and needs the longer search. */
const KEY_ITERATIONS = 240

/** The turns of the trunk every crawl shares: it sways with the strokes (a little yaw and roll), it does not twist round. */
const TRUNK_SWAY = {
  'pelvis.lateralFlexion': [-20, 20],
  'pelvis.twist': [-15, 15],
  // the side bends stay inside the cone their joint shares with its flexion at the end of the extension a crawl's back holds (lumbar 14 of 18, thoracic 9 of 12): a key on the cone's edge would
  // leave the curve to the next one outside it
  'lumbar.lateralFlexion': [-8, 8],
  'thoracic.lateralFlexion': [-8, 8],
  'thoracic.twist': [-15, 15],
} as const

/**
 * The crawl on the hands and the knees: the left hand lands with the right knee, then the right hand with the left (the contralateral pairs of a creeping child, a trot), 1.4 s a cycle. A knee swings
 * forward with the thigh near vertical, where its arc round the hip is at its lowest: it only clears the floor by the pelvis rolling over the other knee, so the lift is the 2 to 3 cm a crawler's knee
 * skims the floor by, not more (a higher lift asked a roll past the trunk's sway and left the planted knee 3 cm up).
 */
export const CRAWL_HANDS_KNEES: CycleGait = {
  id: 'crawl_hands_knees',
  posture: 'all_fours',
  duration: 1.4,
  duty: 0.65,
  stride: 0.12,
  limbs: [
    { id: 'handL', parts: ['handL', 'fingersL'], planted: HAND('L'), touchdown: 0, lift: 0.05, lead: LEAD },
    { id: 'kneeR', parts: ['kneeR'], planted: [['kneeR']], touchdown: 0.1, lift: 0.015 },
    { id: 'handR', parts: ['handR', 'fingersR'], planted: HAND('R'), touchdown: 0.5, lift: 0.05, lead: LEAD },
    { id: 'kneeL', parts: ['kneeL'], planted: [['kneeL']], touchdown: 0.6, lift: 0.015 },
  ],
  bounds: {
    ...TRUNK_SWAY,
    'wrist.flexion': [-62, 20],
    'hip.internalRotation': [-15, 15],
    'hip.abduction': [-5, 25],
    'hip.flexion': [20, 115],
    'shoulder.abduction': [-18, 90],
  },
}

/** How far ahead of the posture's knee a leopard crawler's knee stroke is centred, in hip heights: the straighter end of the stroke stays inside the thigh's reach. */
const KNEE_LEAD = -0.03
/** How far behind the posture's forearm the forearm's stroke is centred, in hip heights: the reach lands with the elbow still bent, the forearm turned in toward the face, not at the arm's full length. */
const FOREARM_LEAD = 0
/** The share of a leg's stance after which its foot is down too. */
const LATE = 0.5
/** How high a leopard crawler's foot may go, in hip heights (9 cm on a man): the shin runs along the floor, rising no more than about 15 degrees to the ankle. */
const FOOT_LOW = 0.1
/** How high a leopard crawler's heel may go, in hip heights (6.6 cm on a man): with the knee on the floor, the shin rises no more than about 15 degrees. */
const HEEL_LOW = 0.07
/** How far off the floor a low part that is not a contact stays, metres. */
const CLEAR_LOW = 0.012

/** The inner border of a foot: whichever of its sole's parts is lowest (the foot of a leg turned out lies on its inner edge, the big toe and the arch). */
const FOOT = (side: 'L' | 'R'): readonly GroundPart[] => [`arch${side}`, `ball${side}`, `toes${side}`, `heel${side}`]

/**
 * The leopard crawl (commando crawl) on the belly: the chest and the belly a few centimetres off the floor, the weight on the forearms and on the inner side of the knees and feet. The forearm that
 * reaches lands with the knee that is drawn up on the other side; the forearm pulls back under the chest while that leg pushes from drawn up to near straight behind, the thigh splayed out and turned
 * out (hip abduction and external rotation) so the knee and the shin lie on their inner side, the shin along the floor, never standing up. 1.6 s a cycle, 0.25 hip heights (23 cm on a man) a stroke.
 */
export const CRAWL_PRONE: CycleGait = {
  id: 'crawl_prone',
  posture: 'crawl_low',
  duration: 1.6,
  duty: 0.6,
  stride: 0.2,
  floor: 4,
  limbs: [
    { id: 'forearmL', parts: ['forearmL', 'elbowL'], planted: [['forearmL'], ['elbowL']], touchdown: 0, lift: 0.035, lead: FOREARM_LEAD, skim: ['handL', 'fingersL'] },
    { id: 'kneeR', parts: ['kneeR'], planted: [['kneeR', 'shankR']], touchdown: 0.1, lift: 0.02, lead: KNEE_LEAD, slide: true, late: { parts: FOOT('R'), share: LATE }, low: { parts: FOOT('R'), height: FOOT_LOW }, flat: { parts: ['heelR'], height: HEEL_LOW } },
    { id: 'forearmR', parts: ['forearmR', 'elbowR'], planted: [['forearmR'], ['elbowR']], touchdown: 0.5, lift: 0.035, lead: FOREARM_LEAD, skim: ['handR', 'fingersR'] },
    { id: 'kneeL', parts: ['kneeL'], planted: [['kneeL', 'shankL']], touchdown: 0.6, lift: 0.02, lead: KNEE_LEAD, slide: true, late: { parts: FOOT('L'), share: LATE }, low: { parts: FOOT('L'), height: FOOT_LOW }, flat: { parts: ['heelL'], height: HEEL_LOW } },
  ],
  bounds: {
    ...TRUNK_SWAY,
    // the pelvis rolls off the leg that is drawn up (the hinge of its knee tips toward the vertical, so the shin swings along the floor and not up)
    'pelvis.twist': [-12, 12],
    'wrist.flexion': [-40, 30],
    'hip.internalRotation': [-42, -15],
    'hip.abduction': [18, 37],
    'hip.flexion': [-5, 95],
    'knee.flexion': [5, 115],
    'shoulder.abduction': [-10, 90],
  },
}

export const CYCLE_GAITS: readonly CycleGait[] = [CRAWL_HANDS_KNEES, CRAWL_PRONE]

/** Keys per cycle: one every 50 ms (the cycle is then a cubic through them, position and slope continuous across the seam). */
export const CYCLE_KEY_SECONDS = 0.05

/** How far through its own cycle a limb is at `phase` (0 to 1): 0 where it lands. */
const sinceTouchdown = (limb: CycleLimb, phase: number): number => (((phase - limb.touchdown) % 1) + 1) % 1

/** Whether the limb is planted at `phase` (0 to 1, wrapping). */
export const planted = (gait: CycleGait, limb: CycleLimb, phase: number): boolean => sinceTouchdown(limb, phase) < gait.duty

/** Whether the limb's late contact (`CycleLimb.late`) is down at `phase`. */
export const lateContact = (gait: CycleGait, limb: CycleLimb, phase: number): boolean => limb.late !== undefined && planted(gait, limb, phase) && sinceTouchdown(limb, phase) >= limb.late.share * gait.duty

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
  // the gait's own bounds over the posture's: the trunk sways, it does not twist round, and the limbs keep the gait's shape
  const bounds = sidedBounds(skeleton, { ...(baseSpec.bounds ?? {}), ...gait.bounds })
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
      // the late contact from the key before its share is reached: the curve between that key and the next is already inside the late part of the stance
      const late = limb.late !== undefined && planted(gait, limb, phase) && sinceTouchdown(limb, phase + 1 / count) >= limb.late.share * gait.duty
      if (planted(gait, limb, phase)) touch.push(...limb.planted)
      if (late) touch.push(limb.late!.parts)
      // a sliding limb has no place across the body in its swing either: it leaves from where its stance slid it to
      const across = limb.slide ? {} : { x }
      place.push({ parts: limb.parts, ...across, z: z + (limb.lead ?? 0) * hip + at.z, ...(at.height > 0 ? { height: at.height * limb.lift * hip } : {}) })
      // a low part that is not a contact now stays clear of the floor too: resting on it between two keys it would lift the body off the contacts
      if (limb.low) place.push({ parts: limb.low.parts, below: limb.low.height * hip, ...(late ? {} : { above: CLEAR_LOW }) })
      if (limb.flat) place.push({ parts: limb.flat.parts, below: limb.flat.height * hip })
      if (limb.skim && at.height > 0) place.push({ parts: limb.skim, height: at.height * limb.lift * hip })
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
      const spec: GroundKeySpec = { angles: declared, free, bounds, margin: 3, touch: specs[i]!.touch, place: [...(baseSpec.place ?? []), ...specs[i]!.place], start, pull: pass > 0 ? SMOOTH_PULL : 0.01, within: WITHIN, floor: gait.floor ?? 1 }
      const solved = solveGroundKey(volume, spec, KEY_ITERATIONS, true)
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
