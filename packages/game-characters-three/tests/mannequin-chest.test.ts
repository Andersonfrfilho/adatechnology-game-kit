import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { reach } from '../src/mannequin/chest'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The front of the chest as drawn (spec 027): the thoracic skin read at rest, in its own frame. The transverse section at the nipple line (the chest station's ring) of an
 * adult woman has two maxima of projection, one each side, at the sourced nipple distance along the skin, and the midline between them lies the sourced midlineDepth behind them;
 * the sagittal profile through the nipple column turns sharply at the inframammary fold, at the sourced height under the nipple. A man shows the lower border of the pectoral
 * there instead. The child shows none of it: one maximum on the midline and no turn under the nipple. Expected values come from `measures.sections.chestFront`, whose sources
 * the data guard (game-characters, skeleton-chest-front.test.ts) checks.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure
type Body = (typeof MANNEQUIN_ROW)[number]
const WOMEN = MANNEQUIN_ROW.filter((body) => body.sex === 'female' && body.age >= 18)
const MEN = MANNEQUIN_ROW.filter((body) => body.sex === 'male' && body.age >= 18)
const CHILD = MANNEQUIN_ROW.find((body) => body.id === 'child')!
/** Along the skin, the maximum may sit this far from the sourced nipple: about one vertex of the ring either way. */
const ARC_TOLERANCE = 0.015
/** The fold is a ring of the piece: found within this of the sourced height. */
const FOLD_TOLERANCE = 0.005

const built = (body: Body) => {
  const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), posed)
  mannequin.apply(posed)
  let mesh: THREE.Mesh | undefined
  mannequin.root.traverse((object) => {
    if (object.name === 'skin:thoracic') mesh = object as THREE.Mesh
  })
  const base = skeleton.reference[skeleton.index.get('thoracic')! * 3 + 1]!
  const position = mesh!.geometry.getAttribute('position')
  const segments = (mesh!.userData.rings as unknown[]).length
  // the loft's side vertices come first, ring after ring, each ring `per` vertices in the order of the angle (k = 0 the front midline): the side is two triangles per vertex per gap
  // between rings (the caps, which come after, are not counted)
  const per = mesh!.geometry.groups[0]!.count / (6 * (segments - 1))
  const rings: { y: number; points: [number, number][] }[] = []
  for (let r = 0; r < segments; r++) {
    const points: [number, number][] = []
    for (let k = 0; k < per; k++) points.push([position.getX(r * per + k), position.getZ(r * per + k)])
    rings.push({ y: position.getY(r * per), points })
  }
  return { measures: skeleton.measures, mannequin, base, rings: rings.sort((a, b) => a.y - b.y), per, mesh: mesh! }
}

/** The front quarter of a ring towards +x (k = 0 to the side): arc length from the midline and z of each vertex. */
const frontQuarter = (points: readonly (readonly [number, number])[]): { arc: number; z: number }[] => {
  const quarter = points.length / 4
  const out = [{ arc: 0, z: points[0]![1] }]
  for (let k = 1; k <= quarter; k++) out.push({ arc: out[k - 1]!.arc + Math.hypot(points[k]![0] - points[k - 1]![0], points[k]![1] - points[k - 1]![1]), z: points[k]![1] })
  return out
}
/** The interior local maxima of z along the quarter (not the midline vertex), by a margin of 0.1 mm over both neighbours' lower side. */
const interiorMaxima = (quarter: readonly { arc: number; z: number }[]): { arc: number; z: number }[] =>
  quarter.filter((p, k) => k > 0 && k < quarter.length - 1 && p.z > quarter[k - 1]!.z + 1e-4 && p.z >= quarter[k + 1]!.z)
/** The sagittal profile through the vertex `k` of every ring: the turn of the slope dz/dy at each inner ring (the slope above less the slope below). */
const turns = (rings: readonly { y: number; points: readonly (readonly [number, number])[] }[], k: number): { y: number; z: number; turn: number }[] =>
  rings.slice(1, -1).map((ring, i) => {
    const below = rings[i]!
    const above = rings[i + 2]!
    const z = ring.points[k]![1]
    return { y: ring.y, z, turn: (above.points[k]![1] - z) / (above.y - ring.y) - (z - below.points[k]![1]) / (ring.y - below.y) }
  })
