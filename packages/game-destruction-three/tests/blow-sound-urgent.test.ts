import { createAudioRecorder } from '@adatechnology/golden-tool'
import { GAME_SFX_BANK, LIBRARY_BANK, createAudioEngine } from '@adatechnology/game-audio'
import type { VoiceStartEvent } from '@adatechnology/game-audio'
import { describe, expect, it } from 'vitest'

import { createDestructionSound } from '../src'

describe('the sound of the blow is built in the call, not behind the debris in the start queue (spec 017)', () => {
  it('a blast with the queue full and no budget left is built at once; the impact of a round too', () => {
    const recorder = createAudioRecorder()
    const events: VoiceStartEvent[] = []
    const engine = createAudioEngine({ banks: [GAME_SFX_BANK, LIBRARY_BANK], createContext: () => recorder.context, deferredStart: { budgetMs: 0 }, onVoiceStart: (event) => events.push(event) })
    const sound = createDestructionSound(engine)
    engine.warmUp()
    for (let index = 0; index < 20; index++) engine.play('sfx_pistol', { distance: 0 })
    const waiting = engine.deferredQueue?.()?.pending() ?? 0
    expect(waiting).toBeGreaterThan(0)
    const before = events.length
    sound.onSound('explode', [0, 0, 0], 1, { effect: 'grenade' })
    expect(events.length).toBeGreaterThan(before)
    expect(engine.deferredQueue?.()?.pending()).toBe(waiting)
    const afterBlast = events.length
    sound.onSound('impact_metal_ballistic', [0, 0, 0], 1)
    expect(events.length).toBeGreaterThan(afterBlast)
    expect(engine.deferredQueue?.()?.pending()).toBe(waiting)
  })
})
