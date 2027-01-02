import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import { createHeadlessRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { roomPhysics } from './support/room-physics'

// A body on one knee turns on that knee, half a metre behind the feet it stood on: turned half round about it with the player left where it stood, the body was drawn 0.9 m from its capsule and its
// camera, and went into the wall beside it. On the knee the player's place is the knee.
const FRAME = 1 / 60
type Options = Parameters<typeof createMannequinGunner>[0]
type Wall = { /** The side of the player it is on, as it stands: ahead, behind, on its right. */ readonly x: number; readonly z: number; /** How far from its middle, metres: against it (`LEANS`) when left out. */ readonly away?: number }

/** The player's radius (`PLAYER_RADIUS` of the room) and a finger of air. */
const LEANS = 0.31
const PARTS = ['pelvis', 'kneeL', 'kneeR', 'ankleL', 'ankleR', 'toesL', 'toesR', 'thoracic', 'cranium'] as const

const open = (side: 'R' | 'L', mode: 'first' | 'third', walls: readonly Wall[] = []) => {
  const room = createHeadlessRoom({ physics: roomPhysics(), THREE, catalog: [] })
  const guns = createBodyGuns()
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request: Parameters<typeof guns.create>[0]) => guns.create(request), show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch: room.viewControl.pitch, yaw: room.viewControl.yaw, cameraMode: mode, running: false, speed: room.avatarState().speed, position: gunner.avatar.root.position.toArray() }),
    camera: room.camera,
    side,
    solve: (_kind: never, _input: never, here: () => never, _wanted: never, apply: (found: never) => void, settled: () => void) => {
      apply(here())
      settled()
    },
    settings: { sex: side === 'R' ? 'male' : 'female', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
  } as unknown as Options)
  gunner.hold('remington_870')
  const { root } = gunner.avatar
  room.setAvatar(gunner.avatar as unknown as RoomAvatar)
  room.setCameraMode(mode)
  const step = (): void => {
    gunner.update(FRAME, false)
    room.update(FRAME)
  }
  const place = (joint: string): THREE.Vector3 => root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const toe = new THREE.Vector3()
  /** The points of the body on the floor's plan: its joints and the tips of its shoes. */
  const points = (): readonly THREE.Vector3[] => {
    const { skeleton, drawn } = gunner.avatar
    return [...PARTS.map(place), ...['toesL', 'toesR'].map((id) => root.localToWorld(toe.fromArray(drawn.end, skeleton.index.get(id)! * 3)).clone())]
  }
  for (let i = 0; i < 40; i++) step()
  const stood = root.position.clone()
  /** How far a point of the floor is inside a wall, metres. */
  const inside = ({ x, z }: { readonly x: number; readonly z: number }): number => Math.max(0, ...walls.map((wall) => (x - stood.x) * wall.x + (z - stood.z) * wall.z - (wall.away ?? LEANS)))
  room.loadModule({
    id: 'walls',
    name: 'Walls',
    group: 'walls',
    items: () => [],
    attach: (host) => host.addBlocker!((x, z, radius) => walls.some((wall) => (x - stood.x) * wall.x + (z - stood.z) * wall.z + radius > (wall.away ?? LEANS)), () => walls.map((wall) => {
      // a wall is solid: a box a metre thick behind its face, its own x out through it
      const off = (wall.away ?? LEANS) + 0.5, half = Math.atan2(-wall.z, wall.x) / 2
      return { center: [stood.x + wall.x * off, 1.25, stood.z + wall.z * off], half: [0.5, 1.25, 4], rotation: [0, Math.sin(half), 0, Math.cos(half)] }
    })),
  })
  return {
    room,
    gunner,
    step,
    place,
    points,
    root,
    inside,
    close: () => {
      gunner.dispose()
      room.dispose()
    },
  }
}

const crossed = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z)

