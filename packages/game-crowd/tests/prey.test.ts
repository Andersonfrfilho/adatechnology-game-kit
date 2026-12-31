import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { describe, expect, it } from 'vitest'

import { PREY, STATE, createCivilians, createCrowd, createNavGrid } from '../src'
import type { Civilian, CrowdPack } from '../src'

const pack = undeadCrowdPack({ limbCombat: true }) as unknown as CrowdPack
const STEP = 1 / 30

/** One of the dead at the middle looking to +z, or several, people who stand where they are put, and the player far off or at `player`. Whom each goes for after a few glances. */
const choices = ({ people, dead = [[0, 0]], player = [0, 60], change, after }: {
  readonly people: readonly (readonly [number, number])[]
  readonly dead?: readonly (readonly [number, number])[]
  readonly player?: readonly [number, number]
  readonly change?: (list: readonly Civilian[]) => void
  readonly after?: (list: readonly Civilian[]) => void
}) => {
  const state = { x: player[0], z: player[1], y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
  const crowd = createCrowd({ pack, seed: 5, capacity: 12, grid: createNavGrid({ size: 160 }), target: { state, grab() {}, hurt() {}, knock() {}, release() {} } })
  const civilians = createCivilians(crowd, { people: people.map((_, k) => ({ id: `p${k}`, home: '' })), buildings: {}, open: { minX: -30, minZ: -30, maxX: 30, maxZ: 30, onReach() {}, onSick() {} } })
  people.forEach(([x, z], k) => civilians.place(`p${k}`, x, z))
  change?.(civilians.list)
  for (const [x, z] of dead) crowd.store.yaw[crowd.spawn(x, z, 0)] = 0
  const { store } = crowd
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) {
      // nobody moves: only the choice is looked at
      civilians.list.forEach((n, k) => Object.assign(n, { x: people[k]![0], z: people[k]![1] }))
      dead.forEach(([x, z], i) => { store.x[i] = x; store.z[i] = z; store.yaw[i] = 0 })
      civilians.update(STEP)
      crowd.update(STEP)
    }
    return [...store.hunts.subarray(0, dead.length)]
  }
  const first = run(PREY.looksEvery * 4)
  after?.(civilians.list)
  return { first, then: run(PREY.looksEvery * 4), state: store.state[0] }
}

describe('whom one of the dead goes for', () => {
  it('the nearest of those it sees, not the first of the list', () => {
    expect(choices({ people: [[0, 8], [0, 3]] })).toMatchObject({ first: [1], state: STATE.CHASE })
  })

  it('one that bleeds, a little farther off, before one that is whole', () => {
    const people = [[-1, 5], [1, 5.6]] as const
    expect(choices({ people, change: (list) => { list[1]!.biteTimer = 100 } }).first).toEqual([1])
  })

  it('it is not led off by one that comes a little nearer, but by one far nearer', () => {
    const people: [number, number][] = [[0, 6], [2, 9]]
    expect(choices({ people, after: () => { people[1] = [2, 5] } })).toMatchObject({ first: [0], then: [0] })
    expect(choices({ people, after: () => { people[1] = [0.5, 1.5] } })).toMatchObject({ then: [1] })
  })

  it('the player is one more of them', () => {
    expect(choices({ people: [[0, 7]], player: [0, 2] }).first).toEqual([-1])
    expect(choices({ people: [[0, 2]], player: [0, 7] }).first).toEqual([0])
  })

  it('a pack does not all go for the same one', () => {
    const { first } = choices({ people: [[-1.5, 6], [1.5, 6]], dead: Array.from({ length: 8 }, (_, k) => [k * 0.3 - 1, 0] as const) })
    for (const k of [0, 1]) expect(first.filter((hunted) => hunted === k).length).toBeGreaterThan(1)
  })
})
