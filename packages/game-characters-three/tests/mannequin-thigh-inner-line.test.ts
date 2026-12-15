import { ANTHROPOMETRY_REFERENCE, skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The inner thigh line seen from the front (spec 027, owner point: the "shorts hem"). Measured on the pelvis skin of the row of nine bodies at rest (bugs-prints golpe-antebraco/
 * anatomia/boneco/degrau-coxa.md): before, the contact squeeze was applied at the crotch only, so on the full and strong bodies the thighs were one block 13 to 18 cm below the crotch
 * (the mid thigh broader than the squeezed crotch, across the midline) and then the gap opened with a corner; the knee gap was 7.9 to 8.5 cm on the thin bodies. The gap is read
 * off the skin with a ray across the body every centimetre: the right thigh's inner face (first face turned to +x) to the left one's (last face turned to -x).
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton } = pure
const STEP = 0.01
/** Below the crotch web (the first 2 cm are the arch of the groin, not the thigh line). */
const WEB = 0.02
/**
 * The most the gap's slope may change from one centimetre to the next, in cm per cm per cm. The smooth bodies before the fix (child, thin and average, whose thighs meet only
 * at the web) change by 0.14 to 0.19; the full woman's fused-then-open line was 0.24.
 */
const MAX_SLOPE_CHANGE = 0.2
/** What the ray's 1 cm step and the skin's own rings can differ from the section the band is read at, metres. */
const SLACK = 0.002
const bodyOf = (body: (typeof MANNEQUIN_ROW)[number]) => bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity })

const gapsOf = (body: (typeof MANNEQUIN_ROW)[number]): { readonly below: number[]; readonly gap: number[] } => {
  const m = bodyOf(body)
  const skeleton = buildSkeleton(m)
  const mannequin = createMannequin(skeleton, { THREE })
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), posed)
  mannequin.apply(posed)
  mannequin.root.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  mannequin.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.name === 'skin:pelvis') meshes.push(mesh)
  })
  // the inside of the surface is hit too: the thighs may overlap (a negative gap)
  for (const mesh of meshes) for (const material of ([] as THREE.Material[]).concat(mesh.material)) material.side = THREE.DoubleSide
  const knee = skeleton.reference[skeleton.index.get('kneeL')! * 3 + 1]!
  const below: number[] = []
  const gap: number[] = []
  for (let drop = WEB; m.crotchHeight - drop > knee + 0.005; drop += STEP) {
    const hits = new THREE.Raycaster(new THREE.Vector3(-0.5, m.crotchHeight - drop, 0), new THREE.Vector3(1, 0, 0)).intersectObjects(meshes, false)
    const faces = hits.map((hit) => ({ x: hit.point.x, facing: hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).x }))
    const right = faces.find((face) => face.facing > 0)
    const left = [...faces].reverse().find((face) => face.facing < 0)
    // past the knee the pelvis skin has ended (the knee joint is another piece)
    if (!right || !left) break
    below.push(drop)
    gap.push(left.x - right.x)
  }
  mannequin.dispose()
  return { below, gap }
}

describe('inner thigh line of the lower trunk skin', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s": the thighs never overlap below the crotch web and the gap opens without a corner', (_id, body) => {
    const { gap } = gapsOf(body)
    expect(gap.length).toBeGreaterThan(8)
    expect(Math.min(...gap) * 100, 'deepest overlap, cm').toBeGreaterThanOrEqual(-0.1)
    // the slope in cm per cm, then its change from one step to the next
    const slope = gap.slice(1).map((value, i) => ((value - gap[i]!) * 100) / (STEP * 100))
    const turn = Math.max(...slope.slice(1).map((value, i) => Math.abs(value - slope[i]!)))
    expect(turn, 'largest change of slope, cm per cm per cm').toBeLessThanOrEqual(MAX_SLOPE_CHANGE)
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('"%s": opens at the knee by the gap the sourced stance gives', (_id, body) => {
    const m = bodyOf(body)
    const { gap } = gapsOf(body)
    const kneeGap = gap.at(-1)!
    const scale = m.stature / (ANTHROPOMETRY_REFERENCE.body.referenceStatureMm[m.sex] / 1000)
    const t = m.sections.thigh.distal
    // fonte-vao-coxas.md: the knee centres 15 (heels, McIlroy and Maki 1997) to 18.1 cm (hip joints, Hara 2016) apart, less the thigh breadth there (the lower-thigh circle at most)
    const low = Math.max(0, 0.15 * scale - t.girth / Math.PI)
    const high = m.age < 18 ? Infinity : 0.181 * scale - t.breadth
    expect(kneeGap, `knee gap ${(kneeGap * 100).toFixed(1)} cm, band ${(low * 100).toFixed(1)}-${(high * 100).toFixed(1)} cm`).toBeGreaterThanOrEqual(low - SLACK)
    expect(kneeGap, `knee gap ${(kneeGap * 100).toFixed(1)} cm, band ${(low * 100).toFixed(1)}-${(high * 100).toFixed(1)} cm`).toBeLessThanOrEqual(high + SLACK)
  })
})
