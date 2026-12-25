import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { freeBehindOf } from '../src/test-area/mannequin-back-hop'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The hop back out of a clinch in the play mode (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): the opponent in the fight with the
 * player right against it, and two bodies of a bout. The pose of the hop is the SDK's (`back-hop.test.ts`); this checks it as the room plays it.
 */

const ID = 'average_f'

/** `wall.behind`: metres of free floor behind any body (Infinity: the open room). */
const open = async () => {
  const wall = { behind: Infinity }
  const renderer = { domElement: document.createElement('canvas'), shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const view = room.viewControl
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      view: {
        ...view,
        wayOf: (from: readonly [number, number], dx: number, dz: number): [number, number] => {
          const share = Math.min(1, wall.behind / (Math.hypot(dx, dz) || 1))
          return [from[0] + dx * share, from[1] + dz * share]
        },
      },
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) room.update(1 / 60)
  }
  play.enter('average_m')
  frames(40)
  const ready = play.ready()
  frames(1)
  await ready
  const bodyOf = () => play.others.find((other) => other.id === ID && !other.pair)!
  const distance = (): number => Math.hypot(room.playerPosition[0] - bodyOf().x, room.playerPosition[2] - bodyOf().z)
  /** The player `at` metres in front of the body, looking at it. */
  const standAt = (at: number): void => {
    const body = bodyOf()
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, 1.6, body.z])
  }
  /** The player squares up with its guard held (the right button), then stands `at` metres from the body. */
  const guardAt = (at: number): void => {
    standAt(1.6)
    renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    frames(30)
    standAt(at)
  }
  const hopping = (): boolean => play.npcOf(ID)!.hopping
  const posed = pure.createPosedSkeleton(play.npcOf(ID)!.skeleton)
  /** The body's joints in the world as they are drawn now. */
  const drawn = (): Float64Array => {
    const { skeleton } = play.npcOf(ID)!
    pure.poseSkeleton(skeleton, play.shownPoseOf(ID)!, posed, !hopping())
    const body = bodyOf()
    const c = Math.cos(body.yaw), s = Math.sin(body.yaw)
    const out = Float64Array.from(posed.position)
    for (let j = 0; j < out.length; j += 3) {
      const x = posed.position[j]!, z = posed.position[j + 2]!
      out[j] = body.x + x * c + z * s
      out[j + 2] = body.z - x * s + z * c
    }
    return out
  }
  return { room, play, frames, bodyOf, distance, standAt, guardAt, hopping, drawn, wall }
}

type Opened = Awaited<ReturnType<typeof open>>

/** Runs until the body hops, at most `most` frames. */
const untilHop = (opened: Opened, most: number): boolean => {
  for (let i = 0; i < most; i++) {
    opened.frames(1)
    if (opened.hopping()) return true
  }
  return false
}

