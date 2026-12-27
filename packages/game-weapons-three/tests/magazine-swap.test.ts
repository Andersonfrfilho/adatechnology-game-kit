import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createBodyGuns } from '../src'

const FRAME = 1 / 60

/** How long the first magazine drawn in the pouch is, metres. */
const tallOf = (pouch: THREE.Object3D): number => {
  const spare = pouch.children.at(-1)!
  spare.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(spare).getSize(new THREE.Vector3()).y
}

describe('another kind of magazine put in by the hands', () => {
  // the host's list of accessories only changes when its change is over: `fitted` is not called during these frames
  it('is the one they carry from the pouch, not only after the change', () => {
    const guns = createBodyGuns()
    const made = guns.create({ THREE, weapon: 'beretta_92fs', side: 'R', hands: 2, holster: 'waist', pouch: 'waist' } as Parameters<typeof guns.create>[0])!
    const { tool } = made
    const pouch = (made.pouch as unknown as { root: THREE.Object3D }).root
    const factory = tallOf(pouch)
    const play = (seconds: number): void => {
      for (let t = 0; t < seconds; t += FRAME) tool.update!(FRAME, { fired: 0, reloading: false })
    }
    expect(tool.accessory({ action: 'fit', id: 'extended_magazine', mount: 'magazine' } as Parameters<typeof tool.accessory>[0])).toBe(true)
    // the one that falls is still the factory one
    play(0.25)
    expect(tallOf(pouch)).toBeCloseTo(factory, 4)
    play(0.27)
    expect(tool.action).toBe('reload')
    expect(tallOf(pouch)).toBeGreaterThan(factory + 0.05)
  })
})
