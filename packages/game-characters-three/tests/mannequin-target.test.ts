import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { EffectRequest, Hit, Vec3 } from '@adatechnology/game-contracts'

import { sharedSolve } from '../src/runtime/player-mannequin'
import { createFluidsBridge } from '../src/wounds/fluids-bridge'
import { createMannequinTarget } from '../src/test-area/mannequin-target'
import type { MannequinTarget } from '../src/test-area/mannequin-target'

// Owner, 2026-12-22: "os bonecos não estão recebendo o impacto das balas e o sangue não está espirrando".
const STEP = 1 / 60
const NINE = { caliber: 9, energy: 500, mass: 7.5, ammo: 'fmj' }
const FIFTY = { caliber: 12.7, energy: 2140, mass: 19.4, ammo: 'fmj' }
let target: MannequinTarget | null = null
let played: EffectRequest[] = []

const make = (): MannequinTarget => {
  played = []
  target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, 0], effects: { play: (request) => played.push(request), stop: () => undefined } })
  target.avatar.root.updateMatrixWorld(true)
  return target
}
/** A round flying to -z at `x`, `y`, met by the drawn skin as the world meets it. */
const shoot = (body: MannequinTarget, round: Partial<Hit>, y: number, x = 0): string => {
  body.avatar.root.updateMatrixWorld(true)
  const direction: Vec3 = [0, 0, -1]
  const met = body.body.surfaceRay!({ origin: [x, y, 3], direction, maxDistance: 10 })!
  expect(met).not.toBeNull()
  body.body.hit({ type: 'ballistic', point: met.point, part: met.part, direction, ...round })
  return met.part
}
const run = (body: MannequinTarget, seconds: number): void => {
  for (let t = 0; t < seconds; t += STEP) body.update(STEP)
}

describe('a mannequin that takes the rounds', () => {
  afterEach(() => target?.dispose())

  it('bleeds where the round goes in and where it comes out, along its way', () => {
    const body = make()
    shoot(body, NINE, 1.25)
    expect(played.map(({ effect }) => effect)).toEqual(['blood_shot_in', 'blood_shot_out'])
    expect(played[0]!.point[2]).toBeGreaterThan(played[1]!.point[2])
    for (const { normal } of played) expect(normal![2]).toBeCloseTo(1)
    expect(body.avatar.mannequin.holes.count).toBe(2)
  })

  it('a .50 AE throws more blood than a 9 mm', () => {
    const amount = (round: Partial<Hit>): number => {
      const body = make()
      shoot(body, round, 1.25)
      body.dispose()
      return played.reduce((sum, { scale }) => sum + scale!, 0)
    }
    const nine = amount(NINE)
    expect(amount(FIFTY)).toBeGreaterThan(nine * 1.4)
    target = null
  })

  it.each([
    ['the face', 1.62, 0, 'face'],
    ['the chest', 1.3, 0, 'chest'],
    ['the ribs', 1.2, 0.11, 'ribsL'],
    ['a thigh', 0.72, 0.09, 'thighL'],
  ])('a hit on %s is answered there', (_name, y, x, place) => {
    const body = make()
    // a .22 LR's: a lighter one gets its share of the reaction (`FULL_BLOW`)
    shoot(body, { ...NINE, energy: 140 }, y, x)
    // a head hit fells it: its clips are not there yet, so it answers as any other
    expect(body.avatar.hurt?.place).toBe(place)
    const before = body.avatar.drawn.position.slice()
    run(body, 0.25)
    const moved = Math.max(...before.map((value, i) => Math.abs(value - body.avatar.drawn.position[i]!)))
    expect(moved).toBeGreaterThan(0.02)
  })

  it('on the floor a round makes it jerk, bleed on the floor and stay down (owner, 2026-12-23)', async () => {
    const pools: Vec3[] = []
    played = []
    const sink = { splash: (_liquid: string, point: Vec3) => pools.push(point) }
    const body = (target = createMannequinTarget({
      THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, 0], blood: createFluidsBridge({ sink }),
      effects: { play: (request) => played.push(request), stop: () => undefined },
    }))
    await body.ready
    shoot(body, NINE, 1.62)
    expect(body.down).toBe(true)
    run(body, 3)
    const { drawn } = body.avatar
    // straight down into the trunk as it lies
    const trunk = body.avatar.skeleton.index.get('thoracic')! * 3
    const at = body.avatar.root.localToWorld(new THREE.Vector3(drawn.position[trunk], drawn.position[trunk + 1], drawn.position[trunk + 2]))
    expect(at.y).toBeLessThan(0.4)
    const before = drawn.position.slice()
    played = []
    pools.length = 0
    body.avatar.root.updateMatrixWorld(true)
    const direction: Vec3 = [0, -1, 0]
    const met = body.body.surfaceRay!({ origin: [at.x, 2, at.z], direction, maxDistance: 5 })!
    body.body.hit({ type: 'ballistic', point: met.point, part: met.part, direction, ...NINE })
    expect(played.map(({ effect }) => effect)).toContain('blood_shot_in')
    run(body, 0.12)
    const moved = Math.max(...before.map((value, i) => Math.abs(value - body.avatar.drawn.position[i]!)))
    expect(moved).toBeGreaterThan(0.04)
    run(body, 1.4)
    expect(body.down).toBe(true)
    // it settles where it lay
    const left = Math.max(...before.map((value, i) => Math.abs(value - body.avatar.drawn.position[i]!)))
    expect(left).toBeLessThan(0.02)
    expect(pools.length).toBeGreaterThan(2)
    // hit again as it gets up, it goes back down and lies there
    for (let i = 0; i < 1200 && drawn.position[trunk + 1]! < 0.5; i++) body.update(STEP)
    const high = body.avatar.drawn.position[trunk + 1]!
    expect(high).toBeGreaterThan(0.49)
    body.avatar.root.updateMatrixWorld(true)
    const up = body.avatar.root.localToWorld(new THREE.Vector3(drawn.position[trunk], drawn.position[trunk + 1], drawn.position[trunk + 2]))
    const again = body.body.surfaceRay!({ origin: [up.x, 2, up.z], direction, maxDistance: 5 })!
    body.body.hit({ type: 'ballistic', point: again.point, part: again.part, direction, ...NINE })
    const head = body.avatar.skeleton.index.get('head')! * 3
    const lies = (): THREE.Vector2 => new THREE.Vector2(drawn.position[head]! - drawn.position[trunk]!, drawn.position[head + 2]! - drawn.position[trunk + 2]!).normalize()
    const way = lies()
    run(body, 1.6)
    expect(body.down).toBe(true)
    expect(body.avatar.drawn.position[trunk + 1]!).toBeLessThan(0.3)
    // where it is, turned by no more than settling from its hands to its chest: rolling back to where it fell turned it right round (-1)
    expect(lies().dot(way)).toBeGreaterThan(0.4)
  }, 60_000)

  it('takes several 9 mm in the trunk, fewer .50 AE', () => {
    const rounds = (round: Partial<Hit>): number => {
      const body = make()
      let count = 0
      while (body.health > 0 && count < 20) {
        // beside the spine: through it one round is enough
        shoot(body, round, 1.25, 0.05)
        count++
      }
      body.dispose()
      return count
    }
    const nine = rounds(NINE), fifty = rounds(FIFTY)
    target = null
    expect(nine).toBeGreaterThan(1)
    expect(fifty).toBeLessThan(nine)
  })
})

