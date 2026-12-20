import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const SLOW = 400_000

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
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) room.update(1 / 60)
  }
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
  }
  const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
  return { room, play, frames, settle, press }
}

/**
 * Walks the player body with `keys` held and returns what the avatar reports, and how far each planted ankle slid.
 * A foot is planted while its ankle is within 4 mm of its rest height over the floor.
 */
const walkWith = async (keys: readonly string[], seconds = 3) => {
  const h = open()
  h.play.enter()
  await h.settle()
  // stand clear of the bodies, facing the open side
  const at = h.room.playerPosition
  h.room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] + 5])
  h.frames(2)
  const avatar = h.play.avatar!
  for (const key of keys) h.press('keydown', key)
  h.frames(40)
  const nodes = ['ankleL', 'ankleR'].map((id) => avatar.mannequin.nodes.get(id)!)
  const rest = 0.073 * avatar.root.scale.y
  const planted: (THREE.Vector3 | null)[][] = [[], []]
  const sides = new Set<string>()
  let weight = 0
  for (let f = 0; f < seconds * 60; f++) {
    h.frames(1)
    avatar.root.updateWorldMatrix(true, true)
    if (avatar.side) {
      sides.add(avatar.side.clip)
      weight = avatar.side.weight
    }
    nodes.forEach((node, i) => {
      const p = node.getWorldPosition(new THREE.Vector3())
      planted[i]!.push(p.y - avatar.root.position.y < rest + 0.004 ? p : null)
    })
  }
  const slides: number[] = []
  for (const feet of planted) {
    let first: THREE.Vector3 | null = null
    let worst = 0
    for (const p of [...feet, null]) {
      if (p === null) {
        if (first !== null && worst > 0) slides.push(worst)
        first = null
        worst = 0
      } else if (first === null) first = p
      else worst = Math.max(worst, p.distanceTo(first))
    }
  }
  const out = { clip: avatar.side?.clip ?? null, sides, weight, locomotion: avatar.locomotion.id, slide: Math.max(0, ...slides), plants: slides.length }
  for (const key of keys) h.press('keyup', key)
  h.frames(2)
  return out
}

describe('the player body goes sideways', () => {
  it('pure A plays the left side step alone, pure D the right one, W and S none', async () => {
    const a = await walkWith(['KeyA'])
    expect(a.clip).toBe('side_step')
    expect(a.weight).toBeGreaterThan(0.9)
    const d = await walkWith(['KeyD'])
    expect(d.clip).toBe('side_step_right')
    expect(d.weight).toBeGreaterThan(0.9)
    expect((await walkWith(['KeyW'])).clip).toBeNull()
    expect((await walkWith(['KeyS'])).clip).toBeNull()
  }, SLOW)

  it('Shift with A gallops sideways', async () => {
    const run = await walkWith(['KeyA', 'ShiftLeft'])
    expect(run.clip).toBe('side_run')
    expect(run.weight).toBeGreaterThan(0.9)
  }, SLOW)

  it('a diagonal blends the gait and the side step', async () => {
    const forward = await walkWith(['KeyW', 'KeyA'])
    expect(forward.clip).toBe('side_step')
    expect(forward.weight).toBeGreaterThan(0.2)
    expect(forward.weight).toBeLessThan(0.8)
    expect(forward.locomotion).toBe('walk')
    // backing away to the left plays the opposite-side clip, reversed
    const back = await walkWith(['KeyS', 'KeyA'])
    expect(back.clip).toBe('side_step_right')
    expect(back.weight).toBeGreaterThan(0.2)
    expect(back.weight).toBeLessThan(0.8)
  }, SLOW)

  // The forward walk measures about 1.8 cm by this ruler (the heel and the toe roll under the ankle), so 2 cm is the bar for the walks.
  // The gallop plays at twice its natural speed at the room's sideways run (the rate cap, held on the rate the sideways clip shows: 0.5 cm measured, 2026-12-20), the roll is faster: 3 cm there.
  // The backward walk is the old reversed walk (2.0 cm); the side clip never comes in under it (it did, 10 cm, while the travel's direction was normalized through its reversal).
  it.each([
    ['sideways', ['KeyA'], 0.02],
    ['diagonally', ['KeyW', 'KeyD'], 0.02],
    ['backwards', ['KeyS'], 0.025],
    ['sideways running', ['KeyA', 'ShiftLeft'], 0.03],
  ] as const)('no planted foot slides over its bar %s', async (_name, keys, bar) => {
    const run = await walkWith(keys)
    expect(run.plants).toBeGreaterThan(2)
    expect(run.slide).toBeLessThan(bar)
  }, SLOW)
})
