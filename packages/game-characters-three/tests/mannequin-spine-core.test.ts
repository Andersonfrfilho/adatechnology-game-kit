import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The dark core of the thoracic joint (`joint:thoracic`) sits inside the skin, at rest and in every sampled frame of every demo sequence, by at least CORE_MARGIN. It was drawn from the
 * measured section while the skin is the lower trunk's subdivided surface, which falls 3 to 4 mm inside that section at the diagonals of the waist: the core was 0.5 mm under the skin
 * of the thin female (1.1 mm of the average one, 0.12 mm OVER it on the child), and the closed pieces' dark inside showed through as specks at the waist (they z-fight at that distance:
 * the print of the row, a long lens from far away). The margin is measured along a ray from the core's own centre through each of its vertices to the last skin triangle it crosses
 * (the skin of the lower trunk and the thoracic piece, the triangles within the core's height).
 */
const { bodyMeasuresOf, buildSkeleton, createPosedSkeleton, createPose, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure

/** A skin 2 mm outside the core or more: the print's depth buffer separates surfaces closer than 1 to 1.5 mm at that distance (the average female, at 1.1 mm, showed specks). */
export const CORE_MARGIN = 0.002
/** The sequences checked besides the rest: the trunk upright and swinging (the strips of the print). A bend of the trunk past a few degrees opens the pieces on purpose (the core is what a bend shows). */
const WALKING = ['walk', 'run']
/** Frames per sequence checked (evenly spaced over its duration, both ends included). */
const FRAMES = 12
/** The skin triangles read: those with a vertex within this far (vertically) of the core's rings at rest. */
const BAND = 0.06

const named = (root: THREE.Object3D, name: string): THREE.Mesh => {
  let found: THREE.Mesh | undefined
  root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found = object as THREE.Mesh
  })
  return found!
}

describe('the spine core stays inside the skin', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps the core of the thoracic joint %s under the skin by CORE_MARGIN, at rest and in every sampled frame', (_id, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const show = (pose: Float64Array): void => {
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
    }
    show(createPose(skeleton))
    const core = named(mannequin.root, 'joint:thoracic')
    const skins = [named(mannequin.root, 'skin:pelvis'), named(mannequin.root, 'skin:thoracic')]
    const coreAt = core.geometry.getAttribute('position')
    const yMin = Math.min(...Array.from({ length: coreAt.count }, (_, v) => new THREE.Vector3().fromBufferAttribute(coreAt, v).applyMatrix4(core.matrixWorld).y))
    const yMax = Math.max(...Array.from({ length: coreAt.count }, (_, v) => new THREE.Vector3().fromBufferAttribute(coreAt, v).applyMatrix4(core.matrixWorld).y))
    // the skin triangles near the core at rest (the triangles keep their vertices, so the set holds in every frame)
    const near: { mesh: THREE.Mesh; tris: number[] }[] = skins.map((mesh) => {
      const index = mesh.geometry.index!
      const position = mesh.geometry.getAttribute('position')
      const tris: number[] = []
      const point = new THREE.Vector3()
      for (let t = 0; t < mesh.geometry.groups[0]!.count; t += 3) {
        const ys = [0, 1, 2].map((k) => point.fromBufferAttribute(position, index.getX(t + k)).applyMatrix4(mesh.matrixWorld).y)
        if (Math.max(...ys) >= yMin - BAND && Math.min(...ys) <= yMax + BAND) tris.push(t)
      }
      return { mesh, tris }
    })
    const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    const edge1 = new THREE.Vector3()
    const edge2 = new THREE.Vector3()
    const pvec = new THREE.Vector3()
    const tvec = new THREE.Vector3()
    const qvec = new THREE.Vector3()
    /** The ray's farthest crossing of the skin triangles (Moller-Trumbore, both faces), or 0. */
    const farthest = (origin: THREE.Vector3, dir: THREE.Vector3): number => {
      let far = 0
      for (const { mesh, tris } of near) {
        const index = mesh.geometry.index!
        const position = mesh.geometry.getAttribute('position')
        for (const t of tris) {
          corners.forEach((c, k) => c.fromBufferAttribute(position, index.getX(t + k)).applyMatrix4(mesh.matrixWorld))
          edge1.subVectors(corners[1]!, corners[0]!)
          edge2.subVectors(corners[2]!, corners[0]!)
          pvec.crossVectors(dir, edge2)
          const det = edge1.dot(pvec)
          if (Math.abs(det) < 1e-14) continue
          tvec.subVectors(origin, corners[0]!)
          const u = tvec.dot(pvec) / det
          if (u < 0 || u > 1) continue
          qvec.crossVectors(tvec, edge1)
          const v = dir.dot(qvec) / det
          if (v < 0 || u + v > 1) continue
          const distance = edge2.dot(qvec) / det
          if (distance > far) far = distance
        }
      }
      return far
    }
    const least = (): { margin: number; where: string } => {
      const points = Array.from({ length: 2 * ((coreAt.count - 2) / 4) }, (_, v) => new THREE.Vector3().fromBufferAttribute(coreAt, v).applyMatrix4(core.matrixWorld))
      // the loft's side is its two rings of `segments` vertices, then each cap's centre and copy of its ring
      const segments = (coreAt.count - 2) / 4
      let worst = Infinity
      let where = ''
      for (let ring = 0; ring < 2; ring++) {
        const ringPoints = points.slice(ring * segments, (ring + 1) * segments)
        const centre = ringPoints.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / segments)
        for (const p of ringPoints) {
          const dir = p.clone().sub(centre)
          const d = dir.length()
          dir.normalize()
          const margin = farthest(centre, dir) - d
          if (margin < worst) {
            worst = margin
            where = `ring ${ring} at (${p.x.toFixed(3)}, ${p.y.toFixed(3)}, ${p.z.toFixed(3)})`
          }
        }
      }
      return { margin: worst, where }
    }
    const rest = least()
    let worst = { margin: rest.margin, where: `rest, ${rest.where}` }
    for (const sequence of DEMO_SEQUENCES.filter((q) => WALKING.includes(q.id))) {
      const compiled = compileSequence(skeleton, sequence)
      for (let f = 0; f <= FRAMES; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / FRAMES) * compiled.sequence.duration, pose)
        show(pose)
        const here = least()
        if (here.margin < worst.margin) worst = { margin: here.margin, where: `${sequence.id} frame ${f}, ${here.where}` }
      }
    }
    mannequin.dispose()
    expect(worst.margin, `the least margin between the core and the skin (${worst.where}), metres`).toBeGreaterThanOrEqual(CORE_MARGIN)
  })
})
