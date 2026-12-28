import { SUBMACHINE_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { buildWeaponModelById } from '../src/models'
import { createModelRays } from '../src/models/model-rays'
import { scene } from './support/long-gun-scene'

// spec 033: the support hand at rest does not go into what it holds. `deepestInGun` takes each piece alone and the pieces of a handguard are thin: here the depth is inside the whole outline of the gun.
const GUNS = Object.keys(SUBMACHINE_GUNS).filter((id) => worksByMagazine(buildWeaponModelById(THREE, id, { worn: 'separate' })!))
const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).map((side) => ({ weapon, side })))
const FAR = 0.3


describe('the support hand of a gun fed by magazines', () => {
  it.each(cases)('$weapon $side: at rest no joint of its fingers inside the outline of the gun', ({ weapon, side }) => {
    const { gunner, step, model, joint, support } = scene(weapon, side, 'third', 'male')
    step(90)
    const gun = model()
    const cast = createModelRays(THREE, gun)
    const at = new THREE.Vector3(), from = new THREE.Vector3()
    const inside: string[] = []
    for (const finger of ['index', 'middle', 'ring', 'little']) for (const knuckle of ['PIP', 'DIP']) {
      at.copy(gun.worldToLocal(joint(`${finger}${knuckle}${support}`)))
      // how far the surface met from outside lies before the joint, each way: all four before it, the joint is inside the outline
      const depths = ([[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]] as const).map(([x, y, z]) => {
        const way = new THREE.Vector3(x, y, z)
        const hit = cast(from.copy(at).addScaledVector(way, -FAR), way)
        return hit ? FAR - hit.point.distanceTo(from) : null
      })
      if (depths.every((value): value is number => value !== null && value > 0)) inside.push(`${finger}${knuckle} ${(Math.min(...(depths as number[])) * 1000).toFixed(0)} mm`)
    }
    expect(inside, 'joints of the fingers inside the gun').toEqual([])
    gunner.dispose()
  })
})
