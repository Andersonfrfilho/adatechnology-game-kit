import type { THREE_NS } from '../three'

import { BELT_ABOVE_HIP } from './carry-slots'
import type { Mannequin } from './mannequin'

/**
 * What a mannequin wears to carry a sidearm: a duty belt, a plate carrier and the straps of a limb's holster, each a band laid on the drawn skin of that very body (read by the shot's
 * ray) and stretched over its hollows, as webbing is. Rigid on one joint each.
 */
type Three = typeof THREE_NS
type Point = readonly [number, number]
export type CarryWear = { readonly root: THREE_NS.Mesh | THREE_NS.Group; dispose(): void }

const TRUNK = /pelvis|lumbar|thoracic|hip/
const RAY_FROM = 0.7
const AROUND = 72
const BELT = { height: 0.044, inner: 0.002, outer: 0.0065, color: 0x17181a } as const
/** The plate carrier: how far its plate's top is under the collar bones' joints and how tall it is, metres; the plates' half breadth as an angle about the trunk; the layers off the skin. */
const VEST = { underClavicle: 0.035, tall: 0.29, half: 0.8, plate: [0.008, 0.03], girth: [0.003, 0.0065], girthTall: 0.15, strap: [0.004, 0.012], strapHalf: 0.024, strapAt: 0.082, corner: [0.42, 0.075], webbing: { rows: 4, tall: 0.024, every: 0.05, outer: 0.0318, half: 0.62 }, color: 0x3a3f33, dark: 0x2b2f27 } as const
const STRAP = { height: 0.032, inner: 0.0015, outer: 0.0038 } as const

const heightOf = (root: THREE_NS.Object3D, nodes: ReadonlyMap<string, THREE_NS.Object3D>, joint: string): number => {
  const node = nodes.get(joint)!
  node.updateWorldMatrix(true, false)
  return root.worldToLocal(node.localToWorld(root.position.clone().set(0, 0, 0))).y
}

/** The top and bottom of the plate, metres over the feet of the body at rest. */
export const plateHeights = (root: THREE_NS.Object3D, nodes: ReadonlyMap<string, THREE_NS.Object3D>): { readonly top: number; readonly bottom: number } => {
  const top = heightOf(root, nodes, 'clavicleL') - VEST.underClavicle
  return { top, bottom: top - VEST.tall }
}

