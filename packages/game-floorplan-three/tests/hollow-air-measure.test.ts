import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { describe, expect, it } from 'vitest'

import { boxesHoldingAir } from './helpers/boxes-holding-air'
import type { Solid } from './helpers/boxes-holding-air'

const RADIUS = 1
const RIM = 0.45
const WALL = 0.12
const FLOOR = 0.12
const SECTORS = 24

/** The drawn dish of the household fountain: a lathe of a closed profile (floor to the axis, wall `WALL` thick), open on top. */
const dishRoot = (): THREE.Object3D => {
  const profile = [[0, 0], [RADIUS, 0], [RADIUS, RIM], [RADIUS - WALL, RIM], [RADIUS - WALL, FLOOR], [0, FLOOR]].map(([x, y]) => new THREE.Vector2(x, y))
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 48), new THREE.MeshBasicMaterial()))
  root.updateMatrixWorld(true)
  return root
}

const held = (...solids: Solid[]): Map<string, { solid: Solid }> => new Map(solids.map((solid, i) => [`s${i}`, { solid }]))

/** What the lathe's solids are: the floor as a round slab, the wall as a ring of boxes turned about the axis, each inside the wall. */
const ringSolids = (): Solid[] => {
  const half = Math.PI / SECTORS
  const outerFace = RADIUS * Math.cos(half)
  const innerFace = RADIUS - WALL
  const wall = Array.from({ length: SECTORS }, (_, i): Solid => {
    const turn = (i + 0.5) * 2 * half
    const middle = (innerFace + outerFace) / 2
    return {
      center: [middle * Math.sin(turn), (FLOOR + RIM) / 2, middle * Math.cos(turn)],
      half: [RADIUS * Math.sin(half), (RIM - FLOOR) / 2, (outerFace - innerFace) / 2],
      rotation: [0, Math.sin(turn / 2), 0, Math.cos(turn / 2)],
    }
  })
  return [{ center: [0, FLOOR / 2, 0], half: [RADIUS, FLOOR / 2, RADIUS], rotation: [0, 0, 0, 1], round: true }, ...wall]
}

/** One mesh drawing closed boxes (`[centre x, size, outward]`): an inward box is drawn inside out, the wall of a cavity. */
const boxesRoot = (...boxes: ReadonlyArray<readonly [number, number, boolean]>): THREE.Object3D => {
  const geometries = boxes.map(([x, size, outward]) => {
    const geometry = new THREE.BoxGeometry(size, size, size).translate(x, 0, 0)
    const index = geometry.getIndex()!
    if (!outward) for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i)
      index.setX(i, index.getX(i + 2))
      index.setX(i + 2, a)
    }
    return geometry
  })
  const root = new THREE.Group()
  root.add(new THREE.Mesh(mergeGeometries(geometries)!, new THREE.MeshBasicMaterial()))
  root.updateMatrixWorld(true)
  return root
}

// CLAUDE.md §12: a ray that runs inside the drawn material from an undrawn cut end is not air; one that runs through the hollow still is
describe('the measure of air a box of the engine holds', () => {
  it('the one box over a hollow dish is flagged: its middle is open', () => {
    const oneBox: Solid = { center: [0, RIM / 2, 0], half: [RADIUS, RIM / 2, RADIUS], rotation: [0, 0, 0, 1] }
    expect(boxesHoldingAir(dishRoot(), held(oneBox)).length).toBeGreaterThan(0)
  })

  it('the ring of boxes inside the dish wall and its round floor are not flagged', () => {
    expect(boxesHoldingAir(dishRoot(), held(...ringSolids()))).toEqual([])
  })

  it('a box over an open shaft is flagged', () => {
    const root = new THREE.Group()
    root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1, 24, 1, true), new THREE.MeshBasicMaterial()))
    root.updateMatrixWorld(true)
    const shaft: Solid = { center: [0, 0, 0], half: [0.3, 0.5, 0.3], rotation: [0, 0, 0, 1] }
    expect(boxesHoldingAir(root, held(shaft)).length).toBeGreaterThan(0)
  })

  it('a box wholly inside a closed drawn solid holds material, not air', () => {
    const root = new THREE.Group()
    root.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial()))
    root.updateMatrixWorld(true)
    const inside: Solid = { center: [0, 0, 0], half: [0.8, 0.8, 0.8], rotation: [0, 0, 0, 1] }
    expect(boxesHoldingAir(root, held(inside))).toEqual([])
  })

  // the parity of the crossings read even inside two closed shells of one mesh that overlap (a branch drawn into its trunk) and took the wood for air: the winding number is 2 there
  it('a box inside two closed shells of one mesh that overlap holds material, not air', () => {
    const inBoth: Solid = { center: [0.5, 0, 0], half: [0.35, 0.8, 0.8], rotation: [0, 0, 0, 1] }
    expect(boxesHoldingAir(boxesRoot([0, 2, true], [1, 2, true]), held(inBoth))).toEqual([])
  })

  it('a box in a closed cavity of one mesh (a shell inside out within a shell) is flagged: the mesh winds round it 0 times', () => {
    const inCavity: Solid = { center: [0, 0, 0], half: [0.4, 0.4, 0.4], rotation: [0, 0, 0, 1] }
    expect(boxesHoldingAir(boxesRoot([0, 2, true], [0, 1.6, false]), held(inCavity)).length).toBeGreaterThan(0)
  })

  // a shell of leaves has leaves of one face half inside it: a ray from inside crosses one and its count of crossings reads even, but the leaf covers little of the sky round the point
  it('a box inside a closed shell that a leaf of one face crosses holds material, not air', () => {
    const shell = new THREE.BoxGeometry(2, 2, 2)
    const leaf = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).translate(0.3, 0, 0)
    const root = new THREE.Group()
    root.add(new THREE.Mesh(mergeGeometries([shell, leaf])!, new THREE.MeshBasicMaterial()))
    root.updateMatrixWorld(true)
    const inside: Solid = { center: [0, 0, 0], half: [0.6, 0.6, 0.6], rotation: [0, 0, 0, 1] }
    expect(boxesHoldingAir(root, held(inside))).toEqual([])
  })
})
