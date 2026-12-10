import { describe, expect, it } from 'vitest'

import { HAND_USES, handUseStoops, wearClipOf } from '../src'

const useOf = (id: string) => {
  const def = HAND_USES.find((candidate) => candidate.id === id)
  if (!def) throw new Error(`no hand use ${id}`)
  return def
}

describe('a piece of clothing is put on where it is worn', () => {
  it('shoes are pulled onto the feet, the rest goes on over the head', () => {
    expect(wearClipOf({ protection: { slots: ['feet'], bite: 0, scratch: 0, warmth: 0 } })).toBe('wear_feet')
    expect(wearClipOf({ protection: { slots: ['torso', 'arms'], bite: 0, scratch: 0, warmth: 0 } })).toBe('wear')
  })

  it('the shoe goes down to the foot and is put on there, the body stooping for it', () => {
    const feet = useOf('wear_feet')
    expect(handUseStoops(feet)).toBe(true)
    const dressedAt = feet.keys.find((key) => key.action === 'dress')
    expect(dressedAt?.position[1]).toBeLessThan(-0.9)
  })

  it('the shirt goes up over the head, then down the body, without the body stooping', () => {
    const shirt = useOf('wear')
    expect(handUseStoops(shirt)).toBe(false)
    const highest = Math.max(...shirt.keys.map((key) => key.position[1]))
    expect(highest).toBeGreaterThan(0.1)
    const dressedAt = shirt.keys.find((key) => key.action === 'dress')
    expect(dressedAt?.position[1]).toBeLessThan(-0.3)
  })
})
