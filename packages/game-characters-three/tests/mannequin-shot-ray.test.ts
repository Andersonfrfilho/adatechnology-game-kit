import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin, MannequinShotHit } from '../src/mannequin'
import { mannequinMeasuresOf } from '../src/testing'
import { GRID_ROW } from './helpers/mannequin-row'

/** The bullet's ray against the drawn skin (src/mannequin/shot-ray.ts), with three's own Raycaster as the judge of where the drawn surface is. */
const { buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
const BODIES = ['average_f', 'average_m', 'child'] as const
const SURFACE = 0.001

type Vec = [number, number, number]

const bodyOf = (id: string) => {
  const skeleton = buildSkeleton(mannequinMeasuresOf(GRID_ROW.find((entry) => entry.id === id)!))
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = createPosedSkeleton(skeleton)
  const apply = (sequence?: number, share = 0.5): void => {
    const pose = createPose(skeleton)
    if (sequence !== undefined) {
      const compiled = compileSequence(skeleton, DEMO_SEQUENCES[sequence]!)
      sampleSequence(compiled, compiled.sequence.duration * share, pose)
    }
    poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
  }
  apply()
  return { skeleton, mannequin, apply }
}

const at = (mannequin: Mannequin, id: string): THREE.Vector3 => {
  mannequin.root.updateMatrixWorld(true)
  return mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())
}
const between = (mannequin: Mannequin, from: string, to: string, share = 0.5): THREE.Vector3 => at(mannequin, from).lerp(at(mannequin, to), share)

/** A ray from a metre in front of `target`, going back. */
const fire = (mannequin: Mannequin, target: THREE.Vector3): MannequinShotHit | null =>
  mannequin.shot.ray({ origin: [target.x, target.y, target.z + 1], direction: [0, 0, -1], maxDistance: 5 })

/** The distance from `point` to the drawn surface along its normal, by three's Raycaster over the meshes of the body (both faces). */
const offSurface = (mannequin: Mannequin, point: Vec, normal: Vec): number => {
  mannequin.root.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  mannequin.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    // a fresh clone: the drawn geometry's cached bounds go stale under CPU deformation
    const geometry = mesh.geometry.clone()
    geometry.boundingBox = null
    geometry.boundingSphere = null
    const copy = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    copy.matrixAutoUpdate = false
    copy.matrixWorld.copy(mesh.matrixWorld)
    meshes.push(copy)
  })
  const n = new THREE.Vector3(...normal)
  const caster = new THREE.Raycaster(new THREE.Vector3(...point).addScaledVector(n, 0.005), n.clone().negate())
  const found: THREE.Intersection[] = []
  for (const mesh of meshes) mesh.raycast(caster, found)
  return Math.min(Infinity, ...found.map((hit) => Math.abs(hit.distance - 0.005)))
}

const TARGETS: readonly { readonly name: string; readonly parts: readonly string[]; readonly of: (m: Mannequin) => THREE.Vector3 }[] = [
  { name: 'torso', parts: ['thoracic', 'pelvis', 'lumbar'], of: (m) => between(m, 'thoracic', 'neck', 0.4).setX(at(m, 'thoracic').x + 0.03) },
  { name: 'head', parts: ['head'], of: (m) => at(m, 'head').add(new THREE.Vector3(0.01, 0.06, 0).applyQuaternion(m.nodes.get('head')!.getWorldQuaternion(new THREE.Quaternion()))) },
  { name: 'thigh', parts: ['hipL'], of: (m) => between(m, 'hipL', 'kneeL', 0.65) },
  { name: 'forearm', parts: ['forearmL', 'elbowL'], of: (m) => between(m, 'elbowL', 'wristL', 0.55) },
]

const check = (mannequin: Mannequin, hit: MannequinShotHit): void => {
  const exit = hit.exit!
  expect(exit).not.toBeNull()
  expect(exit.distance).toBeGreaterThan(hit.distance)
  expect(hit.pathLen).toBeCloseTo(exit.distance - hit.distance, 9)
  expect(hit.pathLen).toBeLessThan(0.6)
  expect(hit.normal[2]).toBeGreaterThan(0)
  expect(exit.normal[2]).toBeLessThan(0)
  expect(offSurface(mannequin, hit.point as Vec, hit.normal as Vec)).toBeLessThan(SURFACE)
  expect(offSurface(mannequin, exit.point as Vec, exit.normal as Vec)).toBeLessThan(SURFACE)
  for (const side of [hit, exit]) {
    const now = mannequin.shot.resolve(side.anchor)!
    expect(new THREE.Vector3(...now.point).distanceTo(new THREE.Vector3(...side.point))).toBeLessThan(1e-6)
    expect(side.anchor.weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 9)
  }
}

