import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { HAIR_STYLES, createMannequin, hairCutOf } from '../src/mannequin'
import { HAIR_GRID } from '../src/mannequin/hair'
import type { HairLockReport } from '../src/mannequin/hair'

/**
 * The shape of the cuts (spec 027): the line of the hair covers the temple down to the sideburn, the shell over the scalp has the volume and the streaks of hair and the parting its cut
 * asks for, and a tail thins to its end with a flat section and clumps. Each reads the geometry the mannequin draws, on a man, a woman and a child.
 */
const { bodyMeasuresOf, buildSkeleton } = pure
const BODIES = [
  { name: 'child', stature: 1.15, sex: 'male', age: 6, build: 1 },
  { name: 'average M', stature: 1.75, sex: 'male', age: 30, build: 1 },
  { name: 'average F', stature: 1.63, sex: 'female', age: 30, build: 1 },
] as const
const STYLES = HAIR_STYLES.filter((style) => style !== 'none')
const degrees = (radians: number): number => (radians * 180) / Math.PI

const mannequinOf = (body: (typeof BODIES)[number], hair: (typeof HAIR_STYLES)[number]) => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))
  const mannequin = createMannequin(skeleton, { THREE, hair })
  const head = mannequin.nodes.get('head')!
  const mesh = head.getObjectByName('hair')!.children[0] as THREE.Mesh
  return { skeleton, mannequin, head, mesh, h: skeleton.measures.headHeight, ear: head.children.find((child) => child.name === 'ear')! }
}

describe('the temple is covered', () => {
  it.each(BODIES.map((body) => [body.name, body] as const))('the hairline of every cut comes down to the middle of the ear in front of it, on "%s"', (_name, body) => {
    for (const style of STYLES) {
      const shape = hairCutOf(style).shape!
      // the receding cuts leave the temple bare on purpose
      if (shape.recede > 0 || shape.bare) continue
      const { mannequin, mesh, h, ear } = mannequinOf(body, style)
      const line = mesh.geometry.userData.hairline as [number, number, number][]
      // the hairline between the temple and the ear, from the front (the samples are evenly round the head, from the middle of the forehead towards +x)
      const fromFront = (k: number): number => 180 - Math.abs((k * 360) / line.length - 180)
      const side = line.map((p, k) => ({ y: p[1], az: fromFront(k) })).filter((sample) => sample.az > 20 && sample.az < 100)
      const lowest = side.reduce((best, sample) => (sample.y < best.y ? sample : best))
      expect(lowest.y, `${style}: the sideburn comes down to the middle of the ear (ear at ${ear.position.y.toFixed(3)})`).toBeLessThanOrEqual(ear.position.y + 0.02 * h)
      // and is in front of the ear, not over or behind it
      const earAz = degrees(Math.atan2(Math.abs(ear.position.x), ear.position.z + 0 * h))
      expect(lowest.az, `${style}: in front of the ear at ${earAz.toFixed(0)} degrees`).toBeLessThan(earAz)
      // a line from the middle of the skull out through that point, at the height of the sideburn, meets the hair: the temple above it is covered
      const raycaster = new THREE.Raycaster()
      const local = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      const a = (((lowest.az + 5) * Math.PI) / 180) * 1
      raycaster.set(new THREE.Vector3(0, ear.position.y + 0.04 * h, 0), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)))
      expect(raycaster.intersectObject(local).length, `${style}: nothing over the temple at ${degrees(a).toFixed(0)} degrees`).toBeGreaterThan(0)
      local.material.dispose()
      mannequin.dispose()
    }
  })
})

describe('the shell is not a cap', () => {
  /** The thickness of the shell at the grid's column and row: the distance between its outer vertex and the inner one under it. */
  const thicknessAt = (geometry: THREE.BufferGeometry, rows: number, column: number, row: number): number => {
    const position = geometry.getAttribute('position')
    const outer = 2 * (column * rows + row)
    return new THREE.Vector3().fromBufferAttribute(position, outer).distanceTo(new THREE.Vector3().fromBufferAttribute(position, outer + 1))
  }

  it.each(BODIES.map((body) => [body.name, body] as const))('has volume and clumps over the crown, and a parting where the cut asks for one, on "%s"', (_name, body) => {
    const { columns, rows } = HAIR_GRID
    for (const style of STYLES) {
      const shape = hairCutOf(style).shape!
      // the shell's grid is read by column and row: the cuts with no open crown keep rows 1..rows, so row k of the list is the (k + 1)th from the crown
      if (shape.bare) continue
      const { mannequin, mesh, h } = mannequinOf(body, style)
      const row = 6
      const around = Array.from({ length: columns }, (_, c) => thicknessAt(mesh.geometry, rows, c, row))
      const mean = around.reduce((sum, t) => sum + t, 0) / columns
      expect(mean, `${style}: volume over the crown`).toBeGreaterThan(0.3 * shape.thickness * h)
      if (shape.tuft > 0) {
        const spread = Math.sqrt(around.reduce((sum, t) => sum + (t - mean) ** 2, 0) / columns) / mean
        expect(spread, `${style}: the clumps make the thickness uneven round the head (coefficient of variation)`).toBeGreaterThan(0.25 * shape.tuft * 0.5)
      }
      if (shape.part) {
        const c = Math.round(((shape.part.at / (2 * Math.PI)) * columns + columns) % columns)
        const beside = [-3, 3].map((step) => around[(c + step + columns) % columns]!)
        expect(around[c]!, `${style}: the parting takes the hair out along its line`).toBeLessThan(0.75 * Math.min(...beside))
      }
      mannequin.dispose()
    }
  })

  it('has a parting only where its cut has one, and nowhere else is the shell dented', () => {
    const { columns, rows } = HAIR_GRID
    const { mannequin, mesh } = mannequinOf(BODIES[1], 'ponytail')
    expect(hairCutOf('ponytail').shape!.part).toBeNull()
    const around = Array.from({ length: columns }, (_, c) => thicknessAt(mesh.geometry, rows, c, 6))
    const mean = around.reduce((sum, t) => sum + t, 0) / columns
    // with no parting no column falls under half of the mean
    expect(Math.min(...around)).toBeGreaterThan(0.5 * mean)
    mannequin.dispose()
  })
})

