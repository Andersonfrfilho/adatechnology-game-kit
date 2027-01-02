import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * Kicks in the play mode (owner, 2026-12-19: "chutes, com as duas pernas"; "rasteira"): the player's kick lands on the trunk of the body in reach and pushes it back folded; a body that sees it in
 * time reads it and meets it with the raised shin or a step back out of it (`kickAnswerOf`); the sweep takes a body down to the floor through its ground clips and it gets up; a fighter kicks the player too.
 */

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
  const standAt = (id: string, at: number, height = 1.2): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, height, body.z])
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const forwardY = (): number => new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion).y
  const guard = (on: boolean): void => {
    if (on) dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    else window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  }
  const shownAngle = (id: string, joint: string, axis: string): number => {
    const state = play.npcOf(id)!
    return play.shownPoseOf(id)![pure.poseSlot(state.skeleton, joint, axis)]!
  }
  /** The height of body `id`'s pelvis as drawn (metres). */
  const pelvisOf = (id: string): number => {
    const mannequin = room.scene.getObjectByName(`play-${id}`)
    const pelvis = mannequin?.getObjectByName('pelvis')
    return pelvis ? pelvis.getWorldPosition(new THREE.Vector3()).y : NaN
  }
  return { room, play, frames, settle, bodyOf, standAt, avatar, guard, shownAngle, pelvisOf, forwardY }
}

const distance = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z)

