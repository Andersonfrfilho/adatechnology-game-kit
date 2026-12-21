import type * as THREE_NS from 'three'

import { tubeOf, type TubeData } from '@adatechnology/game-shapes-three'

import { builtSolidsOf, type BuiltSolid } from './built-solids'
import type { MeshVis } from './internal'
import { buildTube, swapGeometry, type TubeBuild } from './tube-hole'

/** Metres two ends of the cut across a mesh may be apart and still be one point of the edge of its section (`severGeometry`). */
const SEAM = 1e-5

/** Component `c` of item `i` of an attribute, interleaved or not. */
const component = (from: THREE_NS.BufferAttribute | THREE_NS.InterleavedBufferAttribute, i: number, c: number): number =>
  c === 0 ? from.getX(i) : c === 1 ? from.getY(i) : c === 2 ? from.getZ(i) : from.getW(i)

/** What `severGeometry` left of a mesh: nothing (it was all past the plane), all of it (none of it was), or the part short of the plane with the section closed. */
export type Severed = { readonly kind: 'gone' } | { readonly kind: 'whole' } | { readonly kind: 'cut'; readonly geometry: THREE_NS.BufferGeometry }

type Attr = { readonly name: string; readonly size: number; readonly from: THREE_NS.BufferAttribute | THREE_NS.InterleavedBufferAttribute; readonly out: number[] }

/**
 * The part of `geometry` on the near side of `plane` (where `plane.distanceToPoint` is at most 0), in the same space: each triangle the plane crosses is cut along it
 * (every attribute it has carried along the cut), and the section the plane leaves is closed by a flat face in it, facing out along the plane's normal, so a pole cut
 * through shows its broken top and not its hollow inside. A geometry drawn in groups (several materials) is left whole: what a group would be is not known.
 */
export const severGeometry = (THREE: typeof THREE_NS, geometry: THREE_NS.BufferGeometry, plane: THREE_NS.Plane): Severed => {
  const position = geometry.getAttribute('position')
  if (!position) return { kind: 'whole' }
  const index = geometry.getIndex()
  const count = index ? index.count : position.count
  const names = Object.keys(geometry.attributes)
  const attrs: Attr[] = names.map((name) => {
    const from = geometry.getAttribute(name)
    return { name, size: from.itemSize, from, out: [] }
  })
  const vertex = (k: number): number => (index ? index.getX(k) : k)
  const p = new THREE.Vector3()
  const distance = (i: number): number => plane.distanceToPoint(p.fromBufferAttribute(position, i))
  let past = 0
  let short = 0
  for (let k = 0; k < count; k++) {
    if (distance(vertex(k)) > 0) past++
    else short++
  }
  if (past === 0) return { kind: 'whole' }
  if (short === 0) return { kind: 'gone' }
  /** A point of the output: the vertex `i`, or the point `t` of the way from `i` to `j`. */
  const emit = (i: number, j = i, t = 0): void => {
    for (const a of attrs) {
      for (let c = 0; c < a.size; c++) {
        const x = component(a.from, i, c)
        a.out.push(j === i ? x : x + (component(a.from, j, c) - x) * t)
      }
    }
  }
  const cuts: Array<[THREE_NS.Vector3, THREE_NS.Vector3]> = []
  const at = (i: number, j: number, di: number, dj: number): { i: number; j: number; t: number; point: THREE_NS.Vector3 } => {
    const t = di / (di - dj)
    const a = new THREE.Vector3().fromBufferAttribute(position, i)
    return { i, j, t, point: a.lerp(new THREE.Vector3().fromBufferAttribute(position, j), t) }
  }
  for (let k = 0; k + 2 < count; k += 3) {
    const v = [vertex(k), vertex(k + 1), vertex(k + 2)] as const
    const d = v.map(distance)
    const kept = [0, 1, 2].filter((n) => d[n]! <= 0)
    if (kept.length === 3) {
      for (const n of v) emit(n)
      continue
    }
    if (kept.length === 0) continue
    if (kept.length === 1) {
      // one corner short of the plane: the tip of the triangle by it
      const a = kept[0]!, b = (a + 1) % 3, c = (a + 2) % 3
      const ab = at(v[a]!, v[b]!, d[a]!, d[b]!)
      const ac = at(v[a]!, v[c]!, d[a]!, d[c]!)
      emit(v[a]!)
      emit(ab.i, ab.j, ab.t)
      emit(ac.i, ac.j, ac.t)
      cuts.push([ab.point, ac.point])
      continue
    }
    // two corners short of it: the foot of the triangle, in two
    const c = [0, 1, 2].find((n) => d[n]! > 0)!, a = (c + 1) % 3, b = (c + 2) % 3
    const ac = at(v[a]!, v[c]!, d[a]!, d[c]!)
    const bc = at(v[b]!, v[c]!, d[b]!, d[c]!)
    emit(v[a]!)
    emit(v[b]!)
    emit(bc.i, bc.j, bc.t)
    emit(v[a]!)
    emit(bc.i, bc.j, bc.t)
    emit(ac.i, ac.j, ac.t)
    cuts.push([bc.point, ac.point])
  }
  closeSection(THREE, plane, cuts, attrs)
  const out = new THREE.BufferGeometry()
  for (const a of attrs) out.setAttribute(a.name, new THREE.Float32BufferAttribute(a.out, a.size))
  out.computeBoundingBox()
  out.computeBoundingSphere()
  return { kind: 'cut', geometry: out }
}

