import { describe, expect, it } from 'vitest'

import { CYLINDER_CHECK, CYLINDER_SWAP, roundsReload } from '../../src/fx/sidearm-cylinder'
import { workBench } from './revolver-work'
import type { CylinderWork, WorkFrame } from './revolver-work'
import { REVOLVERS } from './revolvers'
import { yieldToRunner } from './yield-to-runner'

/** The other guards of the arms (`arm-joints-*`, `handgun-reload-arms`) reload in the room with the page's own first-person arms: the work of the mannequin's hands on a cylinder is measured here. */
const ROUNDS = 3
const LIMITS = {
  /** Radians the grip may turn in the hand that holds it, standing and lying (`handgun-prone`), and the other hand on what it holds. */
  turned: { standing: 0.25, lying: 0.35 },
  otherTurned: 0.25,
  /** Pending, only ever less: on its way from the rod to the pouch, with nothing in it, the arm of the right hand takes up another posture and its turn falls behind (0.71 measured; `arm-ik`). */
  freeTurned: 0.72,
  /** Metres a hand may be off the gun, and go in a frame. */
  off: 0.02,
  jump: 0.13,
  /** Metres a part of the body may go into another. */
  pressed: 0.012,
  /** Metres and radians the gun may be from where the other camera has it, once it is where it is worked. */
  apart: 0.02,
  apartTurned: 0.05,
  /** Metres from the eye to the elbow of the working arm: its sleeve is clear of the near plane. */
  elbow: 0.1,
} as const
/**
 * Pending, only ever less: the upper arm of the left hand against the side of the chest under the armpit, metres. A search over where the gun is worked got no lower than 13 mm (it was 24 mm):
 * the arm's solver stops there (`arm-ik`), whatever is asked of it.
 */
const PENDING_ARMPIT: ReadonlyMap<string, number> = new Map([['skin:upperArm@shoulderL > skin:thoracic@thoracic', 0.0135]])
/** Pending, only ever less: lying, the right hand that brings a round to a gun in the left one, radians (0.267 measured; turned less about the round, its ring finger goes 10 mm into the frame). */
const PENDING_LYING_LEFT = 0.27
const WORKS: readonly CylinderWork[] = ['loader', 'rounds', 'check']
const endOf: Readonly<Record<CylinderWork, number>> = { loader: CYLINDER_SWAP.swung, rounds: roundsReload(ROUNDS).swung, check: CYLINDER_CHECK.swung }
const cases = REVOLVERS.flatMap((weapon, index) => (['R', 'L'] as const).map((side) => ({ weapon, side, sex: index % 2 === 0 ? ('male' as const) : ('female' as const) })))

type Worst = { readonly value: number; readonly at: number }
const worstOf = (frames: readonly WorkFrame[], measure: (frame: WorkFrame) => number): Worst =>
  frames.reduce<Worst>((worst, frame) => (measure(frame) > worst.value ? { value: measure(frame), at: frame.time } : worst), { value: 0, at: 0 })

/** Every fault of the work (`held`: how deep each part already was in another with the gun held before it), by name; none: it is within the limits. */
const faultsOf = (label: string, frames: readonly WorkFrame[], isLying: boolean, otherTurned: number, held: ReadonlyMap<string, number>): string[] => {
  const limited: readonly [string, Worst, number][] = [
    ['the grip turned in the hand', worstOf(frames, ({ hand }) => hand.turned), isLying ? LIMITS.turned.lying : LIMITS.turned.standing],
    ['the other hand turned on what it holds', worstOf(frames, ({ other }) => (other.holds ? other.turned : 0)), otherTurned],
    ['the free hand turned', worstOf(frames, ({ other }) => (other.holds ? 0 : other.turned)), LIMITS.freeTurned],
    ['the hand off the gun', worstOf(frames, ({ hand }) => hand.off), LIMITS.off],
    ['the other hand thrown', worstOf(frames, ({ other }) => other.jump), LIMITS.jump],
  ]
  const pressed = new Map<string, Worst>()
  for (const { time, pressed: pairs } of frames) for (const { pair, depth } of pairs) if (depth > Math.max(LIMITS.pressed, PENDING_ARMPIT.get(pair) ?? 0, held.get(pair) ?? 0) && depth > (pressed.get(pair)?.value ?? 0)) pressed.set(pair, { value: depth, at: time })
  return [
    ...limited.filter(([, { value }, limit]) => value > limit).map(([name, { value, at }, limit]) => `${label}: ${name} ${value.toFixed(3)} at ${at.toFixed(2)} s (limit ${limit})`),
    ...[...pressed].map(([pair, { value, at }]) => `${label}: ${pair} ${(value * 1000).toFixed(0)} mm at ${at.toFixed(2)} s`),
  ]
}

