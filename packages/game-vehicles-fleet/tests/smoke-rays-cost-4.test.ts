import { afterEach, describe, it } from 'vitest'
import { checkSmokeRays, smokePartIds } from './helpers/smoke-rays'

afterEach(() => new Promise((resolve) => setImmediate(resolve)))

describe('the smoke of a burnt vehicle, on the whole fleet', () => {
  it.each(smokePartIds(3))('%s: a frame of smoke walks the vehicle once and each step reads a few meshes and triangles', (id) => checkSmokeRays(id), 120000)
})
