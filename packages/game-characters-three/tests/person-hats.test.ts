import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createRng } from '@adatechnology/game-characters'

import { createPersonBuilder } from '../src'

/**
 * The hats a survivor wears (the person builder's caps, berets, hard hats, fire and motorcycle helmets, bandanas, straw hats) hold the head and the hair under them: no point of
 * the skin or of the hair comes out through the hat where the hat covers the head, for every hat kind and every hair style (10.19a).
 */

const HAT_KINDS = ['bandana', 'beret', 'cap', 'capback', 'fire', 'hardhat', 'helmet', 'moto', 'straw'] as const
const HAIR_STYLES = ['afro', 'bald', 'bun', 'buzz', 'long', 'pony', 'short'] as const
const SKIN = 0xc08a60
const HAIR = 0x2a1a10
const HAT = 0xb03020
const SKULL_RADIUS = 0.165
const TOLERANCE = 0.0005

const meshesUnder = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
  return meshes
}
const colourOf = (mesh: THREE.Mesh): number | undefined => (mesh.material as THREE.MeshStandardMaterial).color?.getHex()
const pointsOf = (mesh: THREE.Mesh, space: THREE.Object3D): THREE.Vector3[] => {
  const matrix = space.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const positions = mesh.geometry.getAttribute('position')
  return Array.from({ length: positions.count }, (_, index) => new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(matrix))
}
const trianglesOf = (mesh: THREE.Mesh, space: THREE.Object3D): THREE.Triangle[] => {
  const matrix = space.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const positions = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index
  const at = (corner: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(corner) : corner).applyMatrix4(matrix)
  const count = index ? index.count : positions.count
  const triangles: THREE.Triangle[] = []
  for (let corner = 0; corner + 2 < count; corner += 3) triangles.push(new THREE.Triangle(at(corner), at(corner + 1), at(corner + 2)))
  return triangles
}
/** The farthest the hat is met from the middle of the head along a direction (m), or undefined where the hat does not cover that direction. */
const outerOf = (origin: THREE.Vector3, direction: THREE.Vector3, triangles: readonly THREE.Triangle[]): number | undefined => {
  const hit = new THREE.Vector3()
  const lean = new THREE.Vector3(1e-4, 2e-4, -1e-4)
  const reaches = [direction, direction.clone().add(lean)].flatMap((along) => {
    const ray = new THREE.Ray(origin, along.clone().normalize())
    const hits = triangles.flatMap((t) => (ray.intersectTriangle(t.a, t.b, t.c, false, hit) ? [hit.distanceTo(origin)] : []))
    return hits.length > 0 ? [Math.max(...hits)] : []
  })
  return reaches.length > 0 ? Math.max(...reaches) : undefined
}

type Count = { readonly name: string; readonly skin: number; readonly hair: number; readonly most: number }

const measure = (hat: string, hair: string): Count => {
  const builder = createPersonBuilder(THREE, { random: createRng(7), createCanvas: () => document.createElement('canvas') })
  const person = builder.build({ skin: SKIN, hair: { s: hair, c: HAIR }, hat: { k: hat, c: HAT }, top: { c: 0x335577, sl: 'short' }, pants: { c: 0x222222 }, shoes: 0x111111 } as never)
  person.root.updateMatrixWorld(true)
  const skull = meshesUnder(person.root).find((mesh) => (mesh.geometry as THREE.SphereGeometry).parameters?.radius === SKULL_RADIUS && colourOf(mesh) === SKIN)!
  const space = skull.parent!
  const centre = skull.position.clone()
  const own = meshesUnder(space).filter((mesh) => mesh.parent === space)
  const hatTriangles = own.filter((mesh) => colourOf(mesh) === HAT).flatMap((mesh) => trianglesOf(mesh, space))
  let skin = 0
  let hairOut = 0
  let most = 0
  for (const mesh of own) {
    const colour = colourOf(mesh)
    if (colour !== SKIN && colour !== HAIR) continue
    for (const point of pointsOf(mesh, space)) {
      const direction = point.clone().sub(centre)
      const radius = direction.length()
      if (radius < 1e-6) continue
      const outer = outerOf(centre, direction, hatTriangles)
      if (outer === undefined || radius <= outer + TOLERANCE) continue
      most = Math.max(most, radius - outer)
      if (colour === SKIN) skin++
      else hairOut++
    }
  }
  return { name: `${hat}/${hair}`, skin, hair: hairOut, most }
}

describe('a survivor\'s hat holds the head and the hair under it (10.19a)', () => {
  // one case per hat and hair style: each builds a whole person, and the whole catalogue in one case outran the time a case is given on a loaded machine
  it.each(HAT_KINDS.flatMap((hat) => HAIR_STYLES.map((hair) => [hat, hair] as const)))('no skin and no hair comes out through a %s over %s hair', (hat, hair) => {
    const count = measure(hat, hair)
    expect(count.skin + count.hair > 0 ? [`${count.name}: skin ${count.skin}, hair ${count.hair}, up to ${(count.most * 1000).toFixed(1)} mm`] : []).toEqual([])
  })
})
