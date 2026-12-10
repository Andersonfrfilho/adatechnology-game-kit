import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import type { TestRoom } from '../src'
import { makeRoom } from './helpers'

// A bow's arrow flies an arc: it is in the air for a while after it leaves the string, falls under gravity on its way, strikes the shelf where the arc meets it (the shot of the material
// there, logged when it strikes) and stays in it; a bullet's straight line put an arrow's hit at the aim the moment the string was let go.

const ARROW = 'test-arrow'
const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** The host's arrow: a shaft 0.7 m long behind its point, at the origin, along +x. */
const arrowModel = (): { model: THREE.Object3D; axis: [number, number, number] } => {
  const model = new THREE.Group()
  model.name = ARROW
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.008, 0.008), new THREE.MeshBasicMaterial())
  shaft.position.x = -0.35
  model.add(shaft)
  return { model, axis: [1, 0, 0] }
}

const arrowsIn = (room: TestRoom): THREE.Object3D[] => room.scene.children.filter((child) => child.name === ARROW)

describe('an arrow flies its arc and stays where it strikes', () => {
  it('is in the air after the release, strikes the shelf 10 m off below the aim and is left in it', () => {
    const room = makeRoom({ projectileModel: (query) => (query.kind === 'arrow' ? arrowModel() : null), scenery: { table: null, shelf: null } })
    rooms.push(room)
    const shelf = room.spawn('shelf', [0, 0, -10], 0)
    room.look([0, 1.5, 0], [0, 1.5, -10])
    room.setTool('bow_compound')
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    const before = room.log.entries({ type: 'shoot' }).length
    room.use()
    room.update(1 / 60)
    expect(arrowsIn(room).length, 'the arrow left the string').toBe(1)
    expect(room.log.entries({ type: 'shoot' }).length, 'nothing struck yet: it is in the air').toBe(before)
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    const struck = room.log.entries({ type: 'shoot' }).slice(before)
    expect(struck.length).toBe(1)
    expect(struck[0]!.data?.['hits'], 'it struck the shelf').toBe(1)
    expect(struck[0]!.objectId).toBe(shelf.objectId)
    const arrow = arrowsIn(room)[0]!
    const at = arrow.position.clone()
    // 10 m at about 90 m/s: a ninth of a second, 6 cm under the aim, the point a little into the shelf
    expect(1.5 - at.y, 'it fell on its way').toBeGreaterThan(0.03)
    expect(at.z).toBeLessThan(-9.5)
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    expect(arrowsIn(room)[0]!.position.distanceTo(at), 'it stays where it struck').toBeLessThan(1e-6)
  }, 60000)

  it('shot level out past the arena, where the ground has no solid of its own, goes into the ground it reaches and stays there, not under it', () => {
    const room = makeRoom({ projectileModel: (query) => (query.kind === 'arrow' ? arrowModel() : null), scenery: { table: null, shelf: null } })
    rooms.push(room)
    room.look([0, 1.5, 10], [0, 1.5, 20])
    room.setTool('bow_compound')
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    room.use()
    for (let frame = 0; frame < 180; frame++) room.update(1 / 60)
    const arrows = arrowsIn(room)
    expect(arrows.length, 'it is still in the world').toBe(1)
    const at = arrows[0]!.position
    expect(at.z, 'it flew out past the arena (14 m)').toBeGreaterThan(20)
    // the point is a little into the ground, along an arrow coming down shallow
    expect(at.y, 'in the ground, not under it').toBeGreaterThan(-0.06)
    expect(at.y).toBeLessThan(0.01)
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    expect(arrowsIn(room)[0]!.position.distanceTo(at), 'it stays where it went in').toBeLessThan(1e-6)
  }, 60000)

  it('falls when what held it goes: the shelf broken round it lets it go, and it falls to what is under it', () => {
    const room = makeRoom({ projectileModel: (query) => (query.kind === 'arrow' ? arrowModel() : null), scenery: { table: null, shelf: null } })
    rooms.push(room)
    const shelf = room.spawn('shelf', [0, 0, -10], 0)
    room.look([0, 1.5, 0], [0, 1.5, -10])
    room.setTool('bow_compound')
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    room.use()
    for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
    const arrow = arrowsIn(room)[0]!
    const at = arrow.position.clone()
    expect(at.y, 'it is in the shelf, over the floor').toBeGreaterThan(1)
    // a blast at the arrow breaks the board it is in
    room.world.explode([at.x, at.y, at.z + 0.3], 400000, 3, 'player')
    expect(room.world.state(shelf.objectId)!.parts.some((part) => part.status === 'broken'), 'the shelf broke').toBe(true)
    for (let frame = 0; frame < 120; frame++) room.update(1 / 60)
    expect(at.y - arrow.position.y, 'it fell, not left in the air where the shelf was').toBeGreaterThan(0.5)
  }, 60000)
})
