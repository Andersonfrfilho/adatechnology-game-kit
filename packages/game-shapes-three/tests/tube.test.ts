import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { coincidentFacesOf, tubeGeometry, tubeOf } from '../src'

/** A stretch of a spun concrete pole: 19 to 17 cm of outer radius, 5 cm of wall, 16 sides, its wall cut in rows of 5 cm. */
const TUBE = { radiusTop: 0.17, radiusBottom: 0.19, height: 1.2, segments: 16, wall: 0.05 }
const CELL = 0.05

/** The triangles of a geometry: their centres and the normals of their first corners. */
const triangles = (geometry: THREE.BufferGeometry): Array<{ centre: THREE.Vector3; normal: THREE.Vector3 }> => {
  const flat = geometry.toNonIndexed()
  const position = flat.getAttribute('position')
  const normal = flat.getAttribute('normal')
  const out: Array<{ centre: THREE.Vector3; normal: THREE.Vector3 }> = []
  for (let i = 0; i + 2 < position.count; i += 3) {
    const centre = new THREE.Vector3()
    for (let k = 0; k < 3; k++) centre.add(new THREE.Vector3().fromBufferAttribute(position, i + k))
    out.push({ centre: centre.divideScalar(3), normal: new THREE.Vector3().fromBufferAttribute(normal, i) })
  }
  return out
}

/** Where a look along -z at `[x, y]` from the front first meets the tube, or null. */
const firstZ = (geometry: THREE.BufferGeometry, x: number, y: number): number | null =>
  new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1)).intersectObject(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), false)[0]?.point.z ?? null

describe('a tube with cells of its wall knocked out', () => {
  it('keeps what it was built from, gaps and all, so it can be built again with one more', () => {
    const whole = tubeGeometry(THREE, TUBE)
    expect(tubeOf(whole)).toEqual(TUBE)
    const holed = tubeGeometry(THREE, TUBE, { cell: CELL, cells: [12 * 16, 13 * 16] })
    expect(tubeOf(holed)?.gaps).toEqual({ cell: CELL, cells: [12 * 16, 13 * 16] })
  })

  it('opens the cell through the wall: a look through it meets the far wall, a look beside it the near one', () => {
    // side 0 runs from the angle 0 (+z) towards +x; row 12 is 0 to 5 cm over the middle
    const holed = tubeGeometry(THREE, TUBE, { cell: CELL, cells: [12 * 16] })
    const x = 0.18 * Math.sin(Math.PI / 16)
    expect(firstZ(holed, x, 0.025)!).toBeLessThan(0)
    expect(firstZ(holed, x, -0.05)!).toBeGreaterThan(0.1)
    expect(firstZ(tubeGeometry(THREE, TUBE), x, 0.025)!).toBeGreaterThan(0.1)
  })

  it('closes each side of a gap with the broken wall where the wall goes on, and none between two cells that are both gone', () => {
    // two cells one over the other and one beside the lower: one gap of three cells
    const holed = tubeGeometry(THREE, TUBE, { cell: CELL, cells: [12 * 16, 13 * 16, 12 * 16 + 1] })
    const tris = triangles(holed)
    const inWall = (t: { centre: THREE.Vector3 }): boolean => Math.hypot(t.centre.x, t.centre.z) > 0.12 && t.centre.z > 0
    // the floor of the gap (facing up at 0) under both lower cells, its roof (facing down at 10 cm) over the upper one and at 5 cm over the one beside it
    expect(tris.filter((t) => inWall(t) && t.normal.y > 0.99 && Math.abs(t.centre.y) < 1e-6).length).toBe(4)
    expect(tris.filter((t) => inWall(t) && t.normal.y < -0.99 && Math.abs(t.centre.y - 0.1) < 1e-6).length).toBe(2)
    expect(tris.filter((t) => inWall(t) && t.normal.y < -0.99 && Math.abs(t.centre.y - 0.05) < 1e-6).length).toBe(2)
    // nothing on the line between the two cells one over the other, nor between the two side by side
    expect(tris.filter((t) => inWall(t) && Math.abs(t.normal.y) > 0.99 && Math.abs(t.centre.y - 0.05) < 1e-6 && Math.atan2(t.centre.x, t.centre.z) < Math.PI / 8).length).toBe(0)
    expect(coincidentFacesOf(new THREE.Mesh(holed) as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  })
})

describe('a tube whose cover spalled off round a hole', () => {
  it('sinks the outer face of a spalled cell into the wall, never through it, and keeps the spalls to build it again', () => {
    // side 0 row 12 gone, side 1 row 12 spalled 2 cm
    const holed = tubeGeometry(THREE, TUBE, { cell: CELL, cells: [12 * 16], spalls: [[12 * 16 + 1, 0.02]] })
    expect(tubeOf(holed)?.gaps?.spalls).toEqual([[12 * 16 + 1, 0.02]])
    // a look at the middle of the spalled cell meets its face 2 cm (along the look, a little more) behind where the whole tube's face is
    const a = (Math.PI * 2 * 1.5) / 16
    const x = 0.17 * Math.sin(a)
    const whole = firstZ(tubeGeometry(THREE, TUBE), x, 0.025)!
    const sunk = firstZ(holed, x, 0.025)!
    expect(whole - sunk).toBeGreaterThan(0.015)
    expect(whole - sunk).toBeLessThan(0.03)
    // a spall deeper than half the wall stops there: the bars' half of it stays
    const deep = tubeGeometry(THREE, TUBE, { cell: CELL, cells: [], spalls: [[12 * 16 + 1, 0.2]] })
    expect(whole - firstZ(deep, x, 0.025)!).toBeLessThan(0.035)
  })

  it('closes the edge between a sunk cell and the whole cover round it with broken wall facing the sunk one, and no two faces coincide (§13)', () => {
    const spalls: Array<readonly [number, number]> = [[11 * 16, 0.02], [13 * 16, 0.01], [12 * 16 + 1, 0.015], [12 * 16 + 15, 0.02], [13 * 16 + 1, 0.02]]
    const holed = tubeGeometry(THREE, TUBE, { cell: CELL, cells: [12 * 16], spalls })
    const tris = triangles(holed)
    const inWall = (t: { centre: THREE.Vector3 }): boolean => Math.hypot(t.centre.x, t.centre.z) > 0.12 && t.centre.z > 0
    // the step at the bottom of the sunk cell under the gap (row 11, its top 5 cm under the middle): the cover of row 10 stands out under it, facing up at -5 cm
    expect(tris.filter((t) => inWall(t) && t.normal.y > 0.99 && Math.abs(t.centre.y + 0.05) < 1e-6).length).toBeGreaterThan(0)
    // the floor of the gap reaches only to the sunk face of the cell under it
    const floor = tris.filter((t) => inWall(t) && t.normal.y > 0.99 && Math.abs(t.centre.y) < 1e-6 && Math.atan2(t.centre.x, t.centre.z) > 0 && Math.atan2(t.centre.x, t.centre.z) < Math.PI / 8)
    expect(floor.length).toBe(2)
    expect(coincidentFacesOf(new THREE.Mesh(holed) as never, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
  })
})
