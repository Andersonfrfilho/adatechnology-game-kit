import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDestructionRenderer } from '../src/renderer'
import type { PieceBody } from '../src/internal'
import { FakeWorld, mat, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const G = 9.81
const STEP = 1 / 60
/** The least rolling resistance a roller meets on the default floor (the floor's C_rr; the pair takes the larger), and a solid cylinder's moment share (k = 1/2). */
const FLOOR_ROLLING = 0.015
const SOLID_CYLINDER = 0.5
const SPEED = 1
/** By rolling resistance alone it stops within v (1 + k) / (C_rr g), and within v² (1 + k) / (2 C_rr g) of where it started: the same for every size. */
const STOP_SECONDS = (SPEED * (1 + SOLID_CYLINDER)) / (FLOOR_ROLLING * G)
const STOP_DISTANCE = (SPEED * SPEED * (1 + SOLID_CYLINDER)) / (2 * FLOOR_ROLLING * G)

/**
 * A steel knob drawn as a cylinder turned off the piece's axes (as a valve knob of a shower is cut off it): the piece is round only by its part, not by its own `round`.
 * Radius 0.5 cm to 8 cm, as long as it is across; thrown along the floor at `SPEED`.
 */
const rollKnob = (radius: number, turned: boolean): { piece: PieceBody; travelled: () => number; stopped: () => boolean } => {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  world.materials.set('steel', mat('steel', { density: 7850, tags: ['metal'], fracture: 'none' }))
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
  world.addObject('knob', [partState('body', 'steel', { mass: 7850 * Math.PI * radius * radius * 2 * radius })])
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 2 * radius, 24))
  // lying, its axis along z; turned a further 0.4 rad about y, off both floor axes
  mesh.rotation.set(Math.PI / 2, turned ? 0.4 : 0, 0, 'YXZ')
  const root = new THREE.Group()
  root.add(mesh)
  root.position.set(0, radius + 0.002, 0)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('knob', root, { parts: { body: mesh } })
  const across = turned ? [Math.cos(0.4), 0, -Math.sin(0.4)] : [1, 0, 0]
  const piece = renderer.makePiece('knob', { velocity: [across[0]! * SPEED, 0, across[2]! * SPEED] }) as PieceBody
  const start = root.position.clone()
  let clock = 0
  const travelled = (): number => Math.hypot(root.position.x - start.x, root.position.z - start.z)
  return {
    piece,
    travelled,
    stopped: () => {
      for (; clock < STOP_SECONDS + 1; clock += STEP) renderer.update(STEP)
      return piece.sleeping || Math.hypot(...piece.velocity) + Math.hypot(...piece.angularVelocity) * radius < 1e-3
    },
  }
}

describe('a piece made only of cylinders rolls to a stop by its rolling resistance, whatever its size', () => {
  for (const radius of [0.005, 0.012, 0.03, 0.08]) {
    for (const turned of [false, true]) {
      it(`a knob of ${radius * 100} cm radius${turned ? ', its axis off the floor axes,' : ''} stops within ${STOP_SECONDS.toFixed(1)} s and ${STOP_DISTANCE.toFixed(1)} m`, () => {
        const knob = rollKnob(radius, turned)
        expect(knob.stopped()).toBe(true)
        expect(knob.travelled()).toBeLessThan(STOP_DISTANCE)
      })
    }
  }
})
