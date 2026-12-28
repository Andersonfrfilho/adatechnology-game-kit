import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/** What the player sees in somebody's arms (`mannequin-player-clinch.test.ts` has the skins): the view neither jolts nor goes into the other. */
describe('the player in the arms of a body about', { timeout: 170_000 }, () => {
  it.each(['average_f', 'elder_m', 'tall_m'])('%s, in the first person: the view is steady and never in the other', async (id) => {
    const { room, frames, clinching, untilHeld, reader } = await openPlayerClinch('first')
    expect(untilHeld(id)).toBe(true)
    const read = reader(id)
    const eye = (): THREE.Vector3 => (room.camera as unknown as THREE.Camera).getWorldPosition(new THREE.Vector3())
    // (the view is the script's until the first frame of its own)
    frames(1)
    let last = eye(), way = new THREE.Vector3()
    let jolt = 0, shake = 0, near = Infinity
    for (let n = 0; n < 300 && clinching(id); n++) {
      frames(1)
      const now = eye()
      const went = now.clone().sub(last)
      jolt = Math.max(jolt, went.length())
      if (n > 0) shake = Math.max(shake, went.clone().sub(way).length())
      ;[last, way] = [now, went]
      if (n % 5 === 0) near = Math.min(near, read.clear(0, now))
    }
    console.log(`${id}: the eye goes ${(jolt * 1000).toFixed(0)} mm a frame, changes by ${(shake * 1000).toFixed(1)}, ${(near * 100).toFixed(0)} cm from its skin`)
    expect(jolt).toBeLessThan(0.045)
    expect(shake).toBeLessThan(0.013)
    // (the near plane is at 5 cm)
    expect(near).toBeGreaterThan(0.05)
  })
})
