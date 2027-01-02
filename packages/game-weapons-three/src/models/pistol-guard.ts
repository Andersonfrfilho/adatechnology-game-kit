import type * as THREE_NS from 'three'
import { sharedGeometry } from './geometry-cache'
import type { ModelKit } from './kit'

type Point = readonly [number, number]
/** The front of a trigger guard: a half round, a soft corner, a square one or a square one hollowed for the support finger (`recurve`). */
export type GuardShape = 'round' | 'soft' | 'square' | 'recurve'

/** Thickness of the guard's band and its breadth across the pistol, metres. */
const BAND = 0.004
const BREADTH = 0.0095
const BEVEL = 0.0007
/** Straight pieces a rounded corner is drawn with. */
const CORNER_PIECES = 6

/** The front of each shape from the foot up, as (forward of the guard's front, share of the way up from the bar to the frame), and how round its corners are, metres. */
const FRONTS: Readonly<Record<GuardShape, { readonly points: readonly Point[]; readonly radius: number }>> = {
  round: { points: [[0, 0], [0.001, 1]], radius: 0.021 },
  soft: { points: [[0, 0], [0.001, 1]], radius: 0.012 },
  square: { points: [[0.001, 0], [-0.001, 1]], radius: 0.005 },
  recurve: { points: [[0.003, 0], [-0.003, 0.5], [0.003, 1]], radius: 0.006 },
}

/** The line through `points` with its inner corners rounded. */
const rounded = (points: readonly Point[], radius: number): Point[] => {
  const out: Point[] = [points[0]!]
  for (let i = 1; i < points.length - 1; i++) {
    const [before, corner, after] = [points[i - 1]!, points[i]!, points[i + 1]!]
    const toBefore = Math.hypot(before[0] - corner[0], before[1] - corner[1])
    const toAfter = Math.hypot(after[0] - corner[0], after[1] - corner[1])
    const reach = Math.min(radius, toBefore * 0.48, toAfter * 0.8)
    const from: Point = [corner[0] + ((before[0] - corner[0]) / toBefore) * reach, corner[1] + ((before[1] - corner[1]) / toBefore) * reach]
    const to: Point = [corner[0] + ((after[0] - corner[0]) / toAfter) * reach, corner[1] + ((after[1] - corner[1]) / toAfter) * reach]
    for (let k = 0; k <= CORNER_PIECES; k++) {
      const t = k / CORNER_PIECES
      const u = 1 - t
      out.push([u * u * from[0] + 2 * u * t * corner[0] + t * t * to[0], u * u * from[1] + 2 * u * t * corner[1] + t * t * to[1]])
    }
  }
  out.push(points[points.length - 1]!)
  return out
}

/** A band of `thickness` along a line, `breadth` across the pistol, one solid; its straight pieces are its `userData.solids`, so nothing takes the hole it goes round as filled. */
const band = (kit: ModelKit, line: readonly Point[], thickness: number, breadth: number): THREE_NS.BufferGeometry =>
  sharedGeometry(kit, `band:${thickness},${breadth}:${line.join(';')}`, () => drawBand(kit, line, thickness, breadth))

const drawBand = (kit: ModelKit, line: readonly Point[], thickness: number, breadth: number): THREE_NS.BufferGeometry => {
  const { THREE } = kit
  const half = thickness / 2 - BEVEL
  const side = (sign: 1 | -1): THREE_NS.Vector2[] => line.map(([x, y], i) => {
    const a = line[Math.max(0, i - 1)]!
    const b = line[Math.min(line.length - 1, i + 1)]!
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    return new THREE.Vector2(x - (sign * half * (b[1] - a[1])) / length, y + (sign * half * (b[0] - a[0])) / length)
  })
  const shape = new THREE.Shape([...side(1), ...side(-1).reverse()])
  const depth = breadth - BEVEL * 2
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 1 })
  geometry.translate(0, 0, -depth / 2)
  geometry.userData.solids = line.slice(1).map(([x, y], i) => {
    const [px, py] = line[i]!
    const angle = Math.atan2(y - py, x - px) / 2
    return { center: [(x + px) / 2, (y + py) / 2, 0], half: [Math.hypot(x - px, y - py) / 2, thickness / 2, breadth / 2], rotation: [0, 0, Math.sin(angle), Math.cos(angle)] }
  })
  return geometry
}

/** A band along `line` (its middle, metres) `thickness` thick and `breadth` across the pistol: a guard or a trigger traced from a photo. */
export const buildBand = (kit: ModelKit, parent: THREE_NS.Object3D, line: readonly Point[], thickness: number, breadth: number, material: THREE_NS.Material): THREE_NS.Mesh => addBand(kit, parent, band(kit, line, thickness, breadth), material)

