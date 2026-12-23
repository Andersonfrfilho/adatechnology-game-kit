import { skeleton } from '@adatechnology/game-characters'
import { undeadCrowdPack } from '@adatechnology/game-characters-undead'
import type { Vec3 } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { BALANCE, CROWD_BODY, CROWD_PHYSICS_DEFAULTS, FALL_CAUSE, FALL_SIDE, STATE, createCrowd, createNavGrid, createStore, hitSecondsOf, hitStrengthOf, hordeSnapshotBytes, readHordeSnapshot, shootCrowd, writeHordeSnapshot } from '../src'
import type { Crowd, CrowdEventMap, CrowdOptions, CrowdPack, Region } from '../src'
import { hashCrowdState } from './physics/state-hash'

/** What a round does to the body it hits (owner, 2026-12-23): the part hit, the way of the round, the stagger, the side of the fall, the blood. */

const pack = undeadCrowdPack() as unknown as CrowdPack
const DT = 1 / 60
const { FLINCH } = skeleton
const PISTOL = { energy: 500, mass: 7.5, caliberId: '9x19' }
const RIFLE = { energy: 1748, mass: 4, caliberId: '556x45' }
const HEAVY = { energy: 3504, mass: 9.7, caliberId: '762x51' }

/** Walkers that face +z, 3 m apart, too tough to die of what is fired. */
const crowdOf = (count = 1, options: Partial<CrowdOptions> = {}, hp = 1e6): Crowd => {
  const crowd = createCrowd({ pack, seed: 3, grid: createNavGrid({ size: 160 }), capacity: 32, flow: { cellsPerStep: 20000, clock: () => 0 }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off', personality: false }, ...options })
  for (let k = 0; k < count; k++) {
    const i = crowd.spawn(k * 3, 0, crowd.typeIndex('walker'))
    const { store } = crowd
    store.yaw[i] = store.renderYaw[i] = 0
    store.helmet[i] = 0
    store.hp[i] = store.headHp[i] = store.armHp[i * 2] = store.armHp[i * 2 + 1] = store.legHp[i * 2] = store.legHp[i * 2 + 1] = hp
    store.height[i] = 1
    store.mass[i] = 75
  }
  return crowd
}
const HEIGHT: Readonly<Record<Region, number>> = { 0: 0.93, 1: 0.7, 2: 0.7, 3: 0.7, 4: 0.3, 5: 0.3 }
/** Metres to the body's left the round passes at. */
const ACROSS: Readonly<Record<Region, number>> = { 0: 0, 1: 0, 2: 0.22, 3: -0.22, 4: 0.1, 5: -0.1 }
/** Fires at agent `i` (facing +z) from its front (`from` 1), its back (-1): the round along z. */
const fire = (crowd: Crowd, i: number, region: Region, round: typeof PISTOL, from = 1) => {
  const { store } = crowd
  const hit = shootCrowd(crowd, { origin: [store.x[i]! + ACROSS[region], CROWD_BODY.standing * HEIGHT[region], store.z[i]! + 5 * from], direction: [0, 0, -from], ...round })
  expect(hit?.region).toBe(region)
  return hit!
}
const flinchOf = (crowd: Crowd, i: number, channel: number, seconds = 0.09): number => skeleton.flinchValueAt(crowd.store.flinch, i * skeleton.FLINCH_SIZE, channel, seconds)

describe('a round jerks the part it hits, the way it goes', () => {
  it('from the front: the head and the trunk back, the shoulder hit back, the arm back, the leg gives', () => {
    const head = crowdOf()
    fire(head, 0, 0, { ...PISTOL, energy: 60 })
    expect(flinchOf(head, 0, FLINCH.HEAD_Z)).toBeLessThan(-0.05)
    const trunk = crowdOf()
    fire(trunk, 0, 1, PISTOL)
    expect(flinchOf(trunk, 0, FLINCH.TRUNK_Z)).toBeLessThan(-0.3)
    const left = crowdOf()
    fire(left, 0, 2, PISTOL)
    expect(flinchOf(left, 0, FLINCH.ARM_L_Z)).toBeLessThan(-0.3)
    expect(flinchOf(left, 0, FLINCH.TWIST)).toBeGreaterThan(0.2)
    const right = crowdOf()
    fire(right, 0, 3, PISTOL)
    expect(flinchOf(right, 0, FLINCH.ARM_R_Z)).toBeLessThan(-0.3)
    expect(flinchOf(right, 0, FLINCH.TWIST)).toBeLessThan(-0.2)
    const leg = crowdOf()
    fire(leg, 0, 4, PISTOL)
    expect(flinchOf(leg, 0, FLINCH.LEG_L)).toBeGreaterThan(0.3)
    expect(flinchOf(leg, 0, FLINCH.LEG_R)).toBe(0)
  })

  it('from behind the trunk goes forward; a body turned a quarter takes the same round on its side', () => {
    const behind = crowdOf()
    fire(behind, 0, 1, PISTOL, -1)
    expect(flinchOf(behind, 0, FLINCH.TRUNK_Z)).toBeGreaterThan(0.3)
    const turned = crowdOf()
    turned.store.renderYaw[0] = Math.PI / 2
    fire(turned, 0, 1, PISTOL)
    // it faces +x: the round along -z goes to its right... (+x its left): its left is -z
    expect(flinchOf(turned, 0, FLINCH.TRUNK_X)).toBeGreaterThan(0.3)
    expect(Math.abs(flinchOf(turned, 0, FLINCH.TRUNK_Z))).toBeLessThan(0.05)
  })

  it('harder for a harder round, softer for a heavier body, a spent round and a type that says so; none when it is off', () => {
    const size = (round: typeof PISTOL, change: (crowd: Crowd) => void = () => undefined, options: Partial<CrowdOptions> = {}): number => {
      const crowd = crowdOf(1, options)
      change(crowd)
      fire(crowd, 0, 1, round)
      return -flinchOf(crowd, 0, FLINCH.TRUNK_Z)
    }
    expect(hitStrengthOf(PISTOL.energy, PISTOL.mass)).toBeCloseTo(1, 1)
    const pistol = size(PISTOL)
    expect(size({ ...PISTOL, energy: 100 })).toBeLessThan(pistol)
    expect(size(PISTOL, (crowd) => void (crowd.store.mass[0] = 160))).toBeLessThan(pistol)
    const typed = (flinch: number): CrowdPack => ({ ...pack, types: pack.types.map((type) => ({ ...type, hitReaction: { flinch } })) })
    expect(size(PISTOL, undefined, { pack: typed(0.5) })).toBeCloseTo(pistol / 2, 5)
    expect(size(PISTOL, undefined, { pack: typed(0) })).toBeCloseTo(0, 9)
    const off = crowdOf(1, { hitReaction: false })
    fire(off, 0, 1, HEAVY)
    expect(off.store.hitLeft[0]).toBe(0)
    expect(off.store.balance[0]).toBe(BALANCE.STANDING)
    // without the reaction the heavy hit stuns, as the game's
    expect(off.store.state[0]).toBe(STATE.STUNNED)
  })

  it('no round moves the body: it has the velocity it had', () => {
    const crowd = crowdOf()
    fire(crowd, 0, 1, { energy: 17968, mass: 42, caliberId: '50bmg' })
    expect([crowd.store.vx[0], crowd.store.vz[0], crowd.store.pushX[0], crowd.store.pushZ[0]]).toEqual([0, 0, 0, 0])
  })
})

describe('a hard round, or several, takes the balance', () => {
  it('a pistol round leaves a body in its stride; a rifle round staggers it, and it slows', () => {
    const run = (round: typeof PISTOL | null): { readonly gone: number; readonly balances: ReadonlySet<number> } => {
      const crowd = crowdOf(1, { hunt: { always: true, minChaseSpeed: 3 } })
      const target = { state: { x: 0, z: 60, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }, grab() {}, hurt() {}, knock() {}, release() {} }
      crowd.target = target
      for (let f = 0; f < 60; f++) crowd.update(DT)
      const { store } = crowd
      if (round) fire(crowd, 0, 1, round)
      const z = store.z[0]!
      const balances = new Set<number>()
      for (let f = 0; f < 60; f++) {
        balances.add(store.balance[0]!)
        crowd.update(DT)
      }
      return { gone: store.z[0]! - z, balances }
    }
    const free = run(null)
    const pistol = run(PISTOL)
    expect(pistol.balances.has(BALANCE.STAGGERING)).toBe(false)
    expect(pistol.gone).toBeCloseTo(free.gone, 2)
    const rifle = run(HEAVY)
    expect(rifle.balances.has(BALANCE.STAGGERING)).toBe(true)
    expect(rifle.balances.has(BALANCE.FALLEN)).toBe(false)
    expect(rifle.gone).toBeLessThan(free.gone * 0.8)
  })

  it('pistol rounds in quick succession stagger it; the same ones apart do not', () => {
    const after = (gap: number): number => {
      const crowd = crowdOf()
      for (let shot = 0; shot < 3; shot++) {
        fire(crowd, 0, 1, PISTOL)
        if (crowd.store.balance[0] === BALANCE.STAGGERING) return shot + 1
        for (let f = 0; f < gap * 60; f++) crowd.update(DT)
      }
      return 0
    }
    expect(after(0.1)).toBeGreaterThan(1)
    expect(after(0.8)).toBe(0)
  })

  it('a leg shot from under a body fells it, on the side of the leg: a fall of its own cause', () => {
    for (const [region, side] of [[4, FALL_SIDE.left], [5, FALL_SIDE.right]] as const) {
      const crowd = crowdOf()
      const falls: CrowdEventMap['fall'][] = []
      crowd.on('fall', (event) => void falls.push(event))
      fire(crowd, 0, region, HEAVY)
      for (let f = 0; f < 3; f++) crowd.update(DT)
      expect(crowd.store.balance[0]).toBe(BALANCE.FALLEN)
      expect(crowd.store.fallSide[0]).toBe(side)
      expect(falls.map((fall) => fall.cause)).toEqual([FALL_CAUSE.SHOT])
      expect(crowd.stats.physics.falls[FALL_CAUSE.SHOT - 1]).toBe(1)
    }
  })
})

describe('a body killed by a round goes down the way it was hit', () => {
  const sideOf = (count: number, prepare: (crowd: Crowd, i: number) => void, shoot: (crowd: Crowd) => void): number[] => {
    const crowd = crowdOf(count, {}, 1)
    for (let i = 0; i < count; i++) prepare(crowd, i)
    while (crowd.store.n > 0) shoot(crowd)
    return crowd.corpses.entries.map((entry) => entry.data.side!)
  }
  // twelve identities: the old side was a draw of the identity for a body that barely moves or goes forward
  it('standing and shot from the front, on its back, whoever it is', () => {
    expect(new Set(sideOf(10, () => undefined, (crowd) => void fire(crowd, crowd.store.n - 1, 1, RIFLE)))).toEqual(new Set([FALL_SIDE.back]))
  })

  it('running at the gun, on the side that was hit', () => {
    const running = (crowd: Crowd, i: number): void => void (crowd.store.vz[i] = 4.6)
    expect(new Set(sideOf(10, running, (crowd) => void fire(crowd, crowd.store.n - 1, 2, HEAVY)))).toEqual(new Set([FALL_SIDE.left]))
    expect(new Set(sideOf(10, running, (crowd) => void fire(crowd, crowd.store.n - 1, 3, HEAVY)))).toEqual(new Set([FALL_SIDE.right]))
  })

  it('shot from its side, away from the gun; the corpse takes the jerk of the round with it', () => {
    const crowd = crowdOf(1, {}, 1)
    shootCrowd(crowd, { origin: [-5, CROWD_BODY.standing * 0.7, 0], direction: [1, 0, 0], ...RIFLE })
    const { data } = crowd.corpses.entries[0]!
    // it faces +z: +x is its left
    expect(data.side).toBe(FALL_SIDE.left)
    expect(skeleton.flinchValueAt(data.flinch!, 0, FLINCH.TRUNK_X, 0.09)).toBeGreaterThan(0.4)
    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  })

  it('one that dies of nothing that hit it has no jerk', () => {
    const crowd = crowdOf()
    crowd.kill(0)
    expect(crowd.corpses.entries[0]!.data.flinch).toBeUndefined()
  })
})

describe('the blood', () => {
  it('comes out of where the round went in, the way it goes', () => {
    const crowd = crowdOf()
    const blood: CrowdEventMap['effect'][] = []
    crowd.on('effect', (event) => void (event.effect === 'blood' && blood.push(event)))
    const hit = fire(crowd, 0, 2, PISTOL)
    expect(blood).toHaveLength(1)
    expect(blood[0]!.point).toEqual([...hit.point])
    expect(blood[0]!.direction).toEqual([0, 0, -1])
    // the surface of the body on the gun's side, not its middle
    expect(hit.point[2]).toBeGreaterThan(0.1)
  })
})

describe('the reaction is state of the simulation', () => {
  const battle = (): Crowd => {
    const crowd = crowdOf(8, {}, 400)
    for (let f = 0; f < 120; f++) {
      if (f % 6 === 0 && crowd.store.n > 0) {
        const i = f % crowd.store.n
        const origin: Vec3 = [crowd.store.x[i]! + ((f % 5) - 2) * 0.1, 0.4 + (f % 4) * 0.35, 20]
        shootCrowd(crowd, { origin, direction: [0, 0, -1], ...(f % 4 === 0 ? HEAVY : PISTOL) })
      }
      crowd.update(DT)
    }
    return crowd
  }

  it('the same shots give the same bytes, and they are in them', () => {
    const first = battle()
    expect(hashCrowdState(battle())).toBe(hashCrowdState(first))
    expect(JSON.stringify(first.corpses.entries)).toBe(JSON.stringify(battle().corpses.entries))
    expect(first.store.flinch.some((value) => value !== 0)).toBe(true)
  })

  it('a snapshot taken in the middle of it brings it back whole', () => {
    const crowd = crowdOf(3)
    fire(crowd, 2, 1, HEAVY)
    for (let f = 0; f < 5; f++) crowd.update(DT)
    const bytes = new Uint8Array(hordeSnapshotBytes(crowd.store.capacity))
    writeHordeSnapshot(crowd.store, bytes, { frame: 1, kills: 0, hurt: 0 })
    const back = createStore(crowd.store.capacity)
    readHordeSnapshot(back, bytes)
    expect(back.flinch).toEqual(crowd.store.flinch)
    expect(hitSecondsOf(back, 2)).toBeCloseTo(5 * DT, 5)
    expect(back.hitShock).toEqual(crowd.store.hitShock)
  })

  it('follows its agent when another one leaves the store, and is over in its time', () => {
    const crowd = crowdOf(3)
    fire(crowd, 2, 1, PISTOL)
    const identity = crowd.store.identity[2]
    const before = flinchOf(crowd, 2, FLINCH.TRUNK_Z)
    crowd.remove(0)
    expect(crowd.store.identity[0]).toBe(identity)
    expect(flinchOf(crowd, 0, FLINCH.TRUNK_Z)).toBe(before)
    for (let f = 0; f < 61; f++) crowd.update(DT)
    expect(crowd.store.hitLeft[0]).toBe(0)
    // the row it left is clean for the next one born in it
    const born = crowd.spawn(20, 20)
    expect(crowd.store.hitLeft[born]).toBe(0)
    expect(flinchOf(crowd, born, FLINCH.TRUNK_Z)).toBe(0)
  })
})
