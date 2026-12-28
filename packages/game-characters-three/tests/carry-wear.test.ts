import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'

import { createCarryWear } from '../src/mannequin/carry-wear'
import { createPlayerMannequin } from '../src/runtime/player-mannequin'

type Wear = ReturnType<typeof createCarryWear>
const WORN: Readonly<Record<string, (wear: Wear) => { readonly root: THREE.Object3D; dispose(): void }>> = {
  belt: (wear) => wear.belt(),
  vest: (wear) => wear.vest(),
  'thigh strap': (wear) => wear.strap('hipR', 0.2),
  'ankle strap': (wear) => wear.strap('kneeL', 0.3),
  sling: (wear) => wear.sling(false),
  'sling over the vest': (wear) => wear.sling(true),
}

// The room hides the body while the view is from inside its head: a vest put on then was cut on nothing and hung inside the woman's chest (2026-12-24).
describe.each(['male', 'female'] as const)('what a %s wears', (sex) => {
  it.each(Object.keys(WORN))('%s: cut on a hidden body, it fits as on a shown one', (name) => {
    const sizeOn = (isShown: boolean): number[] => {
      const { mannequin } = createPlayerMannequin({ THREE, body: { sex }, solve: () => undefined })
      const wear = createCarryWear(THREE, mannequin)
      mannequin.root.visible = isShown
      const piece = WORN[name]!(wear)
      expect(mannequin.root.visible).toBe(isShown)
      const { min, max } = new THREE.Box3().setFromObject(piece.root)
      piece.dispose()
      return [...min.toArray(), ...max.toArray()]
    }
    const shown = sizeOn(true)
    expect(shown.every(Number.isFinite)).toBe(true)
    sizeOn(false).forEach((value, i) => expect(value).toBeCloseTo(shown[i]!, 6))
  })

  it.each(Object.keys(WORN))('%s: no two faces on one plane', (name) => {
    const { mannequin } = createPlayerMannequin({ THREE, body: { sex }, solve: () => undefined })
    const piece = WORN[name]!(createCarryWear(THREE, mannequin))
    const hits = coincidentFacesOf(piece.root, { maxHits: Number.POSITIVE_INFINITY })
    expect(hits.length, describeCoincidentFaces(hits)).toBe(0)
    piece.dispose()
  })
})
