import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { MODEL_ENTRIES } from '../src/models'
import { lockedSlideOf, strokeOf } from '../src/animation/context'
import { buildWeaponModelById } from '../src/models'
import { arsenal, disposeRooms, keyR, setupWithBody, step } from './support/reload-room'

afterEach(disposeRooms)

/** Every pistol of the catalogue with a drawn model. */
const pistols = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'firearm' && def.action.family === 'pistol' && def.id in MODEL_ENTRIES).map((def) => def.id)

/**
 * A pistol emptied and reloaded in the room with the player's body: while the slide goes from the slide stop to the back of its stroke (the rack), the
 * support hand's target is on the slide and goes back with it (its place in the slide's own space hardly moves while the slide travels).
 */
const rack = (weapon: string, view: 'first' | 'third') => {
  const { room, last } = setupWithBody(view)
  room.setTool(weapon)
  step(room, 40)
  for (let n = 0; room.tool.ammo > 0 && n < 200; n++) {
    room.use()
    step(room, 8)
  }
  step(room, 60)
  const model = buildWeaponModelById(THREE, weapon)!
  const locked = lockedSlideOf(model.parts)
  const travel = strokeOf(model.parts)
  const slide = room.scene.getObjectByName('weapon-viewmodel')!.getObjectByName('slide')!
  const atLock = Math.abs(slide.position.x - locked) < 1e-4
  keyR()
  const onSlide: THREE.Vector3[] = []
  let deepest = 0
  step(room, 60 * 8, () => {
    const x = slide.position.x
    deepest = Math.min(deepest, x)
    // the pull: past the slide stop, short of the back of the stroke
    if (!(x < locked - 1e-4 && x > travel + 1e-4)) return
    const left = last().targets?.L?.position
    if (!left) return
    slide.updateWorldMatrix(true, false)
    onSlide.push(slide.worldToLocal(new THREE.Vector3(...left)))
  })
  const spread = onSlide.length ? Math.max(...onSlide.map((a) => Math.max(...onSlide.map((b) => a.distanceTo(b))))) : Infinity
  return { atLock, pulled: deepest <= travel + 1e-4, frames: onSlide.length, spread }
}

describe('an empty pistol is racked by the support hand on the slide, in first and third person', () => {
  it('the catalogue has pistols', () => expect(pistols.length).toBeGreaterThan(10))

  // one test per pistol and camera: a single test over the whole catalogue ran 67 s in CI and blocked the worker past birpc's 60 s ("Timeout calling onTaskUpdate")
  const cases = (['first', 'third'] as const).flatMap((view) => pistols.map((weapon) => [view, weapon] as const))
  it.each(cases)('%s person: %s pulls its slide off the stop with the support hand riding it', (view, weapon) => {
    const { atLock, pulled, frames, spread } = rack(weapon, view)
    expect(atLock, `${weapon}: the empty slide is not on the slide stop`).toBe(true)
    expect(pulled, `${weapon}: the slide is never pulled to the back of its stroke`).toBe(true)
    expect(frames, `${weapon}: the support hand has no target while the slide is pulled (${frames} frames)`).toBeGreaterThanOrEqual(2)
    expect(spread, `${weapon}: the support hand slips on the slide while pulling it (${spread.toFixed(3)} m)`).toBeLessThanOrEqual(0.01)
  })
})
