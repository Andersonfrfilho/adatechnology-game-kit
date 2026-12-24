import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createPlayer } from '../src/player'
import type { Player } from '../src/player'

const DEG = Math.PI / 180
const FRAME = 1 / 60
const UP = 25
const DOWN = -60
const LOOK_AT = 10 * DEG

/** A player over a fake body: what it says of its head and of its fall is what the test sets. */
const open = (): { player: Player; body: { head: number; falling: boolean; atEyes: boolean }; elevation: () => number; run: (seconds: number) => void; drag: (pixels: number) => void } => {
  const camera = new THREE.PerspectiveCamera()
  const body = { head: 0, falling: false, atEyes: true }
  const dom = document.createElement('div')
  const player = createPlayer(THREE, {
    camera,
    dom,
    colliders: [],
    limit: 50,
    start: [0, 0, 0],
    hooks: { primaryDown: () => undefined, primaryUp: () => undefined, secondary: () => undefined, key: () => undefined, wheel: () => undefined },
    headElevationOf: () => body.head,
    fallingOf: () => body.falling,
    atEyesOf: () => body.atEyes,
  })
  player.setPose([0, 1.7, 0], 0, LOOK_AT)
  const forward = new THREE.Vector3()
  return {
    player,
    body,
    elevation: () => Math.asin(camera.getWorldDirection(forward).y) / DEG,
    run: (seconds) => {
      for (let i = 0; i < seconds / FRAME; i++) player.update(FRAME)
    },
    // a drag down the page (positive pixels) or up it, as with no pointer lock
    drag: (pixels) => {
      dom.dispatchEvent(new MouseEvent('mousedown', { button: 0 }))
      window.dispatchEvent(new MouseEvent('mousemove', { movementY: pixels }))
      window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
    },
  }
}

describe("the player's view follows the body felled", () => {
  it('turns up to 25 degrees and down to 60 with no knock, and comes back to the very look', () => {
    const { player, body, elevation, run } = open()
    body.falling = true
    body.head = 80 * DEG
    run(2)
    expect(elevation()).toBeCloseTo(UP, 1)
    body.head = -80 * DEG
    run(2)
    expect(elevation()).toBeCloseTo(DOWN, 0)
    body.falling = false
    run(2)
    expect(elevation()).toBeCloseTo(LOOK_AT / DEG, 6)
    player.dispose()
  })

  it('a second fall in the middle of the way back goes on from where the view is', () => {
    const { player, body, elevation, run } = open()
    body.falling = true
    body.head = -80 * DEG
    run(2)
    body.falling = false
    run(0.2)
    const midway = elevation()
    expect(midway).toBeGreaterThan(DOWN + 5)
    expect(midway).toBeLessThan(LOOK_AT / DEG - 5)
    body.falling = true
    run(FRAME)
    expect(Math.abs(elevation() - midway)).toBeLessThan(2)
    run(2)
    expect(elevation()).toBeCloseTo(DOWN, 0)
    player.dispose()
  })

  it('the knock turns it too, the body saying nothing of a fall', () => {
    const { player, body, elevation, run } = open()
    body.head = -80 * DEG
    player.knock({ velocity: [0, 0, 0], airborne: false, down: true, wounded: false, lieLeft: 3, lying: 0 })
    run(1.5)
    expect(elevation()).toBeLessThan(DOWN + 2)
    player.dispose()
  })

  it('a view set on purpose drops the turn at once', () => {
    for (const set of ['setPose', 'look'] as const) {
      const { player, body, elevation, run } = open()
      body.falling = true
      body.head = -80 * DEG
      run(2)
      body.falling = false
      if (set === 'setPose') player.setPose([0, 1.7, 0], 0, 0)
      else player.look([0, 1.7, 0], [0, 1.7, -10])
      expect(elevation()).toBeCloseTo(0, 6)
      player.dispose()
    }
  })

  it('the mouse does not take the falling view past its limits', () => {
    for (const [head, pixels, limit] of [
      [80, -400, UP],
      [-80, 400, DOWN],
    ] as const) {
      const { player, body, elevation, run, drag } = open()
      body.falling = true
      body.head = head * DEG
      run(2)
      drag(pixels)
      expect(Math.abs(elevation() - limit)).toBeLessThan(0.5)
      player.dispose()
    }
  })

  it('from outside the body a knock does not hold the mouse: the third-person camera takes the player\'s own pitch', () => {
    const { player, body, run, drag } = open()
    body.atEyes = false
    body.head = -80 * DEG
    player.knock({ velocity: [0, 0, 0], airborne: false, down: true, wounded: false, lieLeft: 3, lying: 0 })
    run(1.5)
    const before = player.pitch
    drag(200)
    expect(before - player.pitch).toBeCloseTo(200 * 0.0022, 3)
    player.dispose()
  })
})
