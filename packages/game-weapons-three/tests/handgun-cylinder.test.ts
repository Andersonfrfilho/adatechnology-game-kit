import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { WEAPONS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { CYLINDER_SWAP } from '../src/fx/sidearm-cylinder'
import { hasWeaponModel } from '../src/models'
import { posedWith } from './support/thumb-on-gun'

/** The reload of every revolver by a body, in both hands and from both cameras: the hand is where each part is, the cases come out, a full loader goes in, and all is as it was at the end. */
const FRAME = 1 / 60
const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === 'average_m')!))
const revolvers = WEAPONS.filter(({ category, id }) => category === 'revolver' && hasWeaponModel(id)).map(({ id }) => id)
const cases = revolvers.flatMap((id) => (['R', 'L'] as const).flatMap((side) => [false, true].map((inView) => ({ id, side, inView }))))
const T = CYLINDER_SWAP
/** While the hand has hold of a part; between them it may trail. */
const WORKED = [[T.latchOn, T.latch], [T.on, T.open], [T.rodOn, T.back], [T.take, T.let], [T.swung, T.closed]] as const

describe('the reload of a revolver on a body', () => {
  it('has revolvers to check', () => expect(revolvers.length).toBeGreaterThanOrEqual(6))

  it.each(cases)('$id in the $side hand (own eyes: $inView)', ({ id, side, inView }) => {
    const heard: string[] = []
    const gun = createBodyGuns()
    gun.lend({ audio: () => ({ cue: (name: string) => heard.push(name), casing: () => heard.push('casing'), thud: () => heard.push('thud') }) as never, aim: () => 0, surface: () => undefined })
    const made = gun.create({ THREE, weapon: id, side, hands: 2, holster: 'waist', pouch: 'waist' })!
    expect(made.works).toBe(true)
    const { tool } = made
    const { rig, step, thumbOff, posed, camera } = posedWith(skeleton, made, FRAME, inView)
    const other = side === 'R' ? 'L' : 'R'
    const { crane, ejector, rounds } = tool.parts
    for (let i = 0; i < 60; i++) step()
    step(2)
    for (let i = 0; i < 30; i++) step()
    expect(tool.act('reload')).toBe(true)
    let support = 0, working = 0, rod = Infinity, onLatch = Infinity, opened = 0, pushed = 0, steep = 0, trails = 0, gone = false, when = 0, below = 0, aside = 0
    const muzzle = new THREE.Vector3()
    const bad: string[] = []
    const wrist = skeleton.index.get(`wrist${other}`)! * 3, was = new THREE.Vector3(), is = new THREE.Vector3()
    let jump = 0, jumped = 0
    while (tool.action) {
      step()
      when += FRAME
      is.fromArray(posed.position, wrist)
      if (when > FRAME * 1.5 && is.distanceTo(was) > jump) [jump, jumped] = [is.distanceTo(was), when]
      was.copy(is)
      const { positionError } = rig.reach[other]
      const holding = WORKED.some(([from, to]) => when >= from && when <= to)
      if (holding) support = Math.max(support, positionError)
      else trails = Math.max(trails, positionError)
      if (positionError > 0.012) bad.push(`${when.toFixed(2)}:${(positionError * 1000).toFixed(0)}`)
      working = Math.max(working, rig.reach[side].positionError)
      opened = Math.min(opened, crane!.rotation.x)
      pushed = Math.min(pushed, ejector!.position.x)
      if (when > T.latchOn && when < T.latch) onLatch = Math.min(onLatch, thumbOff('latch'))
      if (when > T.pushed && when < T.pushed + 0.1) {
        rod = Math.min(rod, thumbOff('rod_in'))
        steep = Math.max(steep, muzzle.set(1, 0, 0).applyQuaternion(tool.placed!.quaternion).y)
      }
      if (when > T.before && when < T.let) {
        const at = tool.placed!.offset.clone().applyMatrix4(camera.matrixWorldInverse)
        below = Math.max(below, Math.atan2(-at.y, -at.z))
        aside = Math.max(aside, Math.abs(Math.atan2(at.x, -at.z)))
      }
      if (when > T.back && when < T.before) gone ||= rounds!.every(({ visible }) => !visible)
      expect(when).toBeLessThan(T.end + 0.2)
    }
    if (process.env.THUMB_REPORT) console.log('swap', id, side, inView, `jump ${(jump * 1000).toFixed(0)}@${jumped.toFixed(2)} support ${(support * 1000).toFixed(1)} working ${(working * 1000).toFixed(1)} latch ${(onLatch * 1000).toFixed(1)} rod ${(rod * 1000).toFixed(1)} trails ${(trails * 1000).toFixed(0)} steep ${steep.toFixed(2)} below ${(below * 57.3).toFixed(0)} aside ${(aside * 57.3).toFixed(0)}`, bad.join(' '), rig.misses.filter(({ hold }) => /swing|swung|rod|loader|latch/.test(hold ?? '')).map((miss) => `${miss.hold}:${(miss.gap * 1000).toFixed(1)}`).join(' '))
    expect(opened).toBeCloseTo(-tool.parts.craneOpen!, 2)
    expect(pushed).toBeLessThan(-0.02)
    expect(steep, 'the muzzle is up for the cases to fall').toBeGreaterThan(0.6)
    expect(gone).toBe(true)
    if (inView) {
      // the lens sees 36 degrees down and the slots of the screen cover the last 12
      expect(below * 57.3, 'the player sees the rounds go in').toBeLessThan(24)
      expect(aside * 57.3).toBeLessThan(12)
    }
    expect(onLatch, 'the thumb on the latch').toBeLessThan(0.008)
    expect(rod, 'the thumb on the rod').toBeLessThan(0.008)
    expect(support, 'the support hand is where its work is').toBeLessThan(0.012)
    expect(working, 'the hand on the grip').toBeLessThan(0.006)
    for (let i = 0; i < 90; i++) step()
    expect(rounds!.every(({ visible }) => visible)).toBe(true)
    expect(crane!.rotation.x).toBe(0)
    expect(ejector!.position.x).toBe(0)
    expect(heard.filter((name) => name === 'casing')).toHaveLength(rounds!.length)
    for (const name of ['cylinder_open', 'cylinder_eject', 'speedloader', 'cylinder_close', 'thud']) expect(heard).toContain(name)
  })
})
