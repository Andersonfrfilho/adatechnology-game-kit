import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/avatar/mannequin-avatar'
import { MANNEQUIN_AREA_ID, clearMannequinSkeletons, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

/**
 * No life left puts a body down (an elder stood 50 s on a loaded page): the knockout waits for the fall's own clips only, never for its one-leg rises, which may come by the rise or
 * not at all. Here they never come.
 */

const ID = 'elder_m'
/** Seconds from the fall's own clips being there to the body being down, at most. */
const LATE = 0.3

/** A coordinator that keeps every one-leg rise asked once `held` is on, and leaves the rest to the area's own fallback. */
const withheld = { held: false }
const workers = {
  run: (_kind: unknown, input: unknown): Promise<never> => (withheld.held && /_tired_/.test((input as { clip?: string }).clip ?? '') ? new Promise<never>(() => undefined) : Promise.reject(new Error('no worker'))),
}

/** The room in the play mode; `fresh`: on skeletons with no key solved, the rises kept from the start (the player's are asked as it enters). */
const open = async (fresh = false) => {
  withheld.held = fresh
  if (fresh) clearMannequinSkeletons()
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false, workers: workers as never })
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
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) room.update(1 / 60)
  }
  play.enter()
  frames(40)
  if (!fresh) {
    const ready = play.ready()
    frames(1)
    await ready
    withheld.held = true
  }
  /** Frames until `done`, the solves running between them; how many, and the frame `clips` first held. */
  const until = async (done: () => boolean, clips: () => boolean): Promise<{ frames: number; readyAt: number }> => {
    let readyAt = -1
    for (let i = 1; i <= 20_000; i++) {
      frames(1)
      if (readyAt < 0 && clips()) readyAt = i
      if (done()) return { frames: i, readyAt }
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    throw new Error('never')
  }
  return { room, play, frames, until, avatar: () => room.avatar as unknown as MannequinAvatar }
}

describe('a knockout with its one-leg rises never there', () => {
  beforeAll(warmPlay, WARM_PLAY_MS)

  it('a body falls as soon as the fall has its own clips, strikes and walks no more meanwhile, and gets up firm', async () => {
    const { room, play, frames, until } = await open()
    expect(play.cast(ID, 'untrained')).toBe(true)
    const body = () => play.others.find((other) => other.id === ID && !other.pair)!
    const { skeleton } = play.npcOf(ID)!
    const down = (): boolean => play.npcOf(ID)!.kick.down !== null
    const out = (): boolean => play.fightVitals(ID)!.state.knockedOut
    // jabs until one lands: the life left is next to none
    let tried = 0
    await until(
      () => {
        if (!out() && tried++ % 60 === 0) {
          play.fightVitals(ID)!.state.health = 0.1
          room.look([body().x + Math.sin(body().yaw) * 0.35, 1.6, body().z + Math.cos(body().yaw) * 0.35], [body().x, 1.05, body().z])
          play.act('jab')
        }
        if (!out() && tried > 1200) throw new Error(`no knockout: ${play.fight.landed} landed`)
        return out()
      },
      () => false,
    )
    const stood = { x: body().x, z: body().z }
    const blow = play.npcOf(ID)!.lastBlow
    const fell = await until(
      () => {
        if (!down()) {
          expect(play.npcOf(ID)!.striking).toBeNull()
          expect(Math.hypot(body().x - stood.x, body().z - stood.z)).toBeLessThan(0.02)
        }
        return down()
      },
      () => pure.fallReady(skeleton, 'knockout'),
    )
    expect(fell.readyAt < 0 ? 0 : (fell.frames - fell.readyAt) / 60).toBeLessThanOrEqual(LATE)
    expect(play.npcOf(ID)!.lastBlow).toBe(blow)
    expect(pure.fallReady(skeleton, 'knockout', undefined, pure.handednessOfLead(play.npcOf(ID)!.leadSide))).toBe(false)
    const firm = play.firmRises
    for (let i = 0; i < 3600 && down(); i++) frames(1)
    expect(down()).toBe(false)
    expect(play.firmRises).toBe(firm + 1)
  }, 600_000)

  it('the player falls as soon as the fall has its own clips', async () => {
    const { play, until, avatar } = await open(true)
    const request = { cause: 'knockout', direction: [0, -1] } as const
    let fallen = false
    const fell = await until(
      () => (fallen ||= play.fallPlayer(request)),
      () => pure.fallReady(avatar().skeleton, 'knockout'),
    )
    expect((fell.frames - fell.readyAt) / 60).toBeLessThanOrEqual(LATE)
    expect(pure.fallReady(avatar().skeleton, 'knockout', undefined, 'right')).toBe(false)
  }, 600_000)
})
