import { skeleton as pure } from '@adatechnology/game-characters'
import { drawUndeadLooks, undeadCrowdPack } from '@adatechnology/game-characters-undead'
import { BALANCE, CROWD_PHYSICS_DEFAULTS, STATE, createCrowd, shootCrowd } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequinHorde, playerSkeletonOf } from '../src'
import { poseAt, sampleClip, sampleFall } from '../src/runtime/mannequin-horde'
import { animationsFor } from '../src/runtime/player-mannequin'

const GRAVITY = 9.81
const FRAME = 1 / 60
const look = drawUndeadLooks(84)[0]!
const rig = playerSkeletonOf(look)
const head = rig.index.get('head')! * 3
const wrist = rig.index.get('wristR')! * 3

const travelOf = (a: ArrayLike<number>, b: ArrayLike<number>, slot: number): number => Math.hypot(a[slot]! - b[slot]!, a[slot + 1]! - b[slot + 1]!, a[slot + 2]! - b[slot + 2]!)

describe('how a horde moves', () => {
  it('moves a clip on every frame, not once a sample', () => {
    const animation = animationsFor(rig)('undead_bite') as pure.BodyAnimation
    const table = sampleClip(rig, animation, Math.ceil(animation.duration * 30), false)
    const [before, now] = [pure.createMixablePose(rig), pure.createMixablePose(rig)]
    for (let t = 0.31; t < 0.42; t += FRAME) expect(travelOf(poseAt(rig, table, t, before).position, poseAt(rig, table, t + FRAME, now).position, wrist)).toBeGreaterThan(0.005)
  })

  it.each(['undead_walk', 'undead_run', 'undead_run_right_stream', 'undead_limp_left', 'undead_limp_right', 'undead_bite'])('keeps the face on the prey, not on the floor: %s', (id) => {
    const table = sampleClip(rig, animationsFor(rig)(id) as pure.BodyAnimation, 40, false)
    const slot = rig.index.get('head')! * 4
    const pitches = table.frames.map(({ orientation }) => {
      const [x, y, z, w] = [orientation[slot]!, orientation[slot + 1]!, orientation[slot + 2]!, orientation[slot + 3]!]
      return (Math.asin(2 * (y * z - w * x)) * 180) / Math.PI
    })
    expect(Math.min(...pitches)).toBeGreaterThan(-45)
    expect(pitches.reduce((sum, pitch) => sum + pitch, 0) / pitches.length).toBeGreaterThan(-20)
  })

  it('ends the bite as it is at the contact, where the hold goes round', () => {
    const animation = animationsFor(rig)('undead_bite') as pure.BodyAnimation
    const table = sampleClip(rig, animation, 200, false)
    const contact = poseAt(rig, table, 0.44, pure.createMixablePose(rig))
    expect(travelOf(contact.position, table.frames.at(-1)!.position, head)).toBeLessThan(0.01)
  })

  it.each(['knockout_back', 'knockout_left', 'knockout_right'])('falls no faster than gravity takes it: %s', (id) => {
    const table = sampleFall(rig, animationsFor(rig)(id) as pure.ground.GroundAnimation)
    const step = table.duration / (table.frames.length - 1)
    const standing = table.frames[0]!.position[head + 1]!
    for (let k = 1; k < table.frames.length; k++) {
      const [y, was] = [table.frames[k]!.position[head + 1]!, table.frames[k - 1]!.position[head + 1]!]
      expect((was - y) / step).toBeLessThanOrEqual(Math.sqrt(2 * GRAVITY * Math.max(0, standing - y)) + 0.05)
    }
  })

  it('never snaps a body that nothing hit: chasing, biting, falling, rising', async () => {
    const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
    let held = 0
    const target = { state, grab(by: number) { state.grabbedBy = by; held = 1.5 }, hurt() {}, knock() {}, release() { state.grabbedBy = -1 } }
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 9, capacity: 8, target, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [look] })
    await horde.warm()
    const { store } = crowd
    for (let i = 0; i < 4; i++) store.state[crowd.spawn(Math.sin(i) * 4, Math.cos(i) * 4, 0)] = STATE.CHASE
    const last = new Map<number, number[]>()
    const snaps: string[] = []
    const seen = new Set<string>()
    for (let f = 0; f < 25 * 60; f++) {
      if ((held -= FRAME) <= 0 && state.grabbedBy >= 0) {
        crowd.asPlayerCrowd().chase(state.grabbedBy, 2)
        state.grabbedBy = -1
      }
      if (f % 90 === 89) {
        const i = f % store.n
        store.hp[i] = 100
        const away = Math.hypot(store.x[i]!, store.z[i]!) || 1
        shootCrowd(crowd, { origin: [0, 1.2, 0], direction: [store.x[i]! / away, 0, store.z[i]! / away], energy: 500 })
      }
      if (f % 300 === 299) crowd.knockDown(f % store.n, { x: 0, z: 3 })
      crowd.update(FRAME)
      horde.update(FRAME, { camera: { x: 0, z: 0 }, viewYaw: 0, target: state })
      for (let i = 0; i < store.n; i++) {
        const { position } = horde.poseOf(i)!
        const [c, s] = [Math.cos(store.renderYaw[i]!), Math.sin(store.renderYaw[i]!)]
        const now = [c * position[head]! + s * position[head + 2]! + store.x[i]!, position[head + 1]!, -s * position[head]! + c * position[head + 2]! + store.z[i]!]
        const was = last.get(store.identity[i]!)
        last.set(store.identity[i]!, now)
        seen.add(horde.clipOf(i))
        // the round that has just landed throws the part it hit: that is its own test
        if (!was || store.hitLeft[i]! > pure.FLINCH_SECONDS - 0.15) continue
        const moved = travelOf(now, was, 0)
        // a head in free fall from its standing height arrives at 9 cm a frame
        if (moved > (store.balance[i] === BALANCE.FALLEN ? 0.11 : 0.09)) snaps.push(`${horde.clipOf(i)} ${(moved * 100).toFixed(1)} cm at frame ${f}`)
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['walk', 'strike', 'fall', 'rise']))
    expect(snaps).toEqual([])
  }, 120_000)

  it('runs as a pack of bodies each its own way, which drift from one way to another and never jump', async () => {
    const state = { x: 0, z: 25, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 5, capacity: 16, target: { state, grab() {}, hurt() {}, knock() {}, release() {} }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [look] })
    await horde.warm()
    const { store } = crowd
    for (let i = 0; i < 10; i++) store.state[crowd.spawn((i % 5) * 1.2 - 2.4, Math.floor(i / 5) * 1.5, crowd.typeIndex('runner'), { age: 'recent' })] = STATE.CHASE
    const parts = ['head', 'wristL', 'wristR', 'elbowL', 'elbowR'].map((joint) => rig.index.get(joint)! * 3)
    const last = new Map<number, Float64Array>()
    /** Where the hands of each are on average in each stretch of two seconds: what the stride does evens out, its way of running stays. */
    const means = new Map<number, number[][]>()
    const SECONDS = 14
    let [running, onItsFeet, drawn, fastest] = [0, 0, 0, 0]
    for (let f = 0; f < SECONDS * 60; f++) {
      // always the same way ahead of them: they never stop running
      state.z = Math.max(...Array.from({ length: store.n }, (_, i) => store.z[i]!)) + 18
      crowd.update(FRAME)
      horde.update(FRAME, { camera: { x: 0, z: state.z - 20 }, viewYaw: 0, target: state })
      for (let i = 0; i < store.n; i++) {
        const id = store.identity[i]!
        const pose = horde.poseOf(i)
        // one that came round by a flank may be out of what is drawn
        if (!pose) {
          last.delete(id)
          continue
        }
        drawn++
        const now = Float64Array.from(pose.position)
        const was = last.get(id)
        last.set(id, now)
        // (a pack this tight jostles: one that stumbles or falls over another is not running)
        if (store.balance[i] === BALANCE.STANDING) onItsFeet++
        if (horde.clipOf(i) !== 'run') continue
        running++
        // (a far body is written one frame in a few)
        if (was && f > 60 && Math.hypot(store.x[i]!, store.z[i]! - state.z + 20) < 8) for (const slot of parts) fastest = Math.max(fastest, travelOf(now, was, slot) / FRAME)
        const stretch = Math.floor(f / 120)
        const of = means.get(id) ?? means.set(id, []).get(id)!
        const sum = (of[stretch] ??= [0, 0, 0, 0, 0])
        ;[now[parts[1]! + 1]!, now[parts[1]! + 2]!, now[parts[2]! + 1]!, now[parts[2]! + 2]!].forEach((value, n) => (sum[n]! += value))
        sum[4]!++
      }
    }
    expect(drawn / (store.n * SECONDS * 60)).toBeGreaterThan(0.6)
    expect(running / onItsFeet).toBeGreaterThan(0.9)
    // what a hand thrown by the run does over the trunk, at the quickest pace of the pack
    expect(fastest).toBeLessThan(12)
    const ways = [...means.values()].map((of) => of.filter((sum) => sum && sum[4]! > 100).map((sum) => sum.slice(0, 4).map((value) => value / sum[4]!)))
    const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((value, n) => value - b[n]!))
    // in the same two seconds most are unlike most, and each changes as it goes
    const pairs = ways.flatMap((a, i) => ways.slice(i + 1).map((b) => apart(a[2]!, b[2]!)))
    expect(pairs.filter((far) => far > 0.05).length / pairs.length).toBeGreaterThan(0.7)
    for (const of of ways) expect(Math.max(...of.map((way) => apart(way, of[0]!)))).toBeGreaterThan(0.05)
  }, 120_000)

  it('goes from the run into the charge and out of it through the stop without a jump', async () => {
    const state = { x: 0, z: 0, y: 0, floor: 0, alive: true, turned: false, crouch: false, bleeding: 0, scentTimer: 0, screamBoost: 0, grabbedBy: -1, blind: 0, burnTimer: 0, yaw: 0 }
    const crowd = createCrowd({ pack: undeadCrowdPack({ limbCombat: true }), seed: 3, capacity: 8, target: { state, grab() {}, hurt() {}, knock() {}, release() {} }, physics: { ...CROWD_PHYSICS_DEFAULTS, worker: 'off' } })
    const horde = createMannequinHorde({ THREE, scene: new THREE.Group(), crowd, looks: [look] })
    await horde.warm()
    const { store } = crowd
    const i = crowd.spawn(0, 13, crowd.typeIndex('runner'), { age: 'recent' })
    store.state[i] = STATE.CHASE
    store.yaw[i] = store.renderYaw[i] = Math.PI
    const seen = new Set<string>()
    let was: number[] | null = null
    let fastest = 0
    for (let f = 0; f < 40 * 60 && !(seen.has('brake') && store.brake[i] === 0); f++) {
      // it steps aside of each charge, and is off again
      if (store.charge[i]! > 0.45) state.x = Math.min(store.x[i]! + 3, state.x + 4 * FRAME)
      else if (store.charge[i] === 0 && store.brake[i] === 0 && Math.hypot(state.x - store.x[i]!, state.z - store.z[i]!) < 3) state.z -= 5.6 * FRAME
      crowd.update(FRAME)
      horde.update(FRAME, { camera: { x: store.x[i]!, z: store.z[i]! }, viewYaw: 0, target: state })
      const { position } = horde.poseOf(i)!
      const [c, s] = [Math.cos(store.renderYaw[i]!), Math.sin(store.renderYaw[i]!)]
      const now = [c * position[head]! + s * position[head + 2]! + store.x[i]!, position[head + 1]!, -s * position[head]! + c * position[head + 2]! + store.z[i]!]
      if (was && (horde.clipOf(i) === 'charge' || horde.clipOf(i) === 'brake')) fastest = Math.max(fastest, travelOf(now, was, 0) / FRAME)
      was = now
      seen.add(horde.clipOf(i))
    }
    expect([...seen]).toEqual(expect.arrayContaining(['run', 'charge', 'brake']))
    // the head of a body at 6.2 m/s, and what the trunk throws it on
    expect(fastest).toBeLessThan(10)
  }, 60_000)
})
