import { appendFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The neck comes out of the trunk and goes into the head with no crease (owner's prints, 2026-12-15: a tube of the throat's girth on a flat-topped trunk, a shelf at the
 * shoulders and a crease round the neck's base; in front two lines either side of the throat and a flap of the trunk under it, a "turtleneck"; behind, the skull's lower round
 * showing as a flat pale ellipse between the hair and the neck, and in front the chin sitting on the tube with no fall under the jaw).
 *
 * The body's outer surface (every piece's skin and the head's, whichever is outside) is read in vertical half-planes about the trunk's axis, straight ahead, at 45
 * degrees, at the side, at 135 degrees and straight back: from a point on the neck's axis, rays every `STEP_DEGREES` from below (the shoulder at the side, the chest in front,
 * the upper back behind) up, each from far outside in, its first hit the outermost surface along it. From the neck-base joint (C7) the curve from the shoulder's top over the
 * trapezius and up the neck into the head is seen whole, and from the skull-base joint the one in front, from the chest over the sternal notch and the throat to the chin. The curve is cut into
 * steps of `ARC` along its length from where it is under `FROM_ACROMION` of the shoulders' half breadth out (and above `BELOW_NOTCH` under the notch) to `ONTO_HEAD` along the
 * head's skin, and it may not turn more than `MAX_TURN` between two steps: a crease turns at once, a round (the cervicomental angle, the shoulder's top) over many steps. At
 * rest and with the head at each end of each of its axes (the neck's rings above the chin are held inside the head over the head's whole range).
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure
const MAX_TURN = 30
const ARC = 0.002
const STEP_DEGREES = 0.25
const FROM_ACROMION = 0.9
const BELOW_NOTCH = 0.04
const ONTO_HEAD = 0.015
const LINES = { front: 0, beside: 45, side: 90, behind: 135, back: 180 } as const
/**
 * Open debt, only goes down: per body the worst turn (degrees) of any line in any pose that still passes `MAX_TURN`. All of it is where the neck meets the head: the neck's
 * rings over the chin plate are drawn inside the head for every turn the head can take (`insideHead`), which at rest leaves a groove under the jaw and the occiput (at the
 * shoulders' level on the women, the trunk's own sections under the trapezius). The way out is the neck's upper rows going with the head as it turns, so they need fitting at
 * rest only; then these come off.
 */
const OPEN: Readonly<Record<string, number>> = { child: 130, thin_f: 123, average_f: 118, full_f: 118, strong_f: 119, thin_m: 141, average_m: 148, full_m: 146, strong_m: 150 }
/** With `NECK_PROFILE_DUMP=<file>`, every curve is written there (one line per curve: body, pose, line, then the points as height and distance out in millimetres and the piece hit). */
const DUMP = process.env.NECK_PROFILE_DUMP

const skeletonOf = (id: string) => {
  const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
  return buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}

/** The greatest turn between two consecutive `ARC` steps along the polyline (degrees), and where (its height). */
const worstTurn = (points: readonly (readonly [number, number])[]): { turn: number; at: number } => {
  // resampled at equal steps of length
  const even: [number, number][] = [[points[0]![0], points[0]![1]]]
  let left = ARC
  for (let i = 1; i < points.length; i++) {
    let [px, py] = points[i - 1]!
    const [qx, qy] = points[i]!
    let span = Math.hypot(qx - px, qy - py)
    while (span >= left) {
      const t = left / span
      px += (qx - px) * t
      py += (qy - py) * t
      even.push([px, py])
      span -= left
      left = ARC
    }
    left -= span
  }
  let worst = { turn: 0, at: 0 }
  for (let i = 1; i < even.length - 1; i++) {
    const a = Math.atan2(even[i]![1] - even[i - 1]![1], even[i]![0] - even[i - 1]![0])
    const b = Math.atan2(even[i + 1]![1] - even[i]![1], even[i + 1]![0] - even[i]![0])
    let turn = Math.abs(b - a)
    if (turn > Math.PI) turn = 2 * Math.PI - turn
    turn = (turn * 180) / Math.PI
    if (turn > worst.turn) worst = { turn, at: even[i]![1] }
  }
  return worst
}

