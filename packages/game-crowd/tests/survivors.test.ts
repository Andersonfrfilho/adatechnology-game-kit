import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import type { Vec3 } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { CELL, createCrowd, createNavGrid, createSurvivors, shootCrowd } from '../src'
import type { CrowdPack, SurvivorGun } from '../src'

const pack = undeadCrowdPack() as unknown as CrowdPack
type Round = { origin: Vec3; direction: Vec3; energy: number; caliberId: string }

/** A gun of the shape of `WeaponState` (game-weapons): `rate` rounds a second while the trigger is down, a magazine of `capacity`, a reload of `reloadSeconds`. */
const gunOf = (capacity: number, reserve: number, rate = 10, reloadSeconds = 2): SurvivorGun<Round> & { pulls: number } => {
  let wait = 0
  let reloadLeft = 0
  const gun = {
    ammo: capacity,
    reserve,
    reloading: false,
    pulls: 0,
    trigger(origin: Vec3, direction: Vec3) {
      if (gun.reloading) return { shots: [], status: 'reloading' }
      if (gun.ammo <= 0) return { shots: [], status: 'empty' }
      if (wait > 0) return { shots: [], status: 'cooldown' }
      gun.ammo--
      gun.pulls++
      wait = 1 / rate
      return { shots: [{ origin: [...origin] as Vec3, direction: [...direction] as Vec3, energy: 1400, caliberId: '545x39' }], status: 'ok' }
    },
    release: () => null,
    update(dt: number) {
      wait -= dt
      if (gun.reloading && (reloadLeft -= dt) <= 0) {
        const taken = Math.min(capacity, gun.reserve)
        gun.ammo = taken
        gun.reserve -= taken
        gun.reloading = false
      }
    },
    reload() {
      if (gun.reserve <= 0 || gun.reloading) return false
      gun.reloading = true
      reloadLeft = reloadSeconds
      return true
    },
  }
  return gun
}

const crowdWith = (points: ReadonlyArray<readonly [number, number]>) => {
  const crowd = createCrowd({ pack, seed: 5, grid: createNavGrid({ size: 160, border: false }), capacity: 64 })
  const walker = crowd.typeIndex('walker')
  for (const [x, z] of points) crowd.spawn(x, z, walker)
  return crowd
}

