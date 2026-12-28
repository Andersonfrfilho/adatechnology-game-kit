import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

// The blows of a body about with a hurt hand or arm (owner, 2026-12-27), on the real play mode: thrown by the other arm, by a leg with neither, and one hurt on its way hurts nobody.
/** From where the front kick of each lands on the player, metres (nearer, only the roundhouse was thrown, and it went by 40 cm from the trunk). */
const KICKS_FROM: Readonly<Record<string, number>> = { tall_m: 1.3, average_f: 1.2 }

beforeAll(warmPlay, WARM_PLAY_MS)

describe.each(['tall_m', 'average_f'])('%s, a fighter', (id) => {
  const opened = async () => {
    const bench = await openPunchBench({ perTest: true })
    const { play, frames, standAt, placeOf } = bench
    play.cast(id, 'fighter')
    bench.rested(id)
    // (its clips are asked for as it first throws)
    const stood = (at: number): void => {
      frames(600, () => play.npcOf(id)!.striking === null && play.npcOf(id)!.kick.kicking === null && play.npcOf(id)!.hurt === null)
      for (const who of [id, 'player']) Object.assign(play.fightVitals(who)!.state, { health: 100, stun: 0, stamina: 100 })
      standAt(id, at, placeOf(id, 'head'))
      frames(2)
    }
    return { ...bench, stood }
  }

  it('punches with the arm it has, and as before once healed', async () => {
    const { play, frames, stood } = await opened()
    const wounds = play.woundsOf(id)!
    const thrownFor = (wound: string, asked: string) => {
      stood(0.65)
      wounds.set(wound)
      expect(play.blowFrom(id, asked), `${wound} ${asked}`).toBe(true)
      const { id: strike, hand } = play.npcOf(id)!.striking!
      const before = play.npcOf(id)!.lastBlow
      frames(90, () => play.npcOf(id)!.lastBlow !== before)
      // (its aim is not perfect: a miss is by a few centimetres, the fist of the arm that throws at the face all the same)
      expect(play.npcOf(id)!.lastBlow!.off, `${wound} ${asked}`).toBeLessThan(0.1)
      return [strike, hand]
    }
    expect(thrownFor('none', 'jab')).toEqual(['jab', 'L'])
    expect(thrownFor('arm_left', 'jab')).toEqual(['jab', 'L'])
    expect(thrownFor('hand_left_grave', 'jab')).toEqual(['punch_right', 'R'])
    expect(thrownFor('arm_right_grave', 'punch_right')).toEqual(['jab', 'L'])
    expect(thrownFor('none', 'punch_right')).toEqual(['punch_right', 'R'])
  }, 170_000)

  it('hurt in the middle of its punch it lands nothing', async () => {
    const { play, frames, stood } = await opened()
    stood(0.65)
    expect(play.blowFrom(id, 'jab')).toBe(true)
    const before = play.npcOf(id)!.lastBlow, { health } = play.fightVitals('player')!.state
    frames(2)
    play.woundsOf(id)!.set('hand_left_grave')
    frames(90, () => play.npcOf(id)!.lastBlow !== before)
    expect(play.npcOf(id)!.lastBlow).toMatchObject({ id: 'jab', outcome: 'missed' })
    expect(play.fightVitals('player')!.state.health).toBe(health)
  }, 170_000)

  it('pushes nobody with one arm, and kicks with none', async () => {
    const { play, frames, stood } = await opened()
    stood(KICKS_FROM[id]!)
    play.woundsOf(id)!.set('both_arms_grave')
    const { byNpc, atPlayer } = play.shoves
    expect(play.blowFrom(id, 'jab')).toBe(true)
    expect(play.npcOf(id)!.striking).toBeNull()
    expect(pure.isKickClip(play.npcOf(id)!.kick.kicking!)).toBe(true)
    const { playerTaken } = play.fight.kicks
    frames(120, () => play.fight.kicks.playerTaken > playerTaken)
    expect(play.fight.kicks.playerTaken, 'it lands').toBe(playerTaken + 1)
    stood(KICKS_FROM[id]!)
    play.woundsOf(id)!.set('arm_left_grave')
    expect(play.shoveFrom(id)).toBe(true)
    expect(pure.isKickClip(play.npcOf(id)!.kick.kicking!)).toBe(true)
    expect(play.shoves).toMatchObject({ byNpc, atPlayer })
  }, 170_000)
})