/** The convex hull of points on a plane, counterclockwise. */
const hullOf = (points: readonly Point[]): Point[] => {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const turn = (o: Point, p: Point, q: Point): number => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
  const half = (list: readonly Point[]): Point[] => {
    const out: Point[] = []
    for (const point of list) {
      while (out.length > 1 && turn(out[out.length - 2]!, out[out.length - 1]!, point) <= 0) out.pop()
      out.push(point)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

/** How far from `center` a hull's edge is along the angle `a` (from +y of the plane toward +x). */
const hullRadius = (hull: readonly Point[], center: Point, a: number): number => {
  const dx = Math.sin(a), dy = Math.cos(a)
  for (let i = 0; i < hull.length; i++) {
    const p = hull[i]!, q = hull[(i + 1) % hull.length]!
    const ex = q[0] - p[0], ey = q[1] - p[1], px = p[0] - center[0], py = p[1] - center[1]
    const det = ex * dy - ey * dx
    if (Math.abs(det) < 1e-12) continue
    const t = (ex * py - ey * px) / det, s = (dx * py - dy * px) / det
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) return t
  }
  return 0
}

/** A band from the sections of a wall: every section is its four corners in turn. Each side is its own strip, so the edges stay sharp. */
const wallOf = (THREE: Three, sections: readonly (readonly THREE_NS.Vector3[])[], closed: boolean): THREE_NS.BufferGeometry => {
  const position: number[] = []
  const index: number[] = []
  const corners = 4
  for (let side = 0; side < corners; side++) {
    const base = position.length / 3
    for (const section of sections) position.push(...section[side]!.toArray(), ...section[(side + 1) % corners]!.toArray())
    const count = sections.length
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = base + i * 2, b = base + ((i + 1) % count) * 2
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  if (!closed) for (const [section, flip] of [[sections[0]!, true], [sections[sections.length - 1]!, false]] as const) {
    const base = position.length / 3
    for (const corner of section) position.push(...corner.toArray())
    index.push(...(flip ? [base, base + 1, base + 2, base, base + 2, base + 3] : [base, base + 2, base + 1, base, base + 3, base + 2]))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** The outline of the skin about a vertical line at `x`, `z` between two heights, as its hull (x, z). */
const outlineOf = (mannequin: Mannequin, center: Point, heights: readonly number[], on: RegExp): Point[] => {
  const { root, shot } = mannequin
  const points: Point[] = []
  const at = root.position.clone()
  const way = root.position.clone()
  for (const y of heights) for (let i = 0; i < AROUND; i++) {
    const angle = (i / AROUND) * Math.PI * 2
    const dx = Math.sin(angle), dz = Math.cos(angle)
    const origin = root.localToWorld(at.set(center[0] + dx * RAY_FROM, y, center[1] + dz * RAY_FROM)).toArray()
    const hit = shot.ray({ origin, direction: way.set(-dx, 0, -dz).transformDirection(root.matrixWorld).toArray(), maxDistance: RAY_FROM, ignored: (part) => !on.test(part) })
    if (hit) points.push([center[0] + dx * (RAY_FROM - hit.distance), center[1] + dz * (RAY_FROM - hit.distance)])
  }
  return hullOf(points)
}

const span = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1))

export const createCarryWear = (THREE: Three, mannequin: Mannequin): { readonly belt: () => CarryWear; readonly vest: () => CarryWear; readonly strap: (joint: 'hipR' | 'hipL' | 'kneeR' | 'kneeL', below: number) => CarryWear } => {
  const { root, nodes } = mannequin
  root.updateMatrixWorld(true)
  const materials: THREE_NS.Material[] = []
  const cloth = (color: number): THREE_NS.MeshStandardMaterial => {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 })
    materials.push(material)
    return material
  }
  const ringOf = (hull: readonly Point[], center: Point, angles: readonly number[], [inner, outer]: readonly [number, number], [low, high]: readonly [number, number], closed: boolean, cut: (a: number) => number = () => 0): THREE_NS.BufferGeometry =>
    wallOf(THREE, angles.map((a) => {
      const radius = hullRadius(hull, center, a)
      const at = (off: number, y: number): THREE_NS.Vector3 => new THREE.Vector3(center[0] + Math.sin(a) * (radius + off), y, center[1] + Math.cos(a) * (radius + off))
      const edge = high - cut(a)
      return [at(inner, low), at(outer, low), at(outer, edge), at(inner, edge)]
    }), closed)
  /** Hangs pieces built in the root's frame on a joint. */
  const wearOn = (joint: string, name: string, pieces: readonly (readonly [THREE_NS.BufferGeometry, THREE_NS.Material])[]): CarryWear => {
    const group = new THREE.Group()
    group.name = `carry:${name}`
    const node = nodes.get(joint)!
    const toJoint = node.matrixWorld.clone().invert().multiply(root.matrixWorld)
    for (const [geometry, material] of pieces) {
      const mesh = new THREE.Mesh(geometry.applyMatrix4(toJoint), material)
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    node.add(group)
    return {
      root: group,
      dispose() {
        group.removeFromParent()
        for (const [geometry, material] of pieces) {
          geometry.dispose()
          material.dispose()
        }
      },
    }
  }
  const all = span(0, Math.PI * 2 * (1 - 1 / AROUND), AROUND)
  return {
    belt() {
      const middle = heightOf(root, nodes, 'hipL') + BELT_ABOVE_HIP
      const [low, high] = [middle - BELT.height / 2, middle + BELT.height / 2]
      return wearOn('pelvis', 'belt', [[ringOf(outlineOf(mannequin, [0, 0], [low, middle, high], TRUNK), [0, 0], all, [BELT.inner, BELT.outer], [low, high], true), cloth(BELT.color)]])
    },
    vest() {
      const { top, bottom } = plateHeights(root, nodes)
      const chest = outlineOf(mannequin, [0, 0], span(bottom, top, 9), TRUNK)
      const front = span(-VEST.half, VEST.half, 25), back = front.map((a) => a + Math.PI)
      // the upper corners are cut away for the arms
      const cornerCut = (middle: number) => (a: number): number => Math.max(0, (Math.abs(a - middle) - VEST.corner[0]) / (VEST.half - VEST.corner[0])) * VEST.corner[1]
      const main = cloth(VEST.color), dark = cloth(VEST.dark)
      const girthLow = bottom + 0.02
      const pieces: (readonly [THREE_NS.BufferGeometry, THREE_NS.Material])[] = [
        [ringOf(chest, [0, 0], front, VEST.plate, [bottom, top], false, cornerCut(0)), main],
        [ringOf(chest, [0, 0], back, VEST.plate, [bottom, top], false, cornerCut(Math.PI)), main],
        [ringOf(chest, [0, 0], all, VEST.girth, [girthLow, girthLow + VEST.girthTall], true), dark],
      ]
      const { rows, tall, every, outer, half } = VEST.webbing
      for (let row = 0; row < rows; row++) {
        const low = bottom + 0.03 + row * every
        // each starts inside the plate and stands out of it by its own thickness
        for (const middle of [0, Math.PI]) pieces.push([ringOf(chest, [0, 0], span(middle - half, middle + half, 21), [VEST.plate[1] - 0.004, outer], [low, low + tall], false), dark])
      }
      // the straps go from inside the front plate over the shoulders into the back one
      const down = new THREE.Vector3(0, -1, 0).transformDirection(root.matrixWorld).toArray()
      const plateZ = (sign: 1 | -1): number => sign * (hullRadius(chest, [VEST.strapAt + VEST.strapHalf, 0], sign > 0 ? 0 : Math.PI) + VEST.plate[0] + 0.002)
      for (const sign of [1, -1] as const) {
        const over: Point[] = [[plateZ(1), top - 0.02], [plateZ(-1), top - 0.02]]
        for (const z of span(plateZ(-1), plateZ(1), 25)) for (const across of [-VEST.strapHalf, 0, VEST.strapHalf]) {
          const origin = root.localToWorld(new THREE.Vector3(sign * VEST.strapAt + across, top + RAY_FROM, z)).toArray()
          const hit = mannequin.shot.ray({ origin, direction: down, maxDistance: RAY_FROM, ignored: (part) => !/thoracic|clavicle|neck/.test(part) })
          if (hit) over.push([z, top + RAY_FROM - hit.distance])
        }
        const hull = hullOf(over)
        const center: Point = [0, top - 0.02]
        const sections = span(-Math.PI / 2, Math.PI / 2, 33).map((a) => {
          const radius = hullRadius(hull, center, a)
          const at = (off: number, x: number): THREE_NS.Vector3 => new THREE.Vector3(sign * VEST.strapAt + x, center[1] + Math.cos(a) * (radius + off), Math.sin(a) * (radius + off))
          return [at(VEST.strap[0], VEST.strapHalf), at(VEST.strap[1], VEST.strapHalf), at(VEST.strap[1], -VEST.strapHalf), at(VEST.strap[0], -VEST.strapHalf)]
        })
        pieces.push([wallOf(THREE, sections, false), dark])
      }
      return wearOn('thoracic', 'vest', pieces)
    },
    strap(joint, below) {
      const at = root.worldToLocal(nodes.get(joint)!.getWorldPosition(new THREE.Vector3()))
      const center: Point = [at.x, at.z]
      const middle = at.y - below
      const [low, high] = [middle - STRAP.height / 2, middle + STRAP.height / 2]
      const own = joint.slice(-1)
      return wearOn(joint, `strap:${joint}`, [[ringOf(outlineOf(mannequin, center, [low, middle, high], new RegExp(`^(hip|knee)${own}$`)), center, all, [STRAP.inner, STRAP.outer], [low, high], true), cloth(BELT.color)]])
    },
  }
}
