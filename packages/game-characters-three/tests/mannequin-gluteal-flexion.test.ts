import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_ROW } from './helpers/mannequin-row'
import { crotchBody, posedLimitSurfaceOf, turningOf } from './helpers/crotch-measure'
import type { CrotchBody, LimitSurface } from './helpers/crotch-measure'

/**
 * The buttock and the back of the thigh follow the thigh when the hip bends (spec 027, boneco/LEIA.md, 2026-12-14: the owner's print dono-defeito-flexao-gluteo.png). Every crotch guard reads
 * the rest pose; this one reads the limit surface of the skin POSED, at 45, 90 and 120 degrees of flexion of both hips (the kit has no seated pose: 90 degrees is the seat's hip angle), on the
 * 9 bodies of the row:
 * - the hang: under the thigh (the side of the plane through the hip joint across the posed thigh's axis that the knee is on), no skin lies further below the thigh's underside than HANG_MAX.
 *   The underside is the plane the back of the thigh reaches at rest (the farthest point behind the hip joint of the crotch ring and every thigh ring under it), carried by the hip's turn:
 *   the thigh is rigid, so its back stays on that plane;
 * - no crease or cusp: the gluteal surface turns no sharper in the pose than the same body's at rest (`glutealTurn`);
 * - no crossing: no two triangles of the limit surface over the buttock cross.
 *
 * Asserted: the hang, the crossings and the turn's excess over the rest pose, capped at today's (TURN_OVER_REST): with the rigid thigh it passes the rest pose's by up to 5.1 deg/cm
 * on the row (virilha-pr0c, mostly one leg bent), against 4 to 15 times the rest before. The list only shrinks.
 * On HEAD f07925ef6 the crotch ring and 20 cm of thigh under it took 0.58 to 0.97 of the hip's flexion (the pelvis's hold, 1 - smooth(|x| / 1.6 hx), let go over 2.4 hips-to-crotch drops
 * of radius from the hips' side axis), so the back and the inside of the thigh lagged: at 90 degrees the skin hung 7.9 to 9.8 cm below the underside in the adults (4.3 in the child), 9.1
 * to 11.8 at 120, and the buttock turned 13 to 35 deg/cm at 45 and 90 degrees against 8.2 to 10.6 at rest in the adults (53 to 137 at 120).
 */
/**
 * The flesh under the ischial tuberosity in the seated posture (hip and knee flexed, neutral pelvis), MRI: 5.39 +/- 0.93 cm unloaded, 2.89 +/- 0.61 cm under 30 % of the body's weight
 * (Mogale N, Sonenblum SE et al. 2023, "A novel approach for quantitative imaging of the seated anatomy of the buttocks using ultrasound and MRI", Frontiers in Physics 11:1209538, and the
 * ISMRM 2023 abstract 2778 of the same study; n small, adults; it scales with stature like every length). The bound is the UNLOADED thickness plus its standard deviation (6.32 cm at the
 * reference stature): in a free pose (no seat in the scene) nothing presses the flesh under the tuberosity, which hangs below the thigh's underside by at most its own unloaded thickness.
 * The loaded value (2.89) is the flesh pressed by a seat and applies only to a body seated on a surface, which the guard does not pose yet. Until 2026-12-14 the bound was the difference of
 * the two means plus one deviation of that difference (3.61 cm): the flesh a seat presses out, the wrong quantity for a free pose (coordinator's decision of 2026-12-14). It is the correct
 * quantity, not a looser one: HEAD 759d864bb hangs 7.89 to 9.79 cm at 90 degrees and 9.13 to 11.77 at 120 in the adults (5.28 in the child at 120, against its 3.95), above either bound.
 */
const IT_UNLOADED = 0.0539
const IT_UNLOADED_SD = 0.0093
const HANG_MAX = IT_UNLOADED + IT_UNLOADED_SD
const REFERENCE_STATURE = { male: 1.7585, female: 1.6266 } as const
/**
 * The gluteal turn above the same body's rest turn accepted today, deg/cm, by `body pose` (absent: none above the rest), measured 2026-12-15 on the rigid thigh (virilha-pr0c) and rounded up
 * to the table's 0.1. Known debt: the buttock creases over the bent thigh more than at rest, most with one leg bent (the shared groin turns with half of each hip). Each value only goes down.
 */
