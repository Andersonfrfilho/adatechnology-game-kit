import type * as THREE_NS from 'three'

type Three = typeof THREE_NS
type Rect = readonly [x0: number, z0: number, x1: number, z1: number]

/** A kerb stone's height over the road, metres (the gutter lies beside it, flush with the road). */
export const KERB_HEIGHT = 0.12
/** The kerb's width, metres. */
export const KERB_WIDTH = 0.15
const KERB_COLOR = 0x9a9a96

export type KerbParams = {
  /** Straight stretches of kerb along a road's edge: each rect is the stone's footprint. */
  readonly kerbs: readonly Rect[]
  /** Planting beds (canteiros): the lawn's rect; four kerb stones are laid round each, outside it. */
  readonly beds: readonly Rect[]
  readonly height?: number
}

export type DrawnKerbs = {
  /** The kerb along the road. */
  readonly kerb: THREE_NS.Object3D
  /** The stones round the planting beds. */
  readonly beds: THREE_NS.Object3D
  dispose(): void
}

/**
 * The kerb of a street and the stones round its planting beds, as boxes of one shared material, standing on the ground at the road's level. A bed's lawn is the ground's own zone (the terrain);
 * these are the stones that hold it. Each stone is one mesh: the street is a few dozen of them.
 */
export function drawKerbs(THREE: Three, { kerbs, beds, height = KERB_HEIGHT }: KerbParams): DrawnKerbs {
  const material = new THREE.MeshStandardMaterial({ color: KERB_COLOR, roughness: 0.9 })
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
  const t = KERB_WIDTH * 0.66
  const round = beds.flatMap(([x0, z0, x1, z1]): Rect[] => [[x0 - t, z0 - t, x1 + t, z0], [x0 - t, z1, x1 + t, z1 + t], [x0 - t, z0, x0, z1], [x1, z0, x1 + t, z1]])
  return {
    kerb: stones(kerbs, 'street:kerb'),
    beds: stones(round, 'street:beds'),
    dispose() {
      for (const geometry of geometries) geometry.dispose()
      material.dispose()
    },
  }
}
