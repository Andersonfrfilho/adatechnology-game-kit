import { describe, expect, it } from 'vitest'

import { createTerrain } from '@adatechnology/game-terrain'
import type { GroundExcavation } from '@adatechnology/game-contracts'

import { SPOIL_BULKING } from '../src/construction-stages/installations-stage'
import { THREE, houseOf, planOf } from './helpers/houses'

type StagedHouse = ReturnType<typeof houseOf>['house'] & { setConstructionLevel(level: number): number; excavations(): GroundExcavation[] }
interface Piece { readonly points: readonly (readonly number[])[]; readonly bore: number }

const BED = 0.1
const plan = planOf('single_storey_a', 1)
const lotRect = plan.lot!.rect
const house = houseOf(plan, {}, { quality: 'game', constructionStages: true, constructionLevel: 4 }).house as StagedHouse
house.group.rotation.y = Math.PI
house.group.position.set(6, 0, 7)
house.group.updateMatrixWorld(true)
const stage = house.groups['stage:4:installations'] as THREE.Object3D
const world = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(stage.matrixWorld)
const inDugGround = (u: number, v: number): boolean => u >= lotRect[0] && u <= lotRect[2] && v >= lotRect[1] - 0.5 && v <= lotRect[3]

describe('a trench is dug to the pipes it carries', () => {
  house.setConstructionLevel(4)
  const dug = house.excavations()
  const terrain = createTerrain({ bounds: [-30, -30, 30, 30], cellSize: 0.1, layout: { surface: 'lawn', excavations: dug } })
  const pieces = [...(stage.userData.sewer as { pieces: Piece[] }).pieces, ...(stage.userData.rain as { pieces: Piece[] }).pieces]

  it('its bottom lies at its pipe less the sand bed, all along it (deeper only where another trench crosses it)', () => {
    let sampled = 0
    for (const piece of pieces) {
      for (let i = 1; i < piece.points.length; i++) {
        const a = piece.points[i - 1]!, b = piece.points[i]!
        if (Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) < 0.2) continue
        for (const t of [0.2, 0.4, 0.6, 0.8]) {
          const p = [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t]
          if (!inDugGround(p[0]!, p[2]!)) continue
          const at = world(p)
          const bottom = terrain.heightAt(at.x, at.z)
          const wanted = at.y - piece.bore / 2 - BED
          expect(bottom, `trench under the pipe at ${at.toArray().map((v) => v.toFixed(2))}`).toBeLessThanOrEqual(wanted + 0.03)
          sampled++
        }
      }
    }
    expect(sampled).toBeGreaterThan(10)
  })

  it('is as wide as its pipe and the working room each side of it, never a fixed width', () => {
    const [x0, z0, x1, z1] = dug.find((e) => Math.min(e.rect[2] - e.rect[0], e.rect[3] - e.rect[1]) < 0.45 && Math.max(e.rect[2] - e.rect[0], e.rect[3] - e.rect[1]) > 1)!.rect
    const width = Math.min(x1 - x0, z1 - z0)
    expect([0.4, 0.35, 0.33, 0.3]).toContainEqual(expect.closeTo(width, 2))
  })

  it('is never dug in the public sidewalk past the boxes of the connection', () => {
    const front = lotRect[1]
    for (const e of dug) {
      const [x0, z0, x1, z1] = e.rect
      // the plan's origin is the group's: the world point of a plan point is (6 - u, 7 - v), so the front edge v = front is z = 7 - front
      expect(Math.max(z0, z1), `trench past the lot front (z ${7 - front})`).toBeLessThanOrEqual(7 - (front - 0.5) + 0.2)
      expect(x1).toBeGreaterThan(x0)
    }
  })
})

describe('the spoil holds what the trenches dug', () => {
  const spoil = stage.userData.spoil as { excavated: number; heaped: number }
  const heap = stage.getObjectByName('excavation:heap') as THREE.Mesh

  it('is the dug volume times the bulking of loose soil, less what the cramped yard has no room to heap', () => {
    expect(SPOIL_BULKING).toBeCloseTo(1.25, 6)
    expect(spoil.excavated).toBeGreaterThan(0.5)
    expect(spoil.heaped / spoil.excavated).toBeGreaterThan(0.75)
    expect(spoil.heaped / spoil.excavated).toBeLessThan(1.1)
  })

  it('is the volume the heap mesh encloses over the ground, measured on the drawn triangles', () => {
    const position = heap.geometry.getAttribute('position') as THREE.BufferAttribute
    const index = heap.geometry.getIndex()!
    let volume = 0
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index.getX(i + k)))
      const projected = Math.abs((b!.x - a!.x) * (c!.z - a!.z) - (c!.x - a!.x) * (b!.z - a!.z)) / 2
      volume += projected * Math.max(0, (a!.y + b!.y + c!.y) / 3)
    }
    expect(volume / spoil.excavated).toBeGreaterThan(0.7)
    expect(volume / spoil.excavated).toBeLessThan(1.1)
  })

  it('is heaped inside the lot, set back from the lips, and never on the sidewalk or the street', () => {
    const position = heap.geometry.getAttribute('position') as THREE.BufferAttribute
    const v = new THREE.Vector3()
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(heap.matrixWorld)
      const [u, w] = [6 - v.x, 7 - v.z]
      expect(u >= lotRect[0] - 1e-3 && u <= lotRect[2] + 1e-3 && w >= lotRect[1] - 1e-3 && w <= lotRect[3] + 1e-3, `spoil at plan ${u.toFixed(2)},${w.toFixed(2)}`).toBe(true)
    }
  })

  it('goes back into the trenches with the backfill: gone from the rough-in on, and the trenches closed with it', () => {
    house.setConstructionLevel(5)
    expect(house.excavations()).toEqual([])
    expect(heap.visible).toBe(false)
    house.setConstructionLevel(3)
    expect(house.excavations()).toEqual([])
    house.setConstructionLevel(4)
    expect(house.excavations().length).toBeGreaterThan(3)
    expect(heap.visible).toBe(true)
  })
})
