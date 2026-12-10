import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar, TestRoom } from '@adatechnology/game-test-room'
import { createArsenal } from '@adatechnology/game-weapons'
import type { ModuleHost, TestableModule } from '@adatechnology/game-contracts'

import { createWeaponsTestModule } from '../src'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'

// The barrel of the gun in the hands points at what the crosshair is on (CLAUDE.md §5): in both views, at every pitch from looking at the feet to looking up, one gun of each family
// and two guns at once, the line of the bore passes through the point the crosshair's ray meets (the ground, or far off). Held parallel to the aim off the eye's line, it passed
// beside it: at the feet a Škorpion pointed up and right of the crosshair and the tracer left its muzzle at an angle to the barrel.
vi.setConfig({ testTimeout: 120_000 })

/** The most the bore may point off the crosshair's point, seen from the muzzle (degrees). */
const TOLERANCE_DEGREES = 1
const PITCHES_DEGREES = [-70, -45, -20, 0, 25, 60]
const GUNS = ['glock_17', 'vz61', 'hk_mp5a3', 'ak_47', 'remington_870']

function stubRenderer(): THREE.WebGLRenderer {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** A module that only keeps the host the room lends it. */
const hostProbe = (): { module: TestableModule; host: () => ModuleHost } => {
  let lent: ModuleHost | null = null
  return {
    module: { id: 'aim-probe', name: 'aim probe', group: 'aim-probe', items: () => [], attach: (host) => ((lent = host), () => undefined) },
    host: () => lent!,
  }
}

function makeRoom(): { room: TestRoom; host: () => ModuleHost } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  const avatar: RoomAvatar = { root: new THREE.Group(), update: () => undefined, strike: () => null }
  room.setAvatar(avatar)
  const probe = hostProbe()
  expect(room.loadModule(probe.module).problems).toEqual([])
  return { room, host: probe.host }
}
const run = (room: TestRoom, seconds: number): void => {
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.02) room.update(0.02)
}
const lookAt = (room: TestRoom, pitchDegrees: number): void => {
  const pitch = (pitchDegrees * Math.PI) / 180
  room.look([0, 1.7, 5], [0, 1.7 + Math.sin(pitch) * 10, 5 - Math.cos(pitch) * 10])
  run(room, 0.3)
}

/**
 * Where the crosshair's ray meets the world: read from the room as any module reads it (`ModuleHost.aimTarget`), and checked to lie on the ray of the view as it is drawn (the
 * shoulder view in third person), at the ground or far along it.
 */
const crosshairPoint = (room: TestRoom, host: () => ModuleHost): THREE.Vector3 => {
  const target = new THREE.Vector3(...host().aimTarget!()!)
  const restore = room.applyCamera()
  room.camera.updateMatrixWorld(true)
  const origin = room.camera.getWorldPosition(new THREE.Vector3())
  const ahead = room.camera.getWorldDirection(new THREE.Vector3())
  restore()
  const offRay = target.clone().sub(origin).cross(ahead).length()
  expect(offRay, 'the aim target is on the crosshair ray').toBeLessThan(0.01)
  return target
}

/** For each gun in the hands: how far (degrees) the line of its bore points off the crosshair's point, seen from its muzzle. */
const boreErrors = (room: TestRoom, target: THREE.Vector3): number[] =>
  room.scene.children
    .filter((node) => node.name === VIEWMODEL_NODE_NAME && node.getObjectByName('muzzle'))
    .map((hand) => {
      hand.updateMatrixWorld(true)
      const muzzle = hand.getObjectByName('muzzle')!
      // the model's root (its x along the bore) is the child of the holder, the hand's child
      let root: THREE.Object3D = muzzle
      while (root.parent?.parent && root.parent.parent !== hand) root = root.parent
      const along = new THREE.Vector3(1, 0, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()))
      const toTarget = target.clone().sub(muzzle.getWorldPosition(new THREE.Vector3())).normalize()
      return (along.angleTo(toTarget) * 180) / Math.PI
    })

describe('the bore of the gun in the hands goes through the point the crosshair is on', () => {
  for (const view of ['first', 'third'] as const) {
    it(`one gun of each family, ${view} person, looking from the feet to up high`, () => {
      const { room, host } = makeRoom()
      room.setCameraMode(view)
      const worst: string[] = []
      for (const gun of GUNS) {
        room.setTool(gun)
        run(room, 0.5)
        for (const pitch of PITCHES_DEGREES) {
          lookAt(room, pitch)
          const errors = boreErrors(room, crosshairPoint(room, host))
          expect(errors.length, `${gun} in the hands`).toBe(1)
          if (errors[0]! > TOLERANCE_DEGREES) worst.push(`${gun} at ${pitch}°: ${errors[0]!.toFixed(1)}°`)
        }
      }
      expect(worst).toEqual([])
      room.dispose()
    })

    it(`two pistols converge on the crosshair's point, ${view} person`, () => {
      const { room, host } = makeRoom()
      room.setCameraMode(view)
      room.setTool('glock_17')
      expect(room.setOffTool('glock_17')).toBe(true)
      run(room, 0.6)
      const worst: string[] = []
      for (const pitch of PITCHES_DEGREES) {
        lookAt(room, pitch)
        const errors = boreErrors(room, crosshairPoint(room, host))
        expect(errors.length).toBe(2)
        errors.forEach((error, k) => error > TOLERANCE_DEGREES && worst.push(`gun ${k} at ${pitch}°: ${error.toFixed(1)}°`))
      }
      expect(worst).toEqual([])
      room.dispose()
    })
  }
})