/** Copies the last output vertex's attributes once more (the face that closes the section takes the look of the side it is cut from), then sets its place. */
const copyLastVertex = (attrs: readonly Attr[]): void => {
  for (const a of attrs) {
    const from = a.out.length - a.size
    for (let c = 0; c < a.size; c++) a.out.push(a.out[from + c] ?? 0)
  }
}

/** The cuts across the triangles (`cuts`, segments in the plane) chained into the outlines of the section, each filled by flat triangles facing along the plane's normal. */
const closeSection = (THREE: typeof THREE_NS, plane: THREE_NS.Plane, cuts: ReadonlyArray<readonly [THREE_NS.Vector3, THREE_NS.Vector3]>, attrs: readonly Attr[]): void => {
  if (cuts.length < 3 || attrs.length === 0) return
  const n = plane.normal
  const u = new THREE.Vector3(1, 0, 0)
  if (Math.abs(u.dot(n)) > 0.9) u.set(0, 1, 0)
  u.sub(n.clone().multiplyScalar(u.dot(n))).normalize()
  const w = new THREE.Vector3().crossVectors(n, u)
  const same = (a: THREE_NS.Vector3, b: THREE_NS.Vector3): boolean => a.distanceToSquared(b) <= SEAM * SEAM
  const left = cuts.map(([a, b]) => [a, b] as [THREE_NS.Vector3, THREE_NS.Vector3])
  const position = attrs.find((a) => a.name === 'position')
  const normal = attrs.find((a) => a.name === 'normal')
  if (!position) return
  while (left.length > 0) {
    const [first, second] = left.pop()!
    const loop = [first, second]
    for (let grew = true; grew && !same(loop[0]!, loop[loop.length - 1]!); ) {
      grew = false
      const end = loop[loop.length - 1]!
      const k = left.findIndex(([a, b]) => same(a, end) || same(b, end))
      if (k < 0) break
      const [a, b] = left.splice(k, 1)[0]!
      loop.push(same(a, end) ? b : a)
      grew = true
    }
    if (loop.length < 4 || !same(loop[0]!, loop[loop.length - 1]!)) continue
    loop.pop()
    const flat = loop.map((q) => new THREE.Vector2(q.dot(u), q.dot(w)))
    const faces = THREE.ShapeUtils.triangulateShape(flat, [])
    for (const [a, b, c] of faces) {
      const pa = flat[a!]!, pb = flat[b!]!, pc = flat[c!]!
      // (u, w, normal) is right-handed: a face wound counter-clockwise in (u, w) looks out along the normal, out of the cut
      const turn = (pb.x - pa.x) * (pc.y - pa.y) - (pb.y - pa.y) * (pc.x - pa.x)
      for (const q of turn >= 0 ? [a!, b!, c!] : [a!, c!, b!]) {
        copyLastVertex(attrs)
        const at = loop[q]!
        const from = position.out.length - 3
        position.out[from] = at.x
        position.out[from + 1] = at.y
        position.out[from + 2] = at.z
        if (normal) {
          const nf = normal.out.length - 3
          normal.out[nf] = n.x
          normal.out[nf + 1] = n.y
          normal.out[nf + 2] = n.z
        }
      }
    }
  }
}

