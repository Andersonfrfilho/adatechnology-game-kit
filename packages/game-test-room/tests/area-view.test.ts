import { describe, expect, it, vi } from 'vitest'

import { layAreaSteps } from '../src/area-steps'

// The range opened with its gun out of the picture until the mouse was moved: its view was held at a height the body's eyes had left as the cheek went down to the stock.
const opened = (stands?: boolean) => {
  const look = vi.fn(), stand = vi.fn()
  const host = { known: () => true, skipped: vi.fn(), spawnPiece: vi.fn(), addTop: vi.fn(), sleep: vi.fn(), look, stand }
  const steps = layAreaSteps({ placements: [], view: { eye: [0, 1.7, 0], target: [0, 1.25, -3], ...(stands === undefined ? {} : { stands }) } }, host)
  while (!steps.next().done);
  return { look, stand }
}

describe('the view an area opens on', () => {
  it('is kept where it was asked for', () => {
    const { look, stand } = opened()
    expect(look).toHaveBeenCalledWith([0, 1.7, 0], [0, 1.25, -3])
    expect(stand).not.toHaveBeenCalled()
  })
  it('is the player\'s own, from the eyes of their body, when the player is put there', () => {
    const { look, stand } = opened(true)
    expect(stand).toHaveBeenCalledWith([0, 1.7, 0], [0, 1.25, -3])
    expect(look).not.toHaveBeenCalled()
  })
})
