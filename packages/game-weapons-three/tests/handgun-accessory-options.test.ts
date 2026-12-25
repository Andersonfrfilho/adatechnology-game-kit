import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById } from '../src'
import { FITS, PRESS } from '../src/fx/sidearm-accessories'
import { cuesOf } from '../src/fx/sidearm-sounds'

const colours = (id: string, sights?: 'fiber'): number[] => {
  const seen = new Set<number>()
  buildWeaponModelById(THREE, id, { ...(sights ? { sights } : {}) })!.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.userData['sight']) seen.add((mesh.material as THREE.MeshStandardMaterial).color.getHex())
  })
  return [...seen]
}

describe('fibre-optic sights and the sounds of the accessories', () => {
  it.each(['glock_17', 'beretta_92fs', 'fn_five_seven', 'colt_python'])('%s takes a red front and green rears instead of its own, on the same sights', (id) => {
    const own = colours(id), fibre = colours(id, 'fiber')
    expect(fibre).toContain(0xff3b22)
    expect(fibre).toContain(0x59ff3c)
    expect(own).not.toContain(0x59ff3c)
  })
  it('a piece sounds when it is home, comes off when it leaves, and a switch clicks when it is pushed', () => {
    const cues = cuesOf({ dropped: 0, on: 0, under: 0, home: 0, rackBack: 0, slideHome: 0 }, { over: 0, home: 0, end: 0 })
    expect(cues.fit).toEqual([[FITS.home, 'attach']])
    expect(cues.remove).toEqual([[FITS.end - FITS.home, 'attach']])
    expect(cues.press).toEqual([[PRESS.clicks, 'light_click']])
  })
})