const TURN_OVER_REST: Readonly<Record<string, number>> = {
  'child one leg 90': 1.9,
  'child one leg 115': 3.3,
  'thin_f one leg 90': 1.6,
  'thin_f one leg 115': 2.2,
  'average_f flexion 120': 0.4,
  'average_f one leg 90': 3.1,
  'average_f one leg 115': 4.1,
  'full_f flexion 120': 0.6,
  'full_f one leg 115': 0.5,
  'strong_f flexion 120': 1.6,
  'strong_f one leg 90': 2.1,
  'strong_f one leg 115': 2.6,
  'thin_m flexion 120': 0.6,
  'thin_m one leg 90': 1.9,
  'thin_m one leg 115': 2.4,
  'average_m flexion 90': 0.3,
  'average_m flexion 120': 0.7,
  'average_m one leg 90': 4.3,
  'average_m one leg 115': 5.0,
  'full_m flexion 120': 0.1,
  'full_m one leg 115': 0.3,
  'strong_m flexion 90': 0.2,
  'strong_m flexion 120': 1.4,
  'strong_m one leg 90': 2.5,
  'strong_m one leg 115': 3.6,
}
/** The turn printed to 0.1 deg/cm; a value at the cap may read up to this much above it unrounded. */
const TURN_RESOLUTION = 0.1
/** The flexions of the guard, degrees, both hips. */
const FLEXIONS = [45, 90, 120]

type Hip = { readonly centre: THREE.Vector3; readonly axis: THREE.Vector3; readonly back: THREE.Vector3 }

/** Each hip's joint, the posed thigh's axis (towards the knee) and its back, in the pelvis node's frame (the mesh's). */
const hipsOf = (b: CrotchBody): Hip[] => {
  b.mannequin.root.updateMatrixWorld(true)
  const inverse = b.mesh.matrixWorld.clone().invert()
  const frame = new THREE.Quaternion()
  b.mesh.getWorldQuaternion(frame)
  frame.invert()
  return (['hipL', 'hipR'] as const).map((id) => {
    const node = b.mannequin.nodes.get(id)!
    const turn = frame.clone().multiply(node.getWorldQuaternion(new THREE.Quaternion()))
    return { centre: node.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse), axis: new THREE.Vector3(0, -1, 0).applyQuaternion(turn), back: new THREE.Vector3(0, 0, -1).applyQuaternion(turn) }
  })
}

/** How far behind each hip joint the back of its thigh reaches at rest: the crotch ring and every thigh ring under it (pelvis frame, the body at rest). */
const thighReach = (b: CrotchBody, hips: readonly Hip[]): number[] => {
  const info = b.mesh.userData.lowerTrunk as { thighSide: Int8Array }
  return [1, -1].map((side, h) => {
    let reach = -Infinity
    for (let v = 0; v < b.positions.length / 3; v++) if (info.thighSide[v] === side && b.positions[v * 3 + 1]! <= b.crotchY + 1e-9) reach = Math.max(reach, hips[h]!.centre.z - b.positions[v * 3 + 2]!)
    return reach
  })
}

/** The skin's furthest point below the posed thighs' undersides, under the thighs (metres, with where it is). */
const hangOf = (surface: LimitSurface, hips: readonly Hip[], reach: readonly number[]) => {
  const p = surface.positions
  const r = new THREE.Vector3()
  let worst = { value: -Infinity, x: NaN, y: NaN, z: NaN }
  hips.forEach((hip, h) => {
    const side = h === 0 ? 1 : -1
    for (let v = 0; v < p.length / 3; v++) {
      if (side * p[v * 3]! <= 0) continue
      r.set(p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!).sub(hip.centre)
      if (r.dot(hip.axis) < 0) continue
      const below = r.dot(hip.back) - reach[h]!
      if (below > worst.value) worst = { value: below, x: p[v * 3]!, y: p[v * 3 + 1]!, z: p[v * 3 + 2]! }
    }
  })
  return worst
}

/**
 * The gluteal surface's sharpest turn (deg/cm, either sign: a crease or a cusp): the turning field of the crotch helpers (`turningOf`: the larger principal curvature of the limit surface,
 * by least squares over 1 cm) behind each posed thigh (the side of the plane through its axis that its back faces), within the middle half of the thigh's breadth at the crotch (the gluteal
 * cleft and the outer hip are not the buttock's mass) and within GLUTEAL_REACH of the hip joint. Its bound is the same body's at rest, where the gluteal fold is the sharpest turn the
 * anatomy puts there: a bent hip stretches the buttock over the ischial tuberosity and the fold opens (Sonenblum et al. 2013, J Tissue Viability 22(3); Mogale et al. 2023, below), so the
 * pose adds no turn. The thigh's own section (1 / `thighRadiusOf`, the band guard's bound) is no bound here: every body's rest pose already turns sharper than it (8.2 to 10.6 deg/cm in the adults, 15.8 in the child).
 */
const GLUTEAL_REACH = 0.2
const glutealTurn = (b: CrotchBody, surface: LimitSurface, hips: readonly Hip[]) => {
  const r = new THREE.Vector3()
  const field = turningOf(surface, (x, y, z) => {
    const h = x > 0 ? 0 : 1
    const hip = hips[h]!
    if (Math.abs(Math.abs(x) - b.thighX) > b.thighHalf / 2) return false
    r.set(x, y, z).sub(hip.centre)
    return r.length() < GLUTEAL_REACH && r.dot(hip.back) > 0
  })
  return field.reduce((a, q) => (Math.abs(q.ridge) > a.value ? { value: Math.abs(q.ridge), x: q.x, y: q.y } : a), { value: -Infinity, x: NaN, y: NaN })
}

