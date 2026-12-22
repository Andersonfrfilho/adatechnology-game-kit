import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../../src/testing'
import { CHILD_PRESET } from '../helpers/mannequin-row'
import { roomPhysics } from './room-physics'

/**
 * The heavy solves of the play mode done once for the file: a room enters the mode, waits for every staging and ground clip of the bodies about to be solved, and is
 * disposed. The solved keys stay in the page's caches (the skeletons of `mannequin-module.ts`, the stagings of `mannequin-play.ts`), so each test's own room enters the
 * mode in seconds instead of the minute and more the first one took, and no test pays for the file's first opening within its own time.
 */
export const warmPlay = async (): Promise<void> => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const container = document.body.appendChild(document.createElement('div'))
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer, ui: false })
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
  const problems = room.loadModule(module as never).problems
  if (problems.length > 0) throw new Error(`warmPlay: ${JSON.stringify(problems)}`)
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  play.enter()
  for (let i = 0; i < 40; i++) room.update(1 / 60)
  const ready = play.ready()
  room.update(1 / 60)
  await ready
  play.exit()
  room.dispose()
  container.remove()
}

/** The time `warmPlay` may take: one cold opening of the mode on a loaded runner (about 110 s on a machine at load 40). */
export const WARM_PLAY_MS = 300_000
