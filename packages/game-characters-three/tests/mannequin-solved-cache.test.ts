import { skeleton as pure } from '@adatechnology/game-characters'
import type { WorkerCoordinator } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, SKELETONS_KEPT, clearMannequinSkeletons, createMannequinTestModule, skeletonOfMannequinBody } from '../src/testing'
import { CHILD_PRESET, MANNEQUIN_ROW } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

/**
 * What the mannequin area keeps for the page between two openings: the skeleton of each body (with the ground and kick keys solved on it) and the stagings solved. An opening
 * after the first asks the workers for none of the stagings the first one solved.
 */
describe('the skeletons of the page', () => {
  it('are the same object for the same body, a new one after they are cleared, and never more than SKELETONS_KEPT', () => {
    const body = MANNEQUIN_ROW[0]!
    const first = skeletonOfMannequinBody(body)
    expect(skeletonOfMannequinBody({ ...body })).toBe(first)
    expect(clearMannequinSkeletons()).toBeGreaterThan(0)
    expect(skeletonOfMannequinBody(body)).not.toBe(first)
    for (let i = 0; i <= SKELETONS_KEPT; i++) skeletonOfMannequinBody({ ...body, stature: body.stature + (i + 1) * 0.001 })
    expect(clearMannequinSkeletons()).toBe(SKELETONS_KEPT)
  })
})

describe('an opening of the play mode after the page solved it', () => {
  beforeAll(async () => {
    clearMannequinSkeletons()
    await warmPlay()
  }, WARM_PLAY_MS)

  it('asks the workers for no staging and no ground clip; a body not played yet asks them', async () => {
    const asked = new Map<string, number>()
    // a coordinator that only counts what it is asked and fails it: the area solves the job on the main thread then
    const workers = {
      run: (kind: { readonly id: string }) => {
        asked.set(kind.id, (asked.get(kind.id) ?? 0) + 1)
        return Promise.reject(new Error('fake coordinator'))
      },
      tick: () => undefined,
      warm: () => Promise.resolve(),
    } as unknown as WorkerCoordinator
    const dom = document.createElement('canvas')
    const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false, workers })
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
    play.enter()
    for (let i = 0; i < 40; i++) room.update(1 / 60)
    const ready = play.ready()
    room.update(1 / 60)
    await ready
    expect(asked.get(pure.stageInteractionKind.id) ?? 0, JSON.stringify([...asked])).toBe(0)
    expect(asked.get(pure.groundKeysKind.id) ?? 0, JSON.stringify([...asked])).toBe(0)
    // and the coordinator is the one the area asks: a body the page has not played yet asks it for its stagings
    play.exit()
    play.enter('strong_f')
    for (let i = 0; i < 40; i++) room.update(1 / 60)
    const again = play.ready()
    room.update(1 / 60)
    await again
    expect(asked.get(pure.stageInteractionKind.id) ?? 0, JSON.stringify([...asked])).toBeGreaterThan(0)
    play.exit()
    room.dispose()
  }, 180_000)
})
