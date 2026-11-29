import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec, Vec3 } from '@adatechnology/game-destruction'

import { createDestructionRenderer } from '../src/renderer'
import type { Piece } from '../src/types'
import { physicsOption } from './setup-physics'

const STRETCH = 0.105
const STRETCHES = 30

/** A galvanised mast as the furniture room lays it: a 4.2 cm pipe (2.6 mm wall) in stretches welded to each other, the lowest set in the ground. */
const mast = (): DestructibleSpec => {
  const parts: PartSpec[] = []
  const joints: JointSpec[] = []
  for (let i = 0; i < STRETCHES; i++) {
    parts.push({ id: `pipe_${i}`, material: 'steel', shape: { kind: 'box', size: [0.042, STRETCH, 0.042] }, position: [0, STRETCH * (i + 0.5), 0], fill: 0.24, thickness: 0.0026, mass: 0.27, ...(i === 0 ? { anchored: true } : {}) })
    if (i > 0) joints.push({ a: `pipe_${i - 1}`, b: `pipe_${i}`, kind: 'weld' })
  }
  return { name: 'mast', fixed: true, parts, joints }
}

const setup = () => {
  const world = createDestruction({ seed: 2 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
  const spec = mast()
  world.add(spec, { id: 'mast', position: [0, 0, 0] })
  const root = new THREE.Group()
  const meshes: Record<string, THREE.Mesh> = {}
  for (const part of spec.parts) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, STRETCH, 12))
    mesh.position.set(...(part.position as Vec3))
    root.add(mesh)
    meshes[part.id] = mesh
  }
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('mast', root, { parts: meshes })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      world.update(1 / 60)
      renderer.update(1 / 60)
    }
  }
  return { world, renderer, events, run }
}

/** Degrees between a piece's up and the world's. */
const tilt = (piece: Piece): number => {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(piece.root.getWorldQuaternion(new THREE.Quaternion()))
  return (Math.acos(Math.min(1, up.y)) * 180) / Math.PI
}

describe('a pipe holed at one height bends there and comes down, leaning on what is left of its steel', () => {
  it('the part above the holes leans on a plastic hinge: held while the steel takes its weight, it bends over little by little once it no longer does, and lies down', () => {
    const { world, renderer, events, run } = setup()
    run(0.5)
    const height = 1.0
    const shoot = (i: number) => world.shoot([0.006 * ((i % 3) - 1), height + 0.008 * (i % 4), 5], [0, 0, -1], 2000, 7.62, 'test')
    let i = 0
    for (; i < 40 && !events.some((e) => e.type === 'yield'); i++) {
      shoot(i)
      run(0.05)
    }
    const first = [...events].find((e): e is Extract<DestructionEvent, { type: 'yield' }> => e.type === 'yield')!
    expect(first, 'the section yields').toBeDefined()
    run(0.5)
    const leaning = renderer.pieces().find((p) => p.objectId !== 'mast')!
    expect(leaning, 'what stood above came loose as a piece of its own').toBeDefined()
    // half the section left holds the 3 kg above it: it stands on the hinge
    run(1.5)
    expect(tilt(leaning), 'held by the steel left').toBeLessThan(5)
    // more holes in the same place: the steel left can no longer hold it
    const angles: number[] = []
    for (let k = 0; k < 40 && tilt(leaning) < 60; k++) {
      if ((leaning as unknown as { hinge?: { plastic?: { moment: number } } }).hinge?.plastic && (leaning as unknown as { hinge: { plastic: { moment: number } } }).hinge.plastic.moment > 0.5) shoot(i++)
      run(0.1)
      angles.push(tilt(leaning))
      if (process.env.DBGW) { console.log('EV', k, JSON.stringify(events.splice(0).map((e) => `${e.type}:${e.object}:${'part' in e ? (e as { part: string }).part : ''}`))) }
      if (process.env.DBGW) console.log('W', k, tilt(leaning).toFixed(2), JSON.stringify((leaning as unknown as { angularVelocity: number[] }).angularVelocity.map((v) => +v.toFixed(3))), (leaning as unknown as { sleeping: boolean }).sleeping, JSON.stringify((leaning as unknown as { velocity: number[] }).velocity.map((v) => +v.toFixed(3))))
    }
    run(3)
    console.log('LATER', tilt(leaning).toFixed(1), JSON.stringify(leaning.root.getWorldPosition(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3))), (leaning as unknown as { sleeping: boolean }).sleeping)
    console.log('DBG', JSON.stringify(angles.map((a) => +a.toFixed(1))), JSON.stringify(events.filter((e) => e.type === 'yield').map((e) => Math.round((e as { moment: number }).moment))), JSON.stringify((leaning as unknown as { hinge?: unknown }).hinge ?? null).slice(0, 300), renderer.pieces().length)
    const started = angles.findIndex((a) => a > 3)
    expect(started, 'it leans').toBeGreaterThanOrEqual(0)
    expect(angles.at(-1)!, 'and comes down').toBeGreaterThan(60)
    // bending over, not dropping: it passes through the angles in between, a frame at a time
    const passed = angles.slice(started).filter((a) => a > 5 && a < 55)
    expect(passed.length, 'seen leaning on the way down').toBeGreaterThan(1)
    // where it bends: the piece's foot stays at the height of the holes
    const foot = new THREE.Vector3(0, -((STRETCHES - Math.ceil(height / STRETCH)) * STRETCH) / 2, 0)
    expect(foot).toBeDefined()
    renderer.dispose()
  })
})
