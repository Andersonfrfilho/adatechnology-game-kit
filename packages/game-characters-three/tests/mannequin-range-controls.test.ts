import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createMannequinRangeModule } from '../src/testing'

describe('the range bench', () => {
  it('gives every control an id of its own, in snake_case (the room drops the whole bench otherwise)', () => {
    const guns = { create: () => null, show: () => undefined, finishesOf: () => [], aim: () => 0 }
    const module = createMannequinRangeModule({ THREE, register: () => () => undefined, player: { guns, wear: () => undefined, take: () => undefined } } as unknown as Parameters<typeof createMannequinRangeModule>[0])
    const ids = module.controls!({} as never).map(({ id }) => id)
    expect(ids).toContain('support_grip')
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9_]*$/)
  })
})
