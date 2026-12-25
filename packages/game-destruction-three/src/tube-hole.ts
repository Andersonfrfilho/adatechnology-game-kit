import type * as THREE_NS from 'three'

import type { Hole } from '@adatechnology/game-contracts'
import { tubeGeometry, tubeGeometryOf, tubeOf, type TubeArrays, type TubeCrater, type TubeData, type TubeHole } from '@adatechnology/game-shapes-three'

import { builtSolidsOf, type BuiltSolid } from './built-solids'
import type { MeshVis } from './internal'

/**
 * Whether a geometry draws a tube round its own y axis with its bore open (`userData.tube` of game-shapes-three `tubeGeometry`: the spun concrete pole of
 * game-urban-three): a block knocked out of its wall leaves a gap through the wall into the bore (`holeTubeMesh`), not a patch on a face.
 */
export const isTubeGeometry = (geometry: THREE_NS.BufferGeometry): boolean => tubeOf(geometry) !== null

/**
 * A round's crater in a face of a tube's wall: its radius in calibres of the hole the world gives (the hole of a brittle part is 1.5 calibres, `ballistic`; the
 * crater of a member 3.4 calibres, `MEMBER_CRATER_CALIBRES` of game-destruction), and its depth as a share of the wall. Where it came out the scab is wider (the cone
 * of a punched slab, ~45°, over the wall) and deeper: an entry and an exit of one round meet through the wall, a small hole at the bottom of two cones.
 */
const CRATER_HOLES = 3.4 / 1.5
const SCAB_WIDER = 1.8
const CRATER_DEPTH = 0.42
const SCAB_DEPTH = 0.6
/** The scab a block that blew out of the face leaves round it (a charge, not a round): as wide as the block and a half, a third of the wall deep. */
const BLOWN_SCAB = 1.5
const BLOWN_DEPTH = 0.35

