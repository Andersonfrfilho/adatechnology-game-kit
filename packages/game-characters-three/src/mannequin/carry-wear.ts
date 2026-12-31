import { followWith, holdReader, holdsOn } from '@adatechnology/game-shapes-three'

import type { THREE_NS } from '../three'

import { BELT_ABOVE_HIP } from './belt-line'
import { beltOnSkin } from './belt-on-skin'
import { labelTexture } from './label-texture'
import type { Mannequin } from './mannequin'

/**
 * What a mannequin wears to carry a sidearm: a duty belt, a plate carrier and the straps of a limb's holster, each a band laid on the drawn skin of that very body (read by the shot's
 * ray) and stretched over its hollows, as webbing is. Each hangs on one joint and goes with the skin under it, which folds at the hips and the waist and rolls on the shoulders.
 */
type Three = typeof THREE_NS
type Point = readonly [number, number]
/** Where a sling leaves the body on each side, in the frame of the joint `joint`: the middle of its breadth and the way across it. */
export type SlingEnd = { readonly at: THREE_NS.Vector3; readonly across: THREE_NS.Vector3 }
export type SlingWear = CarryWear & { readonly joint: string; readonly ends: { readonly R: SlingEnd; readonly L: SlingEnd }; /** How far ahead (z of that frame) a strap lies on the chest and the belly at `x`, `y`; -Infinity off them. */ readonly frontAt: (x: number, y: number) => number }
/** Takes a point lying on what is worn, as it was fitted (the frame of the joint it is worn on), to where that is now. */
export type WornRide = (point: THREE_NS.Vector3) => void
export type CarryWear = { readonly root: THREE_NS.Mesh | THREE_NS.Group; dispose(): void }

const TRUNK = /pelvis|lumbar|thoracic|hip/
/** The drawn skin of the trunk (the lower one goes down to the knees) and of a shank. */
const TRUNK_SKIN = /^skin:(pelvis|lumbar|thoracic|neck)$/
const LOWER_SKIN = 'skin:pelvis'
const SHANK_SKIN = /^skin:shank$/
const RAY_FROM = 0.7
const AROUND = 72
const BELT = { height: 0.044, inner: 0.002, outer: 0.0065, color: 0x17181a } as const
/** How far a plate carrier stands off the flank it is worn on, metres: only its cummerbund is there (`VEST.girth`). */
export const VEST_AT_FLANK = 0.0065
/** The plate carrier: how far its plate's top is under the collar bones' joints and how tall it is, metres (no more than `ofTrunk` of the way to the belt: a short trunk takes a smaller plate, or it stands on the thighs of a squat); the plates' half breadth as an angle about the trunk; the layers off the skin; `strapSewn`: over how many of its sections a shoulder strap leaves the plate it is sewn to for the skin; `strapEases`: how many times what the skin does to it is eased along it; `strapAbout`: the sections to each side of one what lies under it is looked for in; `strapReads`: how far from it the skin is read, metres; `strapSteps`: how much less it is lifted a section away. The webbing stands 2 mm off the plate all along its chords (§13) and no more: 0.4 mm farther out the arm that looks a pump gun over jumped at the elbow. */
const VEST = { underClavicle: 0.035, tall: 0.29, ofTrunk: 0.7, half: 0.72, columns: 25, plate: [0.008, 0.03], girth: [0.003, VEST_AT_FLANK], girthTall: 0.15, girthRows: 4, strap: [0.004, 0.012], strapHalf: 0.024, strapAt: 0.082, strapSewn: 6, strapEases: 6, strapAbout: 2, strapReads: 0.06, strapSteps: 0.002, corner: [0.28, 0.13], webbing: { rows: 4, tall: 0.024, every: 0.05, outer: 0.0338, columns: 21 }, color: 0x3a3f33, dark: 0x2b2f27, /** The letters across it, metres: how far under its top, how tall, how many of the plate's columns across and how far they stand out. */ label: { high: 0.062, tall: 0.05, columns: 19, outer: 0.0385 } } as const
/**
 * A sling over the shoulders, metres: half its breadth; its layers off the skin (`overVest` more over a vest's straps); where it leaves the body, radians from straight ahead; how high over the
 * joint of the neck its middle runs `before` the collar bones, at the `side` and `behind`; the heights the skin is read at.
 */
const SLING = { half: 0.015, layers: [0.003, 0.0055], overVest: 0.012, front: 0.75, before: -0.055, side: -0.044, behind: -0.07, low: -0.12, high: 0.035, rows: 14, color: 0x17191b, chest: { wide: 0.2, high: 0.02, low: -0.5, step: 0.02 } } as const
const STRAP = { height: 0.032, inner: 0.0015, outer: 0.0038 } as const

