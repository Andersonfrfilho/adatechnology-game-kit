// Every wall of sheet metal in the household (a casing, a slat, a mailbox, an appliance door) rips under blows that add up to the work of tearing it: a ductile metal takes no hit
// points from a blunt blow, so these never broke however long they were hit (docs/checklist-ajustes.md §8.4, house_complete_trials). The class is every part of the household
// of a metal that never fractures with a wall of 2 mm or less, but what explodes when it fails (a gas bottle, kept to its dents by a blow): plates keep to their dents.
import * as THREE from 'three'
import { MATERIALS } from '@adatechnology/game-destruction'
import { describe, expect, it } from 'vitest'
import { householdItems, householdRoom } from './support/household-room'

const SHEET_WALL = 0.002
const BLOW = 4000
/** Blows a sheet takes at most: steel of 2 mm needs 16 kJ of them. */
const MAX_BLOWS = 12

type Sheet = { readonly item: string; readonly part: string; readonly at: readonly [number, number, number] }

async function sheetsOfHousehold(): Promise<Sheet[]> {
  const sheets: Sheet[] = []
  for (const item of await householdItems()) {
    const root = (item.build as (three: typeof THREE) => THREE.Object3D)(THREE)
    root.updateMatrixWorld(true)
    const spec = typeof item.spec === 'function' ? item.spec(root) : item.spec
    for (const part of spec?.parts ?? []) {
      const material = MATERIALS.find((candidate) => candidate.id === part.material)
      if (material && material.fracture === 'none' && material.ductility >= 0.5 && part.thickness !== undefined && part.thickness <= SHEET_WALL && !part.explodes) sheets.push({ item: item.id, part: part.id, at: part.position ?? [0, 0, 0] })
    }
  }
  return sheets
}

const SHEETS = await sheetsOfHousehold()
const ITEMS = [...new Set(SHEETS.map((sheet) => sheet.item))]

describe('a wall of sheet metal of the household rips under blows', () => {
  it('the household has sheet metal: a microwave, a mailbox and a blind among it', () => {
    expect(ITEMS).toEqual(expect.arrayContaining(['microwave', 'mailbox', 'blinds']))
  })

  it.each(ITEMS)('%s: every sheet part of it breaks within the blows a hand can give', async (id) => {
    const { room, items, spawn } = await householdRoom()
    const piece = spawn(items.find((item) => item.id === id)!)
    const left: string[] = []
    for (const sheet of SHEETS.filter((one) => one.item === id)) {
      for (let blow = 0; blow < MAX_BLOWS && room.world.part(piece.objectId, sheet.part)?.status !== 'broken'; blow++) {
        room.world.hitPart(piece.objectId, sheet.part, { type: 'blunt', space: 'local', point: [...sheet.at], direction: [0, -0.2, -1], energy: BLOW, radius: 0.1, source: 'test' })
      }
      if (room.world.part(piece.objectId, sheet.part)?.status !== 'broken') left.push(sheet.part)
    }
    expect(left).toEqual([])
  })
})
