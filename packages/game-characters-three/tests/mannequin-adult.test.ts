import { skeleton } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import type { Mannequin, MannequinOptions } from '../src/mannequin'
import { PROFILES_BY_SEX, profileForBody } from '../src/mannequin/chest-profiles'
import { mannequinMeasuresOf } from '../src/test-area/mannequin-bodies'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

const build = (sex: 'male' | 'female', age: number, options: Partial<MannequinOptions> = {}) => {
  const body = MANNEQUIN_ROW.find(b => b.id === (sex === 'male' ? 'average_m' : 'average_f'))!
  const sk = skeleton.buildSkeleton(mannequinMeasuresOf({ ...body, age }))
  const posed = skeleton.createPosedSkeleton(sk)
  skeleton.poseSkeleton(sk, skeleton.createPose(sk), posed)
  const mannequin = createMannequin(sk, { THREE, ...options })
  return { mannequin, posed }
}
const chest = (m: Mannequin) => (m.root.getObjectByName('skin:thoracic') as THREE.Mesh).geometry.getAttribute('position').array.slice()

for (const sex of ['female', 'male'] as const) {
  it('restricts pelvic detail and custom profiles to adults, ' + sex, () => {
    const a = build(sex, 17).mannequin
    const b = build(sex, 17, { chestProfile: PROFILES_BY_SEX[sex][1], chestVolume: 1.6 }).mannequin
    expect(chest(a)).toEqual(chest(b))
    b.root.traverse(o => expect(o.name.startsWith('pelvic:')).toBe(false))
    a.dispose()
    b.dispose()
  })
  it('switches external and internal anatomy with the level, ' + sex, async () => {
    const { mannequin } = build(sex, 18)
    const external = mannequin.root.getObjectByName('pelvic:penis')
    const surface = (mannequin.root.getObjectByName('skin:pelvis') as THREE.Mesh).geometry.getAttribute('position')
    const before = surface.array.slice()
    const internal = mannequin.root.getObjectByName(sex === 'female' ? 'pelvic:vagina' : 'pelvic:penis-internal')!
    expect(internal.parent).toBe(mannequin.nodes.get('pelvis'))
    mannequin.setLevel('skin', { intimateParts: false })
    if (sex === 'female') expect(surface.array.some((v, i) => before[i] !== v)).toBe(true)
    else expect(external!.visible).toBe(false)
    mannequin.setLevel('organs')
    await mannequin.levelReady()
    expect(internal.visible).toBe(false)
    mannequin.setLevel('skin', { intimateParts: true })
    for (const level of ['skeleton', 'muscles', 'organs', 'combined', 'skin']) {
      mannequin.setLevel(level)
      await mannequin.levelReady()
      if (sex === 'male') expect(external!.visible).toBe(level === 'skin')
      expect(internal.visible).toBe(level === 'organs' || level === 'combined')
    }
    mannequin.dispose()
  })
  it('gives each profile distinct finite vertices, ' + sex, () => {
    const shapes = new Set<string>()
    for (const chestProfile of PROFILES_BY_SEX[sex]) {
      const { mannequin } = build(sex, 30, { chestProfile })
      const positions = chest(mannequin)
      expect(positions.every(Number.isFinite)).toBe(true)
      shapes.add(positions.join(','))
      mannequin.dispose()
    }
    expect(shapes.size).toBe(PROFILES_BY_SEX[sex].length)
  })
}
it.each([0, 1])('returns to the rest shape after a stride with motion %i', chestMotion => {
  const { mannequin, posed } = build('female', 30, { chestProfile: 'round', chestMotion })
  mannequin.apply(posed)
  const before = chest(mannequin)
  mannequin.apply(posed, 0, 1, -1)
  expect(chest(mannequin).some((x, i) => x !== before[i])).toBe(chestMotion > 0)
  mannequin.apply(posed)
  expect(chest(mannequin)).toEqual(before)
  mannequin.dispose()
})

