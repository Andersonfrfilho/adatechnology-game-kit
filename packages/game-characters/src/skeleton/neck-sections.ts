import { ANTHROPOMETRY_REFERENCE } from '../body/anthropometry'
import { monotone } from './monotone'

const { neckSections } = ANTHROPOMETRY_REFERENCE.body
/** The section of the measured neck through the laryngeal prominence, where ANSUR takes the neck circumference (`neckSectionOf`). */
export const NECK_SECTION_STATION = neckSections.station
/** Per direction of the record, the skin's distance as a monotone curve of the section (no overshoot between the sections 0.05 apart, the end values held outside). */
const alongS = neckSections.directions.map((_, k) =>
  monotone(
    neckSections.s,
    neckSections.radius.map((row) => row[k]!),
  ),
)
/** The directions mirrored past straight ahead and straight back, so a curve round the section is smooth across the middle line. */
const around = [...neckSections.directions.slice(1, 4).map((d) => -d).reverse(), ...neckSections.directions, ...neckSections.directions.slice(-4, -1).map((d) => 360 - d).reverse()]
const mirrored = (k: number): number => (k < 3 ? 3 - k : k < 3 + neckSections.directions.length ? k - 3 : 2 * (neckSections.directions.length - 1) - (k - 3))

/**
 * The neck's skin measured on BodyParts3D (`anthropometry.json` body.neckSections) on section `s` (0 the neck's base, from the sternal notch in front to C7 behind; 1 from the
 * menton to the skull-base joint; the section along a direction lies between its front's and its back's height by (1 + cos d) / 2): its distance from the neck's joint line
 * along `degrees` from straight ahead (either side), over the neck station's unit along it, sqrt((sin d x half breadth)^2 + (cos d x half depth)^2). A body multiplies it by its
 * own station's unit, so the trapezius' slope at the base, the sternocleidomastoids in front and the nape behind scale with its neck girth (its build and muscle).
 */
export const neckSectionOf = (s: number): ((degrees: number) => number) => {
  const curve = monotone(
    around,
    around.map((_, k) => alongS[mirrored(k)]!(s)),
  )
  return (degrees) => curve(Math.abs(((((degrees + 180) % 360) + 360) % 360) - 180))
}
