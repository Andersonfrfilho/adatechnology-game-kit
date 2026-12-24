/**
 * The physics of the test rooms of every package (each one's `tests/support/room-physics.ts` installs it as a setup file, with its own Jolt engine): a new world per room, freed
 * when the test ends, and the window listeners a room leaves behind taken off with it. The engine and vitest's hooks come in from the package: this file imports nothing (a package's
 * own dependencies do not resolve from the repository's root).
 */

type World = { dispose(): void }

export type RoomPhysicsParts<TWorld extends World, TLoop> = {
  /** A new world, as production makes one. */
  readonly createWorld: () => TWorld
  /** The loop a room steps on that world. */
  readonly loopOf: (world: TWorld) => TLoop
  /** vitest's `afterEach` and `afterAll`, as the package imports them. */
  readonly afterEach: (run: () => void) => void
  readonly afterAll: (run: () => void) => void
}

type Listener = { readonly type: string; readonly listener: EventListenerOrEventListenerObject; readonly options: boolean | AddEventListenerOptions | undefined; readonly suite: boolean }

/** Worlds alive at once: the wasm heap holds about six (a fixed 128 MB, ~18 MB each), so the oldest of four goes when a fifth is made. */
const MOST_WORLDS = 4

export function installRoomPhysics<TWorld extends World, TLoop>(parts: RoomPhysicsParts<TWorld, TLoop>): { roomPhysics: () => TLoop; suiteRoomPhysics: () => TLoop } {
  const alive: TWorld[] = []
  const kept: TWorld[] = []
  const windowListeners: Listener[] = []
  /** The last world asked for is a suite's: the listeners added from there on are of a room that outlives the test, and stay as long as it does (else no key reaches it after the first test). */
  let suite = false

  // a room a test never disposes keeps its key listeners on window; a later test's key press would reach it with its world already freed (a wasm crash), so they leave with the test
  if (typeof window !== 'undefined') {
    const add = window.addEventListener.bind(window)
    window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
      windowListeners.push({ type, listener, options, suite })
      add(type, listener, options)
    }) as typeof window.addEventListener
    // a listener the room took off itself leaves the list too: kept to the end of the test, it held its disposed room (a sweep makes hundreds in one test)
    const remove = window.removeEventListener.bind(window)
    window.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
      const at = windowListeners.findIndex((entry) => entry.type === type && entry.listener === listener)
      if (at >= 0) windowListeners.splice(at, 1)
      remove(type, listener, options)
    }) as typeof window.removeEventListener
  }

  parts.afterAll(() => {
    for (const { type, listener, options } of windowListeners.splice(0)) window.removeEventListener(type, listener, options)
    for (const world of kept.splice(0)) world.dispose()
  })

  parts.afterEach(() => {
    for (const { type, listener, options, suite: stays } of windowListeners.splice(0)) {
      if (stays) windowListeners.push({ type, listener, options, suite: stays })
      else window.removeEventListener(type, listener, options)
    }
    for (const world of alive.splice(0)) world.dispose()
  })

  return {
    /** The loop a test room steps on: a new world per call, like production. Pass it as `physics`. */
    roomPhysics: () => {
      if (alive.length >= MOST_WORLDS) alive.shift()?.dispose()
      suite = false
      const world = parts.createWorld()
      alive.push(world)
      return parts.loopOf(world)
    },
    /** Like `roomPhysics`, for a room a suite makes once and shares across its tests: the world goes when the file ends, not after the first test. */
    suiteRoomPhysics: () => {
      suite = true
      const world = parts.createWorld()
      kept.push(world)
      return parts.loopOf(world)
    },
  }
}
