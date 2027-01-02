import { beforeAll, describe, expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'
import { openPunchBench } from './helpers/punch-bench'

/**
 * A body the player keeps hitting from up close (`isTakingBlow`, `guardCovers`): its guard covers nothing while its arms are out in its own shove, and how long it has been under blows is counted in time, of the
 * blows at it alone, and from nothing after a fall or a grab.
 */
/** Seconds under blows from which a body no longer waits for the end of the last one (`BATTERED`), and a pace of blows that leaves a few hundredths between two of them. */
const BATTERED = 2.25
const PACE = 1.4
/** How long after its palms arrived the arms of a shove are still on their way back, seconds. */
const ARMS_OUT = 0.3
const ON_SKIN = 0.02
/** How fast the player goes after it, metres a second. */
const WALK = 1.2

let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600_000)

const guardUp = (on: boolean): void => void (on ? bench.dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true })) : window.dispatchEvent(new MouseEvent('mouseup', { button: 2 })))

describe('the guard of a body that has just shoved the player', () => {
  // the untrained one stops a blow with the guard it holds, the fighter with a block of its own
  it.each([['average_f', 'untrained'], ['tall_m', 'fighter']] as const)('%s, %s: stops no punch with its arms still out, and stops them once they are back', (id, temperament) => {
    const { play, frames, placeOf, standAt, rested, avatar } = bench
    expect(play.cast(id, temperament)).toBe(true)
    /** One jab pressed `press` frames after the shove begins: how long after the palms it arrived, and what it came to. */
    const jabAfter = (press: number) => {
      rested(id)
      standAt(id, 0.75, placeOf(id, 'head'))
      guardUp(true)
      frames(60, () => play.npcOf(id)!.armed > 0.9)
      standAt(id, 0.75, placeOf(id, 'head'))
      expect(play.shoveFrom(id, 1)).toBe(true)
      const { contacts, landed, blocked } = play.fight
      const { atPlayer } = play.shoves
      let palms = -1, since = -1
      for (let i = 0; i < 120 && since < 0; i++) {
        if (i === press) expect(play.act('jab')).toBe(true)
        frames(1)
        if (palms < 0 && play.shoves.atPlayer > atPlayer) palms = i
        if (play.fight.contacts > contacts) since = (i - palms) / 60
      }
      const shot = { since, landed: play.fight.landed - landed, blocked: play.fight.blocked - blocked }
      guardUp(false)
      frames(60, () => avatar().fight.state === 'off')
      return shot
    }
    // (the first asks for the staging of its block)
    jabAfter(30)
    const early = [6, 10, 14, 18].map(jabAfter)
    console.log(`under blows: ${id} ${early.map((shot) => `${shot.since.toFixed(2)} s: ${shot.landed ? 'landed' : 'blocked'}`).join(', ')}`)
    for (const shot of early) {
      expect(shot.since).toBeGreaterThan(0)
      expect(shot.since).toBeLessThan(ARMS_OUT)
      expect(shot).toMatchObject({ landed: 1, blocked: 0 })
    }
    expect(jabAfter(34)).toMatchObject({ landed: 0, blocked: 1 })
  }, 600_000)
})

