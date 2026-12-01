import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const TOP = 0.3

/**
 * A sheet that comes down across two narrow tops (the backs of two books) lies on both; slid on until its middle is over one top only and every corner is over nothing,
 * it balances on that top by its middle and slides off it. Whether it lay on a ridge was told once per measure of the floor, which is kept while the sheet slides up to half
 * its size: it stayed on the top of a book by its middle, still in the air on both sides (the room's bookcase shot apart with a rifle, 2026-12-01).
 */
describe('a sheet that slides until it rests on a narrow top by its middle alone', () => {
  it('slides off it and comes down, as it does when it lands that way', () => {
    const scene = new THREE.Scene()
    // two tops 30 cm up: one 6 cm wide under the middle of the sheet, one 3 cm wide under its far end; the ground everywhere else
    const surfaceAt = (x: number, y: number): number => ((Math.abs(x) < 0.03 || (x > -0.09 && x < -0.06)) && y >= TOP - 0.05 ? TOP : 0)
    const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, surfaceAt, life: 0 } as unknown as FragmentSystemOptions)
    const look = system.materialFor('paper', 0xeeeeee, false)
    // 14 x 7 cm, lying flat across both, sliding toward +x: its middle stays over the wide top, its corners leave the narrow one
    const sheet = system.spawn({
      id: 'sheet', shape: 'slab', center: [0, TOP + 0.002, 0], rotation: [0, 0, 0, 1], velocity: [0.5, -0.01, 0], angularVelocity: [0, 0, 0],
      size: [0.14, 0.002, 0.07], material: 'paper', mass: 0.002,
    } as never, look, 'home', 100) as THREE.Mesh
    for (let t = 0; t < 4; t += STEP) system.update(STEP)
    expect(sheet.position.y).toBeLessThan(0.05)
  })
})
