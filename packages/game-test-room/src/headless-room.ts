import type * as THREE_NS from 'three'

import { createTestRoom } from './room'
import type { TestRoom, TestRoomOptions } from './types'

/** What a headless room takes: the room's options without the page it draws on. `locale` defaults to `en`, `ui` to off. */
export type HeadlessRoomOptions = Omit<TestRoomOptions, 'container' | 'renderer'>

/** A renderer that draws nothing: the room poses, steps and logs as on a page, with no WebGL (tests in Node with a DOM). */
export function headlessRenderer(): THREE_NS.WebGLRenderer {
  const domElement = document.createElement('canvas')
  return { domElement, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE_NS.WebGLRenderer
}

/**
 * The test room without a screen, the one way every package's tests build it (§17): a container in the document and `headlessRenderer`. The caller
 * passes the physics (each package's test setup owns its Jolt engine) and disposes the room when its test ends.
 */
export function createHeadlessRoom(options: HeadlessRoomOptions): TestRoom {
  const container = document.createElement('div')
  document.body.appendChild(container)
  return createTestRoom({ locale: 'en', ui: false, ...options, container, renderer: headlessRenderer() })
}
