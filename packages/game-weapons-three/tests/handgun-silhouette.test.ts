import { HANDGUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, hasWeaponModel } from '../src/models'

/** The side view is drawn on squares of this size, metres; an opening smaller than `SMALLEST` (square metres), or nowhere two squares wide (0.8 mm: the clearance a cylinder turns with in its frame), is a joint, not a hole. */
const CELL = 0.0004
const SMALLEST = 1.5e-6

type Opening = { readonly x: number; readonly y: number; readonly area: number; readonly trigger: boolean }

/** The openings one sees through from the side: patches of background closed in by the gun. The hammer is left out (its ring is a hole by design). */
const openingsOf = (id: string): Opening[] => {
  const model = buildWeaponModelById(THREE, id)!
  if (model.parts.hammer) model.parts.hammer.visible = false
  model.root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(model.root)
  const wide = Math.ceil((box.max.x - box.min.x) / CELL) + 4, high = Math.ceil((box.max.y - box.min.y) / CELL) + 4
  const cells = new Uint8Array(wide * high)
  const fill = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    const [p, q, r] = [a, b, c].map((v) => [(v.x - box.min.x) / CELL + 2, (v.y - box.min.y) / CELL + 2] as const) as [readonly [number, number], readonly [number, number], readonly [number, number]]
    const area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    if (Math.abs(area) < 1e-9) return
    for (let y = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1]))); y <= Math.min(high - 1, Math.max(p[1], q[1], r[1])); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0]))); x <= Math.min(wide - 1, Math.max(p[0], q[0], r[0])); x++) {
        const px = x + 0.5, py = y + 0.5
        const u = ((q[0] - px) * (r[1] - py) - (q[1] - py) * (r[0] - px)) / area
        const v = ((r[0] - px) * (p[1] - py) - (r[1] - py) * (p[0] - px)) / area
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) cells[y * wide + x] = 1
      }
    }
  }
  model.root.traverseVisible((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex()
    const at = (k: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(mesh.matrixWorld)
    for (let k = 0; k < (index ? index.count : position.count); k += 3) fill(at(k), at(k + 1), at(k + 2))
  })
  const trigger = new THREE.Box3().setFromObject(model.parts.trigger!)
  const openings: Opening[] = []
  for (let start = 0; start < cells.length; start++) {
    if (cells[start]) continue
    const stack = [start]
    cells[start] = 2
    let count = 0, sx = 0, sy = 0, outside = false
    const patch = new Set<number>()
    const reach = new THREE.Box2()
    while (stack.length) {
      const k = stack.pop()!, x = k % wide, y = (k - x) / wide
      count++
      patch.add(k)
      sx += x
      sy += y
      reach.expandByPoint(new THREE.Vector2(x, y))
      if (x === 0 || y === 0 || x === wide - 1 || y === high - 1) outside = true
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (nx < 0 || ny < 0 || nx >= wide || ny >= high || cells[ny * wide + nx]) continue
        cells[ny * wide + nx] = 2
        stack.push(ny * wide + nx)
      }
    }
    const area = count * CELL * CELL
    if (outside || area < SMALLEST) continue
    if (![...patch].some((k) => patch.has(k + 1) && patch.has(k + wide) && patch.has(k + wide + 1))) continue
    const world = (value: number, low: number): number => (value - 2) * CELL + low
    // the opening of the trigger guard is the one the trigger hangs in (or either part of it, when the trigger spans it)
    const beside = world(reach.min.x, box.min.x) < trigger.max.x + 0.002 && world(reach.max.x, box.min.x) > trigger.min.x - 0.002 && world(reach.min.y, box.min.y) < trigger.max.y && world(reach.max.y, box.min.y) > trigger.min.y
    openings.push({ x: world(sx / count, box.min.x), y: world(sy / count, box.min.y), area, trigger: beside })
  }
  return openings
}

/** Openings the real gun has: the slots of the Python's ventilated rib, over its barrel. */
const BY_DESIGN: Readonly<Record<string, (opening: Opening) => boolean>> = { colt_python: ({ x, y }) => x > 0.16 && y > 0.018 }

describe('the handguns seen from the side', () => {
  for (const id of Object.keys(HANDGUNS).filter(hasWeaponModel)) {
    it(`${id}: one sees through nothing but the trigger guard`, () => {
      const holes = openingsOf(id).filter((opening) => !opening.trigger && !BY_DESIGN[id]?.(opening))
      expect(holes.map(({ x, y, area }) => `${(area * 1e6).toFixed(1)} mm2 at ${(x * 1000).toFixed(0)}, ${(y * 1000).toFixed(0)} mm`)).toEqual([])
    })
  }
})
