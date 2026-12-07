import { describe, expect, it } from 'vitest'

import { GLOW_VERTEX, PUFF_VERTEX, SOFT_PUFF_VERTEX, SPARK_VERTEX, SPRITE_VERTEX } from '../src'
import { WORKSHOP_SPRITE_VERTEX } from '../src/shaders/workshop-sprite'

// what lights or smokes the sky is seen past the view distance: a rocket's self-destruct 900 m up, a tracer at 1 km. The far plane is the draw distance of the world
// (600 m on medium); before, the flash, the smoke ball and the tracer's point beyond it were clipped and the shooter saw nothing come back. Each vertex shader of the
// halos, puffs, sparks and sprites holds its depth just inside the far plane instead (the sky dome draws first, without depth), so the world nearer still hides it
const SHADERS = { GLOW_VERTEX, PUFF_VERTEX, SOFT_PUFF_VERTEX, SPARK_VERTEX, SPRITE_VERTEX, WORKSHOP_SPRITE_VERTEX }

describe('the effects past the view distance', () => {
  it.each(Object.entries(SHADERS))('%s holds what lies past the far plane on it, never clips it', (_name, shader) => {
    const flat = shader.replace(/\s+/g, '')
    const placed = flat.lastIndexOf('gl_Position=projectionMatrix*')
    expect(placed).toBeGreaterThan(-1)
    expect(flat.slice(flat.indexOf(';', placed) + 1)).toMatch(/^gl_Position\.z=min\(gl_Position\.z,gl_Position\.w\*/)
  })
})
