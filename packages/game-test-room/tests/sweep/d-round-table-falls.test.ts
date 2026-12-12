/**
 * Mesa de jantar redonda (docs/checklist-ajustes.md §8.3: "quebrei a base e o tampo não caiu"; regra §12), na sala, montada como a casa a monta: quebrado o disco da base,
 * ou a coluna, o tampo sai de onde estava. A guarda do desenho (a coluna apoiada no disco, não no chão) é `game-floorplan-three/tests/sweep/d-pass-through-support.test.ts`.
 */
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { furnitureItems } from '../../../game-floorplan-three/src/test-area/furniture-items'
import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'

import { demoItems } from '../fixtures/demo-items'
import { makeRoom } from '../helpers'
import { fakeDocument } from '../support/fake-document'
import { runFor } from '../support/household-room'

/** A base é o disco no chão, a coluna o que sobe dele. */
const SUPPORTS = { base: 'wood_2', coluna: 'wood_1' } as const
const TOP = 'wood_0'

describe('a mesa de jantar redonda sem o pé não segura o tampo no ar', () => {
  it.each(Object.entries(SUPPORTS))('quebrada a %s, o tampo desce', (_name, support) => {
    const items = furnitureItems({ types: ['dining_table_round'], catalog: defaultFurnitureCatalog(), nameOf: (type) => type, document: fakeDocument })
    const room = makeRoom({ scenery: { table: null, shelf: null }, catalog: [...demoItems('en'), ...items] as ReturnType<typeof demoItems> })
    const piece = room.spawn('furniture_dining_table_round', [0, 0, -8], 0)
    runFor(room, 0.3)
    const lowestTop = (): number => {
      const boxes = room.world.ids().flatMap((id) => room.renderer.shownBoxes(id, TOP))
      return boxes.length > 0 ? Math.min(...boxes.map((box) => box[1])) : 0
    }
    expect(lowestTop()).toBeGreaterThan(0.65)
    for (let blow = 0; blow < 16 && room.world.part(piece.objectId, support)?.status !== 'broken'; blow++) {
      const box = room.renderer.shownBoxes(piece.objectId, support)[0]!
      const at = new THREE.Vector3((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2)
      room.world.hitPart(piece.objectId, support, { type: 'blunt', point: [at.x, at.y, at.z], direction: [0, 0, -1], energy: 40_000, radius: 0.05 })
    }
    runFor(room, 5)
    expect(lowestTop()).toBeLessThan(0.3)
  }, 60_000)
})
