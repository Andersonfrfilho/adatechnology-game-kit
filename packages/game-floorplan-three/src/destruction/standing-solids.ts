import type * as THREE_NS from 'three'

import { pointOf } from './plane-axes.js'
import type { PlaneAxes } from './plane-axes.js'

/** A unit of a wall along the wall (`a` to `b`, metres from its start) and up (`y0` to `y1`). */
interface Span { a: number; b: number; y0: number; y1: number }

/** The units still standing of one part of a wall, with where the part is across the wall: its thickness and the middle of it (house space). */
export interface StandingPart {
  readonly spans: readonly Span[]
  /** What the world took out of the part (its chips: units, and the craters shots broke through them), along the wall and up: no body stands there, whatever is drawn. */
  readonly gone?: readonly Span[]
  readonly thick: number
  readonly mid: number
}

/** How the wall (or the slab lying flat) lies in the house: its plane's axes, from `start` along `axes.along`. */
export interface WallLine { readonly axes: PlaneAxes; readonly start: number }

/** One box of what stands, in the space of a mesh (`BuiltSolid` of game-destruction-three). */
export interface MeshSolid { center: [number, number, number]; half: [number, number, number]; rotation: [number, number, number, number]; kind: 'box' }

/** Share of a unit's own size two units may be apart and still be one box: the joint between them is mortar; a unit that came out leaves a gap as big as itself. */
const JOINT_SHARE = 0.5
/** Metres of rounding between two pieces that touch. */
const EPSILON = 1e-4

/** A grid over the wall (`len` metres along over `w` texels, `height` up from `y0` over `h`) whose texels above 127 are open: the core mask, where shots broke through. */
export interface OpenGrid { readonly data: Uint8Array; readonly w: number; readonly h: number; readonly len: number; readonly y0: number; readonly height: number }

/** The boxes with the open texels of `grid` taken out, row of texels by row: a shot that broke through a unit that stays leaves its hole open in the body too. */
export function carve(boxes: readonly Span[], grid: OpenGrid): Span[] {
  const { data, w, h, len, y0, height } = grid
  const out: Span[] = []
  for (const box of boxes) {
    const j0 = Math.max(0, Math.floor((box.y0 - y0) / height * h)), j1 = Math.min(h - 1, Math.ceil((box.y1 - y0) / height * h) - 1)
    const i0 = Math.max(0, Math.floor(box.a / len * w)), i1 = Math.min(w - 1, Math.ceil(box.b / len * w) - 1)
    if (j1 < j0 || i1 < i0) { out.push(box); continue }
    for (let j = j0; j <= j1; j++) {
      const ry0 = Math.max(box.y0, y0 + j / h * height), ry1 = Math.min(box.y1, y0 + (j + 1) / h * height)
      let start = -1
      for (let i = i0; i <= i1 + 1; i++) {
        const solid = i <= i1 && data[j * w + i]! <= 127
        if (solid && start < 0) start = i
        if (!solid && start >= 0) {
          out.push({ a: Math.max(box.a, start / w * len), b: Math.min(box.b, i / w * len), y0: ry0, y1: ry1 })
          start = -1
        }
      }
    }
  }
  return out
}

const groupBy = <T>(items: readonly T[], keyOf: (item: T) => string): T[][] => {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return [...groups.values()]
}

/** The boxes with the rectangles of `cuts` taken out: each box minus each cut leaves up to four boxes (below, above, and the two sides of the cut's height). */
export function subtract(boxes: readonly Span[], cuts: readonly Span[]): Span[] {
  let out: Span[] = [...boxes]
  for (const k of cuts) {
    const next: Span[] = []
    for (const b of out) {
      if (k.a >= b.b - EPSILON || k.b <= b.a + EPSILON || k.y0 >= b.y1 - EPSILON || k.y1 <= b.y0 + EPSILON) {
        next.push(b)
        continue
      }
      const y0 = Math.max(b.y0, k.y0), y1 = Math.min(b.y1, k.y1)
      if (y0 - b.y0 > EPSILON) next.push({ a: b.a, b: b.b, y0: b.y0, y1: y0 })
      if (b.y1 - y1 > EPSILON) next.push({ a: b.a, b: b.b, y0: y1, y1: b.y1 })
      if (k.a - b.a > EPSILON) next.push({ a: b.a, b: k.a, y0, y1 })
      if (b.b - k.b > EPSILON) next.push({ a: k.b, b: b.b, y0, y1 })
    }
    out = next
  }
  return out
}

/**
 * The spans of a row merged across their joints, then the runs alike in consecutive rows merged up across theirs: a whole wall is one box, a wall with a hole a few. A gap
 * less than half a unit is a joint (mortar stands there), one as big as a unit is where a unit came out.
 */