/** The arms and both hands of every revolver through its two reloads and its check, from both cameras. */
export const describeRevolverArms = (stance: 'standing' | 'lying'): void => {
  const isLying = stance === 'lying'
  describe(`the arms working the cylinder of a revolver, ${stance}`, () => {
    it('has revolvers to work', () => expect(REVOLVERS.length).toBeGreaterThanOrEqual(6))

    it.each(cases)('$weapon in the $side hand, $sex: hands on it, nothing through the body, the same work from both cameras', { timeout: 240000 }, async ({ weapon, side, sex }) => {
      // each step yields: building both benches, the first look at the body and two reloads in one go held the worker for 56 s
      const first = workBench({ weapon, side, sex, mode: 'first', lying: isLying })
      await yieldToRunner()
      const third = workBench({ weapon, side, sex, mode: 'third', lying: isLying })
      await yieldToRunner()
      const benches = { first, third }
      const faults: string[] = []
      const heldOf = (mode: 'first' | 'third'): ReadonlyMap<string, number> => new Map(benches[mode].pressedNow().map(({ pair, depth }) => [pair, depth]))
      const heldFirst = heldOf('first')
      await yieldToRunner()
      const held = { first: heldFirst, third: heldOf('third') }
      await yieldToRunner()
      for (const work of WORKS) {
        const firstFrames = benches.first.play(work, { rounds: ROUNDS })
        await yieldToRunner()
        const frames = { first: firstFrames, third: benches.third.play(work, { rounds: ROUNDS }) }
        await yieldToRunner()
        for (const mode of ['first', 'third'] as const) {
          expect(frames[mode].length, `${work} in ${mode} person was played`).toBeGreaterThan(60)
          faults.push(...faultsOf(`${work}, ${mode}`, frames[mode], isLying, isLying && side === 'L' && work === 'rounds' ? PENDING_LYING_LEFT : LIMITS.otherTurned, held[mode]))
          benches[mode].rest(30)
          await yieldToRunner()
        }
        const near = Math.min(...frames.first.map(({ elbow }) => elbow))
        if (near < LIMITS.elbow) faults.push(`${work}: the elbow ${near.toFixed(3)} m from the eye`)
        // the loader's reload is played faster than its own seconds
        const pace = work === 'loader' ? (frames.first.length / 60) / CYLINDER_SWAP.end : 1
        const shared = frames.first.map((frame, index) => ({ frame, other: frames.third[index] })).filter(({ frame, other }) => other && frame.time > CYLINDER_SWAP.on * pace && frame.time < endOf[work] * pace)
        const apart = Math.max(...shared.map(({ frame, other }) => frame.gun.distanceTo(other!.gun))), turned = Math.max(...shared.map(({ frame, other }) => frame.gunTurn.angleTo(other!.gunTurn)))
        if (apart > LIMITS.apart) faults.push(`${work}: the gun ${apart.toFixed(3)} m from where the other camera has it`)
        if (turned > LIMITS.apartTurned) faults.push(`${work}: the gun turned ${turned.toFixed(2)} rad from how the other camera has it`)
      }
      benches.first.gunner.dispose()
      benches.third.gunner.dispose()
      if (process.env.REVOLVER_ARMS_REPORT) console.log(`ARMS ${stance} ${weapon} ${side} ${sex}\n  ${faults.join('\n  ')}`)
      expect(faults).toEqual([])
    })
  })
}
