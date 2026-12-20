// @vitest-environment happy-dom
import '../../../test-support/canvas-2d'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { makeHousesRoom } from './houses-scene-helper'

type Room = Awaited<ReturnType<typeof makeHousesRoom>>

/**
 * The box (world) of each drawn part of the object's id, wherever its meshes are now (in the object or in a piece cut off it). A part the cut parted in two (`mast_1` and
 * `mast_1.cut1`, game-destruction `partAtCut`) counts as one: both halves together. Only the part's own drawing, vertex by vertex: the marks hung on it (`destructionDebris`) are no body.
 */
function partHeights(room: Room, parts: ReadonlySet<string>, near: readonly [number, number]): Map<string, THREE.Box3> {
  const out = new Map<string, THREE.Box3>()
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  const scene = room.world.view.scene
  scene.updateMatrixWorld(true)
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh
    const drawn: unknown = object.userData.destructionPart
    const part = typeof drawn === 'string' ? drawn.replace(/\.cut\d+$/, '') : undefined
    if (!mesh.isMesh || part === undefined || !parts.has(part) || !mesh.visible || object.userData.destructionDebris) return
    // its vertices where they are drawn (the box of its geometry turned with it would grow with the turn, and a stretch drawn again after a cut is turned otherwise)
    box.makeEmpty()
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) box.expandByPoint(point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
    if (box.isEmpty() || Math.hypot((box.min.x + box.max.x) / 2 - near[0], (box.min.z + box.max.z) / 2 - near[1]) > 4) return
    out.set(part, (out.get(part) ?? new THREE.Box3()).union(box))
  })
  return out
}

/**
 * A street thing (a pole, a tree) is a box of the street (`StreetSite.solids`) while the instances or the merged lot draw it. Touched, the renderer draws it as an object of its
 * own and collides it by its drawn parts: a box of the whole height kept beside them is an invisible body. A top cut off the member is born inside it, so the engine threw it up
 * out of it (a pole's top rose 4.19 m in the frame of the cut) and it stayed up there, held by nothing drawn (CLAUDE.md §12).
 */
describe('a member cut on the street', () => {
  it.each([
    ['net:', 'mast'],
    ['tree:', 'trunk'],
  ])('a %s touched is no box of the street any more: it collides by its own drawn parts', async (kind) => {
    const room = await makeHousesRoom({ withStreet: true })
    const { world } = room.world.destruction
    const solid = room.site!.solids!().find((entry) => String(entry.key).startsWith(kind))!
    const [x, , z] = solid.center
    const hit = world.raycast([x, 1, z - 3], [0, 0, 1], 3.5)!
    expect(hit.object).toBe(solid.key)
    world.hit(hit.object, { type: 'ballistic', point: hit.point, direction: [0, 0, 1], energy: 500, caliber: 9, mass: 0.008 })
    room.step(5)
    // still standing, still in the world: only the box that stood in for its drawing is gone
    expect(world.has(String(solid.key))).toBe(true)
    expect(room.site!.solids!().map((entry) => entry.key)).not.toContain(solid.key)
  }, 600000)

  it('the top cut off a pole is where it stood in the frame of the cut, and never goes up', async () => {
    const room = await makeHousesRoom({ withStreet: true, bodied: true })
    const { world, renderer } = room.world.destruction
    const solid = room.site!.solids!().find((entry) => String(entry.key).startsWith('net:'))!
    const id = String(solid.key)
    const [x, , z] = solid.center
    const masts = new Set(world.state(id)!.parts.map((part) => part.id).filter((part) => part.startsWith('mast')))
    // touched first, as a shot does: its own drawing takes the place of the instances
    const touch = world.raycast([x, 1, z - 3], [0, 0, 1], 3.5)!
    world.hit(touch.object, { type: 'ballistic', point: touch.point, direction: [0, 0, 1], energy: 500, caliber: 9, mass: 0.008 })
    room.step(5)
    const stood = partHeights(room, masts, [x, z])
    const top = Math.max(...[...stood.values()].map((box) => box.max.y))
    expect(top).toBeGreaterThan(5)
    // the stretch above the foot taken out by blows, a frame at a time, until what stands above it comes off: where the top was in the frame before and in the frame of the cut
    let before = stood
    let cut: Map<string, THREE.Box3> | null = null
    for (let frame = 0; frame < 40 * 30 && !cut; frame++) {
      if (frame % 30 === 0) world.hitPart(id, 'mast_1', { type: 'blunt', point: [x, 1.5, z], direction: [1, 0, 0], energy: 2e6, mass: 2000 })
      room.step(1)
      if (renderer.pieces().some((piece) => world.state(piece.objectId)?.parts.some((part) => part.id === 'mast_2'))) cut = partHeights(room, masts, [x, z])
      else before = partHeights(room, masts, [x, z])
    }
    expect(cut).not.toBeNull()
    // a top born inside the street's box of the whole pole was thrown out of it in that frame: 0.36 m aside here, 4.19 m up on the page
    // (how far any part is drawn past the box it was drawn in the frame before: the blow of that frame crushes concrete off it and its box shrinks, a part moved
    // goes past it on some side)
    let jump = 0
    for (const [part, box] of cut!) {
      const was = before.get(part)
      if (was) for (const k of ['x', 'y', 'z'] as const) jump = Math.max(jump, was.min[k] - box.min[k], box.max[k] - was.max[k])
    }
    expect(jump).toBeLessThan(0.02)
    let highest = -Infinity
    for (let frame = 0; frame < 15 * 30; frame++) {
      room.step(1)
      highest = Math.max(highest, ...[...partHeights(room, masts, [x, z]).values()].map((box) => box.max.y))
    }
    // no part of it was ever above where it stood
    expect(highest).toBeLessThan(top + 0.05)
  }, 900000)
})
