import type { DrawnCollider } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'

import { createVehicleColliders } from '../src'
import { build } from './vehicle-colliders-support'

afterEach(() => new Promise((resolve) => setImmediate(resolve)))

/** The box around a piece in the frame: its triangles with their `frame` applied, or its turned box's corners. */
const boundsOf = (piece: DrawnCollider): THREE.Box3 => {
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  const mesh = piece.mesh
  if (!mesh) {
    const turn = new THREE.Quaternion(...piece.rotation)
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      box.expandByPoint(point.set(sx * piece.half[0], sy * piece.half[1], sz * piece.half[2]).applyQuaternion(turn).add(new THREE.Vector3(...piece.center)))
    }
    return box
  }
  const frame = mesh.frame
  const matrix = frame ? new THREE.Matrix4().compose(new THREE.Vector3(...frame.position), new THREE.Quaternion(...frame.rotation), new THREE.Vector3(1, 1, 1)) : new THREE.Matrix4()
  for (let i = 0; i < mesh.vertices.length; i += 3) box.expandByPoint(point.set(mesh.vertices[i]!, mesh.vertices[i + 1]!, mesh.vertices[i + 2]!).applyMatrix4(matrix))
  return box
}

/** The box around every piece of each part: what a part collides with, however its triangles fall into pieces (they go by the cell of the car they are in). */
const partBounds = (pieces: readonly DrawnCollider[]): Map<string, THREE.Box3> => {
  const out = new Map<string, THREE.Box3>()
  for (const piece of pieces) {
    const box = out.get(piece.id) ?? new THREE.Box3()
    out.set(piece.id, box.union(boundsOf(piece)))
  }
  return out
}

/** The drawn car tilted and lifted in its frame, as a blast under it rocks the body: every mesh of it moves alike. */
const rock = (body: THREE.Object3D, frame: THREE.Object3D): void => {
  body.rotation.x += 0.12
  body.rotation.z -= 0.08
  body.position.y += 0.07
  frame.updateMatrixWorld(true)
}

