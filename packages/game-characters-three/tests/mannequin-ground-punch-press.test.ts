import { skeleton as pure } from '@adatechnology/game-characters'
import { expect, it, vi } from 'vitest'

import type * as Beside from '../src/test-area/mannequin-ground-beside'
import type * as Rising from '../src/test-area/mannequin-punch-rising'
import { openPunchBench } from './helpers/punch-bench'

/** What the place beside a body on the floor costs is paid before the press, a piece a frame (`createGroundBeside`), and nothing of it for a body that is not lying. */
const counted = vi.hoisted(() => ({ searches: 0, steps: 0, rising: 0 }))
vi.mock('../src/test-area/mannequin-ground-beside', async (original) => {
  const kit = await original<typeof Beside>()
  return {
    createGroundBeside: (skeleton: Parameters<typeof kit.createGroundBeside>[0]): Beside.GroundBesideAim => {
      const made = kit.createGroundBeside(skeleton)
      return {
        warm: made.warm,
        search: (thrown) => {
          counted.searches++
          const steps = made.search(thrown)
          const next = steps.next.bind(steps)
          steps.next = () => (counted.steps++, next())
          return steps
        },
      }
    },
  }
})
vi.mock('../src/test-area/mannequin-punch-rising', async (original) => {
  const kit = await original<typeof Rising>()
  return { ...kit, risingPunchOf: (...given: Parameters<typeof kit.risingPunchOf>) => (counted.rising++, kit.risingPunchOf(...given)) }
})
// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

const ID = 'average_f'
const BESIDE_IT = 'child'

const lay = async () => {
  const { fallOf } = pure
  let lie = 1e6
  vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie }
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, frames, bodyOf, standAt } = bench
  const fell = async (id: string, seconds: number): Promise<void> => {
    lie = seconds
    const { x, z } = bodyOf(id)
    standAt(id, 0.8, [x, 0.3, z])
    for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
      frames(5)
      await play.ready()
    }
    play.setKickRoll(() => 0.99)
    frames(120)
    expect(play.kick('sweep')).toBe(true)
    for (let i = 0; i < 600 && play.npcOf(id)!.kick.down !== 'lie'; i++) {
      frames(1)
      if (play.npcOf(id)!.kick.down === null) await play.ready()
    }
    expect(play.npcOf(id)!.kick.down).toBe('lie')
  }
  expect(play.cast(ID, 'untrained')).toBe(true)
  return { ...bench, fell }
}

it('a second punch at the same body finds its place already looked for', async () => {
  const { play, room, frames, avatar, bodyOf, standAt, punch, placeOf, fell } = await lay()
  await fell(ID, 1e6)
  frames(60)
  const { x, z } = bodyOf(ID)
  standAt(ID, 0.8, [x, 0.3, z])
  room.look([...room.playerPosition.slice(0, 1), 1.6, room.playerPosition[2]] as [number, number, number], [...placeOf(ID, 'chest')])
  frames(200)
  punch(ID, 'punch_right')
  // on guard, and on the way back from the blow
  for (let i = 0; i < 180; i++) {
    room.look([room.playerPosition[0], 1.6, room.playerPosition[2]], [...placeOf(ID, 'chest')])
    frames(1)
  }
  expect(avatar().fight.state).not.toBe('off')
  const before = { ...counted }
  const started = performance.now()
  expect(play.act('punch_right')).toBe(true)
  console.log(`press: guard ${avatar().fight.state}, searches ${counted.searches - before.searches}, steps ${counted.steps - before.steps}, ${(performance.now() - started).toFixed(1)} ms`)
  expect(counted.steps - before.steps).toBe(0)
}, 600000)

it('a body getting up under the aim is not planned every frame for another one lying at hand', async () => {
  const { play, room, frames, bodyOf, placeOf, fell } = await lay()
  // the one of the grid two metres from it stays lying, this one gets up
  await fell(BESIDE_IT, 1e6)
  await fell(ID, 8)
  for (let i = 0; i < 1500 && play.npcOf(ID)!.kick.down !== 'rise'; i++) frames(1)
  expect(play.npcOf(ID)!.kick.down).toBe('rise')
  const [rising, lying] = [bodyOf(ID), bodyOf(BESIDE_IT)]
  const way = Math.atan2(lying.x - rising.x, lying.z - rising.z)
  room.look([rising.x + Math.sin(way) * 0.9, 1.6, rising.z + Math.cos(way) * 0.9], [...placeOf(ID, 'chest')])
  const [px, , pz] = room.playerPosition
  expect(Math.hypot(px - lying.x, pz - lying.z)).toBeLessThan(2)
  expect(play.fight.state).toBe('off')
  const before = counted.rising
  let idle = 0
  for (let i = 0; i < 30 && play.npcOf(ID)!.kick.down === 'rise'; i++, idle++) {
    room.look([px, 1.6, pz], [...placeOf(ID, 'chest')])
    frames(1)
  }
  console.log(`press: ${idle} frames at rest with one rising under the aim, ${counted.rising - before} plans of a rising punch`)
  expect(counted.rising - before).toBe(0)
}, 600000)
