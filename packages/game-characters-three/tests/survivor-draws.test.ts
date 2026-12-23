import type { Survivor } from '@adatechnology/game-crowd'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createSurvivorBodies } from '../src'
import { DT, emptyTool } from './helpers/knockout-head'

/** What a survivor costs the frame, counted with no GPU: the draw calls of its body, and the clips left to compile in the middle of the battle. */

const survivor = { id: 'one', gun: undefined as never, x: 2, z: -3, yaw: 0.7, speed: 0, pitch: 0, hp: 100, alive: true, state: 'aim', target: null, fired: false } as unknown as Survivor

describe('the body of a survivor', () => {
  it('is drawn in a few batches, skinned with it, and has every clip it moves with compiled before the first frame', () => {
    const scene = new THREE.Scene()
    const bodies = createSurvivorBodies({ THREE, scene, survivors: [survivor], toolOf: emptyTool })
    const avatar = bodies.bodies[0]!
    expect(avatar.prepare(['walk', 'run', 'crouch_idle', 'crouch_walk', 'crouch_run', 'stand_to_crouch', 'crouch_to_stand', 'side_step', 'side_step_right', 'side_run', 'side_run_right']), 'a clip left to compile in the frame of the first step').toBe(false)
    bodies.update(DT)
    let draws = 0
    scene.traverseVisible((object) => {
      if ((object as THREE.Mesh).isMesh && object.layers.isEnabled(0)) draws++
    })
    // a mesh per bone, joint and toe was ~110
    expect(draws).toBeGreaterThan(0)
    expect(draws).toBeLessThan(30)
    bodies.dispose()
    expect(scene.children).toEqual([])
  }, 120_000)
})
