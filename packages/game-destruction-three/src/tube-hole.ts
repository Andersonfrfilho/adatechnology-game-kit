import type * as THREE_NS from 'three'

import { tubeGeometry, tubeOf, tubeRows } from '@adatechnology/game-shapes-three'

import { builtSolidsOf, type BuiltSolid } from './built-solids'
import type { MeshVis } from './internal'

/**
 * Whether a geometry draws a tube round its own y axis with its bore open (`userData.tube` of game-shapes-three `tubeGeometry`: the spun concrete pole of
 * game-urban-three): a block knocked out of its wall leaves a gap through the wall into the bore (`holeTubeMesh`), not a patch on a face.
 */
export const isTubeGeometry = (geometry: THREE_NS.BufferGeometry): boolean => tubeOf(geometry) !== null

/** Cells round a hole whose cover spalls off where the round went in (one ring of cells), and where what broke out flew out of the face (two: the scab is wider). */
const CRATER_REACH = 1
const SCAB_REACH = 2
/** Share of the outer ring of a crater that stays: its edge is ragged, not a square. */
const SPALL_PATCHY = 0.4
/** How deep the cover spalls, as a share of the wall at most (`tubeGeometry` stops it at the bars' half of it). */
const SPALL_DEPTH = 0.5

/** A number in [0, 1) fixed by `k`: the same crater from the same hole every time (no `Math.random` in a drawing). */
const spallHash = (k: number): number => {
  const x = Math.sin(k * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

/** How far, as a share of the wall, a block may lie off the wall and still be of it: a block of the world's grid sits a little off the round of the wall. */
const WALL_REACH = 1

/** The solids of the mesh with a gap's height taken out of the one it went through: that box splits into what stands under the gap and what over it. */
const solidsAround = (THREE: typeof THREE_NS, solids: readonly BuiltSolid[], center: THREE_NS.Vector3, bottom: number, top: number): BuiltSolid[] => {
  const local = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  return solids.flatMap((solid) => {
    const [cx, cy, cz] = solid.center
    const [hx, hy, hz] = solid.half
    turn.set(solid.rotation[0], solid.rotation[1], solid.rotation[2], solid.rotation[3]).invert()
    local.set(center.x - cx, center.y - cy, center.z - cz).applyQuaternion(turn)
    if (Math.abs(local.x) > hx || Math.abs(local.z) > hz || bottom >= cy + hy || top <= cy - hy) return [solid]
    const pieces: BuiltSolid[] = []
    const piece = (from: number, to: number): void => {
      if (to - from > 1e-3) pieces.push({ ...solid, center: [cx, (from + to) / 2, cz], half: [hx, (to - from) / 2, hz] })
    }
    piece(cy - hy, bottom)
    piece(top, cy + hy)
    return pieces
  })
}

/**
 * A block (world space: its centre and size) knocked out of the wall of a mesh drawn as a tube (`isTubeGeometry`): the cell of the tube's wall it was in (a side of
 * the tube, a row as high as the block) goes through the wall, the tube is built again with it open (`tubeGeometry`: the bore shows through it, the broken wall
 * closes its sides), and the solid of that side loses the gap's height (CLAUDE.md §12: nothing undrawn collides). False when the mesh is drawn from a shared host,
 * the block is not in its wall, or that cell was open already.
 */
export const holeTubeMesh = (THREE: typeof THREE_NS, mv: MeshVis, block: { readonly center: readonly number[]; readonly size: readonly number[] }, flight?: readonly number[]): boolean => {
  const mesh = mv.mesh
  const tube = tubeOf(mesh.geometry)
  if (!tube || mv.host || mv.range || mv.hidden || Array.isArray(mesh.material)) return false
  mesh.updateWorldMatrix(true, false)
  const at = new THREE.Vector3(block.center[0], block.center[1], block.center[2]).applyMatrix4(new THREE.Matrix4().copy(mesh.matrixWorld).invert())
  const { height: h, wall } = tube
  const n = Math.max(3, Math.floor(tube.segments))
  const outer = tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (at.y + h / 2)) / h
  const radius = Math.hypot(at.x, at.z)
  if (Math.abs(at.y) > h / 2 || radius < outer - wall * (1 + WALL_REACH) || radius > outer + wall * WALL_REACH) return false
  const cell = tube.gaps?.cell ?? Math.max(1e-3, block.size[1] ?? wall)
  const row = Math.min(tubeRows(tube, cell) - 1, Math.floor((at.y + h / 2) / cell))
  const turn = (Math.atan2(at.x, at.z) + Math.PI * 2) % (Math.PI * 2)
  const side = Math.min(n - 1, Math.floor((turn / (Math.PI * 2)) * n))
  const id = row * n + side
  const cells = tube.gaps?.cells ?? []
  if (cells.includes(id)) return false
  // the cover round the hole spalls off the outer face: the crater where a round went in, a wider scab where what broke out flew out of the face (`flight` along the
  // outward normal there), never through the wall (`tubeGeometry` keeps the bars' half of it)
  let outward = false
  if (flight) {
    const along = new THREE.Vector3(flight[0], flight[1], flight[2]).transformDirection(new THREE.Matrix4().copy(mesh.matrixWorld).invert())
    outward = along.x * at.x + along.z * at.z > 0
  }
  const spalls = new Map(tube.gaps?.spalls ?? [])
  const rows = tubeRows(tube, cell)
  const reach = outward ? SCAB_REACH : CRATER_REACH
  for (let dr = -reach; dr <= reach; dr++) {
    for (let ds = -reach; ds <= reach; ds++) {
      const r = row + dr
      if (r < 0 || r >= rows || (dr === 0 && ds === 0)) continue
      const near = Math.max(Math.abs(dr), Math.abs(ds))
      const other = r * n + (((side + ds) % n) + n) % n
      const seed = spallHash(other * 7919 + id)
      // the ring next to the hole goes all round it; the one past it only in places, so the edge of the crater is ragged
      if (near > 1 && seed < SPALL_PATCHY) continue
      const depth = wall * SPALL_DEPTH * (0.5 + 0.5 * spallHash(other * 104729 + id * 31) - 0.25 * (near - 1))
      if (depth > (spalls.get(other) ?? 0)) spalls.set(other, depth)
    }
  }
  spalls.delete(id)
  const cut = tubeGeometry(THREE, tube, { cell, cells: [...cells, id], spalls: [...spalls] })
  mv.severed ??= { solids: mesh.userData.solids }
  const solids = builtSolidsOf(mesh)
  if (mv.ownGeo) mesh.geometry.dispose()
  mesh.geometry = cut
  mv.ownGeo = true
  mv.work = new Float32Array(cut.getAttribute('position').array as ArrayLike<number>)
  mv.shapeVersion++
  if (solids) {
    // the middle of the cell, in the middle of the wall: inside the box of its side
    const middle = (side + 0.5) / n * Math.PI * 2
    const bottom = -h / 2 + row * cell, top = Math.min(h / 2, bottom + cell)
    const y = (bottom + top) / 2
    const mid = tube.radiusBottom + ((tube.radiusTop - tube.radiusBottom) * (y + h / 2)) / h - wall / 2
    mesh.userData.solids = solidsAround(THREE, solids, new THREE.Vector3(mid * Math.sin(middle), y, mid * Math.cos(middle)), bottom, top)
  }
  return true
}
