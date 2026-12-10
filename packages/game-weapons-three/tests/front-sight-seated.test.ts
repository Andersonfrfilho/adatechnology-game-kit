import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { MODEL_ENTRIES, buildWeaponModelById } from '../src'

/** How far apart two pieces may be and still touch (the gallery seats details 0.4 mm into a surface). */
const TOUCH = 0.0005

// every gallery long gun (the builders that record `frames`): what stands above the bore near the muzzle (the front sight post, its block) rests on a piece under it.
// Before the fix the post of a rail gun stood at a fixed height over the bore, in the air over a bare barrel: cbc_pump_military_3_0, benelli_m4, imbel_ia2 and colt_m4a1
// (CBC Pump: post from 30.0 mm, barrel top at 18.8 mm, 11.2 mm of air)
const longGuns = Object.keys(MODEL_ENTRIES).flatMap((id) => {
  const model = buildWeaponModelById(THREE, id)
  return model?.parts.frames ? [[id, model] as const] : []
})

describe('the front sight of a long gun', () => {
  it('is checked on every gallery long gun', () => {
    expect(longGuns.length).toBeGreaterThan(40)
    expect(longGuns.map(([id]) => id)).toEqual(expect.arrayContaining(['cbc_pump_military_3_0', 'benelli_m4', 'colt_m4a1', 'imbel_ia2', 'ak_47']))
  })

  it.each(longGuns)('%s: nothing above the bore near the muzzle floats', (_id, model) => {
    const frames = model.parts.frames!
    model.root.updateMatrixWorld(true)
    const boxes: THREE.Box3[] = []
    model.root.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && node.visible) boxes.push(new THREE.Box3().setFromObject(node))
    })
    const muzzleEnd = boxes.filter((box) => box.min.y > frames.barrelY && box.min.x > frames.length * 0.8)
    const floating = muzzleEnd.filter((box) => !boxes.some((other) => other !== box && other.clone().expandByScalar(TOUCH).intersectsBox(box)))
    expect(floating.map((box) => `${(box.min.x * 1000).toFixed(0)} mm along, from ${(box.min.y * 1000).toFixed(1)} mm`)).toEqual([])
  })
})
