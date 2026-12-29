import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The jaw's opening in `blink_jaw` on every body of the row (owner: "a animação da boca está muito defeituosa"; coordinator, after the first fix: the lower face opened as a
 * hollow flap, torn shards between chin and neck, the lower lip floating). The jaw was a separate half of the head cut along a plane: the cut's slivers stretched into shards,
 * its cut edges showed it hollow and the skin under the chin stayed with the neck. Now one skin carries the head and parts only at the lips. In every frame of the opening:
 * (1) no triangle of the skin that follows the jaw (head, neck, the trunk's top, lips) stretches more than `STRETCH` times an edge's rest length, and none turns over;
 * (2) the lips never cross and part by at least 2 cm; (3) the lower lip stays on the chin's skin, as far from the lower lip's edge of the skin as at rest (1 mm);
 * (4) at the full opening, a look into the mouth across the lips' gap, straight in and from aside, above and below, meets the cavity or the teeth and tongue in it first, never the light skin of
 * another piece nor the room through the head; from above the upper lip may stand before the gap (its tips lie in front of the skin on the approved faces; owner, 2026-12-25), with the
 * cavity right behind it (the skin is drawn from outside only; the cavity shares the joints' dark material, drawn from both sides, so the mouth adds no material). `JAW_OPEN_TABLE=1` prints the measures.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
const RATE = 24
const STRETCH = 3
const ATTACHED = 0.001
const FOLLOWERS = ['cranium', 'skin:neck', 'skin:thoracic', 'lip-upper', 'lip-lower', 'mouth', 'teeth', 'tongue']
const blinkJaw = DEMO_SEQUENCES.find((sequence) => sequence.id === 'blink_jaw')!
/** What a look between the parted lips may meet: the dark cavity and what stands in it (the owner asked for the teeth and the tongue, 2026-12-26). */
const INSIDE = new Set(['mouth', 'teeth', 'tongue'])
const TABLE = process.env.JAW_OPEN_TABLE === '1'
const skeletonOf = (body: (typeof MANNEQUIN_ROW)[number]) => buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
const meshNamed = (mannequin: Mannequin, name: string): THREE.Mesh => {
  let found: THREE.Mesh | undefined
  mannequin.root.traverse((object) => {
    if ((object as THREE.Mesh).isMesh && object.name === name) found = object as THREE.Mesh
  })
  return found!
}
const triangles = (mesh: THREE.Mesh): number[] => {
  const index = mesh.geometry.getIndex()
  return index ? Array.from(index.array as ArrayLike<number>) : Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, v) => v)
}