describe('createSurvivors', () => {
  it('turns to the nearest agent in range, fires at it through the host and kills it', () => {
    const crowd = crowdWith([[0, 20], [0, 40]])
    const gun = gunOf(30, 0)
    const survivors = createSurvivors(crowd, { members: [{ id: 'a', x: 0, z: 0, yaw: Math.PI, gun, auto: true }], shoot: (_survivor, shot) => void shootCrowd(crowd, shot) })
    const first = survivors.list[0]!
    for (let k = 0; k < 30 && crowd.stats.kills === 0; k++) survivors.update(1 / 30)
    expect(Math.abs(first.yaw)).toBeLessThan(0.06)
    for (let k = 0; k < 120 && crowd.stats.kills === 0; k++) survivors.update(1 / 30)
    expect(crowd.stats.kills).toBeGreaterThanOrEqual(1)
    expect(gun.pulls).toBeGreaterThan(0)
  })

  it('leaves a manual member (the player) to the host: it neither turns nor fires by itself', () => {
    const crowd = crowdWith([[0, 20]])
    const gun = gunOf(30, 0)
    const survivors = createSurvivors(crowd, { members: [{ id: 'player', x: 0, z: 0, yaw: 1, gun, auto: true, manual: true }], shoot: (_survivor, shot) => void shootCrowd(crowd, shot) })
    for (let k = 0; k < 120; k++) survivors.update(1 / 30)
    expect(gun.pulls).toBe(0)
    expect(survivors.list[0]!.yaw).toBe(1)
  })

  it('reloads when the magazine is empty and fires again; holds fire when nothing is in sight', () => {
    const crowd = crowdWith([[0, 30]])
    const gun = gunOf(2, 4)
    let shots = 0
    const survivors = createSurvivors(crowd, { members: [{ id: 'a', x: 0, z: 0, gun, auto: false }], shoot: () => void shots++, lineOfSight: () => true })
    const states = new Set<string>()
    for (let k = 0; k < 200; k++) {
      survivors.update(1 / 30)
      states.add(survivors.list[0]!.state)
    }
    expect(states.has('reload')).toBe(true)
    expect(shots).toBe(6)
    const blind = createSurvivors(crowd, { members: [{ id: 'b', x: 0, z: 0, gun: gunOf(30, 0), auto: true }], shoot: () => void shots++, lineOfSight: () => false })
    for (let k = 0; k < 60; k++) blind.update(1 / 30)
    expect(blind.list[0]!.target).toBe(-1)
    expect(shots).toBe(6)
  })

  it('clears a stoppage of its gun, then fires again (a jammed gun neither fires nor reloads)', () => {
    const crowd = crowdWith([[0, 20]])
    const base = gunOf(30, 30)
    let fault: string | null = 'stovepipe'
    let clearLeft = 0
    let clears = 0
    const gun = {
      ...base,
      get ammo() {
        return base.ammo
      },
      get reserve() {
        return base.reserve
      },
      get reloading() {
        return base.reloading
      },
      get fault() {
        return fault
      },
      get clearing() {
        return clearLeft > 0
      },
      clearFault() {
        if (!fault || clearLeft > 0) return false
        clears++
        clearLeft = 1
        return true
      },
      trigger(origin: Vec3, direction: Vec3, dt: number) {
        return fault ? { shots: [], status: 'fault' } : base.trigger(origin, direction, dt)
      },
      update(dt: number) {
        base.update(dt)
        if (clearLeft > 0 && (clearLeft -= dt) <= 0) fault = null
      },
    }
    const survivors = createSurvivors(crowd, { members: [{ id: 'a', x: 0, z: 0, gun, auto: true }], shoot: () => undefined, lineOfSight: () => true })
    const states = new Set<string>()
    for (let k = 0; k < 90; k++) {
      survivors.update(1 / 30)
      states.add(survivors.list[0]!.state)
    }
    expect(clears).toBe(1)
    expect(states.has('clear')).toBe(true)
    expect(fault).toBeNull()
    expect(base.pulls).toBeGreaterThan(0)
  })

  it('shoots an agent held still just past its range (jammed on the bodies of the ones shot), never one running past it', () => {
    // the crowd is not stepped: the agents stand where they spawned, still
    const crowd = crowdWith([[0, 32]])
    const survivors = createSurvivors(crowd, { members: [{ id: 'a', x: 0, z: 0, gun: gunOf(30, 0), auto: true }], shoot: () => undefined, lineOfSight: () => true, numbers: { range: 30 } })
    for (let k = 0; k < 15; k++) survivors.update(1 / 30)
    expect(survivors.list[0]!.target).toBe(0)
    crowd.store.vx[0] = 4
    const running = createSurvivors(crowd, { members: [{ id: 'b', x: 0, z: 0, gun: gunOf(30, 0), auto: true }], shoot: () => undefined, lineOfSight: () => true, numbers: { range: 30 } })
    for (let k = 0; k < 15; k++) running.update(1 / 30)
    expect(running.list[0]!.target).toBe(-1)
  })

  it('dies when the horde reaches it, and walks or runs to the spot it is sent to', () => {
    const crowd = crowdWith([[0.3, 0.3], [-0.3, 0.2]])
    let died = 0
    const survivors = createSurvivors(crowd, { members: [{ id: 'a', x: 0, z: 0, gun: gunOf(30, 0), auto: true }, { id: 'b', x: 50, z: 0, gun: gunOf(30, 0), auto: true }], shoot: () => undefined, lineOfSight: () => false, onDeath: () => void died++ })
    survivors.moveTo('b', 60, 0)
    let fastest = 0
    for (let k = 0; k < 200; k++) {
      survivors.update(1 / 30)
      fastest = Math.max(fastest, survivors.list[1]!.speed)
    }
    expect(survivors.list[0]!.alive).toBe(false)
    expect(survivors.list[0]!.state).toBe('dead')
    expect(died).toBe(1)
    expect(survivors.list[1]!.alive).toBe(true)
    expect(survivors.list[1]!.x).toBeCloseTo(60, 1)
    expect(fastest).toBeGreaterThan(3)
  })

  it('stands and moves only on free ground of the grid of the crowd: never inside a car, whether placed, sent into it or across it', () => {
    const crowd = crowdWith([])
    // a parked car, 4 m by 2 m, solid in the walk grid as the horde sees it
    const car = [2, -1, 6, 1] as const
    crowd.grid.fillRect(car[0], car[1], car[2], car[3], CELL.SOLID, 1.6)
    const survivors = createSurvivors(crowd, {
      members: [
        { id: 'inside', x: 4, z: 0, gun: gunOf(30, 0), auto: true },
        { id: 'across', x: -2, z: 0.2, gun: gunOf(30, 0), auto: true },
      ],
      shoot: () => undefined,
    })
    const body = 0.3
    const isInside = (x: number, z: number): boolean => x > car[0] - body + 1e-6 && x < car[2] + body - 1e-6 && z > car[1] - body + 1e-6 && z < car[3] + body - 1e-6
    survivors.moveTo('across', 10, 0.2)
    let k = 0
    for (; k < 600; k++) {
      if (k === 300) survivors.moveTo('inside', 4, 0)
      survivors.update(1 / 30)
      for (const survivor of survivors.list) expect(isInside(survivor.x, survivor.z), `${survivor.id} at ${survivor.x.toFixed(2)}, ${survivor.z.toFixed(2)} (step ${k})`).toBe(false)
    }
    // the one sent across stops against the car (it slides along a side, it does not route round it), and the one sent into the car stands beside it
    expect(survivors.list[1]!.x).toBeLessThanOrEqual(car[0] - body)
    expect(survivors.list[1]!.x).toBeGreaterThan(car[0] - body - 0.5)
    // and gives that spot up, so it fights where it stands instead of running into the car for good (a runner picks no target)
    expect(survivors.list[1]!.state).not.toBe('move')
  })
  it('asks the host at most sightChecks rays a step, and a starved pick asks again next step', () => {
    // 40 agents in front, none in sight for the host: every pick would ray all of them
    const points: Array<[number, number]> = []
    for (let k = 0; k < 40; k++) points.push([3 + (k % 8), -4 + Math.floor(k / 8) * 2])
    const crowd = crowdWith(points)
    let rays = 0
    let most = 0
    const members = [0, 1, 2, 3].map((k) => ({ id: `s${k}`, x: 0, z: -3 + k * 2, gun: gunOf(30, 0), auto: true }))
    const survivors = createSurvivors(crowd, { members, shoot: () => undefined, lineOfSight: () => (rays++, false), numbers: { range: 30, sightChecks: 6 } })
    for (let k = 0; k < 60; k++) {
      rays = 0
      survivors.update(1 / 30)
      most = Math.max(most, rays)
    }
    expect(most).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(6)
    // a starved pick goes on next step past the ones it already asked: only the far row is in sight, and every survivor still finds it
    const finds = createSurvivors(crowd, { members, shoot: () => undefined, lineOfSight: (_from, to) => to[0] > 9.5, numbers: { range: 30, sightChecks: 2 } })
    for (let k = 0; k < 120; k++) finds.update(1 / 30)
    expect(finds.list.every((survivor) => survivor.target >= 0)).toBe(true)
  })
})
