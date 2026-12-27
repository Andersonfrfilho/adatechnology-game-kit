import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openKickBench } from './helpers/kick-bench'
import { openPunchBench } from './helpers/punch-bench'
import type { Vec } from './helpers/punch-bench'

/**
 * The front kick to the groin (owner, 2026-12-27: "a mulher tem opção de dar chute nas genitais do homem isso faz ele cair"): the player a woman, a man in front of her at 0.7 m, the aim low on the front of his
 * pelvis: the foot on that place in the first person as in the third, he goes down by the fall of its own and gets up later. A woman and a child in the same place take the ordinary front kick.
 */
const AT = 0.7
let bench: Awaited<ReturnType<typeof openPunchBench>>
let kicks: ReturnType<typeof openKickBench>
/** What is solved off the frame, there. */
const settle = async (): Promise<void> => {
  bench.frames(40)
  const ready = bench.play.ready()
  bench.frames(1)
  await ready
  bench.frames(5)
}
beforeAll(async () => {
  bench = await openPunchBench()
  kicks = openKickBench(bench)
  bench.play.setBody('average_f')
  await settle()
}, 600000)

const groinOf = (id: string): Vec => {
  const { x, z, yaw } = bench.bodyOf(id)
  const at = new Float64Array(3)
  pure.groinPointOf({ skeleton: bench.play.npcOf(id)!.skeleton, posed: bench.posedOf(id), frame: { x, y: 0, z, yaw } }, at, new Float64Array(3))
  return [at[0]!, at[1]!, at[2]!]
}
/** The kick at the groin of `id`, his hands down, from the first or the third person; every clip a fall of his may play there. */
const kickThere = async (id: string, view: 'first' | 'third', temperament: 'untrained' | 'fighter' = 'untrained') => {
  const { play, frames, room, rested, standAt } = bench
  expect(play.cast(id, temperament)).toBe(true)
  frames(900, () => play.npcOf(id)!.kick.down === null)
  rested(id)
  room.setCameraMode(view)
  const aim = (): void => (view === 'third' ? kicks.crosshairAt(id, AT, groinOf(id)) : standAt(id, AT, groinOf(id)))
  aim()
  bench.dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
  await settle()
  window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  frames(20)
  aim()
  frames(1)
  const { falls, groins } = play.fight.kicks
  const mark = groinOf(id)
  const { yaw } = bench.bodyOf(id)
  const ball = new Float64Array(3)
  /** How far the ball of the foot is from the place across and up, as it is nearest to it (metres). */
  let nearest = Infinity, off = Infinity
  const shot = kicks.kick(id, 'front', false, () => {
    const { skeleton, drawn, root } = bench.avatar()
    pure.carriedPointOf(skeleton, drawn, pure.kickBallOf(skeleton, 'ball', 'R'), ball)
    const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y)
    const [x, y, z] = [root.position.x + ball[0]! * c + ball[2]! * s - mark[0], root.position.y + ball[1]! - mark[1], root.position.z - ball[0]! * s + ball[2]! * c - mark[2]]
    if (Math.hypot(x, y, z) >= nearest) return
    nearest = Math.hypot(x, y, z)
    off = Math.hypot(x * Math.cos(yaw) - z * Math.sin(yaw), y)
  })
  room.setCameraMode('first')
  const made = { falls: play.fight.kicks.falls - falls, groins: play.fight.kicks.groins - groins }
  console.log(`${id} ${view} ${temperament}: ${shot.region}, contact ${(shot.contact * 100).toFixed(1)}, off the mark ${(off * 100).toFixed(1)}, inside ${(shot.deepest * 100).toFixed(1)}, standing foot ${(shot.slid * 100).toFixed(1)} cm, falls ${made.falls}, groins ${made.groins}`)
  return { ...shot, ...made, off }
}

describe('the kick to the groin on the room\'s bodies', () => {
  for (const id of ['elder_m', 'tall_m'])
    for (const view of ['first', 'third'] as const)
      it(`${id}, ${view} person: the foot on the place, he goes down and gets up later`, async () => {
        const { play, frames } = bench
        const shot = await kickThere(id, view)
        expect(shot.landed).toBe(true)
        expect(shot.contact).toBeLessThan(0.03)
        expect(shot.off).toBeLessThan(0.03)
        expect(shot.deepest).toBeLessThan(0.03)
        expect(shot).toMatchObject({ groins: 1, falls: 1 })
        const phases: string[] = []
        let seconds = 0
        frames(2400, () => {
          const { down } = play.npcOf(id)!.kick
          if (down && phases.at(-1) !== down) phases.push(down)
          if (down) seconds += 1 / 60
          return down === null
        })
        expect(phases.at(-1)).toBe('rise')
        expect(play.npcOf(id)!.kick.down).toBeNull()
        expect(seconds).toBeGreaterThan(6)
      }, 600000)

  it('a woman and a child take the ordinary kick', async () => {
    for (const id of ['average_f', 'child']) {
      const shot = await kickThere(id, 'first')
      expect(shot, id).toMatchObject({ groins: 0, falls: 0 })
      expect(bench.play.npcOf(id)!.kick.down, id).toBeNull()
    }
  }, 600000)

  it('a fighter who sees it coming keeps it out: no fall', async () => {
    const { blocked, dodged } = bench.play.fight.kicks
    const shot = await kickThere('tall_m', 'first', 'fighter')
    expect(shot).toMatchObject({ groins: 0, falls: 0 })
    expect(bench.play.fight.kicks.blocked + bench.play.fight.kicks.dodged).toBe(blocked + dodged + 1)
  }, 600000)

  it('a man at the keys has the ordinary kick', async () => {
    bench.play.setBody('average_m')
    await settle()
    expect(await kickThere('elder_m', 'first')).toMatchObject({ groins: 0, falls: 0 })
  }, 600000)
})
