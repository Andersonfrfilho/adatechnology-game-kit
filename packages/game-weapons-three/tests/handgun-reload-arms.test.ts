import { describe, expect, it } from 'vitest'
import { FIRST_PERSON_RIG } from '@adatechnology/game-characters-three'

import { hasWeaponModel } from '../src/models'
import { GROWN, setupRoom } from './support/arm-joints'
import { arsenal, step } from './support/reload-room'

// The reload of every pistol and revolver in first person, at the hip and aimed: the weapon arm's elbow (the arm that keeps the grip) stays behind the near plane by the sleeve's own radius and its
// shoulder behind the eye. An elbow in the plane's band draws the sleeve as a huge flat wedge across the screen (owner: "braço cortado"); the support arm reaches for the belt and the cylinder on purpose,
// so it is measured and reported, not held to this. Joints are in the camera's space, -z ahead.
const handguns = [...arsenal.weapons.values()].filter((def) => (def.category === 'pistol' || def.category === 'revolver') && hasWeaponModel(def.id)).map((def) => def.id)
const RELOAD_FRAMES = 60 * 12

type Worst = { elbowZ: number; frame: number; shoulderZ: number }

function worstOfReload(id: string, aimed: boolean): Record<'R' | 'L', Worst> {
  const { room, sample } = setupRoom('first', GROWN)
  room.setTool(id)
  step(room, 90)
  if (aimed) room.webgl?.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 2, cancelable: true, bubbles: true }))
  step(room, 40)
  for (let shot = 0; room.tool.ammo > 0 && shot < 60; shot++) {
    room.use()
    step(room, 14)
  }
  step(room, 60)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }))
  const worst: Record<'R' | 'L', Worst> = { R: { elbowZ: Infinity, frame: 0, shoulderZ: Infinity }, L: { elbowZ: Infinity, frame: 0, shoulderZ: Infinity } }
  for (let frame = 0; frame < RELOAD_FRAMES; frame++) {
    step(room, 1)
    if (frame % 2 !== 0) continue
    for (const side of ['R', 'L'] as const) {
      const joints = sample(side)
      if (!joints) continue
      if (joints.elbow.z < worst[side].elbowZ) Object.assign(worst[side], { elbowZ: joints.elbow.z, frame })
      worst[side].shoulderZ = Math.min(worst[side].shoulderZ, joints.shoulder.z)
    }
  }
  return worst
}

describe('the weapon arm of every handgun reload in first person', () => {
  it('the catalogue has pistols and revolvers', () => expect(handguns.length).toBeGreaterThanOrEqual(20))

  const near = 0.05
  const limit = -(near - FIRST_PERSON_RIG.radius.elbow)
  for (const aimed of [false, true]) {
    it.each(handguns)(`${aimed ? 'aimed' : 'at the hip'}, %s: the elbow is behind the near plane's band and the shoulder behind the eye`, (id) => {
      const worst = worstOfReload(id, aimed)
      if (process.env.ARM_ELBOW_REPORT) console.log(`ELBOW ${aimed ? 'aimed' : 'hip'} ${id} R ${worst.R.elbowZ.toFixed(3)}@${worst.R.frame} L ${worst.L.elbowZ.toFixed(3)}@${worst.L.frame}`)
      expect(worst.R.elbowZ, `the weapon arm's elbow is ${(-worst.R.elbowZ * 100).toFixed(1)} cm ahead of the eye at frame ${worst.R.frame} (limit ${(-limit * 100).toFixed(1)} cm)`).toBeGreaterThanOrEqual(limit)
      expect(worst.R.shoulderZ, 'the weapon arm\'s shoulder comes ahead of the eye').toBeGreaterThanOrEqual(0)
    }, 120000)
  }
})
