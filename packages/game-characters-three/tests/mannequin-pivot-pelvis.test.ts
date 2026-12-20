import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The first pivot of a body into the fighter's stance (owner, 2026-12-20: the pelvis fell on the first entry of the turn, the legs mixing from the rest's to the stance's in a few frames): its pelvis
 * does not move more than 2 cm from one frame to the next, struck from the side (90 degrees) and from behind (150), the body's first turn.
 */
const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

describe('the legs of a body that pivots into the fighter\'s stance', () => {
  const open = () => {
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
    let before: RoomAvatar | null = null
    const module = createMannequinTestModule({
      child: CHILD_PRESET,
      playerAvatar: {
        set: (avatar) => {
          before ??= room.avatar
          room.setAvatar(avatar as unknown as RoomAvatar)
        },
        clear: () => room.setAvatar(before),
      },
    })
    expect(room.loadModule(module as never).problems).toEqual([])
    room.openArea(MANNEQUIN_AREA_ID)
    const play = module.play!
    const frames = (count: number, each?: (frame: number) => void): void => {
      for (let i = 0; i < count; i++) {
        each?.(i)
        room.update(1 / 60)
      }
    }
    const settle = async (): Promise<void> => {
      frames(40)
      const ready = play.ready()
      frames(1)
      await ready
    }
    const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
    /** Puts the player `distance` metres from the body, `bearing` radians to the left of the body's front (its yaw now), looking at it. */
    const standAt = (id: string, distance: number, bearing: number): void => {
      const body = bodyOf(id)
      const a = body.yaw + bearing
      room.look([body.x + Math.sin(a) * distance, 1.6, body.z + Math.cos(a) * distance], [body.x, 1.4, body.z])
    }
    /** The player squares up to the body: a jab thrown in the air out of its reach (the player then holds the guard, `GUARD_HOLD`), then `distance` metres in front of it, a second on. */
    const squareUp = (id: string, distance: number): void => {
      standAt(id, 3.2, 0)
      frames(2)
      expect(play.act('jab')).toBe(true)
      frames(45)
      standAt(id, distance, 0)
      frames(60)
      expect(play.fight.state).not.toBe('off')
    }
    return { room, play, frames, settle, bodyOf, standAt, squareUp }
  }

  it.each([90, 150])('struck from %i degrees, the pelvis moves 2 cm a frame at most through its first pivot', async (bearing) => {
    const { play, frames, settle, standAt } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    standAt(id, 3.2, 0)
    frames(60)
    const state = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(state.skeleton)
    const pelvis = state.skeleton.index.get('pelvis')!
    const heightOf = (): number => {
      pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
      return posed.position[pelvis * 3 + 1]!
    }
    standAt(id, 1.0, (bearing * Math.PI) / 180)
    frames(40)
    let last = heightOf()
    expect(play.act('jab')).toBe(true)
    let worst = 0
    let total = 0
    const start = last
    frames(120, () => {
      const now = heightOf()
      worst = Math.max(worst, Math.abs(now - last))
      total = Math.min(total, now - start)
      last = now
    })
    console.log(`pivot: struck from ${bearing}: the pelvis moved ${(worst * 100).toFixed(2)} cm a frame at most, ${(total * 100).toFixed(1)} cm lower in the end`)
    expect(worst).toBeLessThanOrEqual(0.02)
  }, 300000)
})
