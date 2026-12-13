import { outlineArea } from '@adatechnology/game-contracts'
import type { DestructibleSpec, JointSpec, PartSpec } from '@adatechnology/game-contracts'
import type { PlantMesh, PlantPiece, Vec3 } from './types'
import { resolveMaterialIds, type MaterialIds } from './destruction'

/** One plant of a destructible object, where it stands in the object (a hedge is several plants side by side, joined by their stems). */
export interface PlantSection {
  readonly plant: PlantMesh
  /** Where the plant's origin stands in the object (default the origin). */
  readonly offset?: Vec3
}

export interface PlantDestructibleOptions {
  /** The spec's name (default the plant's species). */
  readonly name?: string
  /** A plant carried loose (a pot set on the floor): no part is fixed to the ground. Default false: the root piece is anchored. */
  readonly movable?: boolean
  /** Destruction material ids by material key, over `DEFAULT_MATERIAL_IDS`. */
  readonly materialIds?: Partial<MaterialIds>
}

/** The id of a part or a joint: lower case, runs of other characters turned into one `_` (`crown:flowers` becomes `crown_flowers`). */
export const plantPartId = (pieceId: string): string => String(pieceId).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

/** The prefix of the parts of section `index` of an object of `count` sections (none for a single plant). */
export const plantSectionPrefix = (index: number, count: number): string => (count > 1 ? `s${index}_` : '')

/** Fraction of the volume of the shape that is solid, by destruction material. */
const FILL: Readonly<Record<string, number>> = { green_wood: 0.5, wood_soft: 0.5, foliage: 0.035, flowers: 0.03, flesh_fruit: 0.8, ceramic: 0.2, soil: 0.7, cactus: 0.5, fabric: 0.3 }
/**
 * Fresh leaves in a cubic metre of a clump of them (kg): a leaf area density of 2 m^2 of leaf per m^3 (the dense end of what is measured through forest canopies, about
 * 0.5 to 2: Lalic & Mihailovic 2004, J. Appl. Meteorol. 43; the clumps are where a crown's leaves are, the gaps between them left out) times 0.2 kg of fresh leaf per
 * m^2 (a dry leaf mass per area near 0.08 kg/m^2, typical of broadleaves in Poorter et al. 2009, New Phytol. 182, with 60% of the fresh leaf water). A crown 2 m across
 * with a leaf area index of 4 carries about 2.5 kg of leaves.
 */
const LEAF_KG_PER_M3 = 0.4
/** Kinds of piece whose straight-tube fit (radius, length, axis) is their shape. */
const TUBE_KINDS: ReadonlySet<string> = new Set(['trunk', 'branch', 'arm', 'stem'])
/** Kinds of piece that stand as the root of a plant fixed where it grows (or hangs). */
const ROOT_KINDS: ReadonlySet<string> = new Set(['trunk', 'pad', 'stem', 'hanger'])

type Mutable<T> = { -readonly [K in keyof T]: T[K] }

interface PieceView {
  readonly piece: PlantPiece
  readonly id: string
  readonly base: string
  readonly sub: string | null
  readonly parent: string | null
  readonly section: number
  /** The plant hangs from a hook (its section has a `hanger` piece). */
  readonly hung: boolean
}

function viewsOf(sections: readonly PlantSection[]): PieceView[] {
  return sections.flatMap((section, index) => {
    const prefix = plantSectionPrefix(index, sections.length)
    const hung = section.plant.pieces.some((piece) => piece.kind === 'hanger')
    return section.plant.pieces.map((piece): PieceView => {
      const bits = String(piece.id).split(':')
      return {
        piece,
        id: prefix + plantPartId(piece.id),
        base: prefix + plantPartId(bits[0] as string),
        sub: bits[1] ?? null,
        parent: piece.parent ? prefix + plantPartId(piece.parent) : null,
        section: index,
        hung,
      }
    })
  })
}

/** The shape and rotation of a piece: its real thickness for a wood piece (2 x radius along its axis), its bounds otherwise. */
function shapeOf(view: PieceView, size: Vec3): { shape: PartSpec['shape']; rotation: Vec3 | null } {
  const { piece } = view
  const round = piece.kind === 'trunk' || piece.kind === 'pot'
  if (view.sub || !((piece.radius ?? 0) > 0) || !((piece.length ?? 0) > 0) || !TUBE_KINDS.has(piece.kind)) {
    return { shape: round ? { kind: 'cylinder', radius: Math.max(size[0], size[2]) / 2, height: size[1] } : { kind: 'box', size }, rotation: null }
  }
  const radius = Math.max(piece.radius as number, 0.01)
  const length = Math.max(piece.length as number, 0.02)
  const shape: PartSpec['shape'] = piece.kind === 'trunk' ? { kind: 'cylinder', radius, height: length } : { kind: 'box', size: [radius * 2, length, radius * 2] }
  const axis = piece.axis
  // the y axis of the shape along the axis of the piece (Euler XYZ: x = atan2(az, ay), z = -asin(ax))
  if (!axis || !(Math.hypot(axis[0], axis[2]) > 0.02) || !(axis[1] > -0.99)) return { shape, rotation: null }
  return { shape, rotation: [Math.atan2(axis[2], axis[1]), 0, -Math.asin(Math.max(-1, Math.min(1, axis[0])))] }
}

