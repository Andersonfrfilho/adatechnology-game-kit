/**
 * Whether the player's hands lift a piece off the floor (`liftCheckFor` of game-player): its mass, from its materials, against the strength, held as far from the body as
 * its size makes it. A sofa is pushed or dragged; a gas bottle goes up. The size is the piece's box in its own space, unrotated.
 */
import type * as THREE_NS from 'three'
import { CARRY_HANDLE_TAG, HOLD_PART_TAG } from '@adatechnology/game-contracts'
import type { DestructibleSpec } from '@adatechnology/game-contracts'
import { gripSectionsOf, liftCheckFor } from '@adatechnology/game-player'
import type { GripSection, LiftVerdict } from '@adatechnology/game-player'

type Measured = { readonly objectId: string; readonly root: THREE_NS.Object3D; readonly mass: number }

/** The hands' verdict on a piece: game-player's, or `pinned` when the piece alone would go up but what rests on it (`loadOf`) makes it too heavy. */
export type PieceLiftVerdict = LiftVerdict | 'pinned'

/** The weight resting on a piece now, kg (`DestructionRenderer.loadOn`). */
export type LoadOf = (objectId: string) => number

/** A bar a hand holds a piece by: its middle and the way it runs, in the piece's own frame. */
export type PieceBar = { readonly center: [number, number, number]; readonly direction: [number, number, number] }

export interface PieceLift {
  /** Centre (into `centre`, from the root) and unrotated size (into `size`) of the piece's box in its own space, to hold it by its middle or cylindrical side. */
  measure(piece: Measured, centre: THREE_NS.Vector3, size: THREE_NS.Vector3): void
  /**
   * The middle of the piece's carry handle (the part its model flags with `CARRY_HANDLE_TAG`: a bucket's bail) from the piece's middle `centre` (as `measure` gives it), in the
   * piece's own frame; null when it has none.
   */
  handle(piece: Measured, centre: THREE_NS.Vector3): [number, number, number] | null
  /**
   * The bar a hand holds the piece by: the part its model flags with `tag` (`CARRY_HANDLE_TAG`, `HOLD_PART_TAG`), its middle from the piece's middle `centre` and the way it runs in the piece's own frame (a unit vector, its longest side); null when there is none.
   */
  bar(piece: Measured, centre: THREE_NS.Vector3, tag: string): PieceBar | null
  /**
   * The verdict of the hands on the piece, with the weight that rests on it: taking a chair from under a wardrobe takes the wardrobe too. The same rule for a piece off the
   * floor, a part taken off a piece of furniture and what comes out of one: its width and its reach lever count as well as its weight.
   */
  verdict(piece: Measured): PieceLiftVerdict
  /**
   * The tips of the piece as drawn (game-player `UseTips`): for each way along its own axes (+x, -x, +y, -y, +z, -z), the middle of the points of its model at that far side, from
   * its middle `centre` in its own frame, unrotated: a wedge's thin edge, a bottle's cap, a box's face.
   */
  tips(piece: Measured, centre: THREE_NS.Vector3): Array<[number, number, number]>
  /** What a fist closes on across the middle of each of the piece's own axes (`gripSectionsOf` of game-player), from its middle `centre`, unrotated: a broom's handle, not its head. */
  sections(piece: Measured, centre: THREE_NS.Vector3): Array<GripSection | null>
  /** What a hand holds the piece by, from its middle `centre`: its carry handle (`CARRY_HANDLE_TAG`), else the part flagged `HOLD_PART_TAG`, and the `sections` a fist closes on. */
  holds(piece: Measured, centre: THREE_NS.Vector3): { readonly handle: PieceBar | null; readonly part: PieceBar | null; readonly sections: Array<GripSection | null> }
  /** The size the last `verdict` measured. */
  readonly size: readonly [number, number, number]
  /** The kilograms the last `verdict` found resting on the piece. */
  readonly load: number
}

/** The way a bar runs, a unit vector in the piece's frame: the longest side of its own box, turned as the part is (a handle set at 45 degrees runs along the diagonal). */
const runsAlong = (part: THREE_NS.Object3D, extent: THREE_NS.Vector3): [number, number, number] => {
  const geometry = (part as THREE_NS.Mesh).geometry as THREE_NS.BufferGeometry | undefined
  geometry?.computeBoundingBox()
  const own = geometry?.boundingBox ? geometry.boundingBox.getSize(extent.clone()) : extent
  const axis = own.y > own.x && own.y >= own.z ? 1 : own.z > own.x ? 2 : 0
  const elements = part.matrixWorld.elements
  const column = [elements[axis * 4]!, elements[axis * 4 + 1]!, elements[axis * 4 + 2]!]
  const length = Math.hypot(column[0]!, column[1]!, column[2]!) || 1
  return [column[0]! / length, column[1]! / length, column[2]! / length]
}

/**
 * Turns the root back to its own frame to measure the piece there; the matrices are composed here, not left to `matrixAutoUpdate`: the root of a piece asleep has its matrix frozen
 * (`DestructionRenderer`), and turning it back did not move it (a broom lying asleep measured as the box it lay in, and was held flat).
 */
const unturn = (root: THREE_NS.Object3D): THREE_NS.Quaternion => {
  const saved = root.quaternion.clone()
  root.quaternion.identity()
  root.updateMatrix()
  root.updateMatrixWorld(true)
  return saved
}
/** Puts back the turn `unturn` took off, its matrices with it. */
const turnBack = (root: THREE_NS.Object3D, saved: THREE_NS.Quaternion): void => {
  root.quaternion.copy(saved)
  root.updateMatrix()
  root.updateMatrixWorld(true)
}

