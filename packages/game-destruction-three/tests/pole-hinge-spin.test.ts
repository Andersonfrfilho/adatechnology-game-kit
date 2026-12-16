import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec, DestructionEvent, Vec3 } from '@adatechnology/game-destruction'

import type { KitEnergyOver } from '../src/kit-energy'
import { createDestructionRenderer } from '../src/renderer'
import type { Piece } from '../src/types'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
const EARLY_STEPS = 6
const EARLY_GAIN = 4.5
const MAST_HEIGHT = 8.0
const MAST_RADIUS = 0.11

const cornerSpeed = (piece: Piece): number => {
  const turn = new THREE.Vector3(...piece.angularVelocity).applyQuaternion(piece.root.quaternion.clone().invert())
  const [hx, hy, hz] = piece.halfExtents
  let fastest = 0
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) fastest = Math.max(fastest, turn.clone().cross(new THREE.Vector3(sx * hx, sy * hy, hz)).length())
  return fastest
}

const tilt = (piece: Piece): number => {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(piece.root.getWorldQuaternion(new THREE.Quaternion()))
  return (Math.acos(Math.min(1, up.y)) * 180) / Math.PI
}

const heldBy = (piece: Piece): number => (piece as Piece & { hinge?: { plastic?: { moment: number } } }).hinge?.plastic?.moment ?? 0

const flangedMastSpec = (): DestructibleSpec => ({
  name: 'flanged_mast_8m',
  fixed: true,
  parts: [
    {
      id: 'base_plate',
      material: 'steel',
      shape: { kind: 'box', size: [0.35, 0.02, 0.35] },
      position: [0, 0.01, 0],
      thickness: 0.02,
      anchored: true,
      structure: { role: 'foundation' },
    },
    {
      id: 'mast_shaft',
      material: 'steel',
      shape: { kind: 'cylinder', radius: MAST_RADIUS, height: MAST_HEIGHT },
      position: [0, 0.022 + MAST_HEIGHT / 2, 0],
      thickness: 0.004,
      fill: 0.15,
      structure: { role: 'column' },
    },
  ],
  joints: [{ id: 'mast_shaft~base_plate', a: 'mast_shaft', b: 'base_plate', kind: 'weld' }],
})

describe('tall 8m cylindrical flanged steel mast plastic hinge in Jolt', () => {
  it('leans steadily on its plastic hinge with early fastest-corner speed gain below EARLY_GAIN (4.5 m/s)', () => {
    const world = createDestruction({ seed: 2 })
    const scene = new THREE.Scene()
    const overs: KitEnergyOver[] = []
    const renderer = createDestructionRenderer(THREE, {
      physics: physicsOption(),
      scene,
      world,
      eventBudgetMs: Infinity,
      onKitEnergy: (over) => overs.push(over),
    })

    const spec = flangedMastSpec()
    world.add(spec, { id: 'pole', position: [0, 0, 0] })
    const root = new THREE.Group()
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.02, 0.35))
    baseMesh.position.set(...(spec.parts[0]!.position as Vec3))
    const mastMesh = new THREE.Mesh(new THREE.CylinderGeometry(MAST_RADIUS, MAST_RADIUS, MAST_HEIGHT, 12))
    mastMesh.position.set(...(spec.parts[1]!.position as Vec3))
    root.add(baseMesh, mastMesh)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('pole', root, { parts: { base_plate: baseMesh, mast_shaft: mastMesh } })

    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))

    const stepFrames = (frames: number) => {
      for (let f = 0; f < frames; f++) {
        world.update(STEP)
        renderer.update(STEP)
      }
    }

    stepFrames(30)

    const shootMast = (i: number) => world.shoot([0.012 * ((i % 5) - 2), 1.5 + 0.005 * (i % 3), 5], [0, 0, -1], 2000, 7.62, 'test')

    let shotIndex = 0
    for (; shotIndex < 40 && !events.some((e) => e.type === 'yield'); shotIndex++) {
      shootMast(shotIndex)
      stepFrames(3)
    }

    expect(events.some((e) => e.type === 'yield'), 'mast yields under holes').toBe(true)
    const leaning = renderer.pieces().find((p) => p.objectId !== 'pole')!
    expect(leaning, 'mast shaft detached onto plastic hinge').toBeDefined()

    // Measure early corner speed gain across the first EARLY_STEPS right after yielding
    const baseline = cornerSpeed(leaning)
    let maxEarlyGain = 0
    for (let f = 0; f < EARLY_STEPS; f++) {
      stepFrames(1)
      maxEarlyGain = Math.max(maxEarlyGain, cornerSpeed(leaning) - baseline)
    }
    expect(maxEarlyGain, 'no constraint-jerk spin spike on step 1').toBeLessThan(EARLY_GAIN)

    // Shoot remaining steel section so the mast leans down smoothly under its own weight
    const angles: number[] = []
    for (let k = 0; k < 120 && tilt(leaning) < 60; k++) {
      if (heldBy(leaning) > 0) shootMast(shotIndex++)
      stepFrames(6)
      angles.push(tilt(leaning))
    }

    const started = angles.findIndex((a) => a > 3)
    expect(started, 'mast begins leaning').toBeGreaterThanOrEqual(0)
    expect(angles.at(-1)!, 'mast leans past 60 degrees').toBeGreaterThan(60)
    const intermediate = angles.slice(started).filter((a) => a > 5 && a < 55)
    expect(intermediate.length, 'passes through intermediate angles smoothly').toBeGreaterThan(1)
    expect(overs, 'no kit energy violation').toEqual([])
    renderer.dispose()
  })
})
