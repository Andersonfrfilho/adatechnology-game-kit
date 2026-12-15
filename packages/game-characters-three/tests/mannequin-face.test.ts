import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { measureFace } from './helpers/face-measures'
import type { FaceMeasured } from './helpers/face-measures'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The face by sex and age (owner, 2026-12-15: "o rosto está sempre bem masculino"). The face was one drawing scaled by the head's size: the same jaw, chin, brow and nose on
 * the man, the woman and the child. Now its sizes are the sourced norms of the body's sex and age and this measures the drawn face as an anthropometrist would
 * (`helpers/face-measures.ts`) against them, on every body of the row:
 * - the bizygomatic and bigonial breadths and the face's height (nasion-gnathion) within one SD of the norm: the adult rows of `anthropometry.json` (ANSUR II, K16) and, under 18,
 *   the K16S bands (Kesterke et al. 2016, Biol Sex Differ 7:23, Additional file 1), the SD of the same source;
 * - the facial index (n-gn / zy-zy) within the SD the two SDs give it;
 * - the glabella: the nasofrontal angle of an adult within half the sexes' sourced gap of its sex's (AM08: 136.38 degrees in men, 139.11 in women; the abstract gives no SD),
 *   so the man's glabella stands out more than the woman's;
 * - the chin's height (sublabiale-gnathion: the lower face less the lips, K16S) within the smallest SD of its parts (the SD of a difference of correlated measures is not given);
 * - the child: the face's share of the head (n-gn / v-gn) within the face height's SD of its norm and under every adult's (the neurocranium is larger), and its eyes under
 *   the middle of the head where an adult's are over it;
 * - the throat: the man's thyroid prominence stands out of the neck by its sourced amount (T20), the woman and the child have none.
 * `FACE_TABLE=1` prints the measures.
 */
const { bodyMeasuresOf, buildSkeleton } = pure
const { body } = ANTHROPOMETRY_REFERENCE
const TABLE = process.env.FACE_TABLE === '1'
type Body = (typeof MANNEQUIN_ROW)[number]
type Sex = 'male' | 'female'

/** The SD (metres) of a sourced face measure for the sex and age: the adult row over 18, the K16S bands under it (interpolated by age to the adult's at 18). */
const sdOf = (key: string, sex: Sex, age: number): number => {
  const adult = body.adult[key]![sex].sd
  const band = body.face.values[key]?.[sex]
  if (age >= 18 || !band) return adult / 1000
  const ages = [...body.face.ages[sex], 18]
  const sds = [...band.map((row) => row[1]!), adult]
  const k = ages.findIndex((a) => a >= age)
  if (k <= 0) return sds[0]! / 1000
  return (sds[k - 1]! + ((sds[k]! - sds[k - 1]!) * (age - ages[k - 1]!)) / (ages[k]! - ages[k - 1]!)) / 1000
}

type Built = { readonly body: Body; readonly measures: pure.BodyMeasures; readonly face: FaceMeasured; readonly eyeShare: number; readonly thyroid?: THREE.Mesh; readonly neckFront: number }
const built: Built[] = MANNEQUIN_ROW.map((entry) => {
  const measures = bodyMeasuresOf({ stature: entry.stature, sex: entry.sex, age: entry.age, build: entry.build, muscularity: entry.muscularity })
  const skeleton = buildSkeleton(measures)
  const mannequin = createMannequin(skeleton, { THREE })
  const at = (id: string, k: number): number => skeleton.reference[skeleton.index.get(id)! * 3 + k]!
  const face = measureFace(mannequin, at('jaw', 2) - at('head', 2))
  const thyroid = mannequin.nodes.get('neck')!.children.find((child) => child.name === 'thyroid') as THREE.Mesh | undefined
  // the neck's front at the thyroid's height: a ray from in front on the middle line, against the neck's skin
  const neck = mannequin.nodes.get('neck')!.children.find((child) => child.name === 'skin:neck') as THREE.Mesh
  const ray = new THREE.Raycaster(new THREE.Vector3(0, thyroid?.position.y ?? 0, 1), new THREE.Vector3(0, 0, -1))
  const neckFront = ray.intersectObject(new THREE.Mesh(neck.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), false)[0]?.point.z ?? 0
  // the eye's centre over the chin, as a share of the head's height (vertex to chin)
  const eyeShare = (at('eyeL', 1) - (at('head', 1) + measures.headAboveJoint - measures.headHeight)) / measures.headHeight
  mannequin.dispose()
  return { body: entry, measures, face, eyeShare, thyroid, neckFront }
})
const mm = (metres: number): number => Math.round(metres * 10000) / 10

