import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/** What takes one of the two out of the clinch of the player: both are let go of, neither jumps, and nothing stays held. */
const ID = 'average_f'
type Opened = Awaited<ReturnType<typeof openPlayerClinch>>
type Cut = readonly [string, (opened: Opened) => void]

const CASES: readonly Cut[] = [
  ['the body about falls', ({ play }) => void play.fallNpc(ID, { cause: 'sweep', direction: [0, -1] })],
  ['the player is felled by a shove', ({ play }) => void play.fallPlayer({ cause: 'shove', direction: [0, -1] })],
]

const cutShort = async (name: string, cut: Cut[1]): Promise<void> => {
  const opened = await openPlayerClinch('third')
  const { play, room, frames, untilHeld, clinching } = opened
  const scene = room.scene as unknown as THREE.Scene
  const roots = [scene.getObjectByName(`play-${ID}`)!, play.avatar!.root]
  const parts = roots.flatMap((root) => ['neck', 'hipL', 'hipR'].map((name) => root.getObjectByName(name)!))
  expect(untilHeld(ID), name).toBe(true)
  frames(45)
  const places = (): THREE.Vector3[] => parts.map((part) => part.getWorldPosition(new THREE.Vector3()))
  let last = places()
  let jump = 0, n = 0
  cut(opened)
  for (; n < 110 && clinching(ID); n++) {
    frames(1)
    const now = places()
    // (the fall itself goes faster later, as any fall does)
    if (n < 12) jump = Math.max(jump, ...now.map((place, i) => place.distanceTo(last[i]!)))
    last = now
  }
  console.log(name, 'free in', (n / 60).toFixed(2), 'the trunk leaves it at', (jump * 1000).toFixed(0), 'mm a frame')
  expect(clinching(ID), name).toBe(false)
  expect(jump, name).toBeLessThan(0.09)
}

describe('the clinch of the player cut short', { timeout: 170_000 }, () => {
  it.each(CASES)('%s: both are free soon', cutShort)
})
