import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The jaw stands over the neck (owner's print 45: the mouth sank into the neck, with no jaw line between them). The trunk's top rings (the trapezius slope) rose level all
 * round to the height of the mouth and the neck went up whole to the skull base: both, wider than the lower face, stood beside it from the chin to the mouth. Here no vertex
 * of the neck or the trunk lies above the jaw line and in front of the head joint outside the head (the head's own ring stack, `userData.rings` of the cranium): at rest on
 * every body of the row, and in every frame of every demo sequence that moves the neck or the head on the average man and woman, the fullest man and the child.
 *
 * The jaw line is each body's own (`jawLineOf`, game-characters): the mandible's lower border measured on BodyParts3D 4.0 (CC BY 4.0; tools/anatomy-asset/src/jaw-line.ts,
 * `anthropometry.json` body.jawLine) from the menton round to the gonion and up the ramus behind it, put on the body's gnathion, bigonial breadth (K16) and jaw joint. Under it
 * the neck's skin goes on up under the jaw as it does on a person (the submandibular skin); over it nothing of the neck shows. Before, the line was a level cut at the chin plate,
 * which held the neck's front inside the head all the way up to the gonion and left a groove under the jaw (owner's decision, 2026-12-16).
 *
 * The trunk is left out of the frames where the neck bends forward: the chin then comes down onto the trunk's top in front, a contact of its own that this does not take away
 * (open, in the PR). For the same reason the trunk's measured section at C7 (`torso.neckBase`, a station the skin keeps at its measure) is left out: on the child the chin plate
 * is below C7 and that level ring stands beside the chin (open, in the PR). `JAW_LINE_TABLE=1` prints the worst per sequence instead of asserting.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence, jawLineOf } = pure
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

/** Whether (x, z) is inside or behind the drawn section at height y. The throat may meet the rear edge of the rounded chin. */
const withinOrBehindHead = (rings: readonly HeadRing[], y: number, x: number, z: number): boolean => {
  if (y <= rings[0]!.y || y >= rings[rings.length - 1]!.y) return false
  let k = 0
  while (k < rings.length - 2 && y > rings[k + 1]!.y) k++
  const a = rings[k]!
  const b = rings[k + 1]!
  const t = (y - a.y) / (b.y - a.y)
  const lerp = (p: number, q: number): number => p + (q - p) * t
  const cz = lerp(a.cz ?? 0, b.cz ?? 0)
  const halfDepth = lerp(a.depth, b.depth) / 2
  if (z < cz - halfDepth) return true
  const p = z > cz ? lerp(a.frontPower ?? 2, b.frontPower ?? 2) : 2
  return Math.abs(x / (lerp(a.breadth, b.breadth) / 2)) ** p + Math.abs((z - cz) / halfDepth) ** p <= 1
}

/**
 * The jaw line's height in the head joint's frame along `angle` (radians from straight ahead about the head joint's vertical, either side): the measured border's points by
 * their angle, linearly between two, held past either end.
 */
const jawLineHeight = (line: readonly (readonly [number, number, number])[], angle: number): number => {
  const angles = line.map(([x, , z]) => Math.atan2(x, z))
  if (angle <= angles[0]!) return line[0]![1]
  for (let k = 1; k < line.length; k++) if (angle <= angles[k]!) return line[k - 1]![1] + ((line[k]![1] - line[k - 1]![1]) * (angle - angles[k - 1]!)) / (angles[k]! - angles[k - 1]!)
  return line[line.length - 1]![1]
}

/** The deepest a neck or trunk vertex stands out of the head above the jaw line in front of the head joint (metres; 0 when none does), and which piece. */
const besideTheJaw = (mannequin: Mannequin, line: readonly (readonly [number, number, number])[], pieces: readonly string[] = ['skin:neck', 'skin:thoracic']): { depth: number; piece: string } => {
  mannequin.root.updateMatrixWorld(true)
  const head = mannequin.nodes.get('head')!
  const cranium = head.children.find((child) => child.name === 'cranium')!
  const rings = [...(cranium.userData.rings as HeadRing[])].sort((p, q) => p.y - q.y)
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
      if (point.y >= 0 || point.z <= 0 || point.y <= jawLineHeight(line, Math.atan2(Math.abs(point.x), point.z)) + 1e-6 || withinOrBehindHead(rings, point.y, point.x, point.z)) continue
      // how far out: drawn in towards the head's axis at that height until inside
      let inside = 0
      let outside = 1
      for (let n = 0; n < 24; n++) {
        const t = (inside + outside) / 2
        if (withinOrBehindHead(rings, point.y, point.x * t, point.z * t)) inside = t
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
    const worst = besideTheJaw(mannequin, jawLineOf(skeleton.measures).border)
    expect(worst.depth > TOLERANCE ? `${worst.piece} stands ${(worst.depth * 1000).toFixed(1)} mm out of the head` : '').toBe('')
    mannequin.dispose()
  })

  it('none in any frame of the sequences that move the neck or the head, on four bodies', () => {
    expect(MOVES_HEAD.length).toBeGreaterThan(0)
    const found: string[] = []
    for (const id of FOUR) {
      const skeleton = skeletonOf(id)
      const mannequin = createMannequin(skeleton, { THREE })
      const line = jawLineOf(skeleton.measures).border
      const posed = createPosedSkeleton(skeleton)
      const pose = createPose(skeleton)
      const neckI = skeleton.index.get('neck')!
      const neckFlexion = skeleton.slot[neckI]! + skeleton.defs[neckI]!.axes.findIndex((axis) => axis.name === 'flexion')
      // the line is that of a mouth that is shut: the skin under the chin goes down with a jaw that opens, and the jaw with it
      const jaw = skeleton.slot[skeleton.index.get('jaw')!]! + skeleton.defs[skeleton.index.get('jaw')!]!.axes.findIndex((axis) => axis.name === 'opening')
      for (const source of MOVES_HEAD) {
        const compiled = compileSequence(skeleton, source)
        let worst = { depth: 0, piece: '', t: 0 }
        for (let f = 0; f <= Math.ceil(source.duration * RATE); f++) {
          sampleSequence(compiled, f / RATE, pose)
          pose[jaw] = 0
          poseSkeleton(skeleton, pose, posed)
          mannequin.apply(posed)
          const here = besideTheJaw(mannequin, line, pose[neckFlexion]! > 0 ? ['skin:neck'] : undefined)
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
