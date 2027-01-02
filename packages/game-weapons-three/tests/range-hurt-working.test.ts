import { expect, it } from 'vitest'

import { played } from './support/range-played'

// A hand hurt with its gun on the way in or out of the holster, or put away for the other one's magazine (owner, 2026-12-27): what is out of the holster falls, what is in it stays there.
const press = (code: string, init: KeyboardEventInit = {}): void => {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init }))
  document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, ...init }))
}
const said = (): string => document.querySelector('.cym-say')!.textContent!
/** A gun lying on the floor is under this, one in the holster of the waist over that, metres. */
const ON_FLOOR = 0.08, ON_WAIST = 0.8
/** The most a gun goes in a frame: in the hand on its way to the waist it goes faster than it falls. */
const JUMP = 0.12

it.each([
  { way: 'away', after: 0.1 }, { way: 'away', after: 0.7 }, { way: 'out', after: 0.35 }, { way: 'out', after: 0.7 },
] as const)('hurt $after s into putting it $way, it falls once and no hand has it', ({ way, after }) => {
  const { set, run, drawn, hands, detach } = played('glock_17', 'male', 'third')
  run(1.5)
  if (way === 'out') {
    press('KeyJ')
    run(3)
  }
  press('KeyJ')
  run(after)
  expect(drawn().map(({ isLoose }) => isLoose)).toEqual([false])
  let last = drawn()[0]!.at, most = 0
  set('wound_player', 'hand_right_grave')
  run(3, () => {
    const guns = drawn()
    expect(guns).toHaveLength(1)
    most = Math.max(most, guns[0]!.at.distanceTo(last))
    last = guns[0]!.at
  })
  expect(most).toBeLessThan(JUMP)
  expect(drawn()[0]).toMatchObject({ isLoose: true })
  expect(last.y).toBeLessThan(ON_FLOOR)
  expect(hands()).toEqual(['fists', null])
  press('KeyJ')
  run(2)
  expect(drawn().map(({ isLoose }) => isLoose)).toEqual([true])
  detach()
}, 60_000)

it('put away for the magazine of the other one, a gun stays in its holster when its hand cannot have it back', () => {
  const { set, run, drawn, tell, hands, detach } = played('glock_17', 'male', 'third')
  run(1)
  set('pair', true)
  run(1.5)
  tell({ type: 'stow', weapon: 'glock_17', on: true, duration: 0.5, hand: 'L' })
  run(1.2)
  set('wound_player', 'hand_left_grave')
  run(0.5)
  tell({ type: 'stow', weapon: 'glock_17', on: false, duration: 0.5, hand: 'L' })
  run(2, () => {
    expect(drawn().map(({ isLoose }) => isLoose)).toEqual([false, false])
    expect(Math.min(...drawn().map(({ at }) => at.y)), 'at the waist').toBeGreaterThan(ON_WAIST)
  })
  expect(Math.min(...drawn().map(({ at }) => at.y))).toBeLessThan(1.2)
  expect(hands()).toEqual(['glock_17', null])
  detach()
}, 60_000)

it('the second gun let go of says where to have it back', () => {
  const { set, run, detach } = played('glock_17', 'male', 'third')
  run(1)
  set('pair', true)
  run(1.5)
  set('wound_player', 'hand_left_grave')
  run(0.5)
  expect(said()).toContain('escolha-a de novo no painel')
  expect(said()).not.toContain('aperte E')
  detach()
}, 60_000)

it('the third gun chosen for a hurt hand stays where it is, and the reason is said', () => {
  const { set, run, drawn, detach } = played('glock_17', 'male', 'third')
  run(1)
  set('third_pistol', 'colt_python')
  run(1.5)
  set('wound_player', 'hand_right_grave')
  run(2)
  document.querySelector<HTMLElement>('.cym li[data-slot="third"]')!.click()
  expect(said()).toContain('A mão ferida não segura a pistola')
  run(2)
  expect(drawn().filter(({ isLoose }) => !isLoose).map(({ at }) => at.y < 1.2)).toEqual([true])
  detach()
}, 60_000)

it.each(['hand_left_grave', 'arm_left_grave'])('%s: the arm lets go of the shield at once, and comes back with no jump', (wound) => {
  const { set, run, scene, wrist, detach } = played('glock_17', 'male', 'third')
  run(1)
  set('shield', true)
  run(2)
  const shield = scene.getObjectByName('ballistic_shield')!
  expect(shield.position.y).toBeGreaterThan(0.8)
  set('wound_player', wound)
  let last = wrist('L'), most = 0, frames = 0
  run(1.5, () => {
    // (let go of, it lies where the room's physics takes it)
    if (++frames === 2) expect(shield.position.y).toBeLessThan(0.1)
    most = Math.max(most, wrist('L').distanceTo(last))
    last = wrist('L')
  })
  expect(shield.position.y).toBeLessThan(0.1)
  expect(most, 'the hand, metres in a frame').toBeLessThan(0.12)
  detach()
}, 60_000)