it('reserves automatic muscular profiles for strong bodies', () => {
  for (const body of MANNEQUIN_ROW.filter(b => b.sex === 'male' && b.age >= 18)) {
    expect(['muscular', 'defined', 'bulky'].includes(profileForBody(body)), body.id).toBe(body.muscularity === 'strong')
  }
})

it.each(['female', 'male'] as const)('maps areolas to adult skin and respects the display control, %s', (sex) => {
  const adult = build(sex, 30).mannequin
  const teenager = build(sex, 17).mannequin
  const materialOf = (m: Mannequin) => (m.root.getObjectByName('skin:thoracic') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material
  const material = materialOf(adult)
  const pigment = material.map
  expect(pigment).toBeInstanceOf(THREE.DataTexture)
  expect(materialOf(teenager).map).toBeNull()
  adult.setLevel('skin', { intimateParts: false })
  expect(material.map).toBeNull()
  adult.setLevel('skin', { intimateParts: true })
  expect(material.map).toBe(pigment)
  adult.dispose()
  teenager.dispose()
})

it('moves the gluteal skin with both footfalls and restores it at rest', () => {
  const { mannequin, posed } = build('female', 30)
  const position = (mannequin.root.getObjectByName('skin:pelvis') as THREE.Mesh).geometry.getAttribute('position')
  mannequin.apply(posed)
  const rest = position.array.slice()
  mannequin.apply(posed, 0, 1, 0)
  expect(position.array.some((value, index) => index % 3 === 1 && value !== rest[index])).toBe(true)
  mannequin.apply(posed)
  expect(position.array).toEqual(rest)
  mannequin.dispose()
})

it('fills the lower arc of the lifted profile as its curve control increases', () => {
  const low = build('female', 30, { chestProfile: 'lifted', chestLowerCurve: 0 }).mannequin
  const high = build('female', 30, { chestProfile: 'lifted', chestLowerCurve: 3 }).mannequin
  const before = chest(low)
  const after = chest(high)
  let extraDepth = 0
  for (let i = 2; i < before.length; i += 3) {
    expect(after[i]!).toBeGreaterThanOrEqual(before[i]! - 1e-6)
    extraDepth = Math.max(extraDepth, after[i]! - before[i]!)
  }
  expect(extraDepth).toBeGreaterThan(0.005)
  low.dispose()
  high.dispose()
})

it('hides the relief of the lifted profile with the skin detail control', () => {
  const { mannequin } = build('female', 30, { chestProfile: 'lifted' })
  const mesh = mannequin.root.getObjectByName('skin:thoracic') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  const relief = mesh.material.bumpMap!
  expect(relief).toBeInstanceOf(THREE.DataTexture)
  mannequin.setLevel('skin', { intimateParts: false })
  expect(mesh.material.bumpMap).toBeNull()
  mannequin.setLevel('skin', { intimateParts: true })
  expect(mesh.material.bumpMap).toBe(relief)
  mannequin.dispose()
})

it('applies secondary motion on take-off and lets both regions settle', () => {
  const { mannequin, posed } = build('female', 30, { chestProfile: 'lifted' })
  const hips = (mannequin.root.getObjectByName('skin:pelvis') as THREE.Mesh).geometry.getAttribute('position')
  const frame = 1 / 60
  mannequin.apply(posed, 0, 0, 0, frame)
  const chestAtRest = chest(mannequin)
  const hipsAtRest = hips.array.slice()
  mannequin.root.position.y += 0.025
  mannequin.apply(posed, 0, 0, 0, frame)
  expect(chest(mannequin)).not.toEqual(chestAtRest)
  expect(hips.array).not.toEqual(hipsAtRest)
  for (let i = 0; i < 90; i++) mannequin.apply(posed, 0, 0, 0, frame)
  expect(chest(mannequin)).toEqual(chestAtRest)
  expect(hips.array).toEqual(hipsAtRest)
  mannequin.dispose()
})
