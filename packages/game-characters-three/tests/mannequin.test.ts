import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { HEIGHT_RANGE_METRES, skeleton as pure } from '@adatechnology/game-characters'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { HAIR_STYLES, createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from '../src/testing'

/**
 * The anatomical mannequin (spec 027 T1.3b): generated only from the pure skeleton. One node per joint with the joint's name and position, bodies of the extremes build, no
 * coincident faces (CLAUDE.md section 13), dispose leaves nothing, and the module reads the skeleton only (no other body builder of the package).
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
const { min: SHORT, max: TALL } = HEIGHT_RANGE_METRES
const BODIES = [
  { name: 'short thin F', stature: SHORT, sex: 'female', age: 30, build: 0.75 },
  { name: 'tall strong M', stature: TALL, sex: 'male', age: 30, build: 1.35 },
  { name: 'short fat M', stature: SHORT, sex: 'male', age: 30, build: 1.5 },
  { name: 'tall thin F', stature: TALL, sex: 'female', age: 30, build: 0.7 },
  { name: 'child', stature: 1.15, sex: 'male', age: 6, build: 1 },
  { name: 'average M', stature: 1.75, sex: 'male', age: 30, build: 1 },
  { name: 'average F', stature: 1.63, sex: 'female', age: 30, build: 1 },
] as const
const skeletonOf = (body: (typeof BODIES)[number]) => buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build }))

const POSES: readonly (readonly [string, number])[] = [['walk', 0.3], ['run', 0.2], ['touch_toes', 2.4], ['arms', 4.9], ['legs', 2.0]]

describe('mannequin', () => {
  const average = skeletonOf(BODIES[5])

  it('has one node per joint of the skeleton, with the same name and position', () => {
    const mannequin = createMannequin(average, { THREE })
    expect([...mannequin.nodes.keys()]).toEqual(average.defs.map((def) => def.id))
    mannequin.root.updateMatrixWorld(true)
    const at = new THREE.Vector3()
    average.defs.forEach((def, i) => {
      mannequin.nodes.get(def.id)!.getWorldPosition(at)
      expect(Math.hypot(at.x - average.reference[i * 3]!, at.y - average.reference[i * 3 + 1]!, at.z - average.reference[i * 3 + 2]!)).toBeLessThan(1e-4)
    })
    mannequin.dispose()
  })

  it('follows the posed skeleton within 0.1 mm at rest and in 5 poses', () => {
    const mannequin = createMannequin(average, { THREE, layers: { axes: true, centreOfMass: true, support: true, trails: true } })
    const posed = createPosedSkeleton(average)
    const pose = createPose(average)
    const at = new THREE.Vector3()
    const check = (label: string): void => {
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      average.defs.forEach((def, i) => {
        mannequin.nodes.get(def.id)!.getWorldPosition(at)
        const error = Math.hypot(at.x - posed.position[i * 3]!, at.y - posed.position[i * 3 + 1]!, at.z - posed.position[i * 3 + 2]!)
        expect(error, `${label} ${def.id}`).toBeLessThan(1e-4)
      })
    }
    poseSkeleton(average, pose, posed)
    check('rest')
    for (const [id, t] of POSES) {
      const compiled = compileSequence(average, DEMO_SEQUENCES.find((s) => s.id === id)!)
      sampleSequence(compiled, t, pose)
      poseSkeleton(average, pose, posed)
      check(id)
    }
    mannequin.dispose()
  })

  it.each(BODIES.map((body) => [body.name, body] as const))('builds the body "%s" with no coincident faces', (_name, body) => {
    const skeleton = skeletonOf(body)
    for (const hair of HAIR_STYLES) {
      const mannequin = createMannequin(skeleton, { THREE, hair })
      const posed = createPosedSkeleton(skeleton)
      poseSkeleton(skeleton, createPose(skeleton), posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      const hits = coincidentFacesOf(mannequin.root, { maxHits: Number.POSITIVE_INFINITY })
      expect(hits.length, `${hair}: ${describeCoincidentFaces(hits, 4)}`).toBe(0)
      let triangles = 0
      mannequin.root.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (mesh.isMesh) triangles += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position').count) / 3
      })
      expect(triangles).toBeGreaterThan(1000)
      mannequin.dispose()
    }
  })

  it('has no coincident faces in a pose either, eyes closed and jaw open', () => {
    const mannequin = createMannequin(average, { THREE, hair: 'long' })
    const posed = createPosedSkeleton(average)
    const pose = createPose(average)
    pose[average.slot[average.index.get('jaw')!]!] = 30
    poseSkeleton(average, pose, posed)
    mannequin.apply(posed)
    mannequin.setEyelids(0.5)
    mannequin.root.updateMatrixWorld(true)
    expect(coincidentFacesOf(mannequin.root, { maxHits: Number.POSITIVE_INFINITY })).toEqual([])
    mannequin.dispose()
  })

  it('draws a face, hair anchors and the reading layers', () => {
    const mannequin = createMannequin(average, { THREE, hair: 'tied', layers: { centreOfMass: true, support: true } })
    expect(mannequin.hairAnchors.length).toBeGreaterThan(0)
    const posed = createPosedSkeleton(average)
    poseSkeleton(average, createPose(average), posed)
    mannequin.apply(posed)
    const com = mannequin.layers.centreOfMass
    expect(Math.abs(com[0]!)).toBeLessThan(0.01)
    expect(com[1]!).toBeGreaterThan(average.measures.stature * 0.45)
    expect(com[1]!).toBeLessThan(average.measures.stature * 0.65)
    expect(mannequin.layers.support.length).toBeGreaterThanOrEqual(6)
    mannequin.dispose()
  })

  it('frees every geometry and material on dispose, hair swaps included', () => {
    const mannequin = createMannequin(average, { THREE, hair: 'short', layers: { axes: true, centreOfMass: true, support: true, trails: true } })
    const spies: { dispose: () => void }[] = []
    const spy = (resource: { dispose: () => void }): void => {
      if (!spies.includes(resource)) {
        vi.spyOn(resource as { dispose: () => void }, 'dispose')
        spies.push(resource)
      }
    }
    mannequin.setHair('long')
    mannequin.setHair('tied')
    mannequin.root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.geometry) return
      spy(mesh.geometry)
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) spy(material)
    })
    expect(spies.length).toBeGreaterThan(20)
    mannequin.dispose()
    expect(spies.filter((resource) => (resource.dispose as unknown as { mock: { calls: unknown[] } }).mock.calls.length === 0)).toHaveLength(0)
    expect(mannequin.root.parent).toBeNull()
  })

  it('reads the skeleton only: no other body builder of the package', () => {
    const folder = join(__dirname, '../src/mannequin')
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.ts'))) {
      const imports = [...readFileSync(join(folder, file), 'utf8').matchAll(/from '([^']+)'/g)].map((match) => match[1]!)
      for (const source of imports) {
        const allowed = !source.startsWith('.') || source.startsWith('./') || source === '../three'
        expect(allowed, `${file} imports ${source}`).toBe(true)
      }
    }
  })
})

/**
 * The skin follows the measures (spec 027): each lofted piece has, at every section it is drawn through, the breadth x depth of that section (1 mm), no joint is wider than the
 * limb section beside it, and the two thighs of every body of the row (the fullest included) do not cross the midline.
 */
describe('mannequin skin from the sections', () => {
  const rowSkeleton = (body: (typeof MANNEQUIN_ROW)[number]) => buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
  const built = (body: (typeof MANNEQUIN_ROW)[number]) => {
    const skeleton = rowSkeleton(body)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    return { skeleton, mannequin }
  }
  type Cross = { readonly breadth: number; readonly depth: number }
  const sectionOf = (sections: pure.BodySections, id: string): Cross | undefined => {
    const [part, station] = id.split('.') as [string, string | undefined]
    if (part === 'torso') return sections.torso[station as pure.TorsoLevelId]
    if (part === 'neck') return sections.neck
    if (part === 'hand') return { breadth: sections.hand.breadth, depth: sections.hand.thickness }
    return (sections as unknown as Record<string, Record<string, Cross>>)[part]?.[station!]
  }

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('draws every section of "%s" at its breadth x depth within 1 mm', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const seen = new Set<string>()
    mannequin.root.traverse((object) => {
      const mesh = object as THREE.Mesh
      const stations = mesh.userData.stations as { id: string; y: number }[] | undefined
      if (!mesh.isMesh || !stations) return
      const position = mesh.geometry.getAttribute('position')
      for (const station of stations) {
        const section = sectionOf(skeleton.measures.sections, station.id)
        if (!section) continue
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
        for (let v = 0; v < position.count; v++) {
          if (Math.abs(position.getY(v) - station.y) > 1e-7) continue
          minX = Math.min(minX, position.getX(v)); maxX = Math.max(maxX, position.getX(v))
          minZ = Math.min(minZ, position.getZ(v)); maxZ = Math.max(maxZ, position.getZ(v))
        }
        const turned = mesh.userData.turned === true
        expect(maxX - minX, `${station.id} breadth`).toBeCloseTo(turned ? section.depth : section.breadth, 3)
        expect(maxZ - minZ, `${station.id} depth`).toBeCloseTo(turned ? section.breadth : section.depth, 3)
        seen.add(station.id)
      }
    })
    const expected = [
      ...pure.TORSO_LEVEL_IDS.map((id) => `torso.${id}`),
      'neck',
      'hand',
      ...pure.LIMB_IDS.flatMap((limb) => pure.LIMB_STATION_IDS.map((st) => `${limb}.${st}`)),
    ]
    expect(expected.filter((id) => !seen.has(id))).toEqual([])
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps every joint of "%s" inside the limb section beside it', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const S = skeleton.measures.sections
    /** Per axis, the smallest extent of the sections a joint sits between (the forearm is drawn turned a quarter: its breadth runs along z). */
    const limits = (...parts: readonly { readonly section: Cross; readonly turned?: boolean }[]) => ({
      x: Math.min(...parts.map((p) => (p.turned ? p.section.depth : p.section.breadth))),
      z: Math.min(...parts.map((p) => (p.turned ? p.section.breadth : p.section.depth))),
    })
    const beside: Record<string, { x: number; z: number }> = {
      shoulder: limits({ section: S.upperArm.proximal }),
      elbow: limits({ section: S.upperArm.distal }, { section: S.forearm.proximal, turned: true }),
      wrist: limits({ section: S.forearm.distal, turned: true }),
      hip: limits({ section: S.thigh.proximal }),
      knee: limits({ section: S.thigh.distal }, { section: S.shank.proximal }),
      ankle: limits({ section: S.shank.distal }),
      neck: limits({ section: S.neck }),
      lumbar: limits({ section: S.torso.waist }),
      thoracic: limits({ section: S.torso.waist }),
    }
    const box = new THREE.Box3()
    const size = new THREE.Vector3()
    let checked = 0
    mannequin.root.traverse((object) => {
      const name = object.name
      if (!name.startsWith('joint:')) return
      const id = name.slice('joint:'.length).replace(/[LR]$/, '')
      const limit = beside[id]
      if (!limit) return
      box.setFromObject(object).getSize(size)
      expect(size.x, `${name} across`).toBeLessThanOrEqual(limit.x + 1e-6)
      expect(size.z, `${name} front-back`).toBeLessThanOrEqual(limit.z + 1e-6)
      checked++
    })
    expect(checked).toBeGreaterThanOrEqual(15)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps the thighs of "%s" on their own side of the midline at rest', (_id, body) => {
    const { mannequin } = built(body)
    const box = new THREE.Box3()
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
      const thigh = mannequin.nodes.get(`hip${side}`)!.children.find((child) => child.name === 'skin:thigh')!
      box.setFromObject(thigh)
      const inner = sign > 0 ? box.min.x : -box.max.x
      expect(inner, `thigh ${side}`).toBeGreaterThanOrEqual(-1e-6)
    }
    mannequin.dispose()
  })
})

export type { Mannequin }
