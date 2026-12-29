import type * as THREE_NS from 'three'
import type { ModelKit } from './kit'
import { sidePlate, type Outline } from './side-plate'
import type { ModelParts } from './types'

export type Span = readonly [number, number]

export interface HollowReceiver {
  /** Side silhouette, x from `rear` to `front`, y from `bottom` to `top`. */
  readonly outline: Outline
  readonly rear: number
  readonly front: number
  readonly bottom: number
  readonly top: number
  readonly half: number
  readonly material: THREE_NS.Material
  /** The ejection port cut in the right wall: rear, front, bottom, top. */
  readonly window?: readonly [number, number, number, number]
  /** The opening in the floor (loading port), rear and front. */
  readonly opening: Span
}

/** The thickness of a receiver's walls, and how far its roof and floor lie inside the walls' edges, metres. */
export const WALL = 0.005
const INSET = 0.0003

/** A receiver that is really hollow: two walls (the right one with its window), roof, floor open at the loading port and the two ends. */
export function hollowReceiver(kit: ModelKit, parent: THREE_NS.Object3D, r: HollowReceiver): void {
  const { box, M } = kit
  const inner = (r.half - WALL) * 2
  sidePlate(kit, parent, r.outline, -r.half, -r.half + WALL, r.material)
  sidePlate(kit, parent, r.outline, r.half - WALL, r.half, r.material, r.window)
  const slab = (from: number, to: number, y: number): void => void box(parent, to - from, WALL, inner, r.material, (from + to) / 2, y, 0)
  slab(r.rear, r.front, r.top - WALL / 2 - INSET)
  const floor = r.bottom + WALL / 2 + INSET
  slab(r.rear, r.opening[0], floor)
  slab(r.opening[1], r.front, floor)
  for (const x of [r.rear + WALL / 2 + INSET, r.front - WALL / 2 - INSET]) box(parent, WALL, r.top - r.bottom - WALL * 2, inner, r.material, x, (r.top + r.bottom) / 2, 0)
  if (r.window) {
    const [rear, front, bottom, top] = r.window
    box(parent, front - rear + 0.004, top - bottom + 0.004, 0.0016, M.hole, (rear + front) / 2, (bottom + top) / 2, -0.004)
  }
}

/** The elevator seen in the loading port, hinged at its rear (it turns about z). */
export function cartridgeLifter(kit: ModelKit, parent: THREE_NS.Object3D, parts: ModelParts, opening: Span, y: number): void {
  const pivot = kit.pivot(parent, opening[0] + 0.003, y, 0)
  pivot.name = 'lifter'
  parts.lifter = pivot
  const length = opening[1] - opening[0] - 0.007
  kit.box(pivot, length, 0.0025, 0.022, kit.M.steel, length / 2, 0, 0)
}

/** A cross-bolt safety through the receiver: pushed to the left it is ready to fire and its red band shows there. */
export function crossBolt(kit: ModelKit, parent: THREE_NS.Object3D, parts: ModelParts, x: number, y: number, length: number, mark = kit.M.shell): void {
  const { M, cylinderZ } = kit
  const travel = 0.003
  const button = kit.pivot(parent, x, y, -travel)
  button.name = 'cross-safety'
  parts.safetyButton = { part: button, fire: [x, y, -travel], safe: [x, y, travel] }
  cylinderZ(button, 0.0045, length, M.steel, 0, 0, 0, 12)
  cylinderZ(button, 0.0049, 0.0016, mark, 0, 0, -length / 2 + 0.0017, 12)
}

/** A small control on its own pivot, named for the hands to find. */
export function control(kit: ModelKit, parent: THREE_NS.Object3D, name: string, x: number, y: number, z: number): THREE_NS.Group {
  const pivot = kit.pivot(parent, x, y, z)
  pivot.name = name
  return pivot
}

/** A round hole through a plate, eight sides: at this size nobody counts them. */
export const roundHole = (kit: ModelKit, x: number, y: number, radius: number): THREE_NS.Path =>
  new kit.THREE.Path(Array.from({ length: 8 }, (_, i) => new kit.THREE.Vector2(x + Math.cos((i * Math.PI) / 4) * radius, y - Math.sin((i * Math.PI) / 4) * radius)))

/** Draws with sharp boxes (flat stamped and moulded shapes) and leaves the shared kit as it found it. */
export function sharp<TResult>(kit: ModelKit, draw: () => TResult): TResult {
  const was = kit.roundness
  kit.roundness = 0
  try {
    return draw()
  } finally {
    kit.roundness = was
  }
}
