import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/long-gun-scene'
import './support/yield-after-test'

// Owner, 2026-12-28: "when it reloads the head shakes", "with the sawn-off barrel it shakes". The gun held at the port went a step back and a step ahead by turns, a frame each.
const CASES = Object.keys(LONG_GUNS).flatMap((weapon) => (['first', 'third'] as const).flatMap((view) => [false, true].map((sawn) => ({ weapon, view, sawn }))))
/** The frames the gun takes to its place at the port, and how many of them are looked at after that, a round and more. */
const ARRIVES = 40
const LOOKED = 45
/** The frames of the shot and of the pump after it. Every frame more is 55 ms: 310 of them a case took 24 s on CI and one went past the time a test has. */
const FIRED = 45
/** The most the head may turn back on itself from one frame to the next, degrees, and the muzzle, millimetres: the shake was 3.5 degrees and 5 mm in every frame. */
const HEAD_BACK = 0.2
const MUZZLE_BACK = 0.5
/** Metres ahead of the grip: over the forend. */
const AHEAD = 0.4

describe('a long gun held at the port to be loaded is still', () => {
  it.each(CASES)('$weapon, $view person, sawn-off $sawn', ({ weapon, view, sawn }) => {
    const { gunner, step, model } = scene(weapon, 'R', view)
    if (sawn) gunner.fitted([{ id: 'sawn_off_barrel', mount: 'barrel' }] as never)
    gunner.fired(1, false)
    step(FIRED)
    expect(gunner.act('reload')).toBe(true)
    step(ARRIVES)
    const heads: THREE.Vector3[] = [], muzzles: THREE.Vector3[] = []
    let head = 0, muzzle = 0
    for (let i = 0; i < LOOKED && gunner.gun!.tool.action; i++) {
      step()
      heads.push(new THREE.Vector3(0, 0, 1).applyQuaternion(gunner.avatar.root.getObjectByName('head')!.getWorldQuaternion(new THREE.Quaternion())))
      muzzles.push(model().localToWorld(new THREE.Vector3(AHEAD, 0, 0)))
      if (i < 2) continue
      // there and back: how far the frame between is from the middle of its two neighbours
      const off = (all: THREE.Vector3[]): number => all[i - 1]!.clone().sub(all[i - 2]!.clone().add(all[i]!).multiplyScalar(0.5)).length() * 2
      head = Math.max(head, THREE.MathUtils.radToDeg(off(heads)))
      muzzle = Math.max(muzzle, off(muzzles) * 1000)
    }
    expect(heads.length, 'frames looked at').toBeGreaterThan(30)
    expect(head, 'the head shakes, degrees').toBeLessThan(HEAD_BACK)
    expect(muzzle, 'the gun shakes, mm').toBeLessThan(MUZZLE_BACK)
    gunner.dispose()
  })
})
