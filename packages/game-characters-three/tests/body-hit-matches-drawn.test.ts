import { SEGMENT_TREE } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { bodyCases, capsuleOf, distanceToAxis, drawnJoints, drawnSegments, pureOf, toRest, verticesOf } from './support/body-probe'
import type { Capsule } from './support/body-probe'

/**
 * Guard `body-hit-matches-drawn` (spec 027 T0.3): the capsule a shot is resolved against must be where the body is drawn. For every body of the catalogue, at rest, built the way
 * the test area builds it (pipeline A: drawn at 1.8 m, root scaled to the pure height), each segment of the pure tree against the meshes drawn for it:
 *  - joint distance, pure joint to drawn joint, at most 2 cm (only joints that mean the same in both: shoulder, elbow, wrist, hip, knee, ankle, head);
 *  - capsule coverage: at least 60% of the drawn vertices of the segment inside the capsule;
 *  - air: at most 30% of the capsule surface outside the box of the drawn segment.
 * A segment fails when any of them fails. A ratchet: `FAILING_CEILING` is today's count of (body, segment) pairs and may only fall. `BODY_GUARD_TABLE=1` prints the table.
 */
const MAX_JOINT_METRES = 0.02
const MIN_INSIDE = 0.6
const MAX_OUTSIDE_BOX = 0.3
/** Today's count of failing (body, segment) pairs; lower it when a fix lands, never raise it. */
const FAILING_CEILING = 712

