import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import undeadTypes from '../../game-characters-undead/src/data/types.json'

import { createBestBuilder } from '../src'

/**
 * The hats a body draws for itself (the profession outfits of the best builder) sit on the head the body has: a head wider or taller than the average does not come out
 * through its cap, helmet, hard hat, fire helmet or motorcycle helmet.
 */

const OUTFITS = ['policial', 'militar', 'bombeiro', 'motociclista', 'operario', 'cacador'] as const
const HAT_COLOURS: Record<(typeof OUTFITS)[number], number> = { policial: 0x1b2238, militar: 0x4a5532, bombeiro: 0xa3241c, motociclista: 0x111214, operario: 0xe6c13a, cacador: 0xe0702a }
const SEEDS = Array.from({ length: 40 }, (_, index) => index + 1)
const TOLERANCE = 0.0005
const SKULL_RADIUS = 0.165

const cards = undeadTypes.map((type) => ({ name: type.name['pt-BR'], eye: Number.parseInt(type.eye.color, 16) }))

const meshesUnder = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = []
  root.traverse((object) => (object as THREE.Mesh).isMesh && meshes.push(object as THREE.Mesh))
  return meshes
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
const farthestCrossing = (origin: THREE.Vector3, direction: THREE.Vector3, triangles: readonly THREE.Triangle[]): number | undefined => {
  const cast = (along: THREE.Vector3): number | undefined => {
    const ray = new THREE.Ray(origin, along.clone().normalize())
    const hit = new THREE.Vector3()
    return triangles.flatMap((t) => (ray.intersectTriangle(t.a, t.b, t.c, false, hit) ? [hit.distanceTo(origin)] : [])).sort((a, b) => a - b).at(-1)
  }
  const reaches = [cast(direction), cast(direction.clone().normalize().add(new THREE.Vector3(1e-4, 1e-4, 1e-4)))].filter((reach): reach is number => reach !== undefined)
  return reaches.length > 0 ? Math.max(...reaches) : undefined
}

describe('the hat a body draws for itself sits on its own head (10.19a)', () => {
  it('no skin of the head comes out through its hat, for any head of the seeds', () => {
    const through: string[] = []
    let measured = 0
    for (const outfit of OUTFITS) {
      for (const seed of SEEDS) {
        const builder = createBestBuilder(THREE, { types: cards, random: () => 0.5 })
        const body = builder.build({ type: cards[0]!.name, human: true, outfit, seed, decay: 0 })
        body.updateMatrixWorld(true)
        const skull = meshesUnder(body).find((mesh) => (mesh.geometry as THREE.SphereGeometry).parameters?.radius === SKULL_RADIUS)!
        const space = skull.parent!
        const hat = meshesUnder(space).filter((mesh) => mesh.parent === space && (mesh.material as THREE.MeshLambertMaterial).color?.getHex() === HAT_COLOURS[outfit])
        const shell = hat.flatMap((mesh) => trianglesOf(mesh, space))
        const centre = skull.position.clone()
        const matrix = skull.matrix
        const positions = skull.geometry.getAttribute('position')
        measured += 1
        let outside = 0
        let deepest = 0
        for (let index = 0; index < positions.count; index++) {
          const point = new THREE.Vector3().fromBufferAttribute(positions, index).applyMatrix4(matrix)
          const out = point.clone().sub(centre)
          const outer = farthestCrossing(centre, out, shell)
          if (outer === undefined || out.length() <= outer + TOLERANCE) continue
          outside += 1
          deepest = Math.max(deepest, out.length() - outer)
        }
        if (outside > 0) through.push(`${outfit} seed ${seed}: ${outside}/${positions.count}, ${(deepest * 1000).toFixed(1)} mm`)
      }
    }
    expect(measured).toBe(OUTFITS.length * SEEDS.length)
    expect(through.join('\n'), 'skull points outside the hat').toBe('')
  }, 240_000)
})
