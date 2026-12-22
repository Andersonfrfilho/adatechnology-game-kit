import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createPlayer } from '../src/player'

/** The world paused with the player knocked down: the view does not rise from a body that stays where it is (`Player.update` with `knockDt` 0). */
describe('a knock while the world is paused', () => {
  it('neither falls further, lies less nor gets up', () => {
    const camera = new THREE.PerspectiveCamera()
    const player = createPlayer(THREE, {
      camera,
      dom: document.createElement('div'),
      colliders: [],
      limit: 50,
      start: [0, 0, 5],
      hooks: { primaryDown: () => undefined, primaryUp: () => undefined, secondary: () => undefined, key: () => undefined, wheel: () => undefined },
    })
    player.knock({ velocity: [0, 0, 0], airborne: false, lying: 0, lieLeft: 3, down: true, wounded: true, away: [0, 0, 1] })
    for (let f = 0; f < 60; f++) player.update(1 / 60)
    expect(player.knocked?.down).toBe(true)
    const lying = player.knocked!.lying
    const left = player.knocked!.lieLeft
    const height = camera.position.y
    for (let f = 0; f < 180; f++) player.update(1 / 60, 0)
    expect(player.knocked?.lying).toBe(lying)
    expect(player.knocked?.lieLeft).toBe(left)
    expect(camera.position.y).toBeCloseTo(height, 6)
    for (let f = 0; f < 180; f++) player.update(1 / 60)
    expect(player.knocked).toBeNull()
    player.dispose()
  })
})
