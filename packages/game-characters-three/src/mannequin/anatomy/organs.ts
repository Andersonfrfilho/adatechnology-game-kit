import { ORGAN_MASS_IDS, organMassOf } from '@adatechnology/game-characters'
import type { OrganMassId, skeleton as pure } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../../three'
import type { AnatomyPiece } from './asset-types'
import type { LoadedAnatomy } from './build'
import { buildSkinned } from './muscles'
import type { MusclesBuilt, PlacedPiece } from './muscles'
import { registerGroups } from './register'

/**
 * The organ level (spec 027, niveis-musculos-orgaos.md, PR 3): BodyParts3D's organs of the head, the chest, the abdomen and the pelvis on the body, one mesh for all of them
 * (one draw call), skinned along the spine's levels like the trunk's muscles (muscles.ts), so they go with the trunk as it bends and turns.
 *
 * Placed by the bones' registration (register.ts: the rib cage, the lumbar spine and the pelvis of each body, from its joints and its measures), each organ is then scaled about
 * its centre so its drawn surface holds the body's ICRP 89 reference volume (organMassOf: the mass by sex and age over the tissue's density), times the share of the organ the
 * drawn surface encloses on the BodyParts3D man (the brain's cortex and brain stem, without the white matter inside them). An organ of the other sex is not drawn (the prostate
 * of a woman). The diaphragm, the trachea and the main bronchi, which ICRP does not weigh as they are drawn, keep the bones' registration.
 */

/** The tissues' albedo (sRGB), a drawing choice after photographs of fresh specimens: one colour per organ, read as a vertex colour. */
export const ORGAN_COLORS: Readonly<Record<string, number>> = {
  brain: 0xd6b4aa,
  heart: 0x8e2f2a,
  lungs: 0xd79a94,
  trachea: 0xd9c5b5,
  bronchi: 0xd9c5b5,
  oesophagus: 0xb5675c,
  diaphragm: 0x9c4a3c,
  liver: 0x6b2a22,
  stomach: 0xc98a7a,
  spleen: 0x5f2535,
  pancreas: 0xd6ae88,
  kidneys: 0x7b3329,
  smallIntestine: 0xdb9f8a,
  largeIntestine: 0xc48f76,
  bladder: 0xdcb6a6,
  prostate: 0xb7826c,
}

/**
 * Breathing, ready and not animated (`setBreath`, 0 at the end of a quiet breath out): at a full quiet breath in the diaphragm's dome goes down by its excursion and the lungs'
 * bases with it, the share of the move falling to nothing at their apices. Boussuges A, Gole Y, Blanc P (2009), Diaphragmatic motion studied by M-mode ultrasonography: methods,
 * reproducibility, and normal values, Chest 135(2):391-400, doi:10.1378/chest.08-1541, PMID 19017880. Its abstract gives, for quiet breathing, only the lower limit of normal
 * ("close to 0.9 cm for women and 1 cm for men"); the mean is in the full text, which was not opened, so the breath stays at that floor (the 1.8 and 1.6 cm the abstract also
 * gives are the floor of a voluntary sniff, not of a quiet breath).
 */
const EXCURSION = { male: 0.01, female: 0.009 } as const

const isOrganMass = (organ: string): organ is OrganMassId => (ORGAN_MASS_IDS as readonly string[]).includes(organ)

/** The signed volume a piece's rest triangles enclose (cubic metres) and the sum of its points (for the organ's centre). */
const volumeOf = ({ rest, triangles }: PlacedPiece): number => {
  let sum = 0
  for (let k = 0; k < triangles.length; k += 3) {
    const a = triangles[k]! * 3
    const b = triangles[k + 1]! * 3
    const c = triangles[k + 2]! * 3
    const ax = rest[a]!
    const ay = rest[a + 1]!
    const az = rest[a + 2]!
    const bx = rest[b]!
    const by = rest[b + 1]!
    const bz = rest[b + 2]!
    const cx = rest[c]!
    const cy = rest[c + 1]!
    const cz = rest[c + 2]!
    sum += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)
  }
  return sum / 6
}

export const buildOrgans = (THREE: Three, skeleton: pure.Skeleton, root: THREE_NS.Object3D, material: THREE_NS.Material, loaded: LoadedAnatomy): MusclesBuilt => {
  const { asset } = loaded
  const { sex, age } = skeleton.measures
  const color = new THREE.Color()
  const colors = new Map<string, readonly [number, number, number]>()
  const colorOf = (piece: AnatomyPiece): readonly [number, number, number] => {
    const organ = piece.organ ?? piece.id
    let found = colors.get(organ)
    if (!found) {
      color.setHex(ORGAN_COLORS[organ] ?? 0xc89080)
      found = [color.r, color.g, color.b]
      colors.set(organ, found)
    }
    return found
  }
  /** Each organ's pieces scaled together about their centre to the body's reference volume. */
  const adjust = (placed: readonly PlacedPiece[]): void => {
    const byOrgan = new Map<string, PlacedPiece[]>()
    for (const p of placed) {
      const organ = p.piece.organ
      if (!organ) continue
      byOrgan.set(organ, [...(byOrgan.get(organ) ?? []), p])
    }
    for (const [organ, pieces] of byOrgan) {
      const source = asset.organs?.[organ]
      const reference = source && isOrganMass(organ) ? organMassOf(organ, sex, age) : null
      if (!source || !reference) continue
      const drawn = pieces.reduce((sum, p) => sum + volumeOf(p), 0)
      const scale = Math.cbrt((reference.volume * (source.drawnVolume / source.sourceVolume)) / drawn)
      let cx = 0
      let cy = 0
      let cz = 0
      let n = 0
      for (const { rest } of pieces) {
        for (let i = 0; i < rest.length; i += 3) {
          cx += rest[i]!
          cy += rest[i + 1]!
          cz += rest[i + 2]!
          n++
        }
      }
      cx /= n
      cy /= n
      cz /= n
      for (const { rest } of pieces) {
        for (let i = 0; i < rest.length; i += 3) {
          rest[i] = cx + (rest[i]! - cx) * scale
          rest[i + 1] = cy + (rest[i + 1]! - cy) * scale
          rest[i + 2] = cz + (rest[i + 2]! - cz) * scale
        }
      }
    }
  }
  /** The diaphragm and the lungs at a full breath: the dome down by the excursion (none at the crura, its lowest), a lung's base with it (none at its apex). */
  const breathOf = ({ piece, rest }: PlacedPiece): Float32Array | undefined => {
    if (piece.organ !== 'diaphragm' && piece.organ !== 'lungs') return undefined
    let low = Infinity
    let high = -Infinity
    for (let i = 1; i < rest.length; i += 3) {
      low = Math.min(low, rest[i]!)
      high = Math.max(high, rest[i]!)
    }
    const offsets = new Float32Array(rest.length)
    // the dome goes down, its crura on the lumbar spine stay; a lung stretches down from its apex
    for (let i = 1; i < rest.length; i += 3) offsets[i] = (-EXCURSION[sex] * (piece.organ === 'diaphragm' ? rest[i]! - low : high - rest[i]!)) / (high - low)
    return offsets
  }
  return buildSkinned(THREE, skeleton, root, material, loaded, {
    layer: 'organ',
    maps: registerGroups(skeleton, asset),
    include: (piece) => !piece.organ || !isOrganMass(piece.organ) || organMassOf(piece.organ, sex, age) !== null,
    adjust,
    colorOf,
    breathOf,
  })
}
