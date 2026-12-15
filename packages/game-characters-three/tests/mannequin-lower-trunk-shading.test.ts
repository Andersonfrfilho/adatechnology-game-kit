import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_ROW } from './helpers/mannequin-row'
import { crestTurning, crotchBody } from './helpers/crotch-measure'
import { namedMesh, posedAt } from './helpers/lower-trunk-profile'

/**
 * The shading of the lower trunk (spec 027, owner point: from the front the lower trunk still read as a pair of shorts, with a hard line at the waist, a step at the iliac crest of the women
 * and a hard line across both thighs at the crotch). Light is the renderer's smoothed normal, so what it shows is how fast the surface turns: these guards read the built meshes of the 9
 * bodies of the row (bugs-prints golpe-antebraco/anatomia/boneco/normais-bermuda.md has the measures before).
 */
const { DEMO_SEQUENCES, compileSequence, sampleSequence, createPose } = pure

/** The normal across the waist seam may differ by this much between the lower trunk's side and the thoracic piece's: one normal, with the float32 normals' resolution to spare. */
const SEAM_NORMAL_TOLERANCE_DEGREES = 2
/** Frames per sequence checked (evenly spaced over its duration, both ends included). */
const FRAMES = 12

/** A vertex's normal in the world: the mesh's normal matrix applied to the stored normal. */
const worldNormal = (mesh: THREE.Mesh, v: number): THREE.Vector3 => {
  const normals = mesh.geometry.getAttribute('normal')
  return new THREE.Vector3().fromBufferAttribute(normals, v).applyMatrix3(new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)).normalize()
}

describe('lower trunk: the waist is one surface to the light', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('has one normal on both sides of the seam with the thoracic piece, at rest and in every frame of every demo sequence, for "%s"', (_id, body) => {
    const { skeleton, mannequin, show, rest } = posedAt(body)
    const lower = namedMesh(mannequin, 'skin:pelvis')
    const thoracic = namedMesh(mannequin, 'skin:thoracic')
    // the seam is the lower trunk's top ring, the first vertices of the mesh, and the thoracic piece's bottom ring, its first: the same vertices at rest
    const ring = (mannequin.root.getObjectByName('skin:pelvis') as THREE.Mesh).userData.rings[0].outline.length as number
    let worst = 0
    let where = 'rest'
    const measure = (label: string): void => {
      for (let v = 0; v < ring; v++) {
        const angle = (worldNormal(lower, v).angleTo(worldNormal(thoracic, v)) * 180) / Math.PI
        if (angle > worst) {
          worst = angle
          where = `${label} vertex ${v}`
        }
      }
    }
    show(rest())
    measure('rest')
    // the cap is its own vertices and the seam's normal is the joined surface's, not a flat one up or down: it lies about across the waist, a long way from the cap's
    const up = new THREE.Vector3(0, 1, 0)
    for (let v = 0; v < ring; v++) expect(Math.abs(worldNormal(lower, v).dot(up)), `the seam normal of vertex ${v} at rest is no cap's`).toBeLessThan(0.7)
    for (const sequence of DEMO_SEQUENCES) {
      const compiled = compileSequence(skeleton, sequence)
      for (let f = 0; f <= FRAMES; f++) {
        const pose = createPose(skeleton)
        sampleSequence(compiled, (f / FRAMES) * compiled.sequence.duration, pose)
        show(pose)
        measure(`${sequence.id} frame ${f}`)
      }
    }
    expect(worst, `the largest angle between the normals across the seam (${where}), degrees`).toBeLessThanOrEqual(SEAM_NORMAL_TOLERANCE_DEGREES)
    mannequin.dispose()
  })
})

/**
 * The iliac crest of a woman is where her front is furthest forward (the belly over the hips) and her hips are 3 cm behind it: the front has to turn from there. A crease is that turning
 * packed into one ring: before, the front held still above the crest (the curves are held flat at a peak) and turned 17 to 25 degrees in the centimetre across the crest ring (a ring
 * 4.8 cm below the next, so the surface was flat for centimetres and then turned), a step the light drew as a line across the trunk. The turning is as the section data (crest and hips 3 cm
 * apart in front) asks, only spread: within a centimetre of the crest ring the surface turns no more than it does anywhere 2 to 7 cm under it or 2 to 6 cm over it.
 * Read on the limit surface of the skin (`crestTurning`, tests/helpers/crotch-measure.ts), the whole front half and not two vertical planes of the mesh: the mesh's profile read the grid,
 * and the planes at the midline and a sixth of the breadth out missed the crest's side, where a full body turned 19 degrees per centimetre (the old g1(b) of the crotch guards).
 */
describe('lower trunk: the iliac crest is no crease', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('turns the front within 1 cm of the crest ring no more than it turns 2 to 7 cm from it, on the limit surface, for "%s"', (id, body) => {
    const b = crotchBody(body)
    const { across, elsewhere } = crestTurning(b)
    b.dispose()
    expect(across.value, `${id}: the most within 1 cm of the crest (${across.value.toFixed(2)} deg/cm at x ${across.x.toFixed(3)}, y ${across.y.toFixed(3)}) against the most 2 to 7 cm from it (${elsewhere.value.toFixed(2)} at x ${elsewhere.x.toFixed(3)}, y ${elsewhere.y.toFixed(3)})`).toBeLessThanOrEqual(elsewhere.value)
  })
})
