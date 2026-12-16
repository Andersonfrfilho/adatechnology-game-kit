import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec } from '@adatechnology/game-destruction'
import { createVfx } from '@adatechnology/game-vfx'
import { createDestructionRenderer } from '../src/renderer'
import { physicsOption } from './setup-physics'

/** A gate leaf of 1.5 mm sheet steel and a steel tube (a mast), each standing on its own, painted. */
const sheet = (): DestructibleSpec => ({
  name: 'leaf', fixed: true,
  parts: [{ id: 'leaf', material: 'steel', shape: { kind: 'box', size: [1, 1.6, 0.0015] }, position: [0, 0.8, 0], mass: 19, anchored: true }],
})
const tube = (): DestructibleSpec => ({
  name: 'mast', fixed: true,
  parts: [{ id: 'mast', material: 'steel', shape: { kind: 'cylinder', radius: 0.05, height: 3 }, position: [0, 1.5, 0], mass: 22, anchored: true }],
})

/** Rifle rounds (5.56, 1.7 kJ) at the front of `spec`, drawn by `geometry`; what the renderer played and the sounds it asked for, per round. */
function shoot(spec: DestructibleSpec, geometry: THREE.BufferGeometry, y: number, rounds: number) {
  const world = createDestruction({ seed: 5 })
  world.add(spec, { id: 'o' })
  const scene = new THREE.Scene()
  const root = new THREE.Group()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x2e5a3a }))
  mesh.position.y = y
  root.add(mesh)
  scene.add(root)
  root.updateMatrixWorld(true)
  const vfx = createVfx({ areaCap: false })
  const play = vi.spyOn(vfx, 'play')
  const burst = vi.spyOn(vfx, 'burst')
  const sounds: Array<readonly string[]> = []
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, vfx, eventBudgetMs: Infinity, onSound: (key, _p, _v, detail) => sounds.push([key, ...(detail?.keys ?? [])]) })
  renderer.bind('o', root, { parts: { [spec.parts[0]!.id]: mesh } })
  const events = new Set<string>()
  world.on('*', (ev) => events.add(ev.type))
  for (let i = 0; i < rounds; i++) {
    world.shoot([0.01 * i, y + 0.1 * i, 4], [0, 0, -1], 1700, 5.56, 'test')
    for (let k = 0; k < 3; k++) {
      world.update(1 / 60)
      renderer.update(1 / 60)
    }
  }
  const strikes = play.mock.calls.filter(([id]) => id === 'impact_bodywork')
  const dots = burst.mock.calls.filter(([kind]) => kind === 'sparks')
  return { strikes, dots, sounds, events }
}

describe('a round on metal strikes it as metal: streaks of sparks and a flash at the hit, once per round, and the sound of metal', () => {
  it('through a gate leaf of sheet steel', () => {
    const { strikes, dots, sounds, events } = shoot(sheet(), new THREE.BoxGeometry(1, 1.6, 0.0015), 0.8, 3)
    expect(events.has('hole')).toBe(true)
    // one strike per round: the hole, the dish round it and the sparks the world throws are one round
    expect(strikes).toHaveLength(3)
    // the strike faces the leaf and carries the round's bore and the leaf's paint
    const [, , options] = strikes[0]!
    expect(options?.normal?.[2]).toBeGreaterThan(0.9)
    expect(options?.values?.bore).toBeCloseTo(0.00556, 4)
    expect(options?.values?.paint).toBe(0x2e5a3a)
    expect(options?.values?.dz).toBeLessThan(-0.9)
    // no dot sparks of the generic burst on top of it
    expect(dots).toEqual([])
    expect(sounds.some((keys) => keys.some((k) => k.includes('metal') || k.includes('steel')))).toBe(true)
  })

  it('into a steel tube', () => {
    const { strikes, dots, sounds } = shoot(tube(), new THREE.CylinderGeometry(0.05, 0.05, 3, 16), 1.5, 2)
    expect(strikes).toHaveLength(2)
    expect(dots).toEqual([])
    expect(sounds.some((keys) => keys.some((k) => k.includes('metal') || k.includes('steel')))).toBe(true)
  })
})