/** The crease about `y`: the profile's turns within twice `softness` of it, their sum and the height they centre on (weighted by the turn). */
const creaseOf = (column: readonly { y: number; turn: number }[], y: number, softness: number): { y: number; turn: number } => {
  const band = column.filter((p) => Math.abs(p.y - y) <= 2 * softness + 1e-6 && p.turn > 0)
  const turn = band.reduce((sum, p) => sum + p.turn, 0)
  return { y: band.reduce((sum, p) => sum + p.y * p.turn, 0) / turn, turn }
}
/** The slope of the lower pole (a parabola from the apex to the fold) where it meets the wall: what the crease turns by, less what its rounding takes off the parabola. */
const lowerPoleSlope = (front: pure.ChestFront): number => (2 * front.projection) / front.below
const ringAt = (rings: readonly { y: number; points: [number, number][] }[], y: number) => rings.find((ring) => Math.abs(ring.y - y) < 1e-7)!
/** The vertex of the front quarter nearest the given arc from the midline. */
const vertexAtArc = (quarter: readonly { arc: number }[], arc: number): number => quarter.reduce((best, p, k) => (Math.abs(p.arc - arc) < Math.abs(quarter[best]!.arc - arc) ? k : best), 0)

describe('chest front as drawn', () => {
  it.each(WOMEN.map((body) => [body.id, body] as const))('"%s": two breasts at the sourced nipple distance, the midlineDepth between them and the fold under them', (_id, body) => {
    const { measures, mannequin, base, rings } = built(body)
    const front = measures.sections.chestFront
    const chestY = measures.sections.torso.chest.height - base
    const chest = ringAt(rings, chestY)
    // transverse: one maximum each side, on the nipple, the midline the midlineDepth behind it
    for (const side of [1, -1]) {
      const points = side === 1 ? chest.points : [chest.points[0]!, ...chest.points.slice(1).reverse()].map(([x, z]): [number, number] => [-x, z])
      const quarter = frontQuarter(points)
      const maxima = interiorMaxima(quarter)
      expect(maxima.length, `side ${side}`).toBe(1)
      expect(Math.abs(maxima[0]!.arc - front.nippleToMidline)).toBeLessThan(ARC_TOLERANCE)
      expect(Math.abs(maxima[0]!.z - quarter[0]!.z - front.midlineDepth)).toBeLessThan(0.003)
    }
    // sagittal through the nipple: a fold (the profile's turn under it, spread over its softness) centred at the sourced height, turning by the lower pole's slope there
    const k = vertexAtArc(frontQuarter(chest.points), front.nippleToMidline)
    const fold = creaseOf(turns(rings, k), chestY - front.below, front.softness)
    expect(Math.abs(fold.y - (chestY - front.below))).toBeLessThan(FOLD_TOLERANCE)
    expect(fold.turn).toBeGreaterThan(0.5 * lowerPoleSlope(front))
    // the projection over the bare wall of the cleft (the midline at the same height) is greatest at the nipple line
    const column = rings.filter((ring) => ring.y > chestY - front.below && ring.y < chestY + front.above)
    const projectionAt = (ring: (typeof rings)[number]): number => ring.points[k]![1] - ring.points[0]![1]
    const top = column.reduce((best, ring) => (projectionAt(ring) > projectionAt(best) ? ring : best))
    expect(Math.abs(top.y - chestY)).toBeLessThan(0.01)
    // the whole breast is in the thoracic piece: the fold's crease above its bottom ring
    expect(chestY - front.below - front.softness).toBeGreaterThan(rings[0]!.y + 0.002)
    mannequin.dispose()
  })

  it.each(MEN.map((body) => [body.id, body] as const))('"%s": the pectorals with their lower border and the sternal groove between them', (_id, body) => {
    const { measures, mannequin, base, rings } = built(body)
    const front = measures.sections.chestFront
    const chestY = measures.sections.torso.chest.height - base
    const quarter = frontQuarter(ringAt(rings, chestY).points)
    const maxima = interiorMaxima(quarter)
    expect(maxima.length).toBe(1)
    expect(Math.abs(maxima[0]!.z - quarter[0]!.z - front.midlineDepth)).toBeLessThan(0.003)
    const k = vertexAtArc(quarter, front.nippleToMidline)
    const border = creaseOf(turns(rings, k), chestY - front.below, front.softness)
    expect(Math.abs(border.y - (chestY - front.below))).toBeLessThan(FOLD_TOLERANCE)
    expect(border.turn).toBeGreaterThan(0.5 * lowerPoleSlope(front))
    mannequin.dispose()
  })

  it('keeps the child flat: one maximum on the midline and no fold under the nipple line', () => {
    const { measures, mannequin, base, rings } = built(CHILD)
    const chestY = measures.sections.torso.chest.height - base
    const quarter = frontQuarter(ringAt(rings, chestY).points)
    expect(interiorMaxima(quarter)).toEqual([])
    const k = vertexAtArc(quarter, measures.sections.chestFront.nippleToMidline)
    const window = turns(rings, k).filter((p) => p.y > chestY - 0.06 && p.y < chestY)
    expect(Math.max(...window.map((p) => p.turn))).toBeLessThan(0.3)
    mannequin.dispose()
  })
})

