import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { expect } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../../src/testing'
import { roomPhysics } from '../support/room-physics'
import { createClinchReader } from './clinch-bench'
import { CHILD_PRESET } from './mannequin-row'

/** The play mode in the room with the player put against a body about until it is grabbed. */
export const openPlayerClinch = async (mode: 'first' | 'third') => {
  const renderer = { domElement: document.createElement('canvas'), shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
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
      view: room.viewControl,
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
  room.setCameraMode(mode)
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const standAt = (id: string, at: number): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, 1.6, body.z])
    // (a step of its own: the view is the body's eyes again, no more the script's)
    room.viewControl.moveBy(1e-4, 0)
  }
  const button = (type: string, n: number): void => void renderer.domElement.dispatchEvent(new MouseEvent(type, { button: n, bubbles: true }))
  const clinching = (id: string): boolean => play.npcOf(id)!.clinching
  /** The player squares up and stays against `id` until it is grabbed. The body is spent: it has no hop left in it. */
  const untilHeld = (id: string): boolean => {
    standAt(id, 1.6)
    button('mousedown', 2)
    frames(30)
    for (let i = 0; i < 900 && !clinching(id); i++) {
      const vitals = play.fightVitals(id)!
      vitals.state.stamina = 0
      const { hopping, state } = play.npcOf(id)!
      if (!hopping && state !== 'striking' && Math.hypot(room.playerPosition[0] - bodyOf(id).x, room.playerPosition[2] - bodyOf(id).z) > 0.51) standAt(id, 0.5)
      frames(1)
    }
    return clinching(id)
  }
  const key = (code: string, type = 'keydown'): void => void globalThis.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
  const distance = (id: string): number => Math.hypot(room.playerPosition[0] - bodyOf(id).x, room.playerPosition[2] - bodyOf(id).z)
  const scene = room.scene as unknown as THREE.Scene
  const reader = (id: string) => createClinchReader([scene.getObjectByName(`play-${id}`)!, play.avatar!.root], [id, 'player'])
  /** Frames until it lets go, at most `most`. */
  const untilFree = (id: string, most = 300, each?: () => void): number => {
    let n = 0
    for (; n < most && clinching(id); n++) {
      frames(1)
      each?.()
    }
    return n
  }
  return { room, play, frames, bodyOf, clinching, untilHeld, untilFree, key, button, distance, reader }
}
