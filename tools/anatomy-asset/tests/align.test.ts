import { strict as assert } from 'node:assert'
import { test } from 'node:test'

import { fitSimilarity, surfaceCentroid } from '../src/align.ts'
import type { V3 } from '../src/math.ts'

test('the fit recovers a known similarity (scale, turn about a slanted axis, shift) from matched points', () => {
  const angle = 0.3
  const [ax, ay, az] = [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)]
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const turn = (p: V3): V3 => {
    const d = ax * p[0] + ay * p[1] + az * p[2]
    const cross: V3 = [ay * p[2] - az * p[1], az * p[0] - ax * p[2], ax * p[1] - ay * p[0]]
    return [0, 1, 2].map((k) => p[k]! * c + cross[k]! * s + [ax, ay, az][k]! * d * (1 - c)) as unknown as V3
  }
  const known = (p: V3): V3 => {
    const r = turn(p)
    return [1.05 * r[0] + 0.01, 1.05 * r[1] - 0.014, 1.05 * r[2] + 0.003]
  }
  const from: V3[] = [[0, 0, 0], [0.1, 0, 0], [0, 0.2, 0], [0, 0, 0.05], [0.07, 0.03, -0.02]]
  const fit = fitSimilarity(from, from.map(known))
  assert.ok(fit.rms < 1e-9, `rms ${fit.rms}`)
  assert.ok(Math.abs(fit.scale - 1.05) < 1e-9)
  const probe: V3 = [0.3, -0.2, 0.11]
  fit.apply(probe).forEach((v, k) => assert.ok(Math.abs(v - known(probe)[k]!) < 1e-9))
})

test('the surface centroid weighs triangles by area, not vertices by count', () => {
  // a unit square split into two triangles, with extra vertices bunched at one corner that no triangle uses
  const positions = Float64Array.from([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0.01, 0.01, 0, 0.02, 0.01, 0])
  const indices = Uint32Array.from([0, 1, 2, 0, 2, 3])
  assert.deepEqual(surfaceCentroid({ positions, indices }).map((v) => Math.round(v * 1e9) / 1e9), [0.5, 0.5, 0])
})