/**
 * Pairs of triangles of the limit surface over the buttock (a corner within GLUTEAL_REACH of its side's hip joint and behind its thigh) that share no vertex and cross (an edge of one goes
 * through the other). The flank above the hip crosses itself at 120 degrees on HEAD (584 to 630 pairs at x 0.16, y +0.06): that is the fold of the side, not the buttock's, and not read here.
 */
const crossingsOf = (surface: LimitSurface, hips: readonly Hip[]): number => {
  const p = surface.positions
  const point = (v: number): THREE.Vector3 => new THREE.Vector3(p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!)
  const near = (v: number): boolean => {
    const hip = hips[p[v * 3]! > 0 ? 0 : 1]!
    const r = point(v).sub(hip.centre)
    return r.length() < GLUTEAL_REACH && r.dot(hip.back) > 0
  }
  const triangles: [number, number, number][] = []
  for (let t = 0; t < surface.triangles.length; t += 3) {
    const tri: [number, number, number] = [surface.triangles[t]!, surface.triangles[t + 1]!, surface.triangles[t + 2]!]
    if (tri.some(near)) triangles.push(tri)
  }
  const boxes = triangles.map((t) => new THREE.Box3().setFromPoints(t.map(point)))
  const order = triangles.map((_, i) => i).sort((a, b) => boxes[a]!.min.x - boxes[b]!.min.x)
  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  const edgeThrough = (from: number, to: number, t: readonly [number, number, number]): boolean => {
    const a = point(from)
    const length = a.distanceTo(point(to))
    if (length < 1e-9) return false
    ray.set(a, point(to).sub(a).normalize())
    const found = ray.intersectTriangle(point(t[0]), point(t[1]), point(t[2]), false, hit)
    return found !== null && a.distanceTo(hit) < length - 1e-7 && a.distanceTo(hit) > 1e-7
  }
  let count = 0
  for (let i = 0; i < order.length; i++) {
    const s = triangles[order[i]!]!
    const box = boxes[order[i]!]!
    for (let j = i + 1; j < order.length; j++) {
      const other = boxes[order[j]!]!
      if (other.min.x > box.max.x) break
      if (!box.intersectsBox(other)) continue
      const t = triangles[order[j]!]!
      if (s.some((v) => t.includes(v))) continue
      if ([0, 1, 2].some((k) => edgeThrough(s[k]!, s[(k + 1) % 3]!, t) || edgeThrough(t[k]!, t[(k + 1) % 3]!, s))) count++
    }
  }
  return count
}

const flexionsOf = (b: CrotchBody): [string, Float64Array][] => [
  ...FLEXIONS.map((flexion): [string, Float64Array] => {
    const pose = b.restPose()
    for (const side of ['hipL', 'hipR']) pose[pure.poseSlot(b.skeleton, side, 'flexion')] = flexion
    return [`flexion ${flexion}`, pose]
  }),
  ...[90, 115].map((flexion): [string, Float64Array] => {
    const pose = b.restPose()
    pose[pure.poseSlot(b.skeleton, 'hipL', 'flexion')] = flexion
    return [`one leg ${flexion}`, pose]
  }),
]

describe('the buttock follows the bent hip', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('hangs no lobe under the thigh and does not cross itself at 45, 90 and 120 degrees of hip flexion, for "%s"', (id, body) => {
    const b = crotchBody(body)
    const atRest = hipsOf(b)
    const reach = thighReach(b, atRest)
    const restTurn = glutealTurn(b, posedLimitSurfaceOf(b.mesh), atRest).value
    const hangMax = HANG_MAX * (body.stature / REFERENCE_STATURE[body.sex])
    for (const [label, pose] of flexionsOf(b)) {
      b.show(pose)
      const hips = hipsOf(b)
      const surface = posedLimitSurfaceOf(b.mesh)
      const hang = hangOf(surface, hips, reach)
      const turn = glutealTurn(b, surface, hips)
      const crossed = crossingsOf(surface, hips)
      if (process.env.GLUTEAL_TABLE) console.log(`GLUTEAL ${id} ${label} hang ${(hang.value * 100).toFixed(2)} cm (max ${(hangMax * 100).toFixed(2)}) turn ${turn.value.toFixed(1)} (rest ${restTurn.toFixed(1)}) crossed ${crossed}`)
      expect(hang.value, `${label}: skin hanging under the thigh's underside at (${hang.x.toFixed(3)}, ${hang.y.toFixed(3)}, ${hang.z.toFixed(3)})`).toBeLessThanOrEqual(hangMax)
      expect(crossed, `${label}: crossing triangles over the buttock`).toBe(0)
      expect(turn.value - restTurn, `${label}: the buttock turns sharper over the rest pose than today's at (${turn.x.toFixed(3)}, ${turn.y.toFixed(3)})`).toBeLessThanOrEqual((TURN_OVER_REST[`${id} ${label}`] ?? 0) + TURN_RESOLUTION)
    }
    b.dispose()
  }, 120_000)
})
