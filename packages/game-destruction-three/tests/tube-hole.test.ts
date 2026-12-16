import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import { coincidentFacesOf, tubeGeometry, tubeOf } from '@adatechnology/game-shapes-three'
import type { DestructibleSpec, DestructionEvent } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { physicsOption } from './setup-physics'

/**
 * A spun concrete pole is a tube (game-urban-three draws it so, game-shapes-three `tubeGeometry`): a round that breaks a block out of its wall leaves a gap through the
 * wall, its bore showing through it, not a patch painted on a face that hides the bore behind it.
 */
const OUTER = 0.2
const WALL = 0.05
const HEIGHT = 1.2
const Y = 0.6

const tubeSpec = (): DestructibleSpec => ({
  name: 'pole',
  fixed: true,
  parts: [{
    id: 'stretch', material: 'concrete', anchored: true, structure: { role: 'column' },
    reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [WALL, WALL, WALL], bond: 'stack', mortar: 'concrete' },
    shape: { kind: 'cylinder', radius: OUTER, height: HEIGHT }, thickness: WALL, fill: 1 - ((OUTER - WALL) / OUTER) ** 2, position: [0, Y, 0], mass: 120,
  }],
})

/** The tube drawn as the street draws a spun pole (`tubeGeometry`, 24 sides), and its near wall held by one box (`userData.solids`). */
const tubeMesh = (marked: boolean): THREE.Mesh => {
  const geometry = tubeGeometry(THREE, { radiusTop: OUTER, radiusBottom: OUTER, height: HEIGHT, segments: 24, wall: WALL })
  if (!marked) delete geometry.userData.tube
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xa9a9a1 }))
  mesh.position.y = Y
  mesh.userData.solids = [{ center: [0, 0, OUTER - WALL / 2], half: [0.05, HEIGHT / 2, WALL / 2], rotation: [0, 0, 0, 1], kind: 'box' }]
  return mesh
}

const build = (marked = true) => {
  const world = createDestruction({ seed: 3 })
  world.add(tubeSpec(), { id: 'pole' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const mesh = tubeMesh(marked)
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
  renderer.bind('pole', root, { parts: { stretch: mesh } })
  const chips: Array<Extract<DestructionEvent, { type: 'chip' }>> = []
  world.on('chip', (e) => chips.push(e as Extract<DestructionEvent, { type: 'chip' }>))
  const rifle = (rounds: number): void => {
    for (let i = 0; i < rounds; i++) {
      world.shoot([0, Y, 6], [0, 0, -1], 2000, 7.62, 'test')
      for (let k = 0; k < 4; k++) {
        world.update(1 / 60)
        renderer.update(1 / 60)
      }
    }
  }
  /** Where a look from the street at `[x, y]` first meets the drawn tube (z), or null. */
  const firstFace = (x = 0, y = Y): number | null => {
    mesh.updateMatrixWorld(true)
    const hit = new THREE.Raycaster(new THREE.Vector3(x, y, 6), new THREE.Vector3(0, 0, -1)).intersectObject(mesh, false)[0]
    return hit ? hit.point.z : null
  }
  return { mesh, chips, rifle, firstFace }
}

describe('a block knocked out of the wall of a tube the renderer draws', () => {
  it('opens a gap through the wall: a look through it meets the bore and the far wall', () => {
    const { chips, rifle, firstFace } = build()
    expect(firstFace()).toBeCloseTo(OUTER, 2)
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    // through the middle of the block that went: past the near wall and its bore, the inside face of the far wall, or nothing when the round holed that one too
    const seen = firstFace(chip.center[0], chip.center[1])
    expect(seen === null || seen < -(OUTER - WALL) + 0.01).toBe(true)
  })

  it('draws the sides of the gap, the broken wall between the outer face and the bore, facing into it', () => {
    const { mesh, chips, rifle } = build()
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    const triangles = mesh.geometry.toNonIndexed()
    const position = triangles.getAttribute('position')
    const normal = triangles.getAttribute('normal')
    const local = chip.center[1] - Y
    let top = 0
    for (let i = 0; i + 2 < position.count; i += 3) {
      const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3
      const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3
      // the roof of the gap: in the wall, over the block, facing down into the gap
      if (normal.getY(i) < -0.9 && y > local && z > OUTER - WALL - 0.01 && z < OUTER + 0.01 && Math.abs(y) < HEIGHT / 2 - 1e-3) top++
    }
    expect(top).toBeGreaterThan(0)
  })

  it('takes the gap out of the box the wall collides as: nothing undrawn holds anything (§12)', () => {
    const { mesh, chips, rifle } = build()
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    const solids = mesh.userData.solids as Array<{ center: number[]; half: number[] }>
    const at = chip.center[1] - Y
    expect(solids.length).toBeGreaterThan(0)
    expect(solids.some((s) => Math.abs(at - s.center[1]!) < s.half[1]! && Math.abs(chip.center[2] - s.center[2]!) < s.half[2]!)).toBe(false)
  })

  it('spalls the cover round each hole: a crater one cell wide where the round went in, a wider scab where it came out of the far wall', () => {
    const { mesh, rifle } = build()
    rifle(4)
    const gaps = tubeOf(mesh.geometry)!.gaps!
    const n = 24
    const cellsOn = (ids: readonly number[], near: boolean): Array<[number, number]> =>
      ids.map((id) => [Math.floor(id / n), id % n] as [number, number]).filter(([, k]) => Math.cos(((k + 0.5) / n) * Math.PI * 2) > 0 === near)
    const off = (a: [number, number], b: [number, number]): number => Math.max(Math.abs(a[0] - b[0]), Math.min(Math.abs(a[1] - b[1]), n - Math.abs(a[1] - b[1])))
    const spalled = (gaps.spalls ?? []).map(([id]) => id)
    for (const near of [true, false]) {
      const holes = cellsOn(gaps.cells, near)
      const spalls = cellsOn(spalled, near)
      expect(holes.length).toBeGreaterThan(0)
      // every cell next to a hole lost its cover
      for (const hole of holes) for (const dr of [-1, 0, 1]) for (const ds of [-1, 0, 1]) {
        const cell: [number, number] = [hole[0] + dr, (hole[1] + ds + n) % n]
        if (holes.some((h) => off(h, cell) === 0)) continue
        expect(spalls.some((sp) => off(sp, cell) === 0)).toBe(true)
      }
      const reach = Math.max(...spalls.map((sp) => Math.min(...holes.map((h) => off(h, sp)))))
      // the face the round went in by keeps its crater to the ring round the hole; the face it came out of scabs off farther
      expect(reach).toBe(near ? 1 : 2)
    }
    expect(coincidentFacesOf(mesh as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  })

  it('a part not drawn as a tube keeps its face whole and takes the patch on it', () => {
    const { rifle, chips, firstFace } = build(false)
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    expect(firstFace(chip.center[0], chip.center[1])).toBeCloseTo(OUTER, 1)
  })
})
