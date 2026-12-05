import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createRiseWatch } from './helpers/rise-watch'

const STEP = 1 / 60
const CHIP = {}
const STAVE = {}

describe('the rise guard judges a rise against what the thing\'s own motion could reach', () => {
  it('a fragment at rest that climbs 0.5 m took energy from nowhere', () => {
    const watch = createRiseWatch({ limit: 0.3, step: STEP })
    for (let i = 0; i <= 60; i++) {
      watch.look(CHIP, 'chip', new THREE.Vector3(0, 0.02 + Math.min(0.5, i * 0.01), 0))
      watch.endStep()
    }
    expect(watch.worst()?.by ?? 0).toBeGreaterThan(0.3)
  })

  it('a stave sliding at 13 m/s that trips and flips up 0.47 m stays under its own reach', () => {
    const watch = createRiseWatch({ limit: 0.3, step: STEP })
    const at = new THREE.Vector3(0, 0.15, 0)
    let up = 0
    for (let i = 0; i < 120; i++) {
      if (i < 10) at.x += 13 * STEP
      else {
        up = Math.max(0, 3 * (i - 10) * STEP - 0.5 * 9.81 * ((i - 10) * STEP) ** 2)
        at.x += 3 * STEP
      }
      watch.look(STAVE, 'stave', new THREE.Vector3(at.x, 0.15 + up, at.z))
      watch.endStep()
    }
    expect(watch.worst()).toBeNull()
  })
})
