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

  it('a cylinder inside a branch where a twig runs sunk in it, both closed and drawn in one mesh, holds material, not air', () => {
    const branch = new THREE.CylinderGeometry(0.1, 0.1, 1, 16)
    const twig = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 16).translate(0.06, 0, 0)
    const root = new THREE.Group()
    root.add(new THREE.Mesh(mergeGeometries([branch, twig])!, new THREE.MeshBasicMaterial()))
    root.updateMatrixWorld(true)
    const inside: Solid = { center: [0, 0, 0], half: [0.09, 0.45, 0.09], rotation: [0, 0, 0, 1], round: true }
    expect(boxesHoldingAir(root, held(inside))).toEqual([])
  })

  it('a cylinder down an open pipe beside a closed one in the same mesh is still flagged', () => {
    const pipe = new THREE.CylinderGeometry(0.1, 0.1, 1, 16, 1, true)
    const post = new THREE.CylinderGeometry(0.1, 0.1, 1, 16).translate(0.5, 0, 0)
    const root = new THREE.Group()
    root.add(new THREE.Mesh(mergeGeometries([pipe.toNonIndexed(), post.toNonIndexed()])!, new THREE.MeshBasicMaterial()))
    root.updateMatrixWorld(true)
    const down: Solid = { center: [0, 0, 0], half: [0.09, 0.45, 0.09], rotation: [0, 0, 0, 1], round: true }
    expect(boxesHoldingAir(root, held(down)).length).toBeGreaterThan(0)
  })
})
