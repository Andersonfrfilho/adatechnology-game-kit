import * as THREE from 'three'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import { markKitOrigin } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { createDestructionRenderer } from '../src/renderer'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
const TOP_Y = 0.78
/** Muzzle energy (J) of the room's 9 mm pistol round. */
const PISTOL_JOULES = 500

/**
 * A long table of the catalogue's kind: a top on four corner legs that only stand on the floor. It is 1.2 m deep: the weight of a table is high in its top, and a
 * 0.9 m one that the crate takes down lands on the corner with its weight a few cm inside its long side; the turn it carries takes it on over that side onto its top
 * (on the crate), as a real one would, and which corner ends lower is then not the one over the leg that went.
 */
const tableSpec = (): DestructibleSpec => ({
  name: 'long_table',
  tags: ['furniture'],
  parts: [
    { id: 'top', material: 'wood_hard', shape: { kind: 'box', size: [2.4, 0.04, 1.2] }, position: [0, TOP_Y - 0.02, 0] },
    ...([[-1.15, -0.55], [-1.15, 0.55], [1.15, -0.55], [1.15, 0.55]] as const).map(([x, z], i) => ({
      id: `leg_${i + 1}`,
      material: 'wood_hard',
      shape: { kind: 'box' as const, size: [0.05, TOP_Y - 0.04, 0.05] as [number, number, number] },
      position: [x, (TOP_Y - 0.04) / 2, z] as [number, number, number],
      anchored: true,
    })),
  ],
  joints: [1, 2, 3, 4].map((i) => ({ a: `leg_${i}`, b: 'top', kind: 'screw' as const })),
})

/** A heavy crate the host lets only a strong push move (`shoveable`): while nothing moves it, it is no piece. */
const crateSpec = (): DestructibleSpec => ({ name: 'crate', parts: [{ id: 'box', material: 'wood_hard', shape: { kind: 'box', size: [0.5, 0.4, 0.5] }, position: [0, 0.2, 0] }] })

const meshesOf = (spec: DestructibleSpec): { root: THREE.Group; parts: Record<string, THREE.Mesh> } => {
  const root = new THREE.Group()
  const parts: Record<string, THREE.Mesh> = {}
  for (const p of spec.parts) {
    if (p.shape.kind !== 'box') continue
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...p.shape.size), new THREE.MeshStandardMaterial())
    mesh.position.set(...p.position)
    root.add(mesh)
    parts[p.id] = mesh
  }
  return { root, parts }
}

/** The table with the crate on its top over the end of `leg_1`; that leg is broken and the scene runs `seconds`. */
function legShotUnderCrate(seconds: number): { legBroken: boolean; crateIsPiece: boolean; crateDrop: number; tableTilt: number; cornerDrop: number } {
  const scene = new THREE.Scene()
  const world = createDestruction({ seed: 3 })
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, shoveable: (id) => id === 'crate' })
  const table = tableSpec()
  world.add(table, { id: 'table' })
  const drawn = meshesOf(table)
  markKitOrigin(drawn.root, { owner: 'test', kind: 'furniture', id: 'long_table' })
  scene.add(drawn.root)
  drawn.root.updateMatrixWorld(true)
  renderer.bind('table', drawn.root, { parts: drawn.parts })
  const crate = crateSpec()
  const at: [number, number, number] = [-0.8, TOP_Y, -0.1]
  world.add(crate, { id: 'crate', position: at })
  const box = meshesOf(crate)
  box.root.position.set(...at)
  scene.add(box.root)
  box.root.updateMatrixWorld(true)
  renderer.bind('crate', box.root, { parts: box.parts })
  for (let t = 0; t < 0.5; t += STEP) {
    world.update(STEP)
    renderer.update(STEP)
  }
  const crateY = box.root.position.y
  // 9 mm rounds into the leg at one height, as the room's pistol fires them, until it breaks there
  for (let shot = 0; shot < 12 && world.part('table', 'leg_1')?.status !== 'broken'; shot++) {
    world.shoot([-1.15, 0.35, -2], [0, 0, 1], PISTOL_JOULES, 9, 'test')
    world.update(STEP)
    renderer.update(STEP)
  }
  const legBroken = world.part('table', 'leg_1')?.status === 'broken'
  for (let t = 0; t < seconds; t += STEP) {
    world.update(STEP)
    renderer.update(STEP)
  }
  const q = drawn.root.quaternion
  const corner = (x: number, z: number): number => new THREE.Vector3(x, TOP_Y, z).applyMatrix4(drawn.root.matrixWorld).y
  drawn.root.updateMatrixWorld(true)
  return {
    legBroken,
    cornerDrop: corner(1.2, 0.6) - corner(-1.2, -0.6),
    crateIsPiece: renderer.piece('crate') !== null,
    crateDrop: crateY - box.root.position.y,
    tableTilt: (2 * Math.acos(Math.min(1, Math.abs(q.w))) * 180) / Math.PI,
  }
}

describe('what rests on something that comes loose rides it', () => {
  it('a heavy crate standing on a table whose leg under it is shot off with a pistol goes down with the table: a body on what moves, not a fixed block holding the table up', () => {
    const { legBroken, crateIsPiece, crateDrop, tableTilt, cornerDrop } = legShotUnderCrate(3)
    expect(legBroken).toBe(true)
    // it goes over toward the leg that went: the corner of the top over it ends lower than the one across from it
    expect(cornerDrop).toBeGreaterThan(0.2)
    expect(crateIsPiece).toBe(true)
    // the corner of the top under the crate goes to the floor: the crate comes down with it
    expect(crateDrop).toBeGreaterThan(0.2)
    expect(tableTilt).toBeGreaterThan(20)
  })
})
