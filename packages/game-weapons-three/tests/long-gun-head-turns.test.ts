import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/long-gun-scene'
import { yieldToRunner } from './support/yield-to-runner'

// Seen from outside the head turned 50 degrees in one frame as the butt went out to who is struck, and 37 as a guard was taken or left: it was laid to the comb or it was not, with nothing between.
const DEG = 180 / Math.PI
/** The most the head turns from one frame to the next, degrees: 16.7 measured over both bodies, as the trunk comes back from a blow into the low guard. */
const MOST = 17
/** The most the face is off the way of the shot, degrees: laid on the comb (20 measured), and in a guard (8 measured; left to the trunk, side on, it looked 49 past it). */
const OFF_AIM = { aim: 22, guard: 12 } as const
/** Who is struck, and nobody. */
const STRUCK = [[0, 1.6, -0.98], [0, 1.08, -0.95], null] as const

const AHEAD = new THREE.Vector3(0, 0, -1)

const CASES = [...Object.keys(LONG_GUNS).map((weapon) => ({ weapon, side: 'R', sex: 'male' }) as const), { weapon: 'remington_870', side: 'L', sex: 'female' } as const]

describe('the head of who holds a long gun, seen from outside', () => {
  it.each(CASES)('$weapon $side $sex: turns at no frame farther than a neck does', { timeout: 120_000 }, async ({ weapon, side, sex }) => {
    const { gunner, step } = scene(weapon, side, 'third', sex)
    const head = gunner.avatar.root.getObjectByName('head')!
    const before = head.getWorldQuaternion(new THREE.Quaternion()), now = new THREE.Quaternion()
    const leaps: string[] = []
    const play = async (what: string, frames: number): Promise<void> => {
      let most = 0, at = 0
      for (let frame = 1; frame <= frames; frame++) {
        step()
        const turned = head.getWorldQuaternion(now).angleTo(before) * DEG
        if (turned > most) [most, at] = [turned, frame]
        before.copy(now)
      }
      if (most > MOST) leaps.push(`${what}: ${most.toFixed(1)} degrees at frame ${at}`)
      await yieldToRunner()
    }
    const blow = Math.ceil(LONG_GUNS[weapon]!.butt.seconds * 60) + 20
    for (const guard of [null, 'high', 'low'] as const) {
      gunner.guard = guard
      await play(`the guard ${guard}`, 60)
      const off = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(now)).angleTo(AHEAD) * DEG
      if (off > OFF_AIM[guard ? 'guard' : 'aim']) leaps.push(`the guard ${guard}: the face ${off.toFixed(0)} degrees off the aim`)
      for (const point of STRUCK) {
        expect(gunner.whip(point && ((into) => void into.set(point[0], point[1], point[2])))).toBe(true)
        await play(`a blow out of the guard ${guard} at ${point ? point[1] : 'nobody'}`, blow)
      }
    }
    gunner.guard = null
    await play('back to the aim', 60)
    expect(gunner.act('holster')).toBe(true)
    await play('slung on the back', 150)
    expect(gunner.act('draw')).toBe(true)
    await play('taken off the back', 150)
    expect(leaps).toEqual([])
    gunner.dispose()
  })
})
