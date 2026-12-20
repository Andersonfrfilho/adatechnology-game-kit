import { describe, expect, it } from 'vitest'

import { createThirdFree } from '../src/test-area/third-free'
import type { ThirdFreeView } from '../src/test-area/third-free'

type Heading = (() => { readonly yaw: number; readonly free: boolean } | null) | null

const makeView = (patch: Partial<{ thirdPerson: boolean; crouching: boolean; armed: boolean }> = {}) => {
  let heading: Heading = null
  const state = { yaw: 0, pitch: 0, intent: [0, 1] as [number, number], keys: new Set<string>(['ShiftLeft']), thirdPerson: true, crouching: false, armed: false, ...patch }
  const view: ThirdFreeView = {
    keys: state.keys,
    get walkIntent() {
      return state.intent
    },
    get yaw() {
      return state.yaw
    },
    get pitch() {
      return state.pitch
    },
    get thirdPerson() {
      return state.thirdPerson
    },
    get crouching() {
      return state.crouching
    },
    get armed() {
      return state.armed
    },
    turnBy(pitch, yaw) {
      state.pitch += pitch
      state.yaw += yaw
    },
    setBodyHeading(next, only) {
      if (next === null && only !== undefined && heading !== only) return
      heading = next
    },
  }
  return { view, state, bodyYaw: () => heading?.()?.yaw ?? null }
}
const frames = (free: ReturnType<typeof createThirdFree>, n: number, ...rest: [boolean?, boolean?, boolean?]): void => {
  for (let i = 0; i < n; i++) free.step(1 / 60, Infinity, ...rest)
}

describe('the third-person free walk glue', () => {
  it('Shift + S (z positive is back at yaw 0) turns the body to face the camera', () => {
    const { view, bodyYaw } = makeView()
    const free = createThirdFree({ view: () => view })
    free.attach()
    frames(free, 40)
    expect(Math.abs(bodyYaw()!)).toBeCloseTo(Math.PI, 1)
  })

  it('lying prone, crouched or armed does not turn the body', () => {
    for (const [patch, off] of [[{}, true], [{ crouching: true }, false], [{ armed: true }, false]] as const) {
      const { view, bodyYaw } = makeView(patch)
      const free = createThirdFree({ view: () => view })
      free.attach()
      frames(free, 40, false, false, off)
      expect(bodyYaw()).toBeNull()
    }
  })

  it('the recentring ends outside the third person, and the cleanup takes off only its own heading', () => {
    const { view, state, bodyYaw } = makeView({ thirdPerson: true })
    const free = createThirdFree({ view: () => view })
    const detach = free.attach()
    expect(free.recenter()).toBe(true)
    state.thirdPerson = false
    frames(free, 1)
    expect(free.recentering).toBe(false)
    view.setBodyHeading(() => ({ yaw: 1, free: false }))
    detach()
    expect(bodyYaw()).toBe(1)
  })
})
