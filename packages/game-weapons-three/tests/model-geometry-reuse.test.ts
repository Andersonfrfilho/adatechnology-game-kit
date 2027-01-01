/**
 * Copyright (c) 2026 Ada Technology
 * MIT License
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, MODEL_ENTRIES } from '../src/models'

/** The geometries that cost enough to build that a kit makes each of them once. */
const COSTLY = ['ExtrudeGeometry', 'IcosahedronGeometry', 'TubeGeometry'] as const

let made: string[] = []
/** The host's three, noting every costly geometry constructed through it. */
const watched = {
  ...THREE,
  ...Object.fromEntries(COSTLY.map((name) => {
    const Host = THREE[name] as new (...args: unknown[]) => object
    return [name, class extends Host { constructor(...args: unknown[]) { super(...args); made.push(name) } }]
  })),
} as unknown as typeof THREE

describe('the costly geometries of a gun are made once', () => {
  // joined is what a game draws; apart runs every builder again even for a handgun, which is otherwise copied
  it.each([false, true])('building a model again extrudes nothing (apart: %s)', (apart) => {
    const again = Object.keys(MODEL_ENTRIES).flatMap((id) => {
      buildWeaponModelById(watched, id, { apart })
      made = []
      buildWeaponModelById(watched, id, { apart })
      return made.length ? [`${id}: ${made.join(' ')}`] : []
    })
    expect(again).toEqual([])
  }, 120_000)
})