const shapeVolume = (shape: PartSpec['shape']): number =>
  shape.kind === 'box' ? shape.size[0] * shape.size[1] * shape.size[2] : shape.kind === 'cylinder' ? Math.PI * shape.radius * shape.radius * shape.height : shape.kind === 'prism' ? outlineArea(shape.outline) * shape.height : (4 / 3) * Math.PI * shape.radius ** 3

function fillOf(view: PieceView, material: string): number {
  if (view.sub === 'spines') return 0.02
  if (view.sub === 'flowers') return 0.01
  const byKind: Readonly<Record<string, number>> = { trunk: 0.8, branch: 0.1, arm: 0.12, pad: 0.3 }
  return byKind[view.piece.kind] ?? FILL[material] ?? 0.5
}

function tagsOf(view: PieceView, material: string): string[] {
  const { kind } = view.piece
  const tags: string[] = []
  if (kind === 'trunk') tags.push('trunk')
  if (kind === 'branch') tags.push('branch')
  if (material === 'foliage' || view.sub === 'foliage') tags.push('leaf')
  if (view.sub === 'flowers') tags.push('flower')
  if (view.sub === 'spines') tags.push('thorns')
  if (kind === 'fruit') tags.push('fruit')
  if (kind === 'arm') tags.push('arm')
  if (kind === 'pad') tags.push('pad')
  if (kind === 'pot') tags.push('pot')
  if (kind === 'soil') tags.push('soil')
  if (kind === 'hanger') tags.push('hanger')
  return tags
}

interface PartParams {
  readonly view: PieceView
  readonly offset: Vec3
  readonly ids: MaterialIds
  readonly potted: boolean
  readonly movable: boolean
}

function partOf({ view, offset, ids, potted, movable }: PartParams): PartSpec {
  const { piece } = view
  // the box of the mesh `createPlantObject` draws for the piece, to the bit: its vertices stored in 32 bits about the pivot, the mesh at the pivot (plus the offset)
  const drawn = (bound: Vec3): Vec3 => [0, 1, 2].map((k) => Math.fround(bound[k]! - piece.pivot[k]!) + (piece.pivot[k]! + offset[k]!)) as Vec3
  const min = drawn(piece.bounds.min)
  const max = drawn(piece.bounds.max)
  const size: Vec3 = [Math.max(max[0] - min[0], 0.02), Math.max(max[1] - min[1], 0.02), Math.max(max[2] - min[2], 0.02)]
  const position: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  const material = ids[piece.material]
  const { shape, rotation } = shapeOf(view, size)
  const part: Mutable<PartSpec> = { id: view.id, material, shape, position, tags: tagsOf(view, material) }
  if (rotation) {
    part.rotation = rotation
    // the root a plant grows from leans from where it grows: its middle is the middle of its centreline, which starts at the soil (not the middle of the box round a bent one,
    // which left the foot of a leaning stem over the soil it stands in)
    if (!view.parent && ROOT_KINDS.has(piece.kind) && piece.base && piece.axis && piece.length) for (let k = 0; k < 3; k++) position[k] = piece.base[k]! + offset[k]! + piece.axis[k]! * (piece.length / 2)
  }
  part.fill = fillOf(view, material)
  // what is drawn as tubes and fruit weighs its own volume of its material (the destruction material's density): the share of the part's shape it fills;
  // leaves weigh what the leaves in their clumps do
  const volume = piece.volume ?? 0
  if (volume > 0 && (piece.part === 'wood' || piece.part === 'fruit')) part.fill = Math.min(1, volume / shapeVolume(shape))
  if (volume > 0 && piece.part === 'foliage' && piece.material === 'foliage') part.mass = volume * LEAF_KG_PER_M3
  if (piece.kind === 'trunk') part.grain = 'y'
  // a terracotta pot breaks in 1 to 3 shots of 9 mm
  if (piece.kind === 'pot') Object.assign(part, { mass: 2.4, hp: 25 })
  if (piece.kind === 'soil') part.mass = 3.2
  if (piece.kind === 'hanger') part.mass = 0.3
  if (potted && piece.kind === 'stem' && !view.sub) part.mass = 0.4
  if (potted && view.sub) part.mass = 0.05
  if (!movable && anchors(view, potted)) part.anchored = true
  return part
}

