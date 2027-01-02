import { skeleton as pure } from '@adatechnology/game-characters'
import { checkDestructible } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin, createMannequinDestructible } from '../src/mannequin'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/** A standing mannequin as a body of a destruction world: what the world's round does to it. */
describe('createMannequinDestructible', () => {
  const skeleton = pure.buildSkeleton(mannequinMeasuresOf(GRID_ROW.find((entry) => entry.id === 'average_m')!))
  const body = createMannequin(skeleton, { THREE })
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pure.createPose(skeleton), posed)
  body.apply(posed)
  body.root.position.set(0, 0, -3)
  const impl = createMannequinDestructible(THREE, body, { id: 'target', name: 'Target' })

  it('is a valid body of the world, with no solid for the physics engine', () => {
    expect(checkDestructible(impl, { materials: ['flesh'] }).problems).toEqual([])
    expect(impl.colliders!()).toEqual([])
    body.holes.clear()
  })

  it('answers the drawn skin and takes the entry and exit holes of the round that met it', () => {
    const chest = body.nodes.get('thoracic')!.getWorldPosition(new THREE.Vector3())
    const hit = impl.surfaceRay!({ origin: [chest.x, chest.y, 0], direction: [0, 0, -1], maxDistance: 10 })!
    expect(impl.describe().parts.map((part) => part.id)).toContain(hit.part)
    impl.hit({ type: 'ballistic', point: hit.point, part: hit.part, direction: [0, 0, -1], energy: 500, caliber: 9 })
    expect(body.holes.count).toBe(2)
    impl.reset!()
    expect(body.holes.count).toBe(0)
  })
})