describe('kicks in the play mode', () => {
  // the belly folds over the foot; the chest goes back with it (owner, 2026-12-25: it bowed to who kicked it)
  it.each([['stomach', 0.6], ['chest', 0.8]] as const)('a front kick lands on the %s of a body that does not meet it: it is pushed back, and folds or is thrown', async (region, height) => {
    const { play, frames, settle, bodyOf, standAt, shownAngle } = open()
    play.enter()
    await settle()
    const id = 'child'
    expect(play.cast(id, 'untrained')).toBe(true)
    frames(30)
    standAt(id, 0.85, height)
    frames(10)
    const before = { ...bodyOf(id) }
    const rest = shownAngle(id, 'lumbar', 'flexion')
    expect(play.kick('front')).toBe(true)
    let folded = rest
    let thrown = rest
    frames(40, () => {
      folded = Math.max(folded, shownAngle(id, 'lumbar', 'flexion'))
      thrown = Math.min(thrown, shownAngle(id, 'lumbar', 'flexion'))
      return false
    })
    const state = play.npcOf(id)!
    console.log(`kicks: front kick on the child's ${play.fight.kick?.region}: landed ${play.fight.kicks.landed}, place ${state.kick.kicked}, pushed ${(distance(bodyOf(id), before) * 100).toFixed(1)} cm, lumbar ${rest.toFixed(1)} -> ${folded.toFixed(1)} / ${thrown.toFixed(1)} degrees`)
    expect(play.fight.kicks.thrown).toBe(1)
    expect(play.fight.kicks.landed).toBe(1)
    expect(state.kick.kicked).toBe('trunk')
    expect(distance(bodyOf(id), before)).toBeGreaterThan(0.15)
    expect(play.fight.kick?.region).toBe(region)
    if (region === 'stomach') expect(folded - rest).toBeGreaterThan(15)
    else expect(thrown - rest).toBeLessThan(-8)
  }, 300000)

  it('a fighter that sees the kick in time meets it by what it reads: the shin raised against the front kick, a step back from the round one', async () => {
    const { play, frames, settle, bodyOf, standAt, guard } = open()
    play.enter()
    await settle()
    const id = 'tall_m'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    // its step back is solved a few samples a frame, asked first of its clips: wait for it (bounded), without it the body falls back on the forearm
    const ready = frames(1500, () => play.npcOf(id)!.kick.backReady)
    expect(play.npcOf(id)!.kick.backReady).toBe(true)
    console.log(`kicks: ${id}'s step back was ready after ${(ready / 60).toFixed(1)} s`)
    // the body reads the kick and answers it by what it is (`pure.kickAnswerOf`), not by a draw: a roll above its error (0.99) only means it did not misread it
    const cases: [pure.KickDefence, 'front' | 'round'][] = [
      ['check', 'front'],
      ['back', 'round'],
    ]
    for (const [defence, kind] of cases) {
      play.setKickRoll(() => 0.99)
      standAt(id, 1.0)
      // the player in guard near it: its guard comes up and it watches
      guard(true)
      frames(60, () => standAt(id, 1.0))
      guard(false)
      const before = { ...bodyOf(id) }
      const counts = { ...play.fight.kicks }
      expect(play.kick(kind)).toBe(true)
      let check = 0
      let low = 0
      frames(40, () => {
        const state = play.npcOf(id)!
        check = Math.max(check, state.kick.check)
        low = Math.max(low, state.low)
      })
      const state = play.npcOf(id)!
      const moved = { x: bodyOf(id).x - before.x, z: bodyOf(id).z - before.z }
      // along the body's own front and to its left
      const back = -(moved.x * Math.sin(before.yaw) + moved.z * Math.cos(before.yaw))
      const aside = Math.abs(moved.x * Math.cos(before.yaw) - moved.z * Math.sin(before.yaw))
      console.log(`kicks: ${id} met the ${kind} kick with ${state.kick.met} (blocked ${play.fight.kicks.blocked - counts.blocked}, dodged ${play.fight.kicks.dodged - counts.dodged}); check ${(check * 100).toFixed(0)} %, low guard ${(low * 100).toFixed(0)} %, back ${(back * 100).toFixed(1)} cm, aside ${(aside * 100).toFixed(1)} cm`)
      expect(state.kick.met).toBe(defence)
      if (defence === 'check') expect(play.fight.kicks.blocked - counts.blocked).toBe(1)
      else expect(play.fight.kicks.dodged - counts.dodged).toBe(1)
      if (defence === 'check') expect(check).toBeGreaterThan(0.5)
      if (defence === 'back') expect(back).toBeGreaterThan(0.15)
      expect(play.fight.kicks.landed).toBe(0)
      // its counter and its guard settle before the next
      frames(150, () => standAt(id, 1.4))
    }
  }, 300000)

  it('before its step back is solved a fighter meets the round kick with the forearm: the fall back of the contract', async () => {
    const { play, frames, settle, standAt, guard } = open()
    play.enter()
    await settle()
    const id = 'tall_m'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(5)
    // nothing waited for: the clip is not there yet
    expect(play.npcOf(id)!.kick.backReady).toBe(false)
    play.setKickRoll(() => 0.99)
    standAt(id, 1.0)
    guard(true)
    frames(30, () => standAt(id, 1.0))
    guard(false)
    expect(play.kick('round')).toBe(true)
    frames(40)
    expect(play.npcOf(id)!.kick.met).toBe('forearm')
  }, 300000)

  it('a sweep takes a body standing on the swept foot down to the floor in about 0.27 s (the pelvis under 45% of its stature), and it gets up', async () => {
    const { play, frames, settle, standAt, pelvisOf, guard } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    await settle()
    frames(30)
    standAt(id, 0.8, 0.3)
    // the player squares up to it: its fall's ground clips are asked, solved off the frame: wait for them
    guard(true)
    frames(5)
    await settle()
    expect(play.npcOf(id)!.kick.fallReady).toBe(true)
    guard(false)
    frames(30)
    standAt(id, 0.8, 0.3)
    frames(10)
    const stature = play.npcOf(id)!.skeleton.measures.stature
    const standing = pelvisOf(id)
    // no luck: a body with its weight on the swept foot falls
    play.setKickRoll(() => 0.99)
    expect(play.kick('sweep')).toBe(true)
    const fell = frames(60, () => play.npcOf(id)!.kick.down === 'fall')
    expect(fell).toBeLessThan(60)
    const low = frames(30, () => pelvisOf(id) < pure.KICK_MEASURED.fall.pelvisBelow * stature)
    console.log(`kicks: the sweep took ${id} down: pelvis ${standing.toFixed(2)} m standing, under ${(pure.KICK_MEASURED.fall.pelvisBelow * stature).toFixed(2)} m ${(low / 60).toFixed(3)} s into the fall; falls ${play.fight.kicks.falls}, trips ${play.fight.kicks.trips}`)
    expect(play.fight.kicks.falls).toBe(1)
    expect(low / 60).toBeLessThanOrEqual(pure.KICK_MEASURED.fall.within + 0.05)
    // down, then up again: standing where the getting up left it
    const phases = new Set<string>()
    const up = frames(900, () => {
      const down = play.npcOf(id)!.kick.down
      if (down) phases.add(down)
      return down === null
    })
    console.log(`kicks: ${id} lay and got up ${(up / 60).toFixed(2)} s later, through ${[...phases].join(', ')}; pelvis ${pelvisOf(id).toFixed(2)} m`)
    expect(up).toBeLessThan(900)
    expect([...phases]).toEqual(expect.arrayContaining(['lie', 'rise']))
    frames(30)
    expect(pelvisOf(id)).toBeGreaterThan(0.85 * standing)
  }, 300000)

  it('a sweep only trips a body whose weight is off the swept foot or that is lucky', async () => {
    const { play, frames, settle, standAt } = open()
    play.enter()
    await settle()
    const id = 'elder_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    await settle()
    frames(30)
    standAt(id, 0.8, 0.3)
    frames(10)
    play.setKickRoll(() => 0.01)
    expect(play.kick('sweep')).toBe(true)
    frames(40)
    expect(play.fight.kicks.trips).toBe(1)
    expect(play.fight.kicks.falls).toBe(0)
    expect(play.npcOf(id)!.kick.down).toBeNull()
    expect(play.npcOf(id)!.kick.kicked?.startsWith('foot')).toBe(true)
  }, 300000)

  it('a fighter kicks the player too: from where its punches do not reach, the kick lands on the player\'s trunk or ribs', async () => {
    const { play, frames, settle, standAt, avatar, guard, room, forwardY } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    await settle()
    frames(60)
    // in the first person: the kick to the trunk jolts the view
    room.setCameraMode('first')
    frames(60)
    // past its punching range and a step in, inside its kick's
    const at = play.strikeReach('jab') + 0.35
    standAt(id, at)
    guard(true)
    frames(30)
    guard(false)
    let shortBy = 0
    let level = 0
    const kicked = frames(900, () => {
      standAt(id, at)
      level = forwardY()
      if (play.npcOf(id)!.kick.kicking) shortBy = play.npcOf(id)!.kick.shortBy
      // the player in guard (a blow thrown keeps it): throws a jab in the air now and then
      if (avatar().fight.state === 'off') play.act('jab')
      return play.npcOf(id)!.kick.last !== null
    })
    let lowest = 0
    frames(10, () => void (lowest = Math.min(lowest, forwardY() - level)))
    const last = play.npcOf(id)!.kick.last
    console.log(`kicks: the view jolted ${((Math.asin(Math.min(1, -lowest)) * 180) / Math.PI).toFixed(2)} degrees down`)
    console.log(`kicks: ${id} kicked the player from ${at.toFixed(2)} m after ${(kicked / 60).toFixed(2)} s: ${last?.id} to the ${last?.target}, ${last?.outcome}, foot ${((last?.off ?? NaN) * 100).toFixed(1)} cm off (short by ${(shortBy * 100).toFixed(1)} cm); the player hurt at ${avatar().hurt?.place ?? 'none'}`)
    expect(kicked).toBeLessThan(900)
    expect(play.fight.kicks.atPlayer).toBeGreaterThanOrEqual(1)
    expect(last?.outcome).toBe('landed')
    expect(['trunk', 'ribsL', 'ribsR']).toContain(room.playerHits.last?.place)
    if (last?.target === 'trunk') expect(lowest).toBeLessThan(-0.04)
  }, 300000)
})
