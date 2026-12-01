import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MODEL_ENTRIES, buildWeaponModelById } from '../src'
import { partRegistry } from '../src/models/part-registry'
import type { WeaponModel } from '../src/models'

/** A sight block rests on the surface of the part under it: it never floats and never sinks more than a millimetre into it. */
const FLOATING_LIMIT = 0.0003
const SINKING_LIMIT = 0.001
const FOOTPRINT_INSET = 0.15
const RAY_START_ABOVE_BASE = 0.0015

type Seat = { gap: number; support: THREE.Object3D }

const meshesOf = (root: THREE.Object3D, skip: ReadonlySet<THREE.Object3D>): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  root.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (mesh.isMesh && !skip.has(mesh)) found.push(mesh)
  })
  return found
}

/** The gap (in the model's own metres) between the bottom of a sight block and the highest surface under its footprint. */
const seatOf = (model: WeaponModel, sight: THREE.Object3D): Seat | null => {
  model.root.updateMatrixWorld(true)
  const scale = model.inner.getWorldScale(new THREE.Vector3()).y
  const box = new THREE.Box3().setFromObject(sight)
  const sights = new Set<THREE.Object3D>(model.parts.sights ?? [])
  const candidates = meshesOf(model.root, sights).filter((mesh) => new THREE.Box3().setFromObject(mesh).min.y < box.min.y - 0.001 * scale)
  const raycaster = new THREE.Raycaster()
  const center = box.getCenter(new THREE.Vector3())
  const width = box.max.x - box.min.x
  const depth = box.max.z - box.min.z
  const offsets = [[0, 0], ...[-1, 1].flatMap((x) => [-1, 1].map((z) => [x * (0.5 - FOOTPRINT_INSET) * width, z * (0.5 - FOOTPRINT_INSET) * depth]))]
  let best: { y: number; support: THREE.Object3D } | null = null
  for (const [dx = 0, dz = 0] of offsets) {
    raycaster.set(new THREE.Vector3(center.x + dx, box.min.y + RAY_START_ABOVE_BASE * scale, center.z + dz), new THREE.Vector3(0, -1, 0))
    const hit = raycaster.intersectObjects(candidates, false)[0]
    // a sight that floats leaves the ray in the air: it meets the surface below; one that sinks starts inside it and meets nothing under the footprint
    if (hit && (!best || hit.point.y > best.y)) best = { y: hit.point.y, support: hit.object }
  }
  if (!best) return null
  return { gap: (box.min.y - best.y) / scale, support: best.support }
}

const movingPartOf = (model: WeaponModel, object: THREE.Object3D): THREE.Object3D | null => {
  const moving = new Set(partRegistry(model.parts).values())
  for (let current: THREE.Object3D | null = object; current && current !== model.root; current = current.parent) if (moving.has(current)) return current
  return null
}

const withSights = Object.keys(MODEL_ENTRIES).filter((id) => ['pistol', 'revolver'].includes(MODEL_ENTRIES[id]?.builder ?? ''))

const expectSeated = (model: WeaponModel, label: string): void => {
  for (const [index, sight] of (model.parts.sights ?? []).entries()) {
    const seat = seatOf(model, sight)
    expect(seat, `${label} sight ${index} has a surface under it`).not.toBeNull()
    if (!seat) continue
    expect(seat.gap, `${label} sight ${index} floats ${(seat.gap * 1000).toFixed(1)} mm`).toBeLessThanOrEqual(FLOATING_LIMIT)
    expect(seat.gap, `${label} sight ${index} sinks ${(-seat.gap * 1000).toFixed(1)} mm`).toBeGreaterThanOrEqual(-SINKING_LIMIT)
    expect(movingPartOf(model, sight), `${label} sight ${index} moves with what it stands on`).toBe(movingPartOf(model, seat.support))
  }
}

const slideBack = (model: WeaponModel): void => {
  const { slide, stroke } = model.parts
  if (slide && stroke) slide.position.x -= stroke
}

describe('the sights of every pistol and revolver stand on the surface under them', () => {
  it.each(withSights)('%s: a front and a rear sight', (id) => {
    expect((buildWeaponModelById(THREE, id)?.parts.sights ?? []).length).toBeGreaterThanOrEqual(2)
  })

  it.each(withSights)('%s: at rest', (id) => {
    expectSeated(buildWeaponModelById(THREE, id)!, id)
  })

  it.each(withSights)('%s: with the slide all the way back', (id) => {
    const model = buildWeaponModelById(THREE, id)!
    slideBack(model)
    expectSeated(model, `${id} (slide back)`)
  })
})

describe('the sights of the weapons that carry them on other parts', () => {
  it('the Beretta 92FS: the front sight stands on what is under it in the open slide, and travels with the slide', () => {
    const model = buildWeaponModelById(THREE, 'beretta_92fs')!
    const [front] = model.parts.sights ?? []
    expect(front).toBeDefined()
    const seat = seatOf(model, front!)!
    expect(Math.abs(seat.gap)).toBeLessThanOrEqual(SINKING_LIMIT)
    expect(movingPartOf(model, front!)).toBe(model.parts.slide)
    const before = new THREE.Box3().setFromObject(front!).min.x
    slideBack(model)
    model.root.updateMatrixWorld(true)
    expect(before - new THREE.Box3().setFromObject(front!).min.x).toBeGreaterThan((model.parts.stroke ?? 0) * 0.5)
  })

  it('the Desert Eagle: the rear sight rides the slide, the front sight stays on the fixed barrel', () => {
    const model = buildWeaponModelById(THREE, 'desert_eagle_mark_xix')!
    const sights = model.parts.sights ?? []
    const rear = sights.find((sight) => movingPartOf(model, sight) === model.parts.slide)
    const front = sights.find((sight) => movingPartOf(model, sight) === null)
    expect(rear).toBeDefined()
    expect(front).toBeDefined()
    const frontBefore = new THREE.Box3().setFromObject(front!).min.x
    slideBack(model)
    model.root.updateMatrixWorld(true)
    expect(new THREE.Box3().setFromObject(front!).min.x).toBeCloseTo(frontBefore, 6)
    expectSeated(model, 'desert_eagle_mark_xix (slide back)')
  })
})
