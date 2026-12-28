import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { WOUND_PLAYER } from '../src/test-area/mannequin-wounds'
import { openPunchBench } from './helpers/punch-bench'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

// What the wounds do in a fight and after a fall, on the real play mode: the blows by the region they are thrown at, the kicks a grave leg does not hold, and the player with both legs gone that never stands up again.
const ID = 'tall_m'
type Bench = Awaited<ReturnType<typeof openPunchBench>>

beforeAll(warmPlay, WARM_PLAY_MS)

/** Punches `region` of the body until `times` blows landed there, from `round` degrees round it. */
const punched = (bench: Bench, region: pure.AimRegion, times: number, round = 0, each?: () => void): void => {
  const { play, frames } = bench
  let landed = 0
  for (let turn = 0; turn < times * 6 && landed < times; turn++) {
    // (rested, both of them, their wounds kept: a full reset would heal those)
    for (const who of [ID, 'player']) Object.assign(play.fightVitals(who)!.state, { health: 100, stun: 0, stamina: 100 })
    frames(400, () => play.npcOf(ID)!.hurt === null && play.fight.reacting.length === 0 && bench.avatar().fight.state !== 'strike')
    bench.standAt(ID, 0.6, bench.placeOf(ID, region), round)
    frames(2)
    const before = play.fight.landed
    const { targets } = bench.punch(ID, 'jab')
    // (the body turns to who hits it: one that landed elsewhere does not count)
    if (play.fight.landed > before && targets.join() === `${ID}:${region}`) {
      landed++
      each?.()
    }
  }
  expect(landed).toBe(times)
}

describe('the punches of the player', () => {
  it('to the chest of a body change nothing in how it walks; to the belly they bend it', async () => {
    const bench = await openPunchBench({ perTest: true })
    bench.play.cast(ID, 'untrained')
    bench.rested(ID)
    const { capabilities } = bench.play.woundsOf(ID)!
    punched(bench, 'chest', 6)
    expect(capabilities.trunk).toMatchObject({ bent: 0, hand: null })
    expect(capabilities.walk).toMatchObject({ gait: 'normal', speed: 1 })
    punched(bench, 'stomach', 4)
    expect(capabilities.trunk.bent).toBeGreaterThan(0)
  }, 300_000)

  it.each([20, 160])('to its left ribs, from %i degrees round it, hurt it on that side', async (round) => {
    const bench = await openPunchBench({ perTest: true })
    bench.play.cast(ID, 'untrained')
    bench.rested(ID)
    punched(bench, 'ribsL', 4, round)
    expect(bench.play.woundsOf(ID)!.capabilities.trunk.hand).toBe('L')
  }, 300_000)

  it('to the head, one after the other, make it stagger; and so do those the player takes', async () => {
    const bench = await openPunchBench({ perTest: true })
    const { play, frames } = bench
    play.cast(ID, 'untrained')
    bench.rested(ID)
    let most = 0
    // (from behind, where its guard does not cover it)
    punched(bench, 'head', 4, 180, () => (most = Math.max(most, play.woundsOf(ID)!.capabilities.stagger)))
    expect(most).toBeGreaterThan(0)
    const mine = play.woundsOf('player')!.capabilities
    const hit = () => bench.avatar().hitBy({ direction: [0, 0, 1], strength: 1, place: 'face' })
    hit()
    frames(30)
    expect(mine.stagger).toBe(0)
    hit()
    frames(1)
    expect(mine.stagger).toBeGreaterThan(0)
  }, 300_000)
})

describe('a leg gravely hurt', () => {
  it('holds the player for no kick, and the screen says why; a light one still kicks', async () => {
    const { play, frames } = await openPunchBench({ perTest: true })
    for (const wound of ['leg_left_grave', 'leg_right_grave']) {
      play.setWound(WOUND_PLAYER, wound)
      frames(2)
      for (const kind of ['front', 'side', 'round', 'sweep'] as const) expect(play.kick(kind), `${wound} ${kind}`).toBe(false)
      for (const id of ['kick_front_R', 'kick_front_L', 'kick_round_R']) expect(play.act(id), `${wound} ${id}`).toBe(false)
      frames(5)
      expect(play.status).toBe('Perna muito ferida: não aguenta um chute')
    }
    play.setWound(WOUND_PLAYER, 'leg_left')
    frames(2)
    expect(play.kick('front')).toBe(true)
  }, 300_000)
})

