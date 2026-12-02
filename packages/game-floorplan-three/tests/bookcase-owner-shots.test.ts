import { defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import type { Vec3 } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { HANGING, watchDebris } from './helpers/debris-watch'
import { physicsLoop, tick } from './setup-physics'

const STEP = 1 / 60
/** The AK-12 of the room: the energy of its round at the muzzle (J) and its calibre (mm), as the room's log gives it. */
const ENERGY = 1316
const CALIBER = 5.56
/** Where the owner stood: 5 m in front of the bookcase, eye high. */
const EYE: Vec3 = [0.3, 1.6, 5]
/**
 * The owner's run in the room (2026-11-28): the parts of the bookcase the rifle hit, in order, and when (s). The books on the shelves tear into sheets, the shelves give way,
 * the case comes down, and the shooting goes on at what is left of it and at the books on the floor.
 */
const SHOTS: ReadonlyArray<readonly [number, string]> = [
  [0.0, 'plain_14'], [0.05, 'wood_2'], [0.15, 'plain_31'], [0.25, 'plain_27'], [0.4, 'plain_26'], [0.65, 'wood_2'], [0.75, 'plain_15'], [0.85, 'plain_18'],
  [0.9, 'wood_2'], [1.1, 'wood_2'], [1.15, 'wood_2'], [1.25, 'wood_2'], [1.35, 'wood_2'], [1.4, 'wood_2'], [1.5, 'wood_2'], [1.6, 'plain_35'], [1.65, 'plain_38'],
  [1.75, 'wood_2'], [1.85, 'wood_2'], [1.95, 'plain_48'], [2.0, 'plain_46'], [2.1, 'wood_2'], [2.2, 'plain_33'], [2.25, 'wood_2'], [2.35, 'wood_2'], [2.45, 'wood_2'],
  [2.55, 'plain_22'],
]

describe("the owner's bookcase, shot apart with a rifle as in the room", () => {
  it('no sheet hangs still in the air and none goes through a part, the back panel standing or falling', () => {
    const made = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog(), document: fakeDocument })
    const scene = new THREE.Scene()
    const world = createDestruction({ seed: 3 })
    const physics = physicsLoop()
    // what the room passes (game-kit-defaults): drawn between steps, rays narrowed by the engine, contacts that hit, the settled debris in batches
    const renderer = createDestructionRenderer(THREE, { physics, scene, world, interpolate: true, rayBroadPhase: true, contactHits: true, settledBatches: {} })
    const id = world.add(made.spec, { id: 'bookcase' })
    const root = made.build(THREE)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(id, root)
    renderer.makePiece(id)
    const watch = watchDebris(scene, world, () => [root, ...renderer.pieces().map((piece) => piece.root as THREE.Object3D)])
    let clock = -1
    const frame = (): void => {
      world.update(STEP)
      tick(physics, renderer, STEP)
      clock += STEP
      watch.afterUpdate(STEP)
    }
    const aimAt = (part: string): Vec3 | null => {
      for (const objectId of [id, ...renderer.pieces().map((piece) => piece.objectId)]) {
        const box = renderer.shownBoxes(objectId, part)[0]
        if (box) return [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2]
      }
      return null
    }
    for (const [at, part] of SHOTS) {
      while (clock < at) frame()
      const target = aimAt(part)
      if (!target) continue
      const way: Vec3 = [target[0] - EYE[0], target[1] - EYE[1], target[2] - EYE[2]]
      const length = Math.hypot(...way)
      world.shoot(EYE, [way[0] / length, way[1] / length, way[2] / length], ENERGY, CALIBER)
    }
    for (let t = 0; t < 8; t += STEP) frame()
    const found = watch.findings()
    expect(found.fragments).toBeGreaterThan(100)
    expect({
      hanging: found.longestHanging > HANGING ? `${found.longestHanging.toFixed(2)} s at ${found.hangingAt}` : null,
      throughMoving: found.crossed,
      throughStill: found.crossedStill > 0 ? `${found.crossedStill} (first: ${found.firstCrossingStill})` : 0,
    }).toEqual({ hanging: null, throughMoving: 0, throughStill: 0 })
  })
})
