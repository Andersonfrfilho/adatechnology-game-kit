import * as GameInteractables from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { describe, expect, it } from 'vitest'

import type { CordPath } from '../src/furniture/item-bounds'
import { THREE, houseOf, planOf } from './helpers/houses'

/**
 * Construction tests of the kitchen's gas and the appliances' cords in the staged house the rooms draw (CLAUDE.md §11): the cylinder is delivered with the stove at the
 * end, never standing on the bare lot of the first stages; its copper line goes in with the rough-in; a cord goes round its device to the socket, never under it.
 */

const interactives = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree }
type Staged = ReturnType<typeof houseOf>['house'] & { setConstructionLevel(level: number, options?: { waterLayer?: boolean; roofLayer?: boolean; lotLayer?: boolean }): number }

const visible = (o: THREE.Object3D): boolean => {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false
  return true
}

/** The meshes that draw some of the piece `id` (a range of a merged mesh, or a mesh of its own). */
function meshesOfPiece(root: THREE.Object3D, test: (id: string) => boolean): THREE.Mesh[] {
  const out: THREE.Mesh[] = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const ranges = (mesh.userData.ranges ?? []) as { id: string }[]
    if (ranges.some((r) => test(r.id)) || (typeof mesh.userData.destructionPart === 'string' && test(mesh.userData.destructionPart))) out.push(mesh)
  })
  return out
}

describe('the gas of the kitchen goes in by stage', () => {
  const plan = planOf('single_storey_a', 1)
  const house = houseOf(plan, { interactives }, { quality: 'game', constructionStages: true, constructionLevel: 8, itemBounds: true }).house as Staged

  it('the cylinder stands in its shelter only in the finished house (level 8), never on the bare lot of the first stages, even with the lot layer off', () => {
    const cylinder = (id: string): boolean => id.startsWith('gas_cylinder:')
    expect(meshesOfPiece(house.group, cylinder).length).toBeGreaterThan(0)
    for (let level = 0; level <= 8; level++) {
      house.setConstructionLevel(level, { lotLayer: false })
      const shown = meshesOfPiece(house.group, cylinder).filter(visible)
      if (level < 8) expect(shown.map((m) => `level ${level}: ${m.name}`)).toEqual([])
      else expect(shown.length, 'level 8').toBeGreaterThan(0)
    }
  })

  it('the cylinder is held where it stands (it does not come loose at load and leave the house it belongs to)', () => {
    const unheld = house.structure.unheld ?? []
    expect(unheld.filter((id) => id.startsWith('gas_cylinder:'))).toEqual([])
    const part = house.structure.parts.find((p) => p.id.startsWith('gas_cylinder:'))
    expect(part).toBeDefined()
    expect(house.structure.supports.some((s) => s.part === part!.id)).toBe(true)
  })

  it('the copper line runs exposed on the facade out of the shelter, then into the wall to the valve at the stove', () => {
    const cylinder = (plan.items ?? []).find((m) => m.type === 'cooking_gas_cylinder')!
    const route = (cylinder.pipe as { route: number[][] }).route
    const shelter = (cylinder.shelter as { aabb: number[] }).aabb
    const insideShelter = (p: number[]): boolean => p[0]! >= shelter[0]! && p[0]! <= shelter[2]! && p[1]! >= shelter[1]! && p[1]! <= shelter[3]!
    // a stretch outside the shelter and outside the kitchen, at the line's height: on the facade, where it shows
    const kitchen = plan.rooms.find((r) => r.id === cylinder.room)!
    const inKitchen = (p: number[]): boolean => kitchen.parts.some((r) => p[0]! > r[0] && p[0]! < r[2] && p[1]! > r[1] && p[1]! < r[3])
    const exposed = route.slice(0, -1).filter((p, k) => { const q = route[k + 1]!, mid = [(p[0]! + q[0]!) / 2, (p[1]! + q[1]!) / 2]; return !insideShelter(mid) && !inKitchen(mid) && p[2]! > 0.3 && q[2]! > 0.3 })
    expect(exposed.length).toBeGreaterThan(0)
  })
})

describe('the cords of the appliances go round them', () => {
  it('single_storey_a, seed 1: no cord on the floor passes under the footprint of its device (the fridge in its corner)', () => {
    const { house } = houseOf(planOf('single_storey_a', 1), { interactives }, { itemBounds: true })
    const cords = house.internal.ctx.cordPaths ?? []
    expect(cords.length).toBeGreaterThan(0)
    const found: string[] = []
    for (const cord of cords as CordPath[]) {
      const entry = house.interactives?.entries.get(cord.object) as { pos: number[]; ry: number; entry: { item: { w?: number; d?: number } } } | undefined
      if (!entry?.entry.item.w || !entry.entry.item.d) continue
      const c = Math.cos(entry.ry), s = Math.sin(entry.ry), hw = entry.entry.item.w / 2 - 0.02, hd = entry.entry.item.d / 2 - 0.02
      for (let i = 1; i < cord.points.length; i++) {
        const a = cord.points[i - 1]!, b = cord.points[i]!
        for (let t = 0; t <= 1; t += 0.05) {
          const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t
          if (y > entry.pos[1]! + 0.05) continue
          const dx = x - entry.pos[0]!, dz = z - entry.pos[2]!, u = dx * c - dz * s, v = dx * s + dz * c
          if (Math.abs(u) < hw && Math.abs(v) < hd) { found.push(`${cord.object}:${cord.device} under its device at ${x.toFixed(2)}, ${z.toFixed(2)}`); break }
        }
      }
    }
    expect(found).toEqual([])
  }, 120_000)
})