/** The clips a push asks for are solved behind the test, some 10 s at a stretch on CI: waited for in it, not in the hook after it (`yield-between-tests.ts`), which has only 10 s. */
const clipsSolved = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

describe('solving for bodies that are alike', () => {
  it('does a job once and hands every body its answer, the late ones too', () => {
    const kind = { id: 'k' } as never
    let finish: ((out: number) => void) | null = null
    let jobs = 0
    const solve = sharedSolve((_kind, _input, _here, _wanted, apply, settled) => {
      jobs++
      finish = (out) => {
        apply(out as never)
        settled()
      }
    })
    const got: string[] = []
    const ask = (name: string, input: string, wanted = true): void => solve(kind, input as never, () => 0 as never, () => wanted, (out) => got.push(`${name}${out as number}`), () => got.push(`${name}.`))
    ask('a', 'x')
    ask('b', 'x', false)
    ask('c', 'y')
    expect(jobs).toBe(2)
    ;(finish as unknown as (out: number) => void)(2)
    expect(got).toEqual(['c2', 'c.'])
    ask('d', 'y')
    expect(got).toEqual(['c2', 'c.', 'd2', 'd.'])
    expect(jobs).toBe(2)
  })

  it('a shield against it has it step back, a foot on the floor staying where it is, and stand again', async () => {
    const body = make()
    run(body, 1.5)
    const front = body.aheadOf({ x: 0, z: 1 }, { x: 0, z: -1 }, 0.25)
    expect(front).toBeGreaterThan(0.6)
    expect(front).toBeLessThan(0.98)
    body.shoved([0, 0, -1], 57)
    const before = { L: new THREE.Vector3(), R: new THREE.Vector3() }
    let slid = 0
    const feet = (): { side: 'L' | 'R'; at: THREE.Vector3 }[] => (['L', 'R'] as const).map((side) => ({ side, at: body.avatar.root.getObjectByName(`ankle${side}`)!.getWorldPosition(new THREE.Vector3()) }))
    const floor = Math.min(...feet().map(({ at: foot }) => foot.y))
    for (let i = 0; i < 180; i++) {
      body.update(STEP)
      body.avatar.root.updateMatrixWorld(true)
      const now = feet()
      // the lower foot carries it
      const low = now[0]!.at.y < now[1]!.at.y ? now[0]! : now[1]!
      if (i > 3 && low.at.y < floor + 0.02) slid = Math.max(slid, Math.hypot(low.at.x - before[low.side].x, low.at.z - before[low.side].z))
      for (const { side, at: foot } of now) before[side].copy(foot)
    }
    expect(body.down).toBeFalsy()
    expect(body.avatar.root.position.z).toBeLessThan(-0.4)
    expect(body.aheadOf({ x: 0, z: 1 }, { x: 0, z: -1 }, 0.25)).toBeGreaterThan(front + 0.4)
    expect(slid, 'a foot that slides, metres a frame').toBeLessThan(0.03)
    await clipsSolved()
  })

  it('a wall behind it stops it', async () => {
    const body = (target = createMannequinTarget({ THREE, id: 'target', name: 'target', body: { sex: 'male' }, at: [0, 0, 0], hasRoom: ([, , z]) => z > -0.2 }))
    run(body, 0.5)
    body.shoved([0, 0, -1], 57)
    run(body, 2)
    expect(body.avatar.root.position.z).toBeLessThan(-0.1)
    expect(body.avatar.root.position.z).toBeGreaterThan(-0.2)
    await clipsSolved()
  })

  it('nothing of it is before a shield that goes past its side', () => {
    const body = make()
    run(body, 0.2)
    expect(body.aheadOf({ x: 1.2, z: 1 }, { x: 0, z: -1 }, 0.25)).toBe(Infinity)
  })
})
