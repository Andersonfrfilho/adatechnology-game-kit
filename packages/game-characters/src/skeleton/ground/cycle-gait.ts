import type { GroundPostureId } from './posture-id'
import type { GroundPart } from './volume'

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
