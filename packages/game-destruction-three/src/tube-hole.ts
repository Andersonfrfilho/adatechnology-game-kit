import type * as THREE_NS from 'three'

import { tubeGeometry, tubeOf, tubeRows } from '@adatechnology/game-shapes-three'

import { builtSolidsOf, type BuiltSolid } from './built-solids'
import type { MeshVis } from './internal'

/**
 * Whether a geometry draws a tube round its own y axis with its bore open (`userData.tube` of game-shapes-three `tubeGeometry`: the spun concrete pole of
 * game-urban-three): a block knocked out of its wall leaves a gap through the wall into the bore (`holeTubeMesh`), not a patch on a face.
 */
export const isTubeGeometry = (geometry: THREE_NS.BufferGeometry): boolean => tubeOf(geometry) !== null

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
export const holeTubeMesh = (THREE: typeof THREE_NS, mv: MeshVis, block: { readonly center: readonly number[]; readonly size: readonly number[] }): boolean => {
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
  const cut = tubeGeometry(THREE, tube, { cell, cells: [...cells, id] })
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
