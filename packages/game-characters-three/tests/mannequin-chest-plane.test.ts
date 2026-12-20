import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The arms of the player's own blows with the other body beside or behind it (owner, 2026-12-20: running and shoving with an NPC at its side, the hand chased it and crossed back over the player's own
 * chest): the other body at 60, 90, 135 and 180 degrees of where the player faces, the shove and the jab thrown, the wrist and the knuckles of both hands stay `STRIKE_AHEAD` ahead of the plane of
 * the shoulders every frame, and from 60 degrees on the trunk turns toward the body a little before the blow.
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
  return { room, dom, play, frames, settle, bodyOf, standAt, avatar, guard, shownAngle, pelvisOf, forwardY }
}

const BEARINGS = [60, 90, 135, 180] as const

describe('the arms of the player\'s blows with the other body at its side or behind', () => {
  it.each(BEARINGS.flatMap((bearing) => ['shove', 'jab'].map((blow) => [bearing, blow] as const)))('the other body at %i degrees, a %s: the hands stay ahead of the chest', async (bearing, blow) => {
    const { room, play, frames, settle, bodyOf, avatar } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    frames(30)
    const body = bodyOf(id)
    const d = 0.8
    const at = body.yaw + 1.2
    const px = body.x + Math.sin(at) * d
    const pz = body.z + Math.cos(at) * d
    // the player faces so that the body is `bearing` degrees to its left
    const facing = Math.atan2(body.x - px, body.z - pz) - (bearing * Math.PI) / 180
    room.look([px, 1.6, pz], [px + Math.sin(facing) * 2, 1.6, pz + Math.cos(facing) * 2])
    frames(30)
    const skeleton = avatar().skeleton
    const posed = avatar().drawn
    const lEnd = skeleton.index.get('shoulderL')! * 3
    const rEnd = skeleton.index.get('shoulderR')! * 3
    let worst = Infinity
    const read = (): void => {
      const p = posed.position
      const lx = p[lEnd]! - p[rEnd]!
      const lz = p[lEnd + 2]! - p[rEnd + 2]!
      const length = Math.hypot(lx, lz)
      for (const side of ['L', 'R'] as const) {
        const shoulder = skeleton.index.get(`shoulder${side}`)! * 3
        for (const joint of [`wrist${side}`, `middleMCP${side}`]) {
          const k = skeleton.index.get(joint)! * 3
          const ahead = (p[k]! - p[shoulder]!) * (-lz / length) + (p[k + 2]! - p[shoulder + 2]!) * (lx / length)
          worst = Math.min(worst, ahead)
        }
      }
    }
    if (blow === 'shove') expect(play.shove({ impulse: 1 })).toBe(true)
    else expect(play.act('jab')).toBe(true)
    frames(90, read)
    console.log(`chest: ${blow} with the body at ${bearing} degrees: the hands stay ${(worst * 100).toFixed(1)} cm ahead of the shoulders' plane at the least`)
    expect(worst).toBeGreaterThan(pure.STRIKE_AHEAD - 0.01)
  }, 120000)
})
