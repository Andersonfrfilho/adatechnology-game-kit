import { expect, it, describe } from 'vitest'
import * as THREE from 'three'
import type { FireMode } from '@adatechnology/game-weapons'

import { VIEWMODEL_NODE_NAME } from '../../src/laser-raycast'
import { GROWN, ids, setupRoom } from './arm-joints'
import type { Camera } from './arm-joints'
import { arsenal } from './reload-room'

// The weapon hand stays on its grip through every way a weapon fires, in each camera: single shots, a burst, a held trigger. The muzzle climbs under fire and the gun comes toward the
// eye with it; the first-person arms drew a hand that near the eye's plane at rest, off the gun (7 weapons, 17 to 38 cm, owner's blocker of the weapons branch).

/** How far (m) the palm may be from the grip its target asks for, and how far (m, in the gun's frame) that target may move off where the hold settled and still be a hand holding. */
const PALM_ON_GRIP = 0.02
const TARGET_HELD = 0.03
/** The fire modes grouped by how the trigger is worked: a pull each (`single`), a pull for a burst, the trigger held. */
const TRIGGER: Partial<Record<FireMode, 'single' | 'burst' | 'auto'>> = { single: 'single', semi: 'single', pump: 'single', bolt: 'single', lever: 'single', break: 'single', burst: 'burst', auto: 'auto' }
/** Pulls of each style, 0.2 s apart (a held trigger is held as long: a magazine of an automatic goes in about two seconds). */
const PULLS = 10
const SETTLE_FRAMES = 60

type Report = { readonly worst: number; readonly frame: string; readonly frames: number; readonly modes: string[] }

/** Fires `id` in every trigger style it has (switching modes with the selector) and returns the farthest the weapon hand's palm got from its grip while the target stayed on the gun. */
const measureHandOnGrip = (camera: Camera, id: string): Report => {
  const { room, sample } = setupRoom(camera, GROWN)
  room.setTool(id)
  for (let i = 0; i < SETTLE_FRAMES; i++) room.update(1 / 60)
  const gun = (): THREE.Object3D => room.scene.getObjectByName(VIEWMODEL_NODE_NAME)!
  const inGun = (position: readonly number[]): THREE.Vector3 => gun().worldToLocal(new THREE.Vector3(position[0], position[1], position[2]))
  const settled = inGun(room.handState().targets!.R!.position)
  const result: { worst: number; frame: string; frames: number; modes: string[] } = { worst: 0, frame: '', frames: 0, modes: [] }
  const watch = (label: string): void => {
    const target = room.handState().targets?.R
    const joints = sample('R')
    // a hand that reloads goes about its work (arm-joints follows it); the guard is of firing
    if (!target || !joints || room.tool.reloading || room.handState().stance !== 'hold' || inGun(target.position).distanceTo(settled) > TARGET_HELD) return
    const palm = joints.palm.distanceTo(new THREE.Vector3(...target.position))
    result.frames++
    if (palm > result.worst) Object.assign(result, { worst: palm, frame: label })
  }
  const seen = new Set<string>()
  const action = arsenal.weapons.get(id)!.action
  // a launcher, a flamethrower or a bow has no selector: its one mode is its one style
  const modes = action.kind === 'firearm' ? action.modes : [room.tool.mode]
  for (let tried = 0; tried < modes.length; tried++) {
    const style = TRIGGER[room.tool.mode]
    if (style && !seen.has(style) && room.tool.ammo > 0) {
      seen.add(style)
      result.modes.push(room.tool.mode)
      const label = `${room.tool.mode} ${camera}`
      // a held trigger is a pull every frame (the weapon's own cooldown gates the rate); the others are a pull each 0.2 s
      for (let frame = 0; frame < PULLS * 12; frame++) {
        if (style === 'auto' || frame % 12 === 0) room.use(0)
        room.update(1 / 60)
        watch(`${label} frame ${frame}`)
      }
      for (let frame = 0; frame < 60; frame++) {
        room.update(1 / 60)
        watch(`${label} after ${frame}`)
      }
    }
    room.tool.cycleMode()
  }
  return result
}

/** The test of one camera: a file for each, so CI deals them to two shards. */
export function describeHandOnGrip(camera: Camera): void {
  describe(`the weapon hand on its grip while firing, every weapon, ${camera} person`, () => {
    it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(120))
    it.each(ids)(`${camera} person, %s: single, burst and held trigger keep the palm on its grip`, (id) => {
      const report = measureHandOnGrip(camera, id)
      expect(report.frames, 'no frame measured').toBeGreaterThan(0)
      expect(report.worst, `the palm leaves the grip (${report.frame}: ${(report.worst * 100).toFixed(1)} cm, modes ${report.modes.join('/')})`).toBeLessThan(PALM_ON_GRIP)
    }, 120000)
  })
}