describe('the jaw opens as a jaw', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('on "%s": the skin stretches without tearing, the lips part and the mouth is dark inside', (_id, body) => {
    const skeleton = skeletonOf(body)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const pose = createPose(skeleton)
    const compiled = compileSequence(skeleton, blinkJaw)
    const head = mannequin.nodes.get('head')!
    poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    const pieces = FOLLOWERS.map((name) => {
      const mesh = meshNamed(mannequin, name)
      expect(mesh, name).toBeDefined()
      mesh.updateMatrix()
      return { name, mesh, rest: Float32Array.from(mesh.geometry.getAttribute('position').array as ArrayLike<number>), index: triangles(mesh) }
    })
    // the lips' slit: the vertices of the head's skin that rest on another one but follow the jaw differently (the upper edge and the lower edge)
    const cranium = pieces[0]!
    const follow = cranium.mesh.userData.follow as Float32Array
    const slit: { upper: number; lower: number; x: number }[] = []
    const at = new Map<string, number>()
    for (let v = 0; v < follow.length; v++) {
      const key = [0, 1, 2].map((k) => Math.round(cranium.rest[v * 3 + k]! * 1e6)).join()
      const other = at.get(key)
      if (other === undefined) at.set(key, v)
      else if (follow[other] !== follow[v]) slit.push(follow[other]! < follow[v]! ? { upper: other, lower: v, x: cranium.rest[v * 3]! } : { upper: v, lower: other, x: cranium.rest[v * 3]! })
    }
    expect(slit.length).toBeGreaterThanOrEqual(3)
    const middle = slit.reduce((best, s) => (Math.abs(s.x) < Math.abs(best.x) ? s : best))
    const lowerLip = pieces.find((piece) => piece.name === 'lip-lower')!
    // the lower lip's top in the middle at rest (in the head's frame), followed vertex by vertex
    lowerLip.mesh.updateMatrix()
    let top = -1
    for (let v = 0; v < lowerLip.rest.length / 3; v++) if (Math.abs(lowerLip.rest[v * 3]!) < 1e-6 && (top < 0 || lowerLip.rest[v * 3 + 1]! > lowerLip.rest[top * 3 + 1]!)) top = v
    expect(top, 'the lower lip has a middle').toBeGreaterThanOrEqual(0)
    const lipTop = (positions: ArrayLike<number>): THREE.Vector3 => new THREE.Vector3().fromArray(positions, top * 3).applyMatrix4(lowerLip.mesh.matrix)
    const restGap = lipTop(lowerLip.rest).distanceTo(new THREE.Vector3().fromArray(cranium.rest, middle.lower * 3))
    const failures: string[] = []
    let stretch = 1
    let worst = ''
    let gap = 0
    let attached = 0
    let widest = -1
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    const ra = new THREE.Vector3()
    const rb = new THREE.Vector3()
    const rc = new THREE.Vector3()
    const n = new THREE.Vector3()
    const rn = new THREE.Vector3()
    const frames = Math.ceil(blinkJaw.duration * RATE)
    for (let f = 0; f <= frames; f++) {
      sampleSequence(compiled, f / RATE, pose)
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      for (const piece of pieces) {
        // measured in the node's frame (an ellipsoid's vertices are on its unit sphere, scaled by its matrix)
        const m = piece.mesh.matrix
        const p = piece.mesh.geometry.getAttribute('position').array as ArrayLike<number>
        for (let t = 0; t < piece.index.length; t += 3) {
          const [i, j, k] = [piece.index[t]!, piece.index[t + 1]!, piece.index[t + 2]!]
          a.fromArray(p, i * 3).applyMatrix4(m)
          b.fromArray(p, j * 3).applyMatrix4(m)
          c.fromArray(p, k * 3).applyMatrix4(m)
          ra.fromArray(piece.rest, i * 3).applyMatrix4(m)
          rb.fromArray(piece.rest, j * 3).applyMatrix4(m)
          rc.fromArray(piece.rest, k * 3).applyMatrix4(m)
          const edges = [
            [a.distanceTo(b), ra.distanceTo(rb)],
            [b.distanceTo(c), rb.distanceTo(rc)],
            [c.distanceTo(a), rc.distanceTo(ra)],
          ]
          // the mouth's cavity is one dark colour drawn from both sides inside the head: its stretching open and folding do not show (what it must do, close the view
          // into the head across the lips, is (4))
          if (piece.name === 'mouth') continue
          for (const [now, was] of edges) {
            if (was! < 1e-6) continue
            const ratio = now! / was!
            if (ratio > stretch) {
              stretch = ratio
              worst = `${piece.name} at ${[ra.x, ra.y, ra.z].map((v) => (v * 1000).toFixed(0)).join(',')} t=${(f / RATE).toFixed(2)}`
            }
            if (ratio > STRETCH) failures.push(`t=${(f / RATE).toFixed(2)} ${piece.name}: an edge stretched ${ratio.toFixed(2)} times`)
          }
          n.subVectors(b, a).cross(c.clone().sub(a))
          rn.subVectors(rb, ra).cross(rc.clone().sub(ra))
          if (rn.lengthSq() > 1e-14 && n.dot(rn) <= 0) failures.push(`t=${(f / RATE).toFixed(2)} ${piece.name}: a triangle turned over at ${[ra.x, ra.y, ra.z].map((v) => (v * 1000).toFixed(0)).join(',')}`)
        }
      }
      // the lips: the middle of the slit's lower edge below its upper edge, and the lower lip on it
      const cp = cranium.mesh.geometry.getAttribute('position').array as ArrayLike<number>
      const up = new THREE.Vector3().fromArray(cp, middle.upper * 3)
      const down = new THREE.Vector3().fromArray(cp, middle.lower * 3)
      if (f > 0 && down.y > up.y + 1e-9) failures.push(`t=${(f / RATE).toFixed(2)} the lower lip above the upper`)
      const open = up.distanceTo(down)
      if (open > gap) {
        gap = open
        widest = f
      }
      const lip = lipTop(lowerLip.mesh.geometry.getAttribute('position').array as ArrayLike<number>)
      const off = Math.abs(lip.distanceTo(down) - restGap)
      attached = Math.max(attached, off)
      if (off > ATTACHED) failures.push(`t=${(f / RATE).toFixed(2)} the lower lip ${(off * 1000).toFixed(1)} mm off the chin's skin`)
    }
    // (4) at the widest frame, looking in across the gap
    sampleSequence(compiled, widest / RATE, pose)
    poseSkeleton(skeleton, pose, posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    const cp = cranium.mesh.geometry.getAttribute('position')
    const ray = new THREE.Raycaster()
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()))
    const looks: string[] = []
    // straight in and from aside, above and below: the cranium is drawn from outside only, so whatever the look meets first across the gap must be the cavity
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()))
    const side = new THREE.Vector3().crossVectors(up, forward)
    const views = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.4], [0, -0.4]] as const
    for (const s of slit) {
      const target = new THREE.Vector3().fromBufferAttribute(cp, s.upper).lerp(new THREE.Vector3().fromBufferAttribute(cp, s.lower), 0.5).applyMatrix4(cranium.mesh.matrixWorld)
      for (const [yaw, pitch] of views) {
        const look = forward.clone().addScaledVector(side, Math.tan(yaw)).addScaledVector(up, Math.tan(pitch)).normalize()
        ray.set(target.clone().addScaledVector(look, 0.5), look.clone().negate())
        const hits = ray.intersectObject(mannequin.root, true).filter((h) => (h.object as THREE.Mesh).isMesh && h.object.visible)
        const hit = pitch > 0 ? hits.find((h) => h.object.name !== 'lip-upper') : hits[0]
        if (yaw === 0 && pitch === 0) looks.push(`${(s.x * 1000).toFixed(0)}:${hit ? `${hit.object.name}@${((hit.distance - 0.5) * 1000).toFixed(1)}` : 'nothing'}`)
        if (!hit || !INSIDE.has(hit.object.name)) failures.push(`looking into the mouth at x ${(s.x * 1000).toFixed(0)} mm (${yaw}, ${pitch}): ${hit ? `${hit.object.name}` : 'through the head'}`)
      }
    }
    if (TABLE) console.log(`${body.id}: stretch ${stretch.toFixed(2)} (${worst}), gap ${(gap * 1000).toFixed(0)} mm, lip off ${(attached * 1000).toFixed(2)} mm, looks ${looks.join(' ')}`)
    else {
      expect(failures.slice(0, 8)).toEqual([])
      expect(gap).toBeGreaterThan(0.02)
    }
    mannequin.dispose()
  })
})
