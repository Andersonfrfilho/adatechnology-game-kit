import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { casingCollider, magazineCollider } from '../src/engine-loose'
import type { LooseCollider } from '../src/engine-loose'
import { createFalling } from '../src/fx/falling'

const DT = 1 / 60
const RADIUS = 0.005
const engine = await createJoltEngine()

/** A piece let go of at 1.2 m by a gun on a body that walks away at 2 m/s; `space` is the body. */
const letGo = (world: ReturnType<typeof engine.createWorld> | null, collider: LooseCollider) => {
  const space = new THREE.Group(), gun = new THREE.Group(), piece = new THREE.Group()
  space.position.set(3, 0, -2)
  space.rotation.y = 0.7
  space.add(gun)
  gun.add(piece)
  const falling = createFalling(THREE, piece, { radius: RADIUS, collider: () => collider, loose: { world: () => world, space: () => space } })
  const place = { position: new THREE.Vector3(0.1, 1.2, 0.4), quaternion: new THREE.Quaternion() }
  const inverse = { position: place.position.clone().negate(), quaternion: new THREE.Quaternion() }
  gun.position.copy(place.position)
  const at = new THREE.Vector3()
  const where = (): THREE.Vector3 => {
    falling.lay(inverse)
    space.updateMatrixWorld(true)
    return piece.getWorldPosition(at).clone()
  }
  falling.leave(place, new THREE.Vector3(0, 0, 0.5), 4)
  const run = (seconds: number, walks = 0): number[] => {
    const heard: number[] = []
    for (let t = 0; t < seconds; t += DT) {
      space.position.x += walks * DT
      world?.step(DT)
      const speed = falling.update(DT)
      if (speed > 0) heard.push(speed)
    }
    return heard
  }
  return { falling, piece, where, run }
}

const floorWorld = () => {
  const world = engine.createWorld({ gravity: [0, -9.81, 0] })
  world.createBody({ shape: { kind: 'box', half: [20, 0.5, 20] }, motion: 'static', position: [0, -0.5, 0], material: { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0.1 }, user: 1 })
  return world
}

describe('a piece the hands let go of', () => {
  for (const [name, collider] of [['a case', casingCollider(RADIUS, 0.019)], ['a magazine', magazineCollider([0.035, 0.12, 0.022], [0, -0.06, 0], 0.08)]] as const) it(`${name} lies where it fell in the world, whoever dropped it walking on`, () => {
    const world = floorWorld()
    const { falling, where, run } = letGo(world, collider)
    const start = where()
    const heard = run(3)
    const lies = where()
    run(3, 2)
    const later = where()
    expect(start.y).toBeCloseTo(1.2, 5)
    expect(lies.y).toBeLessThan(0.15)
    expect(lies.y).toBeGreaterThan(0)
    expect(later.distanceTo(lies)).toBeLessThan(0.02)
    // it is heard once, at the speed of a fall from there
    expect(heard).toHaveLength(1)
    expect(heard[0]).toBeGreaterThan(3.5)
    expect(heard[0]).toBeLessThan(5.5)
    falling.dispose()
  })

  it('takes its body out of the world when it is gone and when the gun is', () => {
    const world = floorWorld()
    const bodies = (): number => world.bodyCount
    const before = bodies()
    const { falling, piece, run } = letGo(world, casingCollider(RADIUS, 0.019))
    expect(bodies()).toBe(before + 1)
    run(25)
    expect(piece.visible).toBe(false)
    expect(bodies()).toBe(before)
    const other = letGo(world, casingCollider(RADIUS, 0.019))
    other.falling.dispose()
    expect(bodies()).toBe(before)
    falling.dispose()
  })

  it('falls the same whatever the frame rate with no physics world', () => {
    const { where, run } = letGo(null, casingCollider(RADIUS, 0.019))
    const [speed] = run(1)
    expect(speed).toBeCloseTo(Math.sqrt(2 * 9.81 * 1.2), 0)
    expect(where().y).toBeCloseTo(RADIUS, 3)
  })
})
