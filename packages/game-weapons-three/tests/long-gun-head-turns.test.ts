import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { scene } from './support/long-gun-scene'
import { yieldToRunner } from './support/yield-to-runner'

// Seen from outside the head turned up to 57 degrees in one frame as a guard was taken or left, in a blow with the butt and as the gun went to the back: it was laid to the comb or it was not, with
// nothing between, and in a guard it went with the trunk, side on. Eased after the gun instead, the face went to the floor with it and came up again.
const DEG = 180 / Math.PI
/** The most the head turns from one frame to the next, degrees: 10.5 measured, back to an aim raised by 34 degrees in the guard; 7 in all the rest. */
const MOST = 11
/** The most the face is off the way of the shot, degrees: in a guard held, and past where the comb has it on the way into a guard, out of it, to the back and from there. */
const OFF_AIM = { guard: 15, pastComb: 12 } as const
/** Who is struck is where the eyes are: the head, or the belly looking down. */
const STRUCK = { head: [0, 1.6, -0.98], belly: [0, 1.08, -0.95] } as const
const PITCHES = [0, 0.6, -0.6] as const

const CASES = [...Object.keys(LONG_GUNS).map((weapon) => ({ weapon, side: 'R', sex: 'male', pitches: weapon === 'remington_870' ? PITCHES : [0] }) as const), { weapon: 'remington_870', side: 'L', sex: 'female', pitches: PITCHES } as const]
  .flatMap(({ pitches, ...body }) => pitches.map((pitch) => ({ ...body, pitch })))

describe('the head of who holds a long gun, seen from outside', () => {
  it.each(CASES)('$weapon $side $sex, aimed $pitch: it turns at no frame farther than a neck does, and the face stays on the way of the shot', { timeout: 120_000 }, async ({ weapon, side, sex, pitch }) => {
    const { gunner, step, aim, goes } = scene(weapon, side, 'third', sex)
    aim(pitch)
    step(40)
    const head = gunner.avatar.root.getObjectByName('head')!
    const before = head.getWorldQuaternion(new THREE.Quaternion()), now = new THREE.Quaternion(), face = new THREE.Vector3()
    const ahead = new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch))
    const wrong: string[] = []
    let off = face.set(0, 0, 1).applyQuaternion(before).angleTo(ahead) * DEG
    const way = off + OFF_AIM.pastComb
    const play = async (what: string, frames: number, mostOff = Infinity): Promise<void> => {
      let most = 0, at = 0, farthest = 0
      for (let frame = 1; frame <= frames; frame++) {
        step()
        const turned = head.getWorldQuaternion(now).angleTo(before) * DEG
        if (turned > most) [most, at] = [turned, frame]
        before.copy(now)
        off = face.set(0, 0, 1).applyQuaternion(now).angleTo(ahead) * DEG
        farthest = Math.max(farthest, off)
      }
      if (most > MOST) wrong.push(`${what}: ${most.toFixed(1)} degrees at frame ${at}`)
      if (farthest > mostOff) wrong.push(`${what}: the face ${farthest.toFixed(0)} degrees off the aim`)
      await yieldToRunner()
    }
    const takes = async (guard: 'high' | 'low' | null, mostOff: number): Promise<void> => {
      gunner.guard = guard
      await play(`to the guard ${guard}`, 45, mostOff)
      if (guard && off > OFF_AIM.guard) wrong.push(`in the guard ${guard}: the face ${off.toFixed(0)} degrees off the aim`)
    }
    const strikes = async (from: string): Promise<void> => {
      for (const point of [pitch < 0 ? STRUCK.belly : STRUCK.head, null]) {
        expect(gunner.whip(point && ((into) => void into.set(point[0], point[1], point[2])))).toBe(true)
        await play(`a blow out of ${from} at ${point ? 'somebody' : 'nobody'}`, Math.ceil(LONG_GUNS[weapon]!.butt.seconds * 60) + 30)
      }
    }
    await takes('high', way)
    // from one guard straight to the other the face has nowhere to go
    await takes('low', OFF_AIM.guard)
    await takes('high', OFF_AIM.guard)
    await strikes('the high guard')
    await takes('low', OFF_AIM.guard)
    await strikes('the low guard')
    await takes(null, way)
    await strikes('the aim')
    expect(gunner.act('holster')).toBe(true)
    await play('to the back', 130, way)
    expect(gunner.act('draw')).toBe(true)
    await play('from the back', 130, way)
    // the aim moved in the guard: the comb it comes back to is not the one it left
    await takes('high', way)
    const to = pitch === 0 ? 0.5 : 0
    for (let frame = 1; frame <= 30; frame++) {
      aim(pitch + ((to - pitch) * frame) / 30)
      await play('the aim moved in the guard', 1)
    }
    ahead.set(0, Math.sin(to), -Math.cos(to))
    gunner.guard = null
    await play('back to another aim', 45)
    // the body goes down and up in the guard, and with the gun on the back: the comb goes with it
    for (const crouch of [true, false]) {
      await takes('high', Infinity)
      goes.crouch = crouch
      await play(crouch ? 'down in the guard' : 'up in the guard', 130)
      gunner.guard = null
      await play(crouch ? 'to the aim, down' : 'to the aim, up', 45)
    }
    expect(gunner.act('holster')).toBe(true)
    await play('to the back again', 130)
    goes.crouch = true
    await play('down with it on the back', 130)
    expect(gunner.act('draw')).toBe(true)
    await play('from the back, down', 130)
    goes.crouch = false
    await play('up at the aim', 130)
    // taken up in the guard, never yet in the shoulder
    gunner.guard = 'high'
    gunner.hold(weapon === 'remington_870' ? 'mossberg_500' : 'remington_870')
    step(5)
    gunner.hold(weapon)
    step(60)
    head.getWorldQuaternion(before)
    gunner.guard = null
    await play('to the aim for the first time', 45)
    expect(wrong).toEqual([])
    gunner.dispose()
  })
})
