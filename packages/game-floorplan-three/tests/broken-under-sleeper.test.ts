import { defaultFurnitureCatalog, defaultVegetationSpecies } from '@adatechnology/game-kit-defaults'
import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import type { DamageType } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { furnitureSpec } from '../src'
import { floatingObjects } from './helpers/broken-checks'
import { fakeDocument } from './helpers/fake-document'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
const catalog = defaultFurnitureCatalog()

type Blow = { readonly type: DamageType; readonly energy: number; readonly turn: number }
type Case = { readonly type: string; readonly wide: number; readonly deep: number; readonly tall: number; readonly order: readonly number[]; readonly blows: readonly Blow[] }

/**
 * Case 192 of `property-break.test.ts` (seed 20261128, past the 24 the suite runs): a small L sofa broken part by part. A back cushion comes off and goes to sleep on
 * the seat; the seat is then broken from under it, the sofa's body takes its new shape, and the cushion, asleep on a shape that is no longer there, touched nothing the
 * engine would wake it by: it stayed 26 cm up in the air.
 */
const SOFA: Case = {
  type: 'sofa_l',
  wide: 0.5172818579717866,
  deep: 0.8959584598407622,
  tall: 0.7192230933248643,
  order: [87, 0, 13, 82, 80, 87],
  blows: [
    { type: 'ballistic', energy: 176.7766952966369, turn: 4 },
    { type: 'blunt', energy: 2000, turn: 5 },
  ],
}

/** The case broken part by part as `property-break.test.ts` breaks it, then what of it is still and held by nothing. */
function floatingAfter(c: Case): string[] {
  const entry = catalog.find((one) => one.type === c.type)!
  const made = furnitureSpec(THREE, c.type, { vegetationSpecies: defaultVegetationSpecies(), catalog, document: fakeDocument, options: { chairs: false }, w: entry.w * c.wide, d: entry.d * c.deep, h: entry.h * c.tall })
  const scene = new THREE.Scene()
  const world = createDestruction()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const id = world.add(made.spec, { id: c.type })
  const root = made.build(THREE)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root)
  if (!made.fixed) renderer.makePiece(id)
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
    }
  }
  run(1)
  const parts = [...made.spec.parts]
    .map((part, i) => ({ part, key: c.order[i % Math.max(1, c.order.length)] ?? 0 }))
    .sort((a, b) => a.key - b.key || (a.part.position?.[1] ?? 0) - (b.part.position?.[1] ?? 0))
    .map(({ part }) => part)
  parts.forEach((part, i) => {
    const hit = c.blows[i % Math.max(1, c.blows.length)] ?? { type: 'blunt', energy: 1000, turn: 0 }
    const angle = (hit.turn * Math.PI) / 4
    const at: [number, number, number] = [part.position?.[0] ?? 0, part.position?.[1] ?? 0, part.position?.[2] ?? 0]
    for (let n = 0; n < 60; n++) {
      const state = world.part(id, part.id)
      if (!state || state.status === 'broken' || state.status === 'ashes' || state.status === 'melted') break
      world.hitPart(id, part.id, { type: hit.type, point: at, direction: [-Math.sin(angle), 0, -Math.cos(angle)], energy: hit.energy, radius: 0.05, caliber: 9, source: 'test' })
    }
    run(0.75)
  })
  run(12)
  return floatingObjects(world, renderer, scene)
}

describe('what sleeps on a piece falls when the part under it breaks (CLAUDE.md §12: nothing broken is left in the air)', () => {
  it('the cushion asleep on the seat of a sofa goes down when the seat is broken from under it', () => {
    expect(floatingAfter(SOFA)).toEqual([])
  })
})