export function mergeSpans(spans: readonly Span[], share = JOINT_SHARE): Span[] {
  const runs: Span[] = []
  const unitLengths = new Map<Span, number>()
  for (const row of groupBy(spans, (s) => `${s.y0.toFixed(4)}:${s.y1.toFixed(4)}`)) {
    row.sort((p, q) => p.a - q.a)
    let run = { ...row[0]! }
    let unitLength = run.b - run.a
    for (const s of row.slice(1)) {
      if (s.a - run.b <= share * Math.min(s.b - s.a, unitLength) + EPSILON) run.b = Math.max(run.b, s.b)
      else { runs.push(run); unitLengths.set(run, unitLength); run = { ...s } }
      unitLength = s.b - s.a
    }
    runs.push(run)
    unitLengths.set(run, unitLength)
  }
  // a run joins the box above whose ends are within half a unit of its own (a running bond shifts every other row by half a unit at the ends) across a joint
  const out: Span[] = []
  const open: { box: Span; unitHeight: number; unitLength: number }[] = []
  for (const r of [...runs].sort((p, q) => p.y0 - q.y0 || p.a - q.a)) {
    const height = r.y1 - r.y0
    const top = open.find((o) => {
      const slack = share * Math.min(o.unitLength, r.b - r.a) + EPSILON
      return r.y0 - o.box.y1 >= -EPSILON && r.y0 - o.box.y1 <= share * Math.min(o.unitHeight, height) + EPSILON && Math.abs(r.a - o.box.a) <= slack && Math.abs(r.b - o.box.b) <= slack
    })
    if (top) {
      top.box.y1 = r.y1
      top.box.a = Math.min(top.box.a, r.a)
      top.box.b = Math.max(top.box.b, r.b)
      top.unitHeight = height
    } else {
      const box = { ...r }
      out.push(box)
      open.push({ box, unitHeight: height, unitLength: unitLengths.get(r) ?? r.b - r.a })
    }
  }
  return out
}

/**
 * The boxes of what still stands of a wall the breach draws again, in the space of `mesh` (the mesh whose range the breach took over): what an engine collides with
 * there in place of the collapsed range (`userData.drawnSolids` of game-destruction-three), so a body stops on the wall and goes through its gaps only.
 */
export function standingSolids(THREE: typeof THREE_NS, house: THREE_NS.Object3D, mesh: THREE_NS.Object3D, line: WallLine & { readonly open?: OpenGrid }, parts: readonly StandingPart[]): MeshSolid[] {
  house.updateWorldMatrix(true, false)
  mesh.updateWorldMatrix(true, false)
  const toMesh = new THREE.Matrix4().copy(mesh.matrixWorld).invert().multiply(house.matrixWorld)
  const turn = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  toMesh.decompose(new THREE.Vector3(), turn, scale)
  const point = new THREE.Vector3()
  const out: MeshSolid[] = []
  for (const part of parts) {
    // the units that stand, as a few boxes; then the holes shots broke through them, texel by texel, merged again with no joints to close them
    // the world's units and the drawn bricks do not share joints: a brick drawn over part of a unit the world took is no body where that unit was (its pieces fly from there)
    const boxes = part.gone?.length ? subtract(mergeSpans(part.spans), part.gone) : mergeSpans(part.spans)
    for (const s of line.open ? mergeSpans(carve(boxes, line.open), 0) : boxes) {
      const along = line.start + (s.a + s.b) / 2
      point.set(...pointOf(line.axes, along, (s.y0 + s.y1) / 2, part.mid)).applyMatrix4(toMesh)
      const [hx, hy, hz] = pointOf(line.axes, (s.b - s.a) / 2, (s.y1 - s.y0) / 2, part.thick / 2)
      out.push({
        center: [point.x, point.y, point.z],
        half: [hx * scale.x, hy * scale.y, hz * scale.z],
        rotation: [turn.x, turn.y, turn.z, turn.w],
        kind: 'box',
      })
    }
  }
  return out
}

type DrawnSolidsData = { drawnSolids?: Array<{ v0: number; v1: number; solids: readonly MeshSolid[] }>; drawnSolidsVersion?: number }

/** Lists `solids` for the range `v0`..`v1` of `mesh` (`userData.drawnSolids`, replacing what that range had) and moves `userData.drawnSolidsVersion` on. */
export function publishSolids(mesh: THREE_NS.Object3D, v0: number, v1: number, solids: readonly MeshSolid[]): void {
  const u = mesh.userData as DrawnSolidsData
  u.drawnSolids = [...(u.drawnSolids ?? []).filter((entry) => entry.v0 !== v0), { v0, v1, solids }]
  u.drawnSolidsVersion = (u.drawnSolidsVersion ?? 0) + 1
}

/** Takes the list of the range from `v0` off `mesh` (the range is drawn plain again, and collides as drawn). */
export function withdrawSolids(mesh: THREE_NS.Object3D, v0: number): void {
  const u = mesh.userData as DrawnSolidsData
  if (!u.drawnSolids?.some((entry) => entry.v0 === v0)) return
  u.drawnSolids = u.drawnSolids.filter((entry) => entry.v0 !== v0)
  u.drawnSolidsVersion = (u.drawnSolidsVersion ?? 0) + 1
}