describe('a posed part keeps its triangles and moves (a body rocked by a blast, a wheel on its spring)', () => {
  for (const [what, posedOf] of [
    ['the whole body', (vehicle: ReturnType<typeof build>['vehicle']) => vehicle.vehicle.vehicle as THREE.Object3D],
    ['a wheel', (vehicle: ReturnType<typeof build>['vehicle']) => vehicle.objectsOf('wheel_front_right')[0]!],
  ] as const) {
    it(`${what}: the posed pieces are the very triangles they were, placed where they went, where a fresh build puts them`, () => {
      const { vehicle, frame, dispose } = build('midsize_sedan')
      const colliders = createVehicleColliders(THREE, vehicle, frame)
      const before = new Map(colliders.pieces().map((piece) => [piece.key, piece]))
      const posed = posedOf(vehicle)
      const inFrame = (): THREE.Matrix4 => new THREE.Matrix4().copy(frame.matrixWorld).invert().multiply(posed.matrixWorld)
      const was = inFrame()
      rock(posed, frame)
      // the move of the posed object in the frame, from the scene: what every piece of it went through
      const move = inFrame().multiply(was.invert())
      const moveTurn = new THREE.Quaternion().setFromRotationMatrix(move)
      const after = colliders.pieces()
      let placedMeshes = 0
      for (const piece of after) {
        const was = before.get(piece.key)
        if (!was || piece === was) continue
        // its box is the old one moved: the centre carried, the turn put after the box's own
        const centre = new THREE.Vector3(...was.center).applyMatrix4(move)
        expect(new THREE.Vector3(...piece.center).distanceTo(centre), `${piece.key}`).toBeLessThan(1e-4)
        const turned = new THREE.Quaternion(...was.rotation).premultiply(moveTurn)
        expect(Math.abs(new THREE.Quaternion(...piece.rotation).dot(turned)), `${piece.key}`).toBeGreaterThan(1 - 1e-6)
        if (!piece.mesh) continue
        // moved, not made again: the same arrays, with the place they are in now
        expect(piece.mesh.vertices, `${piece.key}`).toBe(was.mesh!.vertices)
        expect(piece.mesh.indices).toBe(was.mesh!.indices)
        expect(piece.mesh.frame).toBeDefined()
        // its box went with it: every placed vertex inside the moved box (a turn applied in the wrong order puts them out of it)
        const toBox = new THREE.Matrix4().compose(new THREE.Vector3(...piece.center), new THREE.Quaternion(...piece.rotation), new THREE.Vector3(1, 1, 1)).invert()
        const place = new THREE.Matrix4().compose(new THREE.Vector3(...piece.mesh.frame!.position), new THREE.Quaternion(...piece.mesh.frame!.rotation), new THREE.Vector3(1, 1, 1))
        const local = new THREE.Vector3()
        for (let i = 0; i < piece.mesh.vertices.length; i += 3) {
          local.set(piece.mesh.vertices[i]!, piece.mesh.vertices[i + 1]!, piece.mesh.vertices[i + 2]!).applyMatrix4(place).applyMatrix4(toBox)
          expect(Math.abs(local.x) <= piece.half[0] + 1e-4 && Math.abs(local.y) <= piece.half[1] + 1e-4 && Math.abs(local.z) <= piece.half[2] + 1e-4, `${piece.key}`).toBe(true)
        }
        placedMeshes++
      }
      // each part where the triangles made again where it is now lie, to the centimetre they are coarsened to
      const placed = partBounds(after)
      const remade = partBounds(createVehicleColliders(THREE, vehicle, frame).pieces())
      expect([...placed.keys()].sort()).toEqual([...remade.keys()].sort())
      for (const [part, box] of placed) {
        const made = remade.get(part)!
        expect(box.min.distanceTo(made.min), part).toBeLessThan(0.03)
        expect(box.max.distanceTo(made.max), part).toBeLessThan(0.03)
      }
      expect(placedMeshes).toBeGreaterThan(0)
      dispose()
    }, 60000)
  }

  it('a piece whose meshes moved apart (a hood lifted off the shell under it), a dented one, or a car that makes hulls makes its triangles again', () => {
    const { vehicle, frame, dispose } = build('midsize_sedan')
    const hulled = createVehicleColliders(THREE, vehicle, frame, { hulls: true })
    const plain = createVehicleColliders(THREE, vehicle, frame)
    const meshesOf = (pieces: readonly DrawnCollider[], id: string): DrawnCollider[] => pieces.filter((piece) => piece.id === id && piece.mesh)
    const hulledBefore = meshesOf(hulled.pieces(), 'wheel_front_right')
    const hoodBefore = meshesOf(plain.pieces(), 'hood')
    rock(vehicle.objectsOf('wheel_front_right')[0]!, frame)
    // hulls are made of the triangles where they are
    const hulledAfter = meshesOf(hulled.pieces(), 'wheel_front_right')
    expect(hulledAfter.length).toBeGreaterThan(0)
    for (const piece of hulledAfter) {
      expect(hulledBefore.some((was) => was.mesh!.vertices === piece.mesh!.vertices)).toBe(false)
      expect(piece.mesh!.frame).toBeUndefined()
    }
    rock(vehicle.objectsOf('hood')[0]!, frame)
    const lifted = meshesOf(plain.pieces(), 'hood').filter((piece) => !hoodBefore.includes(piece))
    expect(lifted.length).toBeGreaterThan(0)
    expect(lifted.some((piece) => piece.mesh!.frame === undefined && !hoodBefore.some((was) => was.mesh!.vertices === piece.mesh!.vertices))).toBe(true)
    const beforeDent = meshesOf(plain.pieces(), 'bumper_front')
    vehicle.crumple(vehicle.partWorldCenter('bumper_front'), [-1, 0, 0], 0.3)
    const dented = meshesOf(plain.pieces(), 'bumper_front')
    expect(dented.some((piece) => piece.mesh!.frame === undefined && !beforeDent.some((was) => was.mesh!.vertices === piece.mesh!.vertices))).toBe(true)
    dispose()
  }, 60000)
})