/**
 * The solids a mesh says it was built from (`userData.solids`, in the mesh's space), cut by `plane` as the drawing is (`severGeometry`): one all past the plane goes, one
 * standing across it along its own y (a stretch of a pole cut through) is shortened to where the plane crosses its axis, one short of it stays as it is.
 */
export const severSolids = (THREE: typeof THREE_NS, solids: readonly BuiltSolid[], plane: THREE_NS.Plane): BuiltSolid[] => {
  const out: BuiltSolid[] = []
  const q = new THREE.Quaternion()
  const axis = new THREE.Vector3()
  const corner = new THREE.Vector3()
  for (const s of solids) {
    q.set(s.rotation[0], s.rotation[1], s.rotation[2], s.rotation[3])
    const centre = new THREE.Vector3(s.center[0], s.center[1], s.center[2])
    let past = 0
    for (let k = 0; k < 8; k++) {
      corner.set(k & 1 ? s.half[0] : -s.half[0], k & 2 ? s.half[1] : -s.half[1], k & 4 ? s.half[2] : -s.half[2]).applyQuaternion(q).add(centre)
      if (plane.distanceToPoint(corner) > 0) past++
    }
    if (past === 0) {
      out.push(s)
      continue
    }
    if (past === 8) continue
    axis.set(0, 1, 0).applyQuaternion(q)
    const along = axis.dot(plane.normal)
    if (Math.abs(along) < 0.9) {
      out.push(s)
      continue
    }
    // the plane crosses the solid's axis at `t` from its middle; the end past it comes back to there
    const t = -plane.distanceToPoint(centre) / along
    const low = along > 0 ? -s.half[1] : t
    const high = along > 0 ? t : s.half[1]
    if (high - low <= 0) continue
    const mid = (low + high) / 2
    const c = centre.clone().addScaledVector(axis, mid)
    out.push({ ...s, center: [c.x, c.y, c.z], half: [s.half[0], (high - low) / 2, s.half[2]] })
  }
  return out
}

/**
 * A tube (`tubeOf`) cut square across its axis at a plane in its geometry's frame (`normal` toward the side that went): the tube that is left, built again as a tube
 * (its radii where the cut ends fall, its middle where it stands: `offset`), with the holes and craters that were on it, so what breaks it later breaks it as a tube. It is
 * the tube asked for, not drawn yet (`buildTube`): a tube whose gaps wait for the end of a batch is cut from what it is asked to be, and built once.
 * 'whole' when the plane misses it, 'gone' when all of it is past, null when the plane is not across its axis.
 */
