import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import type { ModuleHost } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The player bumping the bodies about of the room (owner, 2026-12-21: "somente na multidão que o esbarrão funciona; na sala normal, quando abre, não"): walking or running into a body standing about,
 * from its front or into its back, is the street's bump (`pure.bumpOf` through `mannequin-room-bump.ts`, the contacts read by game-crowd's `contact.ts`): the player and the body each answer (a jolt
 * of the trunk, a stumble or a fall), and a run into its back can put it down. Before, the room stopped the player at the body like a wall and nothing moved. A body busy with a blow, down or
 * getting up takes no bump (nor does the player from it); a pair still touching does not bump twice; a player put against a body (the room's `look`) bumps nothing.
 */

/** The room stops the player this near a body's place (`SEPARATION` of the play mode), less a centimetre. */
const STOPS_AT = 0.5 - 0.01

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
      shoved: (shove) => room.shovePlayer(shove),
    },
  })
  // the host the room lends the module (its `holdPlayer`: a seat, a vehicle)
  let lent: ModuleHost | null = null
  const attach = module.attach!.bind(module)
  Object.assign(module, {
    attach: (host: ModuleHost) => {
      lent = host
      return attach(host)
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const host = (): ModuleHost => lent!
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
  const bodyOf = (id: string, pair = false) => ({ ...play.others.find((other) => other.id === id && other.pair === pair)! })
  /** The player `at` metres from the body, in front of it (`front`) or behind it, looking at it. */
  const lookAt = (body: { x: number; z: number; yaw: number }, side: 'front' | 'back', at: number): void => {
    const sign = side === 'front' ? 1 : -1
    room.look([body.x + Math.sin(body.yaw) * at * sign, 1.6, body.z + Math.cos(body.yaw) * at * sign], [body.x, 1.6, body.z])
  }
  /** The bumps with `key` since `from` (an index of `roomBumps`). */
  const bumpsOf = (key: string, from: number) => play.roomBumps.slice(from).filter((bump) => bump.id === key)
  /** The nearest the player came to the body `id` on its feet over `count` frames, each frame given to `each` (one put down by the bump stops nobody: the player goes on over it). */
  const nearest = (id: string, pair: boolean, count: number, each?: () => void): number => {
    let least = Infinity
    frames(count, () => {
      const [x, , z] = room.playerPosition
      const body = bodyOf(id, pair)
      if (pair || !play.npcOf(id)?.kick.down) least = Math.min(least, Math.hypot(x - body.x, z - body.z))
      each?.()
    })
    return least
  }
  return { room, play, frames, settle, bodyOf, lookAt, bumpsOf, nearest, host }
}

const press = (type: 'keydown' | 'keyup', code: string): void => {
  window.dispatchEvent(new KeyboardEvent(type, { code }))
}

type Opened = ReturnType<typeof open>

/** Waits until body `id`'s bump fall clips are solved (asked by its first bump, as a shove asks them). */
const fallClipsOf = async ({ play, frames }: Opened, id: string): Promise<void> => {
  // the clips of its own hand: a body rises with its strong knee first (`fallClipIdsOf`)
  const ready = (): boolean => pure.fallReady(play.npcOf(id)!.skeleton, 'bump', undefined, pure.handednessOfLead(play.npcOf(id)!.leadSide))
  for (let i = 0; i < 400 && !ready(); i++) {
    frames(5)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  expect(ready()).toBe(true)
}

/** The player 3 m in front of or behind the body `id`, walking (or running) into it for 2.5 s and then standing 2 s; what each did and how near the player came. */
const runInto = async (opened: Opened, id: string, side: 'front' | 'back', run: boolean) => {
  const { play, frames, bodyOf, lookAt, bumpsOf, nearest } = opened
  lookAt(bodyOf(id), side, 3)
  frames(10)
  const before = play.roomBumps.length
  if (run) press('keydown', 'ShiftLeft')
  press('keydown', 'KeyW')
  let bodyReacted = false
  let playerReacted = false
  let bodyDown = false
  const seen = (): void => {
    if (play.shovedOf(id)) bodyReacted = true
    if (play.npcOf(id)?.kick.down) bodyDown = bodyReacted = true
    if (play.playerJolt || play.playerStumble || play.playerDown) playerReacted = true
  }
  const least = nearest(id, false, 150, seen)
  press('keyup', 'KeyW')
  if (run) press('keyup', 'ShiftLeft')
  frames(120, seen)
  const bumps = bumpsOf(id, before)
  console.log(`room-bump: ${run ? 'running' : 'walking'} into the ${side} of ${id}: ${bumps.map((b) => `player ${b.player}, body ${b.body} (closing ${b.closing.toFixed(2)} m/s)`).join('; ') || 'no bump'}; the body reacted ${bodyReacted} (down ${bodyDown}), the player ${playerReacted}; the player came to ${(least * 100).toFixed(1)} cm`)
  return { bumps, bodyReacted, playerReacted, bodyDown, least }
}

const entered = async (): Promise<Opened> => {
  const opened = open()
  opened.play.enter()
  await opened.settle()
  opened.room.setCameraMode('third')
  return opened
}

describe('the player bumps the bodies about of the room', () => {
  for (const side of ['front', 'back'] as const) {
    for (const run of [false, true]) {
      it(`${run ? 'running' : 'walking'} into a body's ${side}: a bump both answer, and the room still stops the player at the body`, async () => {
        const { bumps, bodyReacted, playerReacted, least } = await runInto(await entered(), 'tall_m', side, run)
        // one bump at the contact (a body that stepped away and is walked into again past the cooldown is a new one)
        expect(bumps.length).toBeGreaterThanOrEqual(1)
        const [bump] = bumps
        expect(bump!.body !== 'none' || (bump!.player !== null && bump!.player !== 'none')).toBe(true)
        if (bump!.body !== 'none') expect(bodyReacted).toBe(true)
        if (bump!.player !== null && bump!.player !== 'none') expect(playerReacted).toBe(true)
        expect(least).toBeGreaterThanOrEqual(STOPS_AT)
      }, 300000)
    }
  }

  it('running into a body\'s back puts it down (its fall played, not a stumble); down and getting up it takes no bump', async () => {
    const opened = await entered()
    const { play, frames, bodyOf, lookAt, bumpsOf } = opened
    const id = 'tall_m'
    // a first bump (walking into its front: a jolt, no guard raised) asks its fall's clips; they are solved off the frame before the run
    lookAt(bodyOf(id), 'front', 1.5)
    frames(10)
    press('keydown', 'KeyW')
    frames(90)
    press('keyup', 'KeyW')
    // away from it (the pair's cooldown is counted from its last touch) while the clips are solved
    lookAt(bodyOf(id), 'front', 2)
    await fallClipsOf(opened, id)
    frames(240)
    // running into its back, the keys let go at the contact
    lookAt(bodyOf(id), 'back', 3)
    frames(10)
    const at = play.roomBumps.length
    press('keydown', 'ShiftLeft')
    press('keydown', 'KeyW')
    frames(150, () => bumpsOf(id, at).length > 0)
    press('keyup', 'KeyW')
    press('keyup', 'ShiftLeft')
    const bumps = bumpsOf(id, at)
    let down = false
    frames(30, () => void (down ||= play.npcOf(id)?.kick.down !== null))
    console.log(`room-bump: running into the back of ${id}: ${JSON.stringify(bumps)}, down ${down}`)
    expect(bumps.length).toBe(1)
    expect(bumps[0]!.body).toBe('fall')
    expect(down).toBe(true)
    // while it lies and gets up, walking into it again bumps nothing
    const before = play.roomBumps.length
    let downFrames = 0
    for (let k = 0; k < 4 && play.npcOf(id)?.kick.down; k++) {
      lookAt(bodyOf(id), 'front', 1.2)
      frames(5)
      press('keydown', 'KeyW')
      frames(40, () => void (play.npcOf(id)?.kick.down && downFrames++))
      press('keyup', 'KeyW')
    }
    console.log(`room-bump: walked into ${id} down for ${downFrames} frames: ${bumpsOf(id, before).length} bumps`)
    expect(downFrames).toBeGreaterThan(20)
    expect(bumpsOf(id, before)).toEqual([])
  }, 300000)

  it('a pair still touching does not bump again within the cooldown', async () => {
    const { play, frames, bodyOf, lookAt, bumpsOf } = await entered()
    const id = 'tall_m'
    lookAt(bodyOf(id), 'front', 1.5)
    frames(10)
    const before = play.roomBumps.length
    press('keydown', 'KeyW')
    frames(70, () => bumpsOf(id, before).length > 0)
    press('keyup', 'KeyW')
    expect(bumpsOf(id, before).length).toBe(1)
    // a step back and into it again, under 1.5 s from the last touch
    press('keydown', 'KeyS')
    frames(12)
    press('keyup', 'KeyS')
    press('keydown', 'KeyW')
    frames(30)
    press('keyup', 'KeyW')
    console.log(`room-bump: a second touch within the cooldown: ${bumpsOf(id, before).length} bumps`)
    expect(bumpsOf(id, before).length).toBe(1)
  }, 300000)

  /** The player carried toward body `id` by the room's `look`, `step` metres a frame from 2 m until it stands at the separation (3 m/s at 0.05). */
  const carry = (opened: Opened, id: string, step: number): void => {
    const body = opened.bodyOf(id)
    for (let at = 2; at > 0.5 - 1e-6; at -= step) {
      opened.lookAt(body, 'front', Math.max(0.5, at))
      opened.frames(1)
    }
    opened.frames(20)
  }

  it('a player put against a body (the room\'s look, a jump of its place) bumps nothing; carried there at 3 m/s it does', async () => {
    const opened = await entered()
    const { play, bodyOf, lookAt, bumpsOf, frames } = opened
    const id = 'elder_m'
    lookAt(bodyOf(id), 'front', 3)
    frames(10)
    const at = play.roomBumps.length
    const shrugs = play.roomShrugs
    lookAt(bodyOf(id), 'front', 0.5)
    frames(60)
    console.log(`room-bump: put against ${id}: ${bumpsOf(id, at).length} bumps, ${play.roomShrugs - shrugs} touches with nothing to play`)
    expect(bumpsOf(id, at)).toEqual([])
    expect(play.roomShrugs - shrugs).toBe(1)
    expect(play.shovedOf(id)).toBeNull()
    // the control: the same place reached at 3 m/s is a bump
    lookAt(bodyOf(id), 'front', 3)
    frames(120)
    carry(opened, id, 0.05)
    console.log(`room-bump: carried into ${id} at 3 m/s: ${JSON.stringify(bumpsOf(id, at))}`)
    expect(bumpsOf(id, at).length).toBe(1)
  }, 300000)

  it('the player held (a seat, a vehicle: the host\'s holdPlayer) bumps nothing; let go, the same move does', async () => {
    const opened = await entered()
    const { play, bumpsOf, host } = opened
    const id = 'tall_m'
    const at = play.roomBumps.length
    host().holdPlayer!(true)
    expect(host().playerHeld!()).toBe(true)
    carry(opened, id, 0.05)
    console.log(`room-bump: held, carried into ${id}: ${bumpsOf(id, at).length} bumps`)
    expect(bumpsOf(id, at)).toEqual([])
    host().holdPlayer!(false)
    opened.lookAt(opened.bodyOf(id), 'front', 3)
    opened.frames(120)
    carry(opened, id, 0.05)
    console.log(`room-bump: let go, carried into ${id}: ${bumpsOf(id, at).length} bumps`)
    expect(bumpsOf(id, at).length).toBe(1)
  }, 300000)

  it('a body in the middle of its own blow is not bumped: the blow goes on, and the player takes nothing from it', async () => {
    const { play, frames, bodyOf, lookAt, bumpsOf, room } = await entered()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    // square up (a jab in the air, the guard held) near her: she strikes first
    lookAt(bodyOf(id), 'front', 3.4)
    frames(2)
    expect(play.act('jab')).toBe(true)
    frames(40)
    lookAt(bodyOf(id), 'front', play.strikeReach('jab') - 0.1)
    frames(300, () => play.npcOf(id)!.striking !== null)
    const strike = play.npcOf(id)!.striking
    expect(strike).not.toBeNull()
    const before = play.roomBumps.length
    // walked into her while her blow plays
    press('keydown', 'KeyW')
    let kept = 0
    frames(20, () => void (play.npcOf(id)!.striking?.id === strike!.id && kept++))
    press('keyup', 'KeyW')
    const [x, , z] = room.playerPosition
    const body = bodyOf(id)
    console.log(`room-bump: walked into ${id} striking (${strike!.id}): the blow kept ${kept} frames, ${bumpsOf(id, before).length} bumps, ${(Math.hypot(x - body.x, z - body.z) * 100).toFixed(1)} cm apart`)
    expect(bumpsOf(id, before)).toEqual([])
    expect(kept).toBeGreaterThan(5)
    expect(play.playerJolt).toBeNull()
    expect(play.playerStumble).toBeNull()
  }, 300000)

  it('a shove right after a bump lands and plays (the jolt does not hold the body)', async () => {
    const { play, frames, bodyOf, lookAt, bumpsOf } = await entered()
    const id = 'tall_m'
    lookAt(bodyOf(id), 'front', 1.5)
    frames(10)
    const before = play.roomBumps.length
    press('keydown', 'KeyW')
    frames(70, () => bumpsOf(id, before).length > 0)
    press('keyup', 'KeyW')
    expect(bumpsOf(id, before).length).toBe(1)
    frames(3)
    const landed = play.shoves.landed
    expect(play.shove()).toBe(true)
    let kind: string | null = null
    frames(60, () => {
      const shoved = play.shovedOf(id)
      if (play.shoves.landed > landed && shoved && shoved.kind !== 'twist') kind = shoved.kind
      return kind !== null
    })
    console.log(`room-bump: shoved after the bump: landed ${play.shoves.landed - landed}, the body ${kind}`)
    expect(play.shoves.landed).toBe(landed + 1)
    expect(kind).not.toBeNull()
  }, 300000)

  it('walking into a body of the pair bumps it too (a jolt over its script)', async () => {
    const { play, frames, bodyOf, room, bumpsOf } = await entered()
    const id = 'strong_m'
    const before = play.roomBumps.length
    let bumped = false
    // follow it as it steps through its script: from 1.2 m, walking at it
    for (let k = 0; k < 6 && !bumped; k++) {
      const body = bodyOf(id, true)
      const [px, , pz] = room.playerPosition
      const dx = px - body.x
      const dz = pz - body.z
      const d = Math.hypot(dx, dz) || 1
      room.look([body.x + (dx / d) * 1.2, 1.6, body.z + (dz / d) * 1.2], [body.x, 1.6, body.z])
      frames(5)
      press('keydown', 'KeyW')
      frames(60, () => (bumped = bumpsOf(`pair:${id}`, before).length > 0))
      press('keyup', 'KeyW')
    }
    console.log(`room-bump: into the pair's ${id}: ${JSON.stringify(bumpsOf(`pair:${id}`, before))}`)
    expect(bumped).toBe(true)
  }, 300000)
})
