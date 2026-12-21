import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The player bumping the bodies about of the room (owner, 2026-12-21: "somente na multidão que o esbarrão funciona; na sala normal, quando abre, não"): walking or running into a body standing about,
 * from its front or into its back, is the street's bump (`pure.bumpOf` through `mannequin-room-bump.ts`): the player and the body each answer (a jolt of the trunk, a stumble or a fall), and a run
 * into its back can put it down. Before, the room stopped the player at the body like a wall and nothing moved.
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
      shoved: (shove) => room.shovePlayer(shove),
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
  return { room, play, frames, settle, bodyOf }
}

const press = (type: 'keydown' | 'keyup', code: string): void => {
  window.dispatchEvent(new KeyboardEvent(type, { code }))
}

/** The player `at` metres in front of (`front`) or behind (`back`) the body `id`, looking at it, then walking (or running) into it until a bump or `frames` frames; what each did. */
const runInto = async (side: 'front' | 'back', run: boolean, warm = false) => {
  const { room, play, frames, settle, bodyOf } = open()
  play.enter()
  await settle()
  room.setCameraMode('third')
  const id = 'tall_m'
  const body = { ...bodyOf(id) }
  const sign = side === 'front' ? 1 : -1
  const at = 3
  if (warm) {
    // a first bump (walking into its front: a jolt, no guard raised) asks its fall's clips (`bumpNpc`, as a shove does); they are solved off the frame before the run
    room.look([body.x + Math.sin(body.yaw) * 1.5, 1.6, body.z + Math.cos(body.yaw) * 1.5], [body.x, 1.6, body.z])
    frames(10)
    press('keydown', 'KeyW')
    frames(90)
    press('keyup', 'KeyW')
    const ready = (): boolean => pure.fallReady(play.npcOf(id)!.skeleton, 'bump')
    for (let i = 0; i < 400 && !ready(); i++) {
      frames(5)
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    expect(ready()).toBe(true)
    frames(240)
    Object.assign(body, bodyOf(id))
  }
  room.look([body.x + Math.sin(body.yaw) * at * sign, 1.6, body.z + Math.cos(body.yaw) * at * sign], [body.x, 1.6, body.z])
  frames(10)
  const before = play.roomBumps.length
  if (run) press('keydown', 'ShiftLeft')
  press('keydown', 'KeyW')
  let bodyReacted = false
  let playerReacted = false
  let bodyDown = false
  frames(150, () => {
    const shoved = play.shovedOf(id)
    if (shoved) bodyReacted = true
    if (play.npcOf(id)?.kick.down) bodyDown = bodyReacted = true
    if (play.playerJolt || play.playerStumble || play.playerDown) playerReacted = true
  })
  press('keyup', 'KeyW')
  if (run) press('keyup', 'ShiftLeft')
  frames(120, () => {
    if (play.shovedOf(id)) bodyReacted = true
    if (play.npcOf(id)?.kick.down) bodyDown = bodyReacted = true
    if (play.playerJolt || play.playerStumble || play.playerDown) playerReacted = true
  })
  const bumps = play.roomBumps.slice(before).filter((bump) => bump.id === id)
  console.log(`room-bump: ${run ? 'running' : 'walking'} into the ${side} of ${id}: ${bumps.map((b) => `player ${b.player}, body ${b.body} (closing ${b.closing.toFixed(2)} m/s)`).join('; ') || 'no bump'}; the body reacted ${bodyReacted} (down ${bodyDown}), the player ${playerReacted}`)
  return { bumps, bodyReacted, playerReacted, bodyDown }
}

describe('the player bumps the bodies about of the room', () => {
  for (const side of ['front', 'back'] as const) {
    for (const run of [false, true]) {
      it(`${run ? 'running' : 'walking'} into a body's ${side}: a bump, and the body or the player answers it`, async () => {
        const { bumps, bodyReacted, playerReacted } = await runInto(side, run)
        expect(bumps.length).toBeGreaterThan(0)
        expect(bumps[0]!.body !== 'none' || (bumps[0]!.player !== null && bumps[0]!.player !== 'none')).toBe(true)
        expect(bodyReacted || playerReacted).toBe(true)
      }, 300000)
    }
  }

  it('running into a body\'s back puts it down (its fall played, not a stumble)', async () => {
    const { bumps, bodyDown } = await runInto('back', true, true)
    expect(bumps.length).toBeGreaterThan(0)
    expect(bumps[0]!.body).toBe('fall')
    expect(bodyDown).toBe(true)
  }, 300000)
})