/**
 * A plate is pushed out by the belly folded up under it: the squares the skin is read in (round the trunk and up the plate), and how much less the plate gives a square away, metres. A thigh drawn up under it takes its
 * foot up instead, and what is on the plate the less the higher it is: `rise` is the most, `rises` how much less a square aside, `under` and `over` how far in and out of the innermost layer the thigh is met (what is worn on the plate too).
 */
const PUSHED = { round: 32, up: 10, eases: 0.006, rise: 0.08, rises: 0.02, under: 0.01, over: 0.075 } as const

const heightOf = (root: THREE_NS.Object3D, nodes: ReadonlyMap<string, THREE_NS.Object3D>, joint: string): number => {
  const node = nodes.get(joint)!
  node.updateWorldMatrix(true, false)
  return root.worldToLocal(node.localToWorld(root.position.clone().set(0, 0, 0))).y
}

/** The top and bottom of the plate, metres over the feet of the body at rest. */
export const plateHeights = (root: THREE_NS.Object3D, nodes: ReadonlyMap<string, THREE_NS.Object3D>): { readonly top: number; readonly bottom: number } => {
  const top = heightOf(root, nodes, 'clavicleL') - VEST.underClavicle
  const belt = heightOf(root, nodes, 'hipL') + BELT_ABOVE_HIP
  return { top, bottom: top - Math.min(VEST.tall, (top - belt) * VEST.ofTrunk) }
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

/** A band: every section is its four corners in turn (under and over at one edge, over and under at the other). `drawn`: the corner each vertex is, counted along the sections. */
type Wall = { readonly geometry: THREE_NS.BufferGeometry; readonly sections: readonly (readonly THREE_NS.Vector3[])[]; readonly drawn: readonly number[]; /** Webbing on a stiff piece, which goes with the skin all the same. */ readonly isSoft?: boolean; /** A thin band drawn round the body itself: a hanging arm lies on it as on the flank, the trunk it goes round has its thickness already. */ readonly isOnSkin?: boolean; /** Sewn on a stiff piece: its sections lie on that one's columns, from `column` on, and go where those go, not with the skin. */ readonly sewn?: { readonly on: Wall; readonly column: number }; /** A stiff strip round the pelvis: it keeps its breadth (`beltOnSkin`). */ readonly isBelt?: boolean; /** The plates its first and its last section are sewn to, and over how many sections from each it leaves the plate for the skin. */ readonly feet?: { readonly on: readonly [Wall, Wall]; readonly over: number } }

/** Where something is sewn to a plate: between the two edges of the section of it that is nearest, and where those stood. */
type Seat = { readonly low: { readonly at: THREE_NS.Vector3; readonly stood: THREE_NS.Vector3 }; readonly high: { readonly at: THREE_NS.Vector3; readonly stood: THREE_NS.Vector3 }; readonly share: number }
const seatOn = (plate: Wall, point: THREE_NS.Vector3): Seat => {
  const seats = plate.sections.map((section) => {
    const low = section[0]!, high = section[3]!, across = high.clone().sub(low)
    const share = Math.min(1, Math.max(0, point.clone().sub(low).dot(across) / across.lengthSq()))
    return { low: { at: low, stood: low.clone() }, high: { at: high, stood: high.clone() }, share, far: low.clone().addScaledVector(across, share).distanceTo(point) }
  })
  return seats.reduce((nearest, seat) => (seat.far < nearest.far ? seat : nearest))
}

/** A band from the sections of a wall. Each side is its own strip, so the edges stay sharp. */
const wallOf = (THREE: Three, sections: readonly (readonly THREE_NS.Vector3[])[], closed: boolean): Wall => {
  const position: number[] = []
  const index: number[] = []
  const drawn: number[] = []
  const corners = 4
  for (let side = 0; side < corners; side++) {
    const base = position.length / 3
    sections.forEach((section, i) => {
      position.push(...section[side]!.toArray(), ...section[(side + 1) % corners]!.toArray())
      drawn.push(i * corners + side, i * corners + ((side + 1) % corners))
    })
    const count = sections.length
    for (let i = 0; i < (closed ? count : count - 1); i++) {
      const a = base + i * 2, b = base + ((i + 1) % count) * 2
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  if (!closed) for (const [section, flip] of [[sections[0]!, true], [sections[sections.length - 1]!, false]] as const) {
    const base = position.length / 3
    for (const corner of section) position.push(...corner.toArray())
    for (let k = 0; k < corners; k++) drawn.push((flip ? 0 : sections.length - 1) * corners + k)
    index.push(...(flip ? [base, base + 1, base + 2, base, base + 2, base + 3] : [base, base + 2, base + 1, base, base + 3, base + 2]))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return { geometry, sections, drawn }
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

/** How the vest looks: its colours, and a word across its front and its back. Default the olive one, with none. */
export type CarryLook = { readonly vest?: { readonly color: number; readonly dark: number; readonly label?: string; readonly labelColor?: number } }

export const createCarryWear = (THREE: Three, mannequin: Mannequin, look: CarryLook = {}): { readonly belt: () => CarryWear; readonly vest: () => CarryWear; readonly strap: (joint: 'hipR' | 'hipL' | 'kneeR' | 'kneeL', below: number) => CarryWear; readonly sling: (overVest: boolean) => SlingWear } => {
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
  const ringOf = (hull: readonly Point[], center: Point, angles: readonly number[], [inner, outer]: readonly [number, number], [low, high]: readonly [number, number], closed: boolean, cut: (a: number) => number = () => 0, above: readonly Point[] = hull): Wall =>
    wallOf(THREE, angles.map((a) => {
      const [radius, upper] = [hullRadius(hull, center, a), hullRadius(above, center, a)]
      const at = (off: number, y: number, far: number): THREE_NS.Vector3 => new THREE.Vector3(center[0] + Math.sin(a) * (far + off), y, center[1] + Math.cos(a) * (far + off))
      const edge = high - cut(a)
      return [at(inner, low, radius), at(outer, low, radius), at(outer, edge, upper), at(inner, edge, upper)]
    }), closed)
  const read = holdReader(THREE)
  /** Lays the walls of a plate out of the lower trunk's skin where that is now, the push easing off about it: a plate does not dent. */
  const pushedOut = (group: THREE_NS.Group, walls: readonly Wall[], skins: readonly THREE_NS.Mesh[]): (() => void) => {
    const { round, up, eases } = PUSHED
    const corners = walls.flatMap(({ sections, feet }) => sections.flatMap((section) => [[0, 1], [3, 2]].map(([under, over]) => ({ under: section[under!]!, over: section[over!]!, isSewn: feet !== undefined }))))
    let low = Infinity, high = -Infinity
    for (const { under } of corners) {
      low = Math.min(low, under.y)
      high = Math.max(high, under.y)
    }
    const tall = (high - low) / up
    const columnOf = (x: number, z: number): number => Math.floor((Math.atan2(x, z) / (Math.PI * 2) + 1) * round) % round
    const rowOf = (y: number): number => Math.min(up - 1, Math.max(0, Math.floor((y - low) / tall)))
    // the innermost layer all the way round is what the skin meets
    const wall = new Float64Array(round * up).fill(Infinity)
    for (const { under } of corners) {
      const cell = rowOf(under.y) * round + columnOf(under.x, under.z)
      wall[cell] = Math.min(wall[cell]!, Math.hypot(under.x, under.z))
    }
    const inmost = Float64Array.from({ length: round }, (_, column) => Math.min(...Array.from({ length: up }, (_row, row) => wall[row * round + column]!)))
    const most = new Float64Array(round * up), lifts = new Float64Array(round)
    /** How far the foot of a plate is taken up at `x`, `z`, between the middles of the two squares about it. */
    const liftAt = (x: number, z: number): number => {
      const at = (Math.atan2(x, z) / (Math.PI * 2) + 1) * round - 0.5, column = Math.floor(at)
      return lifts[column % round]! + (lifts[(column + 1) % round]! - lifts[column % round]!) * (at - column)
    }
    // the belly's skin, over the hips: the thighs are in the same mesh
    const belly = skins.map((mesh) => {
      const position = mesh.geometry.getAttribute('position'), hips = heightOf(root, nodes, 'hipL'), at = new THREE.Vector3()
      const isBelly = Array.from({ length: position.count }, (_, i) => root.worldToLocal(mesh.localToWorld(at.fromBufferAttribute(position, i))).y > hips)
      const all = Uint32Array.from({ length: position.count }, (_, i) => i)
      return { mesh, vertices: all.filter((i) => isBelly[i]), thighs: all.filter((i) => !isBelly[i]) }
    })
    const toGroup = new THREE.Matrix4(), point = new THREE.Vector3()
    return () => {
      most.fill(0)
      lifts.fill(0)
      let isPushed = false, isLifted = false
      for (const { mesh, vertices, thighs } of belly) {
        const position = mesh.geometry.getAttribute('position')
        toGroup.copy(group.matrixWorld).invert().multiply(mesh.matrixWorld)
        for (const i of vertices) {
          point.fromBufferAttribute(position, i).applyMatrix4(toGroup)
          if (point.y < low - tall || point.y > high) continue
          const cell = rowOf(point.y) * round + columnOf(point.x, point.z)
          const push = Math.hypot(point.x, point.z) - wall[cell]! + VEST.girth[0]
          if (push <= most[cell]!) continue
          most[cell] = push
          isPushed = true
        }
        for (const i of thighs) {
          point.fromBufferAttribute(position, i).applyMatrix4(toGroup)
          const lift = Math.min(PUSHED.rise, point.y - low + VEST.girth[0])
          if (lift <= 0) continue
          const column = columnOf(point.x, point.z), far = Math.hypot(point.x, point.z) - inmost[column]!
          if (far < -PUSHED.under || far > PUSHED.over || lift <= lifts[column]!) continue
          lifts[column] = lift
          isLifted = true
        }
      }
      if (isLifted) {
        for (let k = 1; k < round * 2; k++) lifts[k % round] = Math.max(lifts[k % round]!, lifts[(k - 1) % round]! - PUSHED.rises)
        for (let k = round * 2 - 2; k >= 0; k--) lifts[k % round] = Math.max(lifts[k % round]!, lifts[(k + 1) % round]! - PUSHED.rises)
        for (const { under, over, isSewn } of corners) {
          if (isSewn) continue
          const lift = liftAt(under.x, under.z) * Math.min(1, Math.max(0, (high - under.y) / (high - low)))
          under.y += lift
          over.y += lift
        }
      }
      if (!isPushed) return
      // there and back in each direction: the push of a square less what the plate gives on the way
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < round * up; k++) {
        const cell = pass ? round * up - 1 - k : k, row = Math.floor(cell / round), column = cell % round
        for (const other of [row * round + ((column + 1) % round), row * round + ((column + round - 1) % round), cell - round, cell + round]) if (other >= 0 && other < round * up) most[cell] = Math.max(most[cell]!, most[other]! - eases)
      }
      for (const { under, over, isSewn } of corners) {
        if (isSewn) continue
        const push = most[rowOf(under.y) * round + columnOf(under.x, under.z)]!, far = Math.hypot(under.x, under.z)
        if (push <= 0 || far < 1e-6) continue
        const x = (under.x / far) * push, z = (under.z / far) * push
        under.x += x
        under.z += z
        over.x += x
        over.z += z
      }
    }
  }
  /** Every edge of the walls held to the skin right under it (a belt is laid on it as one strip), and laid again whenever that skin was drawn anew. */
  const goWithSkin = (group: THREE_NS.Group, walls: readonly Wall[], toJoint: THREE_NS.Matrix4, on: RegExp, isStiff: boolean): void => {
    const skins: THREE_NS.Mesh[] = []
    root.traverse((node) => void ((node as THREE_NS.Mesh).isMesh && on.test(node.name) && skins.push(node as THREE_NS.Mesh)))
    group.updateWorldMatrix(true, false)
    // the two edges of each section, from the skin's side out
    const edgesOf = ({ sections }: Wall): { readonly under: THREE_NS.Vector3; readonly over: THREE_NS.Vector3 }[] => sections.flatMap((section) => [[0, 1], [3, 2]].map(([under, over]) => ({ under: section[under!]!, over: section[over!]! })))
    const edges = walls.filter(({ sewn, isBelt }) => !sewn && !isBelt).flatMap((wall) => edgesOf(wall).map((edge, k) => {
      const { sections, isSoft, feet } = wall, i = k >> 1, last = sections.length - 1
      // how much of the skin's way it takes: none where it is sewn to a plate
      const gives = feet ? Math.min(1, i / feet.over, (last - i) / feet.over) : 1
      return { ...edge, isFlat: isStiff && !isSoft, gives, seat: feet && gives < 1 ? seatOn(feet.on[i < last / 2 ? 0 : 1], edge.under) : null }
    }))
    const holds = holdsOn(THREE, {
      meshes: skins,
      points: edges.map(({ under }) => root.localToWorld(under.clone())),
      ways: edges.map(({ under, over }) => over.clone().sub(under).normalize().transformDirection(root.matrixWorld)),
      isFacing: true,
    })
    for (const { sections } of walls) for (const section of sections) for (const corner of section) corner.applyMatrix4(toJoint)
    const held = edges.map(({ under, over, isFlat, seat, gives }, i) => ({ hold: holds[i], isFlat, seat, gives, under, over, stood: under.clone(), thick: over.clone().sub(under), way: over.clone().sub(under).normalize() }))
    const belts = walls.filter(({ isBelt }) => isBelt).map(({ sections }) => beltOnSkin(THREE, group, sections, skins))
    const drawnOn = [...new Set(belts.length ? skins : held.flatMap(({ hold }) => (hold ? [hold.mesh] : [])))].map((mesh) => ({ mesh, version: -1 }))
    const point = new THREE.Vector3(), out = new THREE.Vector3(), moved = new THREE.Vector3()
    for (const { seat } of held) if (seat) for (const end of [seat.low, seat.high]) end.stood.copy(end.at)
    const pair = (): readonly [THREE_NS.Vector3, THREE_NS.Vector3] => [new THREE.Vector3(), new THREE.Vector3()]
    const straps = walls.filter(({ feet }) => feet).map(({ sections }) => sections.flatMap((section) => {
      const [low, high] = [0, 3].map((k) => held.find(({ under }) => under === section[k]))
      return low && high ? [{ low, high, breadth: low.under.distanceTo(high.under), went: pair(), eased: pair(), lift: 0 }] : []
    }))
    // the skin a strap may come to lie on, from corner to corner of it
    const byStraps = straps.length ? skins.map((mesh) => {
      const position = mesh.geometry.getAttribute('position'), into = group.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
      const isNear = (i: number): boolean => {
        point.fromBufferAttribute(position, i).applyMatrix4(into)
        return straps.some((strap) => strap.some(({ low, high }) => Math.min(low.under.distanceTo(point), high.under.distanceTo(point)) < VEST.strapReads))
      }
      return { mesh, vertices: Uint32Array.from({ length: position.count }, (_, i) => i).filter(isNear) }
    }) : []
    const along = new THREE.Vector3(), across = new THREE.Vector3(), toGroup = new THREE.Matrix4()
    /** Takes the straps as they were eased off every corner of the skin that is over their inner face, a section less than the one beside it by no more than `strapSteps`. */
    const offSkin = (): void => {
      for (const strap of straps) for (const each of strap) each.lift = 0
      for (const { mesh, vertices } of byStraps) {
        const position = mesh.geometry.getAttribute('position')
        toGroup.copy(group.matrixWorld).invert().multiply(mesh.matrixWorld)
        for (const vertex of vertices) {
          point.fromBufferAttribute(position, vertex).applyMatrix4(toGroup)
          for (const strap of straps) for (let i = 1; i < strap.length; i++) {
            const from = strap[i - 1]!, to = strap[i]!, [near, far] = from.eased
            out.subVectors(point, near)
            if (out.lengthSq() > VEST.strapReads ** 2) continue
            along.subVectors(to.eased[0], near)
            across.subVectors(far, near)
            const on = out.dot(along) / along.lengthSq(), over = out.dot(across) / across.lengthSq()
            if (on < 0 || on > 1 || over < 0 || over > 1) continue
            const lift = out.addScaledVector(along, -on).addScaledVector(across, -over).dot(from.low.way)
            from.lift = Math.max(from.lift, lift)
            to.lift = Math.max(to.lift, lift)
          }
        }
      }
      for (const strap of straps) {
        for (let i = 1; i < strap.length; i++) strap[i]!.lift = Math.max(strap[i]!.lift, strap[i - 1]!.lift - VEST.strapSteps)
        for (let i = strap.length - 2; i >= 0; i--) strap[i]!.lift = Math.max(strap[i]!.lift, strap[i + 1]!.lift - VEST.strapSteps)
        // what is sewn to a plate stays under it
        for (const { low, eased, lift } of strap) for (const one of eased) one.addScaledVector(low.way, lift * low.gives)
      }
    }
    const pushed = isStiff ? pushedOut(group, walls.filter(({ sewn }) => !sewn), skins.filter(({ name }) => name === LOWER_SKIN)) : null
    // how far up its column of the piece under it each corner of what is sewn on is
    const ridden = walls.flatMap(({ sections, sewn }) => sewn ? sections.flatMap((section, i) => {
      const under = sewn.on.sections[sewn.column + i]!
      const [low, high] = [under[0]!, under[3]!], [lowStood, highStood] = [low.clone(), high.clone()]
      const up = highStood.clone().sub(lowStood)
      return section.map((corner) => ({ corner, stood: corner.clone(), low, high, lowStood, highStood, share: out.subVectors(corner, lowStood).dot(up) / up.lengthSq() }))
    }) : [])
    const ends = walls.flatMap(({ sections }) => sections.map((section) => {
      const [low, high] = [section[1]!.clone(), section[2]!.clone()]
      return { section, low, across: high.clone().sub(low), middle: low.clone().add(high).multiplyScalar(0.5) }
    }))
    group.userData.ride = ((at) => {
      group.updateMatrixWorld()
      let nearest = ends[0]!, least = Infinity
      for (const end of ends) {
        const far = end.middle.distanceToSquared(at)
        if (far >= least) continue
        least = far
        nearest = end
      }
      // between how far each edge went, by where the point is across the band
      const { section, low, across } = nearest
      const share = Math.min(1, Math.max(0, out.subVectors(at, low).dot(across) / across.lengthSq()))
      at.add(out.subVectors(section[1]!, low).multiplyScalar(1 - share)).add(out.subVectors(section[2]!, low).sub(across).multiplyScalar(share))
    }) satisfies WornRide
    followWith(group, () => {
      let isMoved = false
      for (const each of drawnOn) {
        const { version } = each.mesh.geometry.getAttribute('position') as THREE_NS.BufferAttribute
        if (version === each.version) continue
        each.version = version
        isMoved = true
      }
      if (!isMoved) return
      for (const lay of belts) lay()
      for (const { hold, isFlat, seat, under, over, stood, thick, way } of held) {
        if (seat) continue
        if (hold) read(hold, group, point, out)
        // plates keep their shape: the skin only pushes them out; over none it is where it was fitted
        under.copy(!hold ? stood : isFlat ? out.copy(way).multiplyScalar(Math.max(0, point.sub(stood).dot(way))).add(stood) : point)
        over.copy(under).add(thick)
      }
      pushed?.()
      for (const { corner, stood, low, high, lowStood, highStood, share } of ridden) corner.copy(stood).add(out.subVectors(low, lowStood).multiplyScalar(1 - share)).add(point.subVectors(high, highStood).multiplyScalar(share))
      // the foot of a strap goes where its plate went, and on from there little by little with the skin, never into it
      for (const { hold, seat, gives, under, over, stood, thick, way } of held) {
        if (!seat) continue
        const { low, high, share } = seat
        moved.subVectors(low.at, low.stood).multiplyScalar(1 - share).add(out.subVectors(high.at, high.stood).multiplyScalar(share))
        if (hold && gives > 0) {
          read(hold, group, point, out)
          moved.lerp(point.sub(stood), gives)
          moved.addScaledVector(way, Math.max(0, point.dot(way) - moved.dot(way)))
        }
        under.copy(stood).add(moved)
        over.copy(under).add(thick)
      }
      for (const strap of straps) {
        // the skin of a lifted shoulder folds by the neck: a strap goes over the fold, each section little by little from the one before
        for (const { low, high, went } of strap) for (const [edge, k] of [[low, 0], [high, 1]] as const) went[k]!.subVectors(edge.under, edge.stood)
        for (let pass = 0; pass < VEST.strapEases; pass++) {
          for (const { went, eased } of strap) went.forEach((one, k) => eased[k]!.copy(one))
          for (let i = 1; i < strap.length - 1; i++) for (const k of [0, 1]) strap[i]!.went[k]!.addScaledVector(strap[i - 1]!.eased[k]!, 0.5).addScaledVector(strap[i + 1]!.eased[k]!, 0.5).multiplyScalar(0.5)
        }
        strap.forEach(({ low, high, went, eased, breadth }, i) => {
          const [near, far] = went
          near.add(low.stood)
          far.add(high.stood)
          // webbing neither stretches nor folds up across
          out.subVectors(far, near)
          const off = (breadth / out.length() - 1) / 2
          near.addScaledVector(out, -off)
          far.addScaledVector(out, off)
          for (const [edge, k] of [[low, 0], [high, 1]] as const) {
            // never lower than what is under it took it, nor than what is under the place it is eased to
            const lift = Math.max(0, point.subVectors(edge.under, went[k]!).dot(edge.way))
            let least = Infinity, under = 0
            for (let n = Math.max(0, i - VEST.strapAbout); n <= Math.min(strap.length - 1, i + VEST.strapAbout); n++) for (const { under: at } of [strap[n]!.low, strap[n]!.high]) {
              const up = point.subVectors(at, went[k]!).dot(edge.way), aside = point.lengthSq() - up * up
              if (aside >= least) continue
              least = aside
              under = up
            }
            eased[k]!.copy(went[k]!).addScaledVector(edge.way, Math.max(lift, under))
          }
        })
      }
      offSkin()
      for (const strap of straps) for (const { low, high, eased } of strap) for (const [edge, k] of [[low, 0], [high, 1]] as const) {
        edge.under.copy(eased[k]!)
        edge.over.copy(edge.under).add(edge.thick)
      }
      for (const { geometry, sections, drawn } of walls) {
        const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
        for (let i = 0; i < drawn.length; i++) {
          const { x, y, z } = sections[drawn[i]! >> 2]![drawn[i]! & 3]!
          position.setXYZ(i, x, y, z)
        }
        position.needsUpdate = true
        geometry.computeVertexNormals()
        geometry.boundingSphere = geometry.boundingBox = null
      }
    })
  }
  /** Hangs pieces built in the root's frame on a joint, over the skin of the meshes `on`; `isStiff`: plates and what is sewn on them. */
  const wearOn = (joint: string, name: string, pieces: readonly (readonly [Wall, THREE_NS.Material])[], on: RegExp, isStiff = false): CarryWear => {
    const group = new THREE.Group()
    group.name = `carry:${name}`
    const node = nodes.get(joint)!
    const toJoint = node.matrixWorld.clone().invert().multiply(root.matrixWorld)
    for (const [{ geometry, isOnSkin }, material] of pieces) {
      const mesh = new THREE.Mesh(geometry.applyMatrix4(toJoint), material)
      mesh.userData.isOnSkin = isOnSkin
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
    }
    node.add(group)
    goWithSkin(group, pieces.map(([wall]) => wall), toJoint, on, isStiff)
    return {
      root: group,
      dispose() {
        group.removeFromParent()
        for (const [{ geometry }, material] of pieces) {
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
      return wearOn('pelvis', 'belt', [[{ ...ringOf(outlineOf(mannequin, [0, 0], [low, middle, high], TRUNK), [0, 0], all, [BELT.inner, BELT.outer], [low, high], true), isBelt: true }, cloth(BELT.color)]], TRUNK_SKIN)
    },
    vest() {
      const { top, bottom } = plateHeights(root, nodes)
      const chest = outlineOf(mannequin, [0, 0], span(bottom, top, 9), TRUNK)
      const front = span(-VEST.half, VEST.half, VEST.columns), back = front.map((a) => a + Math.PI)
      // what is sewn on a plate is cut at the plate's own columns: between others its chords cross the plate's
      const sewnOn = (middle: number, columns: number): number[] => front.slice((VEST.columns - columns) / 2, (VEST.columns + columns) / 2).map((a) => a + middle)
      // the upper corners are cut away for the arms, and the plates are as wide as a medium ballistic plate (docs/referencias-tecnicas.md)
      const cornerCut = (middle: number) => (a: number): number => Math.max(0, (Math.abs(a - middle) - VEST.corner[0]) / (VEST.half - VEST.corner[0])) * VEST.corner[1]
      const main = cloth(look.vest?.color ?? VEST.color), dark = cloth(look.vest?.dark ?? VEST.dark)
      const girthLow = bottom + 0.02
      const plates = ([[0, front], [Math.PI, back]] as const).map(([middle, angles]) => ({ middle, wall: ringOf(chest, [0, 0], angles, VEST.plate, [bottom, top], false, cornerCut(middle)) }))
      const pieces: (readonly [Wall, THREE_NS.Material])[] = plates.map(({ wall }) => [wall, main])
      const sewnTo = (plate: (typeof plates)[number], columns: number, offs: readonly [number, number], heights: readonly [number, number]): Wall =>
        ({ ...ringOf(chest, [0, 0], sewnOn(plate.middle, columns), offs, heights, false), sewn: { on: plate.wall, column: (VEST.columns - columns) / 2 } })
      // the cummerbund is webbing drawn round the body: it takes the outline of each height, row by row, and not the box the plates stand on
      const levels = span(girthLow, girthLow + VEST.girthTall, VEST.girthRows + 1)
      const outlines = levels.map((y) => outlineOf(mannequin, [0, 0], [y - 0.012, y, y + 0.012], TRUNK))
      for (let row = 0; row < VEST.girthRows; row++) pieces.push([{ ...ringOf(outlines[row]!, [0, 0], all, VEST.girth, [levels[row]!, levels[row + 1]!], true, undefined, outlines[row + 1]!), isSoft: true, isOnSkin: true }, dark])
      const { rows, tall, every, outer, columns } = VEST.webbing
      for (let row = 0; row < rows; row++) {
        const low = bottom + 0.03 + row * every
        // each starts inside the plate and stands out of it by its own thickness
        for (const plate of plates) pieces.push([sewnTo(plate, columns, [VEST.plate[1] - 0.004, outer], [low, low + tall]), dark])
      }
      if (look.vest?.label) {
        // over the top row of the webbing, so that it is read with the magazines on
        const { high, tall: lettersTall, columns: count, outer: lettersOut } = VEST.label
        for (const plate of plates) {
          const wall = sewnTo(plate, count, [VEST.plate[1] - 0.0015, lettersOut], [top - high - lettersTall, top - high])
          // the outer face is the second strip of the wall: its low edge, then its high one, section by section
          const uv = new Float32Array(wall.drawn.length * 2)
          for (let i = 0; i < count; i++) uv.set([i / (count - 1), 0, i / (count - 1), 1], (count * 2 + i * 2) * 2)
          wall.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
          const texture = labelTexture(THREE, { text: look.vest.label, field: look.vest.color, border: look.vest.labelColor ?? 0xe8e8e6 }, [512, 128], false)
          const letters = cloth(texture ? 0xffffff : look.vest.color)
          if (texture) {
            letters.map = texture
            letters.addEventListener('dispose', () => texture.dispose())
          }
          pieces.push([wall, letters])
        }
      }
      // the straps go from inside the front plate over the shoulders into the back one
      const down = new THREE.Vector3(0, -1, 0).transformDirection(root.matrixWorld).toArray()
      const pass = stillPass()
      const plateZ = (sign: 1 | -1, x: number = VEST.strapAt + VEST.strapHalf): number => sign * (hullRadius(chest, [x, 0], sign > 0 ? 0 : Math.PI) + VEST.plate[0] + 0.002)
      // it is sewn under the edge of each plate, on the lower side of the cut corner: from the plate's top it ended in the air. The one on the back is narrower than the shoulders' straps are apart: they come together on it
      const sewn = (face: 1 | -1): number => Math.min(VEST.strapAt, Math.sin(VEST.half) * (hullRadius(chest, [0, 0], face > 0 ? VEST.half : Math.PI - VEST.half) + VEST.plate[0]) - VEST.strapHalf - 0.004)
      const foot = Math.min(...([1, -1] as const).map((face) => top - cornerCut(0)(Math.atan2(sewn(face) + VEST.strapHalf, Math.abs(plateZ(face)))))) - 0.02
      for (const sign of [1, -1] as const) {
        const over: Point[] = [[plateZ(1), foot], [plateZ(-1), foot]]
        for (const z of span(plateZ(-1), plateZ(1), 25)) for (const across of [-VEST.strapHalf, 0, VEST.strapHalf]) {
          const origin = root.localToWorld(new THREE.Vector3(sign * VEST.strapAt + across, top + RAY_FROM, z)).toArray()
          const hit = mannequin.shot.ray({ origin, direction: down, maxDistance: RAY_FROM, pass, ignored: (part) => !/thoracic|clavicle|neck/.test(part) })
          if (hit) over.push([z, top + RAY_FROM - hit.distance])
        }
        // and over the shoulder blade and the chest under it, which a ray from above does not meet: the strap sank in them on its way to the plate
        for (const face of [1, -1] as const) for (const y of span(foot, top, 9)) for (const across of [sewn(face) - VEST.strapHalf, VEST.strapAt, VEST.strapAt + VEST.strapHalf]) {
          const origin = root.localToWorld(new THREE.Vector3(sign * across, y, face * RAY_FROM)).toArray()
          const hit = mannequin.shot.ray({ origin, direction: new THREE.Vector3(0, 0, -face).transformDirection(root.matrixWorld).toArray(), maxDistance: RAY_FROM, pass, ignored: (part) => !/thoracic|clavicle|neck/.test(part) })
          if (hit) over.push([face * (RAY_FROM - hit.distance), y])
        }
        const hull = hullOf(over)
        const center: Point = [0, foot]
        const sections = span(-Math.PI / 2, Math.PI / 2, 33).map((a) => {
          const radius = hullRadius(hull, center, a)
          const middle = VEST.strapAt + (sewn(a > 0 ? 1 : -1) - VEST.strapAt) * Math.sin(a) ** 2
          // the plate curves back to its edge and the strap goes under it at each of its own: cut straight across, its outer one came through the plate
          const at = (off: number, x: number): THREE_NS.Vector3 => {
            const face = a > 0 ? 1 : -1, deep = Math.min(Math.abs(Math.sin(a)) * (radius + off), Math.abs(plateZ(face, sign * middle + x)) + off)
            return new THREE.Vector3(sign * middle + x, center[1] + Math.cos(a) * (radius + off), face * deep)
          }
          return [at(VEST.strap[0], VEST.strapHalf), at(VEST.strap[1], VEST.strapHalf), at(VEST.strap[1], -VEST.strapHalf), at(VEST.strap[0], -VEST.strapHalf)]
        })
        pieces.push([{ ...wallOf(THREE, sections, false), isSoft: true, feet: { on: [plates[1]!.wall, plates[0]!.wall], over: VEST.strapSewn } }, dark])
      }
      return wearOn('thoracic', 'vest', pieces, TRUNK_SKIN, true)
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
      const wear = wearOn(joint, 'sling', [[wallOf(THREE, sections.map(({ under, over, point }) => [point(under, low), point(under, high), point(over, high), point(over, low)]), false), cloth(SLING.color)]], TRUNK_SKIN)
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
      // the band goes with the skin under it, so do its ends: what hangs from them is read there as it is now
      const ride = wear.root.userData.ride as WornRide
      const riding = (fitted: SlingEnd): SlingEnd => {
        const at = new THREE.Vector3(), across = new THREE.Vector3()
        return {
          get at() {
            ride(at.copy(fitted.at))
            return at
          },
          get across() {
            ride(across.copy(fitted.at).addScaledVector(fitted.across, SLING.half))
            return across.sub(this.at).normalize()
          },
        }
      }
      // +x is the body's left
      return { ...wear, joint, frontAt, ends: { L: riding(endOf(0)), R: riding(endOf(angles.length - 1)) } }
    },
    strap(joint, below) {
      const at = root.worldToLocal(nodes.get(joint)!.getWorldPosition(new THREE.Vector3()))
      const center: Point = [at.x, at.z]
      const middle = at.y - below
      const [low, high] = [middle - STRAP.height / 2, middle + STRAP.height / 2]
      const own = joint.slice(-1)
      return wearOn(joint, `strap:${joint}`, [[ringOf(outlineOf(mannequin, center, [low, middle, high], new RegExp(`^(hip|knee)${own}$`)), center, all, [STRAP.inner, STRAP.outer], [low, high], true), cloth(BELT.color)]], joint.startsWith('hip') ? TRUNK_SKIN : SHANK_SKIN)
    },
  } satisfies ReturnType<typeof createCarryWear>
  return { belt: cutShown(wears.belt), vest: cutShown(wears.vest), strap: cutShown(wears.strap), sling: cutShown(wears.sling) }
}
