import type { THREE_NS } from '../three'

import { BELT_ABOVE_HIP } from './belt-line'
import type { Mannequin } from './mannequin'

/**
 * What a mannequin wears to carry a sidearm: a duty belt, a plate carrier and the straps of a limb's holster, each a band laid on the drawn skin of that very body (read by the shot's
 * ray) and stretched over its hollows, as webbing is. Rigid on one joint each.
 */
type Three = typeof THREE_NS
type Point = readonly [number, number]
/** Where a sling leaves the body on each side, in the frame of the joint `joint`: the middle of its breadth and the way across it. */
export type SlingEnd = { readonly at: THREE_NS.Vector3; readonly across: THREE_NS.Vector3 }
export type SlingWear = CarryWear & { readonly joint: string; readonly ends: { readonly R: SlingEnd; readonly L: SlingEnd }; /** How far ahead (z of that frame) a strap lies on the chest and the belly at `x`, `y`; -Infinity off them. */ readonly frontAt: (x: number, y: number) => number }
export type CarryWear = { readonly root: THREE_NS.Mesh | THREE_NS.Group; dispose(): void }

const TRUNK = /pelvis|lumbar|thoracic|hip/
const RAY_FROM = 0.7
const AROUND = 72
const BELT = { height: 0.044, inner: 0.002, outer: 0.0065, color: 0x17181a } as const
/** The plate carrier: how far its plate's top is under the collar bones' joints and how tall it is, metres; the plates' half breadth as an angle about the trunk; the layers off the skin. */
const VEST = { underClavicle: 0.035, tall: 0.29, half: 0.8, plate: [0.008, 0.03], girth: [0.003, 0.0065], girthTall: 0.15, strap: [0.004, 0.012], strapHalf: 0.024, strapAt: 0.082, corner: [0.42, 0.075], webbing: { rows: 4, tall: 0.024, every: 0.05, outer: 0.0318, half: 0.62 }, color: 0x3a3f33, dark: 0x2b2f27 } as const
/**
 * A sling over the shoulders, metres: half its breadth; its layers off the skin (`overVest` more over a vest's straps); where it leaves the body, radians from straight ahead; how high over the
 * joint of the neck its middle runs `before` the collar bones, at the `side` and `behind`; the heights the skin is read at.
 */
const SLING = { half: 0.015, layers: [0.003, 0.0055], overVest: 0.012, front: 0.75, before: -0.055, side: -0.044, behind: -0.07, low: -0.12, high: 0.035, rows: 14, color: 0x17191b, chest: { wide: 0.2, high: 0.02, low: -0.5, step: 0.02 } } as const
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

/** A pass of rays of its own (`MannequinShot.ray`): the body stands still while a piece is cut on it, so its matrices are brought up once a piece. Under zero: no frame has that one. */
let passes = 0
const stillPass = (): number => --passes

/** The outline of the skin about a vertical line at `x`, `z` between two heights, as its hull (x, z). */
const outlineOf = (mannequin: Mannequin, center: Point, heights: readonly number[], on: RegExp): Point[] => {
  const { root, shot } = mannequin
  const points: Point[] = []
  const at = root.position.clone()
  const way = root.position.clone()
  const pass = stillPass()
  for (const y of heights) for (let i = 0; i < AROUND; i++) {
    const angle = (i / AROUND) * Math.PI * 2
    const dx = Math.sin(angle), dz = Math.cos(angle)
    const origin = root.localToWorld(at.set(center[0] + dx * RAY_FROM, y, center[1] + dz * RAY_FROM)).toArray()
    const hit = shot.ray({ origin, direction: way.set(-dx, 0, -dz).transformDirection(root.matrixWorld).toArray(), maxDistance: RAY_FROM, pass, ignored: (part) => !on.test(part) })
    if (hit) points.push([center[0] + dx * (RAY_FROM - hit.distance), center[1] + dz * (RAY_FROM - hit.distance)])
  }
  return hullOf(points)
}

const span = (from: number, to: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1))