/**
 * The light across the underbust (spec 027, round 2): a dark line ran round every adult woman under the chest. Cause: the lower trunk's surface rounds the corners of its sections
 * (between the axes its top ring lies up to half a centimetre inside the section), the thoracic piece's next ring was the section itself, a few millimetres higher, so the
 * skin stepped out in a ledge all round, and the rings at the fold were spaced along a different parameter than the seam (a twist). Read here: the profile's slope of every
 * column just above the seam against the lower trunk's just below it (a ledge is a jump of slope), and in the nipple column the turn of the normal across the fold, which
 * must spread over the fold's softness (a soft crease) rather than happen between two rings (a cut).
 */
describe('the skin across the underbust', () => {
  /** The largest jump of the profile's slope across the seam, any column: |d(x, z)/dy above - below|. A ledge of 5 mm in 4 mm of height is above 1. */
  const SLOPE_JUMP = 0.3
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s": the thoracic skin leaves the seam with the lower trunk\'s slope, all round', (_id, body) => {
    const { mannequin, rings } = built(body)
    let pelvis: THREE.Mesh | undefined
    mannequin.root.traverse((object) => {
      if (object.name === 'skin:pelvis') pelvis = object as THREE.Mesh
    })
    // the lower trunk's rows from its top (the seam) down, in its own frame: at rest the two frames differ by a translation only, so slopes compare
    const below = pelvis!.userData.rings as { y: number; outline: readonly (readonly [number, number])[] }[]
    const [seam, next] = [rings[0]!, rings[1]!]
    const dyAbove = next.y - seam.y
    const dyBelow = below[0]!.y - below[1]!.y
    let worst = 0
    seam.points.forEach(([x, z], k) => {
      const above = [(next.points[k]![0] - x) / dyAbove, (next.points[k]![1] - z) / dyAbove]
      const under = [(below[0]!.outline[k]![0] - below[1]!.outline[k]![0]) / dyBelow, (below[0]!.outline[k]![1] - below[1]!.outline[k]![1]) / dyBelow]
      worst = Math.max(worst, Math.hypot(above[0]! - under[0]!, above[1]! - under[1]!))
    })
    expect(worst).toBeLessThan(SLOPE_JUMP)
    mannequin.dispose()
  })

  /**
   * The light across the underbust, as it is drawn: the normals the renderer reads (after the seam's normals are shared), in the world, column by column all round the trunk, from
   * three rows of the lower trunk under the seam to three rings of the thoracic piece over it. A dark line round the trunk is a ring where the normal turns at once: before chest
   * round 2 (c6858325b^) the step between two rings turned it by 24 to 62 degrees in the women, 12 to 18 in the men and 13 in the child; now at most 7.6 on the 9 bodies. A
   * surface that curves as skin does turns by a few degrees from one ring to the next here.
   */
  const NORMAL_STEP = (10 * Math.PI) / 180
  const ROWS_EACH_SIDE = 3
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s": no ring across the seam turns the light at once, all round', (_id, body) => {
    const { mannequin, mesh: upper, per } = built(body)
    mannequin.root.updateMatrixWorld(true)
    let lower: THREE.Mesh | undefined
    mannequin.root.traverse((object) => {
      if (object.name === 'skin:pelvis') lower = object as THREE.Mesh
    })
    const rows = lower!.userData.rings as { y: number; outline: readonly (readonly [number, number])[] }[]
    const lp = lower!.geometry.getAttribute('position')
    const ln = lower!.geometry.getAttribute('normal')
    const un = upper.geometry.getAttribute('normal')
    const up = upper.geometry.getAttribute('position')
    // a row of the lower trunk is an outline (x, z) at a height: its vertices are found by their floats
    const byXZ = new Map<string, number[]>()
    for (let v = 0; v < lp.count; v++) {
      const key = `${lp.getX(v)},${lp.getZ(v)}`
      byXZ.set(key, [...(byXZ.get(key) ?? []), v])
    }
    const lowerVertex = (r: number, k: number): number => {
      const row = rows[r]!
      const found = byXZ.get(`${Math.fround(row.outline[k]![0])},${Math.fround(row.outline[k]![1])}`)!
      return found.reduce((best, v) => (Math.abs(lp.getY(v) - row.y) < Math.abs(lp.getY(best) - row.y) ? v : best))
    }
    const world = (position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, normal: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, v: number, mesh: THREE.Mesh) => ({
      y: new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld).y,
      n: new THREE.Vector3().fromBufferAttribute(normal, v).transformDirection(mesh.matrixWorld),
    })
    let worst = 0
    let where = ''
    for (let k = 0; k < per; k++) {
      const column = [
        ...Array.from({ length: ROWS_EACH_SIDE }, (_, i) => world(lp, ln, lowerVertex(ROWS_EACH_SIDE - i, k), lower!)),
        ...Array.from({ length: ROWS_EACH_SIDE + 1 }, (_, r) => world(up, un, r * per + k, upper)),
      ].sort((a, b) => a.y - b.y)
      for (let i = 1; i < column.length; i++) {
        const turn = column[i]!.n.angleTo(column[i - 1]!.n)
        if (turn > worst) {
          worst = turn
          where = `column ${k}, ${column[i - 1]!.y.toFixed(3)} to ${column[i]!.y.toFixed(3)} m`
        }
      }
    }
    expect(worst, `the most the normal turns between two rings (${where}), radians`).toBeLessThan(NORMAL_STEP)
    mannequin.dispose()
  })

  it.each([...WOMEN, ...MEN].map((body) => [body.id, body] as const))('"%s": the fold (or the pectoral\'s border) turns the light over its softness, not between two rings', (_id, body) => {
    const { measures, mannequin, base, rings, per, mesh } = built(body)
    const front = measures.sections.chestFront
    const chestY = measures.sections.torso.chest.height - base
    const foldY = chestY - front.below
    const k = vertexAtArc(frontQuarter(ringAt(rings, chestY).points), front.nippleToMidline)
    const normal = mesh.geometry.getAttribute('normal')
    const position = mesh.geometry.getAttribute('position')
    // the column's vertices by height (the mesh's rings are its first vertices, `per` each), across the fold's band
    const column = Array.from({ length: rings.length }, (_, r) => r * per + k)
      .map((v) => ({ y: position.getY(v), n: new THREE.Vector3().fromBufferAttribute(normal, v) }))
      .sort((a, b) => a.y - b.y)
      .filter((p) => p.y >= foldY - 2 * front.softness - 1e-6 && p.y <= foldY + 2 * front.softness + 1e-6)
    // the crease's turn: the most the normal leaves the wall's under it; no step between two rings takes more than 40 % of it
    const peak = Math.max(...column.map((p) => p.n.angleTo(column[0]!.n)))
    const steps = column.slice(1).map((p, i) => p.n.angleTo(column[i]!.n))
    expect(peak).toBeGreaterThan(0.2)
    expect(Math.max(...steps)).toBeLessThan(0.4 * peak)
    mannequin.dispose()
  })
})

it('keeps the full neck radius when a sampling ray passes through a shared vertex', () => {
  const radius = 0.052
  const angles = Array.from({ length: 96 }, (_, i) => (i / 96) * 2 * Math.PI)
  const outline = angles.map((a) => [radius * Math.sin(a), radius * Math.cos(a)] as const)
  for (const a of angles) expect(reach(outline, 0, 0, a)).toBeCloseTo(radius, 10)
})
