import { describe, expect, it } from 'vitest'
import { kneelStepOf } from '../src/test-area/aim-kneel-moves'
import type { AimKneel, KneelAt, KneelMove } from '../src/test-area/aim-kneel-moves'

const at = (move: KneelMove): KneelAt => ({ move, side: 'R' })
const knee: AimKneel = { side: 'R', on: 'knee' }
const seat: AimKneel = { side: 'R', on: 'heel' }
const ankle: AimKneel = { side: 'R', on: 'ankle' }
const view = { share: 1, after: 'stand', bent: false } as const

/** Plays every clip to its end until the body stays in one. */
const settles = (from: KneelMove | null, wanted: AimKneel | null): readonly string[] => {
  const played: string[] = []
  let now = from === null ? null : at(from)
  for (let step = 0; step < 8; step++) {
    const next = kneelStepOf({ ...view, at: now, wanted })
    if (!next) return played
    played.push(next.start)
    if (next.start === 'leave') return played
    now = at(next.start)
  }
  throw new Error(`never settles: ${played.join(' ')}`)
}

describe('the crouch with a gun', () => {
  it('goes down to the knee, on to the heel, and back up the same way', () => {
    expect(settles(null, knee)).toEqual(['down', 'held'])
    expect(settles(null, seat)).toEqual(['down', 'sit', 'seated'])
    expect(settles('held', seat)).toEqual(['sit', 'seated'])
    expect(settles('seated', knee)).toEqual(['unsit', 'held'])
    expect(settles('held', null)).toEqual(['up', 'leave'])
    expect(settles('seated', null)).toEqual(['unsit', 'up', 'leave'])
  })
  it('bows to the ankle from the knee, and from the heel through it', () => {
    expect(settles(null, ankle)).toEqual(['down', 'bow', 'bowed'])
    expect(settles('seated', ankle)).toEqual(['unsit', 'bow', 'bowed'])
    expect(settles('bowed', knee)).toEqual(['unbow', 'held'])
    expect(settles('bowed', null)).toEqual(['unbow', 'up', 'leave'])
  })
  it('turned round halfway, goes back from where it is', () => {
    expect(kneelStepOf({ ...view, at: at('down'), share: 0.25, wanted: null })).toMatchObject({ start: 'up', from: 0.75 })
    expect(kneelStepOf({ ...view, at: at('up'), share: 0.6, wanted: knee })).toMatchObject({ start: 'down', from: 0.4 })
  })
  it('walks off the knee at once, and comes to it from a crouched walk without standing up', () => {
    expect(kneelStepOf({ ...view, at: at('held'), wanted: null, after: 'other' })?.start).toBe('leave')
    expect(kneelStepOf({ ...view, at: null, wanted: knee, bent: true })?.start).toBe('held')
  })
  it('changes knees with the firing hand', () => {
    expect(kneelStepOf({ ...view, at: at('held'), wanted: { side: 'L', on: 'knee' } })?.start).toBe('held')
  })
})
