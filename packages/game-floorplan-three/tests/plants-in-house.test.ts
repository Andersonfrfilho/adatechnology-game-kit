import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import * as GameVegetation from '@adatechnology/game-vegetation'
import * as GameVegetationThree from '@adatechnology/game-vegetation/three'
import * as GameVegetationSpecies from '@adatechnology/game-vegetation-species'
import { describe, expect, it } from 'vitest'

import { POTTED_PLANT_TYPES } from '../src/furniture/plant-room'
import { houseOf, planOf } from './helpers/houses'

const vegetation = { GameVegetation: { ...GameVegetation, ...GameVegetationThree }, GameVegetationSpecies }
const interactives = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree }

describe('the furnished house has its plants', () => {
  it('single_storey_a, seed 1: every potted plant of the plan is drawn (a table plant never meets the ceiling over it)', () => {
    const plan = planOf('single_storey_a', 1)
    const { house } = houseOf(plan, { vegetation, interactives }, { itemBounds: true, constructionStages: true })
    const planned = (plan.items ?? []).filter((m) => POTTED_PLANT_TYPES.has(m.type)).map((m) => `${m.type}@${m.id}`)
    const drawn = (house.internal.ctx.itemBounds ?? []).filter((b) => POTTED_PLANT_TYPES.has(b.type)).map((b) => `${b.type}@${b.id}`)
    // every plant of the plan has room here: the table plants on the coffee table and the nightstand, the pot by the living room's window
    expect(drawn.sort()).toEqual(planned.sort())
  }, 120_000)
})
