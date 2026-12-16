import { ANTHROPOMETRY_REFERENCE } from '../body/anthropometry'
import type { BodyMeasures } from './measures'
import { faceLandmarksOf, jawJointOf } from './skeleton'

const { jawLine } = ANTHROPOMETRY_REFERENCE.body
type Point = readonly [number, number, number]

/**
 * The jaw line of this body, in the head joint's frame (the skull base, reference pose; x to the left, y up, z ahead; metres): the mandible's lower border measured on
 * BodyParts3D (`anthropometry.json` body.jawLine, tools/anatomy-asset/src/jaw-line.ts), from the menton round to the gonion and up the ramus behind it (`border`, one side,
 * x >= 0; the other is its mirror), and the gonion, the jaw's angle. Each measured point is put on this body's landmarks: across at half its bigonial breadth (K16, on the
 * skin) at the gonion, up and back between the gnathion (`faceLandmarksOf`, the chin's lowest point) and the jaw's joint (`jawJointOf`, the condyle). The border runs from
 * straight ahead round to the side, its angle about the head joint's vertical growing along it.
 */
export const jawLineOf = (m: BodyMeasures): { readonly gonion: Point; readonly border: readonly Point[] } => {
  const [chinY, chinZ] = faceLandmarksOf(m).gnathion
  const [, condyleY, condyleZ] = jawJointOf(m)
  const half = m.sections.head.face.mandibular / 2
  const place = ([across, up, back]: readonly number[]): Point => [across! * half, chinY + up! * (condyleY - chinY), chinZ - back! * (chinZ - condyleZ)]
  return { gonion: place(jawLine.gonion), border: jawLine.border.map(place) }
}
