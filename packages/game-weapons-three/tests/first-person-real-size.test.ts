import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { TestableModule } from '@adatechnology/game-contracts'
import { createFirstPersonArms } from '@adatechnology/game-characters-three'

import { createWeaponsTestModule } from '../src'
import { hasWeaponModel } from '../src/models'
import { palmPoints } from './support/palm-clearance'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// The gun and the arms in first person are at their real size, as the body holds them (CLAUDE.md §5: what the body holds is drawn at its real size in both cameras, at the scale of the
// hands and arms; a gun drawn smaller "looked like a toy"): the layer they are drawn on is seen through the world's own lens, and the support hand of a gun held by two hands is in view.
// A lens of 84 degrees (76 for a handgun) drew them a fifth smaller than the world, a long gun was held at the hip with its support hand at the foot of the view (owner, 2026-12-01).

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

const ids = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' || def.category === 'launcher' || def.category === 'flame').filter((def) => hasWeaponModel(def.id)).map((def) => def.id)

/** The weapons module, recording every lens it lends the first-person layer. */
const recording = (lenses: Array<number | null>): TestableModule => {
  const module = createWeaponsTestModule({ locale: 'en', sound: false, arsenal })
  const attach = module.attach
  if (!attach) throw new Error('the weapons module attaches to the room')
  return {
    ...module,
    attach: (host) =>
      attach.call(module, {
        ...host,
        ...(host.setViewmodelFov ? { setViewmodelFov: (degrees: number | null) => (lenses.push(degrees), host.setViewmodelFov?.(degrees)) } : {}),
      }),
  }
}

describe('first person: the gun and the arms at their real size', () => {
  it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(120))

  it.each(ids)('%s: drawn through the world\'s lens, the support hand in view', (id) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const lenses: Array<number | null> = []
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: createFirstPersonArms(THREE, {}) })
    rooms.push(room)
    expect(room.loadModule(recording(lenses)).problems).toEqual([])
    room.setCameraMode('first')
    room.look([0, 1.7, 5], [0, 1.6, -11])
    room.setTool(id)
    let outside = 0
    let supported = 0
    for (let frame = 0; frame < 90; frame++) {
      room.update(1 / 60)
      const left = room.handState().targets?.L
      if (frame < 40 || !left || room.handState().stance !== 'hold') continue
      supported++
      room.camera.updateMatrixWorld(true)
      // the hand is seen when any of its palm and the base of its fingers is in the view
      const seen = palmPoints(left).some((point) => {
        point.project(room.camera)
        return Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && point.z <= 1
      })
      if (!seen) outside++
    }
    const fov = (room.camera as THREE.PerspectiveCamera).fov
    expect(lenses.filter((lens) => lens !== null && lens !== fov), `lenses lent: ${lenses.join(', ')}; the world's is ${fov}`).toEqual([])
    expect(outside, `the support hand is out of the view in ${outside} of ${supported} frames`).toBe(0)
  }, 60000)
})