describe('the tail', () => {
  const tailOf = (mesh: THREE.Mesh): HairLockReport[] => mesh.geometry.userData.locks as HairLockReport[]
  /** The vertices of ring k of a lock. */
  const ringOf = (mesh: THREE.Mesh, lock: HairLockReport, k: number): THREE.Vector3[] =>
    Array.from({ length: lock.segments }, (_, s) => new THREE.Vector3().fromBufferAttribute(mesh.geometry.getAttribute('position'), lock.first + k * lock.segments + s))
  const extent = (points: THREE.Vector3[], axis: 'x' | 'z'): number => Math.max(...points.map((p) => p[axis])) - Math.min(...points.map((p) => p[axis]))
  const cyclicMaxima = (values: number[]): number => values.filter((v, i) => v > values[(i + values.length - 1) % values.length]! && v >= values[(i + 1) % values.length]!).length

  it.each(BODIES.map((body) => [body.name, body] as const))('the ponytail thins to its end, with a flat section and clumps of strands, on "%s"', (_name, body) => {
    const { mannequin, mesh } = mannequinOf(body, 'ponytail')
    const [lock] = tailOf(mesh)
    const gather = hairCutOf('ponytail').shape!.gather!
    expect(gather.kind).toBe('tail')
    const rings = lock!.width.length
    // the full rings: those before the round end
    const full = rings - 3
    const peak = lock!.width.indexOf(Math.max(...lock!.width))
    expect(lock!.width[peak]!, 'the girth thins after its peak').toBeGreaterThan(lock!.width[full - 1]!)
    for (let k = peak + 1; k < full; k++) expect(lock!.width[k]!, `ring ${k} no wider than the one before`).toBeLessThanOrEqual(lock!.width[k - 1]! + 1e-9)
    expect(lock!.width[full - 1]! / lock!.width[peak]!, 'the end is a thin share of the girth, not a tube').toBeLessThan(0.5)
    expect(lock!.width[full - 1]!, 'but not a point: the taper keeps its share of the root').toBeGreaterThan(0.1 * lock!.width[peak]!)
    // measured on the vertices: the width across (x) at the peak against the end
    const [atPeak, atEnd] = [ringOf(mesh, lock!, peak), ringOf(mesh, lock!, full - 1)]
    expect(extent(atEnd, 'x') / extent(atPeak, 'x'), 'the drawn width thins').toBeLessThan(0.5)
    // a flat section: deeper than wide is a tube; here it is shallower than it is wide
    expect(extent(atPeak, 'z'), 'the section is flat').toBeLessThan(0.9 * extent(atPeak, 'x'))
    // clumps: the section is more than an ellipse (an ellipse's distance from its centre has two maxima round it)
    const centre = atPeak.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(atPeak.length)
    expect(cyclicMaxima(atPeak.map((p) => p.distanceTo(centre))), 'strands round the section').toBeGreaterThanOrEqual(3)
    mannequin.dispose()
  })

  it('keeps the section of the hair it gathers: the girth comes from the cut, not from a size of its own', () => {
    const { mannequin, mesh } = mannequinOf(BODIES[1], 'ponytail')
    const [lock] = tailOf(mesh)
    const line = mesh.geometry.userData.hairline as [number, number, number][]
    const perimeter = line.reduce((sum, p, k) => sum + new THREE.Vector3(...p).distanceTo(new THREE.Vector3(...line[(k + 1) % line.length]!)), 0)
    // the shell is at least 2 mm thick, so the hair gathered is at least that section of the hairline's length, pressed
    expect(lock!.gathered).toBeGreaterThan(perimeter * 0.002)
    const peak = Math.max(...lock!.width)
    const depth = lock!.depth[lock!.width.indexOf(peak)]!
    // the section's area (an ellipse) at its fullest is the gathered one's, less the thinning that has begun and more the spread of the strands
    expect(Math.PI * peak * depth).toBeGreaterThan(0.5 * lock!.gathered)
    expect(Math.PI * peak * depth).toBeLessThan(1.6 * lock!.gathered)
    mannequin.dispose()
  })

  it('pigtails are a pair, one each side, and the bun is a ball that stays out of the head', () => {
    const pigtails = mannequinOf(BODIES[0], 'pigtails')
    const locks = tailOf(pigtails.mesh)
    expect(locks, 'one tail each side').toHaveLength(2)
    const sideOf = (lock: HairLockReport): number => Math.sign(ringOf(pigtails.mesh, lock, 0)[0]!.x)
    expect(new Set(locks.map(sideOf)).size, 'on opposite sides').toBe(2)
    pigtails.mannequin.dispose()
    const bun = mannequinOf(BODIES[2], 'bun')
    const [ball] = tailOf(bun.mesh)
    expect(ball!.kind).toBe('bun')
    const widest = Math.max(...ball!.width)
    expect(widest, 'a ball of coiled hair, wider than the stick a tail would be').toBeGreaterThan(0.03)
    bun.mannequin.dispose()
  })
})
