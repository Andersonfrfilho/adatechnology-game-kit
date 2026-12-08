import type { ShapeSolid } from '@adatechnology/game-shapes'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { cases } from './catalog-cases'

/** How far (m) out of its solid a vertex may be: the float of the baked positions. */
const SLACK = 1e-3

/** The meshes of a built piece with the solids they carry. */
const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const out: THREE.Mesh[] = []
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) out.push(object as THREE.Mesh)
  })
  return out
}

/**
 * What is wrong with the solids of a mesh, if anything: a vertex no solid holds, a vertex two primitives claim, a vertex outside the solids of the primitive that claims it.
 * A hollow lathe is several solids (a ring of boxes) that all carry the primitive's vertex range: its vertices need only be inside one of them, and a ring's chord sags from
 * the drawn wall, so a vertex on the wall may stand that far (`ringSag`, from the boxes' own size) outside the box that is nearest it.
 */
const faultsOf = (mesh: THREE.Mesh): string[] => {
  // what fills the joints (the mortar round the bricks) is drawn apart and holds nothing: a body goes through it, so it carries no solid
  if (mesh.userData.destructionPassable === true) return mesh.userData.solids === undefined ? [] : [`${mesh.name}: a passable mesh with solids`]
  const solids = mesh.userData.solids as readonly ShapeSolid[] | undefined
  const positions = mesh.geometry.getAttribute('position')
  if (!solids) return [`${mesh.name}: no solids`]
  const out: string[] = []
  const claimed = new Uint8Array(positions.count)
  const turns = solids.map((solid) => new THREE.Quaternion(solid.rotation[0], solid.rotation[1], solid.rotation[2], solid.rotation[3]).invert())
  const point = new THREE.Vector3()
  const outsideBy = (solid: ShapeSolid, n: number, v: number): number => {
    point.set(positions.getX(v) - solid.center[0], positions.getY(v) - solid.center[1], positions.getZ(v) - solid.center[2]).applyQuaternion(turns[n]!)
    return Math.max(Math.abs(point.x) - solid.half[0], Math.abs(point.y) - solid.half[1], Math.abs(point.z) - solid.half[2])
  }
  const primitives = new Map<string, number[]>()
  solids.forEach((solid, n) => primitives.set(`${solid.vertexStart}:${solid.vertexCount}`, [...(primitives.get(`${solid.vertexStart}:${solid.vertexCount}`) ?? []), n]))
  for (const group of primitives.values()) {
    const first = solids[group[0]!]!
    if (first.vertexCount === 0) out.push(`${mesh.name}: solid ${group[0]} (${first.kind}) has no vertex`)
    const ring = group.filter((n) => solids[n]!.kind === 'lathe').map((n) => solids[n]!)
    const axisX = ring.reduce((sum, solid) => sum + solid.center[0], 0) / Math.max(1, ring.length)
    const axisZ = ring.reduce((sum, solid) => sum + solid.center[2], 0) / Math.max(1, ring.length)
    // the chord a ring box's outer face is: its corners stand on the wall's outer radius, its middle `sag` nearer the axis
    const ringSag = Math.max(0, ...ring.map((solid) => {
      const face = Math.hypot(solid.center[0] - axisX, solid.center[2] - axisZ) + solid.half[2]
      return Math.hypot(face, solid.half[0]) - face
    }))
    let outside = 0
    for (let v = first.vertexStart; v < first.vertexStart + first.vertexCount; v++) {
      claimed[v]!++
      if (Math.min(...group.map((n) => outsideBy(solids[n]!, n, v))) > SLACK + ringSag) outside++
    }
    if (outside > 0) out.push(`${mesh.name}: ${outside} vertices outside the solids ${group.join(',')} (${first.kind})`)
  }
  const unclaimed = claimed.reduce((count, times) => count + (times === 0 ? 1 : 0), 0)
  const twice = claimed.reduce((count, times) => count + (times > 1 ? 1 : 0), 0)
  if (unclaimed > 0) out.push(`${mesh.name}: ${unclaimed} vertices in no solid`)
  if (twice > 0) out.push(`${mesh.name}: ${twice} vertices in two solids`)
  return out
}

// spec 019 A3: a physics engine holds a piece by the solids its mesh carries, so they must be the whole of what is drawn and nothing else
describe('every piece of the catalogue carries the solids it was drawn with', () => {
  it.each(cases)('%s: every mesh has its solids, each vertex in one of them and inside it', (_name, build) => {
    // a piece drawn with no mesh of the mesh api (a run of conduit is a cord) has nothing to carry
    const meshes = meshesOf(build())
    expect(meshes.flatMap(faultsOf)).toEqual([])
  })
})
