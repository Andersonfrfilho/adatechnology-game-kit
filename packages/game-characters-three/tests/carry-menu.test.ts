// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createCarryMenu } from '../src/test-area/carry-menu'

afterEach(() => vi.useRealTimers())

describe('the guns on the body, on the screen', () => {
  it('says over the scene why something is not done, for a moment, and leaves nothing behind', () => {
    vi.useFakeTimers()
    const menu = createCarryMenu({ title: 't', keys: 'k', choose: 'c' }, () => undefined)
    const said = document.querySelector('[role=status]')!
    menu.say('first')
    vi.advanceTimersByTime(2000)
    menu.say('second')
    vi.advanceTimersByTime(2000)
    expect(said.textContent, 'the second line has its own time').toBe('second')
    vi.advanceTimersByTime(2000)
    expect(said.textContent).toBe('')
    menu.say('third')
    menu.dispose()
    expect(document.querySelector('[role=status]')).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })
})
