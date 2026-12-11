import { engine } from '@adatechnology/game-floorplan'
import { register as registerCommercial } from '@adatechnology/game-floorplan-commercial'
import { register as registerResidential } from '@adatechnology/game-floorplan-residential'
import { register as registerStructure } from '@adatechnology/game-floorplan-structure'
import type { Outbuilding } from '@adatechnology/game-floorplan-structure'
import { describe, expect, it } from 'vitest'

import type { HouseBoxCollider, HouseFurnitureCollider } from '../src'
import { houseOf } from './helpers/houses'

registerResidential(engine, { region: 'br' })
registerCommercial(engine, { region: 'br' })
registerStructure(engine)

describe('galpão de máquinas (machine_shed) como recinto, com paredes wallPiece e interior livre', () => {
  it('farm gera machine_shed como outbuilding e a casa construída não cria colisor sólido no meio do galpão', () => {
    const plan = engine.generate('farm', { seed: 1 }) as unknown as {
      outbuildings?: Outbuilding[]
    }
    const shed = plan.outbuildings?.find((o) => o.id.includes('machine_shed'))
    expect(shed, 'machine_shed deve estar em plan.outbuildings').toBeDefined()
    expect(shed!.walls.length).toBeGreaterThanOrEqual(4)
    expect(shed!.doors.length).toBeGreaterThanOrEqual(1)
    expect(shed!.doors[0]!.width).toBeGreaterThanOrEqual(2.0)
    expect(shed!.ceiling).toBeGreaterThanOrEqual(1.8)

    const { house } = houseOf(plan as never)
    const [u0, v0, u1, v1] = shed!.interior[0]!
    const cx = (u0 + u1) / 2
    const cz = (v0 + v1) / 2
    const isBox = (c: HouseBoxCollider | HouseFurnitureCollider): c is HouseBoxCollider => 'x0' in c
    const blockingCenter = house.colliders.filter(isBox).filter((c) => !c.off && c.type !== 'floor' && c.x0 <= cx && c.x1 >= cx && c.z0 <= cz && c.z1 >= cz)
    expect(blockingCenter, 'centro do galpão não pode ter colisor sólido').toHaveLength(0)
  })
})
