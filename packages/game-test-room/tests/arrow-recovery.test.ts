import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'

// Arrows that do not break are taken back (owner, 2026-12-08): one stuck in a board is pulled out, one lying on the ground is picked up, and either goes back into the quiver: the bow
// gets the round back. What a broken one leaves, and every arrow taken back, leaves the world released (CLAUDE.md §8).

const ARROW = 'test-arrow'
const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The host's arrows, a shaft 0.7 m long behind the point along +x, each geometry counted until it is released. */
const counted = (): { live: Set<THREE.BufferGeometry>; model: () => { model: THREE.Object3D; axis: [number, number, number] } } => {
  const live = new Set<THREE.BufferGeometry>()
  return {
    live,
    model: () => {
      const model = new THREE.Group()
      model.name = ARROW
      const geometry = new THREE.BoxGeometry(0.7, 0.008, 0.008)
      live.add(geometry)
      geometry.addEventListener('dispose', () => live.delete(geometry))
      const shaft = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial())
      shaft.position.x = -0.35
      model.add(shaft)
      return { model, axis: [1, 0, 0] }
    },
  }
}

const arrowsIn = (room: TestRoom): THREE.Object3D[] => room.scene.children.filter((child) => child.name === ARROW)
const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const run = (room: TestRoom, frames: number): void => {
  for (let frame = 0; frame < frames; frame++) room.update(1 / 60)
}
/** Rounds the bow has: on the string and in reserve. */
const rounds = (room: TestRoom): number => room.tool.ammo + room.tool.reserve
/** The middle of an arrow's shaft. */
const middleOf = (arrow: THREE.Object3D): [number, number, number] => {
  const back = new THREE.Vector3(-0.35, 0, 0).applyQuaternion(arrow.quaternion).add(arrow.position)
  return [back.x, back.y, back.z]
}

const bowRoom = (arrows: ReturnType<typeof counted>): TestRoom => {
  const room = makeRoom({ projectileModel: (query) => (query.kind === 'arrow' ? arrows.model() : null), scenery: { table: null, shelf: null } })
  rooms.push(room)
  room.setTool('bow_compound')
  run(room, 60)
  return room
}

describe('arrows are taken back into the quiver', () => {
  it('one stuck in a board is pulled out and the bow has the round back', () => {
    const arrows = counted()
    const room = bowRoom(arrows)
    room.spawn('shelf', [0, 0, -4], 0)
    room.look([0, 1.5, 0], [0, 1.5, -4])
    room.use()
    run(room, 60)
    const [arrow] = arrowsIn(room)
    expect(arrow, 'it stuck in the shelf').toBeTruthy()
    expect(arrow!.position.z).toBeLessThan(-3.5)
    const before = rounds(room)
    room.look([0, 1.5, -2.2], middleOf(arrow!))
    press('KeyE')
    run(room, 120)
    expect(arrowsIn(room).length, 'it left the shelf').toBe(0)
    expect(rounds(room), 'back in the quiver').toBe(before + 1)
    expect(arrows.live.size, 'the arrow taken back is released').toBe(0)
  }, 60000)

  it('one that skipped off the ground lies there, and is picked up', () => {
    const arrows = counted()
    const room = bowRoom(arrows)
    room.look([0, 1.5, 0], [0, 0, -15])
    room.use()
    run(room, 240)
    const [arrow] = arrowsIn(room)
    expect(arrow, 'it lies on the ground').toBeTruthy()
    const at = arrow!.position.clone()
    expect(at.y, 'on the ground, not in it').toBeGreaterThan(-0.02)
    expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(arrow!.quaternion).y), 'lying flat').toBeLessThan(0.05)
    run(room, 60)
    expect(arrow!.position.distanceTo(at), 'it stays where it lies').toBeLessThan(1e-6)
    const before = rounds(room)
    const middle = middleOf(arrow!)
    room.look([middle[0], 1.5, middle[2] + 1.2], middle)
    press('KeyE')
    run(room, 120)
    expect(arrowsIn(room).length).toBe(0)
    expect(rounds(room)).toBe(before + 1)
  }, 60000)

  it('a bolt bent on the ground lies with its kink drawn, the shaft turned at the cut, and is picked up', () => {
    const piece = (name: string, length: number): { model: THREE.Object3D; length: number } => {
      const model = new THREE.Group()
      model.name = name
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(length, 0.008, 0.008), new THREE.MeshBasicMaterial())
      shaft.position.x = -length / 2
      model.add(shaft)
      return { model, length }
    }
    const arrows = counted()
    const room = makeRoom({
      projectileModel: (query) => (query.kind === 'arrow' ? arrows.model() : null),
      arrowPieces: (_model, at) => ({ front: piece('bolt-front', 0.7 * at), back: piece('bolt-back', 0.7 * (1 - at)), point: null }),
      scenery: { table: null, shelf: null },
    })
    rooms.push(room)
    room.setTool('crossbow')
    run(room, 60)
    room.look([0, 1.5, 0], [0, 0, -8])
    room.use()
    run(room, 200)
    const bent = room.scene.children.find((child) => child.name === 'arrow-bent')
    expect(bent, 'it lies bent').toBeTruthy()
    expect(arrowsIn(room).length, 'the straight one it was drawn from is gone').toBe(0)
    const back = bent!.children.find((child) => child.name === 'bolt-back')!
    expect((back.rotation.z * 180) / Math.PI, 'the kink shows').toBeGreaterThan(2)
    expect(back.position.x, 'turned about the cut behind the front piece').toBeCloseTo(-0.7 * 0.3, 6)
    const before = rounds(room)
    const middle = new THREE.Vector3(-0.2, 0, 0).applyQuaternion(bent!.quaternion).add(bent!.position)
    room.look([middle.x, 1.5, middle.z + 1.2], [middle.x, middle.y, middle.z])
    press('KeyE')
    run(room, 150)
    expect(room.scene.children.some((child) => child.name === 'arrow-bent'), 'it was taken back').toBe(false)
    expect(rounds(room)).toBe(before + 1)
  }, 60000)

  it('E with no arrow in the aim takes nothing back', () => {
    const arrows = counted()
    const room = bowRoom(arrows)
    const before = rounds(room)
    room.look([0, 1.5, 0], [0, 0, -2])
    press('KeyE')
    run(room, 30)
    expect(rounds(room)).toBe(before)
  }, 60000)

  it('many shots and pickups leave no arrow behind unreleased, and what stays in the world is bounded', () => {
    const arrows = counted()
    const room = bowRoom(arrows)
    room.spawn('shelf', [0, 0, -4], 0)
    for (let shot = 0; shot < 70; shot++) {
      room.look([0, 1.5, 0], [(shot % 7) * 0.1 - 0.3, shot % 2 === 0 ? 1.5 : 0, shot % 2 === 0 ? -4 : -12])
      room.use()
      run(room, 50)
      room.reload()
      run(room, 100)
    }
    const left = arrowsIn(room)
    expect(left.length, 'at most the kept ones stay').toBeLessThanOrEqual(48)
    expect(arrows.live.size, 'every arrow gone from the world was released').toBe(left.length)
    for (const arrow of left.slice(0, 5)) {
      const middle = middleOf(arrow)
      room.look([middle[0], 1.5, middle[2] + 1.2], middle)
      press('KeyE')
      run(room, 120)
    }
    expect(arrows.live.size).toBe(arrowsIn(room).length)
    room.clear()
    run(room, 2)
    expect(arrows.live.size, 'clearing the room releases every one').toBe(0)
  }, 120000)
})
