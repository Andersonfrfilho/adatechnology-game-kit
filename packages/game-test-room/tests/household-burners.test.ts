// Every burner of the household lights from the menu of a piece standing in the room, and the hand does the gesture to it. "Camp stove: does not light" came from the controls
// of a piece alone in the room having no gas to give a burner that draws gas from the mains, so it answered "no gas" (docs/checklist-ajustes.md §8.1). The class is every
// household type with a burner (the stove and its oven, the camp stove, the fires, the barbecues).
import { createHousehold, createRecorder } from '@adatechnology/game-interactables-household'
import { Box3, Vector3 } from 'three'
import type { Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import type { TestRoom } from '../src'
import { choose, householdRoom, listed, menuIsOpen, press, runFor } from './support/household-room'

const household = createHousehold({ region: 'br', locale: 'en' })
/** The interaction that lights each burner of a type (the strike when it needs a flame, else the knob), as the id the menu lists it under. */
const lightingOf = (type: string): string[] => {
  const spec = household.build(type, {}, createRecorder().api)
  return (spec.burners ?? []).flatMap((burner) => {
    const mine = (spec.interactions ?? []).filter((interaction) => 'burner' in interaction.action && interaction.action.burner === burner.id)
    const pick = mine.find((interaction) => interaction.action.do === (burner.needsIgnition ? 'ignite' : 'toggle_burner'))
    return pick ? [`control:object:${pick.id}`] : []
  })
}
const BURNERS = household.types.map((type) => ({ type: type.id, controls: lightingOf(type.id) })).filter(({ controls }) => controls.length > 0)
const NO_GAS = ['No gas', 'Sem gás']
const SWEEP = [0.2, 0.5, 0.8]

/** Looks at the piece from in front, across its width and height in turn, until the menu opened on it lists `control`; leaves the menu open on it. */
const openedOnTheMenuOf = (room: Parameters<typeof lookAtPiece>[0], root: Parameters<typeof lookAtPiece>[1], control: string): boolean => {
  for (const across of SWEEP) {
    for (const up of SWEEP) {
      lookAtPiece(room, root, across, up)
      press('KeyU')
      if (listed().includes(control)) return true
      if (menuIsOpen()) press('KeyU')
    }
  }
  return false
}
const lookAtPiece = (room: TestRoom, root: Object3D, across: number, up: number): void => {
  const box = new Box3().setFromObject(root)
  const at = new Vector3(box.min.x + (box.max.x - box.min.x) * across, box.min.y + (box.max.y - box.min.y) * up, box.max.z)
  room.look([at.x, at.y + 0.3, at.z + 1.2], [at.x, at.y, at.z])
}

describe('every burner lights from the menu of the piece', () => {
  it('the household has burners, gas ones among them', () => {
    expect(BURNERS.map(({ type }) => type)).toEqual(expect.arrayContaining(['stove', 'camp_stove', 'campfire']))
  })

  it.each(BURNERS)('$type: each burner lights and the hand goes to it', async ({ type, controls }) => {
    const { room, items, spawn } = await householdRoom()
    const piece = spawn(items.find((item) => item.id === type)!)
    for (const control of controls) {
      expect(openedOnTheMenuOf(room, piece.root, control), `${type} does not list ${control}`).toBe(true)
      expect(choose(control)).toBe(true)
      runFor(room, 3)
      const told = room.log.entries({ type: 'control' }).at(-1)
      expect(NO_GAS, `${type} ${control}: ${told?.text}`).not.toContain(told?.text)
      expect(told?.data?.ok, `${type} ${control}`).toBe(true)
      expect(told?.data?.gesture, `${type} ${control} has no gesture of the body`).toBeTruthy()
    }
  })
})
