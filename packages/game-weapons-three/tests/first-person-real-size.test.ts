import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { ModuleHost, TestableModule } from '@adatechnology/game-contracts'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { hasWeaponModel } from '../src/models'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// The gun in first person is the gun the body holds, at its real size (CLAUDE.md §5: what the body holds is drawn at its real size in both cameras, at the scale of the hands and the
// arms; a gun drawn smaller "looked like a toy"): the layer it is drawn on is seen through the world's own lens, and unaimed the eye sees it where the third person draws it, the same
// body seen from its eye. A lens of 84 degrees (76 for a handgun) drew it a fifth smaller than the world, and a hold of its own put a long gun at the hip (owner, 2026-12-01).

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const ids = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' || def.category === 'launcher' || def.category === 'flame').filter((def) => hasWeaponModel(def.id)).map((def) => def.id)

/**
 * The weapons module, recording every lens it lends the first-person layer. The host lends no crosshair point: the gun is then held as the body holds it, in both views, before its bore
 * is turned onto the point each view's crosshair is on (the eye's ray and the shoulder view's meet the world at different points; `bore-on-aim.test.ts` checks that turn).
 */
const withoutAimTarget = ({ aimTarget: _aimTarget, ...host }: ModuleHost): ModuleHost => host
const recording = (lenses: Array<number | null>): TestableModule => {
  const module = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  const attach = module.attach
  if (!attach) throw new Error('the weapons module attaches to the room')
  return {
    ...module,
    attach: (host) =>
      attach.call(module, {
        ...withoutAimTarget(host),
        ...(host.setViewmodelFov ? { setViewmodelFov: (degrees: number | null) => (lenses.push(degrees), host.setViewmodelFov?.(degrees)) } : {}),
      }),
  }
}

/** Where the gun is after the body settles with it, in the world, in one camera. */
const heldPose = (camera: 'first' | 'third', id: string, lenses: Array<number | null>): { position: THREE.Vector3; turn: THREE.Quaternion; fov: number } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}) })
  rooms.push(room)
  expect(room.loadModule(recording(lenses)).problems).toEqual([])
  room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
  room.setCameraMode(camera)
  room.look([0, 1.7, 5], [0, 1.6, -11])
  room.setTool(id)
  for (let frame = 0; frame < 60; frame++) room.update(1 / 60)
  const gun = room.scene.getObjectByName('weapon-viewmodel')?.getObjectByName(id)
  if (!gun) throw new Error(`${id}: no gun in the hands`)
  gun.updateWorldMatrix(true, false)
  return { position: gun.getWorldPosition(new THREE.Vector3()), turn: gun.getWorldQuaternion(new THREE.Quaternion()), fov: (room.camera as THREE.PerspectiveCamera).fov }
}

describe('first person: the gun at its real size, where the body holds it', () => {
  it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(120))

  it.each(ids)('%s: the eye sees it where the third person draws it, through the world\'s lens', (id) => {
    const lenses: Array<number | null> = []
    const first = heldPose('first', id, lenses)
    const third = heldPose('third', id, [])
    expect(lenses.filter((lens) => lens !== null && lens !== first.fov), `lenses lent: ${lenses.join(', ')}; the world's is ${first.fov}`).toEqual([])
    expect(first.position.distanceTo(third.position), 'the gun in first person is not where the body holds it').toBeLessThan(0.01)
    expect(first.turn.angleTo(third.turn), 'the gun in first person is turned from how the body holds it').toBeLessThan(0.02)
  }, 60000)
})
