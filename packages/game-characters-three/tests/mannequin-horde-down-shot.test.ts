import { skeleton as pure } from '@adatechnology/game-characters'
import { UNDEAD_MANNEQUIN_LOOKS, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, CROWD_PHYSICS_DEFAULTS, FALL_SIDE, STATE, createCrowd, createNavGrid, rayHitCrowd } from '@adatechnology/game-crowd'
import type { Region } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'

/**
 * A round at a body knocked down meets what is drawn (owner: "o tiro acerta o que é desenhado, vivo ou morto"): rounds sent at the bones the horde writes, from the first frame of the fall to
 * the last of the rise, the real crowd deciding what they hit.
 */
const DT = 1 / 60
const LOOK = UNDEAD_MANNEQUIN_LOOKS[0]!
const skeleton = playerSkeletonOf({ sex: LOOK.sex, stature: LOOK.stature, build: LOOK.build })
const TURNED = 0.6
/** Seconds the drawing is still coming out of the pose the body stood in (its cross-fade): the crowd has it off balance already, up to a head's breadth ahead. */
const FADING = 0.15

type Drawn = { readonly head: readonly number[]; readonly pelvis: readonly number[]; readonly chest: readonly number[] }

// the sides a knockout throws a body to: face down is only the end of a dead body's own ways down (`game-crowd`, tests/down-body.test.ts)
describe.each(['back', 'left', 'right'] as const)('a body of the horde knocked down to the %s', (side) => {
  it('is hit in the head, the trunk and the pelvis where they are drawn, falling, lying and rising', async () => {
    const crowd = createCrowd({ pack: undeadCrowdPack(), seed: 5, grid: createNavGrid({ size: 64 }), capacity: 3, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off', personality: false } })
    const { store } = crowd
    const i = crowd.spawn(1.5, -2, 0)
    store.state[i] = STATE.STUNNED
    store.stateTimer[i] = 1000
    store.yaw[i] = store.renderYaw[i] = TURNED
    store.height[i] = LOOK.stature! / pure.KNOCKOUT_BODY_STATURE
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [LOOK], drawDistance: 200, nearAll: 200, fullRate: 200 })
    await horde.warm()
    const frame = { camera: { x: 0, z: -8 }, viewYaw: Math.PI, target: null }
    for (let k = 0; k < 30; k++) horde.update(DT, frame)
    store.balance[i] = BALANCE.FALLEN
    store.balanceTimer[i] = 0
    store.fallSide[i] = FALL_SIDE[side]

    const drawnNow = (): Drawn => {
      const pose = horde.poseOf(i)!.position
      const [c, s] = [Math.cos(store.renderYaw[i]!), Math.sin(store.renderYaw[i]!)]
      const world = (x: number, y: number, z: number): readonly number[] => [store.x[i]! + c * x + s * z, store.y[i]! + y, store.z[i]! + c * z - s * x]
      const at = (id: string): readonly [number, number, number] => {
        const j = skeleton.index.get(id)! * 3
        return [pose[j]!, pose[j + 1]!, pose[j + 2]!]
      }
      const between = (a: readonly number[], b: readonly number[], share: number): readonly [number, number, number] => a.map((v, k) => v + (b[k]! - v) * share) as unknown as readonly [number, number, number]
      const [neck, pelvis, head] = [at('neck'), at('pelvis'), at('head')]
      // the skull goes on past its joint, the way the neck comes to it
      const long = Math.hypot(head[0] - neck[0], head[1] - neck[1], head[2] - neck[2])
      return { head: world(...between(neck, head, (long + 0.06) / long)), pelvis: world(...pelvis), chest: world(...between(pelvis, neck, 0.6)) }
    }
    const regionsAt = (point: readonly number[]): (Region | null)[] =>
      [0, 1.2, 2.5, 3.7, 5].map((bearing) => {
        const way: [number, number, number] = [Math.sin(bearing) * 0.6, -0.8, Math.cos(bearing) * 0.6]
        return rayHitCrowd(store, [point[0]! - way[0] * 5, point[1]! - way[1] * 5, point[2]! - way[2] * 5], way)?.region ?? null
      })

    const met = { rounds: 0, body: 0, head: 0, headRounds: 0 }
    const step = (): void => {
      horde.update(DT, frame)
      const drawn = drawnNow()
      for (const part of ['head', 'chest', 'pelvis'] as const) {
        const regions = regionsAt(drawn[part])
        met.rounds += regions.length
        met.body += regions.filter((region) => region !== null).length
        if (part !== 'head') continue
        met.headRounds += regions.length
        met.head += regions.filter((region) => region === 0).length
      }
      store.balanceTimer[i]! += DT
    }
    while (store.balanceTimer[i]! < FADING) step()
    const fading = { ...met }
    while (store.balanceTimer[i]! < 2.5) step()
    const lying = { rounds: met.rounds - fading.rounds, body: met.body - fading.body, head: met.head - fading.head, headRounds: met.headRounds - fading.headRounds }
    store.balance[i] = BALANCE.GETTING_UP
    store.balanceTimer[i] = 0
    for (let k = 0; k < 60 * 4.6; k++) step()
    horde.dispose()
    crowd.dispose()

    // the rest: a round that grazes the head, or a hand or a shoulder on its way to it
    expect(lying.body / lying.rounds, `down: ${JSON.stringify(lying)}`).toBeGreaterThan(0.995)
    expect(lying.head / lying.headRounds, `down: ${JSON.stringify(lying)}`).toBeGreaterThan(0.98)
    expect(met.body / met.rounds, `all: ${JSON.stringify(met)}`).toBeGreaterThan(0.98)
    expect(met.head / met.headRounds, `all: ${JSON.stringify(met)}`).toBeGreaterThan(0.85)
  }, 120_000)
})
