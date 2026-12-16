import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The drawn neck measures as a person's neck, against the sources by sex, each scaled to the body by its own neck girth (its ANSUR neck circumference over the neck girth of
 * the source's own people: build and muscle move both together; Amir's thinner sample is not ANSUR's median). Each measure is taken where its source took it, on the neck's sections as the kit measures them (neck-sections.ts: section s
 * runs in front s of the way from the sternal notch to the chin, behind s of the way from C7 to the skull-base joint, read level along each direction from the neck's line,
 * the neck-base joint to the skull-base joint):
 * - at the thyroid cartilage, on the measured neck's station (`NECK_SECTION_STATION`, the section through the laryngeal prominence): ANSUR II neck circumference, "at the
 *   level of the infrathyroid landmark ... the plane of the measurement is perpendicular to the long axis of the neck" (Measurer's Handbook, TR-11-017, 6.4.63; median men
 *   395 mm, women 328 mm, SD 26 and 19), the loop's length seen from above; on the same section its breadth (coronal width) and its depth (sagittal width at the thyroid
 *   level), Amir et al. 2020 (https://pmc.ncbi.nlm.nih.gov/articles/PMC7288875/, table 1, calipers at the thyroid level, 15 men and 15 women of 18-33): men 118.5 +/- 10.6
 *   and 120.3 +/- 9.9 mm, women 96.7 +/- 7.9 and 97.2 +/- 7.3 mm;
 * - at the base: ANSUR II neck circumference, base, a tape laid round the base of the neck over the anterior neck landmark (the sternal notch's top) and the lateral ones,
 *   across the back at C7 (6.4.64 and 5.2.29; median men 433 mm, women 370 mm, SD 26 and 20). The tape is taut: through the notch in front and C7 behind, at each direction
 *   it lies at the height between the base's own section (s = 0) and the thyroid's that makes the loop shortest, as a tape held with only enough tension to keep contact does
 *   (it bridges a hollow and rides off the slope of the shoulders); its length is read seen from above, as every girth of the kit's sections is (the survey's girths are
 *   the perimeters of horizontal sections, game-characters measures.ts), so the 8 cm the base falls from C7 to the notch does not count as girth.
 * Tolerance: one standard deviation of the source, the spread of people of the same sex (the body is already scaled to its own girth). The child is left out: no source of the
 * same measures for children was opened. The skin is read by level rays from outside towards the neck's line, the neck's and the trunk's skin whichever is hit first. Before,
 * the measures were read on level sections at the thyroid's and C7's height and the breadth under the jaw: on this neck, whose thyroid stands as high as C7, those cut the
 * upper back behind the thyroid and the trapezius' slope beside C7, and Amir's breadth is the neck's at the thyroid, not the jaw's.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, NECK_SECTION_STATION } = pure
const STEP = 5
/** The taut tape at the base: the heights it may take at each direction, from the base's own to the thyroid section's. */
const TAPE_HEIGHTS = 16
/** Per measure [mean, SD, the neck girth of the source's own people]: Amir's widths belong to his sample's thyroid girth (table 1: men 375.7, women 318.1 mm), ANSUR's to its median. */
const SOURCES = {
  male: { width: [118.5, 10.6, 375.7], depth: [120.3, 9.9, 375.7], girth: [395, 26, 395], base: [433, 26, 395] },
  female: { width: [96.7, 7.9, 318.1], depth: [97.2, 7.3, 318.1], girth: [328, 19, 328], base: [370, 20, 328] },
} as const
const ADULTS = MANNEQUIN_ROW.filter((body) => body.age >= 18)
/**
 * Open debt, only goes down: per body, how far (mm, drawn less source) each measure that is off by more than its tolerance stands out. The base of the women's necks and the thin
 * man's (the men's average, strong and full are inside): the tape starts in front on the trunk's front at the sternal notch, which stands well ahead of the measured neck's front at
 * its base (average_f: about 77 mm ahead of the neck's line, the record's s = 0 front 59 mm); not yet traced further (2026-12-16).
 */
const OPEN: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  thin_f: { base: 43.7 },
  average_f: { base: 40.1 },
  strong_f: { base: 29.4 },
  thin_m: { base: 36.0 },
}

