import type { Vec3 } from '@adatechnology/game-contracts'
import { createAudioEngine } from '@adatechnology/game-audio'
import { describe, expect, it, vi } from 'vitest'

import { DESTRUCTION_SOUND_KEYS, SAME_SOUND_PER_FRAME, createDestructionSound } from '../src'
import type { DestructionSoundOptions } from '../src'

const KEY = Object.entries(DESTRUCTION_SOUND_KEYS.art_scene).find(([, rule]) => rule?.sound !== undefined)?.[0] as string
const FIRE: Vec3 = [0, 0, 0]

const soundOn = (options: DestructionSoundOptions) => {
  const engine = createAudioEngine({ createContext: () => null })
  const play = vi.spyOn(engine, 'play')
  return { sound: createDestructionSound(engine, options), play }
}

describe('a frame plays the first voices of each sound and drops the rest (spec 017)', () => {
  it('plays all of them when no cap is asked', () => {
    const { sound, play } = soundOn({})
    for (let index = 0; index < 12; index++) sound.onSound(KEY, FIRE, 1)
    expect(play).toHaveBeenCalledTimes(12)
  })

  it('caps the same sound per frame, and `update` opens the next frame', () => {
    const { sound, play } = soundOn({ samePerFrame: SAME_SOUND_PER_FRAME })
    for (let index = 0; index < 12; index++) sound.onSound(KEY, FIRE, 1)
    expect(play).toHaveBeenCalledTimes(SAME_SOUND_PER_FRAME)
    sound.update(1 / 60)
    sound.onSound(KEY, FIRE, 1)
    expect(play).toHaveBeenCalledTimes(SAME_SOUND_PER_FRAME + 1)
  })

  it('never caps the blast, whatever the count', () => {
    const { sound, play } = soundOn({ samePerFrame: 1 })
    for (let index = 0; index < 3; index++) sound.onSound('explode', FIRE, 1, { effect: 'grenade' })
    expect(play).toHaveBeenCalledTimes(3)
  })
})
