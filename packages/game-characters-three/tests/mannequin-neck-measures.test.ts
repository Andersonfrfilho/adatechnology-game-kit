import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The drawn neck measures as a person's neck at three heights, against the sources by sex, each scaled to the body by its own neck girth (its ANSUR neck circumference over the
 * median of its sex: build and muscle move both together):
 * - under the jaw, at the gnathion's height (the chin's lowest point: the highest level the neck shows all round under the mandible), level: the breadth, side to side.
 *   Amir et al. 2020 (https://pmc.ncbi.nlm.nih.gov/articles/PMC7288875/, table 1, coronal neck width, digital calipers, 15 men and 15 women of 18-33): men 118.5 +/- 10.6
 *   mm, women 96.7 +/- 7.9 mm;
 * - at the thyroid cartilage, level at the laryngeal prominence's height (`NECK_SECTION_STATION` of the way from the sternal notch up to the chin, the measured neck's
 *   station): the depth, front to back, Amir et al. 2020 table 1 (sagittal neck width at the thyroid level): men 120.3 +/- 9.9 mm, women 97.2 +/- 7.3 mm; and the girth,
 *   ANSUR II neck circumference (at the thyroid cartilage, tape level; median men 395 mm, women 328 mm, SD 26 and 19);
 * - at the base, level at the cervicale (C7): the girth, ANSUR II neck circumference at the base (median men 433 mm, women 370 mm, SD 26 and 20).
 * Tolerance: one standard deviation of the source, the spread of people of the same sex (the body is already scaled to its own girth). The child is left out: no source of the
 * same measures for children was opened. The outer surface is read by level rays from outside towards the neck's axis (the line from the neck-base joint to the skull-base
 * joint) every `STEP` degrees round, the neck's and the trunk's skin whichever is hit first.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, NECK_SECTION_STATION } = pure
const STEP = 5
const SOURCES = {
  male: { width: [118.5, 10.6], depth: [120.3, 9.9], girth: [395, 26], base: [433, 26] },
  female: { width: [96.7, 7.9], depth: [97.2, 7.3], girth: [328, 19], base: [370, 20] },
} as const
const ADULTS = MANNEQUIN_ROW.filter((body) => body.age >= 18)
/**
 * Open debt, only goes down: per body, how far (mm, drawn less source) each measure that is off by more than its tolerance stands out. Every one is over: the drawn neck is
 * larger than the sources at all three heights, and barely follows the body's own girth (thin and full differ by 4-10 % where the sources' scale differs by 23 %). Found
 * with this test (2026-12-16), not yet traced: under the jaw the trunk's curve up to the seam (C7 + 30 % of the neck) is the surface at the sides; at the thyroid the back
 * of the level section is the upper back at C7 (the thyroid stands about as high as C7) and the front stands out by the thyroid's relief and the throat's tuck to the chin.
 */
const OPEN: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  thin_f: { width: 22.8, depth: 55.2, girth: 96.2, base: 70.5 },
  average_f: { width: 19.1, depth: 50.7, girth: 82.0, base: 51.3 },
  full_f: { width: 16.3, depth: 43.7, girth: 68.4, base: 32.5 },
  strong_f: { width: 17.5, depth: 48.8, girth: 76.7, base: 43.4 },
  thin_m: { width: 24.5, depth: 58.3, girth: 139.8, base: 98.9 },
  average_m: { width: 20.4, depth: 47.4, girth: 115.8, base: 69.2 },
  full_m: { width: 19.8, depth: 35.2, girth: 110.3, base: 57.9 },
  strong_m: { width: 19.3, depth: 42.7, girth: 111.3, base: 62.4 },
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
    /** The neck's axis at height y: the line from the neck-base joint to the skull-base joint. */
    const axis = (y: number): [number, number] => {
      const t = (y - neckY) / (headY - neckY)
      return [at('neck', 0) + (at('head', 0) - at('neck', 0)) * t, at('neck', 2) + (at('head', 2) - at('neck', 2)) * t]
    }
    /**
     * The loop of the outer surface on a section leaning from `front` (its height straight ahead) to `back` (straight behind), along direction d at the height between them by
     * (1 + cos d) / 2 (as the neck's sections are measured, neck-sections.ts): one point per direction, by a level ray from outside towards the neck's axis.
     */
    const loop = (front: number, back: number): THREE.Vector3[] => {
      const points: THREE.Vector3[] = []
      for (let deg = 0; deg < 360; deg += STEP) {
        const a = (deg * Math.PI) / 180
        const y = back + (front - back) * ((1 + Math.cos(a)) / 2)
        const [x, z] = axis(y)
        const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
        ray.set(new THREE.Vector3(x, y, z).addScaledVector(out, 1), out.clone().negate())
        const hit = ray.intersectObjects(skins, false)[0]
        if (hit) points.push(hit.point)
      }
      return points
    }
    const girth = (points: readonly THREE.Vector3[]): number => points.reduce((sum, p, k) => sum + p.distanceTo(points[(k + 1) % points.length]!), 0)
    const chin = headY + m.headAboveJoint - m.headHeight
    const notch = m.sections.torso.neckBase.frontHeight!
    const underJaw = loop(chin, chin)
    // level, as the survey's tapes are held (anthropometry.json: neckCirc 'tape horizontal', neckBaseCirc 'at the base, near C7')
    const thyroid = notch + NECK_SECTION_STATION * (chin - notch)
    const atThyroid = loop(thyroid, thyroid)
    const base = loop(m.cervicaleHeight, m.cervicaleHeight)
    mannequin.dispose()
    const xs = underJaw.map((p) => p.x)
    const zs = atThyroid.map((p) => p.z)
    const measured = {
      width: (Math.max(...xs) - Math.min(...xs)) * 1000,
      depth: (Math.max(...zs) - Math.min(...zs)) * 1000,
      girth: girth(atThyroid) * 1000,
      base: girth(base) * 1000,
    }
    const source = SOURCES[body.sex]
    const scale = (m.girths.neck * 1000) / SOURCES[body.sex].girth[0]
    const debt = OPEN[body.id] ?? {}
    const off = (Object.keys(measured) as (keyof typeof measured)[]).flatMap((key) => {
      const [mean, sd] = source[key]
      const wanted = mean * scale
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
