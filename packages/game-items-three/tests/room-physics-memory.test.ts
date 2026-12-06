import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'

import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { roomPhysics } from './support/room-physics'

/**
 * A test that makes room after room (a sweep of the catalogue) must not keep the rooms it disposed: the setup file that takes a room's window listeners off at the end of the
 * test (`installRoomPhysics` of the repository's test-support) let go of the ones the room took off itself, and each disposed room stayed in memory until the test ended.
 */

/** Rooms made and disposed one after the other in one test. */
const ROOMS = 12
/** Rooms that may still be alive: the setup keeps the last four worlds to the end of the test (the wasm heap holds about six), and a world keeps what its room put in it. */
const KEPT_WITH_THEIR_WORLDS = 4

setFlagsFromString('--expose-gc')
const collect = runInNewContext('gc') as () => void

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** Lets what a disposed room still had on the way (its log's last post, the fetch of its recordings) settle. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

describe('the test rooms a test disposed leave memory before the test ends', () => {
  it(`of ${ROOMS} rooms made and disposed in one test, only those of the worlds still kept are alive`, async () => {
    const scenes: Array<WeakRef<THREE.Scene>> = []
    for (let i = 0; i < ROOMS; i++) {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false })
      room.update(1 / 60)
      scenes.push(new WeakRef(room.scene))
      room.dispose()
      container.remove()
      await settle()
    }
    for (let i = 0; i < 3; i++) {
      collect()
      await settle()
    }
    expect(scenes.filter((scene) => scene.deref() !== undefined).length).toBeLessThanOrEqual(KEPT_WITH_THEIR_WORLDS)
  }, 60_000)
})
