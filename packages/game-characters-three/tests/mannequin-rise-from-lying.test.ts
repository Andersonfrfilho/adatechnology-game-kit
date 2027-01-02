import type { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * Whoever gets up starts from where it lies, whatever felled it: one rise goes after several falls and begins where only one of them ends, so a body nobody struck on the floor jumped 62 to 65 cm after a sweep and 47
 * after a shove. Every joint as drawn, every frame from the body lying still to half a second into the rise.
 */
const IDS = ['tall_m', 'average_f', 'elder_m'] as const
const INTO_RISE = 30
/** The most a joint goes in the frame the rise begins, metres: the body lies still. */
const AS_IT_BEGINS = 0.005
/** The most a joint goes in a frame of the rise, metres, by body: a hand on its way to the floor, as measured before the falls took a real body's time. */
const IN_A_FRAME = { tall_m: 0.148, average_f: 0.126, elder_m: 0.132 } as const
type Fall = { readonly cause: pure.FallCause; readonly direction: readonly [number, number] }
/** Thrown back, forward and to a side (the body's frame). */
const CASES: readonly Fall[] = [
  { cause: 'sweep', direction: [0, -1] },
  { cause: 'sweep', direction: [1, 0] },
  { cause: 'shove', direction: [0, -1] },
  { cause: 'shove', direction: [0, 1] },
  { cause: 'shove', direction: [1, 0] },
  { cause: 'knockout', direction: [0, -1] },
  { cause: 'knockout', direction: [1, 0] },
]

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

it.each(IDS.flatMap((id) => CASES.map((fall) => [id, fall] as const)))('%s gets up from where it lies: %o', async (id, { cause, direction }) => {
  const { play, room, frames, rested } = bench
  expect(play.cast(id, 'untrained')).toBe(true)
  rested(id)
  const body = room.scene.getObjectByName(`play-${id}`)!
  const nodes = play.npcOf(id)!.skeleton.defs.flatMap(({ id: joint }) => body.getObjectByName(joint) ?? [])
  const phase = () => play.npcOf(id)!.kick.down
  const read = (): THREE.Vector3[] => nodes.map((node) => node.getWorldPosition(new THREE.Vector3()))
  expect(play.fallNpc(id, { cause, direction })).not.toBeNull()
  frames(300, () => phase() === 'lie')
  frames(20)
  expect(phase()).toBe('lie')
  let before = read()
  let risen = 0
  let start = { far: 0, joint: '-', frame: 1 }
  let worst = { far: 0, joint: '-', frame: 0 }
  for (let i = 0; i < 600 && risen < INTO_RISE; i++) {
    // (the clips of its rise, solved off the frame, come as it lies)
    if (risen === 0 && i % 60 === 0) await play.ready()
    frames(1)
    if (phase() === 'rise') risen++
    const now = read()
    now.forEach((at, k) => {
      const far = at.distanceTo(before[k]!)
      if (risen === 1 && far > start.far) start = { far, joint: nodes[k]!.name, frame: 1 }
      if (far > worst.far) worst = { far, joint: nodes[k]!.name, frame: risen }
    })
    before = now
  }
  const row = `${id} ${cause} ${direction.join()}: ${worst.joint} ${(worst.far * 100).toFixed(1)} cm in a frame, ${worst.frame} into the rise; ${start.joint} ${(start.far * 100).toFixed(1)} cm as it begins`
  console.log(`rise from lying: ${row}`)
  frames(900, () => phase() === null)
  expect(risen).toBe(INTO_RISE)
  expect(start.far, row).toBeLessThanOrEqual(AS_IT_BEGINS)
  expect(worst.far, row).toBeLessThanOrEqual(IN_A_FRAME[id])
}, 600000)
