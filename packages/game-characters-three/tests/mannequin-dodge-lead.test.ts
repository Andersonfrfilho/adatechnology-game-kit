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
 * The dodge starts with the blow's set-up (owner, 2026-12-20: "a esquiva lateral começa na preparação do golpe, não no impacto"): the body reads the blow as it is thrown (`defence-read`) and the head
 * is off the line before the contact, not taken off it by it. The head's place in the body's own frame, from the pose its track plays, is read every frame from the jab's start.
 */
const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

describe('the dodge of a fighter', () => {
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

  it('starts at the blow\'s set-up: the head is off the line before the contact, all the way off it at the contact', async () => {
    const { room, play, frames, settle, standAt, squareUp } = open()
    play.enter()
    await settle()
    const id = 'average_f'
    expect(play.npcOf(id)!.temperament).toBe('fighter')
    const distance = play.strikeReach('jab') - 0.1
    standAt(id, distance, 0)
    frames(60)
    squareUp(id, distance)
    frames(120)
    const state = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(state.skeleton)
    const head = state.skeleton.index.get('head')!
    const headOf = (): [number, number, number] => {
      pure.poseSkeleton(state.skeleton, play.shownPoseOf(id)!, posed)
      return [posed.position[head * 3]!, posed.position[head * 3 + 2]!, posed.position[head * 3 + 1]!]
    }
    const rest = headOf()
    const dodged = play.fight.dodged
    const hits = play.fight.hits
    expect(play.act('jab')).toBe(true)
    // the player faces the body: the player's left hand is on the body's right (-x); the outside of that fist is further right
    const hand = (room.avatar as unknown as MannequinAvatar).fight.fistOf('jab')!.hand
    const outward = hand === 'L' ? -1 : 1
    let onset = -1
    let contact = -1
    let atContact = 0
    let early = 0
    let peak = 0
    frames(120, (frame) => {
      const at = headOf()
      // sideways in the body's own frame (+x its left), counted toward the outside of the fist: positive when the head goes off the line away from the hand, negative when it goes into it
      const off = (at[0] - rest[0]) * outward
      peak = Math.max(peak, off)
      if (onset < 0 && off > 0.02) onset = frame / 60
      if (contact < 0 && play.fight.hits > hits) {
        contact = frame / 60
        atContact = off
      }
      // a third of the way to the contact (0.15 s read, then the slip begins)
      if (contact < 0 && frame === 24) early = off
    })
    console.log(`dodge: onset ${onset.toFixed(2)} s, contact ${contact.toFixed(2)} s, head off the line by ${(early * 100).toFixed(1)} cm at 0.4 s, ${(atContact * 100).toFixed(1)} cm at the contact, ${(peak * 100).toFixed(1)} cm at most, dodged ${play.fight.dodged - dodged}`)
    expect(play.fight.dodged - dodged).toBe(1)
    // it began with the set-up: the head is off the line by 2 cm well before the contact (not at it), and all the way off it at the contact
    expect(onset).toBeGreaterThanOrEqual(0)
    expect(contact - onset).toBeGreaterThan(0.12)
    expect(early).toBeGreaterThan(0.02)
    expect(atContact).toBeGreaterThan(0.08)
  }, 300000)
})