describe('the hop back out of a clinch', { timeout: 170_000 }, () => {
  it('the floor free behind stops at a wall and at a body', () => {
    const place = { x: 0, z: 0, yaw: 0 }
    const open = (): boolean => true
    expect(freeBehindOf({ place, bodies: [], lets: open })).toBeCloseTo(0.9, 6)
    expect(freeBehindOf({ place, bodies: [{ x: 0, z: -0.9, yaw: 0 }, { x: 0, z: 0.5, yaw: 0 }], lets: open })).toBeCloseTo(0.4, 6)
    expect(freeBehindOf({ place, bodies: [], lets: (_, to) => to[1] >= -0.35 })).toBeLessThanOrEqual(0.35)
  })

  it('a body in guard against the player hops out to its range: no slip of its feet on the floor, no jump of its pose from one frame to the next', async () => {
    const opened = await open()
    opened.guardAt(0.5)
    let previous = opened.drawn()
    const start = opened.distance()
    expect(start).toBeLessThan(0.52)
    const toes = ['toesL', 'toesR'].map((id) => opened.play.npcOf(ID)!.skeleton.index.get(id)! * 3)
    let hops = 0, was = false, jump = 0, slip = 0, air = 0, frames = 0, end = 0
    const floor = Math.min(...toes.map((at) => previous[at + 1]!))
    for (let i = 0; i < 180 && !(hops > 0 && !was); i++) {
      opened.frames(1)
      const now = opened.drawn()
      const hopping = opened.hopping()
      if (hopping && !was) hops++
      if (hops > 0) {
        for (let j = 0; j < now.length; j += 3) jump = Math.max(jump, Math.hypot(now[j]! - previous[j]!, now[j + 1]! - previous[j + 1]!, now[j + 2]! - previous[j + 2]!))
        for (const at of toes) {
          air = Math.max(air, now[at + 1]! - floor)
          if (now[at + 1]! - floor < 0.004 && previous[at + 1]! - floor < 0.004) slip = Math.max(slip, Math.hypot(now[at]! - previous[at]!, now[at + 2]! - previous[at + 2]!))
        }
        frames++
        if (!hopping) end = opened.distance()
      }
      previous = now
      was = hopping
    }
    console.log(`back hop: from ${start.toFixed(2)} to ${end.toFixed(2)} m in ${(frames / 60).toFixed(2)} s, feet ${(air * 100).toFixed(1)} cm up, most slip on the floor ${(slip * 1000).toFixed(1)} mm a frame, most joint way ${(jump * 100).toFixed(1)} cm a frame`)
    expect(hops).toBe(1)
    expect(end).toBeGreaterThanOrEqual(0.62)
    expect(air).toBeGreaterThan(0.02)
    expect(slip).toBeLessThan(0.006)
    expect(jump).toBeLessThan(0.08)
  })

  it('with a wall behind it the body does not hop, nor go through it', async () => {
    const opened = await open()
    opened.wall.behind = 0.2
    opened.guardAt(0.5)
    expect(untilHop(opened, 120)).toBe(false)
  })

  it('a blow of the player on it in the air is taken and reacted to, and the hop goes on to its landing', async () => {
    const opened = await open()
    opened.guardAt(0.5)
    expect(untilHop(opened, 180)).toBe(true)
    const health = opened.play.npcOf(ID)!.vitals.health
    expect(opened.play.act('jab')).toBe(true)
    const seen: string[] = []
    for (let i = 0; i < 90; i++) {
      opened.frames(1)
      const npc = opened.play.npcOf(ID)!
      const now = `${npc.hopping ? 'air' : 'down'}:${npc.state}:${npc.outcome}:${npc.vitals.health.toFixed(0)}/${health.toFixed(0)}`
      if (seen.at(-1) !== now) seen.push(now)
    }
    console.log(`back hop: hit in the air: ${seen.join(' ')}; landed ${opened.play.fight.landed} blocked ${opened.play.fight.blocked} missed ${opened.play.fight.missed}`)
    // in the air it answers the blow as standing (slips it, or takes it on its guard or on itself: its vitals then)
    const full = `:${health.toFixed(0)}/${health.toFixed(0)}`
    expect(seen.some((entry) => /^air:(hurt|reacting)/.test(entry) || (entry.startsWith('air:') && !entry.endsWith(full)))).toBe(true)
    expect(seen.some((entry) => entry.startsWith('air:striking'))).toBe(false)
    expect(opened.hopping()).toBe(false)
  })

  it('does not hop again before the interval, however soon the player is against it again', async () => {
    const opened = await open()
    opened.guardAt(0.5)
    const starts: number[] = []
    let was = false
    for (let i = 0; i < 600; i++) {
      opened.frames(1)
      const hopping = opened.hopping()
      if (hopping && !was) starts.push(i / 60)
      // the player goes back against it, again and again, sooner than the interval
      if (!hopping && i % 20 === 0 && opened.distance() > 0.55) opened.standAt(0.5)
      was = hopping
    }
    console.log(`back hop: hops at ${starts.map((t) => t.toFixed(2)).join(', ')} s`)
    expect(starts.length).toBeGreaterThan(1)
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(pure.CLOSE_QUARTERS.cooldown)
  })

  it('two bodies of a bout against each other: one hops out of it', async () => {
    const opened = await open()
    expect(opened.play.toggleBout()).toBe(true)
    const hops: { from: number; to: number }[] = []
    let was = [false, false]
    let from = 0
    for (let i = 0; i < 60 * 90; i++) {
      opened.frames(1)
      if (i % 30 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
      const view = opened.play.bout
      if (!view) continue
      const [a, b] = view.fighters
      const distance = Math.hypot(a.place.x - b.place.x, a.place.z - b.place.z)
      view.fighters.forEach((fighter, k) => {
        if (fighter.hopping && !was[k]) from = distance
        if (!fighter.hopping && was[k] && !fighter.down) hops.push({ from, to: distance })
      })
      was = view.fighters.map((fighter) => fighter.hopping)
      if (view.stage === 'over' || hops.length >= 2) break
    }
    console.log(`back hop: ${hops.length} hops in the bout: ${hops.map((h) => `${h.from.toFixed(2)}->${h.to.toFixed(2)}`).join(' ')}`)
    expect(hops.length).toBeGreaterThan(0)
    for (const hop of hops) expect(hop.to).toBeGreaterThan(hop.from + 0.15)
  })
})
