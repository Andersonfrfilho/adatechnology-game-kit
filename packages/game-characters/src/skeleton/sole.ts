import { monotone } from './monotone'
import type { BodyMeasures } from './measures'

/**
 * The foot and the toes as sections (spec 027): the surface the body stands on. One definition for the drawing (the mannequin lofts these rings) and for the floor (`poseSkeleton`
 * keeps their lowest point on or above y = 0), so what is drawn is what stands. The toes joint's hinge pin is part of it (it reaches lower than the toes' rings when the foot tips sideways).
 *
 * A ring lies across the piece's long axis (the joint frame's z): `z` along it, `breadth` across the body (x), `height` up (y), centred at (`cx`, `cy`) in the joint frame.
 * Proportions of the drawing, not anatomy (no opened source gives the foot's sections station by station): the heel is `0.6` of the heel height at its back and reaches the full
 * heel height `0.06` of the foot length in front of it, the instep is `0.42` of the length from the heel; the foot's breadth grows from half at the heel through `0.62` and `0.8` to the
 * full breadth at the ball; the toes take `TOE_BREADTHS` of the foot breadth and `TOE_LENGTHS` of the longest toe, `0.92` of their share wide, `0.95` of the ball's double height
 * high at their root, losing `0.35` of it to the tip.
 */
export type SoleRing = { readonly z: number; readonly breadth: number; readonly height: number; readonly cx: number; readonly cy: number; readonly station?: string }
export type Sole = {
  /** Rings of the foot in the ankle's frame, left side (the right is the mirror in x). */
  readonly foot: readonly SoleRing[]
  /** Rings of each toe in the toes joint's frame, left side, big toe first. */
  readonly toes: readonly (readonly SoleRing[])[]
  /** The toes joint's hinge pin, left side: a cylinder along x in the toes joint's frame, centred `cx` lateral of the joint. */
  readonly pin: { readonly diameter: number; readonly length: number; readonly cx: number }
  /** Height of the ball (the toes joint) above the floor at rest, and the gap the drawing leaves on each side of the toes joint. */
  readonly ballHeight: number
  readonly toeGap: number
}

/** The share of a joint ball's radius the pieces on either side leave open around it (the drawing's joint gap). */
export const JOINT_GAP_OF_RADIUS = 0.5
/** The toes hinge pin's diameter, as a share of twice the ball height, and its length as a share of the foot breadth. */
export const TOE_PIN_OF_BALL = 0.9
export const TOE_PIN_OF_FOOT_BREADTH = 0.9
export const TOE_BREADTHS = [0.3, 0.2, 0.17, 0.15, 0.13] as const
export const TOE_LENGTHS = [1, 0.93, 0.86, 0.78, 0.68] as const
/** Where the samples between the stations of a piece go: `sub` evenly between every two marks (the stations and the ends). */
const samplesBetween = (from: number, to: number, keys: readonly number[], sub: number): number[] => {
  const marks = [from, ...keys.filter((k) => k > from + 1e-9 && k < to - 1e-9), to].sort((a, b) => a - b)
  const out: number[] = []
  for (let i = 0; i < marks.length - 1; i++) {
    for (let s = 0; s <= sub; s++) out.push(marks[i]! + ((marks[i + 1]! - marks[i]!) * s) / (sub + 1))
  }
  out.push(marks[marks.length - 1]!)
  return out
}

/** The sole of a body: `ballZ` and `ballHeight` place the toes joint from the ankle (reference pose), `toeLength` is the longest toe from that joint, `floor` the floor's y in the ankle's frame. */
export const soleOf = (measures: BodyMeasures, at: { readonly ballZ: number; readonly ballHeight: number; readonly toeLength: number; readonly floor: number }, sub = 3): Sole => {
  const f = measures.sections.foot
  const { ballZ, ballHeight, toeLength, floor } = at
  const toeGap = JOINT_GAP_OF_RADIUS * ((TOE_PIN_OF_BALL * 2 * ballHeight) / 2)
  const heelZ = ballZ + toeLength - f.length
  /** How far a foot section of this breadth lies lateral of the ankle: its medial edge reaches in to the medial malleolus at most (`foot.medialReach`), the rest is lateral. */
  const lateralOf = (breadth: number): number => Math.max(0, breadth / 2 - f.medialReach)
  const zEnd = ballZ - toeGap
  const instepZ = heelZ + 0.42 * f.length
  const zs = [heelZ, heelZ + 0.06 * f.length, instepZ, zEnd]
  const heightAt = monotone(zs, [0.6 * f.heelHeight, f.heelHeight, f.instepHeight, 2 * ballHeight])
  const breadthAt = monotone(zs, [0.5 * f.breadth, 0.62 * f.breadth, 0.8 * f.breadth, f.breadth])
  const foot = samplesBetween(heelZ, zEnd, [zs[1]!, instepZ, 0], sub).map((z): SoleRing => {
    const breadth = breadthAt(z)
    const height = heightAt(z)
    return { z, breadth, height, cx: lateralOf(breadth), cy: floor + height / 2, ...(z === zEnd ? { station: 'foot' } : {}) }
  })
  const top = 2 * ballHeight * 0.95
  let cum = 0
  const toes = TOE_BREADTHS.map((share, k) => {
    const width = share * f.breadth
    const x = lateralOf(f.breadth) - (f.breadth / 2 - cum - width / 2)
    cum += width
    const length = toeLength * TOE_LENGTHS[k]!
    const toeHeight = (z: number): number => top * (1 - 0.35 * ((z - toeGap) / (length - toeGap)))
    return [toeGap, toeGap + (length - toeGap) * 0.5, length - 0.25 * width, length].map((z, n): SoleRing => {
      const shrink = n === 3 ? 0.5 : n === 2 ? 0.88 : 1
      const h = toeHeight(z) * shrink
      return { z, breadth: width * 0.92 * shrink, height: h, cx: x, cy: -ballHeight + h / 2, ...(k === 0 && n === 3 ? { station: 'toe' } : {}) }
    })
  })
  return { foot, toes, pin: { diameter: TOE_PIN_OF_BALL * 2 * ballHeight, length: TOE_PIN_OF_FOOT_BREADTH * f.breadth, cx: lateralOf(f.breadth) }, ballHeight, toeGap }
}