describe('a sweep that lands', () => {
  it('hurts the shin it takes', async () => {
    const bench = await openPunchBench({ perTest: true })
    const { play, frames } = bench
    play.cast(ID, 'untrained')
    bench.rested(ID)
    // (it only trips: what a fall does to the thigh is its own)
    play.setKickRoll(() => 0)
    const { capabilities } = play.woundsOf(ID)!
    for (let turn = 0; turn < 24 && capabilities.walk.gait === 'normal'; turn++) {
      Object.assign(play.fightVitals(ID)!.state, { health: 100, stun: 0 })
      Object.assign(play.fightVitals('player')!.state, { health: 100, stamina: 90 })
      bench.standAt(ID, 0.9, bench.placeOf(ID, 'shinL'))
      frames(5)
      play.kick('sweep')
      frames(120)
      expect(play.npcOf(ID)!.kick.down).toBeNull()
    }
    expect(play.fight.kicks.trips).toBeGreaterThan(1)
    expect(capabilities.walk).toMatchObject({ gait: 'limp' })
  }, 300_000)
})

describe('a body on the floor', () => {
  it('is wounded by the kicks it takes there', async () => {
    const bench = await openPunchBench({ perTest: true })
    const { play, frames } = bench
    play.cast(ID, 'untrained')
    bench.rested(ID)
    expect(play.fallNpc(ID, { cause: 'sweep', direction: [0, 1] })).not.toBeNull()
    frames(300, () => play.npcOf(ID)!.kick.down === 'lie')
    for (let turn = 0; turn < 12 && play.fight.groundKicks.landed < 4; turn++) {
      if (play.npcOf(ID)!.kick.down !== 'lie') {
        frames(1500, () => play.npcOf(ID)!.kick.down === null)
        play.fallNpc(ID, { cause: 'sweep', direction: [0, 1] })
        frames(300, () => play.npcOf(ID)!.kick.down === 'lie')
      }
      play.fightVitals(ID)!.state.health = 100
      const at = bench.room.scene.getObjectByName(`play-${ID}`)!.getObjectByName('lumbar')!.getWorldPosition(new THREE.Vector3())
      const body = bench.bodyOf(ID)
      bench.room.look([at.x + Math.cos(body.yaw) * 0.6, 1.6, at.z - Math.sin(body.yaw) * 0.6], [at.x, at.y, at.z])
      frames(5)
      play.kick('front')
      frames(90)
    }
    expect(play.fight.groundKicks.landed).toBeGreaterThan(1)
    // (its falls hurt a thigh: only the kicks, to the trunk or the head, bend it or make it stagger)
    const { trunk, stagger } = play.woundsOf(ID)!.capabilities
    expect(trunk.bent + stagger).toBeGreaterThan(0)
  }, 300_000)
})

const FALLS = [
  { name: 'knocked out onto its back', cause: 'knockout', direction: [0, -1], outcome: 'complete' },
  { name: 'knocked out onto its front', cause: 'knockout', direction: [0, 1], outcome: 'complete' },
  { name: 'swept', cause: 'sweep', direction: [1, 0], outcome: 'complete' },
  { name: 'shoved onto its seat', cause: 'shove', direction: [0, -1], outcome: 'partial' },
  { name: 'shoved onto its back', cause: 'shove', direction: [0, -1], outcome: 'complete' },
  { name: 'shoved onto its hands and knees', cause: 'shove', direction: [0, 1], outcome: 'partial' },
  { name: 'shoved onto its front', cause: 'shove', direction: [0, 1], outcome: 'complete' },
  { name: 'shoved to its side', cause: 'shove', direction: [1, 0], outcome: 'complete' },
] as const

