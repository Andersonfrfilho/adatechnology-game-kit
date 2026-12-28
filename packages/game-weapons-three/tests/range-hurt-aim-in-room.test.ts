import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { openRangeRoom } from './support/range-in-room'

// Hurt hands in the range with the real room under it (owner, 2026-12-27): the room keeps the rounds and the aim, so what a hand lets go of or shakes has to be so there too.
let close: (() => void) | null = null
afterEach(() => {
  close?.()
  close = null
})
const opened = async (options: Parameters<typeof openRangeRoom>[0]) => {
  const made = await openRangeRoom(options)
  close = made.close
  return made
}

it('the shake of a hurt arm sends its rounds off, not the view; healed, they go as before', async () => {
  const { room, bench, run } = await opened({ weapon: 'glock_17' })
  const { tool, camera } = room
  const steady = tool.spread, looks = camera.getWorldQuaternion(new THREE.Quaternion())
  bench.set('wound_player', 'arm_right')
  let turned = 0
  run(2, () => void (turned = Math.max(turned, looks.angleTo(camera.getWorldQuaternion(new THREE.Quaternion())))))
  expect(tool.spread).toBeGreaterThan(steady + 0.5)
  expect(turned, 'the view, radians').toBeLessThan(1e-4)
  bench.set('wound_player', 'none')
  run(2)
  expect(tool.spread).toBe(steady)
}, 60_000)

describe.each(['third', 'first'] as const)('the gun of who aims at the player, %s person', (camera) => {
  it('falls with the wound of the panel, also after the player had let go of its own', async () => {
    const { room, bench, run, loose } = await opened({ camera })
    // both arms of the player first: its own gun is on the floor, and nobody is armed until it has one again
    bench.set('wound_player', 'both_arms_grave')
    run(1.5)
    expect(loose()).toHaveLength(1)
    bench.set('wound_player', 'none')
    bench.act('npc_arm')
    expect(document.body.textContent).toContain('Precisa de uma pistola na mão')
    room.setTool('beretta_92fs')
    run(1)
    expect(loose()).toHaveLength(0)
    bench.act('npc_arm')
    run(3)
    bench.set('wound_other', 'hand_right_grave')
    run(80 / 60)
    const [gun] = loose()
    expect(gun, 'on the floor').toBeDefined()
    expect(gun!.y).toBeLessThan(0.08)
    expect(gun!.z, 'by who had it').toBeLessThan(-2)
  }, 120_000)
})
