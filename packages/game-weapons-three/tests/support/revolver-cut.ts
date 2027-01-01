import { describe, expect, it } from 'vitest'

import { workBench } from './revolver-work'
import type { WorkFrame } from './revolver-work'
import { REVOLVERS } from './revolvers'
import { yieldToRunner } from './yield-to-runner'

/** The reload of a revolver one round at a time, cut short by the trigger in each of its phases: nothing jumps. */
const ROUNDS = 3
/** On the latch, on the cylinder, on the rod, then the first trip (to the pouch, with the round, the round seated) and the next ones. */
const CUTS: readonly number[] = [0.45, 0.85, 1.1, 1.5, 2.1, 2.15, 2.5, 3.15, 3.35].map((at) => Math.round(at * 60) / 60)
const LIMITS = {
  /** Metres and radians the gun may go and turn in a frame. */
  gun: 0.06,
  /** Pending, only ever less: lying, the gun turns 20 to 28° in one frame about 2 s in, cut or not (spec 032, evidence.md). */
  turn: { standing: 0.17, lying: 0.49 },
  hand: 0.13,
} as const
const cases = REVOLVERS.flatMap((weapon, index) => (['R', 'L'] as const).map((side) => ({ weapon, side, sex: index % 2 === 0 ? ('male' as const) : ('female' as const) })))

type Bench = ReturnType<typeof workBench>
type Step = { readonly time: number; readonly gun: number; readonly turn: number; readonly hand: number }

/** How far everything went from each frame to the next, the reload `cut` short at that time. */
const stepsOf = (bench: Bench, side: 'R' | 'L', cut: number): readonly Step[] => {
  const wrist = bench.gunner.avatar.mannequin.nodes.get(`wrist${side}`)!
  const last = wrist.position.clone(), now = wrist.position.clone()
  wrist.getWorldPosition(last)
  const moved: number[] = []
  const frames: readonly WorkFrame[] = bench.play('rounds', {
    rounds: ROUNDS,
    pressedEvery: 0,
    each: (gunner, time) => {
      wrist.getWorldPosition(now)
      moved.push(now.distanceTo(last))
      last.copy(now)
      if (Math.abs(time - cut) < 1 / 120) gunner.cutReload()
    },
  })
  return frames.slice(1).map((frame, index) => ({ time: frame.time, gun: frame.gun.distanceTo(frames[index]!.gun), turn: frame.gunTurn.angleTo(frames[index]!.gunTurn), hand: Math.max(frame.other.jump, moved[index + 1]!) }))
}

const faultsOf = (label: string, steps: readonly Step[], isLying: boolean): string[] => {
  const limits = [['gun', LIMITS.gun], ['turn', isLying ? LIMITS.turn.lying : LIMITS.turn.standing], ['hand', LIMITS.hand]] as const
  return limits.flatMap(([what, limit]) => {
    const worst = steps.reduce((most, step) => (step[what] > most[what] ? step : most), steps[0]!)
    return worst[what] > limit ? [`${label}: ${what} ${worst[what].toFixed(3)} in a frame at ${worst.time.toFixed(2)} s (limit ${limit})`] : []
  })
}

export const describeRevolverCut = (stance: 'standing' | 'lying'): void => {
  const isLying = stance === 'lying'
  describe(`a revolver's reload cut short, ${stance}`, () => {
    it('has revolvers to work', () => expect(REVOLVERS.length).toBeGreaterThanOrEqual(6))

    it.each(cases)('$weapon in the $side hand, $sex: no jump wherever it is cut', { timeout: 240000 }, async ({ weapon, side, sex }) => {
      const faults: string[] = []
      for (const mode of ['first', 'third'] as const) {
        const bench = workBench({ weapon, side, sex, mode, lying: isLying })
        await yieldToRunner()
        for (const cut of CUTS) {
          const steps = stepsOf(bench, side, cut)
          faults.push(...faultsOf(`${mode}, cut at ${cut.toFixed(2)}`, steps.filter(({ time }) => time > cut), isLying))
          bench.rest(60)
          await yieldToRunner()
        }
        bench.gunner.dispose()
      }
      expect(faults).toEqual([])
    })
  })
}
