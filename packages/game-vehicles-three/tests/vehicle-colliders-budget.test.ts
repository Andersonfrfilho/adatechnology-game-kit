import type { DrawnCollider, Hit } from '@adatechnology/game-contracts'
import { fleetVehicleIds } from '@adatechnology/game-vehicles-fleet'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createVehicleColliders } from '../src'
import { build } from './vehicle-colliders-support'

/** The triangles of each piece gathered by the call under way: what `colliderOf` (the fit) is handed. */
const gathered: number[] = []
vi.mock('../src/collider-fit', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/collider-fit')>()
  return {
    ...original,
    colliderOf: (...args: Parameters<typeof original.colliderOf>) => {
      gathered.push(args[2].indices.length / 3)
      return original.colliderOf(...args)
    },
  }
})

afterEach(() => new Promise((resolve) => setImmediate(resolve)))

/** The budget of the vehicles area (`test-area/module.ts`); a gathered triangle is two triangles of work (`GATHER_WORK`). */
const BUDGET = 25000
const GATHER_WORK = 2
/** Updates of the burning, dented car after the blast, each with a `pieces()` call, as the room's frames ask for them. */
const FRAMES = 6
const DRAIN = 400

/** A piece as bytes: what an engine is handed (place, size, and the triangles of a meshed one). */
const bytesOf = (piece: DrawnCollider): string =>
  JSON.stringify([piece.id, piece.key, piece.center, piece.half, piece.rotation, piece.mesh ? [[...piece.mesh.vertices], [...piece.mesh.indices], piece.mesh.frame ?? null] : null])
const sortedBytes = (pieces: readonly DrawnCollider[]): string[] => pieces.map(bytesOf).sort()

/** The work of the pieces gathered in one call, and how many were: within the budget, or one piece alone (a piece bigger than the budget gets a call of its own). */
const expectBounded = (id: string, call: string): void => {
  const work = gathered.reduce((sum, triangles) => sum + triangles * GATHER_WORK, 0)
  expect(work <= BUDGET || gathered.length === 1, `${id} ${call}: ${gathered.length} pieces gathered, ${work} triangles of work over a budget of ${BUDGET}`).toBe(true)
  gathered.length = 0
}

describe('the colliders of a vehicle a blast dents keep each call within its budget, on the whole fleet', () => {
  it.each([...fleetVehicleIds])('%s: no call gathers past the budget, and the pieces end the same as made all at once', (id) => {
    const { vehicle, frame, dispose } = build(id)
    try {
      const budgeted = createVehicleColliders(THREE, vehicle, frame, { budget: BUDGET })
      const drain = (colliders: typeof budgeted, phase: string): readonly DrawnCollider[] => {
        let last = colliders.pieces()
        expectBounded(id, `${phase} 0`)
        for (let call = 1; call < DRAIN && colliders.isPending(); call++) {
          last = colliders.pieces()
          expectBounded(id, `${phase} ${call}`)
        }
        expect(colliders.isPending(), `${id} ${phase}: still pending after ${DRAIN} calls`).toBe(false)
        return last
      }
      gathered.length = 0
      drain(budgeted, 'fill')
      // a gas bottle going off beside the car, then the frames that follow it: the dents, the fire, the parts that come off
      const at = vehicle.partWorldCenter(vehicle.model.hub)
      vehicle.hit({ type: 'explosive', point: [at[0] + 1.2, at[1] + 0.4, at[2] + 0.4], energy: 2e7, radius: 4, tnt: 5 } as Hit)
      for (let update = 0; update < FRAMES; update++) {
        vehicle.update!(1 / 60)
        frame.updateMatrixWorld(true)
        budgeted.pieces()
        expectBounded(id, `update ${update}`)
      }
      drain(budgeted, 'drain')
      // the dented car held still: its pieces made a budget at a time are the very bytes of those made at once (while the car still moves, a waiting piece is made
      // at the pose it has when its turn comes, the same shape in other bytes, so the bytes are compared on the still car)
      const settled = drain(createVehicleColliders(THREE, vehicle, frame, { budget: BUDGET }), 'settled')
      expect(sortedBytes(settled)).toEqual(sortedBytes(createVehicleColliders(THREE, vehicle, frame).pieces()))
    } finally {
      dispose()
    }
  }, 240000)
})
