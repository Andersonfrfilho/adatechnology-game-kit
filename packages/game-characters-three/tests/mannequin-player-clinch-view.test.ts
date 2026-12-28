import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/** What the player sees and does in somebody's arms (`mannequin-player-clinch.test.ts` has the skins): the view neither jolts nor goes into the other, and any key lets it out. */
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

  it.each(['first', 'third'] as const)('in the %s person a punch, a kick, a shove or walking back frees the player at once, and it fights on', async (mode) => {
    const { play, untilHeld, untilFree, key, button, distance, frames } = await openPlayerClinch(mode)
    const id = 'average_f'
    const ways: Record<string, () => void> = {
      punch: () => {
        button('mousedown', 0)
        window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
      },
      kick: () => key('KeyK'),
      shove: () => void play.shove(),
      back: () => key('KeyS'),
    }
    const took: Record<string, number> = {}
    for (const [name, press] of Object.entries(ways)) {
      expect(untilHeld(id), name).toBe(true)
      const health = play.fightVitals(id)!.state.health
      frames(20)
      press()
      took[name] = untilFree(id, 200) / 60
      key('KeyS', 'keyup')
      if (name === 'kick') expect(play.fightVitals(id)!.state.health).toBeLessThan(health)
      expect(distance(id), name).toBeGreaterThan(0.85)
      play.fightVitals(id)!.reset()
      frames(60)
    }
    console.log(mode, 'seconds to be free', took)
    for (const seconds of Object.values(took)) expect(seconds).toBeLessThan(2.1)
    // and throws again
    expect(play.act('jab')).toBe(true)
  })
})
