import { GRAVITY } from './back-hop'
import { createGive, giveWeightAt } from './give'
import type { GiveKey } from './give'
import type { Side } from './joints'
import type { Skeleton } from './skeleton'

/**
 * What a blow to a leg does to a body that stays on its feet (owner, 2026-12-25: "ela não pareceu recebendo o golpe"). On the thigh, the leg gives: both knees bend and the hips come down over feet that
 * stay where they are, more on the side hit (its heel comes up, its hip drops), the trunk bends over that leg, the other arm goes out, and the body comes up by way of a second, smaller give (it limps).
 * On the shin, the leg is swept from under the body the way the blow goes: the foot leaves the floor and comes back to its place, the hips drop over the other leg and both arms go out.
 *
 * A layer over whatever the body plays, a function of the time from the contact alone; each size is what is added to the pose, so `from` lays only what a stretch of time adds. Nothing here is measured but
 * gravity: the sizes of `LEG_BLOW` are CHOSEN to be read at a glance from some metres away.
 */

export type LegBlowPart = 'thigh' | 'shin'
export type LegBlow = {
  readonly part: LegBlowPart
  /** The body's own leg that was hit. */
  readonly side: Side
  /** How much of it shows, 0 to 1 (`legBlowShareOf`). */
  readonly share: number
  /** From who threw it to the body, along the floor, unit, in the body's own frame (x its left, z its front). */
  readonly away: readonly [number, number]
}

type LegBlowSizes = {
  /** How far the hips come down, go off the leg hit and go with the blow, shares of the hip height. */
  readonly drop: number
  readonly aside: number
  readonly along: number
  /** The heel of the leg hit up, degrees. */
  readonly heel: number
  /** How far the foot hit goes with the blow and off the floor, shares of the hip height. */
  readonly swept: number
  readonly lifted: number
  /** Degrees added: `trunk` as they are, `toward` with the head to the side hit, `arms` out on both sides, the arm of the side hit by `near` of it (the hand goes to the place). */
  readonly trunk: Readonly<Record<string, number>>
  readonly toward: Readonly<Record<string, number>>
  readonly arms: Readonly<Record<string, number>>
  readonly near: number
  /** The body and the foot, from the end of the give on (that one takes as long as the hips take to fall `drop`). */
  readonly body: readonly GiveKey[]
  readonly foot: readonly GiveKey[]
}

export const LEG_BLOW: Readonly<Record<LegBlowPart, LegBlowSizes>> = Object.freeze({
  thigh: {
    drop: 0.11,
    aside: 0.02,
    along: 0.025,
    heel: 24,
    swept: 0,
    lifted: 0,
    trunk: { 'lumbar.flexion': 11, 'thoracic.flexion': 10, 'neck.flexion': 4 },
    toward: { 'pelvis.lateralFlexion': 4, 'lumbar.lateralFlexion': 5, 'thoracic.lateralFlexion': 6 },
    arms: { 'shoulder.abduction': 26, 'elbow.flexion': 14 },
    near: 0.3,
    body: [[0.28, 1], [0.58, 0.45], [0.74, 0.6], [1.15, 0]],
    foot: [],
  },
  shin: {
    drop: 0.085,
    aside: 0.05,
    along: 0,
    heel: 20,
    swept: 0.18,
    lifted: 0.065,
    trunk: { 'lumbar.flexion': 10, 'thoracic.flexion': 9, 'neck.flexion': 3 },
    toward: { 'lumbar.lateralFlexion': 4, 'thoracic.lateralFlexion': 4 },
    arms: { 'shoulder.abduction': 32, 'elbow.flexion': 12 },
    near: 0.7,
    body: [[0.26, 1], [0.6, 0.5], [1.05, 0]],
    foot: [[0.2, 1], [0.52, 0]],
  },
})

