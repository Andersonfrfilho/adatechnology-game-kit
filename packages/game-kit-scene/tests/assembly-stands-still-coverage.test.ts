// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'

import { FALLS_ON_MAIN, STANDS_STILL_GROUPS, TEMPLATES } from './stands-still-helper'

describe('the stands-still groups', () => {
  const grouped: readonly string[] = Object.values(STANDS_STILL_GROUPS).flat()

  it('hold every typology of the engine, each once', () => {
    expect([...grouped].sort()).toEqual(TEMPLATES.map((template) => template.id).sort())
  })

  it('owe every entry of the debt to a typology one of them builds', () => {
    expect(Object.keys(FALLS_ON_MAIN).filter((key) => !grouped.includes(key.split(' ')[0]!))).toEqual([])
  })
})
