// The crown pieces of a broadleaf tree hang on the wood they grow on (CLAUDE.md §12, "nada quebrado fica no ar"): a mass of leaves goes whole to the crown of the
// branch it sits on (handing each triangle to the nearest branch end cut clumps into slivers held by a branch they did not touch), and a clump borne on a branch
// tip holds that tip (the lumpy crown sat its clumps on the tips, clear of the branch once the tips were scaled right). The trunk keeps its crown (the scenes of the
// Viveiro hold the tree by it).
import { describe, expect, it } from 'vitest'

import { generate, type CrownStyle, type MeshData, type PlantMesh, type PlantPiece } from '../src'

const STYLES: readonly (CrownStyle | undefined)[] = [undefined, 'dome', 'cloud', 'umbrella', 'lumpy', 'sphere', 'sparse_high', 'willow']
/** Styles whose clumps sit on the branch tips (the others lay their clumps out over the crown). */
const TIP_BORNE: readonly CrownStyle[] = ['lumpy', 'sparse_high', 'willow']
const SEEDS = 12
/** Two pieces closer than this (m) touch. */
const TOUCH = 0.01

const treeOf = (crownStyle: CrownStyle | undefined, seed: number): PlantMesh =>
  generate({ archetype: 'broadleaf_tree', height: 9, crownRadius: 3.5, ...(crownStyle ? { crownStyle } : {}) }, { seed })

/** The pieces the triangles of each connected mass of `part` (faces welded where their corners meet) fall in. */
function piecesPerMass(mesh: MeshData, pieces: readonly PlantPiece[]): Set<string>[] {
  const owner = new Map<number, string>()
  for (const piece of pieces) for (let i = piece.indexStart; i < piece.indexStart + piece.indexCount; i += 3) owner.set(i / 3, piece.id)
  const parent = new Map<string, string>()
  const find = (key: string): string => {
    let root = key
    while (parent.get(root) !== root) root = parent.get(root) as string
    parent.set(key, root)
    return root
  }
  const keyOf = (vertex: number): string => [0, 1, 2].map((k) => Math.round((mesh.positions[vertex * 3 + k] as number) * 1e5)).join(',')
  for (let t = 0; t < mesh.triangleCount; t++) {
    const keys = [0, 1, 2].map((k) => keyOf(mesh.indices[t * 3 + k] as number))
    for (const key of keys) if (!parent.has(key)) parent.set(key, key)
    for (const key of keys.slice(1)) parent.set(find(key), find(keys[0] as string))
  }
  const masses = new Map<string, Set<string>>()
  for (let t = 0; t < mesh.triangleCount; t++) {
    const root = find(keyOf(mesh.indices[t * 3] as number))
    const set = masses.get(root) ?? new Set<string>()
    set.add(owner.get(t) ?? '?')
    masses.set(root, set)
  }
  return [...masses.values()]
}

const gap = (a: PlantPiece['bounds'], b: PlantPiece['bounds']): number => Math.max(...[0, 1, 2].map((k) => Math.max(a.min[k]! - b.max[k]!, b.min[k]! - a.max[k]!)))

describe('the crown pieces of a broadleaf tree', () => {
  it.each(STYLES.map((style) => [style ?? 'unstyled', style] as const))('%s: no mass of leaves or flowers is cut between two crowns', (_, style) => {
    const cut: string[] = []
    for (let seed = 1; seed <= SEEDS; seed++) {
      const plant = treeOf(style, seed)
      for (const part of ['foliage', 'flowers'] as const) {
        const mesh = plant.parts[part]
        if (!mesh) continue
        const crowns = plant.pieces.filter((piece) => piece.part === part && piece.kind === 'crown')
        for (const owners of piecesPerMass(mesh, crowns)) if (owners.size > 1) cut.push(`seed ${seed} ${part}: ${[...owners].join(' + ')}`)
      }
    }
    expect(cut).toEqual([])
  })

  it.each(STYLES.map((style) => [style ?? 'unstyled', style] as const))('%s: the trunk keeps its own crown, the clump nearest its top', (_, style) => {
    const bare: number[] = []
    for (let seed = 1; seed <= SEEDS; seed++) if (!treeOf(style, seed).pieces.some((piece) => piece.id === 'crown' && piece.kind === 'crown')) bare.push(seed)
    expect(bare).toEqual([])
  })

  it.each(TIP_BORNE)('%s: every crown touches the wood it hangs from', (style) => {
    const clear: string[] = []
    for (let seed = 1; seed <= SEEDS; seed++) {
      const plant = treeOf(style, seed)
      const byId = new Map(plant.pieces.map((piece) => [piece.id, piece]))
      for (const crown of plant.pieces.filter((piece) => piece.kind === 'crown' && !piece.id.includes(':'))) {
        const wood = crown.parent === undefined ? undefined : byId.get(crown.parent)
        if (wood && gap(crown.bounds, wood.bounds) > TOUCH) clear.push(`seed ${seed}: ${crown.id} ${gap(crown.bounds, wood.bounds).toFixed(3)} m clear of ${wood.id}`)
      }
    }
    expect(clear).toEqual([])
  })
})
