import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { WOUND_PLAYER } from '../../src/test-area/mannequin-wounds'
import { openPunchBench } from './punch-bench'
import { WARM_PLAY_MS, warmPlay } from '../support/warm-play'

// The blows of a player with a hurt hand or arm, on the real play mode (owner, 2026-12-27): the arm that cannot throws nothing, the other one does, and with neither it kicks.
type Bench = Awaited<ReturnType<typeof openPunchBench>>

const opened = async (player: string, other: string): Promise<Bench> => {
  const bench = await openPunchBench({ perTest: true })
  bench.play.setBody(player)
  bench.frames(40)
  // (the frame that asks for what the body needs)
  const ready = bench.play.ready()
  bench.frames(1)
  await ready
  bench.frames(20)
  bench.play.cast(other, 'untrained')
  bench.rested(other)
  return bench
}
const wounded = ({ play, frames, avatar }: Bench, wound: string): void => {
  frames(400, () => avatar().fight.state === 'off')
  play.setWound(WOUND_PLAYER, wound)
  frames(30)
}
const wrists = ({ avatar }: Bench) => {
  const { root, mannequin } = avatar()
  root.updateMatrixWorld(true)
  return (['wristL', 'wristR'] as const).map((id) => root.worldToLocal(mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())))
}
/** The most a wrist goes in a frame against the body while `frames` frames run, metres. */
const fastest = (bench: Bench, count: number, each?: (frame: number) => void): number => {
  let last = wrists(bench), most = 0
  for (let i = 0; i < count; i++) {
    each?.(i)
    bench.frames(1)
    const now = wrists(bench)
    most = Math.max(most, ...now.map((at, side) => at.distanceTo(last[side]!)))
    last = now
  }
  return most
}

/** The arm each blow of `player` at `other` is thrown with (a file a body and a function, each inside its time). */
export const armOfBlowCase = (player: string, other: string): void => void describe(`${player} at ${other}`, () => {
  beforeAll(warmPlay, WARM_PLAY_MS)

  it('throws each blow as it is asked with a healthy or lightly hurt body, and with the other arm when that one is grave: it lands', async () => {
    const bench = await opened(player, other)
    const { avatar, standAt, placeOf, frames, play } = bench
    const thrownBy = (asked: string) => {
      frames(400, () => avatar().fight.state === 'off')
      play.fightVitals(other)?.reset()
      standAt(other, 0.6, placeOf(other, 'chest'))
      frames(2)
      const { thrown, hand, hit } = bench.punch(other, asked)
      return { thrown, hand, hit }
    }
    const LEAD = { thrown: 'jab', hand: 'L', hit: true }, REAR = { thrown: 'punch_right', hand: 'R', hit: true }
    for (const [wound, asked, thrown] of [
      ['none', 'jab', LEAD], ['none', 'punch_right', REAR], ['arm_left', 'jab', LEAD], ['hand_right', 'punch_right', REAR],
      ['hand_left_grave', 'jab', REAR], ['hand_left_grave', 'punch_right', REAR], ['arm_left_grave', 'jab', REAR], ['arm_right_grave', 'punch_right', LEAD],
    ] as const) {
      wounded(bench, wound)
      expect(thrownBy(asked), `${wound} ${asked}`).toEqual(thrown)
    }
    wounded(bench, 'none')
    expect(thrownBy('punch_right')).toEqual({ thrown: 'punch_right', hand: 'R', hit: true })
  }, 170_000)
})

/** With no arm for a blow, and hurt in the middle of one. */
export const noArmCases = (player: string, other: string): void => void describe(`${player} at ${other}`, () => {
  beforeAll(warmPlay, WARM_PLAY_MS)

  it('kicks with both arms gone, for a push with one gone, and does nothing with a leg gone too: the screen says why', async () => {
    const bench = await opened(player, other)
    const { avatar, play, frames, standAt, placeOf } = bench
    for (const [wound, asked] of [['both_arms_grave', 'jab'], ['both_arms_grave', 'punch_right'], ['hand_left_grave', 'shove_two_hands']] as const) {
      wounded(bench, wound)
      standAt(other, 0.9, placeOf(other, 'chest'))
      frames(2)
      expect(play.act(asked), `${wound} ${asked}`).toBe(true)
      expect(pure.isKickClip(avatar().fight.strike!), `${wound} ${asked}: ${avatar().fight.strike}`).toBe(true)
      const before = play.fight.kicks.landed
      frames(120)
      expect(play.fight.kicks.landed, 'it lands').toBeGreaterThan(before)
    }
    frames(400, () => avatar().fight.state === 'off')
    play.setWound(WOUND_PLAYER, 'arms_leg_grave')
    frames(5)
    expect(play.act('jab')).toBe(false)
    expect(avatar().fight.state).not.toBe('strike')
    expect(play.status).toBe('Braços e perna muito feridos: não dá para golpear')
  }, 170_000)

  it('hurt in the middle of the punch: that arm lands nothing, the one kept behind it is not thrown, and no arm jumps', async () => {
    const bench = await opened(player, other)
    const { avatar, play, frames, standAt, placeOf } = bench
    const stood = (): void => {
      frames(400, () => avatar().fight.state === 'off')
      play.fightVitals(other)?.reset()
      standAt(other, 0.6, placeOf(other, 'chest'))
      frames(2)
    }
    stood()
    expect(play.act('jab')).toBe(true)
    const healthy = fastest(bench, 90)
    stood()
    const { hits, contacts } = play.fight
    expect(play.act('jab')).toBe(true)
    frames(1)
    expect(play.act('hook')).toBe(true)
    expect(avatar().fight.waiting).toBe('hook')
    const most = fastest(bench, 90, (frame) => {
      if (frame === 1) play.setWound(WOUND_PLAYER, 'hand_left_grave')
      if (frame === 3) expect(avatar().fight.waiting).toBeNull()
    })
    expect(play.fight.contacts, 'the arm ends its way').toBeGreaterThan(contacts)
    expect(play.fight.hits, 'and hurts nobody').toBe(hits)
    expect(most).toBeLessThan(healthy * 1.05)
  }, 170_000)
})
