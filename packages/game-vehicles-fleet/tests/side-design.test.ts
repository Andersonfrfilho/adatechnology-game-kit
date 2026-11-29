import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem } from '@adatechnology/game-vehicles'
import { raisedOnSide } from '../src/vehicles/side-design'
import { makeFleetKit } from './helpers/kit'

/** The side of a car is built like a real side: shut lines lie on the curved panel, the character line is a fold of the paint (no painted dark line) and the moulding hugs the panel. */
const SEAM_MODELS = ['midsize_sedan', 'compact_hatch', 'fastback_sedan']
/** A shut line's axis over the panel: at worst the step of a fold it crosses (the 7 mm ridge and its sampled slope); nearly always within its 0.8 mm lift and the sampling. */
const SEAT_TOLERANCE = 0.015
const TYPICAL_PERCENTILE = 0.9
const TYPICAL_TOLERANCE = 0.004
const MIN_SEAM_HEIGHT = 0.3
const MAX_SEAM_WIDTH = 0.1
const SAMPLE_STEP = 7
const SHOULDER_LENGTH = 3
const BIN = 0.1
const WAVE_TOLERANCE = 0.004
const RISE_TOLERANCE = 0.002
const RIDGE_MIN = 0.005
const FOLD_REACH = 0.02
const LOW_FOLD_HEIGHT = 0.04
const MOULDING_MIN_HEIGHT = 0.15

type Frame = { readonly kit: ReturnType<typeof makeFleetKit>; readonly meshes: THREE.Mesh[]; readonly toVehicle: THREE.Matrix4; readonly c: ReturnType<typeof buildVehicleItem>['vehicle'] }

function build(key: string): Frame {
  const kit = makeFleetKit('en')
  const item = buildVehicleItem(kit, key)
  item.root.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  item.root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.visible && !m.userData.glass) meshes.push(m)
  })
  return { kit, meshes, toVehicle: item.vehicle.vehicle.matrixWorld.clone().invert(), c: item.vehicle }
}

function sizeOf(frame: Frame, mesh: THREE.Mesh): THREE.Vector3 {
  return new THREE.Box3().setFromObject(mesh).applyMatrix4(frame.toVehicle).getSize(new THREE.Vector3())
}

function sideOf(frame: Frame, mesh: THREE.Mesh): number {
  return Math.sign(new THREE.Box3().setFromObject(mesh).applyMatrix4(frame.toVehicle).getCenter(new THREE.Vector3()).z)
}

function verticesOf(frame: Frame, mesh: THREE.Mesh): THREE.Vector3[] {
  const position = mesh.geometry.attributes.position!
  const out: THREE.Vector3[] = []
  for (let i = 0; i < position.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(frame.toVehicle))
  return out
}

/** |z| of the outermost surface of the car, other than `exclude`, over (x, y) on side `sd`. */
function surfaceAt(frame: Frame, sd: number, x: number, y: number, exclude: THREE.Mesh): number | undefined {
  const inverse = frame.toVehicle.clone().invert()
  const ray = new THREE.Raycaster(new THREE.Vector3(x, y, sd * 3).applyMatrix4(inverse), new THREE.Vector3(0, 0, -sd).transformDirection(inverse))
  const hit = ray.intersectObjects(
    frame.meshes.filter((m) => m !== exclude),
    false,
  )[0]
  return hit ? Math.abs(hit.point.clone().applyMatrix4(frame.toVehicle).z) : undefined
}

/** How far each sampled vertex of `mesh` stands over the rest of the car. */
function liftsOf(frame: Frame, mesh: THREE.Mesh): number[] {
  const sd = sideOf(frame, mesh)
  return verticesOf(frame, mesh)
    .filter((_, index) => index % SAMPLE_STEP === 0)
    .map((p) => {
      const surface = surfaceAt(frame, sd, p.x, p.y, mesh)
      return surface === undefined ? undefined : Math.abs(p.z) - surface
    })
    .filter((lift): lift is number => lift !== undefined)
}

// a shut line is the door's seam (`userData.doorSeam`), drawn in the paint a little darker, as the other gaps
function shutLines(frame: Frame): THREE.Mesh[] {
  return frame.meshes.filter((m) => {
    if (m.userData.doorSeam !== true) return false
    const size = sizeOf(frame, m)
    return size.y > MIN_SEAM_HEIGHT && size.x < MAX_SEAM_WIDTH
  })
}

