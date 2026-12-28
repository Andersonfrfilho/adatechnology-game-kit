import { MANNEQUIN_RANGE_ID, createMannequinRangeModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import type { ModuleHost, MuzzleSource } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import { createArsenal, HANDGUNS, LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createWeaponsTestModule } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'
import { scene } from './support/long-gun-scene'
import { roomPhysics } from './support/room-physics'
import './support/yield-after-test'

// Owner, 2026-12-28: "the fire of the shot is a little over the mouth of the gun". The range never said where the mouth was, and what stood for it was the middle of the gun's box, sights and all.
const FAR = 0.5
/** The mark stands this far past the drawn end of the barrel at the most, metres. */
const PAST = 0.05
/** The bore's axis from the middle of the drawn mouth, metres. */
const OFF_AXIS = 0.003

/** The middle of the ring drawn at the front end of the gun round the line of the bore, and how far ahead of it the mark is. */
const ringAt = (model: THREE.Object3D, position: THREE.Vector3, way: THREE.Vector3) => {
  const ray = new THREE.Raycaster()
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(model.getWorldQuaternion(new THREE.Quaternion())), side = way.clone().cross(up)
  const hits = (off: THREE.Vector3): number | null => {
    ray.set(position.clone().add(off).addScaledVector(way, FAR), way.clone().negate())
    const hit = ray.intersectObject(model, true).find(({ object }) => object.visible)
    return hit ? FAR - hit.distance : null
  }
  /** How far out, along `out`, something is still drawn within `PAST` behind the mark. */
  const reach = (out: THREE.Vector3): number => {
    let far = 0
    for (let mm = 0; mm < 14; mm += 0.5) {
      const ahead = hits(out.clone().multiplyScalar(mm / 1000))
      if (ahead !== null && ahead > -PAST) far = mm / 1000
    }
    return far
  }
  return { sideways: (reach(side) - reach(side.clone().negate())) / 2, down: reach(up.clone().negate()) }
}

describe('a round leaves from the mouth of the barrel', () => {
  it.each([...Object.keys(LONG_GUNS), Object.keys(HANDGUNS)[0]!])('%s: at the end of the bore, along it', (weapon) => {
    const { gunner, model } = scene(weapon, 'R', 'third')
    const mouth = gunner.gun!.tool.mouth!()!
    const position = new THREE.Vector3(...mouth.position), way = new THREE.Vector3(...mouth.direction)
    const { sideways, down } = ringAt(model(), position, way)
    expect(down, 'the barrel is drawn round the mark').toBeGreaterThan(0.004)
    expect(Math.abs(sideways)).toBeLessThan(OFF_AXIS)
    gunner.dispose()
  })

  it.each(Object.keys(LONG_GUNS))('%s: with a sawn-off barrel, from its end', (weapon) => {
    const { gunner, step } = scene(weapon, 'R', 'third')
    const at = () => new THREE.Vector3(...gunner.gun!.tool.mouth!()!.position)
    const long = at()
    gunner.fitted([{ id: 'sawn_off_barrel', mount: 'barrel' }] as never)
    step(1)
    expect(long.distanceTo(at())).toBeGreaterThan(0.08)
    gunner.dispose()
  })
})

describe('the room is told where the mouth is', () => {
  it.each(['remington_870', Object.keys(HANDGUNS)[0]!])('%s: the flash and the tracer have the mouth of the barrel in the hands, and none with it put away', (weapon) => {
    const dom = document.createElement('canvas')
    const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
    const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false, arsenal })
    registerBodyMaterial(room.world as unknown as Parameters<typeof registerBodyMaterial>[0])
    const guns = createBodyGuns()
    expect(room.loadModule(createWeaponsTestModule({ locale: 'pt-BR', arsenal, bodyGuns: guns })).problems).toEqual([])
    const roomBody = room.avatar
    const range = createMannequinRangeModule({
      THREE,
      locale: 'pt-BR',
      register: (body: Parameters<typeof room.world.register>[0]) => {
        room.world.register(body)
        return () => room.world.remove(body.id)
      },
      player: {
        guns,
        wear: (avatar: unknown) => room.setAvatar((avatar ?? roomBody) as RoomAvatar | null),
        take: (id: string, keepOff = false) => room.setTool(id, { keepOff }),
      },
    } as unknown as Parameters<typeof createMannequinRangeModule>[0])
    let source: MuzzleSource | null = null
    const attach = range.attach!.bind(range)
    const listened: typeof range = Object.assign(range, {
      attach: (host: ModuleHost) => {
        const real = host.setMuzzleSource!.bind(host)
        return attach!(Object.assign(Object.create(host) as ModuleHost, { setMuzzleSource: (next: MuzzleSource | null) => real((source = next)) }))
      },
    })
    expect(room.loadModule(listened).problems).toEqual([])
    room.openArea(MANNEQUIN_RANGE_ID)
    room.setTool(weapon)
    for (let i = 0; i < 90; i++) room.update(1 / 60)
    const told = source as MuzzleSource | null
    expect(told, 'the range lends the room its muzzle').not.toBeNull()
    const at = guns.shown!.tool.mouth!()!
    expect(told!('R')).toMatchObject({ position: at.position, direction: at.direction, drawsFlash: false })
    expect(told!('L'), 'nothing in the other hand').toBeNull()
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', bubbles: true, cancelable: true }))
    for (let i = 0; i < 180; i++) room.update(1 / 60)
    expect(told!('R'), 'put away').toBeNull()
    room.dispose()
  })
})
