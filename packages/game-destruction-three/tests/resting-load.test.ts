import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { restsOver } from '../src/engine-load'
import { PieceSystem } from '../src/pieces'
import { physicsOption } from './setup-physics'

const DT = 1 / 60

/** A box piece `half` (half sizes) with its middle at `at`. */
const box = (system: PieceSystem, id: string, at: [number, number, number], half: [number, number, number], mass: number): void => {
  const root = new THREE.Object3D()
  root.position.set(...at)
  system.create(id, root, half, new THREE.Vector3(), mass)
}

const settled = (): PieceSystem => {
  const system = new PieceSystem(THREE, { physics: physicsOption(), groundAt: () => 0, gravity: 9.81, onHardLanding: () => undefined, scene: new THREE.Scene() })
  // a seat 50 cm tall, a 20 kg board on it, a 2 kg box on the board, and a fridge standing against the seat's side
  box(system, 'seat', [0, 0.25, 0], [0.2, 0.25, 0.2], 6)
  box(system, 'board', [0, 0.55, 0], [0.5, 0.05, 0.3], 20)
  box(system, 'box', [0, 0.7, 0], [0.1, 0.1, 0.1], 2)
  box(system, 'fridge', [0.5, 0.9, 0], [0.3, 0.9, 0.3], 50)
  for (let i = 0; i < 90; i++) system.update(DT)
  return system
}

describe('the load resting on a piece (EnginePieces.loadOn)', () => {
  it('a seat under a board with a box on it carries both, 22 kg; the fridge standing beside it is no load', () => {
    const system = settled()
    const load = system.loadOn(system.get('seat')!)
    expect(load.pieces.map((p) => p.objectId).sort()).toEqual(['board', 'box'])
    expect(load.kg).toBeCloseTo(22, 6)
  })

  it('the board carries only the box, the box carries nothing, and the fridge carries nothing', () => {
    const system = settled()
    expect(system.loadOn(system.get('board')!).kg).toBeCloseTo(2, 6)
    expect(system.loadOn(system.get('box')!).kg).toBe(0)
    expect(system.loadOn(system.get('fridge')!).kg).toBe(0)
  })
})

describe('what lies over a piece (restsOver)', () => {
  const seat = { low: 0, mid: 0.25, high: 0.5 }
  it('a board on the seat lies over it; a fridge beside it, standing on the floor, does not', () => {
    expect(restsOver({ low: 0.5, mid: 0.55, high: 0.6 }, seat)).toBe(true)
    expect(restsOver({ low: 0, mid: 0.9, high: 1.8 }, seat)).toBe(false)
  })
  it('a wardrobe fallen across the seat back, its bottom at the seat, lies over it', () => {
    expect(restsOver({ low: 0.45, mid: 0.75, high: 1.05 }, seat)).toBe(true)
  })
})
