import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The jaw stands over the neck (owner's print 45: the mouth sank into the neck, with no jaw line between them). The trunk's top rings (the trapezius slope) rose level all
 * round to the height of the mouth and the neck went up whole to the skull base: both, wider than the lower face, stood beside it from the chin to the mouth. Here no vertex
 * of the neck or the trunk lies above the chin plate and in front of the jaw's hinge outside the head (the head's own ring stack, `userData.rings` of the cranium): at rest on
 * every body of the row, and in every frame of every demo sequence that moves the neck or the head on the average man and woman, the fullest man and the child. The trunk is
 * left out of the frames where the neck bends forward: the chin then comes down onto the trunk's top in front (it stands level all round up to C7, some centimetres above
 * the sternal notch), a contact of its own that this does not take away (open, in the PR). For the same reason the trunk's measured section at C7 (`torso.neckBase`, a station
 * the skin keeps at its measure) is left out: on the child the chin plate is below C7 and that level ring stands beside the chin (open, in the PR).
 * `JAW_LINE_TABLE=1` prints the worst per sequence instead of asserting.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
type HeadRing = { readonly y: number; readonly breadth: number; readonly depth: number; readonly cz?: number; readonly frontPower?: number }
const FOUR = ['average_m', 'average_f', 'full_m', 'child'] as const
/** What a vertex may stand out of the head's drawn surface: the 2 mm of CLAUDE.md §13 (the head's facets lie inside the ring stack the check reads by about that). */
const TOLERANCE = 0.002
const RATE = 12
const skeletonOf = (id: string) => {
  const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
  return buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}
const MOVES_HEAD = DEMO_SEQUENCES.filter((source) => source.keys.some((key) => Object.keys(key.angles).some((name) => /^(neck|head)\./.test(name))))

/** Whether (x, z) at height y of the head's frame is inside the ring stack (the rings' superellipse, the front half of its `frontPower`), linearly between two rings. */
const insideHead = (rings: readonly HeadRing[], y: number, x: number, z: number): boolean => {
  if (y <= rings[0]!.y || y >= rings[rings.length - 1]!.y) return false
  let k = 0
  while (k < rings.length - 2 && y > rings[k + 1]!.y) k++
  const a = rings[k]!
  const b = rings[k + 1]!
  const t = (y - a.y) / (b.y - a.y)
  const lerp = (p: number, q: number): number => p + (q - p) * t
  const cz = lerp(a.cz ?? 0, b.cz ?? 0)
  const p = z > cz ? lerp(a.frontPower ?? 2, b.frontPower ?? 2) : 2
  return Math.abs(x / (lerp(a.breadth, b.breadth) / 2)) ** p + Math.abs((z - cz) / (lerp(a.depth, b.depth) / 2)) ** p <= 1
}

/** The deepest a neck or trunk vertex stands out of the head above the chin plate in front of the hinge (metres; 0 when none does), and which piece. */
const besideTheJaw = (mannequin: Mannequin, pieces: readonly string[] = ['skin:neck', 'skin:thoracic']): { depth: number; piece: string } => {
  mannequin.root.updateMatrixWorld(true)
  const head = mannequin.nodes.get('head')!
  const cranium = head.children.find((child) => child.name === 'cranium')!
  const rings = [...(cranium.userData.rings as HeadRing[])].sort((p, q) => p.y - q.y)
  const chin = rings[0]!.y
  const toHead = head.matrixWorld.clone().invert()
  const point = new THREE.Vector3()
  const pulled = new THREE.Vector3()
  let worst = { depth: 0, piece: '' }
  mannequin.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !pieces.includes(mesh.name)) return
    const position = mesh.geometry.getAttribute('position')
    const stations = ((mesh.userData.stations ?? []) as { y: number }[]).map((station) => station.y)
    for (let v = 0; v < position.count; v++) {
      // a measured section keeps its measure: see the note on the trunk above
      if (stations.some((y) => Math.abs(position.getY(v) - y) < 1e-6)) continue
      point.fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(toHead)
      if (point.y <= chin + 1e-6 || point.y >= 0 || point.z <= 0 || insideHead(rings, point.y, point.x, point.z)) continue
      // how far out: drawn in towards the head's axis at that height until inside
      let inside = 0
      let outside = 1
      for (let n = 0; n < 24; n++) {
        const t = (inside + outside) / 2
        if (insideHead(rings, point.y, point.x * t, point.z * t)) inside = t
        else outside = t
      }
      const depth = pulled.set(point.x * (1 - inside), 0, point.z * (1 - inside)).length()
      if (depth > worst.depth) worst = { depth, piece: mesh.name }
    }
  })
  return worst
}

describe('the jaw stands over the neck', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id] as const))('no neck or trunk beside the lower face at rest on "%s"', (id) => {
    const skeleton = skeletonOf(id)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    const worst = besideTheJaw(mannequin)
    expect(worst.depth > TOLERANCE ? `${worst.piece} stands ${(worst.depth * 1000).toFixed(1)} mm out of the head` : '').toBe('')
    mannequin.dispose()
  })

  it('none in any frame of the sequences that move the neck or the head, on four bodies', () => {
    expect(MOVES_HEAD.length).toBeGreaterThan(0)
    const found: string[] = []
    for (const id of FOUR) {
      const skeleton = skeletonOf(id)
      const mannequin = createMannequin(skeleton, { THREE })
      const posed = createPosedSkeleton(skeleton)
      const pose = createPose(skeleton)
      const neckI = skeleton.index.get('neck')!
      const neckFlexion = skeleton.slot[neckI]! + skeleton.defs[neckI]!.axes.findIndex((axis) => axis.name === 'flexion')
      for (const source of MOVES_HEAD) {
        const compiled = compileSequence(skeleton, source)
        let worst = { depth: 0, piece: '', t: 0 }
        for (let f = 0; f <= Math.ceil(source.duration * RATE); f++) {
          sampleSequence(compiled, f / RATE, pose)
          poseSkeleton(skeleton, pose, posed)
          mannequin.apply(posed)
          const here = besideTheJaw(mannequin, pose[neckFlexion]! > 0 ? ['skin:neck'] : undefined)
          if (here.depth > worst.depth) worst = { ...here, t: f / RATE }
        }
        if (process.env.JAW_LINE_TABLE || worst.depth > TOLERANCE) found.push(`${id} ${source.id} t=${worst.t.toFixed(2)}: ${worst.piece} ${(worst.depth * 1000).toFixed(1)} mm`)
      }
      mannequin.dispose()
    }
    if (process.env.JAW_LINE_TABLE) {
      console.log(found.join('\n'))
      return
    }
    expect(found).toEqual([])
  })
})