const SAME_JOINT = new Set(['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'head'])
const jointKindOf = (joint: string): string => joint.replace(/[LR]$/, '')

/** About 560 points on the surface of a capsule (21 rings of 16 on the barrel, a Fibonacci hemisphere at each end). */
const surfacePoints = (capsule: Capsule): THREE.Vector3[] => {
  const out: THREE.Vector3[] = []
  const axis = capsule.b.clone().sub(capsule.a)
  const length = axis.length()
  const dir = length === 0 ? new THREE.Vector3(0, 1, 0) : axis.clone().divideScalar(length)
  const u = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
  const v = new THREE.Vector3().crossVectors(dir, u)
  if (length > 0) {
    for (let i = 0; i < 21; i++) {
      for (let k = 0; k < 16; k++) {
        const angle = (k / 16) * Math.PI * 2
        const ring = u.clone().multiplyScalar(Math.cos(angle) * capsule.radius).add(v.clone().multiplyScalar(Math.sin(angle) * capsule.radius))
        out.push(capsule.a.clone().add(dir.clone().multiplyScalar((i / 20) * length)).add(ring))
      }
    }
  }
  const golden = Math.PI * (3 - Math.sqrt(5))
  const caps = length > 0 ? 120 : 240
  for (const [end, sign] of length > 0 ? ([[capsule.a, -1], [capsule.b, 1]] as const) : ([[capsule.a, 0]] as const)) {
    for (let i = 0; i < caps; i++) {
      const t = (i + 0.5) / caps
      const h = sign === 0 ? 1 - 2 * t : sign * t
      const r = Math.sqrt(1 - h * h)
      const phi = i * golden
      const p = u.clone().multiplyScalar(Math.cos(phi) * r).add(v.clone().multiplyScalar(Math.sin(phi) * r)).add(dir.clone().multiplyScalar(h))
      out.push(end.clone().add(p.multiplyScalar(capsule.radius)))
    }
  }
  return out
}

type Row = { readonly body: string; readonly segment: string; readonly jointCm: number | undefined; readonly inside: number; readonly outside: number; readonly failsJoint: boolean; readonly failsInside: boolean; readonly failsOutside: boolean; readonly score: number }

const measureAll = (): { rows: Row[]; failing: Row[] } => {
  const rows: Row[] = []
  for (const bodyCase of bodyCases()) {
    const rig = bodyCase.make('A')
    toRest(rig)
    const joints = drawnJoints(rig)
    const drawn = drawnSegments(rig)
    const pure = pureOf(bodyCase.height, bodyCase.build)
    for (const node of SEGMENT_TREE) {
      const meshes = drawn[node.id] ?? []
      if (meshes.length === 0) continue
      const part = pure.spec.parts.find((candidate) => candidate.id === node.id)!
      const capsule = capsuleOf(part)
      const vertices = verticesOf(meshes)
      const inside = vertices.filter((vertex) => distanceToAxis(vertex, capsule) <= capsule.radius).length / vertices.length
      const box = new THREE.Box3().setFromPoints(vertices)
      const points = surfacePoints(capsule)
      const outside = points.filter((point) => !box.containsPoint(point)).length / points.length
      const pureJoint = pure.rig.joints[node.joint]
      const drawnJoint = joints[node.joint]
      const jointMetres = SAME_JOINT.has(jointKindOf(node.joint)) ? Math.hypot(pureJoint[0] - drawnJoint.x, pureJoint[1] - drawnJoint.y, pureJoint[2] - drawnJoint.z) : undefined
      const failsJoint = jointMetres !== undefined && jointMetres > MAX_JOINT_METRES
      const failsInside = inside < MIN_INSIDE
      const failsOutside = outside > MAX_OUTSIDE_BOX
      rows.push({
        body: bodyCase.id,
        segment: node.id,
        jointCm: jointMetres === undefined ? undefined : jointMetres * 100,
        inside,
        outside,
        failsJoint,
        failsInside,
        failsOutside,
        score: Math.max((jointMetres ?? 0) / MAX_JOINT_METRES, MIN_INSIDE / Math.max(inside, 1e-3), outside / MAX_OUTSIDE_BOX),
      })
    }
  }
  return { rows, failing: rows.filter((row) => row.failsJoint || row.failsInside || row.failsOutside) }
}

describe('body-hit-matches-drawn (spec 027 T0.3)', () => {
  it(`keeps the (body, segment) pairs where the hit capsule misses the drawn body at or under ${FAILING_CEILING}`, () => {
    const { rows, failing } = measureAll()
    if (process.env.BODY_GUARD_TABLE === '1') {
      const lines = ['segment | rows | fail joint (>2 cm) | fail inside (<60%) | fail air (>30%) | failing | mean joint cm | mean inside | mean outside box']
      for (const id of new Set(rows.map((row) => row.segment.replace(/[LR]$/, '')))) {
        const mine = rows.filter((row) => row.segment.replace(/[LR]$/, '') === id)
        const joints = mine.filter((row) => row.jointCm !== undefined)
        const mean = (values: number[]): number => (values.length === 0 ? Number.NaN : values.reduce((a, b) => a + b, 0) / values.length)
        lines.push(
          `${id} | ${mine.length} | ${mine.filter((row) => row.failsJoint).length} | ${mine.filter((row) => row.failsInside).length} | ${mine.filter((row) => row.failsOutside).length} | ${mine.filter((row) => row.failsJoint || row.failsInside || row.failsOutside).length} | ${mean(joints.map((row) => row.jointCm!)).toFixed(1)} | ${(mean(mine.map((row) => row.inside)) * 100).toFixed(0)}% | ${(mean(mine.map((row) => row.outside)) * 100).toFixed(0)}%`,
        )
      }
      const worst3 = [...failing].sort((a, b) => b.score - a.score).slice(0, 3).map((row) => `${row.body}/${row.segment} joint ${row.jointCm?.toFixed(1) ?? '-'} cm, inside ${(row.inside * 100).toFixed(0)}%, air ${(row.outside * 100).toFixed(0)}%`)
      const far3 = [...rows].filter((row) => row.jointCm !== undefined).sort((a, b) => b.jointCm! - a.jointCm!).slice(0, 3).map((row) => `${row.body}/${row.segment} ${row.jointCm!.toFixed(1)} cm`)
      lines.push(`TOTAL failing ${failing.length}/${rows.length}; worst three: ${worst3.join('; ')}; farthest joints: ${far3.join('; ')}`)
      process.stdout.write(`${lines.join('\n')}\n`)
    }
    expect(rows.length).toBeGreaterThan(0)
    expect(failing.length, `lower FAILING_CEILING to ${failing.length} when this falls`).toBeLessThanOrEqual(FAILING_CEILING)
  })
})