/** Whether a piece holds its plant where it stands: the root it grows from, or for a plant in a pot the hook it hangs from, else the pot (a plant in a loose pot anchors nothing). */
function anchors(view: PieceView, potted: boolean): boolean {
  const { kind } = view.piece
  if (!potted) return !view.parent && !view.sub && ROOT_KINDS.has(kind)
  if (kind === 'hanger') return true
  return kind === 'pot' && !view.hung
}

/** Two pieces closer than this (m) touch. */
const TOUCH = 0.01
const touching = (a: PieceView, b: PieceView): boolean =>
  [0, 1, 2].every((k) => a.piece.bounds.min[k]! <= b.piece.bounds.max[k]! + TOUCH && b.piece.bounds.min[k]! <= a.piece.bounds.max[k]! + TOUCH)

function jointsOf(views: readonly PieceView[], potted: boolean): JointSpec[] {
  const known = new Set(views.map((view) => view.id))
  const joints: JointSpec[] = []
  const seen = new Set<string>()
  const add = (a: string | null, b: string, kind: JointSpec['kind'], extra?: Partial<JointSpec>): void => {
    if (!a || a === b || !known.has(a) || !known.has(b)) return
    const id = `${a}~${b}`
    if (seen.has(id)) return
    seen.add(id)
    joints.push({ id, a, b, kind, ...extra })
  }
  const byId = new Map(views.map((view) => [view.id, view]))
  const firstOf = (section: number, kind: string): string | null => views.find((view) => view.section === section && view.piece.kind === kind && !view.sub)?.id ?? null
  for (const view of views) {
    const { kind } = view.piece
    // a fruit hangs by its stalk (the stalk is tied into the fruit)
    const hold = kind === 'fruit' && byId.has(`${view.id}_wood`) ? `${view.id}_wood` : view.id
    if (view.sub) add(subHolder(view, byId), view.id, 'tie')
    else if (kind === 'soil') add(view.parent, view.id, 'resting')
    else if (view.parent) add(view.parent, hold, 'stem', kind === 'arm' ? { strength: 60 } : undefined)
    else if (kind === 'fruit') add(firstOf(view.section, 'crown') ?? firstOf(view.section, 'pad') ?? firstOf(view.section, 'stem') ?? firstOf(view.section, 'trunk'), hold, 'stem')
    else if (potted && ROOT_KINDS.has(kind) && kind !== 'hanger') add(firstOf(view.section, 'soil'), view.id, 'tie')
  }
  return joints
}

/** What the leaves, flowers or spines of a piece are tied to: the piece, or for flowers clear of it, its leaves they sit on. */
function subHolder(view: PieceView, byId: ReadonlyMap<string, PieceView>): string {
  const base = byId.get(view.base)
  const leaves = byId.get(`${view.base}_foliage`)
  if (view.sub === 'flowers' && base && leaves && !touching(view, base) && touching(view, leaves)) return leaves.id
  return view.base
}

/**
 * A plant (or plants side by side, a hedge) as a destructible object of the destruction contract: one part per separable piece of `generate()` (the ids of
 * `createPlantObject(..., { separable: true })`, sanitized by `plantPartId`), placed by the piece's bounds, wood pieces by their real thickness along their axis.
 * Joints hold every piece to what it grows from: a branch, an arm or a crown to its parent (`stem`), the leaves, flowers and spines of a piece to it (`tie`), the
 * soil resting in its pot, the plant tied to its soil, a fruit to its crown; neighbouring sections by their stems. The root (trunk, cactus pad, stem, the hanger
 * of a hanging pot) is anchored unless the plant is `movable`.
 */
export function plantDestructibleSpec(plant: PlantMesh | readonly PlantSection[], options: PlantDestructibleOptions = {}): DestructibleSpec {
  const sections: readonly PlantSection[] = Array.isArray(plant) ? plant : [{ plant: plant as PlantMesh }]
  const ids = resolveMaterialIds(options.materialIds)
  const views = viewsOf(sections)
  const pottedOf = sections.map((section) => section.plant.pieces.some((piece) => piece.kind === 'pot'))
  const potted = pottedOf.some(Boolean)
  const parts = views.map((view) => partOf({ view, offset: sections[view.section]?.offset ?? [0, 0, 0], ids, potted, movable: options.movable === true }))
  const joints = jointsOf(views, potted)
  // a hedge: neighbouring sections held by their stems
  const stem = (index: number): string => `${plantSectionPrefix(index, sections.length)}stem`
  const known = new Set(parts.map((part) => part.id))
  for (let index = 0; index + 1 < sections.length; index++) {
    const a = stem(index)
    const b = stem(index + 1)
    if (known.has(a) && known.has(b)) joints.push({ id: `${a}~${b}`, a, b, kind: 'stem' })
  }
  return { name: options.name ?? sections[0]?.plant.species ?? 'plant', parts, joints, tags: ['plant'] }
}
