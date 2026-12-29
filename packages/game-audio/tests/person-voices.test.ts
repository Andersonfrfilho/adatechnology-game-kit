import { describe, expect, it } from 'vitest'

import { kitSampleDefaults } from '../src/kit-samples'
import groups from '../src/data/voice-groups.json'

describe('the voices of the living', () => {
  it('share a limit of their own, on the bus of the voices, and nothing made stands in for them while they load', () => {
    for (const id of ['person_call_male', 'person_scream_female', 'person_scream_child']) {
      expect(kitSampleDefaults({ id, category: 'personagem' })).toMatchObject({ bus: 'voices', group: 'person_voice', silentWhileLoading: true })
    }
    expect(groups.person_voice.maxConcurrent).toBeLessThanOrEqual(3)
  })
})
