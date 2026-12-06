import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { WEAPONS } from '@adatechnology/game-weapons'

import { buildWeaponModelById, hasWeaponModel } from '../src'
import { sightLineOf } from '../src/models/sight-line'

// The sight line is a property of the gun, in its own frame: the viewmodel measures it with the gun already in the hand that follows the camera, turned and moved in the world.
// Measured through the world's axis-aligned boxes, a turned gun gave another line (the CBC pump aimed off the middle in the page, while the unturned test passed).

/** How far (m) the line's front may move between frames: a tenth of a millimetre, float noise. */
const SAME_POINT = 1e-4
/** How much the slope may change between frames. */
const SAME_SLOPE = 1e-4

const GUNS = WEAPONS.filter((def) => (def.action.kind === 'firearm' || def.action.kind === 'launcher') && hasWeaponModel(def.id)).map((def) => def.id)

/** A hand following a camera that looks off to one side and down, with the gun's holder turned as the view's (`VIEW_HOLD`). */
const POSES = [
  { at: [2.4, 1.6, -3.1], turn: [0.35, 1.2, -0.25], holder: [0.1, -0.22, 0.04], holderTurn: Math.PI / 2 },
  { at: [-7, 1.2, 5], turn: [-0.6, -2.4, 0.4], holder: [-0.05, -0.18, -0.3], holderTurn: -Math.PI / 2 },
] as const

describe('sight line in any frame', () => {
  it.each(GUNS)('%s: the same line however the gun is turned in the world, and a finite one', (id) => {
    const alone = buildWeaponModelById(THREE, id, { worn: 'separate' })
    if (!alone) throw new Error(`no model for ${id}`)
    new THREE.Group().add(alone.root)
    const reference = sightLineOf(THREE, alone)
    expect(Number.isFinite(reference.slope) && Number.isFinite(reference.front.x) && Number.isFinite(reference.front.y)).toBe(true)
    for (const pose of POSES) {
      const model = buildWeaponModelById(THREE, id, { worn: 'separate' })!
      const hand = new THREE.Group()
      const holder = new THREE.Group()
      new THREE.Scene().add(hand)
      hand.add(holder)
      holder.add(model.root)
      hand.position.fromArray(pose.at)
      hand.rotation.set(pose.turn[0], pose.turn[1], pose.turn[2])
      holder.position.fromArray(pose.holder)
      holder.rotation.y = pose.holderTurn
      const line = sightLineOf(THREE, model)
      expect(line.front.distanceTo(reference.front), `${id} front`).toBeLessThan(SAME_POINT)
      expect(Math.abs(line.slope - reference.slope), `${id} slope`).toBeLessThan(SAME_SLOPE)
    }
  })
})
