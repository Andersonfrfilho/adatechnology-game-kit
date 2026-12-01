// Pieces → the destruction parts of the object: shape, fill, the object's real mass shared by weight, cage or bricks of the body, cloth over foam.
import type { PartSpec } from '@adatechnology/game-contracts'
import type { ObjectSpec, PartDestruction } from '@adatechnology/game-interactables'

import { centre, round } from './geometry'
import type { Triple } from './geometry'
import { DEFAULT_DENSITY, DENSITY, THICKNESS } from './materials'
import type { AssembledPiece, BodyPiece } from './pieces'

/** Metres above the floor a piece's foot may stand and still be set in the ground, for a type fixed where it is laid (a pole, a mast). */
const GROUND_TOUCH = 0.02
/** Side of the blocks a reinforced concrete piece comes off in (`PartSpec.units`), metres: one bay of its cage, as the house's members. */
const CAGE_UNIT = 0.1
/** Thinnest concrete piece that holds a cage (two covers and a bar): the pole's rings, a liner or a cap are concrete without steel. */
const CAGE_MIN = 0.1
/** Thickness of the cloth over a foam piece of upholstery (m). */
const UPHOLSTERY_COVER = 0.002
const GLASS_HP: Readonly<Record<string, number>> = { glass: 20, tempered_glass: 40 }

/** A part of an assembled object: always a box (the pieces are measured as the boxes round what they draw). */
export type AssembledPart = Omit<PartSpec, 'shape'> & { shape: { kind: 'box'; size: Triple }; tags: string[] }
type Body = Partial<Omit<PartDestruction, 'piece'>>

/** What the piece weighs before the object's real mass is shared out: a hollow shell by the sheet it is made of, a solid by its volume. */
function weightOf(piece: AssembledPiece): number {
  const [dx, dy, dz] = [piece.box[3] - piece.box[0], piece.box[4] - piece.box[1], piece.box[5] - piece.box[2]]
  const thin = THICKNESS[piece.material]
  return (thin ? Math.min(piece.vol, 2 * (dx * dy + dy * dz + dz * dx) * thin) : piece.vol) * (DENSITY[piece.material] ?? DEFAULT_DENSITY)
}

function shapeOf(type: string, piece: AssembledPiece): AssembledPart {
  const size = [0, 1, 2].map((k) => Math.max(0.004, piece.box[k + 3] - piece.box[k]))
  const fill = Math.max(0.03, Math.min(1, piece.vol / (size[0] * size[1] * size[2])))
  return {
    id: piece.id,
    material: piece.material,
    shape: { kind: 'box', size: size.map((v) => round(v)) as Triple },
    position: centre(piece.box).map((v) => round(v)) as Triple,
    fill: round(piece.material === 'foam' || piece.material === 'fabric' ? fill * 0.5 : fill, 3),
    tags: [type, ...(piece.mover && piece.tag.piece ? [piece.tag.piece] : [])],
    ...(piece.solids ? { solids: piece.solids } : {}),
  }
}

/** The body's own steel or bricks on a piece of its material: a concrete column with its cage, masonry in its units. */
function bodyBuildOf(piece: AssembledPiece, body: Body): Partial<PartSpec> {
  if (piece.mover || piece.material !== body.material) return {}
  const side = Math.min(piece.box[3] - piece.box[0], piece.box[4] - piece.box[1], piece.box[5] - piece.box[2])
  const cage = body.reinforcement
  if (cage && side >= CAGE_MIN) {
    return {
      reinforcement: { material: cage.material, spacing: cage.spacing, diameter: cage.diameter },
      units: { size: [CAGE_UNIT, CAGE_UNIT, round(side)], bond: 'stack', mortar: piece.material },
      structure: { role: 'column' },
    }
  }
  const laid = body.units
  return laid ? { units: { size: [laid.size[0], laid.size[1], laid.size[2]], bond: laid.bond, mortar: laid.mortar } } : {}
}

interface PartsParams {
  type: string
  spec: ObjectSpec
  pieces: readonly BodyPiece[]
  all: readonly AssembledPiece[]
  /** The pack's real mass of the object, kg. */
  massKg: number | undefined
  planted: boolean
}

export function partsOf({ type, spec, pieces, all, massKg, planted }: PartsParams): AssembledPart[] {
  const body: Body = spec.destruction ?? {}
  const totalWeight = all.reduce((sum, piece) => sum + weightOf(piece), 0) || 1
  const parts = all.map((piece) => {
    const extra: Partial<PartSpec> = {}
    if (planted && !piece.mover && piece.box[1] <= GROUND_TOUCH) extra.anchored = true
    Object.assign(extra, bodyBuildOf(piece, body))
    const own = piece.mover ? piece.tag : undefined
    if (own?.explodes) extra.explodes = { ...own.explodes }
    if (own?.contains) extra.contains = { ...own.contains }
    // the drawing is solid blocks, so the volume alone would give a fridge of two tonnes: the real mass is shared by weight
    if (massKg) extra.mass = round(Math.max(0.01, (massKg * weightOf(piece)) / totalWeight), 3)
    // upholstery: a foam piece is drawn as its cloth, so the cloth is a cover over the foam: a round makes a hole in it, rounds in one place tear it and bare the foam
    if (!piece.mover && piece.key === 'foam') extra.layers = [{ material: 'fabric', thickness: UPHOLSTERY_COVER, faces: 'all' }]
    const hp = GLASS_HP[piece.material]
    if (hp) extra.hp = hp
    const thin = THICKNESS[piece.material]
    if (thin) extra.thickness = Math.min(thin, Math.max(0.0005, Math.min(piece.box[3] - piece.box[0], piece.box[4] - piece.box[1], piece.box[5] - piece.box[2])))
    return Object.assign(shapeOf(type, piece), extra)
  })
  // the body's `explodes` / `contains` belong to the biggest body piece (the shell of the bottle)
  const shell = pieces.length ? parts.find((p) => p.id === pieces[0].id) : undefined
  if (shell && body.explodes) shell.explodes = { ...body.explodes }
  if (shell && body.contains) shell.contains = { ...body.contains }
  return parts
}