describe('the player on one knee who turns', () => {
  it('sees the turn go round evenly, whatever steps the body takes, and nothing jump as it gets up', { timeout: 240_000 }, () => {
    const { room, gunner, step, close } = open('R', 'first')
    room.setAvatarState({ crouch: true })
    gunner.low = true
    for (let i = 0; i < 160; i++) step()
    let was = room.camera.position.clone(), wasStep = new THREE.Vector3(), fastest = 0, jolt = 0
    const watch = (): void => {
      step()
      const went = room.camera.position.clone().sub(was)
      fastest = Math.max(fastest, Math.hypot(went.x, went.z) / FRAME)
      jolt = Math.max(jolt, went.distanceTo(wasStep))
      was = room.camera.position.clone()
      wasStep = went
    }
    for (let i = 0; i < 225; i++) {
      room.viewControl.turnBy(0, 0.8 * FRAME)
      watch()
    }
    // the eyes are 0.2 m off the knee and 0.8 rad/s takes them round at 0.16 m/s: in bursts of 0.75 with the steps of the body
    expect.soft(fastest, 'the view over the floor, m/s').toBeLessThan(0.4)
    expect.soft(jolt, 'the view from one frame to the next, metres').toBeLessThan(0.004)
    jolt = 0
    room.setAvatarState({ crouch: false })
    for (let i = 0; i < 170; i++) watch()
    expect.soft(jolt, 'and on the way up').toBeLessThan(0.012)
    close()
  })

  it.each([
    ['R', false, 'third', 1.5],
    ['R', true, 'first', -1.5],
    ['L', false, 'first', 2.5],
    ['L', true, 'third', -2.5],
  ] as const)('%s, on the heel %s, %s person, %s rad/s: the body stays on its capsule through half a turn and a whole one', { timeout: 240_000 }, (side, onHeel, mode, turn) => {
    const { room, gunner, step, place, root, close } = open(side, mode)
    const stood = root.position.clone(), hips = crossed(place('pelvis'), root.position)
    room.setAvatarState({ crouch: true })
    gunner.low = onHeel
    let was = place('pelvis'), fastest = 0
    for (let i = 0; i < 160; i++) {
      step()
      fastest = Math.max(fastest, crossed(place('pelvis'), was) / FRAME)
      was = place('pelvis')
    }
    expect(gunner.avatar.kneeling).toBe(onHeel ? 'seated' : 'held')
    const joints = [`knee${side}`, 'toesL', 'toesR'], rests = joints.map((id) => place(id).y), knee = place(joints[0]!), capsule = root.position.clone()
    expect(crossed(knee, capsule), 'the player is where the knee is').toBeLessThan(0.02)
    const seen = { dragged: [0, 0, 0], knee: 0, pelvis: 0, capsule: 0 }
    const up = [false, false, false]
    let last = joints.map(place)
    for (const radians of [Math.PI, 2 * Math.PI]) {
      for (const way of [turn, -turn]) {
        const turning = Math.round(radians / Math.abs(way) / FRAME)
        for (let i = 0; i < turning + 40; i++) {
          if (i < turning) room.viewControl.turnBy(0, way * FRAME)
          step()
          const now = joints.map(place)
          now.forEach((p, k) => {
            const isUp = p.y > rests[k]! + 0.004
            if (!isUp && !up[k]) seen.dragged[k]! += crossed(p, last[k]!)
            up[k] = isUp
          })
          last = now
          seen.knee = Math.max(seen.knee, crossed(now[0]!, root.position))
          seen.pelvis = Math.max(seen.pelvis, crossed(place('pelvis'), root.position))
          seen.capsule = Math.max(seen.capsule, crossed(root.position, capsule))
        }
      }
    }
    seen.dragged.forEach((metres, k) => expect.soft(metres / (6 * Math.PI), `${['the knee', 'the left foot', 'the right foot'][k]} over the floor, m/rad`).toBeLessThan(0.01))
    expect.soft(seen.knee, 'the knee off the player').toBeLessThan(0.02)
    expect.soft(seen.pelvis, 'the hips out of the capsule').toBeLessThan(0.3)
    expect.soft(seen.capsule, 'turning walks nobody').toBeLessThan(0.001)
    // up again: the player goes with the body to its feet
    room.setAvatarState({ crouch: false })
    was = place('pelvis')
    for (let i = 0; i < 170; i++) {
      step()
      fastest = Math.max(fastest, crossed(place('pelvis'), was) / FRAME)
      was = place('pelvis')
    }
    expect.soft(fastest, 'the hips on the way down and up').toBeLessThan(2)
    expect.soft(Math.abs(crossed(place('pelvis'), root.position) - hips), 'on its feet at its place').toBeLessThan(0.01)
    expect.soft(crossed(root.position, stood), 'up where the turned body stands').toBeLessThan(1)
    close()
  })

  it.each([
    ['ahead', 'R', [{ x: 0, z: -1 }], 'held'],
    ['behind', 'R', [{ x: 0, z: 1 }], 'held'],
    ['on the right', 'L', [{ x: 1, z: 0 }], 'held'],
    ['behind and on the left', 'L', [{ x: 0, z: 1 }, { x: -1, z: 0 }], 'held'],
    // no room to turn on a knee: it squats
    ['on each side, in a passage 1.1 m wide', 'R', [{ x: 1, z: 0, away: 0.55 }, { x: -1, z: 0, away: 0.55 }], null],
  ] as const)('against a wall %s (%s): nothing of the body goes into it', { timeout: 240_000 }, (_where, side, walls, kneels) => {
    const { room, gunner, step, place, points, root, inside, close } = open(side, 'third', walls)
    const stands = Math.max(...points().map(inside))
    let deepest = 0, capsule = 0, off = 0
    const watch = (): void => {
      deepest = Math.max(deepest, ...points().map(inside))
      capsule = Math.max(capsule, inside(root.position))
      off = Math.max(off, crossed(place('pelvis'), root.position))
    }
    room.setAvatarState({ crouch: true })
    for (let i = 0; i < 220; i++) {
      step()
      watch()
    }
    expect(gunner.avatar.kneeling).toBe(kneels)
    for (const way of [2, -2]) {
      for (let i = 0; i < Math.round((2 * Math.PI) / 2 / FRAME); i++) {
        room.viewControl.turnBy(0, way * FRAME)
        step()
        watch()
      }
    }
    room.setAvatarState({ crouch: false })
    for (let i = 0; i < 170; i++) {
      step()
      watch()
    }
    expect.soft(capsule, 'the capsule').toBe(0)
    expect.soft(deepest, 'the body').toBeLessThanOrEqual(stands + 0.001)
    expect.soft(off, 'the hips off the player').toBeLessThan(0.6)
    close()
  })
})