const addBand = (kit: ModelKit, parent: THREE_NS.Object3D, geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material): THREE_NS.Mesh => {
  const mesh = new kit.THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.userData.solids = geometry.userData.solids
  parent.add(mesh)
  return mesh
}

/** The trigger guard in one piece: out of the grip's front strap (`strapAt`, its x at a height), under the trigger and up into the frame. `bar` is the height of its foot, `frame` one inside the frame. */
export const buildTriggerGuard = (kit: ModelKit, parent: THREE_NS.Object3D, material: THREE_NS.Material, options: { readonly shape: GuardShape; readonly strapAt: (y: number) => number; readonly front: number; readonly bar: number; readonly frame: number }): THREE_NS.Mesh => {
  const { shape, strapAt, front, bar, frame } = options
  const { points, radius } = FRONTS[shape]
  const line: Point[] = [[strapAt(bar) - BAND, bar], ...points.map(([ahead, up]): Point => [front + ahead, bar + (frame - bar) * up])]
  return addBand(kit, parent, band(kit, rounded(line, radius), BAND, BREADTH), material)
}

/** The curve of a trigger from its root in the frame to its tip, metres from its middle: hollow to the front, where the finger lies. */
const TRIGGER_LINE: readonly Point[] = [[-0.0005, 0.013], [-0.0022, 0.007], [-0.003, 0.001], [-0.0022, -0.005], [0.0004, -0.0105]]
const TRIGGER_THICKNESS = 0.0036
const TRIGGER_BREADTH = 0.0075
/** A curved trigger, its middle at (`x`, `y`). */
export const buildCurvedTrigger = (kit: ModelKit, parent: THREE_NS.Object3D, material: THREE_NS.Material, x: number, y: number): THREE_NS.Mesh => {
  const mesh = addBand(kit, parent, band(kit, TRIGGER_LINE, TRIGGER_THICKNESS, TRIGGER_BREADTH), material)
  mesh.position.set(x, y, 0)
  return mesh
}

/** A long gun's guard as one round loop under the receiver: half its length, its depth from inside the receiver, how square it is, its band, and the web at its rear the cross-bolt safety goes through; metres. */
const LOOP = { half: 0.034, depth: 0.0275, into: 0.002, square: 0.72, thickness: 0.0036, breadth: 0.0096, pieces: 16, web: { length: 0.013, height: 0.014, breadth: 0.0084 } } as const
/** The web at the rear of a long gun's guard. */
const buildGuardWeb = (kit: ModelKit, parent: THREE_NS.Object3D, material: THREE_NS.Material, x: number, y: number): void => {
  const { web } = LOOP
  kit.box(parent, web.length, web.height, web.breadth, material, x - LOOP.half + web.length / 2, y + LOOP.into / 2 - web.height / 2, 0)
}

/** A round trigger guard hung under a receiver whose underside is at `y`, its middle at `x`; both its ends go into the receiver. */
export const buildLoopGuard = (kit: ModelKit, parent: THREE_NS.Object3D, material: THREE_NS.Material, x: number, y: number): THREE_NS.Mesh => {
  const line = Array.from({ length: LOOP.pieces + 1 }, (_, i): Point => {
    const turn = Math.PI * (1 + i / LOOP.pieces), across = Math.cos(turn), down = Math.min(0, Math.sin(turn))
    return [Math.sign(across) * Math.abs(across) ** LOOP.square * LOOP.half, LOOP.into - Math.abs(down) ** LOOP.square * LOOP.depth]
  })
  buildGuardWeb(kit, parent, material, x, y)
  const guard = addBand(kit, parent, band(kit, line, LOOP.thickness, LOOP.breadth), material)
  guard.position.set(x, y, 0)
  return guard
}

/** A guard whose front slopes down to a flat bar and whose rear goes up behind the trigger, from its middle and from the underside of the receiver; the same web at its rear; metres. */
const ANGULAR = { line: [[-0.032, 0.002], [-0.03, -0.014], [-0.018, -0.0285], [0.017, -0.0285], [0.04, 0.002]], radius: 0.008 } as const
/** The angular trigger guard of a CBC pump (its owner's manual, p. 6) under a receiver whose underside is at `y`, the middle of the round one it takes the place of at `x`. */
export const buildAngularGuard = (kit: ModelKit, parent: THREE_NS.Object3D, material: THREE_NS.Material, x: number, y: number): THREE_NS.Mesh => {
  buildGuardWeb(kit, parent, material, x, y)
  const guard = addBand(kit, parent, band(kit, rounded(ANGULAR.line, ANGULAR.radius), LOOP.thickness, LOOP.breadth), material)
  guard.position.set(x, y, 0)
  return guard
}
