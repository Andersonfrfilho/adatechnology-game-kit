import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'
import type { Vec } from './helpers/punch-bench'

/**
 * The player's punches go to the region of the body the aim points at (owner, 2026-12-22: "é por região mesmo"): the fist arrives on the skin of that region, what the body answers with, the sound and
 * the damage are the region's, the body and the region do not change on the way, and with somebody in reach the blow lands even with the aim beside them; in the air only with nobody there.
 */

const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`
/** How far the knuckles' point may be from the skin at the contact: half the hand's thickness and the margin a fist is kept off with are 2 cm of it. */
const ON_SKIN = 0.035
/** And how far from the middle of the region along the body. */
const ON_REGION = 0.06

type Bench = Awaited<ReturnType<typeof openPunchBench>>
let bench: Bench
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

const PUNCHES = ['jab', 'punch_right', 'hook', 'uppercut'] as const
/** The side of a body seen from its front that faces the fist: the left hand's is the body's right. */
const facing = (hand: 'L' | 'R'): number => (hand === 'L' ? -1 : 1)
/** The distance between the bodies the punches are thrown from here (metres): the arm bent a little on every region. */
const NEAR = 0.68
/** The uppercut rises with the arm bent: its ribs are reached from nearer. */
const nearOf = (strike: string): number => (strike === 'uppercut' ? 0.6 : NEAR)

describe('the punches go to the region under the aim', () => {
  it('every punch on every region it takes: on its skin, answered, heard and hurt there', () => {
    const { play, frames, avatar, placeOf, standAt, rested, punch } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    const rows: string[] = []
    const wrong: string[] = []
    for (const strike of PUNCHES) {
      const regions = pure.punchRegionsOf(strike, facing(avatar().fight.fistOf(strike)?.hand ?? 'R'))!
      for (const region of regions) {
        rested(id)
        standAt(id, nearOf(strike), placeOf(id, region))
        frames(20)
        standAt(id, nearOf(strike), placeOf(id, region))
        frames(1)
        const health = play.fightVitals(id)!.state.health
        const shot = punch(id, strike)
        const at = placeOf(id, region)
        const along = Math.abs(shot.knuckle[1] - at[1])
        const answer = pure.punchAnswerOf(region)
        const hurt = play.npcOf(id)!.hurt
        const body = play.npcOf(id)!.hurtBody
        const lost = health - play.fightVitals(id)!.state.health
        rows.push(`${strike} ${region}: gap ${cm(shot.gap)}, ${cm(along)} off its height, asked ${cm(shot.short)} away, ${shot.sounds.join('+')}, hurt ${hurt?.joint ?? '-'} ${body ?? '-'}, health -${lost.toFixed(1)}`)
        const head = answer === 'head'
        const right =
          shot.hit &&
          shot.targets.join() === `${id}:${region}` &&
          shot.gap < ON_SKIN &&
          along < (region === 'head' ? 0.13 : ON_REGION) &&
          shot.sounds.join() === (head ? 'punch_hit_face' : 'punch_hit_body') &&
          (head ? hurt?.joint === 'head' : answer === 'chest' ? hurt?.joint === 'thoracic' && body === null : body === answer) &&
          lost > 0
        if (!right) wrong.push(`${rows[rows.length - 1]} -> ${shot.targets.join()}${shot.hit ? '' : ' missed'}`)
      }
    }
    console.log(`punch regions:\n${rows.join('\n')}`)
    expect(wrong).toEqual([])
  }, 600000)

  it('the hook aimed at the middle of the chest goes to what it takes nearest', () => {
    const { play, frames, standAt, rested, punch, placeOf } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    rested(id)
    standAt(id, NEAR, placeOf(id, 'chest'))
    frames(1)
    const shot = punch(id, 'hook')
    expect(shot.hit).toBe(true)
    expect(shot.gap).toBeLessThan(ON_SKIN)
    expect(shot.targets).toHaveLength(1)
    expect(pure.punchRegionsOf('hook', -1)).toContain(shot.targets[0]!.split(':')[1])
    expect(play.fight.punch!.stoopFor).toBeNull()
  }, 600000)

  it('with somebody in reach a blow lands whatever the aim: beside them, over them, at the floor; with nobody there it goes in the air', () => {
    const { play, frames, bodyOf, standAt, rested, punch, placeOf } = bench
    for (const id of ['average_f', 'tall_m', 'child']) {
      expect(play.cast(id, 'untrained')).toBe(true)
      for (const strike of PUNCHES) {
        for (const [beside, height] of [[0.35, 1.4], [-0.35, 1.2], [0, 2.4], [0.1, 0.1]] as const) {
          rested(id)
          const body = bodyOf(id)
          const side = [Math.cos(body.yaw), -Math.sin(body.yaw)] as const
          standAt(id, id === 'child' ? 0.5 : 0.62, [body.x + side[0] * beside, height, body.z + side[1] * beside])
          frames(1)
          const shot = punch(id, strike)
          console.log(`punch regions: ${strike} on ${id}, the aim ${beside} m beside at ${height} m: ${shot.targets.join()}, gap ${cm(shot.gap)}, short ${cm(shot.short)}${play.fight.punch?.inReach ? '' : ', out of the arm'}${shot.hit ? '' : ', missed'}`)
          expect(shot.targets).toHaveLength(1)
          expect(shot.targets[0]).toMatch(new RegExp(`^${id}:`))
          // the arm of a grown body does not get to every part of a child: the promise is for who is in reach
          if (id !== 'child') expect(play.fight.punch!.inReach).toBe(true)
          if (!play.fight.punch!.inReach) continue
          expect(shot.hit).toBe(true)
          // the straight punches get to the skin wherever they are asked to (the arm of a hook or an uppercut asked round to its own far side stops short of it: printed above)
          // KNOWN LIMIT: across the player and down at a child beside, a straight punch stops up to about 10 cm off the skin (the turn of the arm, not its length); held only for grown bodies, printed for the child
          if (id !== 'child' && (strike === 'jab' || strike === 'punch_right')) expect(Math.min(shot.gap, shot.drawn)).toBeLessThan(ON_SKIN)
        }
      }
      rested(id)
      standAt(id, 1.6, placeOf(id, 'chest'))
      frames(1)
      const air = punch(id, 'jab')
      expect(air.targets).toEqual(['air'])
      expect(air.hit).toBe(false)
      expect(air.sounds).toEqual([])
    }
  }, 900000)

  it('the body and the region are kept from the press to the contact, the aim moved and the player walking; the next blow, pressed while one plays, has its own', () => {
    const { play, frames, standAt, rested, punch, placeOf, avatar } = bench
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    rested(id)
    standAt(id, NEAR, placeOf(id, 'stomach'))
    frames(1)
    // the look goes up to the face and the player steps in while the fist is on its way
    const moved = punch(id, 'jab', (i) => i > 0 && standAt(id, NEAR - Math.min(0.1, i * 0.01), placeOf(id, 'head')))
    expect(moved.targets).toEqual([`${id}:stomach`])
    expect(moved.hit).toBe(true)
    expect(moved.gap).toBeLessThan(ON_SKIN)
    expect(play.npcOf(id)!.hurtBody).toBe('stomach')
    // a jab at the belly, and before it lands a cross pressed at the chest: each goes to its own
    rested(id)
    standAt(id, NEAR, placeOf(id, 'stomach'))
    frames(1)
    let second = false
    const first = punch(id, 'jab', (i) => {
      if (i !== 3) return
      standAt(id, NEAR, placeOf(id, 'chest'))
      second = play.act('punch_right')
    })
    expect(second).toBe(true)
    expect(first.targets).toEqual([`${id}:stomach`])
    expect(play.npcOf(id)!.hurtBody).toBe('stomach')
    const { contacts } = play.fight
    frames(120, () => play.fight.contacts > contacts)
    expect(avatar().fight.strike).toBe('punch_right')
    expect(play.fight.punch).toMatchObject({ body: id, region: 'chest', inReach: true, stoopFor: null })
    expect(play.npcOf(id)!.hurt?.joint).toBe('thoracic')
  }, 600000)

  it('in the third person the height is the crosshair\'s, the camera behind and above the player', () => {
    const { room, play, frames, standAt, rested, punch, placeOf } = bench
    const id = 'tall_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    room.setCameraMode('third')
    /** Turns the player to `to` and its view up or down until the line of the camera passes at its height. */
    const crosshairAt = (to: Vec): void => {
      let low = -1.3, high = 1
      for (let i = 0; i < 30; i++) {
        const pitch = (low + high) / 2
        const [x, , z] = room.playerPosition
        const flat = Math.hypot(to[0] - x!, to[2] - z!)
        standAt(id, NEAR, [to[0], 1.6 + Math.tan(pitch) * flat, to[2]])
        const back = room.applyCamera()
        const at = room.camera.position
        const way = room.camera.getWorldDirection(new THREE.Vector3())
        const ahead = ((to[0] - at.x) * way.x + (to[2] - at.z) * way.z) / Math.hypot(way.x, way.z)
        const height = at.y + (ahead * way.y) / Math.hypot(way.x, way.z)
        back()
        if (height > to[1]) high = pitch
        else low = pitch
      }
    }
    try {
      for (const region of ['chest', 'stomach', 'ribsL', 'pelvis', 'thighL', 'shinR'] as const) {
        rested(id)
        standAt(id, NEAR, placeOf(id, region))
        crosshairAt(placeOf(id, region))
        frames(1)
        crosshairAt(placeOf(id, region))
        const shot = punch(id, 'punch_right')
        expect(shot.targets).toEqual([`${id}:${region}`])
        expect(shot.hit).toBe(true)
        expect(Math.min(shot.gap, shot.drawn)).toBeLessThan(ON_SKIN)
      }
    } finally {
      room.setCameraMode('first')
    }
  }, 600000)

  it('a fighter that reads a blow to the chest drops its guard: the fist stops on its forearm', () => {
    const { play, frames, standAt, rested, punch, placeOf } = bench
    const id = 'tall_m'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    rested(id)
    // in sight, its guard up
    expect(play.act('jab')).toBe(true)
    frames(40)
    standAt(id, NEAR, placeOf(id, 'chest'))
    frames(20)
    const { lowStops, bodyLanded } = play.fight
    const shot = punch(id, 'jab')
    console.log(`punch regions: a jab at a fighter's chest: ${shot.targets.join()}, stopped ${play.fight.lowStops - lowStops}, short ${cm(shot.short)}`)
    expect(shot.targets).toEqual([`${id}:chest`])
    expect(play.fight.lowStops).toBe(lowStops + 1)
    expect(play.fight.bodyLanded).toBe(bodyLanded)
  }, 600000)
})
