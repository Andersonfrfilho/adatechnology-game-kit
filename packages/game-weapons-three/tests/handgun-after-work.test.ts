import { skeleton as pure } from '@adatechnology/game-characters'
import { mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src'
import { posedWith } from './support/thumb-on-gun'

// A hold that only began to come back once the work was over: the gun stopped before the chest, then went another 10 cm on its own, and after a blow with the butt the elbow leapt 36 mm in a frame.
const FRAME = 1 / 60
/** What the gun may still go once the work on it is over, metres. */
const LEFT_TO_GO = 0.015
/** As between two guards (`handgun-guard-fingers`), metres a frame. */
const ELBOW_JUMP_MOST = 0.033
const AFTER_FRAMES = 60
const ELBOWS = ['elbowR', 'elbowL'] as const
const WORK = ['check', 'rack', 'whip', 'draw'] as const

describe('a handgun as the work on it ends', () => {
  it.each(mannequinRowOf().flatMap(({ id }) => [false, true].map((inView) => ({ id, inView }))))('$id, in view $inView: it is where it is held, and no elbow leaps', ({ id, inView }) => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinRowOf().find((entry) => entry.id === id)!))
    const { tool } = createBodyGuns().create({ THREE, weapon: 'glock_17', side: 'R', hands: 2, holster: 'waist', pouch: 'waist' })!
    const { step, posed } = posedWith(skeleton, { tool } as never, FRAME, inView)
    const at = (name: string): THREE.Vector3 => new THREE.Vector3().fromArray(posed.position, skeleton.index.get(name)! * 3)
    const wait = (): void => {
      for (let i = 0; tool.action; i++) {
        if (i > 600) throw new Error(`${tool.action} never ends`)
        step()
      }
    }
    for (let i = 0; i < 60; i++) step()
    const wrong: string[] = []
    for (const work of WORK) {
      if (work === 'draw') {
        expect(tool.act('holster')).toBe(true)
        wait()
      }
      expect(tool.act(work), work).toBe(true)
      wait()
      let went = 0, jump = 0
      for (let i = 0; i < AFTER_FRAMES; i++) {
        const gun = tool.placed.offset.clone(), elbows = ELBOWS.map(at)
        step()
        went += gun.distanceTo(tool.placed.offset)
        ELBOWS.forEach((name, k) => (jump = Math.max(jump, elbows[k]!.distanceTo(at(name)))))
      }
      if (went > LEFT_TO_GO) wrong.push(`${work}: the gun goes another ${(went * 100).toFixed(1)} cm`)
      if (jump > ELBOW_JUMP_MOST) wrong.push(`${work}: the elbow goes ${(jump * 1000).toFixed(0)} mm in a frame`)
    }
    expect(wrong).toEqual([])
  }, 60000)
})
