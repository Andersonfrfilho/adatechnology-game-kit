import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import { DEFAULT_MODULAR_SUPPORTS, SPUN_POLE_WALL, castInStretches, isCastTube, toPoleAssemblySpec } from '@adatechnology/game-urban'

import { mastTubeGeometry, mastTubeSolids } from '../src/networks/mast-tube'
import { buildModularPoleObject } from '../src/networks/pole-assembly'

/** A stretch of the 12 m spun pole near its base (Neoenergia DIS-ETE-011 rev. 06, Tabela 2, C-19: 430 mm at the base, 20 mm/m). */
const TUBE = { radiusTop: 0.2017, radiusBottom: 0.215, height: 1.333, segments: 16, wall: SPUN_POLE_WALL }

const CONCRETE_POLES = DEFAULT_MODULAR_SUPPORTS.filter((spec) => spec.parts.some((p) => p.role === 'column' && p.material === 'concrete'))

describe('a spun concrete pole is drawn as the tube it is cast as', () => {
  it('has a wall and an open bore: no vertex inside the wall, each face turned the way its normal says', () => {
    const geometry = mastTubeGeometry(THREE, TUBE)
    const position = geometry.getAttribute('position')
    const normal = geometry.getAttribute('normal')
    const index = geometry.getIndex()!
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
    let inBore = 0
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i))
      // every vertex is on the outer face or on the face of the bore, none on the axis: the bore is open at both ends
      expect(r).toBeGreaterThan(TUBE.radiusTop - TUBE.wall - 1e-6)
      if (r < TUBE.radiusTop - TUBE.wall / 2) inBore++
    }
    expect(inBore).toBeGreaterThan(0)
    for (let t = 0; t < index.count; t += 3) {
      a.fromBufferAttribute(position, index.getX(t))
      b.fromBufferAttribute(position, index.getX(t + 1))
      c.fromBufferAttribute(position, index.getX(t + 2))
      const face = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a))
      if (face.lengthSq() < 1e-14) continue
      n.fromBufferAttribute(normal, index.getX(t))
      expect(face.dot(n), `triangle ${t / 3} wound against its normal`).toBeGreaterThan(0)
    }
    expect(coincidentFacesOf(new THREE.Mesh(geometry) as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
    geometry.dispose()
  })

  it('collides as its wall: a ring of boxes round the bore, none standing in it (CLAUDE.md §12)', () => {
    const solids = mastTubeSolids(TUBE)
    expect(solids.length).toBeGreaterThanOrEqual(8)
    const inner = Math.min(TUBE.radiusTop, TUBE.radiusBottom) - TUBE.wall
    for (const solid of solids) {
      // the box's face toward the axis lies on the bore's face, not inside it
      const reach = Math.hypot(solid.center[0], solid.center[2]) - solid.half[2]
      expect(reach).toBeGreaterThanOrEqual(inner - 1e-6)
      expect(reach + 2 * solid.half[2]).toBeLessThanOrEqual(Math.max(TUBE.radiusTop, TUBE.radiusBottom) + 1e-6)
    }
  })

  it.each(CONCRETE_POLES.map((spec) => [spec.id, spec] as const))('%s: its mast is drawn, collided and destroyed as the same tube (§17)', (_id, spec) => {
    const pole = buildModularPoleObject(THREE, spec)
    const destructible = toPoleAssemblySpec(spec).destructible
    const stretches = castInStretches(spec.parts).filter(isCastTube)
    expect(stretches.length).toBeGreaterThanOrEqual(2)
    for (const stretch of stretches) {
      const mesh = pole.meshes.get(stretch.id)!
      const part = destructible.parts.find((p) => p.id === stretch.id)!
      // the world: a cylinder whose thickness is the wall, the bore open
      expect(part.shape.kind).toBe('cylinder')
      expect(part.thickness).toBe(SPUN_POLE_WALL)
      // the drawing: the same wall round the same bore, within the taper of one stretch
      mesh.geometry.computeBoundingBox()
      const outer = mesh.geometry.boundingBox!.max.x
      expect(Math.abs(outer - (part.shape as { radius: number }).radius)).toBeLessThan(0.01)
      const solids = mesh.userData.solids as ReturnType<typeof mastTubeSolids>
      expect(solids.length).toBeGreaterThanOrEqual(6)
      for (const solid of solids) expect(Math.hypot(solid.center[0], solid.center[2])).toBeGreaterThan(outer - SPUN_POLE_WALL)
    }
    pole.dispose()
  })
})