/** A fist gives this share of a foot's blow, and a body that fights gives this share of what one that never did gives. Chosen. */
export const LEG_BLOW_FIST = 0.4
export const LEG_BLOW_TRAINED = 0.68
export const legBlowShareOf = (blow: { readonly fist: boolean; readonly trained: boolean }): number => (blow.fist ? LEG_BLOW_FIST : 1) * (blow.trained ? LEG_BLOW_TRAINED : 1)
/** How long the reaction to a blow there lasts, seconds. */
export const legBlowSecondsOf = (part: LegBlowPart): number => LEG_BLOW[part].body.at(-1)![0]

/** The least a give takes to be whole, seconds, however small. */
const QUICKEST = 0.12

/** The hand of a body hurt in the thigh goes to its front, half way down, the hand of that side; none goes to a shin (it is out of reach on foot). */
export const legHurtPlaceOf = (skeleton: Skeleton, side: Side): { readonly joint: string; readonly at: readonly [number, number, number]; readonly side: Side } => {
  const { reference: r, index } = skeleton
  const hip = index.get(`hip${side}`)! * 3
  const knee = index.get(`knee${side}`)! * 3
  const { thigh, hand } = skeleton.measures.sections
  const down = 0.42
  return { joint: `hip${side}`, at: [down * (r[knee]! - r[hip]!), down * (r[knee + 1]! - r[hip + 1]!), down * (r[knee + 2]! - r[hip + 2]!) + (thigh.mid.depth + hand.thickness) / 2], side }
}

/** Lays the reaction to a blow to a leg over a pose. Made once per body. */
export type LegBlowLayer = {
  /** `t` seconds after the contact; with `from`, only what the time from it to `t` adds (the pose has the rest). */
  lay(pose: Float64Array, blow: LegBlow, t: number, from?: number): void
}
export const createLegBlowLayer = (skeleton: Skeleton): LegBlowLayer => {
  const height = skeleton.measures.hipHeight
  const give = createGive(skeleton)
  return {
    lay(pose, { part, side, share, away }, t, from = 0) {
      const sizes = LEG_BLOW[part]
      const rise = Math.max(QUICKEST, Math.sqrt((2 * sizes.drop * share * height) / GRAVITY))
      const body = share * (giveWeightAt(sizes.body, rise, t) - giveWeightAt(sizes.body, rise, from))
      // what bends a straight knee goes by the square (it bends as the root of what the hip comes nearer to the foot): the knee itself goes evenly, and the hips fall as a body falls
      const fell = share * (giveWeightAt(sizes.body, rise, t) ** 2 - giveWeightAt(sizes.body, rise, from) ** 2)
      const [foot, was] = [giveWeightAt(sizes.foot, rise, t), giveWeightAt(sizes.foot, rise, from)]
      // (a light blow takes it less far, and nearly as high: it still clears the floor)
      const lifted = Math.cbrt(share) * (foot ** 2 - was ** 2)
      // off the floor before it goes: it does not drag
      const swept = share * (foot ** 3 - was ** 3)
      if (body === 0 && fell === 0 && lifted === 0) return
      const left = side === 'L' ? 1 : -1
      give.begin(pose)
      for (const [name, degrees] of Object.entries(sizes.trunk)) give.add(pose, name, degrees * body)
      for (const [name, degrees] of Object.entries(sizes.toward)) give.add(pose, name, degrees * body * left)
      for (const [name, degrees] of Object.entries(sizes.arms))
        for (const of of ['L', 'R'] as const) give.add(pose, name.replace('.', `${of}.`), degrees * body * (of === side ? sizes.near : 1))
      // the hips go down, off the leg hit and with the blow; the foot hit goes with it, off the floor
      give.foot(side, height * sizes.swept * away[0] * swept, height * sizes.lifted * lifted, height * sizes.swept * away[1] * swept, sizes.heel * fell)
      give.hips(pose, height * (sizes.along * away[0] - sizes.aside * left) * body, height * sizes.along * away[1] * body, height * sizes.drop * fell)
    },
  }
}
