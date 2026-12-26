import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

const looked = vi.hoisted(() => ({ times: 0 }))
vi.mock('../src/test-area/mannequin-ground-kick', async (original) => {
  const own = await original<typeof import('../src/test-area/mannequin-ground-kick')>()
  return {
    ...own,
    groundRegionTopOf: (...args: Parameters<typeof own.groundRegionTopOf>) => (looked.times++, own.groundRegionTopOf(...args)),
    groundKickWayOf: (...args: Parameters<typeof own.groundKickWayOf>) => (looked.times++, own.groundKickWayOf(...args)),
  }
})

/**
 * The frame a kick at a body lying is pressed in: the player among its limbs looks for a place to kick from all round it (`kickStandOf`), and looking its region up again from every one of those places took
 * a whole frame (17 ms in one press of ten, 30 at worst). The region is where it is: it is looked up a few times for the press, however many places there are.
 */
const MOST = 6

it('a kick pressed among the limbs of a body lying looks its region up once, not from every place round it', async () => {
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames } = bench
  const { node, phase, fell } = fellerOf(bench, 'average_f')
  await fell()
  frames(400, () => phase() === 'lie')
  const hips = node('hipL').lerp(node('hipR'), 0.5)
  const back = hips.clone().sub(node('neck')).setY(0)
  // kept behind a jab: every press looks for its place, and none is thrown before the last
  expect(play.act('jab')).toBe(true)
  const times = Array.from({ length: 8 }, (_, k) => {
    const from = back.clone().setLength(0.15).applyAxisAngle(new THREE.Vector3(0, 1, 0), (k * Math.PI) / 4).add(hips)
    const at = node('thoracic')
    room.look([from.x, 1.6, from.z], [at.x, at.y, at.z])
    frames(1)
    expect(phase()).toBe('lie')
    looked.times = 0
    expect(play.kick('front')).toBe(true)
    return looked.times
  })
  console.log(`ground kick press: the region looked up ${times.join(', ')} times`)
  expect(Math.max(...times)).toBeGreaterThan(0)
  expect(Math.max(...times)).toBeLessThanOrEqual(MOST)
}, 600000)