export const createCarryWear = (THREE: Three, mannequin: Mannequin): { readonly belt: () => CarryWear; readonly vest: () => CarryWear; readonly strap: (joint: 'hipR' | 'hipL' | 'kneeR' | 'kneeL', below: number) => CarryWear; readonly sling: (overVest: boolean) => SlingWear } => {
  const { root, nodes } = mannequin
  root.updateMatrixWorld(true)
  const materials: THREE_NS.Material[] = []
  /** What the rays of the sling read of the body as it was built, most of its cost: the skin round the neck, and the chest without a vest and over one. */
  let slingSkin: readonly (readonly Point[])[] | null = null
  const slingChest = new Map<boolean, Float32Array>()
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
  /** Cuts a piece with the body shown: the rays pass through what is hidden, and the view of the body's own eyes hides the whole of it. */
  const cutShown = <TArgs extends readonly unknown[], TWear>(cut: (...args: TArgs) => TWear) => (...args: TArgs): TWear => {
    const wasShown = root.visible
    root.visible = true
    try {
      return cut(...args)
    } finally {
      root.visible = wasShown
    }
  }
  const wears = {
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
      const pass = stillPass()
      const plateZ = (sign: 1 | -1): number => sign * (hullRadius(chest, [VEST.strapAt + VEST.strapHalf, 0], sign > 0 ? 0 : Math.PI) + VEST.plate[0] + 0.002)
      for (const sign of [1, -1] as const) {
        const over: Point[] = [[plateZ(1), top - 0.02], [plateZ(-1), top - 0.02]]
        for (const z of span(plateZ(-1), plateZ(1), 25)) for (const across of [-VEST.strapHalf, 0, VEST.strapHalf]) {
          const origin = root.localToWorld(new THREE.Vector3(sign * VEST.strapAt + across, top + RAY_FROM, z)).toArray()
          const hit = mannequin.shot.ray({ origin, direction: down, maxDistance: RAY_FROM, pass, ignored: (part) => !/thoracic|clavicle|neck/.test(part) })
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
    // from before one collar bone, over the shoulders and behind the neck, to the other
    sling(overVest) {
      const pass = stillPass()
      const joint = 'thoracic'
      const at = root.worldToLocal(nodes.get('neck')!.getWorldPosition(new THREE.Vector3()))
      const center: Point = [at.x, at.z]
      const heights = span(SLING.low, SLING.high, SLING.rows)
      const angles = span(SLING.front, Math.PI * 2 - SLING.front, 45)
      const off = overVest ? SLING.overVest : 0
      const [low, high] = SLING.layers
      // the skin from under the strap to over it: how far out it is at each height
      slingSkin ??= angles.map((a) => {
        const [dx, dz] = [Math.sin(a), Math.cos(a)]
        const direction = new THREE.Vector3(-dx, 0, -dz).transformDirection(root.matrixWorld).toArray()
        return heights.flatMap((y): Point[] => {
          const origin = root.localToWorld(new THREE.Vector3(center[0] + dx * RAY_FROM, at.y + y, center[1] + dz * RAY_FROM)).toArray()
          const hit = mannequin.shot.ray({ origin, direction, maxDistance: RAY_FROM, pass, ignored: (part) => !/thoracic|clavicle|neck|shoulder/.test(part) })
          return hit ? [[RAY_FROM - hit.distance, y]] : []
        })
      })
      const skins = slingSkin
      const sections = angles.map((a, i) => {
        const [dx, dz] = [Math.sin(a), Math.cos(a)]
        const skin = skins[i]!
        const turned = Math.abs(a - Math.PI) / (Math.PI / 2)
        const middle = turned < 1 ? SLING.behind + (SLING.side - SLING.behind) * turned : SLING.side + (SLING.before - SLING.side) * Math.min(1, (turned - 1) / (1 - SLING.front / (Math.PI / 2)))
        const above = Math.max(1, skin.findIndex(([, y]) => y >= middle))
        const share = (middle - skin[above - 1]![1]) / (skin[above]![1] - skin[above - 1]![1])
        const on: Point = [skin[above - 1]![0] + (skin[above]![0] - skin[above - 1]![0]) * share, middle]
        /** The point of the skin half a breadth up (1) or down (-1) from the middle. */
        const edgeOf = (way: 1 | -1): Point => {
          let left: number = SLING.half, from = on
          for (let i = way > 0 ? above : above - 1; i >= 0 && i < skin.length; i += way) {
            const to = skin[i]!, far = Math.hypot(to[0] - from[0], to[1] - from[1])
            if (far >= left) return [from[0] + ((to[0] - from[0]) * left) / far, from[1] + ((to[1] - from[1]) * left) / far]
            left -= far
            from = to
          }
          return from
        }
        const [under, over] = [edgeOf(-1), edgeOf(1)]
        const [ur, uy] = [over[0] - under[0], over[1] - under[1]]
        const long = Math.hypot(ur, uy)
        const [nr, ny] = [uy / long, -ur / long]
        // flat across a round shoulder: out by what the skin rises between its edges
        const rise = Math.max(0, (on[0] - under[0]) * nr + (on[1] - under[1]) * ny)
        const point = ([r, y]: Point, layer: number): THREE_NS.Vector3 => {
          const out = r + nr * (layer + rise + off)
          return new THREE.Vector3(center[0] + dx * out, at.y + y + ny * (layer + rise + off), center[1] + dz * out)
        }
        return { under, over, point }
      })
      const wear = wearOn(joint, 'sling', [[wallOf(THREE, sections.map(({ under, over, point }) => [point(under, low), point(under, high), point(over, high), point(over, low)]), false), cloth(SLING.color)]])
      const node = nodes.get(joint)!
      const endOf = (i: number): SlingEnd => {
        const { under, over, point } = sections[i]!
        const [a, b] = [over, under].map((edge) => node.worldToLocal(root.localToWorld(point(edge, (low + high) / 2)))) as [THREE_NS.Vector3, THREE_NS.Vector3]
        return { at: a.clone().add(b).multiplyScalar(0.5), across: b.sub(a).normalize() }
      }
      const { wide, high: highest, low: lowest, step } = SLING.chest
      const columns = Math.round((2 * wide) / step) + 1, rows = Math.round((highest - lowest) / step) + 1
      const collar = endOf(0).at.y
      const back = new THREE.Vector3(0, 0, -1).transformDirection(node.matrixWorld).toArray()
      const front = slingChest.get(overVest) ?? Float32Array.from({ length: columns * rows }, (_, i) => {
        const origin = node.localToWorld(new THREE.Vector3(-wide + (i % columns) * step, collar + lowest + Math.floor(i / columns) * step, RAY_FROM)).toArray()
        const hit = mannequin.shot.ray({ origin, direction: back, maxDistance: RAY_FROM, pass, ignored: (part) => !TRUNK.test(part) && !/clavicle/.test(part) })
        return hit ? RAY_FROM - hit.distance + high + (overVest ? VEST.webbing.outer : 0) : -Infinity
      })
      slingChest.set(overVest, front)
      const frontAt = (x: number, y: number): number => {
        const column = (x + wide) / step, row = (y - collar - lowest) / step
        if (column < 0 || column > columns - 1 || row < 0 || row > rows - 1) return -Infinity
        const [c, r] = [Math.min(columns - 2, Math.floor(column)), Math.min(rows - 2, Math.floor(row))]
        // the farther of the four about it: a strap bridges what is between
        return Math.max(front[r * columns + c]!, front[r * columns + c + 1]!, front[(r + 1) * columns + c]!, front[(r + 1) * columns + c + 1]!)
      }
      // +x is the body's left
      return { ...wear, joint, frontAt, ends: { L: endOf(0), R: endOf(angles.length - 1) } }
    },
    strap(joint, below) {
      const at = root.worldToLocal(nodes.get(joint)!.getWorldPosition(new THREE.Vector3()))
      const center: Point = [at.x, at.z]
      const middle = at.y - below
      const [low, high] = [middle - STRAP.height / 2, middle + STRAP.height / 2]
      const own = joint.slice(-1)
      return wearOn(joint, `strap:${joint}`, [[ringOf(outlineOf(mannequin, center, [low, middle, high], new RegExp(`^(hip|knee)${own}$`)), center, all, [STRAP.inner, STRAP.outer], [low, high], true), cloth(BELT.color)]])
    },
  } satisfies ReturnType<typeof createCarryWear>
  return { belt: cutShown(wears.belt), vest: cutShown(wears.vest), strap: cutShown(wears.strap), sling: cutShown(wears.sling) }
}
