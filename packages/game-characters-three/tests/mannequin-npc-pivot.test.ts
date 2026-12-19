import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FIGHT_TURN_OVER, PIVOT_ANGLES, bearingAfter, lookLimitsOf, pivotFor, pivotToward, planOf, turnFor } from '../src/test-area/mannequin-npc'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const DEG = Math.PI / 180
const yawDelta = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a))

const open = () => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      struck: (hit) => room.strikePlayer(hit),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number, each?: (frame: number) => boolean | void): number => {
    for (let i = 0; i < count; i++) {
      room.update(1 / 60)
      if (each?.(i)) return i + 1
    }
    return count
  }
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
  }
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  /** The player `at` metres from body `id`, `around` degrees from its front (to its left), looking at it. */
  const standAround = (id: string, at: number, around: number): void => {
    const body = bodyOf(id)
    const a = body.yaw + around * DEG
    room.look([body.x + Math.sin(a) * at, 1.6, body.z + Math.cos(a) * at], [body.x, 1.4, body.z])
  }
  /** How far body `id`'s front is from the player (degrees, positive: the player is to its left). */
  const errorOf = (id: string): number => {
    const body = bodyOf(id)
    const me = room.playerPosition
    return yawDelta(body.yaw, Math.atan2(me[0]! - body.x, me[2]! - body.z)) / DEG
  }
  return { room, play, frames, settle, bodyOf, standAround, errorOf }
}


/**
 * A body in a fight faces the player at once (owner, 2026-12-19: "pode ser suave em outro momento mas, no ataque é crítico"): struck at, in guard or fighting, it pivots like a fighter (0.3 s for a
 * quarter turn, on the ball of the lead foot) as soon as the player is more than 15 degrees off its front; out of a fight the head leads and the body turns by two slow steps, as before.
 */
const average = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))

describe('the pivot of a body in a fight, as numbers', () => {
  it('turns a quarter in 0.3 s (the owner asked for 0.3 to 0.4), less for less, by plans the worker solves like a step turn (a `Stepping`)', () => {
    const quarter = planOf('pivot:90:L', average)
    expect(quarter.duration).toBeGreaterThanOrEqual(0.3 - 1e-9)
    expect(quarter.duration).toBeLessThanOrEqual(0.4)
    expect(planOf('pivot:30:L', average).duration).toBeLessThan(quarter.duration)
    expect(planOf('pivot:-90:L', average).duration).toBeCloseTo(quarter.duration, 9)
    // a pivot is quicker than the walking step turn the body made before, by more than half
    expect(quarter.duration).toBeLessThan(planOf('turn:90', average).duration / 2)
    expect(pure.steppingFrameAt(quarter, quarter.duration).yaw).toBeCloseTo(90 * DEG, 9)
    expect(pure.steppingFrameAt(planOf('pivot:-60:R', average), 1).yaw).toBeCloseTo(-60 * DEG, 9)
  })

  it('triggers at 15 degrees in a fight, against the head\'s limit out of it', () => {
    const range = pure.gazeRangeOf(average)
    expect(FIGHT_TURN_OVER).toBe(15)
    // out of a fight: the body does not turn until the look passes the neck, the head and the trunk's help (72 degrees here)
    for (const yaw of [16, 20, 30, 45, 71.9]) expect(turnFor(range, yaw)).toBe(0)
    expect(lookLimitsOf(range).left).toBeGreaterThan(70)
    // in a fight: the same bearings are pivots, none within 15
    for (const yaw of [0, 10, 15, -15]) expect(pivotFor(yaw)).toBe(0)
    for (const yaw of [16, 20, 30, 45, 71.9, -16, -45]) expect(pivotFor(yaw)).not.toBe(0)
    expect(pivotFor(20)).toBe(30)
    expect(pivotFor(-20)).toBe(-30)
    expect(pivotFor(90)).toBe(90)
    expect(pivotToward(10, 1, average)).toBe(0)
    expect(Math.sign(pivotToward(-60, 1, average))).toBe(-1)
    // the pivots are at most 100 degrees: a turn past them is pivots one after the other
    expect(Math.max(...PIVOT_ANGLES)).toBeLessThanOrEqual(100)
  })

  it('swings the body round its lead foot, which leaves the opponent where the pivot puts it (the choice reads it off the plan)', () => {
    // a pivot to the left round the left foot carries the body ahead of the opponent; to the right, the opponent ends nearly in front for a 90 degree bearing at a metre
    expect(Math.abs(bearingAfter(planOf('pivot:-90:L', average), -90, 1))).toBeLessThan(12)
    expect(Math.abs(bearingAfter(planOf('pivot:90:L', average), 90, 1))).toBeGreaterThan(12)
    // the pivot that leaves it nearest the front is the one chosen
    const chosen = pivotToward(90, 1, average)
    for (const degrees of PIVOT_ANGLES) expect(Math.abs(bearingAfter(planOf(`pivot:${chosen}:L`, average), 90, 1))).toBeLessThanOrEqual(Math.abs(bearingAfter(planOf(`pivot:${degrees}:L`, average), 90, 1)) + 1e-9)
  })
})

