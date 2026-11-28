import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionWorld } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import type { HouseDestruction } from '../src/destruction/types'
import { HANGING, watchDebris } from './helpers/debris-watch'
import { THREE, houseOf, planOf } from './helpers/houses'
import { physicsOption } from './setup-physics'

const STEP = 1 / 60
/** Seconds watched after the blow: the walls and the slab that come loose have fallen and lie by then. */
const WATCHED = 3

type Hit = (s: { world: DestructionWorld; d: HouseDestruction; centre: (id: string) => [number, number, number] }) => void
/** The three blows of `destruction-pieces-never-rise`: what they loosen falls among the rubble they throw. */
const scenes: Array<[string, Hit]> = [
  ['breach', ({ world, d, centre }) => world.hitPart(d.id!, 'wall_0_0', { type: 'blunt', point: centre('wall_0_0'), energy: 3e4, radius: 0.35, source: 'test' })],
  ['spall', ({ world, d }) => world.hitPart(d.id!, 'slab_1_p0', { type: 'explosive', point: d.spec!.parts.find((p) => p.id === 'slab_1_p0')!.position, energy: 4e5, radius: 1.5 })],
  ['fracture', ({ world, d, centre }) => world.hitPart(d.id!, 'wall_0_0', { type: 'explosive', point: centre('wall_0_0'), energy: 2e6, radius: 2.5, source: 'test' })],
]

describe('the rubble of a house among the pieces that come loose', () => {
  it.each(scenes)('%s: no light debris hangs still in the air or goes through a part moving into it', (_name, hit) => {
    const world = createDestruction({ seed: 5 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
    const { house: built } = houseOf(planOf('sobrado', 3), { destruction: world, destructionRenderer: renderer })
    scene.add(built.group)
    const d = built.destruction
    d.activate()
    const centre = (id: string): [number, number, number] => {
      const p = built.structure.byId.get(id)!
      return [(p.aabb[0] + p.aabb[2]) / 2, (p.y0 + p.y1) / 2, (p.aabb[1] + p.aabb[3]) / 2]
    }
    const watch = watchDebris(scene, world, () => [built.group, ...renderer.pieces().map((piece) => piece.root as THREE.Object3D)])
    hit({ world, d, centre })
    for (let t = 0; t < WATCHED; t += STEP) {
      world.update(STEP)
      renderer.update(STEP)
      watch.afterUpdate(STEP)
    }
    const findings = watch.findings()
    if (process.env.DEBRIS_REPORT) console.log(_name, JSON.stringify(findings))
    expect(findings.fragments).toBeGreaterThan(20)
    expect({ hanging: findings.longestHanging > HANGING ? `${findings.longestHanging.toFixed(2)} s at ${findings.hangingAt}` : null, crossed: findings.crossed }).toEqual({ hanging: null, crossed: 0 })
  })
})
