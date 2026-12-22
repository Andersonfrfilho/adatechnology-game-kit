import { STREET_SECTION_RULES } from '@adatechnology/game-urban'
import type * as THREE_NS from 'three'

type Three = typeof THREE_NS
type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

/** A kerb stone's height over the road, metres (the gutter lies beside it): the street section's (`game-urban`). */
export const KERB_HEIGHT = STREET_SECTION_RULES.kerbHeight
/** The kerb's width, metres. */
export const KERB_WIDTH = STREET_SECTION_RULES.kerbWidth
const KERB_COLOR = 0x9a9a96
const GUTTER_COLOR = 0xa9a8a2
/** The gutter lies on the road this much higher at the kerb (rule 13: a detail lifts at least 2 mm over the surface it lies on, so no face shares the road's plane). */
const GUTTER_LIFT = 0.002

/** A gutter (sarjeta): the footprint of the strip along the road's edge, and the edge of it the kerb stands at (`z0` the smaller z, `z1` the larger). */
export type GutterRun = { readonly rect: Rect; readonly kerbAt: 'z0' | 'z1' }

export type KerbParams = {
  /** Straight stretches of kerb along a road's edge: each rect is the stone's footprint. */
  readonly kerbs: readonly Rect[]
  /** Planting beds (canteiros): the lawn's rect; four kerb stones are laid round each, outside it. */
  readonly beds: readonly Rect[]
  readonly height?: number
  /**
   * The lowered kerbs (guia rebaixada) of the vehicle gates: the stone's footprint across the opening (`Driveway.kerb` of game-urban), lowered to the road across it and tapering to the full kerb over `flare`
   * metres outside each side. The run of full stones leaves the gap `x0 - flare` to `x1 + flare` (`kerbRunsOf`), the lowered stones fill it.
   */
  readonly lowered?: readonly { readonly rect: Rect; readonly flare?: number }[]
  /** The gutters: a concrete strip along the road's edge at the kerb's foot, falling toward the kerb. It runs on across the opening of a lowered kerb. */
  readonly gutters?: readonly GutterRun[]
}

export type DrawnKerbs = {
  /** The kerb along the road. */
  readonly kerb: THREE_NS.Object3D
  /** The stones round the planting beds. */
  readonly beds: THREE_NS.Object3D
  /** The gutters beside the kerb. */
  readonly gutter: THREE_NS.Object3D
  dispose(): void
}

/**
 * The kerb of a street and the stones round its planting beds, as boxes of one shared material, standing on the ground at the road's level. A bed's lawn is the ground's own zone (the terrain);
 * these are the stones that hold it (none on the side a bed lies against a kerb: the kerb is its border). Each stone is one mesh: the street is a few dozen of them.
 */
export function drawKerbs(THREE: Three, { kerbs, beds, height = KERB_HEIGHT, lowered = [], gutters = [] }: KerbParams): DrawnKerbs {
  const material = new THREE.MeshStandardMaterial({ color: KERB_COLOR, roughness: 0.9 })
  const gutterMaterial = new THREE.MeshStandardMaterial({ color: GUTTER_COLOR, roughness: 0.95 })
  const geometries: THREE_NS.BufferGeometry[] = []
  const stones = (rects: readonly Rect[], name: string): THREE_NS.Object3D => {
    const group = new THREE.Group()
    group.name = name
    for (const rect of rects) {
      const geometry = new THREE.BoxGeometry(rect[2] - rect[0], height, rect[3] - rect[1])
      geometries.push(geometry)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set((rect[0] + rect[2]) / 2, height / 2, (rect[1] + rect[3]) / 2)
      mesh.receiveShadow = true
      group.add(mesh)
    }
    return group
  }
  /** A box on the ground with its top and bottom faces set per corner (`top(u, v)` and `bottom` in metres, u along x and v along z in 0..1): a wedge or a taper. Faces own their vertices, so each keeps its normal. */
  const shaped = (rect: Rect, bottom: number, top: (u: number, v: number) => number): THREE_NS.Mesh => {
    const [x0, z0, x1, z1] = rect
    const geometry = new THREE.BoxGeometry(x1 - x0, 1, z1 - z0)
    geometry.translate((x1 - x0) / 2, 0.5, (z1 - z0) / 2)
    const at = geometry.getAttribute('position')
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) > 0.5 ? top(at.getX(i) / (x1 - x0), at.getZ(i) / (z1 - z0)) : bottom)
    geometry.computeVertexNormals()
    geometries.push(geometry)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x0, 0, z0)
    mesh.receiveShadow = true
    return mesh
  }
  const loweredStones: THREE_NS.Mesh[] = []
  const lowStone = STREET_SECTION_RULES.loweredReveal
  for (const { rect, flare = STREET_SECTION_RULES.flare } of lowered) {
    const [x0, z0, x1, z1] = rect
    const flat = shaped(rect, 0, () => lowStone)
    const left = shaped([x0 - flare, z0, x0, z1], 0, (u) => lowStone + (height - lowStone) * (1 - u))
    const right = shaped([x1, z0, x1 + flare, z1], 0, (u) => lowStone + (height - lowStone) * u)
    loweredStones.push(flat, left, right)
  }
  const gutterStrips = new THREE.Group()
  gutterStrips.name = 'street:gutter'
  const { thickness, crossFall } = STREET_SECTION_RULES.gutter
  for (const { rect, kerbAt } of gutters) {
    const depth = rect[3] - rect[1]
    const mesh = shaped(rect, GUTTER_LIFT - thickness, (_u, v) => GUTTER_LIFT + crossFall * depth * (kerbAt === 'z0' ? v : 1 - v))
    mesh.material = gutterMaterial
    gutterStrips.add(mesh)
  }
  const t = KERB_WIDTH * 0.66
  // a bed against the kerb has the kerb for its border: its own stone there would lie inside it, its faces in the kerb's planes
  const inside = (stone: Rect, kerbRect: Rect): boolean => stone[0] >= kerbRect[0] - 1e-6 && stone[1] >= kerbRect[1] - 1e-6 && stone[2] <= kerbRect[2] + 1e-6 && stone[3] <= kerbRect[3] + 1e-6
  const round = beds.flatMap(([x0, z0, x1, z1]): Rect[] => [[x0 - t, z0 - t, x1 + t, z0], [x0 - t, z1, x1 + t, z1 + t], [x0 - t, z0, x0, z1], [x1, z0, x1 + t, z1]]).filter((stone) => !kerbs.some((kerbRect) => inside(stone, kerbRect)))
  const kerb = stones(kerbs, 'street:kerb')
  if (loweredStones.length > 0) kerb.add(...loweredStones)
  return {
    kerb,
    beds: stones(round, 'street:beds'),
    gutter: gutterStrips,
    dispose() {
      for (const geometry of geometries) geometry.dispose()
      material.dispose()
      gutterMaterial.dispose()
    },
  }
}
