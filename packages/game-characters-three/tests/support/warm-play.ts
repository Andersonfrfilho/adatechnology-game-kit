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
  const started = performance.now()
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
  const took = performance.now() - started
  if (took > WARM_PLAY_BUDGET_MS) throw new Error(`warmPlay: the cold opening of the play mode took ${(took / 1000).toFixed(0)} s, over its budget of ${WARM_PLAY_BUDGET_MS / 1000} s`)
}

/**
 * What one cold opening of the play mode may take (area, mode, every staging and ground clip of the bodies about solved on the main thread). Measured 2026-12-22 on a machine
 * at load 40 to 46: 105 to 158 s (open 13-21 s, ready 83-110 s, the rest the frames); after the cold opening of the page was cut (perf/abertura-fria: the player's clips past its
 * first steps after the bodies, the gesture keys in the staging's answer), 75 s at load 8 to 10 and 107 s at load 20. Here (no workers) the work is the same: the ground clips
 * (45 s, 34 s of them the player's crawl) and the stagings (32 s). A budget that only goes down: a heavier opening is a regression to fix, not a budget to raise.
 */
export const WARM_PLAY_BUDGET_MS = 160_000
/** The hook's time: the budget and the margin for the error above to be the one that reports. */
export const WARM_PLAY_MS = WARM_PLAY_BUDGET_MS + 30_000
