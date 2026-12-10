import { defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { TYPE_MAP } from '@adatechnology/game-floorplan-interactables'
import { describe, expect, it } from 'vitest'

import { INTERACTIVE_FURNITURE_TYPES, furnitureSpec } from '../src/index'
import { THREE } from './helpers/houses'

const interactives = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree, locale: 'en' }
const assemblies = GameInteractablesHousehold.createHouseholdAssemblies()

describe('a plan type the house draws as an interactables object has one assembly (CLAUDE.md §17)', () => {
  it.each([...INTERACTIVE_FURNITURE_TYPES])('%s: furnitureSpec gives the household assembly, not the plan builder', (type) => {
    expect(TYPE_MAP[type]?.type).toBeDefined()
    const householdType = TYPE_MAP[type]?.type as string
    const made = furnitureSpec(THREE, type, { vegetationSpecies: defaultVegetationSpecies(), interactives })
    const assembled = assemblies.assemble('en', householdType).destructible
    expect(made.spec.parts.map((part) => part.id)).toEqual(assembled.parts.map((part) => part.id))
    expect(made.spec.joints?.length).toBe(assembled.joints.length)
    const root = made.build(THREE)
    const drawn = new Set<string>()
    root.traverse((object) => {
      if (typeof object.userData.destructionPart === 'string') drawn.add(object.userData.destructionPart)
    })
    for (const part of assembled.parts) expect(drawn.has(part.id), `${type}: ${part.id} is drawn`).toBe(true)
  })

  it('refuses to draw such a type with the plan builder when the kit is not given', () => {
    expect(() => furnitureSpec(THREE, 'fountain')).toThrow(/interactables kit/)
  })
})
