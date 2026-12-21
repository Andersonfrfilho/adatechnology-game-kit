// @vitest-environment happy-dom
import { isNeutralFog } from '@adatechnology/game-render-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createFakeWebGl } from '../../../test-support/fake-webgl'
import { makeWorld } from './world-helpers'

type FogState = 'none' | 'linear' | 'exp2'

const fogStateOf = (scene: THREE.Scene): FogState => (scene.fog === null ? 'none' : (scene.fog as THREE.FogExp2).isFogExp2 ? 'exp2' : 'linear')

/**
 * three r160 keys the fog's presence and type into every program, so each fog state the warm-up draws in is a whole set of programs linked at load. sala-casas on an
 * Intel Mesa GPU spent 85 s in the warm-up of the bare world (2026-12-21), a third of its programs for a scene without fog, which the world's scene never is once the
 * weather runs. The world keeps a fog at all times (the neutral one fogs nothing), and the warm-up links nothing for `null`.
 */
describe('the world warm-up links programs only for the fog the scene can be in', () => {
  it('starts with the neutral fog, not without one', async () => {
    const world = await makeWorld()
    expect(isNeutralFog(world.view.scene.fog)).toBe(true)
  })

  it('links no program for a scene without fog, and nothing new when the world is then drawn', async () => {
    const fake = createFakeWebGl()
    const gl = new THREE.WebGLRenderer({ canvas: fake.canvas, context: fake.context })
    gl.shadowMap.enabled = true
    const world = await makeWorld({ renderer: gl })
    const { scene, camera } = world.view
    const linkedIn: FogState[] = []
    const context = gl.getContext() as unknown as { linkProgram: (program: WebGLProgram) => void }
    context.linkProgram = () => void linkedIn.push(fogStateOf(scene))
    world.warmUp()
    expect(linkedIn.length).toBeGreaterThan(0)
    expect(linkedIn.filter((state) => state === 'none')).toEqual([])
    const linked = linkedIn.length
    gl.render(scene, camera)
    expect(linkedIn.length).toBe(linked)
  })
})