/** A number in [0, 1) fixed by the numbers: the same crater from the same hole every time (no `Math.random` in a drawing). */
const seedOf = (...xs: readonly number[]): number => {
  let k = 0
  for (const x of xs) k = k * 31.7 + x * 1000.3
  const v = Math.sin(k * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

/** How far, as a share of the wall, a block may lie off the wall and still be of it: a block of the world's grid sits a little off the round of the wall. */
const WALL_REACH = 1

/** The least width (m) of a side's box a gap takes a strip off, and of the strip of wall it leaves standing that is still held as a box: under it the torn edge is all there is. */
const LEAST_STRIP = 0.015

/** The solids that were cut side by side by gaps one over the other put together again: the strips of wall left beside them are one box up the wall, not one a gap. */
const stacked = (solids: readonly BuiltSolid[]): BuiltSolid[] => {
  const out: BuiltSolid[] = []
  const near = (a: readonly number[], b: readonly number[], keys: readonly number[]): boolean => keys.every((k) => Math.abs(a[k]! - b[k]!) < 1e-3)
  for (const solid of solids) {
    const k = out.findIndex((o) => o.kind === solid.kind && near(o.center, solid.center, [0, 2]) && near(o.half, solid.half, [0, 2]) && near(o.rotation, solid.rotation, [0, 1, 2, 3]) && Math.abs(Math.abs(o.center[1] - solid.center[1]) - o.half[1] - solid.half[1]) < 1e-3)
    if (k < 0) {
      out.push(solid)
      continue
    }
    const o = out[k]!
    const low = Math.min(o.center[1] - o.half[1], solid.center[1] - solid.half[1]), high = Math.max(o.center[1] + o.half[1], solid.center[1] + solid.half[1])
    out[k] = { ...o, center: [o.center[0], (low + high) / 2, o.center[2]], half: [o.half[0], (high - low) / 2, o.half[2]] }
  }
  return out
}

/**
 * The solids of the mesh with a gap taken out of the wall they hold: `angle` round the tube and `width` along it, from `bottom` to `top`, on the middle of the wall (`mid`
 * from the axis). A side's box it goes through splits into what stands under the gap, over it, and beside it: the wall still drawn there is still collided with
 * (taking the whole width of the side left teeth of wall 11 cm long that sank into the ground where the pole lay).
 */
const solidsAround = (THREE: typeof THREE_NS, solids: readonly BuiltSolid[], gap: { readonly angle: number; readonly width: number; readonly mid: number; readonly bottom: number; readonly top: number }): BuiltSolid[] => {
  const { angle, width, mid, bottom, top } = gap
  const local = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const back = new THREE.Quaternion()
  const half = width / 2 / mid
  let cut = false
  const out = solids.flatMap((solid) => {
    const [cx, cy, cz] = solid.center
    const [hx, hy, hz] = solid.half
    if (bottom >= cy + hy || top <= cy - hy) return [solid]
    turn.set(solid.rotation[0], solid.rotation[1], solid.rotation[2], solid.rotation[3])
    back.copy(turn).invert()
    // a point of the middle of the wall in the box's frame, `d` round from the middle of the gap
    const at = (d: number): THREE_NS.Vector3 => local.set(mid * Math.sin(angle + d) - cx, 0, mid * Math.cos(angle + d) - cz).applyQuaternion(back)
    // the point of the gap nearest the middle of the box's side: in the box, or the gap is of another wall
    const aside = Math.atan2(cx, cz) - angle
    if (Math.abs(at(Math.max(-half, Math.min(half, Math.atan2(Math.sin(aside), Math.cos(aside))))).z) > hz) return [solid]
    const one = at(-half).x, other = at(half).x
    const from = Math.max(-hx, Math.min(one, other)), to = Math.min(hx, Math.max(one, other))
    if (to - from < Math.min(LEAST_STRIP, 2 * hx)) return [solid]
    cut = true
    const pieces: BuiltSolid[] = []
    const piece = (x0: number, x1: number, y0: number, y1: number): void => {
      if (y1 - y0 <= 1e-3) return
      local.set((x0 + x1) / 2, 0, 0).applyQuaternion(turn)
      pieces.push({ ...solid, center: [cx + local.x, (y0 + y1) / 2, cz + local.z], half: [(x1 - x0) / 2, (y1 - y0) / 2, hz] })
    }
    const low = Math.max(cy - hy, bottom), high = Math.min(cy + hy, top)
    piece(-hx, hx, cy - hy, low)
    piece(-hx, hx, high, cy + hy)
    if (from + hx >= LEAST_STRIP) piece(-hx, from, low, high)
    if (hx - to >= LEAST_STRIP) piece(to, hx, low, high)
    return pieces
  })
  return cut ? stacked(out) : out
}

/** The tube a mesh draws, when it is a tube the renderer may build again (`holeTubeMesh`, `craterTubeMesh`): with the gaps asked of it and not built yet, if any. */
const ownTube = (mv: MeshVis): TubeData | null => {
  const mesh = mv.mesh
  const tube = mv.pendingTube ?? tubeOf(mesh.geometry)
  if (!tube || mv.host || mv.range || mv.hidden || Array.isArray(mesh.material)) return null
  mesh.updateWorldMatrix(true, false)
  return tube
}

/**
 * When the mesh is drawn again with the gaps asked of it (`pendingTube`): at once (`buildTube`), or once at the end of the renderer's batch of events (`Visuals.deferTube`), so
 * a round's entry, its exit and the block it knocked out build the tube once, not three times (a stretch broken all over cost 0.7 s a build: a PKM burst rebuilt it
 * some forty times a second).
 */
export type TubeBuild = (mv: MeshVis, build: () => void) => void
const buildNow: TubeBuild = (_mv, build) => build()

/** The tube with `gaps` asked of the mesh: drawn now or later as `when` says, the solids it collides by kept as its builder listed them before (put back on restore). */
const rebuild = (THREE: typeof THREE_NS, mv: MeshVis, tube: TubeData, holes: readonly TubeHole[], craters: readonly TubeCrater[], when: TubeBuild): void => {
  mv.severed ??= { solids: mv.mesh.userData.solids }
  const { gaps: _gaps, ...shape } = tube
  mv.pendingTube = { ...shape, gaps: { holes, craters } }
  when(mv, () => buildTube(THREE, mv))
}

/** The mesh drawn again as the tube asked of it (`pendingTube`, `tubeGeometry`); nothing when nothing is asked (built already, or the mesh was restored since). */
export const buildTube = (THREE: typeof THREE_NS, mv: MeshVis): void => {
  const tube = mv.pendingTube
  if (!tube) return
  delete mv.pendingTube
  const { gaps, ...shape } = tube
  swapGeometry(mv, tubeGeometry(THREE, shape, gaps))
}

/**
 * The mesh drawn as `tube` from its arrays made elsewhere (`shapes.tube` in a worker: game-shapes `tubeArrays`), when `tube` is still the one asked of it (`pendingTube`); false
 * when the mesh was asked another since, or restored. The same geometry `buildTube` makes.
 */
export const takeTube = (THREE: typeof THREE_NS, mv: MeshVis, tube: TubeData, arrays: TubeArrays): boolean => {
  if (mv.pendingTube !== tube) return false
  delete mv.pendingTube
  const { gaps, ...shape } = tube
  swapGeometry(mv, tubeGeometryOf(THREE, arrays, shape, gaps))
  return true
}

/** The mesh drawn by `geometry` from now on (its own, the one before freed when it was its own): what bends, dents and measures it starts over from it. */
export const swapGeometry = (mv: MeshVis, geometry: THREE_NS.BufferGeometry): void => {
  const mesh = mv.mesh
  if (mv.ownGeo) mesh.geometry.dispose()
  mesh.geometry = geometry
  mv.ownGeo = true
  mv.work = new Float32Array(geometry.getAttribute('position').array as ArrayLike<number>)
  mv.shapeVersion++
}

/** The tube a mesh is drawn as, or is to be drawn as with the gaps asked of it since (`pendingTube`); null for a mesh that is not its own tube (a range of a merged mesh). */
export const tubeDataOf = (mv: MeshVis): TubeData | null => (mv.host || mv.range ? null : (mv.pendingTube ?? tubeOf(mv.mesh.geometry)))

/**
 * Blocks (world space: centre and size) knocked out of the wall of a mesh drawn as a tube (`isTubeGeometry`): each opens the wall where it was (`TubeHole`: its angle
 * round the tube, its width along it, its heights), the tube is built again once with them (`tubeGeometry`: a broken, rounded edge, the bore showing), and the solid
 * of that side loses the block's height (CLAUDE.md §12: nothing undrawn collides). A block that blew out of the face (`flight` outward, a charge) scabs the cover
 * round it. The craters of the rounds that wore the new blocks through (`roundsIn`: those the renderer drew on the mesh's damage mask, not in the tube) go into the tube
 * with them, so the gap's edge is their cones'. False when the mesh is drawn from a shared host, or no block was in its wall that was not open already.
 */
export const holeTubeMesh = (
  THREE: typeof THREE_NS,
  mv: MeshVis,
  blocks: ReadonlyArray<{ readonly center: readonly number[]; readonly size: readonly number[] }>,
  flight?: readonly number[],
  when: TubeBuild = buildNow,
  roundsIn?: (holes: readonly TubeHole[], tube: TubeData) => readonly TubeCrater[],
): boolean => {
  const tube = ownTube(mv)
  if (!tube) return false
  const mesh = mv.mesh
  const toLocal = new THREE.Matrix4().copy(mesh.matrixWorld).invert()
  const { height: h, wall } = tube
  const offset = tube.offset ?? 0
  const holes = [...(tube.gaps?.holes ?? [])]
  const craters = [...(tube.gaps?.craters ?? [])]
  let solids = builtSolidsOf(mesh)
  let added = 0
  for (const block of blocks) {
    // from the tube's own middle (`TubeShape.offset`: a tube cut through keeps its mesh's frame)
    const at = new THREE.Vector3(block.center[0], block.center[1], block.center[2]).applyMatrix4(toLocal)
    at.y -= offset
    const outer = tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (at.y + h / 2)) / h
    const radius = Math.hypot(at.x, at.z)
    if (Math.abs(at.y) > h / 2 || radius < outer - wall * (1 + WALL_REACH) || radius > outer + wall * WALL_REACH) continue
    const angle = Math.atan2(at.x, at.z)
    // the block's extent along the round there (its box seen from the axis), and its own height
    const sx = block.size[0] ?? wall, sy = block.size[1] ?? wall, sz = block.size[2] ?? wall
    const width = Math.abs(Math.cos(angle)) * sx + Math.abs(Math.sin(angle)) * sz
    const hole: TubeHole = { angle, width, y0: Math.max(-h / 2, at.y - sy / 2), y1: Math.min(h / 2, at.y + sy / 2) }
    if (holes.some((o) => Math.abs(o.angle - hole.angle) < 1e-4 && Math.abs(o.y0 - hole.y0) < 1e-4)) continue
    holes.push(hole)
    added++
    if (flight) {
      const along = new THREE.Vector3(flight[0], flight[1], flight[2]).transformDirection(toLocal)
      if (along.x * at.x + along.z * at.z > 0) craters.push({ angle, y: at.y, radius: BLOWN_SCAB * Math.max(width, sy), depth: wall * BLOWN_DEPTH, face: 1, seed: seedOf(at.x, at.y, at.z), exit: true })
    }
    if (solids) {
      solids = solidsAround(THREE, solids, { angle, width, mid: outer - wall / 2, bottom: hole.y0 + offset, top: hole.y1 + offset })
    }
  }
  if (added === 0) return false
  // the craters of the rounds that wore the blocks through (kept on the mesh's damage mask, `TubeMask`, not in the tube): the edge of the gap is their cones'
  if (roundsIn) craters.push(...roundsIn(holes.slice(holes.length - added), tube))
  rebuild(THREE, mv, tube, holes, craters, when)
  if (solids) mesh.userData.solids = solids
  return true
}

/**
 * The crater a round left where it went into a face of a tube's wall, or the scab where it came out (`exit`) (world point, the hole's `diameter` the world gives): the
 * cover crushed round it, ragged, in the face the point is on (the outer face, or the bore's from inside); craters that overlap merge, and an entry and an exit that
 * meet open the wall. The collision keeps the wall: a crater does not go through it (`holeTubeMesh` takes out what does). With the round's `caliber` and how deep it
 * went (`penetration`, the world's `Hole`) the entry crushes a tunnel as wide as the round in the middle of its crater, and a round that went in less than the crater's
 * depth leaves a crater only that deep (modified NDRC, Kennedy 1976: under two calibres in, the crater is the whole of it). False when the mesh is not its own tube or
 * the point is off its wall.
 */
export const craterTubeMesh = (THREE: typeof THREE_NS, mv: MeshVis, point: readonly number[], diameter: number, exit: boolean, round: Pick<Hole, 'caliber' | 'penetration'> = {}, when: TubeBuild = buildNow): boolean => {
  const found = tubeCraterAt(THREE, mv, point, diameter, exit, round)
  if (!found) return false
  const { tube, crater } = found
  rebuild(THREE, mv, tube, tube.gaps?.holes ?? [], [...(tube.gaps?.craters ?? []), crater], when)
  return true
}

/**
 * The crater `craterTubeMesh` asks of the tube `mv` draws for a round at the world `point` (its entry, or its scab with `exit`), with that tube; null when the mesh is
 * not its own tube or the point is off its wall. Read from the tube's shape alone (`userData.tube`, or the tube asked): no face of the drawing is read.
 */
export const tubeCraterAt = (THREE: typeof THREE_NS, mv: MeshVis, point: readonly number[], diameter: number, exit: boolean, round: Pick<Hole, 'caliber' | 'penetration'> = {}): { readonly tube: TubeData; readonly crater: TubeCrater } | null => {
  const tube = ownTube(mv)
  if (!tube || !(diameter > 0)) return null
  const mesh = mv.mesh
  const at = new THREE.Vector3(point[0], point[1], point[2]).applyMatrix4(new THREE.Matrix4().copy(mesh.matrixWorld).invert())
  at.y -= tube.offset ?? 0
  const { height: h, wall } = tube
  const outer = tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (at.y + h / 2)) / h
  const radius = Math.hypot(at.x, at.z)
  if (Math.abs(at.y) > h / 2 || radius < outer - wall * (1 + WALL_REACH) || radius > outer + wall * WALL_REACH) return null
  const crater: TubeCrater = {
    angle: Math.atan2(at.x, at.z),
    y: at.y,
    radius: diameter * CRATER_HOLES * (exit ? SCAB_WIDER : 1),
    depth: exit ? wall * SCAB_DEPTH : Math.min(wall * CRATER_DEPTH, round.penetration ?? Infinity),
    face: radius > outer - wall / 2 ? 1 : -1,
    seed: seedOf(at.x, at.y, at.z, exit ? 1 : 0),
    exit,
    ...(round.caliber === undefined ? {} : { caliber: round.caliber }),
    ...(exit || round.penetration === undefined ? {} : { penetration: round.penetration }),
  }
  return { tube, crater }
}

/** Whether `mv` draws a tube of its own the renderer may break (`ownTube`): not a range of a merged mesh, not hidden, one material. */
export const isOwnTube = (mv: MeshVis): boolean => ownTube(mv) !== null
