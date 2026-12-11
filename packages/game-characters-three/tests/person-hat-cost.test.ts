import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createRng } from '@adatechnology/game-characters'

import { createPersonBuilder, HATS } from '../src'
import { createPersonKit } from '../src/rich/person-kit'
import type { PersonSpec } from '../src/rich/types'

/**
 * A cloth hat (beret, bandana) is drawn fine only to be laid over hair that stands out of it: over a crown the hat as drawn already holds (bald, buzzed, short, long, a pony
 * tail or a bun under a beret), wearing it costs no more triangles than the hat as drawn.
 */

const CLOTH_KINDS = ['beret', 'bandana'] as const
const HELD_HAIR = ['bald', 'buzz', 'short', 'long', 'pony', 'bun'] as const

const trianglesUnder = (root: THREE.Object3D): number => {
  let count = 0
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    count += (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.getAttribute('position').count) / 3
  })
  return count
}

const createCanvas = (): HTMLCanvasElement => document.createElement('canvas')

const spec = (hair: string, hat?: string): PersonSpec =>
  ({ skin: 0xc08a60, hair: { s: hair, c: 0x2a1a10 }, ...(hat ? { hat: { k: hat, c: 0xb03020 } } : {}), top: { c: 0x335577, sl: 'short' }, pants: { c: 0x222222 }, shoes: 0x111111 }) as never

/** The triangles of the hat as the page draws it, before it is fitted. */
const drawnTriangles = (kind: string): number => {
  const kit = createPersonKit(THREE, { random: createRng(7), createCanvas })
  const Hd = new THREE.Group()
  HATS.find((hat) => hat.kinds.includes(kind))!.apply({ THREE: kit.THREE, PI: Math.PI, Hd, add: kit.add, Bx: kit.Bx, cmat: kit.cmat, cap: kit.cap, c: kit.cmat(0xb03020), k: kind, sp: spec('bald', kind) })
  return trianglesUnder(Hd)
}

const personTriangles = (person: PersonSpec): number => trianglesUnder(createPersonBuilder(THREE, { random: createRng(7), createCanvas }).build(person).root)

describe('a cloth hat over a crown it holds costs what it is drawn with', () => {
  it.each(CLOTH_KINDS.flatMap((hat) => HELD_HAIR.map((hair) => [hat, hair] as const)))('a %s over %s hair adds no more triangles than the hat as drawn', (hat, hair) => {
    expect(personTriangles(spec(hair, hat)) - personTriangles(spec(hair))).toBeLessThanOrEqual(drawnTriangles(hat))
  })
})

/** The geometries a person is drawn with. */
const geometriesUnder = (root: THREE.Object3D): Set<THREE.BufferGeometry> => {
  const geometries = new Set<THREE.BufferGeometry>()
  root.traverse((object) => (object as THREE.Mesh).isMesh && geometries.add((object as THREE.Mesh).geometry))
  return geometries
}

/** The geometries a second builder draws the person with that the first did not: what is made again for every builder. */
const madeAgain = (person: PersonSpec): number => {
  const first = geometriesUnder(createPersonBuilder(THREE, { random: createRng(7), createCanvas }).build(person).root)
  return [...geometriesUnder(createPersonBuilder(THREE, { random: createRng(7), createCanvas }).build(person).root)].filter((geometry) => !first.has(geometry)).length
}

describe('a hat is fitted to a head once, not once per person builder', () => {
  it.each(['cap', 'beret', 'bandana', 'hardhat'] as const)('a second builder wears a %s over short hair with the fit the first made', (hat) => {
    expect(madeAgain(spec('short', hat))).toBeLessThanOrEqual(madeAgain(spec('short')))
  })
})
