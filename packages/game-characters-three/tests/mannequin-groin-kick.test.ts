import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openGroinBench } from './helpers/groin-bench'
import { createHeadInBody } from './helpers/head-in-body'

/**
 * The front kick to the groin (owner, 2026-12-27: "a mulher tem opção de dar chute nas genitais do homem isso faz ele cair"): the player a woman, a man in front of her at 0.7 m, the aim low on the front of his
 * pelvis: the foot on that place in the first person as in the third, he goes down by the fall of its own, his head aside of hers, and gets up later; a graze only folds him. A woman and a child in the same place
 * take the ordinary front kick. A rule of the area's own: `mannequin-groin-kick-rule.test.ts`.
 */
let bench: Awaited<ReturnType<typeof openGroinBench>>
beforeAll(async () => {
  bench = await openGroinBench()
}, 600000)

describe('the kick to the groin on the room\'s bodies', () => {
  for (const id of ['elder_m', 'tall_m'])
    for (const view of ['first', 'third'] as const)
      it(`${id}, ${view} person: the foot on the place, he goes down and gets up later`, async () => {
        const { play, frames } = bench
        const shot = await bench.kickThere(id, { view })
        expect(shot.landed).toBe(true)
        expect(shot.contact).toBeLessThan(0.03)
        expect(shot.off).toBeLessThan(0.03)
        expect(shot.deepest).toBeLessThan(0.03)
        expect(shot).toMatchObject({ groins: 1, falls: 1 })
        const phases: string[] = []
        let seconds = 0
        // he goes down where he stands: nothing carries him off over the floor (her hips, looked round too near, pushed him 8.5 m away)
        const [sx, sz] = bench.pelvisDrawn(id)
        let last = [sx, sz] as readonly [number, number]
        let far = 0, step = 0
        frames(2400, () => {
          const { down } = play.npcOf(id)!.kick
          if (down && phases.at(-1) !== down) phases.push(down)
          if (down) seconds += 1 / 60
          const [x, z] = bench.pelvisDrawn(id)
          far = Math.max(far, Math.hypot(x - sx, z - sz))
          step = Math.max(step, Math.hypot(x - last[0], z - last[1]))
          last = [x, z]
          return down === null
        })
        expect(phases.at(-1)).toBe('rise')
        expect(play.npcOf(id)!.kick.down).toBeNull()
        expect(seconds).toBeGreaterThan(6)
        console.log(`${id} ${view}: his pelvis ${(far * 100).toFixed(0)} cm from where it was at most, ${(step * 100).toFixed(1)} cm in a frame`)
        expect(far).toBeLessThan(1)
        expect(step).toBeLessThan(0.065)
      }, 600000)

  for (const id of ['elder_m', 'tall_m'])
    for (const lead of [false, true])
      it(`${id}, the ${lead ? 'left' : 'right'} leg: his head goes down beside hers, not into her face nor her chest`, async () => {
        const gapsOf = createHeadInBody(bench)
        const least = { head: Infinity, chest: Infinity }
        let since = 0
        const read = (): void => {
          if (bench.play.npcOf(id)!.kick.down === null || since++ > 30) return
          const { head, chest } = gapsOf(id)
          least.head = Math.min(least.head, head)
          least.chest = Math.min(least.chest, chest)
        }
        expect(await bench.kickThere(id, { lead, each: read })).toMatchObject({ landed: true, groins: 1, falls: 1 })
        bench.frames(31, () => (read(), since > 30))
        expect(since).toBeGreaterThan(30)
        console.log(`${id}: his head ${(least.head * 100).toFixed(1)} cm from hers, ${(least.chest * 100).toFixed(1)} cm from her chest at the least`)
        expect(least.head).toBeGreaterThan(0.05)
        expect(least.chest).toBeGreaterThan(0.05)
      }, 600000)

  it('a graze folds him with a hand over the place, on his feet', async () => {
    const { play } = bench
    let hurt: unknown = null
    // the left leg from 0.9 m only just gets there: the skin of the foot stays past `GROIN_KICK_CLEAN` of his
    const shot = await bench.kickThere('elder_m', { lead: true, at: 0.9, each: () => (hurt ??= play.npcOf('elder_m')!.hurt) })
    expect(shot).toMatchObject({ landed: true, groins: 1, falls: 0 })
    expect(play.npcOf('elder_m')!.kick.down).toBeNull()
    expect(hurt).toEqual(pure.groinHurtPlaceOf(play.npcOf('elder_m')!.skeleton))
  }, 600000)

  it('a woman and a child take the ordinary kick', async () => {
    for (const id of ['average_f', 'child']) {
      const shot = await bench.kickThere(id)
      expect(shot, id).toMatchObject({ landed: true, groins: 0, falls: 0 })
      expect(bench.play.npcOf(id)!.kick.down, id).toBeNull()
    }
  }, 600000)

  it('a fighter who sees it coming keeps it out: no fall', async () => {
    const { blocked, dodged } = bench.play.fight.kicks
    const shot = await bench.kickThere('tall_m', { temperament: 'fighter' })
    expect(shot).toMatchObject({ groins: 0, falls: 0 })
    expect(bench.play.fight.kicks.blocked + bench.play.fight.kicks.dodged).toBe(blocked + dodged + 1)
  }, 600000)

  it('a man at the keys has the ordinary kick', async () => {
    await bench.playAs('average_m')
    expect(await bench.kickThere('elder_m')).toMatchObject({ landed: true, groins: 0, falls: 0 })
  }, 600000)
})
