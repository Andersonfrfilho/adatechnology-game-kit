import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'
import { ROW_BODIES, SEQUENCES } from './helpers/mannequin-volumes'

/**
 * The groin of the lower trunk (groin.ts, pelvis.ts shares), on the 9 bodies of the row through the leg sequences sampled at RATE per second:
 * - no blade: the section of each thigh at its mid and distal stations keeps its rest perimeter within BLADE_MAX. Until 2026-12-15 the fixed contact midplane flattened an adducted thigh
 *   down to the knee (legs at 6 s: -38 to -114 mm of perimeter) and the pelvis's hold on the thigh sheared it in flexion (up to 473 mm, virilha-pr0);
 * - the triangles turned inside out (`turnedInside`, the rule of mannequin-lower-trunk.test.ts) per sequence stay under CEILING. The ceiling is today's count: what main had (#869) and,
 *   above it, the debt the rigid thigh still leaves, named in DEBT. A debt entry must be met exactly (it only goes down: lower it when the count drops).
 */
const RATE = 5
const SEQUENCES_READ = ['walk', 'run', 'legs', 'sweep_all', 'hip_turn', 'side_split', 'touch_toes'] as const
/** 2 pi times 0.8 mm: a thigh section's perimeter may change by the skin's float32 and the subdivision's noise, not by a flattened side (virilha-pr0c: at most 1.2 mm). */
const BLADE_MAX = 0.005
const QUARTER_TURN = 90
type Seq = (typeof SEQUENCES_READ)[number]
/** Triangles turned inside out per sequence on main before this change (#869, 5 per second): the floor of the ceiling. */
const MAIN: Readonly<Record<string, Readonly<Record<Seq, number>>>> = {
  child: { walk: 0, run: 0, legs: 21, sweep_all: 108, hip_turn: 0, side_split: 0, touch_toes: 2 },
  thin_f: { walk: 0, run: 0, legs: 17, sweep_all: 107, hip_turn: 0, side_split: 0, touch_toes: 13 },
  average_f: { walk: 0, run: 0, legs: 23, sweep_all: 99, hip_turn: 5, side_split: 0, touch_toes: 2 },
  full_f: { walk: 0, run: 0, legs: 37, sweep_all: 102, hip_turn: 5, side_split: 0, touch_toes: 15 },
  strong_f: { walk: 0, run: 0, legs: 25, sweep_all: 99, hip_turn: 6, side_split: 0, touch_toes: 3 },
  thin_m: { walk: 0, run: 0, legs: 1, sweep_all: 115, hip_turn: 0, side_split: 0, touch_toes: 20 },
  average_m: { walk: 0, run: 0, legs: 20, sweep_all: 111, hip_turn: 0, side_split: 0, touch_toes: 2 },
  full_m: { walk: 0, run: 0, legs: 26, sweep_all: 80, hip_turn: 10, side_split: 0, touch_toes: 8 },
  strong_m: { walk: 0, run: 0, legs: 19, sweep_all: 111, hip_turn: 1, side_split: 0, touch_toes: 2 },
}
const FRONT = 'the front of the pubis at the midline, 3 to 11 cm over the crotch, inside the shared groin (groin.ts): in the flexion of one leg it turns with half the flexion and folds over'
/** Above main, by `body sequence`: today's count and why. Each must be met exactly; the list only shrinks. */
const DEBT: Readonly<Record<string, readonly [number, string]>> = {
  'child legs': [29, FRONT],
  'thin_f legs': [21, FRONT],
  'average_f legs': [31, FRONT],
  'full_f legs': [42, FRONT],
  'strong_f legs': [32, FRONT],
  'thin_m legs': [5, `${FRONT}; and the flank 26-31 cm over the crotch at 3.6 s`],
  'average_m legs': [26, FRONT],
  'full_m legs': [29, FRONT],
  'strong_m legs': [27, FRONT],
  'full_f walk': [1, `${FRONT} (one triangle): the walk plants the leading foot with the hip flexed 32 degrees at the heel strike (30 to 35 in Winter, Perry & Burnfield), it was 28`],
  'strong_f walk': [1, `${FRONT} (one triangle): the same 32 degrees of hip flexion at the heel strike`],
  'strong_f run': [1, `${FRONT} (one triangle, 0 s)`],
  'full_m run': [1, `${FRONT} (one triangle, 0.6 s)`],
  'full_f touch_toes': [72, 'the front of the belly 19-20 cm over the crotch (z +0.17), x -0.075 to +0.075, in the deep flexion: the rigid thigh (share 1) folds it over; main had only its ends'],
}