const severTube = (tube: TubeData, plane: THREE_NS.Plane): TubeData | 'whole' | 'gone' | null => {
  const ny = plane.normal.y
  if (Math.abs(ny) < 0.99) return null
  const offset = tube.offset ?? 0
  const h = tube.height
  const at = -plane.constant / ny
  const [lo, hi] = ny > 0 ? [offset - h / 2, Math.min(offset + h / 2, at)] : [Math.max(offset - h / 2, at), offset + h / 2]
  if (hi - lo >= h - 1e-6) return 'whole'
  if (hi - lo <= 1e-4) return 'gone'
  const outerAt = (y: number): number => tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (y - offset + h / 2)) / h
  const middle = (lo + hi) / 2
  const half = (hi - lo) / 2
  const shift = offset - middle
  const holes = (tube.gaps?.holes ?? []).flatMap((o) => {
    const y0 = Math.max(-half, o.y0 + shift), y1 = Math.min(half, o.y1 + shift)
    return y1 - y0 > 1e-4 ? [{ ...o, y0, y1 }] : []
  })
  const craters = (tube.gaps?.craters ?? []).flatMap((c) => (Math.abs(c.y + shift) <= half + c.radius ? [{ ...c, y: c.y + shift }] : []))
  const shape = { radiusTop: outerAt(hi), radiusBottom: outerAt(lo), height: hi - lo, segments: tube.segments, wall: tube.wall, offset: middle }
  return holes.length > 0 || craters.length > 0 ? { ...shape, gaps: { holes, craters } } : shape
}

/**
 * Cuts the drawing of `mv` at a world plane (`plane`, `point` on it and `normal` toward the side that went: a part cut through, the chip event's `severed`): what is past it is
 * no longer drawn (`severGeometry`), and the solids the builder listed for the mesh (`userData.solids`) are cut the same (`severSolids`), so the mesh collides as it is
 * drawn. A mesh all past the plane is hidden. A range of a merged mesh, or a mesh drawn with several materials, is left: false then, and when nothing of it was past the plane.
 */
export const severMesh = (THREE: typeof THREE_NS, mv: MeshVis, point: readonly number[], normal: readonly number[], when: TubeBuild = (_mv, build) => build(), interim = false): boolean => {
  const mesh = mv.mesh
  if (mv.host || mv.range || mv.hidden || Array.isArray(mesh.material)) return false
  mesh.updateWorldMatrix(true, false)
  const world = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(normal[0], normal[1], normal[2]).normalize(), new THREE.Vector3(point[0], point[1], point[2]))
  const local = world.clone().applyMatrix4(new THREE.Matrix4().copy(mesh.matrixWorld).invert())
  const tube = mv.pendingTube ?? tubeOf(mesh.geometry)
  const tubeCut = tube ? severTube(tube, local) : null
  const cut: Severed | { readonly kind: 'tube'; readonly tube: TubeData } =
    tubeCut === 'whole' ? { kind: 'whole' } : tubeCut === 'gone' ? { kind: 'gone' } : tubeCut ? { kind: 'tube', tube: tubeCut } : severGeometry(THREE, mesh.geometry, local)
  if (cut.kind === 'whole') return false
  mv.severed ??= { solids: mesh.userData.solids }
  const solids = builtSolidsOf(mesh)
  if (cut.kind === 'gone') {
    delete mv.pendingTube
    // (nothing of the tube is read again: what its reader kept goes with it, CLAUDE.md §8)
    delete mv.tubeReader
    mesh.visible = false
    mv.hidden = true
    if (solids) mesh.userData.solids = []
    return true
  }
  if (cut.kind === 'tube') {
    mv.pendingTube = cut.tube
    // a tube drawn later, in a worker (`interim`): what it draws meanwhile ends at the plane too, so the side that went and the side that stays are not both drawn whole
    // until it comes (the cut tube itself is the worker's: `Visuals.sendTubes`)
    if (interim) {
      const drawn = severGeometry(THREE, mesh.geometry, local)
      if (drawn.kind === 'cut') swapGeometry(mv, drawn.geometry)
    }
    when(mv, () => buildTube(THREE, mv))
  } else swapGeometry(mv, cut.geometry)
  if (solids) mesh.userData.solids = severSolids(THREE, solids, local)
  return true
}

/** The mesh drawn whole again (the world was reset): the solids its builder listed come back; the geometry and visibility go back with the mesh's own (`Visuals.restoreMesh`). */
export const unsever = (mv: MeshVis): void => {
  delete mv.pendingTube
  if (!mv.severed) return
  if (mv.severed.solids === undefined) delete mv.mesh.userData.solids
  else mv.mesh.userData.solids = mv.severed.solids
  delete mv.severed
}