describe('the player with both legs gravely hurt', () => {
  it.each(FALLS.flatMap((fall) => (['first', 'third'] as const).map((view) => ({ ...fall, view }))))('$name, in the $view person, goes from the floor to the crawl and never stands', async ({ cause, direction, outcome, view }) => {
    const { room, play, frames, avatar } = await openPunchBench({ perTest: true, falls: true })
    for (let i = 0; i < 4000 && !play.prone?.ready; i++) {
      frames(10)
      await play.ready()
    }
    room.setCameraMode(view)
    // a step of its own takes the view off the one the area opens on
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }))
    frames(20)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' }))
    frames(40)
    const me = avatar(), { skeleton } = me
    const pelvis = skeleton.index.get('pelvis')! * 3 + 1
    const stands = me.drawn.position[pelvis]!
    for (let i = 0; i < 200 && !play.fallPlayer({ cause, direction, outcome, rise: 'firm' }); i++) {
      frames(3)
      await play.ready()
    }
    expect(play.playerDown).toBe('fall')
    play.setWound(WOUND_PLAYER, 'both_legs_grave')
    let highest = 0, turned = 0, moved = 0, isLying = false, lies = 0, crawls = 0, seen = 0
    let last: Float64Array | null = null
    const at = new THREE.Vector3(), before = new THREE.Vector3(), eye = new THREE.Vector3()
    for (let i = 0; i < 2400 && crawls < 90; i++) {
      frames(1)
      if (i % 30 === 0) await play.ready()
      const down = play.playerDown
      if (down === 'lie' || down === 'rise') isLying = true
      if (isLying) lies++
      me.root.updateMatrixWorld(true)
      me.mannequin.nodes.get('pelvis')!.getWorldPosition(at)
      if (isLying) {
        if (lies > 30) highest = Math.max(highest, me.drawn.position[pelvis]!)
        for (let k = 3; k < me.pose.length; k++) turned = Math.max(turned, Math.abs(me.pose[k]! - last![k]!))
        moved = Math.max(moved, at.distanceTo(before))
        seen = Math.max(seen, room.camera.position.distanceTo(eye))
      }
      before.copy(at)
      eye.copy(room.camera.position)
      last = Float64Array.from(me.pose)
      if (down === null && isLying) crawls++
    }
    expect(crawls).toBe(90)
    expect(play.prone?.state).toMatch(/prone|crawling/)
    // (the first half second is the fall's own end)
    expect(highest).toBeLessThan(stands * 0.55)
    // no joint, nor the body, nor the eyes jump on the way to the crawl: no more in a frame than the same falls of a healthy body
    expect(turned).toBeLessThan(16)
    expect(moved).toBeLessThan(0.14)
    expect(seen).toBeLessThan(0.14)
  }, 300_000)

  it('in the middle of an action with a body goes on to its end, and only then goes down', async () => {
    const bench = await openPunchBench({ perTest: true, falls: true })
    const { play, frames } = bench
    for (let i = 0; i < 4000 && !play.prone?.ready; i++) {
      frames(10)
      await play.ready()
    }
    bench.standAt(ID, 1, bench.placeOf(ID, 'chest'))
    frames(10)
    const id = 'handshake'
    expect(play.act(id)).toBe(true)
    for (let i = 0; i < 400 && play.action?.phase !== 'play'; i++) {
      frames(3)
      await play.ready()
    }
    expect(play.action).not.toBeNull()
    play.setWound(WOUND_PLAYER, 'both_legs_grave')
    for (let i = 0; i < 3000 && play.action; i++) {
      expect(play.playerDown).toBeNull()
      frames(1)
    }
    expect(play.action).toBeNull()
    for (let i = 0; i < 1500 && play.prone?.state !== 'prone'; i++) frames(1)
    expect(play.prone?.state).toBe('prone')
  }, 300_000)
})