/** The lower trunk, the thoracic piece and the neck as one closed surface (mannequin-lower-trunk.test.ts `joinedTrunk`): the neck carries the skin on from the thoracic top ring (mannequin.ts `joinNeck`). */
const joinedTrunk = (lower: THREE.Mesh, thoracic: THREE.Mesh, neck: THREE.Mesh): THREE.Mesh => {
  const seam = (lower.userData.rings as { outline: unknown[] }[])[0]!.outline.length
  const into = lower.matrixWorld.clone().invert().multiply(thoracic.matrixWorld)
  const a = lower.geometry.getAttribute('position')
  const b = thoracic.geometry.getAttribute('position')
  const positions = Array.from(a.array as Float32Array)
  const p = new THREE.Vector3()
  for (let v = 0; v < b.count; v++) {
    p.fromBufferAttribute(b, v).applyMatrix4(into)
    positions.push(p.x, p.y, p.z)
  }
  const index = Array.from({ length: lower.geometry.index!.count }, (_, i) => lower.geometry.index!.getX(i))
  for (let i = 0; i < thoracic.geometry.index!.count; i++) {
    const v = thoracic.geometry.index!.getX(i)
    index.push(v < seam ? v : a.count + v)
  }
  const n = neck.geometry.getAttribute('position')
  const intoNeck = lower.matrixWorld.clone().invert().multiply(neck.matrixWorld)
  const from = positions.length / 3
  for (let v = 0; v < n.count; v++) {
    p.fromBufferAttribute(n, v).applyMatrix4(intoNeck)
    positions.push(p.x, p.y, p.z)
  }
  const top = a.count + b.count - seam
  for (let i = 0; i < neck.geometry.index!.count; i++) {
    const v = neck.geometry.index!.getX(i)
    index.push(v < seam ? top + v : from + v)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  return new THREE.Mesh(geometry)
}

/** Per triangle of the mesh as built (not welded), its unit normal, or a zero vector for a triangle with no area. */
const normalsOf = (mesh: THREE.Mesh): THREE.Vector3[] => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index!
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const normals: THREE.Vector3[] = []
  for (let t = 0; t < index.count; t += 3) {
    a.fromBufferAttribute(position, index.getX(t))
    b.fromBufferAttribute(position, index.getX(t + 1))
    c.fromBufferAttribute(position, index.getX(t + 2))
    const normal = b.clone().sub(a).cross(c.clone().sub(a))
    normals.push(normal.lengthSq() > 1e-18 ? normal.normalize() : normal.set(0, 0, 0))
  }
  return normals
}

/** The triangles whose normal has turned by more than a quarter turn from the rest normals and that face into the body: the point just off the triangle along its normal is inside the closed surface (a ray from it crosses the surface an odd number of times). */
const turnedInside = (mesh: THREE.Mesh, rest: readonly THREE.Vector3[]): number => {
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index!
  const corner = (t: number, k: number, into: THREE.Vector3): THREE.Vector3 => into.fromBufferAttribute(position, index.getX(t * 3 + k))
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const hit = new THREE.Vector3()
  const ray = new THREE.Ray()
  // a direction no edge of the mesh lies along
  const direction = new THREE.Vector3(0.267, 0.534, 0.802).normalize()
  let inside = 0
  normalsOf(mesh).forEach((normal, t) => {
    if (normal.lengthSq() === 0 || rest[t]!.lengthSq() === 0) return
    if ((Math.acos(Math.max(-1, Math.min(1, normal.dot(rest[t]!)))) * 180) / Math.PI <= QUARTER_TURN) return
    const origin = corner(t, 0, a).add(corner(t, 1, b)).add(corner(t, 2, c)).multiplyScalar(1 / 3).addScaledVector(normal, 1e-4)
    ray.set(origin, direction)
    let crossed = 0
    for (let u = 0; u < index.count / 3; u++) {
      if (ray.intersectTriangle(corner(u, 0, a), corner(u, 1, b), corner(u, 2, c), false, hit)) crossed++
    }
    if (crossed % 2 === 1) inside++
  })
  return inside
}