describe('how long a body has been under blows', () => {
  it('counts the blows at it, not those at the one beside it', () => {
    const { play, frames, placeOf, standAt, rested } = bench
    play.cast('average_f', 'untrained')
    rested('average_f')
    standAt('average_f', 0.7, placeOf('average_f', 'chest'))
    frames(30)
    const others = play.others.filter(({ id, pair }) => !pair && id !== 'average_f').map(({ id }) => id)
    let hers = 0, theirs = 0
    for (let i = 0; i < 90; i++) {
      if (i === 0) expect(play.act('jab')).toBe(true)
      frames(1)
      hers = Math.max(hers, play.npcOf('average_f')!.pressed.battered)
      theirs = Math.max(theirs, ...others.map((id) => play.npcOf(id)!.pressed.battered))
    }
    expect(hers).toBeGreaterThan(0.5)
    expect(theirs).toBe(0)
  }, 600_000)

  it('starts again from nothing after a fall', async () => {
    const { play, frames, placeOf, standAt, rested } = bench
    const id = 'average_f'
    rested(id)
    standAt(id, 0.7, placeOf(id, 'chest'))
    for (let i = 0; i < 20 && !play.npcOf(id)!.kick.fallReady; i++) {
      play.shove({ impulse: 1 })
      frames(60)
      await play.ready()
    }
    rested(id)
    standAt(id, 0.7, placeOf(id, 'chest'))
    frames(4)
    expect(play.act('jab')).toBe(true)
    frames(45)
    expect(play.npcOf(id)!.pressed.battered).toBeGreaterThan(0.3)
    expect(play.fallNpc(id, { cause: 'sweep', direction: [0, -1] })).not.toBeNull()
    frames(2)
    expect(play.npcOf(id)!.pressed).toEqual({ close: 0, battered: 0 })
    frames(1500, () => play.npcOf(id)!.kick.down === null)
    expect(play.npcOf(id)!.pressed.battered).toBe(0)
  }, 600_000)

  it.each([60, 30])('goes on over the gap between two blows, at %i frames a second', async (fps) => {
    // (with no grab to end it)
    const { room, play, frames, placeOf, standAt } = await openPunchBench({ perTest: true, clinch: false })
    const id = 'tall_m'
    standAt(id, 0.7, placeOf(id, 'chest'))
    frames(4)
    let most = 0
    for (let i = 0, thrown = 0; i < 3 * PACE * fps; i++) {
      if (i / fps >= thrown * PACE && play.act('jab')) thrown++
      room.update(1 / fps)
      most = Math.max(most, play.npcOf(id)!.pressed.battered)
    }
    console.log(`under blows: ${id} every ${PACE} s at ${fps} frames a second: ${most.toFixed(2)} s at most`)
    expect(most).toBeGreaterThanOrEqual(BATTERED)
  }, 600_000)

  it('starts again from nothing once it grabs the player', async () => {
    const { room, play, frames, bodyOf, clinching, button, distance } = await openPlayerClinch('third')
    const id = 'tall_m'
    const start = bodyOf(id)
    room.look([start.x + Math.sin(start.yaw) * 0.55, 1.6, start.z + Math.cos(start.yaw) * 0.55], [start.x, 1.45, start.z])
    room.viewControl.moveBy(1e-4, 0)
    button('mousedown', 2)
    frames(40)
    let before = 0
    for (let i = 0; i < 1200 && !clinching(id); i++) {
      before = play.npcOf(id)!.pressed.battered
      const [x, , z] = room.playerPosition
      const body = bodyOf(id)
      // (spent, it has no hop left in it)
      play.fightVitals(id)!.state.stamina = 0
      room.look([x, 1.6, z], [body.x, 1.45, body.z])
      const way = Math.min(WALK / 60, Math.max(1e-6, distance(id) - 0.5)) / distance(id)
      room.viewControl.moveBy((body.x - x) * way, (body.z - z) * way)
      if (i >= 30 && i % 60 === 30) play.act('jab')
      frames(1)
    }
    expect(clinching(id)).toBe(true)
    expect(before).toBeGreaterThan(0)
    expect(play.npcOf(id)!.pressed.battered).toBe(0)
  }, 600_000)
})

describe('a body that hops back out of blow after blow', () => {
  // the hop may begin with the punch on its way, and the next one is thrown while it is off: the step of the blow goes after it, the player standing where it was
  it.each((['tall_m', 'elder_m'] as const).flatMap((id) => [0.9, 1.1, PACE].map((pace) => [id, pace] as const)))('%s, struck every %f s: the punch on its way and the next one land all the same', async (id, pace) => {
    // (with no grab to play it always hops)
    const { room, play, frames, avatar, bodyOf, placeOf, standAt, rested, fistGap } = await openPunchBench({ perTest: true, clinch: false })
    expect(play.cast(id, 'fighter')).toBe(true)
    rested(id)
    standAt(id, 0.55, placeOf(id, 'chest'))
    // (not in guard before its first blow: pressed from before, the body hops out as it begins)
    room.viewControl.moveBy(1e-4, 0)
    frames(2)
    const wrong: string[] = []
    let flying: { readonly contacts: number; readonly landed: number } | null = null
    let hops = 0, battered = 0, most = 0, wasHopping = false, due = 0
    for (let i = 0, thrown = 0; i < 1200 && (hops === 0 || due > 0); i++) {
      const [x, , z] = room.playerPosition
      const body = bodyOf(id)
      room.look([x, 1.6, z], [body.x, 1.2, body.z])
      const { contacts, landed, blocked } = play.fight
      if (i / 60 >= thrown * pace && play.act(thrown % 2 === 0 ? 'jab' : 'punch_right')) {
        thrown++
        flying = { contacts, landed: landed + blocked }
      }
      frames(1)
      const { hopping, pressed } = play.npcOf(id)!
      if (hopping && !wasHopping && battered >= BATTERED) {
        hops++
        // the blow on its way, and the one after it
        due = flying ? 2 : 1
      }
      wasHopping = hopping
      battered = pressed.battered
      most = Math.max(most, battered)
      if (!flying || play.fight.contacts === flying.contacts) continue
      if (due > 0) {
        due--
        const gap = fistGap(avatar().fight.fistOf(avatar().fight.strike!)!.hand)
        const met = play.fight.landed + play.fight.blocked > flying.landed
        const row = `${id} every ${pace} s, at ${(i / 60).toFixed(2)} s: ${met ? 'met' : 'MISSED'}, fist ${(gap * 100).toFixed(1)} cm off, ${Math.hypot(room.playerPosition[0] - bodyOf(id).x, room.playerPosition[2] - bodyOf(id).z).toFixed(2)} m apart, ${play.fight.punch?.region}`
        console.log(`under blows: ${row}`)
        if (!met || gap > ON_SKIN) wrong.push(row)
      }
      flying = null
    }
    console.log(`under blows: ${id} every ${pace} s, ${hops} hops, ${most.toFixed(2)} s under blows at the most`)
    expect(hops).toBeGreaterThan(0)
    expect(due).toBe(0)
    expect(wrong).toEqual([])
  }, 600_000)
})
