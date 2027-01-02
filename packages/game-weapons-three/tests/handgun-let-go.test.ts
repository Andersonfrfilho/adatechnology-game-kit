import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import type { SeamWorld } from '@adatechnology/game-physics'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

const FRAME = 1 / 60
/** Where the body stands and which way it faces: a place counted twice shows. */
const STANDS = { x: 4, z: -3, yaw: 0.8 } as const
/** How far from the hand a piece may be the first time it is a body of the world, metres. */
const FROM_HAND = 0.25
const engine = await createJoltEngine()

/** What a gun on a body lets go of, through the whole of its reload: from where, and where it lies. */
const letGo = (weapon: string) => {
  const world = engine.createWorld({ gravity: [0, -9.81, 0] })
  world.createBody({ shape: { kind: 'box', half: [20, 0.5, 20] }, motion: 'static', position: [0, -0.5, 0], material: { frictionStatic: 0.6, frictionDynamic: 0.5, restitution: 0.1 }, user: 1 })
  const guns = createBodyGuns()
  guns.lend({ audio: () => null, aim: () => 0, surface: () => undefined, loose: world as SeamWorld })
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: 0, position: [0, 0, 0], pitch: 0, cameraMode: 'third' }) as never,
    camera: new THREE.PerspectiveCamera(),
    side: 'R',
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
    solve: () => undefined,
  })
  gunner.hold(weapon)
  const { root, mannequin } = gunner.avatar
  root.position.set(STANDS.x, 0, STANDS.z)
  root.rotation.y = STANDS.yaw
  const pose = new Float64Array(7)
  const hand = new THREE.Vector3()
  const starts: { height: number; off: number }[] = []
  const frame = (): void => {
    const before = world.bodyCount
    gunner.update(FRAME, false)
    gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    if (world.bodyCount > before) {
      mannequin.nodes.get('wristR')!.getWorldPosition(hand)
      const [body] = made.slice(-1)
      world.readPose(body!, pose, 0)
      starts.push({ height: pose[1]!, off: Math.hypot(pose[0]! - hand.x, pose[1]! - hand.y, pose[2]! - hand.z) })
    }
    world.step(FRAME)
  }
  const made: ReturnType<typeof world.createBody>[] = []
  const create = world.createBody.bind(world)
  world.createBody = (desc) => {
    const id = create(desc)
    made.push(id)
    return id
  }
  for (let i = 0; i < 40; i++) frame()
  return { gunner, world, made, starts, frame, pose }
}

for (const [weapon, pieces] of [['glock_17', 1], ['colt_python', 2]] as const) it(`${weapon}: what a reload lets go of falls from the hand and lies on the floor of the world`, () => {
  const { gunner, world, made, starts, frame, pose } = letGo(weapon)
  expect(gunner.gun!.tool.act('reload')).toBe(true)
  for (let i = 0; i < 300; i++) frame()
  expect(made.length).toBeGreaterThanOrEqual(pieces)
  for (const { off, height } of starts) {
    expect(off).toBeLessThan(FROM_HAND)
    expect(height).toBeGreaterThan(0.9)
  }
  for (const body of made) {
    world.readPose(body, pose, 0)
    expect(pose[1]).toBeGreaterThan(-0.01)
    expect(pose[1]).toBeLessThan(0.05)
  }
  gunner.dispose()
  expect(world.bodyCount).toBe(1)
}, 60_000)
