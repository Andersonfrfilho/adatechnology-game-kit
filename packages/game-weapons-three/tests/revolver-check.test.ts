import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { CYLINDER_CHECK, CYLINDER_SWAP, ROUND_TRIP } from '../src/fx/sidearm-cylinder'
import { hasWeaponModel } from '../src/models'
import { throughGun } from './support/through-gun'
import { posedWith } from './support/thumb-on-gun'

/** The cylinder of every revolver checked (spec 032, T4.4): swung out, looked at with what it holds and closed, by the same action as the chamber of a pistol. */
const FRAME = 1 / 60
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const revolvers = WEAPONS.filter(({ category, id }) => category === 'revolver' && hasWeaponModel(id)).map(({ id }) => id)
const cases = revolvers.flatMap((id) => (['R', 'L'] as const).flatMap((side) => [false, true].map((inView) => ({ id, side, inView }))))
/** As `handgun-fingers-clear` has it for a hand at work. */
const WORKED_MOST = 0.0095
const MEASURED_MOST = 0.05
/** How near the edge of the view (1) the middle of the cylinder may be: in the left hand the arm does not take it higher than 0.41 below the middle. */
const INSIDE = 0.45
/** The least cosine between the way the chambers open (back) and the way to the eyes. */
const FACING = 0.5

const start = (id: string, side: 'R' | 'L', inView: boolean, rounds?: number) => {
  const heard: string[] = []
  const gun = createBodyGuns()
  gun.lend({ audio: () => ({ cue: (name: string) => heard.push(name), casing: () => heard.push('casing'), thud: () => heard.push('thud') }) as never, aim: () => 0, surface: () => undefined })
  const made = gun.create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist', ...(rounds === undefined ? {} : { rounds }) })!
  const posed = posedWith(skeleton, made, FRAME, inView)
  posed.camera.fov = 75
  posed.camera.aspect = 16 / 9
  posed.camera.updateProjectionMatrix()
  for (let i = 0; i < 90; i++) posed.step()
  return { ...posed, tool: made.tool, heard }
}
const seen = (parts: readonly THREE.Object3D[]): number => parts.filter(({ visible }) => visible).length

describe('the cylinder of a revolver checked on a body', () => {
  it('has revolvers to check', () => expect(revolvers.length).toBeGreaterThanOrEqual(6))

  it.each(cases)('$id in the $side hand (own eyes: $inView): out, every case seen and one without its round, closed, nothing lost', ({ id, side, inView }) => {
    const chambers = createBodyGuns().create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!.tool.parts.chambers!.length
    // one shot gone
    const { tool, step, rig, heard, posed, camera } = start(id, side, inView, chambers - 1)
    const { rounds, cases: brass, cylinder, crane } = tool.parts
    expect(seen(brass!)).toBe(0)
    expect(tool.act('check')).toBe(true)
    const other = side === 'R' ? 'L' : 'R'
    let time = 0, out = 0, deep = 0, where = '', support = 0, edge = 0, facing = 1
    const at = new THREE.Vector3(), rear = new THREE.Vector3(), eye = new THREE.Vector3()
    while (tool.action) {
      step()
      tool.update(0, { fired: 0, reloading: false })
      time += FRAME
      out = Math.max(out, Math.abs(crane!.rotation.x))
      if (time > CYLINDER_SWAP.open + 0.3 && time < CYLINDER_CHECK.closes) {
        expect([seen(brass!), seen(rounds!)]).toEqual([chambers, chambers - 1])
        support = Math.max(support, rig.reach[other].positionError)
        if (inView) {
          tool.model.updateMatrixWorld(true)
          cylinder!.getWorldPosition(at)
          rear.set(-1, 0, 0).transformDirection(cylinder!.matrixWorld)
          facing = Math.min(facing, rear.dot(camera.getWorldPosition(eye).sub(at).normalize()))
          at.project(camera)
          edge = Math.max(edge, Math.abs(at.x), Math.abs(at.y))
        }
      }
      if (time > CYLINDER_SWAP.open + 0.3 && time < CYLINDER_CHECK.closes && Math.round(time / FRAME) % 3 === 0) {
        const found = throughGun(skeleton, posed, tool, other)
        if (found.deep < MEASURED_MOST && found.deep > deep) [deep, where] = [found.deep, `${found.bone} in ${found.piece} at ${time.toFixed(2)}`]
      }
      expect(time).toBeLessThan(CYLINDER_CHECK.end + 0.2)
    }
    expect(out, 'the cylinder swings out').toBeGreaterThan(1)
    expect(crane!.rotation.x).toBe(0)
    expect(heard.filter((name) => name.startsWith('cylinder'))).toEqual(['cylinder_open', 'cylinder_close'])
    expect(heard).not.toContain('casing')
    expect(support, 'the hand is on the cylinder').toBeLessThan(0.012)
    expect(deep, where).toBeLessThanOrEqual(WORKED_MOST)
    expect(edge, 'seen by the own eyes').toBeLessThan(INSIDE)
    if (inView) expect(facing, 'the chambers are turned to the eyes').toBeGreaterThan(FACING)
    step()
    expect([seen(brass!), seen(rounds!)]).toEqual([0, chambers - 1])
  }, 60000)

  it.each(revolvers)('%s checked after a reload cut short shows a case only for each round it has', (id) => {
    const { tool, step } = start(id, 'R', false, 0)
    const { chambers, cases: brass, rounds } = tool.parts
    expect(tool.act('reload', undefined, undefined, chambers!.length)).toBe(true)
    let time = 0, loaded = 0
    while (time < CYLINDER_SWAP.back + 3.3 * ROUND_TRIP.seconds) {
      step()
      time += FRAME
      while (loaded < 3 && time >= CYLINDER_SWAP.back + (loaded + 1) * ROUND_TRIP.seconds) tool.loadedRounds(++loaded)
    }
    tool.cut()
    while (tool.action) step()
    step()
    expect(tool.act('check')).toBe(true)
    for (let i = 0; i < 70; i++) step()
    expect([seen(brass!), seen(rounds!)]).toEqual([3, 3])
  }, 60000)
})
