import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import { coincidentFacesOf, tubeGeometry, tubeOf } from '@adatechnology/game-shapes-three'
import type { DestructibleSpec, DestructionEvent } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { severMesh } from '../src/sever-mesh'
import { craterTubeMesh } from '../src/tube-hole'
import { Visuals } from '../src/visual'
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

  it('draws the broken wall round the gap, between the outer face and the bore, so the gap has an edge and not a square cut', () => {
    const { mesh, chips, rifle } = build()
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    const position = mesh.geometry.getAttribute('position')
    const local = chip.center[1] - Y
    let inWall = 0
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i))
      // a point of the drawing inside the wall's thickness, near the block that went: the faces sunk towards the gap and meeting at its edge
      if (Math.abs(position.getY(i) - local) < 0.06 && position.getZ(i) > 0 && r > OUTER - WALL + 0.005 && r < OUTER - 0.005) inWall++
    }
    expect(inWall).toBeGreaterThan(20)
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

  it('leaves each round its own crater where it went in and a wider scab where it came out, in the faces they are on', () => {
    const { mesh, rifle } = build()
    rifle(4)
    const craters = tubeOf(mesh.geometry)!.gaps!.craters ?? []
    // the near wall: entered from the street (its outer face), scabbed into the bore; the far wall: entered from the bore, scabbed out of its outer face
    const near = craters.filter((c) => Math.cos(c.angle) > 0)
    const far = craters.filter((c) => Math.cos(c.angle) < 0)
    const entry = near.filter((c) => c.face === 1)
    const scab = near.filter((c) => c.face === -1)
    expect(entry.length).toBeGreaterThanOrEqual(1)
    expect(scab.length).toBeGreaterThan(0)
    expect(Math.min(...scab.map((c) => c.radius))).toBeGreaterThan(Math.max(...entry.map((c) => c.radius)))
    expect(far.some((c) => c.face === -1)).toBe(true)
    // the street sees the craters: the outer face round the shot is sunk, not flat
    const position = mesh.geometry.getAttribute('position')
    let sunk = 0
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i))
      if (position.getZ(i) > 0.1 && Math.abs(position.getX(i)) < 0.05 && r < OUTER * Math.cos(Math.PI / 24) - 0.005 && r > OUTER - WALL + 0.005) sunk++
    }
    expect(sunk).toBeGreaterThan(20)
    expect(coincidentFacesOf(mesh as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  })

  it('a part not drawn as a tube keeps its face whole and takes the patch on it', () => {
    const { rifle, chips, firstFace } = build(false)
    rifle(4)
    const chip = chips.find((c) => !c.torn)!
    expect(firstFace(chip.center[0], chip.center[1])).toBeCloseTo(OUTER, 1)
  })
})

describe('a tube cut through', () => {
  it('stays a tube on each side, where it stood, and a round on it later leaves its round crater, not a block cut out', () => {
    const visuals = new Visuals(THREE, false, 1000)
    const below = tubeMesh(true)
    const above = below.clone(false)
    above.geometry = below.geometry.clone()
    const root = new THREE.Group()
    root.add(below, above)
    root.updateMatrixWorld(true)
    // a crater before the cut, on the side that stays below
    const low = visuals.makeMeshVis(below, 'pole')
    const high = visuals.makeMeshVis(above, 'pole')
    expect(craterTubeMesh(THREE, low, [0, 0.2, OUTER], 0.0076, false)).toBe(true)
    // cut at 0.5 m: below keeps [0, 0.5], above [0.5, 1.2]
    expect(severMesh(THREE, low, [0, 0.5, 0], [0, 1, 0])).toBe(true)
    expect(severMesh(THREE, high, [0, 0.5, 0], [0, -1, 0])).toBe(true)
    for (const [mesh, from, to] of [[below, 0, 0.5], [above, 0.5, 1.2]] as const) {
      expect(tubeOf(mesh.geometry), 'still a tube').not.toBeNull()
      mesh.updateWorldMatrix(true, false)
      const box = new THREE.Box3().setFromObject(mesh)
      expect(box.min.y).toBeCloseTo(from, 4)
      expect(box.max.y).toBeCloseTo(to, 4)
    }
    // the crater made before the cut is still on the side it was on
    expect(tubeOf(below.geometry)!.gaps?.craters).toHaveLength(1)
    expect(tubeOf(above.geometry)!.gaps?.craters ?? []).toHaveLength(0)
    // and a round on the piece above leaves a crater of the tube where it hit (world 0.9 m)
    above.updateMatrixWorld(true)
    expect(craterTubeMesh(THREE, high, [0, 0.9, OUTER], 0.0076, false)).toBe(true)
    const crater = tubeOf(above.geometry)!.gaps!.craters![0]!
    const tube = tubeOf(above.geometry)!
    expect(crater.y + (tube.offset ?? 0) + Y).toBeCloseTo(0.9, 4)
    expect(new THREE.Box3().setFromObject(above).min.y).toBeCloseTo(0.5, 3)
  })
})
