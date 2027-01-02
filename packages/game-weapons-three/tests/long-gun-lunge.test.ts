import { MANNEQUIN_WHIP, createMannequinTarget, createWhipAim } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { gunInBody } from './support/gun-in-body'
import { GUNS, PLACES, blow, landsClean, scene } from './support/long-gun-lunge'

/** The frame a value has gone half of its way from its least to its most before the landing. */
const halfway = (values: readonly number[], LANDS: number): number => {
  const until = values.slice(0, LANDS + 2), least = Math.min(...until), from = until.indexOf(least), most = Math.max(...until)
  return until.findIndex((value, i) => i > from && value >= (least + most) / 2)
}

const BODIES = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).map((sex) => ({ weapon, side, sex }))))

describe('the butt stroke of a long gun, seen from outside', () => {
  it.each(BODIES)('$weapon $side $sex: the hips, the shoulders and the foot behind go into it, one after the other, and come back', ({ weapon, side, sex }) => {
    const made = scene(weapon, side, sex), { LANDS } = made
    const seen = blow(made, null)
    const [first] = seen, lands = seen[LANDS + 1]!, last = seen.at(-1)!
    const least = (key: 'hips' | 'shoulders'): number => Math.min(...seen.slice(0, LANDS).map((at) => at[key]))
    expect(lands.hips - least('hips'), 'the hips').toBeGreaterThan(55)
    expect(lands.shoulders - least('shoulders'), 'the shoulders').toBeGreaterThan(70)
    expect(first!.pelvis.z - lands.pelvis.z, 'the weight goes ahead').toBeGreaterThan(0.18)
    expect(first!.rear.z - lands.rear.z, 'the foot behind passes').toBeGreaterThan(0.4)
    expect(Math.max(...seen.slice(0, LANDS).map((at) => at.rear.y)) - first!.rear.y, 'it is lifted').toBeGreaterThan(0.04)
    expect(Math.max(...seen.map((at) => at.front.distanceTo(first!.front))), 'the other one stands').toBeLessThan(0.02)
    const drawn = Math.max(...seen.slice(0, LANDS).map((at) => at.butt.z))
    expect(drawn - lands.butt.z, 'the way of the butt').toBeGreaterThan(0.8)
    // no rigid block: the hips lead, the chest follows, the arms are last
    const hips = halfway(seen.map((at) => at.hips), LANDS), chest = halfway(seen.map((at) => at.shoulders - at.hips), LANDS), arms = halfway(seen.map((at) => -at.butt.z), LANDS)
    expect(chest - hips, `hips ${hips}, chest ${chest}`).toBeGreaterThanOrEqual(2)
    expect(arms - hips, `hips ${hips}, butt ${arms}`).toBeGreaterThanOrEqual(3)
    expect(Math.abs(last.hips - first!.hips), 'back in the stance').toBeLessThan(1.5)
    expect(last.butt.distanceTo(first!.butt)).toBeLessThan(0.02)
    expect(last.rear.distanceTo(first!.rear)).toBeLessThan(0.01)
    made.gunner.dispose()
  })

  it.each(BODIES.flatMap((body) => PLACES.map(([place, at]) => ({ ...body, place, at }))))('$weapon $side $sex, the $place: the butt lands there, both hands on the gun, the eyes on it, nothing in the body', ({ weapon, side, sex, at }) => {
    landsClean({ weapon, side, sex }, [at])
  })

  it.each(BODIES)('$weapon $side $sex: with somebody there the butt stops on the skin, on the way in and out, and the foot that passes stays off theirs', ({ weapon, side, sex }) => {
    for (const [region, height] of [['head', 1.62], ['chest', 1.32], ['stomach', 1.08]] as const) {
      const made = scene(weapon, side, sex)
      const target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, -1.08], yaw: 0 })
      target.avatar.root.updateMatrixWorld(true)
      const aim = createWhipAim(MANNEQUIN_WHIP.regions), { lunges } = made.gunner.gun!.tool
      const shoulder = made.gunner.shoulder(new THREE.Vector3()).toArray()
      const lock = aim.lock([target], { eye: [0, 1.62, 0], look: [0, height - 1.62, -1], shoulder, yaw: Math.PI, reach: lunges!.reach, step: lunges!.step })!
      expect(lock.region).toBe(region)
      const point = new THREE.Vector3()
      aim.follow(lock, shoulder, point)
      let deepest = 0, frame = 0, part = ''
      const seen = blow(made, point.toArray(), () => {
        if (++frame % 2 !== 0) return
        const found = gunInBody(target.avatar.root, made.gunner.gun!.tool.model)
        if (found.depth > deepest) [deepest, part] = [found.depth, `${found.part} at ${frame}`]
      })
      expect(deepest * 1000, `${region}: ${part}`).toBeLessThan(35)
      const toes = target.avatar.root.getObjectByName('toesL')!.getWorldPosition(new THREE.Vector3()).z
      expect(Math.min(...seen.map((at) => at.rear.z)) - toes, 'the feet').toBeGreaterThan(0.15)
      target.dispose()
      made.gunner.dispose()
    }
  })

  it.each(BODIES)('$weapon $side $sex: from its own eyes the blow is the one it was: the arms and the gun, no step', ({ weapon, side, sex }) => {
    const made = scene(weapon, side, sex, 'first')
    const seen = blow(made, null)
    expect(Math.max(...seen.map((at) => at.rear.distanceTo(seen[0]!.rear)))).toBeLessThan(0.02)
    expect(Math.max(...seen.map((at) => Math.abs(at.hips - seen[0]!.hips)))).toBeLessThan(6)
    made.gunner.dispose()
  })
})
