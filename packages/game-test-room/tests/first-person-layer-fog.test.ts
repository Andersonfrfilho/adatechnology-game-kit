import { isNeutralFog } from '@adatechnology/game-render-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createFirstPersonLayer } from '../src/first-person-layer'

/**
 * The gun and the arms are drawn without the world's fog. `scene.fog = null` for that pass made "no fog" a fog state of the game, a set of programs of its own for
 * every lit material that the warm-up linked at load (a third of them). The pass draws through the neutral fog, which fogs nothing with the programs of the linear one.
 */
describe('the first-person layer and the fog', () => {
  it('draws through the neutral fog, never without one, and puts the world fog back', () => {
    const scene = new THREE.Scene()
    const worldFog = new THREE.FogExp2(0x808080, 0.01)
    scene.fog = worldFog
    const seen: unknown[] = []
    const gl = { autoClear: true, clearDepth: () => undefined, render: (drawn: THREE.Scene) => void seen.push(drawn.fog) }
    const draw = createFirstPersonLayer({ THREE, gl, scene })
    draw(new THREE.PerspectiveCamera(), 72)
    expect(seen).toHaveLength(1)
    expect(seen[0]).not.toBeNull()
    expect(isNeutralFog(seen[0])).toBe(true)
    expect(scene.fog).toBe(worldFog)
  })
})
