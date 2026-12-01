import { describe, expect, it } from 'vitest'

import { castWithMember } from '../src'

// the padrão de entrada as its builder draws it (game-interactables-household `serviceEntrance`): a flared base 30 cm across and 25 cm tall, the shaft 26 cm
// across from there, laid in stretches of 70 cm, a band round the shaft every 90 cm and the meter box on its front
const FIRST_STRETCH = [-0.13, 0.25, -0.13, 0.13, 0.954, 0.13]
const BASE = [-0.15, 0, -0.15, 0.15, 0.25, 0.15]
const BAND = [-0.134, 0.9, -0.134, 0.134, 0.915, 0.134]
const METER_BOX = [-0.19, 1.45, 0.08, 0.19, 1.95, 0.14]
const EARTH_ROD = [-0.17, 0.001, 0.17, -0.15, 0.301, 0.19]

describe('castWithMember: what is the same casting as a stretch of a pole', () => {
  it('the flared base under the first stretch is cast with it: the foot is the member\'s own concrete round its own bars, never a block the rounds tunnel through', () => {
    expect(castWithMember(FIRST_STRETCH, BASE)).toBe(true)
  })

  it('a band round the stretch is cast with it', () => {
    expect(castWithMember(FIRST_STRETCH, BAND)).toBe(true)
  })

  it('what is only fixed on the pole stays a piece of its own: the meter box on its front, the earth rod beside its foot', () => {
    expect(castWithMember(FIRST_STRETCH, METER_BOX)).toBe(false)
    expect(castWithMember(FIRST_STRETCH, EARTH_ROD)).toBe(false)
  })

  it('a foot taller than the stretch, or off its axis, is not its end', () => {
    expect(castWithMember(FIRST_STRETCH, [-0.15, -0.8, -0.15, 0.15, 0.25, 0.15])).toBe(false)
    expect(castWithMember(FIRST_STRETCH, [0.05, 0, -0.15, 0.35, 0.25, 0.15])).toBe(false)
  })
})
