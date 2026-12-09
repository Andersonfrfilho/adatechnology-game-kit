import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createPlayerAvatar } from '../src'
import { isShoeMesh, SHOE_ANKLE } from '../src/rich/best-builder'

/** How far the foot's ankle may drift off the end of the shin (metres). */
const JOINED = 0.002

// The foot stays on the leg (owner, 2026-12-08, folha-pegar-encaixar-third frame 1, the back foot: "o pé perde a ligação"): the shoe tips for a squat (the shin leans back over a flat
// foot) and for a rise on the toes, and it turns about the ankle at the end of the shin, so the point of the foot that meets the shin stays on it, walking, squatting and rising.

describe('the foot on the end of the shin', () => {
  it('stays joined at the ankle through the walk, the squat and the rise', () => {
    const avatar = createPlayerAvatar(THREE)
    const shoes: THREE.Object3D[] = []
    avatar.root.traverse((object) => void (isShoeMesh(object as never) && shoes.push(object)))
    expect(shoes.length, 'two shoes').toBe(2)
    avatar.root.updateMatrixWorld(true)
    // where each foot meets its shin, in the foot's own space as built
    const ankles = shoes.map((shoe) => shoe.worldToLocal(shoe.parent!.localToWorld(new THREE.Vector3(...SHOE_ANKLE))))
    const apart: string[] = []
    const check = (label: string): void => {
      avatar.root.updateMatrixWorld(true)
      shoes.forEach((shoe, index) => {
        const shin = shoe.parent!.localToWorld(new THREE.Vector3(...SHOE_ANKLE))
        const foot = shoe.localToWorld(ankles[index]!.clone())
        const gap = shin.distanceTo(foot)
        if (gap > JOINED) apart.push(`${label}, foot ${index}: ${(gap * 1000).toFixed(1)} mm`)
      })
    }
    for (let frame = 0; frame < 60; frame++) {
      avatar.update(1 / 60, { speed: 1.4 })
      check(`walk ${frame}`)
    }
    for (const squat of [0.25, 0.5, 0.75, 1]) {
      for (let frame = 0; frame < 30; frame++) avatar.update(1 / 60, { speed: 0.8, squat })
      check(`squat ${squat} walking`)
      for (let frame = 0; frame < 60; frame++) avatar.update(1 / 60, { squat })
      check(`squat ${squat}`)
    }
    for (const rise of [0.03, 0.06, 0.1]) {
      for (let frame = 0; frame < 60; frame++) avatar.update(1 / 60, { rise })
      check(`rise ${rise}`)
    }
    expect(apart).toEqual([])
  })
})
