import { HANDGUNS } from '@adatechnology/game-weapons'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { buildWeaponModelById, finishesOf } from '../src/models'
import type { WeaponFinish } from '../src/models'

/** Every mesh's colour in drawing order: two looks are the same when these are. */
const coloursOf = (id: string, finish?: WeaponFinish): string => {
  const colours: string[] = []
  buildWeaponModelById(THREE, id, finish ? { finish } : {})!.root.traverse((node) => {
    const material = (node as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
    if (material?.color) colours.push(`${material.color.getHexString()}/${material.roughness}/${material.metalness}`)
  })
  return colours.join(' ')
}
const COLOURED = Object.keys(HANDGUNS).filter((id) => finishesOf(id).length > 0)

describe('the factory finishes of the handguns', () => {
  it('there are coloured handguns to check', () => expect(COLOURED.length).toBeGreaterThanOrEqual(16))

  for (const id of COLOURED) {
    it(`${id}: the first finish is the catalogue's look and each other one looks different`, () => {
      const looks = finishesOf(id).map((finish) => coloursOf(id, finish))
      expect(looks[0]).toBe(coloursOf(id))
      expect(new Set(looks).size).toBe(looks.length)
    })
    it(`${id}: no finish has faces that fight`, () => {
      for (const finish of finishesOf(id)) {
        const hits = coincidentFacesOf(buildWeaponModelById(THREE, id, { finish })!.root as never)
        expect(hits.length, `${finish}: ${describeCoincidentFaces(hits, 4)}`).toBe(0)
      }
    })
  }

  it('a finish the gun was never made in keeps its own look', () => {
    expect(coloursOf('glock_17', 'gold')).toBe(coloursOf('glock_17'))
  })
})
