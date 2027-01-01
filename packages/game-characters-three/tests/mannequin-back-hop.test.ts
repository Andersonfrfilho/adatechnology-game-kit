import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { legSlotsOf } from '../src/avatar/mannequin-fight'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { createFighterHop, freeBehindOf } from '../src/test-area/mannequin-back-hop'
import { mannequinGridOf, mannequinMeasuresOf } from '../src/test-area/mannequin-bodies'
import type { MannequinBoutOptions } from '../src/test-area/mannequin-bout'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The hop back out of a clinch in the play mode (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): the opponent in the fight with the
 * player right against it, and two bodies of a bout. The pose of the hop is the SDK's (`back-hop.test.ts`); this checks it as the room plays it.
 */

const ID = 'average_f'

/** What the play mode gave the last bout it began (the floor behind a fighter is asked through it). */
const bouts = vi.hoisted(() => ({ options: null as { readonly room?: (place: { x: number; z: number; yaw: number }) => number } | null }))
vi.mock('../src/test-area/mannequin-bout', async (original) => {
  const actual = await original<typeof import('../src/test-area/mannequin-bout')>()
  return { ...actual, createMannequinBout: (options: MannequinBoutOptions) => actual.createMannequinBout((bouts.options = options)) }
})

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
  const press = (): void => void renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
  const guardAt = (at: number): void => {
    standAt(1.6)
    press()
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
  /** Hips and toes of the body as its mannequin shows them, in the world (metres). */
  const shownJoints = (id = ID, joints: readonly string[] = ['pelvis', 'toesL', 'toesR']): THREE.Vector3[] => {
    const root = (room.scene as unknown as THREE.Scene).getObjectByName(`play-${id}`)!
    root.updateWorldMatrix(true, true)
    return joints.map((id) => root.getObjectByName(id)!.getWorldPosition(new THREE.Vector3()))
  }
  return { room, play, frames, bodyOf, distance, standAt, guardAt, press, hopping, drawn, wall, shownJoints }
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

  it('a hop begun on other legs (a step) hands them over to the guard little by little as it ends: no hip, knee nor foot turns at once', () => {
    const skeleton = pure.buildSkeleton(mannequinMeasuresOf(mannequinGridOf().find((body) => body.id === ID)!))
    const guard = pure.createPose(skeleton)
    // what a step had them at over the guard's, degrees, as read in the room
    const step = { 'hipR.internalRotation': 23, 'kneeR.flexion': 48, 'kneeL.flexion': 30, 'hipL.flexion': 27, 'ankleR.dorsiflexion': 10 }
    const slots = Object.keys(step).map((name) => pure.poseSlot(skeleton, ...(name.split('.') as [string, string])))
    const stepping = Float64Array.from(guard)
    Object.values(step).forEach((degrees, k) => (stepping[slots[k]!] = degrees))
    const hop = createFighterHop(skeleton, legSlotsOf(skeleton))
    hop.begin(stepping, { x: 0, z: 0, yaw: 0 }, 0.45)
    let previous = stepping, turn = 0, after = 0, back = 0
    const frames = Math.ceil(hop.seconds * 60)
    for (let i = 1; i <= frames + 30; i++) {
      if (hop.active) back = -hop.step(1 / 60).z
      hop.drift(1 / 60)
      const shown = Float64Array.from(guard)
      hop.lay(shown)
      hop.blend(shown)
      hop.keep(shown)
      // (from the last frames of the hop on: before them its legs push and land)
      if (i >= frames - 1) for (const slot of slots) turn = Math.max(turn, Math.abs(shown[slot]! - previous[slot]!))
      if (!hop.active) after = Math.max(...slots.map((slot) => Math.abs(shown[slot]!)))
      previous = shown
    }
    console.log(`back hop: the legs of a step go to the guard by ${turn.toFixed(1)} degrees a frame at most as the hop ends`)
    expect(back).toBeCloseTo(0.45, 2)
    expect(turn).toBeLessThan(8)
    expect(after).toBeLessThan(1e-6)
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
    const from = { x: opened.bodyOf().x, z: opened.bodyOf().z }
    opened.guardAt(0.5)
    expect(untilHop(opened, 120)).toBe(false)
    // it steps back as it did before the hop existed, as far as the wall lets
    const way = Math.hypot(opened.bodyOf().x - from.x, opened.bodyOf().z - from.z)
    expect(way).toBeGreaterThan(0.1)
    expect(way).toBeLessThanOrEqual(0.21)
  })

  it('with a wall behind it a crowded body does at once what it did before: no blow from where it would have stepped back', async () => {
    const opened = await open()
    opened.wall.behind = 0.2
    opened.guardAt(1)
    opened.frames(60)
    const attacks = opened.play.fight.attacks
    opened.standAt(0.5)
    let struck = -1
    for (let i = 0; i < 90; i++) {
      opened.frames(1)
      if (struck < 0 && opened.play.fight.attacks > attacks) struck = i
      if (i % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    console.log(`back hop: wall behind, crowded: struck at frame ${struck}, ends ${opened.distance().toFixed(2)} m from the player`)
    expect(struck).toBe(-1)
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
    for (let i = 0; i < 1500; i++) {
      opened.frames(1)
      const hopping = opened.hopping()
      if (hopping && !was) starts.push(i / 60)
      // the player goes back against it, again and again, sooner than the interval
      if (!hopping && !opened.play.npcOf(ID)!.clinching && i % 20 === 0 && opened.distance() > 0.55) opened.standAt(0.5)
      was = hopping
    }
    console.log(`back hop: hops at ${starts.map((t) => t.toFixed(2)).join(', ')} s`)
    expect(starts.length).toBeGreaterThan(1)
    for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThanOrEqual(pure.CLOSE_QUARTERS.hopEvery)
  })

  it('two bodies of a bout against each other: one hops out of it', async () => {
    const opened = await open()
    // the second bout of the area: each has its own seed, and the two of the first never come within `near` of each other
    expect(opened.play.toggleBout()).toBe(true)
    opened.frames(1)
    expect(opened.play.toggleBout()).toBe(true)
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
      if (view.stage === 'over' || hops.length >= 1) break
    }
    console.log(`back hop: ${hops.length} hops in the bout: ${hops.map((h) => `${h.from.toFixed(2)}->${h.to.toFixed(2)}`).join(' ')}`)
    expect(hops.length).toBeGreaterThan(0)
    for (const hop of hops) expect(hop.to).toBeGreaterThan(hop.from + 0.15)
  })

  /** From now, the most the hips and the toes go down, and move in all, in one of the 8 frames from the one the hop is cut in (metres); `up`: how high the toes were before it. */
  const cutOf = (opened: Opened, frames: number): { at: number; drop: number; way: number; up: number } => {
    let previous = opened.shownJoints()
    const floor = 0.02
    let at = -1, drop = 0, way = 0, up = 0, was = true
    for (let i = 0; i < frames; i++) {
      opened.frames(1)
      const now = opened.shownJoints()
      const hopping = opened.hopping()
      if (at < 0 && was && !hopping) {
        at = i
        up = Math.min(previous[1]!.y, previous[2]!.y) - floor
      }
      if (at >= 0 && i < at + 8) now.forEach((joint, k) => {
        drop = Math.max(drop, previous[k]!.y - joint.y)
        way = Math.max(way, joint.distanceTo(previous[k]!))
      })
      previous = now
      was = hopping
    }
    return { at, drop, way, up }
  }
  const hopTo = async (frame: number): Promise<Opened> => {
    const opened = await open()
    opened.guardAt(0.5)
    expect(untilHop(opened, 180)).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    opened.frames(frame - 1)
    expect(opened.hopping()).toBe(true)
    return opened
  }
  const cm = (metres: number): string => (metres * 100).toFixed(1)
  const said = (what: string, cut: ReturnType<typeof cutOf>): void => console.log(`back hop: ${what}: cut at frame ${cut.at}, toes ${cm(cut.up)} cm up, then down ${cm(cut.drop)} cm a frame at most, way ${cm(cut.way)} cm`)

  it('a fall in the middle of the hop begins at the height the body is at', async () => {
    for (const frame of [8, 20, 26, 30]) {
      const opened = await hopTo(frame)
      expect(opened.play.fallNpc(ID, { cause: 'knockout', direction: [0, -1] })).not.toBeNull()
      const cut = cutOf(opened, 8)
      said(`fall at frame ${frame} of the hop`, cut)
      expect(cut.at).toBe(0)
      expect(cut.drop).toBeLessThan(0.025)
      expect(cut.way).toBeLessThan(0.055)
    }
  })

  it('a shove of the player that arrives in the air takes the body down to the floor over several frames', async () => {
    const opened = await hopTo(1)
    expect(opened.play.shove({ impulse: 40 })).toBe(true)
    const cut = cutOf(opened, 45)
    said('shove in the air', cut)
    expect(cut.at).toBeGreaterThanOrEqual(0)
    expect(cut.up).toBeGreaterThan(0)
    expect(cut.drop).toBeLessThan(0.025)
    expect(cut.way).toBeLessThan(0.06)
  })

  it('a clean punch of the player that knocks the body out in the air: it falls from where it is', async () => {
    const opened = await hopTo(1)
    // an untrained body neither slips nor covers its trunk: the jab, low, lands on it
    expect(opened.play.cast(ID, 'untrained')).toBe(true)
    opened.play.fightVitals(ID)!.state.health = 0.1
    const body = opened.bodyOf()
    opened.room.look([body.x + Math.sin(body.yaw) * 0.35, 1.6, body.z + Math.cos(body.yaw) * 0.35], [body.x, 1.05, body.z])
    expect(opened.play.act('jab')).toBe(true)
    const cut = cutOf(opened, 45)
    said('knocked out by a punch in the air', cut)
    expect(opened.play.fight.landed).toBe(1)
    expect(opened.play.fightVitals(ID)!.state.knockedOut).toBe(true)
    expect(cut.at).toBeGreaterThanOrEqual(0)
    expect(cut.up).toBeGreaterThan(0)
    expect(cut.drop).toBeLessThan(0.02)
    expect(cut.way).toBeLessThan(0.06)
  })

  /** From the frame the hop is cut in on, the most a knee turns (degrees) and the hips go up (metres) in one of `frames` frames; `bent`: the knee as it was cut. */
  const kneesOf = (opened: Opened, frames: number, cutBy: () => boolean): { bent: number; turn: number; rise: number } => {
    const read = (): { knees: number[]; hips: number } => {
      const [pelvis, ...legs] = opened.shownJoints(ID, ['pelvis', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'])
      const bendOf = (k: number): number => (legs[k]!.clone().sub(legs[k + 1]!).angleTo(legs[k + 1]!.clone().sub(legs[k + 2]!)) * 180) / Math.PI
      return { knees: [bendOf(0), bendOf(3)], hips: pelvis!.y }
    }
    let previous = read()
    for (let i = 0; i < 60 && !cutBy(); i++) {
      previous = read()
      opened.frames(1)
    }
    expect(cutBy()).toBe(true)
    const bent = Math.max(...previous.knees)
    let turn = 0, rise = 0
    for (let i = 0; i < frames; i++) {
      const now = read()
      now.knees.forEach((knee, k) => (turn = Math.max(turn, Math.abs(knee - previous.knees[k]!))))
      rise = Math.max(rise, now.hips - previous.hips)
      previous = now
      opened.frames(1)
    }
    return { bent, turn, rise }
  }

  it('a shove that fells the body in the hop does not stand it up at once: its bent knees go to the fall no faster than the hop straightens them', async () => {
    for (const frame of [1, 12]) {
      const opened = await open()
      // with the fall's clips there: without them the same shove only makes it stumble
      const { skeleton } = opened.play.npcOf(ID)!
      const clips = pure.fallClipIdsOf('shove', 'back')
      for (const animation of pure.ground.groundAnimationsOf(skeleton)) if (clips.includes(animation.id)) expect(animation.keys.length).toBeGreaterThan(1)
      expect(pure.fallReady(skeleton, 'shove', 'back')).toBe(true)
      opened.guardAt(0.5)
      expect(untilHop(opened, 300)).toBe(true)
      opened.frames(frame - 1)
      expect(opened.play.shove()).toBe(true)
      const knees = kneesOf(opened, 16, () => opened.play.layersOf(ID)!.down !== null)
      console.log(`back hop: felled by a shove thrown at frame ${frame} of the hop: knees ${knees.bent.toFixed(0)} deg bent, then ${knees.turn.toFixed(1)} deg a frame at most, hips up ${cm(knees.rise)} cm a frame at most`)
      expect(knees.bent).toBeGreaterThan(50)
      expect(knees.turn).toBeLessThan(8)
      expect(knees.rise).toBeLessThan(0.02)
    }
  })

  it('a clean punch taken in the air leaves the feet on the floor once they land: they do not hover, nor snap down as the hop ends', async () => {
    const opened = await hopTo(1)
    expect(opened.play.cast(ID, 'untrained')).toBe(true)
    const floor = opened.shownJoints()[1]!.y
    // low, under the guard, as in the knockout above
    const body = opened.bodyOf()
    opened.room.look([body.x + Math.sin(body.yaw) * 0.35, 1.6, body.z + Math.cos(body.yaw) * 0.35], [body.x, 1.05, body.z])
    expect(opened.play.act('jab')).toBe(true)
    let hover = 0, struck = false, landed = false
    for (let i = 0; i < 90; i++) {
      opened.frames(1)
      const [, left, right] = opened.shownJoints()
      const up = Math.min(left!.y, right!.y) - floor
      if (!struck && opened.play.fight.landed === 1) {
        struck = true
        expect(up).toBeGreaterThan(0.01)
      }
      if (struck && opened.hopping() && up < 0.001) landed = true
      if (landed) hover = Math.max(hover, Math.abs(up))
    }
    console.log(`back hop: a clean punch in the air: landed ${landed}, the feet at most ${cm(hover)} cm off the floor after it`)
    expect(struck).toBe(true)
    expect(landed).toBe(true)
    expect(hover).toBeLessThan(0.004)
    expect(opened.hopping()).toBe(false)
  })

  it('a bout begun in the middle of a hop takes the body down from where it is', async () => {
    const opened = await hopTo(28)
    expect(opened.play.toggleBout()).toBe(true)
    const cut = cutOf(opened, 10)
    said('a bout begun in the air', cut)
    expect(cut.up).toBeGreaterThan(0.01)
    expect(cut.drop).toBeLessThan(0.025)
    expect(cut.way).toBeLessThan(0.04)
  })

  it('a bout begun in the middle of a hop and stopped leaves the body where the bout had it: the hop does not take it back', async () => {
    const opened = await hopTo(12)
    const before = { x: opened.bodyOf().x, z: opened.bodyOf().z }
    expect(opened.play.toggleBout()).toBe(true)
    // on until the bout has walked the body well away from where it hopped
    const walked = (): number => Math.hypot(opened.bodyOf().x - before.x, opened.bodyOf().z - before.z)
    for (let i = 0; i < 1800 && walked() < 0.8; i++) {
      opened.frames(1)
      if (i % 10 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(walked()).toBeGreaterThanOrEqual(0.8)
    expect(opened.play.toggleBout()).toBe(true)
    const from = { x: opened.bodyOf().x, z: opened.bodyOf().z }
    opened.frames(3)
    const moved = Math.hypot(opened.bodyOf().x - from.x, opened.bodyOf().z - from.z)
    console.log(`back hop: the bout took the body ${walked().toFixed(2)} m away; after it stopped the body moved ${moved.toFixed(2)} m`)
    expect(moved).toBeLessThan(0.1)
    expect(opened.hopping()).toBe(false)
  })

  it('a staged action begun in the middle of a hop does not send the body back to the hop after it', async () => {
    const opened = await hopTo(8)
    expect(opened.play.act('handshake')).toBe(true)
    // its staging is solved off the frame: waited for with the room still, so it begins with the body still in the air
    for (let i = 0; i < 3000 && opened.play.action === null; i++) await new Promise((resolve) => setTimeout(resolve, 5))
    expect(opened.play.action).not.toBeNull()
    const cut = cutOf(opened, 10)
    said('a staged action begun in the hop', cut)
    expect(cut.way).toBeLessThan(0.1)
    let previous = { x: opened.bodyOf().x, z: opened.bodyOf().z }
    let jump = 0
    for (let i = 0; i < 1500 && !(i > 30 && opened.play.action === null); i++) {
      opened.frames(1)
      if (i % 30 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
      const now = { x: opened.bodyOf().x, z: opened.bodyOf().z }
      jump = Math.max(jump, Math.hypot(now.x - previous.x, now.z - previous.z))
      previous = now
    }
    opened.frames(30)
    jump = Math.max(jump, Math.hypot(opened.bodyOf().x - previous.x, opened.bodyOf().z - previous.z))
    console.log(`back hop: a staged action mid hop: most way of the body's place in a frame ${(jump * 100).toFixed(1)} cm`)
    expect(jump).toBeLessThan(0.1)
  })

  it('in a bout the floor behind a fighter ends at the player and at the pair', async () => {
    const opened = await open()
    expect(opened.play.toggleBout()).toBe(true)
    opened.frames(2)
    const room = bouts.options!.room!
    // a fighter with its back to `at`, 0.8 m in front of it
    const before = (at: { x: number; z: number }): number => room({ x: at.x, z: at.z + 0.8, yaw: 0 })
    const player = opened.room.playerPosition
    const pair = opened.play.others.find((other) => other.pair)!
    console.log(`back hop: floor behind a fighter with the player 0.8 m back ${before({ x: player[0]!, z: player[2]! }).toFixed(2)} m, with a body of the pair ${before(pair).toFixed(2)} m`)
    expect(before({ x: player[0]!, z: player[2]! })).toBeLessThanOrEqual(0.3 + 1e-9)
    expect(before(pair)).toBeLessThanOrEqual(0.3 + 1e-9)
  })

  it('a body lying behind takes the floor where it is drawn, not where it stood', async () => {
    const opened = await open()
    expect(opened.play.toggleBout()).toBe(true)
    opened.frames(2)
    const room = bouts.options!.room!
    const stood = opened.play.others.find((other) => other.id === 'elder_m' && !other.pair)!
    expect(opened.play.fallNpc('elder_m', { cause: 'knockout', direction: [0, -1] })).not.toBeNull()
    opened.frames(120)
    const [head] = opened.shownJoints('elder_m', ['head'])
    const away = Math.hypot(head!.x - stood.x, head!.z - stood.z)
    // a fighter 0.8 m past the head, its back to it: where the lying one stood is then far behind, out of the way of any hop
    const dx = (head!.x - stood.x) / away, dz = (head!.z - stood.z) / away
    const free = room({ x: head!.x + dx * 0.8, z: head!.z + dz * 0.8, yaw: Math.atan2(dx, dz) })
    console.log(`back hop: a body lying, its head ${away.toFixed(2)} m from where it stood: floor free 0.8 m past the head ${free.toFixed(2)} m`)
    expect(away).toBeGreaterThan(0.6)
    expect(free).toBeLessThanOrEqual(0.3 + 1e-9)
  })
})