describe('the neck goes from the trunk into the head with no crease', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id] as const))('on "%s", at rest and with the head at the ends of its range', (id) => {
    const skeleton = skeletonOf(id)
    const mannequin = createMannequin(skeleton, { THREE })
    const headI = skeleton.index.get('head')!
    const def = skeleton.defs[headI]!
    const poses: { name: string; slot?: number; deg?: number }[] = [{ name: 'rest' }]
    def.axes.forEach((axis, n) => {
      for (const deg of [axis.min.deg, axis.max.deg]) if (deg !== 0) poses.push({ name: `${axis.name} ${deg}`, slot: skeleton.slot[headI]! + n, deg })
    })
    const at = (joint: string, k: number): number => skeleton.reference[skeleton.index.get(joint)! * 3 + k]!
    const { torso } = skeleton.measures.sections
    const notch = torso.neckBase.frontHeight!
    const reach = (FROM_ACROMION * torso.shoulders.breadth) / 2
    const found: string[] = []
    let worstOfAll = 0
    const ray = new THREE.Raycaster()
    for (const pose of poses) {
      const p = createPose(skeleton)
      if (pose.slot !== undefined) p[pose.slot] = pose.deg!
      const posed = createPosedSkeleton(skeleton)
      poseSkeleton(skeleton, p, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      const skins: THREE.Mesh[] = []
      mannequin.root.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (!mesh.isMesh || !/^(skin:.*|cranium)$/.test(mesh.name)) return
        const copy = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
        copy.matrixAutoUpdate = false
        copy.matrixWorld.copy(mesh.matrixWorld)
        copy.name = mesh.name
        skins.push(copy)
      })
      for (const [line, degrees] of Object.entries(LINES)) {
        // the point the curve is seen from, on the neck's axis at rest: straight ahead the skull-base joint (from there the chest, the notch, the throat and the chin's underside are
        // each in sight, the chin across none of them), elsewhere the neck-base joint (C7: from there the shoulder's top is in sight over the arm)
        const origin = new THREE.Vector3(at('neck', 0), at(degrees < 45 ? 'head' : 'neck', 1), at('neck', 2))
        const a = (degrees * Math.PI) / 180
        const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
        const curve: [number, number][] = []
        const pieces: string[] = []
        let onHead = 0
        let last: [number, number] | undefined
        for (let e = -85; e <= 85; e += STEP_DEGREES) {
          const el = (e * Math.PI) / 180
          const dir = out.clone().multiplyScalar(Math.cos(el)).add(new THREE.Vector3(0, Math.sin(el), 0))
          ray.set(origin.clone().addScaledVector(dir, 1), dir.clone().negate())
          const hit = ray.intersectObjects(skins, false)[0]
          if (!hit) continue
          const r = (hit.point.x - origin.x) * out.x + (hit.point.z - origin.z) * out.z
          const point: [number, number] = [r, hit.point.y]
          if (hit.point.y < notch - BELOW_NOTCH || r > reach) {
            curve.length = 0
            pieces.length = 0
            continue
          }
          // the step onto the head counts too: a chin or an occiput standing out over the neck is a jump the curve turns at
          // it ends at the head's farthest point out along the line (the chin's tip in front, past which the curve is the face's)
          if (hit.object.name === 'cranium' && last && onHead > 0 && r < last[0]) break
          if (hit.object.name === 'cranium') onHead += last ? Math.hypot(point[0] - last[0], point[1] - last[1]) : 0
          curve.push(point)
          pieces.push(hit.object.name)
          last = point
          if (onHead > ONTO_HEAD) break
        }
        if (DUMP) appendFileSync(DUMP, `${id}\t${pose.name}\t${line}\t${curve.map(([r, y], k) => `${(y * 1000).toFixed(1)},${(r * 1000).toFixed(1)},${pieces[k]}`).join(' ')}\n`)
        if (curve.length < 3) {
          found.push(`${pose.name}, ${line}: no curve`)
          continue
        }
        const worst = worstTurn(curve)
        worstOfAll = Math.max(worstOfAll, worst.turn)
        if (worst.turn > MAX_TURN) found.push(`${pose.name}, ${line}: ${worst.turn.toFixed(0)} degrees at ${((worst.at - at('neck', 1)) * 1000).toFixed(0)} mm from C7`)
      }
    }
    mannequin.dispose()
    const ceiling = OPEN[id]
    if (ceiling === undefined) expect(found).toEqual([])
    else {
      expect(found, `${id} is open debt: it passes now, take it off OPEN`).not.toEqual([])
      expect(worstOfAll, `${id}: the open debt only goes down`).toBeLessThanOrEqual(ceiling + 0.5)
    }
  })
})