if (TABLE)
  console.log(
    built
      .map(({ body: b, measures: m, face: f, eyeShare }) => {
        const F = m.sections.head.face
        return `${b.id}: zy ${mm(f.bizygomatic)}/${mm(F.bizygomatic)} go ${mm(f.bigonial)}/${mm(F.mandibular)} n-gn ${mm(f.nasionToGnathion)}/${mm(F.height)} FI ${f.facialIndex.toFixed(1)}/${((100 * F.height) / F.bizygomatic).toFixed(1)} g-n ${mm(f.glabellaProjection)} nasofrontal ${f.nasofrontal.toFixed(1)}/${F.angles.nasofrontal.toFixed(1)} sl-gn ${mm(f.chinHeight)}/${mm(F.lowerHeight - F.upperLip - F.lowerLip)} n-gn/v-gn ${f.faceOfHead.toFixed(3)}/${(F.height / m.headHeight).toFixed(3)} eye ${eyeShare.toFixed(3)}`
      })
      .join('\n'),
  )

describe('the face is the norm of its sex and age', () => {
  it.each(built.map((b) => [b.body.id, b] as const))('on "%s": breadths, height, index and chin within the sourced SD', (_id, { body: who, measures: m, face: f }) => {
    const F = m.sections.head.face
    const sd = (key: string): number => sdOf(key, who.sex, who.age)
    expect(Math.abs(f.bizygomatic - F.bizygomatic), 'bizygomatic').toBeLessThanOrEqual(sd('bizygomatic'))
    expect(Math.abs(f.bigonial - F.mandibular), 'bigonial').toBeLessThanOrEqual(sd('mandibularBreadth'))
    expect(Math.abs(f.nasionToGnathion - F.height), 'nasion-gnathion').toBeLessThanOrEqual(sd('faceHeight'))
    const index = (100 * F.height) / F.bizygomatic
    expect(Math.abs(f.facialIndex - index), 'facial index').toBeLessThanOrEqual(index * Math.hypot(sd('faceHeight') / F.height, sd('bizygomatic') / F.bizygomatic))
    const chin = F.lowerHeight - F.upperLip - F.lowerLip
    expect(Math.abs(f.chinHeight - chin), 'chin height').toBeLessThanOrEqual(Math.min(sd('lowerFaceHeight'), sd('upperLipHeight'), sd('lowerLipHeight')))
  })

  it('gives each adult the glabella of its sex: the nasofrontal angle within half the sexes gap, the man\'s glabella out farther than the woman\'s', () => {
    const angles = body.faceShape.angles.nasofrontal
    const half = Math.abs(angles.female - angles.male) / 2
    const adults = built.filter((b) => b.body.age >= 18)
    for (const { body: who, face } of adults) expect(Math.abs(face.nasofrontal - angles[who.sex]), who.id).toBeLessThan(half)
    const projection = (sex: Sex): number => Math.min(...adults.filter((b) => b.body.sex === sex).map((b) => b.face.glabellaProjection))
    expect(projection('male')).toBeGreaterThan(Math.max(...adults.filter((b) => b.body.sex === 'female').map((b) => b.face.glabellaProjection)))
    expect(projection('female')).toBeGreaterThan(0)
  })

  it('gives the child a larger neurocranium over a smaller face, and its eyes under the middle of the head', () => {
    const child = built.find((b) => b.body.age < 12)!
    const F = child.measures.sections.head.face
    expect(Math.abs(child.face.faceOfHead - F.height / child.measures.headHeight)).toBeLessThanOrEqual(sdOf('faceHeight', child.body.sex, child.body.age) / child.measures.headHeight)
    for (const adult of built.filter((b) => b.body.age >= 18)) {
      expect(child.face.faceOfHead, adult.body.id).toBeLessThan(adult.face.faceOfHead)
      expect(adult.eyeShare, adult.body.id).toBeGreaterThan(0.5)
    }
    expect(child.eyeShare).toBeLessThan(0.5)
  })

  it('draws the thyroid prominence on the adult man\'s throat only, as far out as the source', () => {
    for (const { body: who, measures: m, thyroid, neckFront } of built) {
      const prominence = m.sections.head.face.thyroid.prominence
      if (who.sex === 'female' || who.age < 12) {
        expect(prominence, who.id).toBe(0)
        expect(thyroid, who.id).toBeUndefined()
        continue
      }
      expect(thyroid, who.id).toBeDefined()
      const front = thyroid!.position.z + thyroid!.scale.z
      // the prominence over the neck's drawn front, to the ring's facets (1 mm)
      expect(Math.abs(front - neckFront - prominence), who.id).toBeLessThan(0.001)
      expect(prominence, who.id).toBeGreaterThan(0.004)
    }
  })
})