describe.each(BODIES)('a shot at the "%s" body', (id) => {
  it.each([['rest', undefined], ['first sequence', 0], ['second sequence', 1]] as const)('enters and leaves torso, head, thigh and forearm (%s)', (_label, sequence) => {
    const { mannequin, apply } = bodyOf(id)
    apply(sequence)
    for (const target of TARGETS) {
      const hit = fire(mannequin, target.of(mannequin))
      expect(hit, target.name).not.toBeNull()
      expect(target.parts, target.name).toContain(hit!.part)
      check(mannequin, hit!)
    }
    mannequin.dispose()
  })

  it('misses through the gap between arm and trunk and between the legs', () => {
    const { mannequin } = bodyOf(id)
    const knee = at(mannequin, 'kneeL')
    expect(fire(mannequin, new THREE.Vector3(0, knee.y, 0))).toBeNull()
    expect(fire(mannequin, knee)).not.toBeNull()
    // across the body at elbow height, from the midline to past the elbow: trunk, air, arm
    const elbow = at(mannequin, 'elbowL')
    let pattern = ''
    for (let x = 0; x <= elbow.x + 0.15; x += 0.002) {
      const mark = fire(mannequin, new THREE.Vector3(x, elbow.y, 0)) ? '#' : '.'
      if (!pattern.endsWith(mark)) pattern += mark
    }
    expect(pattern).toBe('#.#.')
    mannequin.dispose()
  })

  it('keeps the anchor on the skin when the pose changes', () => {
    const { mannequin, apply } = bodyOf(id)
    for (const target of TARGETS) {
      apply()
      const hit = fire(mannequin, target.of(mannequin))!
      for (const share of [0.3, 0.7]) {
        apply(1, share)
        const now = mannequin.shot.resolve(hit.anchor)!
        expect(offSurface(mannequin, now.point as Vec, now.normal as Vec), target.name).toBeLessThan(SURFACE)
        if (target.name === 'forearm') {
          // a rigid piece: the point goes with its joint
          const node = mannequin.nodes.get(hit.part)!
          apply()
          const local = new THREE.Vector3(...hit.anchor.restPosition).sub(at(mannequin, hit.part))
          apply(1, share)
          mannequin.root.updateMatrixWorld(true)
          expect(local.applyMatrix4(node.matrixWorld).distanceTo(new THREE.Vector3(...now.point))).toBeLessThan(1e-4)
        }
      }
    }
    mannequin.dispose()
  })

  it('answers the same as the rest when fired with a posed rest anchor, and honours ignored, maxDistance and visibility', () => {
    const { mannequin, apply } = bodyOf(id)
    const target = TARGETS[0]!.of(mannequin)
    const rest = fire(mannequin, target)!
    apply(1)
    apply()
    expect(fire(mannequin, target)!.anchor).toEqual(rest.anchor)
    const ray = { origin: [target.x, target.y, target.z + 1] as Vec, direction: [0, 0, -2] as Vec }
    expect(mannequin.shot.ray({ ...ray, maxDistance: rest.distance - 0.01 })).toBeNull()
    expect(mannequin.shot.ray({ ...ray, maxDistance: 5, ignored: (part) => rest.parts.includes(part) })?.part).not.toBe(rest.part)
    mannequin.setLevel('skeleton')
    expect(fire(mannequin, target)).toBeNull()
    mannequin.dispose()
  })

  it('has an exit for every ray that enters, over the whole silhouette', () => {
    const { mannequin, apply } = bodyOf(id)
    for (const sequence of [undefined, 1]) {
      apply(sequence)
      const box = new THREE.Box3().setFromObject(mannequin.nodes.get('pelvis')!.parent!, true)
      let entered = 0
      let open = 0
      for (let x = box.min.x; x <= box.max.x; x += 0.023) {
        for (let y = box.min.y; y <= box.max.y; y += 0.023) {
          const hit = fire(mannequin, new THREE.Vector3(x, y, 0))
          if (!hit) continue
          entered++
          if (!hit.exit) open++
        }
      }
      expect(entered).toBeGreaterThan(200)
      expect(open, `rays without exit of ${entered}`).toBe(0)
    }
    mannequin.dispose()
  })

  it('goes through the head by the lips as by the skin beside them', () => {
    const { mannequin, apply } = bodyOf(id)
    apply(undefined)
    for (const name of ['lip-upper', 'lip-lower']) {
      const box = new THREE.Box3().setFromObject(mannequin.root.getObjectByName(name)!, true)
      let met = 0
      for (let i = 1; i < 12; i++) for (let j = 1; j < 8; j++) {
        const hit = fire(mannequin, new THREE.Vector3(box.min.x + ((box.max.x - box.min.x) * i) / 12, box.min.y + ((box.max.y - box.min.y) * j) / 8, 0))
        if (!hit?.anchor.mesh.startsWith(name)) continue
        met++
        expect(hit.pathLen, `${name} ${i}/${j}`).toBeGreaterThan(0.08)
      }
      expect(met, name).toBeGreaterThan(10)
    }
    mannequin.dispose()
  })

  it('keeps the rest of every piece the pose deforms: anchors taken in any sequence land on their rest point of a body never posed', () => {
    const { skeleton, mannequin, apply } = bodyOf(id)
    const built = createMannequin(skeleton, { THREE })
    let worst = 0
    let taken = 0
    for (let sequence = 0; sequence < DEMO_SEQUENCES.length; sequence++) {
      apply(sequence)
      const centre = at(mannequin, 'thoracic')
      const anchors = []
      for (let x = -0.3; x <= 0.3; x += 0.037) {
        for (let y = -0.9; y <= 0.7; y += 0.037) {
          const hit = fire(mannequin, new THREE.Vector3(centre.x + x, centre.y + y, centre.z))
          if (hit) anchors.push(hit.anchor)
        }
      }
      for (const anchor of anchors) worst = Math.max(worst, new THREE.Vector3(...built.shot.resolve(anchor)!.point).distanceTo(new THREE.Vector3(...anchor.restPosition)))
      taken += anchors.length
    }
    expect(taken).toBeGreaterThan(100)
    expect(worst).toBeLessThan(1e-5)
    built.dispose()
    mannequin.dispose()
  })
})