describe('the neck measures as a person’s at three heights', () => {
  it.each(ADULTS.map((body) => [body.id, body] as const))('on "%s"', (_, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const m = skeleton.measures
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    const skins: THREE.Mesh[] = []
    mannequin.root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh || (mesh.name !== 'skin:neck' && mesh.name !== 'skin:thoracic')) return
      const copy = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      copy.matrixAutoUpdate = false
      copy.matrixWorld.copy(mesh.matrixWorld)
      copy.name = mesh.name
      skins.push(copy)
    })
    const at = (joint: string, k: number): number => skeleton.reference[skeleton.index.get(joint)! * 3 + k]!
    const ray = new THREE.Raycaster()
    const neckY = at('neck', 1)
    const headY = at('head', 1)
    /** The neck's line at height y: from the neck-base joint (the C7-T1 disc) to the skull-base joint, as the measured sections' (neck-sections.ts). */
    const axis = (y: number): THREE.Vector3 => {
      const t = (y - neckY) / (headY - neckY)
      return new THREE.Vector3(at('neck', 0) + (at('head', 0) - at('neck', 0)) * t, y, at('neck', 2) + (at('head', 2) - at('neck', 2)) * t)
    }
    /** The first skin hit coming in level from outside along direction `a` (0 straight ahead, turning to +x) to the neck's line at height y. */
    const skinAt = (y: number, a: number): THREE.Vector3 | undefined => {
      const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
      ray.set(axis(y).addScaledVector(out, 1), out.negate())
      return ray.intersectObjects(skins, false)[0]?.point
    }
    const chin = headY + m.headAboveJoint - m.headHeight
    const notch = m.sections.torso.neckBase.frontHeight!
    /** The height of the section s of the measured neck along direction a: in front s of the way from the sternal notch to the chin, behind from C7 to the skull-base joint. */
    const sectionY = (s: number, a: number): number => {
      const w = (1 + Math.cos(a)) / 2
      return m.cervicaleHeight + s * (headY - m.cervicaleHeight) + (notch + s * (chin - notch) - m.cervicaleHeight - s * (headY - m.cervicaleHeight)) * w
    }
    const section: THREE.Vector3[] = []
    for (let deg = 0; deg < 360; deg += STEP) {
      const a = (deg * Math.PI) / 180
      const hit = skinAt(sectionY(NECK_SECTION_STATION, a), a)
      if (hit) section.push(hit)
    }
    /** The length of the loop seen from above (its points level): the measured sections' girth, whose breadth and depth are read level (neck-sections.ts). */
    const loopLength = (points: readonly THREE.Vector3[]): number => points.reduce((sum, p, k) => sum + Math.hypot(p.x - points[(k + 1) % points.length]!.x, p.z - points[(k + 1) % points.length]!.z), 0)
    const extent = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)
    // the base: the taut tape from the notch in front to C7 behind, each half the shortest path over the candidate heights at every direction (dynamic programming), between
    // the base's own section (s = 0) and the thyroid's
    const halves = [1, -1].map((sign) => {
      const columns: THREE.Vector3[][] = []
      for (let deg = 0; deg <= 180; deg += STEP) {
        const a = (sign * deg * Math.PI) / 180
        const low = sectionY(0, a)
        const upper = sectionY(NECK_SECTION_STATION, a)
        const heights = deg === 0 || deg === 180 ? [low] : Array.from({ length: TAPE_HEIGHTS }, (_, j) => low + ((upper - low) * j) / (TAPE_HEIGHTS - 1))
        columns.push(heights.map((y) => skinAt(y, a)).filter((p): p is THREE.Vector3 => p !== undefined))
      }
      // per candidate, the shortest tape up to it and that tape's length seen from above
      let best = columns[0]!.map(() => ({ tape: 0, level: 0 }))
      for (let k = 1; k < columns.length; k++) {
        const prev = best
        best = columns[k]!.map((p) =>
          columns[k - 1]!.reduce((shortest, q, j) => {
            const tape = prev[j]!.tape + q.distanceTo(p)
            return tape < shortest.tape ? { tape, level: prev[j]!.level + Math.hypot(p.x - q.x, p.z - q.z) } : shortest
          }, { tape: Infinity, level: Infinity }),
        )
      }
      return best.reduce((a, b) => (b.tape < a.tape ? b : a)).level
    })
    mannequin.dispose()
    const measured = {
      width: extent(section.map((p) => p.x)) * 1000,
      depth: extent(section.map((p) => p.z)) * 1000,
      girth: loopLength(section) * 1000,
      base: (halves[0]! + halves[1]!) * 1000,
    }
    const source = SOURCES[body.sex]
    const debt = OPEN[body.id] ?? {}
    const off = (Object.keys(measured) as (keyof typeof measured)[]).flatMap((key) => {
      const [mean, sd, sampleGirth] = source[key]
      const wanted = (mean * m.girths.neck * 1000) / sampleGirth
      const line = `${key} ${measured[key].toFixed(1)} mm, source ${wanted.toFixed(1)} +/- ${sd}`
      if (process.env.NECK_MEASURES_TABLE) console.log(`${body.id}\t${line}`)
      const ceiling = debt[key]
      if (ceiling === undefined) return Math.abs(measured[key] - wanted) > sd ? [line] : []
      if (Math.abs(measured[key] - wanted) <= sd) return [`${key} is within the source now: take it off OPEN`]
      return measured[key] - wanted > ceiling + 0.5 || measured[key] < wanted ? [`${line}: the open debt only goes down (${ceiling} mm)`] : []
    })
    expect(off).toEqual([])
  })
})
