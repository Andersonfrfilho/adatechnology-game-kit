import { describe, expect, it } from 'vitest'

import { kitSampleDefaults } from '../src/kit-samples'
import { BODY_FOLEY_BANK } from '../src/recipes/body-foley'
import { createVoiceManager } from '../src/voices'
import groups from '../src/data/voice-groups.json'

describe('the voices of the living', () => {
  it('share a limit of their own, on the bus of the voices, and nothing made stands in for them while they load', () => {
    for (const id of ['person_call_male', 'person_scream_female', 'person_scream_child']) {
      expect(kitSampleDefaults({ id, category: 'personagem' })).toMatchObject({ bus: 'voices', group: 'person_voice', silentWhileLoading: true })
    }
    expect(groups.person_voice.maxConcurrent).toBeLessThanOrEqual(3)
  })
})

describe('the joints of the dead that get up', () => {
  it('crack one or two at a time, the near ones: thirty of them at once are noise, and noise is a hiss', () => {
    const cracks = BODY_FOLEY_BANK.sounds?.filter(({ id }) => id.startsWith('bone_crack'))
    expect(cracks).toHaveLength(4)
    for (const crack of cracks ?? []) expect(crack.group).toBe('bone_crack')
    const voices = createVoiceManager()
    let heard = 0
    for (let n = 0; n < 16; n++) {
      if (voices.request({ group: 'bone_crack', priority: 2, gain: 1, length: 0.2, distance: 5 }).accepted) heard++
      voices.advance(1 / 16)
    }
    expect(voices.request({ group: 'bone_crack', priority: 2, gain: 1, length: 0.2, distance: 20 }).accepted).toBe(false)
    expect(heard).toBeGreaterThan(0)
    expect(heard).toBeLessThanOrEqual(3)
  })
})
