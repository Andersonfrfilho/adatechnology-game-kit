import type * as THREE_NS from 'three'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { planTrees, validateTrees } from '@adatechnology/game-urban/networks'
import type { PlacedTree, TreeSite, TreeSpecies, TreeViolation } from '@adatechnology/game-urban/networks'

type Three = typeof THREE_NS
type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

/** The vegetation kit as the street reads it (`game-vegetation` with its three.js half, and `game-vegetation-species`): lent by the host. */
export type StreetVegetation = {
  readonly vegetation: {
    readonly buildLot: (placements: unknown[], resolve: (id: string) => unknown, options: Record<string, unknown>) => unknown
    readonly createLotObject: (THREE: unknown, lot: unknown) => THREE_NS.Object3D
  }
  readonly species: { readonly toSpec: (id: string) => unknown; readonly getSpecies: (id: string) => { readonly params: Readonly<Record<string, unknown>> } | undefined }
}

export type StreetTreesParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  readonly beds: readonly Rect[]
  /** What the trees must live with: the poles, luminaires, fixtures, conductors, buried pipes, driveways and the ends of the bays. */
  readonly site: TreeSite
  /** The species to choose from, by id of `game-vegetation-species`: tall shade trees for the open sky, small ones for under the wires. */
  readonly speciesIds: readonly string[]
  readonly kit: StreetVegetation
  readonly seed: number | string
}

export type StreetTrees = {
  readonly placed: readonly PlacedTree[]
  /** The beds that have no tree: none fits there. */
  readonly bare: readonly number[]
  readonly site: TreeSite
  /** What the rules say of the trees planted (none broken). */
  readonly violations: readonly TreeViolation[]
  readonly root?: THREE_NS.Object3D
  /** The merged plants as the vegetation kit built them (`buildLot`), what `root` draws: a host that stands the trees in its world takes them from here. */
  readonly lot?: unknown
  dispose(): void
}

/** The trees of a street's planting beds: positions and species picked to satisfy the rules of the poles and the networks (`planTrees`), drawn by the vegetation kit. */
export function createStreetTrees({ THREE, scene, beds, site, speciesIds, kit, seed }: StreetTreesParams): StreetTrees {
  const species: TreeSpecies[] = speciesIds.flatMap((id): TreeSpecies[] => {
    const params = kit.species.getSpecies(id)?.params
    if (!params) return []
    return [{ id, height: Number(params.height), crownRadius: Number(params.crownRadius ?? 2), trunkRadius: Number(params.trunkRadius ?? 0.2) }]
  })
  const { trees: placed, bare } = planTrees({ beds, species, site, seed })
  let root: THREE_NS.Object3D | undefined
  let lot: unknown
  if (placed.length > 0) {
    const placements = placed.map((tree, index) => ({ species: tree.species.id, x: tree.at[0], z: tree.at[1], ry: index, scale: 1, seed: index + 1 }))
    lot = kit.vegetation.buildLot(placements, (id) => kit.species.toSpec(id), { seed: 'street-trees', quality: 'game' })
    root = kit.vegetation.createLotObject(THREE, lot)
    root.name = 'street:trees'
    scene.add(root)
  }
  return { placed, bare, site, violations: validateTrees(placed, site), ...(root ? { root, lot } : {}), dispose: () => (root ? discardObject3D(root) : undefined) }
}
