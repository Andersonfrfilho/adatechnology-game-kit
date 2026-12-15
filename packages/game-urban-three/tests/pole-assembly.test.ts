import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import { DEFAULT_MODULAR_SUPPORTS, castInStretches } from '@adatechnology/game-urban'
import { buildModularPoleObject } from '../src'

describe('buildModularPoleObject and catalog z-fighting guard', () => {
  it('builds every modular support with markKitOrigin, solids, destruction tags and zero coincident faces', () => {
    expect(DEFAULT_MODULAR_SUPPORTS.length).toBeGreaterThanOrEqual(40)
    for (const spec of DEFAULT_MODULAR_SUPPORTS) {
      const built = buildModularPoleObject(THREE, spec)
      expect(built.root.userData.kitOrigin).toMatchObject({ owner: 'game-urban-three', kind: 'modular-pole' })
      // a part of the world for each part as it is cast: a concrete mast in its stretches
      expect(built.assembly.destructible.parts.length).toBe(castInStretches(spec.parts).length)
      built.root.updateMatrixWorld(true)
      const hits = coincidentFacesOf(built.root as never, { maxHits: 10 })
      expect(hits, `${spec.id} has coincident faces: ${describeCoincidentFaces(hits, 4)}`).toEqual([])
      built.dispose()
    }
  })
})
