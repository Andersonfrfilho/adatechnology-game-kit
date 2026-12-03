// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'

import { fugaSceneOf } from '../src/test/fuga'
import { districtOptionsOf, parsePageChoice } from '../src/test/scenario'
import { scripts } from './helpers'

describe('?teste=fuga', () => {
  it('asks for civilians on the street, and only when the address asks', () => {
    const container = document.createElement('div')
    const plain = districtOptionsOf({ scripts, choice: parsePageChoice('?cena=tipico'), container })
    const fuga = districtOptionsOf({ scripts, choice: parsePageChoice('?cena=tipico&teste=fuga'), container })
    expect(plain.civilians).toBeUndefined()
    expect(fuga.civilians?.people).toHaveLength(16)
    expect(fuga.civilians?.agents.length).toBeGreaterThan(0)
  })

  it('is the same scene every time and every walker leaves at the held hour', () => {
    const [first, second] = [fugaSceneOf({ hour: 23 }), fugaSceneOf({ hour: 23 })]
    expect(second).toEqual({ ...first, waypoints: second.waypoints })
    expect(first.people.every((person) => person.routine?.[0]?.[0] === 23 && person.routine[0][1] === 'east')).toBe(true)
    expect(first.people.every((person) => first.buildings[person.home] !== undefined)).toBe(true)
  })
})
