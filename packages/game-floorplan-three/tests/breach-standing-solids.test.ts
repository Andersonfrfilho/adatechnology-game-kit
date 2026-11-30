import { createDestruction } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'

import { wallPiece } from '../src'
import { mergeSpans } from '../src/destruction/standing-solids'
import { fakeDocument } from './helpers/fake-document'
import { THREE } from './helpers/houses'

type Solid = { center: number[]; half: number[]; rotation: number[] }
type Listed = { v0: number; v1: number; solids: Solid[] }

/** Whether a world point is inside one of the boxes a mesh lists (its own space). */
const inside = (mesh: THREE.Mesh, solids: readonly Solid[], world: THREE.Vector3): boolean => {
  const local = mesh.worldToLocal(world.clone())
  return solids.some((s) => [0, 1, 2].every((k) => Math.abs(local.getComponent(k) - s.center[k]!) <= s.half[k]! + 1e-6))
}

describe('the wall the breach draws again lists what still stands of it, for an engine to collide with', () => {
  it('after rifle rounds at one place: the plain wall is collapsed and its range lists boxes over the wall, open only where the units came out', () => {
    const piece = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } })
    const world = createDestruction({ seed: 1 })
    const id = world.add(piece.spec, { id: 'target' })
    const root = piece.build(THREE)
    root.updateMatrixWorld(true)
    const follower = piece.follow(root, world, id)!
    for (let shot = 0; shot < 6; shot++) world.shoot([0.4, 1.4, 5], [0, 0, -1], 2100, 7.62, 'test')
    follower.update()
    root.updateMatrixWorld(true)
    const taken: { mesh: THREE.Mesh; listed: Listed[] }[] = []
    root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && Array.isArray(mesh.userData.drawnSolids)) taken.push({ mesh, listed: mesh.userData.drawnSolids as Listed[] })
    })
    expect(taken.length).toBeGreaterThan(0)
    const [{ mesh, listed }] = taken
    expect((mesh.userData.collapsedRanges as unknown[]).length).toBeGreaterThan(0)
    const solids = listed.flatMap((entry) => entry.solids)
    // a whole wall with a hole is a few boxes, not one per brick
    expect(solids.length).toBeGreaterThan(1)
    expect(solids.length).toBeLessThan(60)
    // the wall stands away from the hole: a metre to each side, near the top and near the foot of it
    for (const [x, y] of [[-3, 1.4], [3, 1.4], [0.4, 2.5], [-2, 0.5]] as const) expect(inside(mesh, solids, new THREE.Vector3(x, y, 0)), `${x}, ${y}`).toBe(true)
    // and is open where the rounds took the units out
    const hole = world.raycast([0.4, 1.4, 5], [0, 0, -1], 10)
    if (!hole) expect(inside(mesh, solids, new THREE.Vector3(0.4, 1.4, 0))).toBe(false)
    follower.dispose()
  })

  it('merges a row of bricks into one run and alike rows into one box', () => {
    const row = (y0: number) => [0, 0.2, 0.4].map((a) => ({ a, b: a + 0.19, y0, y1: y0 + 0.09 }))
    const [box, ...rest] = mergeSpans([...row(0), ...row(0.1), ...row(0.2)])
    expect(rest).toEqual([])
    expect(box!.a).toBeCloseTo(0)
    expect(box!.b).toBeCloseTo(0.59)
    expect(box!.y1).toBeCloseTo(0.29)
  })
})
