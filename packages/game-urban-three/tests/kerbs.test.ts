import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { STREET_SECTION_RULES, drivewayOf } from '@adatechnology/game-urban'

import { KERB_HEIGHT, KERB_WIDTH, drawKerbs, kerbRunsOf } from '../src'

describe('the kerbs of a street and the stones round its planting beds', () => {
  const drawn = drawKerbs(THREE, { kerbs: [[0, 0, 30, KERB_WIDTH]], beds: [[4, -2, 7, -1], [14, -2, 17, -1]] })

  it('lays one stone along the road and four round each bed, standing on the road level', () => {
    expect(drawn.kerb.children).toHaveLength(1)
    expect(drawn.beds.children).toHaveLength(8)
    for (const stone of [...drawn.kerb.children, ...drawn.beds.children]) expect(stone.position.y).toBeCloseTo(KERB_HEIGHT / 2, 6)
  })

  it('keeps the stones off the bed itself: none covers the lawn', () => {
    for (const stone of drawn.beds.children as THREE.Mesh[]) {
      const box = new THREE.Box3().setFromObject(stone)
      const covers = box.min.x < 7 && box.max.x > 4 && box.min.z < -1 && box.max.z > -2 && box.min.x > 4 - 0.5 && box.max.x < 7 + 0.5 && box.min.z > -2 && box.max.z < -1
      expect(covers).toBe(false)
    }
  })

  it('shares one material and frees it with the stones', () => {
    const materials = new Set([...drawn.kerb.children, ...drawn.beds.children].map((stone) => (stone as THREE.Mesh).material))
    expect(materials.size).toBe(1)
    drawn.dispose()
  })
})

/** The world-space vertices of a mesh (the stones are never rotated or scaled, only moved). */
const verticesOf = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const at = mesh.geometry.getAttribute('position')
  return Array.from({ length: at.count }, (_, i) => new THREE.Vector3(at.getX(i), at.getY(i), at.getZ(i)).add(mesh.position))
}

describe('a bed against the kerb', () => {
  it('has the kerb for its border: no stone of its own lies inside the kerb stone, its faces in the kerb\'s planes (rule 13)', () => {
    // the lawn ends at the kerb stone's inner face (z -0.15), as the street plants it
    const drawn = drawKerbs(THREE, { kerbs: [[0, -KERB_WIDTH, 30, 0]], beds: [[4, -0.95, 7, -KERB_WIDTH]] })
    expect(drawn.beds.children).toHaveLength(3)
    for (const stone of drawn.beds.children) {
      const box = new THREE.Box3().setFromObject(stone)
      expect(box.max.z, 'no stone toward the kerb').toBeLessThanOrEqual(-KERB_WIDTH + 1e-6)
    }
  })
})

describe('the gutter and the lowered kerb of a vehicle gate', () => {
  // side 0 of a road whose edge is z = 0: the kerb stone at z in [-0.15, 0], the gutter at z in [0, 0.5] (kerb at its z0 edge), a gate opening at x 10 to 13.4
  const way = drivewayOf({ x0: 10, x1: 13.4 })
  const { flare } = way.kerb
  const kerbs = kerbRunsOf({ x0: 0, x1: 30, z0: -KERB_WIDTH, z1: 0, gaps: [{ x0: 10 - flare, x1: 13.4 + flare }] })
  const drawn = drawKerbs(THREE, { kerbs, beds: [], lowered: [{ rect: [10, -KERB_WIDTH, 13.4, 0] }], gutters: [{ rect: [0, 0, 30, STREET_SECTION_RULES.gutter.width], kerbAt: 'z0' }] })
  // the stones of the kerb: the full runs first, then three for each lowered kerb (flat across the opening, a taper outside each side)
  const lowered = drawn.kerb.children.slice(-3) as THREE.Mesh[]

  it('lowers the stone to 5 mm over the road across the opening and tapers it to the full kerb over the wings, with no step to the stones beside it (R9)', () => {
    expect(lowered).toHaveLength(3)
    const [flat, left, right] = lowered as [THREE.Mesh, THREE.Mesh, THREE.Mesh]
    expect(Math.max(...verticesOf(flat).map((v) => v.y))).toBeCloseTo(STREET_SECTION_RULES.loweredReveal, 6)
    const topAt = (mesh: THREE.Mesh, x: number): number => Math.max(...verticesOf(mesh).filter((v) => Math.abs(v.x - x) < 1e-9).map((v) => v.y))
    expect(topAt(left, 10)).toBeCloseTo(STREET_SECTION_RULES.loweredReveal, 6)
    expect(topAt(left, 10 - flare)).toBeCloseTo(KERB_HEIGHT, 6)
    expect(topAt(right, 13.4)).toBeCloseTo(STREET_SECTION_RULES.loweredReveal, 6)
    expect(topAt(right, 13.4 + flare)).toBeCloseTo(KERB_HEIGHT, 6)
    // the full stones end exactly where the tapers start, so no stone overlaps another
    const ends = drawn.kerb.children.slice(0, -3).map((stone) => new THREE.Box3().setFromObject(stone))
    expect(Math.max(...ends.filter((box) => box.max.x <= 10).map((box) => box.max.x))).toBeCloseTo(10 - flare, 5)
    expect(Math.min(...ends.filter((box) => box.min.x >= 13).map((box) => box.min.x))).toBeCloseTo(13.4 + flare, 5)
  })

  it('gives the tapered stones the top the section\'s lowered kerb has at each point of the wings', () => {
    const [, left] = lowered as [THREE.Mesh, THREE.Mesh, THREE.Mesh]
    for (const v of verticesOf(left).filter((vertex) => vertex.y > 0.001)) expect(v.y).toBeCloseTo(KERB_HEIGHT + way.levelAt(v.x, 0.05), 6)
  })

  it('lays one gutter along the whole stretch, across the opening too, falling to the kerb at the cross fall and 2 mm over the road at its lowest', () => {
    expect(drawn.gutter.children).toHaveLength(1)
    const vertices = verticesOf(drawn.gutter.children[0] as THREE.Mesh)
    expect(Math.min(...vertices.map((v) => v.x))).toBe(0)
    expect(Math.max(...vertices.map((v) => v.x))).toBe(30)
    const top = (z: number): number => Math.max(...vertices.filter((v) => Math.abs(v.z - z) < 1e-9).map((v) => v.y))
    expect(top(0)).toBeCloseTo(0.002, 6)
    expect(top(0.5)).toBeCloseTo(0.002 + STREET_SECTION_RULES.gutter.crossFall * 0.5, 6)
    expect(Math.min(...vertices.map((v) => v.y))).toBeCloseTo(0.002 - STREET_SECTION_RULES.gutter.thickness, 6)
  })

  it('frees the gutter\'s material too', () => {
    drawn.dispose()
  })
})