describe('the groin: no blade on the thigh, no more turned triangles than today', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id] as const))('"%s"', (id) => {
    const { skeleton } = ROW_BODIES.find((b) => b.id === id)!
    const mannequin = createMannequin(skeleton, { THREE })
    const pelvis = mannequin.root.getObjectByName('skin:pelvis') as THREE.Mesh
    const thoracic = mannequin.root.getObjectByName('skin:thoracic') as THREE.Mesh
    const neck = mannequin.root.getObjectByName('skin:neck') as THREE.Mesh
    const thighSide = (pelvis.userData.lowerTrunk as { thighSide: Int8Array }).thighSide
    const posed = pure.createPosedSkeleton(skeleton)
    const pose = pure.createPose(skeleton)
    const show = (): void => {
      pure.poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
    }
    show()
    // the thigh's mid and distal station rings, ordered by angle about their centre at rest
    const position = pelvis.geometry.getAttribute('position')
    const stations = (pelvis.userData.stations as { id: string; y: number; side?: number }[]).filter((s) => s.side && !s.id.includes('proximal'))
    const loops = stations.map((s) => {
      const vs: number[] = []
      for (let v = 0; v < position.count; v++) if (thighSide[v] === s.side && Math.abs(position.getY(v) - s.y) < 1e-5) vs.push(v)
      const cx = vs.reduce((a, v) => a + position.getX(v), 0) / vs.length
      const cz = vs.reduce((a, v) => a + position.getZ(v), 0) / vs.length
      const radius = vs.reduce((a, v) => a + Math.hypot(position.getX(v) - cx, position.getZ(v) - cz), 0) / vs.length
      const ring = vs.filter((v) => Math.hypot(position.getX(v) - cx, position.getZ(v) - cz) > 0.3 * radius).sort((a, b) => Math.atan2(position.getZ(a) - cz, position.getX(a) - cx) - Math.atan2(position.getZ(b) - cz, position.getX(b) - cx))
      return { id: `${s.id}${s.side === 1 ? 'L' : 'R'}`, ring }
    })
    expect(loops.length).toBe(4)
    const perimeter = (ring: readonly number[]): number => {
      let sum = 0
      for (let k = 0; k < ring.length; k++) {
        const a = ring[k]!
        const b = ring[(k + 1) % ring.length]!
        sum += Math.hypot(position.getX(a) - position.getX(b), position.getY(a) - position.getY(b), position.getZ(a) - position.getZ(b))
      }
      return sum
    }
    const restPerimeter = loops.map((l) => perimeter(l.ring))
    const restNormals = normalsOf(joinedTrunk(pelvis, thoracic, neck))
    const blades: string[] = []
    const counts: Partial<Record<Seq, number>> = {}
    for (const source of SEQUENCES(skeleton).filter((q) => (SEQUENCES_READ as readonly string[]).includes(q.id))) {
      const compiled = pure.compileSequence(skeleton, source)
      let worst = 0
      for (let s = 0; s <= Math.ceil(source.duration * RATE); s++) {
        const t = Math.min(source.duration, s / RATE)
        pure.sampleSequence(compiled, t, pose)
        show()
        loops.forEach((l, i) => {
          const d = perimeter(l.ring) - restPerimeter[i]!
          if (Math.abs(d) > BLADE_MAX) blades.push(`${source.id} ${t.toFixed(1)} s ${l.id} ${(d * 1000).toFixed(1)} mm`)
        })
        const trunk = joinedTrunk(pelvis, thoracic, neck)
        worst = Math.max(worst, turnedInside(trunk, restNormals))
        trunk.geometry.dispose()
      }
      counts[source.id as Seq] = worst
    }
    if (process.env.GROIN_TABLE) console.log(`GROIN ${id} ${JSON.stringify(counts)}`)
    expect(blades, 'thigh sections whose perimeter changed (a flattened side)').toEqual([])
    for (const seq of SEQUENCES_READ) {
      const debt = DEBT[`${id} ${seq}`]
      const count = counts[seq]!
      if (debt) expect(count, `${id} ${seq}: the debt is ${debt[0]} (${debt[1]}); lower it in DEBT when it drops`).toBe(debt[0])
      else expect(count, `${id} ${seq}: triangles turned inside out, main had ${MAIN[id]![seq]}`).toBeLessThanOrEqual(MAIN[id]![seq])
    }
    mannequin.dispose()
  }, 600_000)
})
