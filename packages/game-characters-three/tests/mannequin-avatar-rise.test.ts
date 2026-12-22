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
 * The player gets up where its body lies (owner, 2026-12-21: after getting up the body slid back about 20 cm in 0.2 s to where it fell): the getting up's clip carries the pelvis about 0.2 m from the
 * room's player, and the standing pose came in at the player's place. Now the room walks the player where the body rose (`MannequinPlayerSlot.rose`) and the body is drawn there meanwhile
 * (`avatar-rise.ts`): the drawn pelvis, frame after frame around the end of the getting up and a second after it, never slides back.
 */

const open = (walks: boolean) => {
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
      // as the page wires it (`examples/characters-test-area`): down, the room lays the first-person view on the floor and raises it as the body gets up
      knocked: (knock) => room.knockOutPlayer(knock),
      ...(walks ? { rose: (to: readonly [number, number]) => room.walk([to[0], 0, to[1]], 0.25) } : {}),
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
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  return { room, play, frames, settle, avatar }
}

const entered = async (mode: 'first' | 'third', walks: boolean) => {
  const opened = open(walks)
  opened.play.enter()
  await opened.settle()
  opened.room.setCameraMode(mode)
  opened.room.look([0, 1.6, 6], [0, 1.6, 0])
  opened.frames(30)
  return opened
}

describe('the player gets up where its body lies', () => {
  /** Felled by a run into a walker (`pushPlayer`), then frames until a second after it is up: the most the drawn pelvis moved in a frame around the end (cm), and how far it is a second later from where it rose. */
  const fellAndRise = async (mode: 'first' | 'third', walks: boolean) => {
    const { play, frames, avatar, room } = await entered(mode, walks)
    // a step off the scripted view (`TestRoom.look` holds the camera there until the player moves): from here the first-person camera is the body's eyes, as in play
    const at = room.playerPosition
    room.walk([at[0], 0, at[2] - 0.02], 0)
    frames(20)
    const yaw = Math.PI
    const bump = pure.bumpOf(
      { place: [0, 0], velocity: [Math.sin(yaw) * 4.5, Math.cos(yaw) * 4.5], yaw, mass: avatar().skeleton.measures.mass },
      { place: [0.1, -0.5], velocity: [0, 1.4], yaw: 0, mass: 75 },
    )
    const r = bump.a
    const length = Math.hypot(r.kick[0], r.kick[1])
    expect(play.pushPlayer({ away: [r.kick[0] / length, r.kick[1] / length], energy: r.request.energy, cause: 'bump', spin: r.request.spin, balance: r.request.balance, give: r.request.give })).toBe('fall')
    const pelvisAt = (): readonly [number, number] => {
      const me = avatar()
      const i = me.skeleton.index.get('pelvis')! * 3
      const p = me.drawn.position
      const c = Math.cos(me.root.rotation.y)
      const s = Math.sin(me.root.rotation.y)
      return [me.root.position.x + p[i]! * c + p[i + 2]! * s, me.root.position.z - p[i]! * s + p[i + 2]! * c]
    }
    const steps: number[] = []
    /** The view (the camera) each frame, x y z: in the first person the player's eye. */
    const views: (readonly [number, number, number])[] = []
    let last: readonly [number, number] | null = null
    let wasDown = false
    let ended = -1
    let rose: readonly [number, number] | null = null
    let after: readonly [number, number] | null = null
    for (let f = 0; f < 60 * 14; f++) {
      frames(1)
      const p = pelvisAt()
      steps.push(last ? Math.hypot(p[0] - last[0], p[1] - last[1]) * 100 : 0)
      views.push([room.camera.position.x, room.camera.position.y, room.camera.position.z])
      last = p
      if (play.playerDown !== null) wasDown = true
      else if (wasDown && ended < 0) {
        ended = f
        rose = p
      }
      if (ended >= 0 && f === ended + 60) after = p
      if (after) break
    }
    let atEnd = 0
    for (let f = Math.max(0, ended - 10); f < steps.length; f++) atEnd = Math.max(atEnd, steps[f]!)
    // the view along the floor and up, the most a frame from a second before it is up to a second after (cm)
    let viewAcross = 0
    let viewUp = 0
    for (let f = Math.max(1, ended - 60); f < views.length; f++) {
      viewAcross = Math.max(viewAcross, Math.hypot(views[f]![0] - views[f - 1]![0], views[f]![2] - views[f - 1]![2]) * 100)
      viewUp = Math.max(viewUp, Math.abs(views[f]![1] - views[f - 1]![1]) * 100)
    }
    const drift = rose && after ? Math.hypot(after[0] - rose[0], after[1] - rose[1]) * 100 : Infinity
    const player = room.playerPosition
    const off = after ? Math.hypot(player[0] - after[0], player[2] - after[1]) * 100 : Infinity
    return { wasDown, ended, atEnd, drift, off, viewAcross, viewUp }
  }

  for (const mode of ['third', 'first'] as const) {
    it(`the drawn pelvis does not slide back at the end of the getting up (${mode} person); the player is walked where the body rose`, async () => {
      const seen = await fellAndRise(mode, true)
      console.log(`avatar-rise (${mode}): up at frame ${seen.ended}, around the end at most ${seen.atEnd.toFixed(2)} cm a frame, a second later ${seen.drift.toFixed(2)} cm from where it rose, the player ${seen.off.toFixed(2)} cm from the pelvis; the view at most ${seen.viewAcross.toFixed(2)} cm a frame along the floor, ${seen.viewUp.toFixed(2)} cm up`)
      expect(seen.wasDown).toBe(true)
      expect(seen.ended).toBeGreaterThan(0)
      expect(seen.atEnd).toBeLessThan(2)
      expect(seen.drift).toBeLessThan(2)
      expect(seen.off).toBeLessThan(5)
      // the player walked where the body rose moves the view no more than a few centimetres a frame (first person: no jolt)
      if (mode === 'first') expect(seen.viewAcross).toBeLessThan(3)
    }, 300_000)
  }
})