describe('a body in a fight faces the player at once', () => {
  let ctx: ReturnType<typeof open>
  /** A room with the mode entered and the step clips of every body solved (off the frame, a few samples a frame). One to a case: the physics module of a room does not outlive its test. */
  const begin = async (): Promise<void> => {
    ctx = open()
    ctx.play.enter()
    await ctx.settle()
    ctx.frames(600)
  }

  /** The player comes to the body's side, out of its reach, so it has turned its head (and body, out of a fight) to it first; then `at` metres (1 m) from it, `around` degrees from where it faces. */
  const comeAround = (id: string, around: number, at = 1.0): void => {
    const { frames, standAround } = ctx
    standAround(id, 3.4, around)
    frames(360)
    standAround(id, at, around)
    frames(2)
  }
  /** Runs `count` frames: the seconds after which the body's front is within 15 degrees of the player, or -1. */
  const facedAfter = (id: string, count: number, each?: (frame: number) => void): number => {
    let faced = -1
    ctx.frames(count, (i) => {
      each?.(i)
      if (faced < 0 && Math.abs(ctx.errorOf(id)) <= FIGHT_TURN_OVER) faced = (i + 1) / 60
      return false
    })
    return faced
  }

  it('a fighter struck at from its left side (90 degrees) is facing the player within 0.45 s', async () => {
    await begin()
    comeAround('tall_m', 90)
    expect(ctx.errorOf('tall_m')).toBeGreaterThan(80)
    expect(ctx.play.act('jab')).toBe(true)
    const faced = facedAfter('tall_m', 60)
    expect(faced).toBeGreaterThan(0)
    expect(faced).toBeLessThanOrEqual(0.45)
  })

  it('and from its right side, within 0.45 s too', async () => {
    await begin()
    comeAround('average_f', -90)
    expect(ctx.errorOf('average_f')).toBeLessThan(-80)
    expect(ctx.play.act('jab')).toBe(true)
    const faced = facedAfter('average_f', 60)
    expect(faced).toBeGreaterThan(0)
    expect(faced).toBeLessThanOrEqual(0.45)
  })

  it('from behind (150 degrees) it does not see the blow: when it lands it pivots to face the player within 0.5 s, the slow turn it was making let go', async () => {
    await begin()
    comeAround('tall_m', 150, 0.65)
    expect(Math.abs(ctx.errorOf('tall_m'))).toBeGreaterThan(140)
    expect(ctx.play.act('jab')).toBe(true)
    let contact = -1
    const faced = facedAfter('tall_m', 120, (i) => {
      if (contact < 0 && ctx.play.npcOf('tall_m')!.outcome === 'receive') contact = (i + 1) / 60
    })
    expect(contact).toBeGreaterThan(0)
    expect(faced).toBeGreaterThan(contact)
    expect(faced - contact).toBeLessThanOrEqual(0.5)
  })

  it('turns on a bearing of only 25 degrees in a fight (the head alone out of it), and keeps its guard through the pivot', async () => {
    await begin()
    comeAround('tall_m', 25)
    expect(ctx.errorOf('tall_m')).toBeGreaterThan(20)
    expect(ctx.play.act('jab')).toBe(true)
    let dropped = 0
    let top = 0
    const faced = facedAfter('tall_m', 45, () => {
      const armed = ctx.play.npcOf('tall_m')!.armed
      top = Math.max(top, armed)
      dropped = Math.max(dropped, top - armed)
    })
    expect(faced).toBeGreaterThan(0)
    expect(faced).toBeLessThanOrEqual(0.3)
    // the guard goes up and stays up through the pivot (it is the arms'; the pivot is the legs')
    expect(top).toBeGreaterThan(0.8)
    expect(dropped).toBeLessThan(0.05)
  })

  it('a pivot a blow lands in the middle of is finished where it was going: the body ends facing the player, with no jump of place', async () => {
    await begin()
    comeAround('tall_m', 90)
    const { frames, bodyOf, errorOf, play } = ctx
    expect(play.act('jab')).toBe(true)
    frames(6)
    // the player strikes again in the middle of the pivot
    expect(play.act('punch_right')).toBe(true)
    let worstJump = 0
    let was = { x: bodyOf('tall_m').x, z: bodyOf('tall_m').z }
    frames(120, () => {
      const body = bodyOf('tall_m')
      worstJump = Math.max(worstJump, Math.hypot(body.x - was.x, body.z - was.z))
      was = { x: body.x, z: body.z }
      expect(Number.isFinite(body.yaw)).toBe(true)
    })
    expect(Math.abs(errorOf('tall_m'))).toBeLessThanOrEqual(FIGHT_TURN_OVER)
    expect(play.npcOf('tall_m')!.turning).toBe(false)
    // a pivot swings the body about 0.57 m in 0.3 s at most (a frame of it is a few centimetres)
    expect(worstJump).toBeLessThan(0.1)
  })

  it('out of a fight nothing changes: a body the player only walks up to turns slowly (the head first), not by a pivot', async () => {
    await begin()
    comeAround('child', 90)
    const { frames, errorOf, play } = ctx
    // the old turn: two steps over 0.6 s for a quarter, the head first: the body is not within 15 degrees of the player a half second on
    frames(30)
    expect(Math.abs(errorOf('child'))).toBeGreaterThan(FIGHT_TURN_OVER)
    expect(play.npcOf('child')!.state === 'guard').toBe(false)
  })
})
