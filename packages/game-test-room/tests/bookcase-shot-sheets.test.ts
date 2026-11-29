import * as THREE from 'three'
import { furnitureSpec, wallPiece } from '@adatechnology/game-floorplan-three'
import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import { describe, expect, it } from 'vitest'

import { makeRoom } from './helpers'
import { HANGING, watchDebris } from './support/debris-watch'
import { fakeDocument } from './support/fake-document'

const STEP = 1 / 60
/**
 * The owner's run in the room (log of 2026-11-28): the parts of the room's bookcase his AK-12 hit, in order, and when (s, the log's clock). The books tear into sheets, a shelf
 * gives way, the case comes down, and the shooting goes on at what is left of it and at the books on the floor.
 */
const SHOTS: ReadonlyArray<readonly [number, string]> = [
  [32.45, 'plain_14'], [32.5, 'wood_2'], [32.6, 'plain_31'], [32.7, 'plain_27'], [32.85, 'plain_26'], [33.1, 'wood_2'], [33.2, 'plain_15'], [33.3, 'plain_18'],
  [33.35, 'wood_2'], [33.55, 'wood_2'], [33.6, 'wood_2'], [33.7, 'wood_2'], [33.8, 'wood_2'], [33.85, 'wood_2'], [33.95, 'wood_2'], [34.05, 'plain_35'], [34.1, 'plain_38'],
  [34.2, 'wood_2'], [34.3, 'wood_2'], [34.4, 'plain_48'], [34.45, 'plain_46'], [34.55, 'wood_2'], [34.65, 'plain_33'], [34.7, 'wood_2'], [34.8, 'wood_2'], [34.9, 'wood_2'],
  [35.0, 'plain_22'],
]
/** Where the owner stood: about 5 m in front of the bookcase (the log gives 4.7 to 5.4 m to what he hit), eye high. */
const EYE: [number, number, number] = [-3.2, 1.6, 5]

describe("the room's bookcase shot apart with the rifle, as the owner did", () => {
  it('no sheet of its books hangs still in the air and none goes through a part, standing or falling', () => {
    const shelf = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument })
    const wall = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument } } as never)
    const table = furnitureSpec(THREE, 'dining_table', { w: 1.6, d: 0.8, h: 0.78, options: { chairs: false }, document: fakeDocument })
    // the scenery of the page (examples/test-room): the target wall, the table and the bookcase standing free
    const room = makeRoom({
      scenery: {
        target_wall: { spec: wall.spec, position: [0, 0, -11], build: wall.build, follow: wall.follow },
        table: { spec: table.spec, position: [3.5, 0, 0], build: table.build, top: table.top ?? undefined, free: true, pushable: true },
        shelf: { spec: shelf.spec, position: [-3.5, 0, 0], build: shelf.build, free: true, pushable: true },
      } as never,
    })
    room.equip('ak_12')
    const watch = watchDebris(room.scene, room.world, () => [room.scene])
    let clock = 31.3
    const frame = (): void => {
      room.update(STEP)
      clock += STEP
      watch.afterUpdate(STEP)
    }
    const aimAt = (part: string): [number, number, number] | null => {
      for (const objectId of ['shelf', ...room.renderer.pieces().map((piece) => piece.objectId)]) {
        const box = room.renderer.shownBoxes(objectId, part)[0]
        if (box) return [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2]
      }
      return null
    }
    for (const [at, part] of SHOTS) {
      while (clock < at) frame()
      const target = aimAt(part)
      if (!target) continue
      room.look(EYE, target)
      // a pull in the rifle's cooldown waits a frame and goes, as a held trigger does
      if (room.use() !== 'ok') {
        frame()
        room.use()
      }
    }
    for (let t = 0; t < 8; t += STEP) frame()
    const found = watch.findings()
    expect(found.fragments).toBeGreaterThan(200)
    expect({
      hanging: found.longestHanging > HANGING ? `${found.longestHanging.toFixed(2)} s at ${found.hangingAt}` : null,
      throughMoving: found.crossed > 0 ? `${found.crossed} (first: ${found.firstCrossing})` : 0,
      throughStanding: found.crossedStill > 0 ? `${found.crossedStill} (first: ${found.firstCrossingStill})` : 0,
    }).toEqual({ hanging: null, throughMoving: 0, throughStanding: 0 })
  }, 180000)
})
