import { describe, expect, it } from 'vitest'

import { createDrawRecorder, NOOP_API } from '../src/assembly/draw-recorder'
import type { HouseholdApi } from '../src'

/** A host that keeps the size of every box it draws. */
function sizes(): { api: HouseholdApi; drawn: number[][] } {
  const drawn: number[][] = []
  return { drawn, api: { ...NOOP_API, part: (_id, _pivot, _ry, draw) => draw(), box: (_M, _material, _x, _y, _z, w, h, d) => void drawn.push([w, h, d]) } }
}

describe('laid: the piece is planned on one drawing and drawn as another', () => {
  it('the statics keep what `planned` drew, and the flush draws what `drawn` drew in its place', () => {
    const host = sizes()
    const recorder = createDrawRecorder(host.api)
    recorder.api.laid?.(
      () => recorder.api.box({}, 'plain', 0, 0, 0, 0.2, 0.06, 0.1, 0xaa5533, 0, 0, 0),
      () => recorder.api.box({}, 'brick', 0, -0.003, 0, 0.206, 0.066, 0.1, 0xaa5533, 0, 0, 0),
    )
    expect(recorder.statics).toHaveLength(1)
    expect(recorder.statics[0].aabb[4] - recorder.statics[0].aabb[1]).toBeCloseTo(0.06)
    expect(host.drawn).toEqual([])
    recorder.flush([{ id: 'brick_0', indices: [0] }])
    expect(host.drawn).toEqual([[0.206, 0.066, 0.1]])
  })

  it('a drawing that does not match the plan primitive for primitive is refused', () => {
    const recorder = createDrawRecorder(sizes().api)
    expect(() =>
      recorder.api.laid?.(
        () => recorder.api.box({}, 'plain', 0, 0, 0, 0.2, 0.06, 0.1, 0xaa5533, 0, 0, 0),
        () => {},
      ),
    ).toThrow(/one primitive of the same kind/)
  })
})