describe('shut lines follow the curved panel', () => {
  for (const key of SEAM_MODELS) {
    it(`${key}: every point of a door seam lies on the body surface, never sunk, floating or a straight rod`, () => {
      const frame = build(key)
      const seams = shutLines(frame)
      expect(seams.length).toBeGreaterThanOrEqual(4)
      const deviations: number[] = []
      for (const seam of seams) {
        expect(seam.geometry.type, `${key} seam is a tube along the panel`).toBe('TubeGeometry')
        const sd = sideOf(frame, seam)
        verticesOf(frame, seam).forEach((p, index) => {
          if (index % SAMPLE_STEP) return
          const surface = surfaceAt(frame, sd, p.x, p.y, seam)
          if (surface === undefined) return
          const deviation = Math.abs(Math.abs(p.z) - surface)
          expect(deviation, `${key} seam at x=${p.x.toFixed(2)} y=${p.y.toFixed(2)}`).toBeLessThan(SEAT_TOLERANCE)
          deviations.push(deviation)
        })
      }
      deviations.sort((a, b) => a - b)
      expect(deviations.length).toBeGreaterThan(40)
      expect(deviations[Math.floor(deviations.length * TYPICAL_PERCENTILE)]).toBeLessThan(TYPICAL_TOLERANCE)
    })
  }

  it('midsize_sedan: a seam is on one side only (no stray point reached the far side of the car)', () => {
    const frame = build('midsize_sedan')
    for (const seam of shutLines(frame)) {
      const zs = verticesOf(frame, seam).map((p) => p.z)
      expect(Math.min(...zs) * Math.max(...zs)).toBeGreaterThan(0)
    }
  })
})

describe('the sedan character line is a stamped fold, not a painted line', () => {
  const frame = build('midsize_sedan')
  const folds = raisedOnSide(frame.c).filter((m) => m.geometry.userData.crease && sizeOf(frame, m).y < MOULDING_MIN_HEIGHT && (m.material as THREE.MeshStandardMaterial).color.getHexString() === '8b939a')

  it('draws no black translucent line over the body', () => {
    const painted = frame.meshes.filter((m) => {
      const material = m.material as THREE.MeshStandardMaterial
      return material.transparent && material.opacity < 1 && material.color?.getHex() === 0 && m.geometry.type === 'TubeGeometry'
    })
    expect(painted).toHaveLength(0)
  })

  it('has a shoulder line and a low line per side, in the body paint', () => {
    expect(folds).toHaveLength(4)
  })

  it('has a ridge standing out of the panel, its edges nearly flush', () => {
    folds.forEach((fold) => {
      const lifts = liftsOf(frame, fold)
      expect(Math.max(...lifts)).toBeGreaterThan(RIDGE_MIN)
      expect(Math.max(...lifts)).toBeLessThan(FOLD_REACH)
    })
  })

  it('the shoulder line is continuous along the whole side: no steps or waves, rising toward the rear only', () => {
    const shoulders = folds.filter((fold) => sizeOf(frame, fold).x > SHOULDER_LENGTH)
    expect(shoulders).toHaveLength(2)
    shoulders.forEach((fold) => {
      const vertices = verticesOf(frame, fold)
      const xs = vertices.map((p) => p.x)
      const centres: number[] = []
      for (let x = Math.min(...xs) + BIN; x < Math.max(...xs) - BIN; x += BIN) {
        const ys = vertices.filter((p) => Math.abs(p.x - x) < BIN / 2).map((p) => p.y)
        centres.push(ys.reduce((a, b) => a + b, 0) / ys.length)
      }
      for (let i = 1; i < centres.length - 1; i++) expect(Math.abs(centres[i - 1]! - 2 * centres[i]! + centres[i + 1]!), `bin ${i}`).toBeLessThan(WAVE_TOLERANCE)
      centres.forEach((y, i) => {
        if (i > 0) expect(y - centres[i - 1]!).toBeLessThan(RISE_TOLERANCE)
      })
    })
  })

  it('the low line is straight and level', () => {
    const low = folds.filter((fold) => sizeOf(frame, fold).x <= SHOULDER_LENGTH)
    expect(low).toHaveLength(2)
    low.forEach((fold) => expect(sizeOf(frame, fold).y).toBeLessThan(LOW_FOLD_HEIGHT))
  })
})

describe('the side moulding hugs the panel', () => {
  it('midsize_sedan: a strip with thickness on each side, its face a few mm over the body along its whole length', () => {
    const frame = build('midsize_sedan')
    const mouldings = raisedOnSide(frame.c).filter((m) => !m.geometry.userData.crease || (m.material as THREE.MeshStandardMaterial).color.getHexString() !== '8b939a')
    expect(mouldings).toHaveLength(2)
    mouldings.forEach((moulding) => {
      const lifts = liftsOf(frame, moulding)
      expect(Math.max(...lifts)).toBeGreaterThan(0.006)
      expect(Math.max(...lifts)).toBeLessThan(FOLD_REACH)
      expect(sizeOf(frame, moulding).y).toBeLessThan(MOULDING_MIN_HEIGHT)
    })
  })
})
