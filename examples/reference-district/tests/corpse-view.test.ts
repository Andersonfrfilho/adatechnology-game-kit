import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createCorpseView } from '../src/game/assemble/corpse-view'

describe('what the player sees of the dead', () => {
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1000)
  camera.position.set(0, 1.7, 0)
  camera.updateMatrixWorld()
  const view = createCorpseView({ THREE, camera, groundAt: () => 0, drawDistance: 90 })
  view.look()

  it('sees a body ahead, not one behind', () => {
    expect(view.sees(0, -10)).toBe(true)
    expect(view.sees(0, 10)).toBe(false)
  })

  it('does not see a body ahead but past the distance the horde is drawn to', () => {
    expect(view.sees(0, -89)).toBe(true)
    expect(view.sees(0, -91)).toBe(false)
  })
})