export function createPieceLift(THREE: typeof THREE_NS, maxKg: number, loadOf: LoadOf = () => 0): PieceLift {
  const centre = new THREE.Vector3()
  const size = new THREE.Vector3()
  let load = 0
  const measure: PieceLift['measure'] = (piece, into, sized) => {
    const saved = unturn(piece.root)
    const box = new THREE.Box3().setFromObject(piece.root)
    box.getCenter(into).sub(piece.root.position)
    box.getSize(sized)
    turnBack(piece.root, saved)
  }
  const bar: PieceLift['bar'] = (piece, middle, tag) => {
    let part: THREE_NS.Object3D | null = null
    piece.root.traverse((node) => {
      if (!part && node.userData[tag] === true) part = node
    })
    if (!part) return null
    const saved = unturn(piece.root)
    const box = new THREE.Box3().setFromObject(part)
    const at = box.getCenter(new THREE.Vector3()).sub(piece.root.position).sub(middle)
    const direction = runsAlong(part, box.getSize(new THREE.Vector3()))
    turnBack(piece.root, saved)
    return { center: [at.x, at.y, at.z], direction }
  }
  /** How far (m) under a side's farthest point the points still count as that tip. */
  const TIP_DEPTH = 0.005
  const tips: PieceLift['tips'] = (piece, middle) => {
    const saved = unturn(piece.root)
    const points: THREE_NS.Vector3[] = []
    piece.root.traverse((node) => {
      const position = (node as THREE_NS.Mesh).isMesh ? (node as THREE_NS.Mesh).geometry.getAttribute('position') : undefined
      if (!position) return
      for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld).sub(piece.root.position).sub(middle))
    })
    turnBack(piece.root, saved)
    return [0, 1, 2].flatMap((axis) =>
      [1, -1].map((way): [number, number, number] => {
        const far = Math.max(...points.map((point) => point.getComponent(axis) * way))
        const at = points.filter((point) => point.getComponent(axis) * way >= far - TIP_DEPTH)
        const sum = at.reduce((total, point) => total.add(point), new THREE.Vector3())
        return at.length > 0 ? [sum.x / at.length, sum.y / at.length, sum.z / at.length] : [0, 0, 0]
      }),
    )
  }
  const sections: PieceLift['sections'] = (piece, middle) => {
    const saved = unturn(piece.root)
    const corners: number[] = []
    const corner = new THREE.Vector3()
    piece.root.traverse((node) => {
      const mesh = node as THREE_NS.Mesh
      const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
      if (!position) return
      const index = mesh.geometry.getIndex()
      const count = index ? index.count : position.count
      for (let i = 0; i < count; i++) {
        corner.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld).sub(piece.root.position).sub(middle)
        corners.push(corner.x, corner.y, corner.z)
      }
    })
    turnBack(piece.root, saved)
    return gripSectionsOf(corners)
  }
  const handle: PieceLift['handle'] = (piece, middle) => bar(piece, middle, CARRY_HANDLE_TAG)?.center ?? null
  return {
    measure,
    tips,
    sections,
    handle,
    bar,
    holds(piece, middle) {
      const handleBar = bar(piece, middle, CARRY_HANDLE_TAG)
      return { handle: handleBar, part: handleBar ? null : bar(piece, middle, HOLD_PART_TAG), sections: sections(piece, middle) }
    },
    verdict(piece) {
      load = loadOf(piece.objectId)
      measure(piece, centre, size)
      const alone = liftCheckFor({ massKg: piece.mass, size: [size.x, size.y, size.z] }, { maxKg }).verdict
      if (alone !== 'ok' || load === 0) return alone
      return liftCheckFor({ massKg: piece.mass + load, size: [size.x, size.y, size.z] }, { maxKg }).verdict === 'ok' ? 'ok' : 'pinned'
    },
    get size() {
      return [size.x, size.y, size.z] as const
    },
    get load() {
      return load
    },
  }
}

/** Density of a material nobody knows (kg/m³): a drawn thing of unknown stuff weighs its volume at this. */
export const UNKNOWN_DENSITY_KG_PER_M3 = 500

/** The mass of an object from its parts: each part's own mass, or its volume times the density of its material (`UNKNOWN_DENSITY_KG_PER_M3` for one unknown) times how full it is. */
export function specMassOf(spec: Pick<DestructibleSpec, 'parts'>, densityOf: (material: string) => number | undefined): number {
  let mass = 0
  for (const part of spec.parts) {
    const s = part.shape
    const volume = s.kind === 'box' ? s.size[0] * s.size[1] * s.size[2] : s.kind === 'cylinder' ? Math.PI * s.radius * s.radius * s.height : (4 / 3) * Math.PI * s.radius ** 3
    mass += part.mass ?? volume * (densityOf(part.material) ?? UNKNOWN_DENSITY_KG_PER_M3) * (part.fill ?? 1)
  }
  return mass
}

type LivePart = { readonly status: string; readonly mass: number; readonly material: string }

/** The mass of what is left of an object: its parts but the broken, melted and burnt ones. */
export const liveMassOf = (parts: readonly LivePart[]): number =>
  parts.reduce((mass, part) => (part.status === 'broken' || part.status === 'melted' || part.status === 'ashes' ? mass : mass + part.mass), 0)

/** The material of the heaviest part still whole (what an object drags and sounds as), or undefined with none. */
export function heaviestMaterialOf(parts: readonly LivePart[]): string | undefined {
  let best: LivePart | undefined
  for (const part of parts) if (part.status !== 'broken' && (!best || part.mass > best.mass)) best = part
  return best?.material
}
