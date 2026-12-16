import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { HEIGHT_RANGE_METRES, skeleton as pure } from '@adatechnology/game-characters'
import { coincidentFacesOf, describeCoincidentFaces } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { HAIR_STYLES, MANNEQUIN_COLORS, createMannequin } from '../src/mannequin'
import type { Mannequin } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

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

  it.each(BODIES.map((body) => [body.name, body] as const))('shares the shoulder and neck boundary of "%s" in poses', (_name, body) => {
    const skeleton = skeletonOf(body)
    const mannequin = createMannequin(skeleton, { THREE })
    const pose = createPose(skeleton)
    const posed = createPosedSkeleton(skeleton)
    const trunk = mannequin.root.getObjectByName('skin:thoracic') as THREE.Mesh
    const neck = mannequin.root.getObjectByName('skin:neck') as THREE.Mesh
    const rings = trunk.userData.rings as readonly unknown[]
    const trunkPosition = trunk.geometry.getAttribute('position')
    const neckPosition = neck.geometry.getAttribute('position')
    const segments = trunkPosition.count / rings.length
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    for (const [clip, t] of [['walk', 0.3], ['touch_toes', 2.4], ['blink_jaw', 1.4]] as const) {
      const compiled = compileSequence(skeleton, DEMO_SEQUENCES.find((item) => item.id === clip)!)
      sampleSequence(compiled, t, pose)
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      for (let k = 0; k < segments; k++) {
        a.fromBufferAttribute(trunkPosition, trunkPosition.count - segments + k).applyMatrix4(trunk.matrixWorld)
        b.fromBufferAttribute(neckPosition, k).applyMatrix4(neck.matrixWorld)
        expect(a.distanceTo(b), `${clip} neck boundary vertex ${k}`).toBeLessThan(0.0001)
      }
    }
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
    const mannequin = createMannequin(average, { THREE, hair: 'long_loose' })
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
    const mannequin = createMannequin(average, { THREE, hair: 'ponytail', layers: { centreOfMass: true, support: true } })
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
    const mannequin = createMannequin(average, { THREE, hair: 'fade', layers: { axes: true, centreOfMass: true, support: true, trails: true } })
    const spies: { dispose: () => void }[] = []
    const spy = (resource: { dispose: () => void }): void => {
      if (!spies.includes(resource)) {
        vi.spyOn(resource as { dispose: () => void }, 'dispose')
        spies.push(resource)
      }
    }
    mannequin.setHair('long_loose')
    mannequin.setHair('ponytail')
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
  type Cross = { readonly breadth: number; readonly depth: number; readonly girth?: number }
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
      // a thigh's station in the lower trunk is the vertices of its side of the midline at that height
      const stations = mesh.userData.stations as { id: string; y: number; side?: number }[] | undefined
      if (!mesh.isMesh || !stations) return
      const position = mesh.geometry.getAttribute('position')
      for (const station of stations) {
        const section = sectionOf(skeleton.measures.sections, station.id)
        if (!section) continue
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
        const ring: [number, number][] = []
        for (let v = 0; v < position.count; v++) {
          if (Math.abs(position.getY(v) - station.y) > 1e-7) continue
          if (station.side !== undefined && station.side * position.getX(v) <= 0) continue
          minX = Math.min(minX, position.getX(v)); maxX = Math.max(maxX, position.getX(v))
          minZ = Math.min(minZ, position.getZ(v)); maxZ = Math.max(maxZ, position.getZ(v))
          ring.push([position.getX(v), position.getZ(v)])
        }
        const e = pure.extentsOf(station.id.split('.')[0] as pure.SectionPart, section)
        if (station.side !== undefined && station.id === 'thigh.proximal') {
          /*
           * The thighs flatten where they touch (spec 027, coordinator decision of 2026-12-14): the crotch section is checked by its girth and its inner side, not by its free
           * breadth. Its cage stays on its own side of the midline (pelvis.ts `mirror`), so its drawn inner edge may stop up to 2.2 mm short of the section's and the breadth comes
           * out that much narrower; the tissue is not lost, it is pressed (measures.ts `crotchAt`: "the girth stays, the depth takes the rest"). So: the inner edge never passes the
           * midline, the depth is the section's (1 mm), and the drawn girth is at least the sourced girth less GIRTH_TOLERANCE (4 mm: the ISO 20685-1 tolerance cited, from memory,
           * in boneco/silhueta/LEIA.md). The drawn ring is boxier than the section's ellipse, so its girth runs over the sourced one (4 to 8 mm before the flattening, 8 to 12 after).
           */
          const GIRTH_TOLERANCE = 0.004
          const cx = (minX + maxX) / 2
          const cz = (minZ + maxZ) / 2
          ring.sort((p, q) => Math.atan2(p[0] - cx, p[1] - cz) - Math.atan2(q[0] - cx, q[1] - cz))
          const girth = ring.reduce((sum, p, i) => sum + Math.hypot(p[0] - ring[(i + 1) % ring.length]![0], p[1] - ring[(i + 1) % ring.length]![1]), 0)
          const inner = station.side > 0 ? minX : -maxX
          expect(inner, `${station.id} inner edge on its side of the midline`).toBeGreaterThanOrEqual(0)
          expect(maxX - minX, `${station.id} across the body, at most the free breadth`).toBeLessThanOrEqual(e.x + 0.0005)
          expect(maxZ - minZ, `${station.id} front-back`).toBeCloseTo(e.z, 3)
          expect(girth, `${station.id} girth`).toBeGreaterThanOrEqual(section.girth! - GIRTH_TOLERANCE)
        } else {
          if (station.id === 'torso.shoulders') {
            // The torso meets the deltoids over the shoulder joint centres.
            expect(maxX - minX).toBeCloseTo(2 * skeleton.reference[skeleton.index.get('shoulderL')! * 3]!, 3)
          } else {
            expect(maxX - minX, `${station.id} across the body`).toBeCloseTo(e.x, 3)
          }
          expect(maxZ - minZ, `${station.id} front-back`).toBeCloseTo(e.z, 3)
        }
        seen.add(station.id)
      }
    })
    // the neck base's level (ANSUR's neck base circumference, a tape over the neck-shoulder junction from C7 to the notch, no horizontal section) is no ring of the skin: there
    // the trunk is the trapezius' curve from the shoulders to the neck (`thoracic`)
    const expected = [
      ...pure.TORSO_LEVEL_IDS.filter((id) => id !== 'neckBase').map((id) => `torso.${id}`),
      'hand',
      ...pure.LIMB_IDS.flatMap((limb) => pure.LIMB_STATION_IDS.map((st) => `${limb}.${st}`)),
    ]
    expect(expected.filter((id) => !seen.has(id))).toEqual([])
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps every joint of "%s" inside the limb section beside it', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const S = skeleton.measures.sections
    /** Per axis, the smallest extent of the sections a joint sits between, each read in its part's frame. */
    const limits = (...parts: readonly { readonly part: pure.SectionPart; readonly section: Cross }[]) => ({
      x: Math.min(...parts.map((p) => pure.extentsOf(p.part, p.section).x)),
      z: Math.min(...parts.map((p) => pure.extentsOf(p.part, p.section).z)),
    })
    const beside: Record<string, { x: number; z: number }> = {
      shoulder: limits({ part: 'upperArm', section: S.upperArm.proximal }),
      elbow: limits({ part: 'upperArm', section: S.upperArm.distal }, { part: 'forearm', section: S.forearm.proximal }),
      wrist: limits({ part: 'forearm', section: S.forearm.distal }),
      hip: limits({ part: 'thigh', section: S.thigh.proximal }),
      knee: limits({ part: 'thigh', section: S.thigh.distal }, { part: 'shank', section: S.shank.proximal }),
      ankle: limits({ part: 'shank', section: S.shank.distal }),
      neck: limits({ part: 'neck', section: S.neck }),
      thoracic: limits({ part: 'torso', section: S.torso.waist }),
    }
    const box = new THREE.Box3()
    const size = new THREE.Vector3()
    const point = new THREE.Vector3()
    let checked = 0
    mannequin.root.traverse((object) => {
      const name = object.name
      if (!name.startsWith('joint:')) return
      const id = name.slice('joint:'.length).replace(/[LR]$/, '')
      const limit = beside[id]
      if (!limit) return
      // read in the frame of the part beside it, as its sections are: a hinge laid along an axis the arm's rest abduction tilts (skeleton.ts) is turned back to the table's axis
      const i = skeleton.index.get(name.slice('joint:'.length))!
      const def = skeleton.defs[i]!
      const back = new THREE.Quaternion()
      if (def.axes.length === 1) back.setFromUnitVectors(new THREE.Vector3(skeleton.axis[i * 9]!, skeleton.axis[i * 9 + 1]!, skeleton.axis[i * 9 + 2]!), new THREE.Vector3(...def.axes[0]!.axis))
      box.makeEmpty()
      object.updateWorldMatrix(true, true)
      object.traverse((piece) => {
        const geometry = (piece as THREE.Mesh).geometry as THREE.BufferGeometry | undefined
        if (!geometry) return
        const position = geometry.getAttribute('position')
        for (let v = 0; v < position.count; v++) box.expandByPoint(point.fromBufferAttribute(position, v).applyMatrix4(piece.matrixWorld).applyQuaternion(back))
      })
      box.getSize(size)
      expect(size.x, `${name} across`).toBeLessThanOrEqual(limit.x + 1e-6)
      expect(size.z, `${name} front-back`).toBeLessThanOrEqual(limit.z + 1e-6)
      checked++
    })
    // 12 joint pieces: the waist has no core (its skin is the lower trunk's, one surface across the lumbar joint), the thoracic joint has its own, and the shoulder has no ball
    // (the upper arm's dome closes over the humeral head, tests/mannequin-shoulder.test.ts)
    expect(checked).toBeGreaterThanOrEqual(12)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('shows at least the sourced front neck length of "%s" between the chin and the collar, seen from the front', (_id, body) => {
    const { mannequin, skeleton } = built(body)
    const m = skeleton.measures
    const chin = m.stature - m.headHeight
    const raycaster = new THREE.Raycaster()
    const meshes: THREE.Object3D[] = []
    mannequin.root.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) meshes.push(object)
    })
    // From the front on the midline, the skin between chin and notch is continuous across the two lofts.
    let visible = 0
    for (let y = chin - 0.0005; y > chin - 0.2; y -= 0.0005) {
      raycaster.set(new THREE.Vector3(0, y, 2), new THREE.Vector3(0, 0, -1))
      const hit = raycaster.intersectObjects(meshes, false)[0]
      if (!hit || !['skin:neck', 'skin:thoracic'].includes(hit.object.name) || y < m.suprasternaleHeight) break
      visible = chin - y
    }
    expect(m.frontNeck).toBeGreaterThan(0)
    expect(visible, 'visible front neck').toBeGreaterThanOrEqual(m.frontNeck - 0.001)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps the thighs of "%s" on their own side of the midline at rest', (_id, body) => {
    const { mannequin } = built(body)
    const box = new THREE.Box3()
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
      // the thigh is the lower trunk's below the split: its vertices are the ones of that side
      const pelvis = mannequin.nodes.get('pelvis')!.children.find((child) => child.name === 'skin:pelvis') as THREE.Mesh
      const thighSide = (pelvis.userData.lowerTrunk as { thighSide: Int8Array }).thighSide
      const position = pelvis.geometry.getAttribute('position')
      box.makeEmpty()
      for (let v = 0; v < position.count; v++) if (thighSide[v] === sign) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, v))
      expect(box.isEmpty(), `thigh ${side} vertices`).toBe(false)
      const inner = sign > 0 ? box.min.x : -box.max.x
      expect(inner, `thigh ${side}`).toBeGreaterThanOrEqual(-1e-4)
    }
    mannequin.dispose()
  })
})

/**
 * The parts a reviewer rejected (spec 027, third pass): nothing under the floor at rest and in the walk and run keys, a neck piece as long as the skeleton's neck, a pelvis that
 * spans the hip joints, an eye that stays behind the brow, fingers that do not overlap, spine seams that are dark.
 */
describe('mannequin parts', () => {
  const built = (body: (typeof MANNEQUIN_ROW)[number]) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    return { skeleton, mannequin, posed }
  }
  const drawn = (mannequin: Mannequin, accept: (object: THREE.Object3D) => boolean): THREE.Box3 => {
    const box = new THREE.Box3()
    mannequin.root.traverse((object) => {
      if ((object as THREE.Mesh).isMesh && accept(object)) box.union(new THREE.Box3().setFromObject(object))
    })
    return box
  }
  const isLayer = (mannequin: Mannequin, object: THREE.Object3D): boolean => {
    for (let up = object.parent; up; up = up.parent) if (up === mannequin.layers.group) return true
    return false
  }
  const named = (name: string) => (object: THREE.Object3D) => object.name === name

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('has no piece of "%s" under the floor at rest', (_id, body) => {
    const { mannequin } = built(body)
    mannequin.root.traverse((object) => {
      if (!(object as THREE.Mesh).isMesh) return
      if (isLayer(mannequin, object)) return
      expect(new THREE.Box3().setFromObject(object).min.y, object.name).toBeGreaterThanOrEqual(-1e-4)
    })
    mannequin.dispose()
  })

  it('keeps the average man off the floor in the walk and run keys (the demo keys put the lowest foot point on it)', () => {
    const { skeleton, mannequin, posed } = built(MANNEQUIN_ROW.find((body) => body.id === 'average_m')!)
    const pose = createPose(skeleton)
    for (const id of ['walk', 'run']) {
      const compiled = compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === id)!)
      for (let k = 0; k < 8; k++) {
        sampleSequence(compiled, (compiled.times[compiled.times.length - 1]! * k) / 8, pose)
        poseSkeleton(skeleton, pose, posed)
        mannequin.apply(posed)
        mannequin.root.updateMatrixWorld(true)
        const low = drawn(mannequin, (object) => !isLayer(mannequin, object)).min.y
        expect(low, `${id} frame ${k}`).toBeGreaterThanOrEqual(-0.002)
        expect(low, `${id} frame ${k} floating`).toBeLessThanOrEqual(0.012)
      }
    }
    mannequin.dispose()
  })

  it('keeps the toes flat on the floor from heel-off to toe-off in the walk and the run, extended inside the joint range', () => {
    const { skeleton, mannequin, posed } = built(MANNEQUIN_ROW.find((body) => body.id === 'average_m')!)
    const pose = createPose(skeleton)
    const toes = skeleton.defs[skeleton.index.get('toesL')!]!
    const k = skeleton.index.get('toesL')!
    const maxExtension = skeleton.max[k * 3]!
    expect(toes.axes[0]!.name).toBe('extension')
    // the keys of the left foot from heel-off to toe-off (phase of 8): walk 3 and 4, run 1 and 2
    for (const [id, keys] of [['walk', [3, 4]], ['run', [1, 2]]] as const) {
      const compiled = compileSequence(skeleton, DEMO_SEQUENCES.find((s) => s.id === id)!)
      for (const key of keys) {
        for (const [side, shift] of [['L', 0], ['R', 4]] as const) {
          sampleSequence(compiled, (compiled.times[compiled.times.length - 1]! * ((key + shift) % 8)) / 8, pose)
          expect(pose[skeleton.slot[skeleton.index.get(`toes${side}`)!]!]!, `${id} key ${key} ${side} toes`).toBeLessThanOrEqual(maxExtension)
          poseSkeleton(skeleton, pose, posed)
          mannequin.apply(posed)
          mannequin.root.updateMatrixWorld(true)
          const floor = drawn(mannequin, (object) => !isLayer(mannequin, object)).min.y
          const toesPiece = drawn(mannequin, (object) => object.name.startsWith('skin:toe') && object.parent === mannequin.nodes.get(`toes${side}`))
          if (side === 'L') {
            expect(toesPiece.min.y - floor, `${id} key ${key} left toes on the floor`).toBeLessThanOrEqual(0.002)
            expect(toesPiece.min.y, `${id} key ${key} left toes not under the floor`).toBeGreaterThanOrEqual(-0.002)
          }
        }
      }
    }
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('draws the upper neck of "%s" up to the skull base and keeps its joint inside its section', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const neck = drawn(mannequin, named('skin:neck'))
    expect(neck.max.y - neck.min.y).toBeGreaterThan(0)
    expect(neck.max.y).toBeCloseTo(mannequin.nodes.get('head')!.position.y, 3)
    const collar = drawn(mannequin, named('joint:neck'))
    expect(collar.max.x - collar.min.x).toBeLessThanOrEqual(Math.min(skeleton.measures.sections.neck.breadth, skeleton.measures.sections.neck.depth) + 1e-6)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('draws a pelvis of "%s" that spans the hip joints, reaches under them and up to the lumbosacral joint', (_id, body) => {
    const { skeleton, mannequin } = built(body)
    const pelvis = drawn(mannequin, named('skin:pelvis'))
    const hip = skeleton.index.get('hipL')!
    const hipX = skeleton.reference[hip * 3]!
    const hipY = skeleton.reference[hip * 3 + 1]!
    expect(pelvis.min.x).toBeLessThan(-hipX)
    expect(pelvis.max.x).toBeGreaterThan(hipX)
    expect(pelvis.min.y).toBeLessThan(hipY - 0.01)
    expect(pelvis.max.y).toBeGreaterThan(skeleton.reference[skeleton.index.get('lumbar')! * 3 + 1]! - 0.02)
    expect(pelvis.max.z - pelvis.min.z).toBeGreaterThanOrEqual(skeleton.measures.sections.torso.hips.depth - 1e-3)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps the eyes of "%s" behind the brow plane and the head one surface above the jaw', (_id, body) => {
    const { mannequin, skeleton } = built(body)
    const eye = drawn(mannequin, named('eyeball:eyeL'))
    const brow = drawn(mannequin, named('brow'))
    expect(eye.max.z).toBeLessThanOrEqual(brow.max.z)
    // the head is ONE surface, crown to chin plate, the jaw's skin included (it was a separate half cut along a plane, its cut slivers tearing as the jaw opened):
    // the jaw draws no piece of its own, and the skin parts only at the lips, its slit no wider than the mouth
    let jawPieces = 0
    mannequin.nodes.get('jaw')!.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) jawPieces++
    })
    expect(jawPieces).toBe(0)
    let skin: THREE.Mesh | undefined
    mannequin.root.traverse((object) => {
      if ((object as THREE.Mesh).isMesh && object.name === 'cranium') skin = object as THREE.Mesh
    })
    const position = skin!.geometry.getAttribute('position')
    const follow = skin!.userData.follow as Float32Array
    const seen = new Map<string, number>()
    let widest = 0
    for (let v = 0; v < position.count; v++) {
      const key = `${Math.round(position.getX(v) * 1e6)},${Math.round(position.getY(v) * 1e6)},${Math.round(position.getZ(v) * 1e6)}`
      const other = seen.get(key)
      if (other === undefined) seen.set(key, v)
      else if (follow[other] !== follow[v]) widest = Math.max(widest, Math.abs(position.getX(v)))
    }
    expect(widest).toBeGreaterThan(0)
    expect(widest).toBeLessThan(skeleton.measures.sections.head.face.mouthWidth / 2)
    mannequin.dispose()
  })

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps the finger pieces of "%s" apart at rest', (_id, body) => {
    const { mannequin } = built(body)
    for (const side of ['L', 'R']) {
      const chains = ['thumb', 'index', 'middle', 'ring', 'little'].map((finger) => {
        const box = new THREE.Box3()
        mannequin.root.traverse((object) => {
          if ((object as THREE.Mesh).isMesh && object.name.startsWith('skin:') && new RegExp(`^skin:${finger}(CMC|MCP|PIP|DIP|IP)${side}$`).test(object.name)) box.union(new THREE.Box3().setFromObject(object))
        })
        return { finger, box }
      })
      for (let a = 0; a < chains.length; a++) {
        expect(chains[a]!.box.isEmpty(), `${chains[a]!.finger}${side} drawn`).toBe(false)
        for (let b = a + 1; b < chains.length; b++) {
          const shared = chains[a]!.box.clone().intersect(chains[b]!.box)
          expect(shared.isEmpty() || shared.max.z - shared.min.z < 1e-6, `${chains[a]!.finger} and ${chains[b]!.finger}${side}`).toBe(true)
        }
      }
    }
    mannequin.dispose()
  })

  it('draws the fingers at the finger breadth and the thumb thicker than them', () => {
    const { skeleton, mannequin } = built(MANNEQUIN_ROW.find((body) => body.id === 'average_m')!)
    const hand = skeleton.measures.sections.hand
    const width = (name: string): number => {
      const box = drawn(mannequin, named(name))
      return box.max.z - box.min.z
    }
    expect(width('skin:indexMCPL')).toBeGreaterThan(0.85 * hand.fingerBreadth)
    expect(width('skin:thumbCMCL')).toBeGreaterThan(width('skin:indexMCPL'))
    const palm = new THREE.Box3().setFromObject(mannequin.nodes.get('wristL')!.children.find((child) => child.name === 'skin:palm')!)
    expect(palm.max.x - palm.min.x).toBeGreaterThanOrEqual(hand.thickness * 1.1 - 1e-3)
    expect(palm.max.z - palm.min.z).toBeGreaterThanOrEqual(hand.breadth - 1e-3)
    mannequin.dispose()
  })

  it('has one skin colour: every skin piece (trunk, chest, pelvis, limbs, neck, hands, feet, head) is the body colour, so no piece reads as a garment', () => {
    for (const id of ['average_f', 'average_m']) {
      const { mannequin } = built(MANNEQUIN_ROW.find((body) => body.id === id)!)
      const skinNames = /^(skin:|cranium$|jaw$|ear$|nose-)/
      let seen = 0
      mannequin.root.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (!mesh.isMesh || !skinNames.test(object.name)) return
        const material = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material
        expect((material as THREE.MeshStandardMaterial).color.getHex(), object.name).toBe(MANNEQUIN_COLORS.body)
        seen++
      })
      expect(seen).toBeGreaterThan(20)
      mannequin.dispose()
    }
  })

  it('draws the spine seams dark: the cut ends of the spine pieces and their cores', () => {
    const { mannequin } = built(MANNEQUIN_ROW.find((body) => body.id === 'average_f')!)
    const dark = new THREE.Color(0x1c1c1c).getHex()
    for (const name of ['joint:lumbar', 'joint:thoracic']) {
      mannequin.root.traverse((object) => {
        const mesh = object as THREE.Mesh
        if (mesh.isMesh && object.name.startsWith(name)) expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(dark)
      })
    }
    // the waist is no cut: the lower trunk's top and the thoracic piece's bottom are one ring of one skin (tests/mannequin-seam.test.ts), with no cap, dark or not, between them
    // (a dark cap there showed through as a dotted line, tests/mannequin-seam-caps.test.ts)
    const pelvis = mannequin.nodes.get('pelvis')!.children.find((child) => child.name === 'skin:pelvis') as THREE.Mesh
    expect((pelvis.material as THREE.MeshStandardMaterial).color.getHex()).toBe(MANNEQUIN_COLORS.body)
    const thoracic = mannequin.nodes.get('thoracic')!.children.find((child) => child.name === 'skin:thoracic') as THREE.Mesh
    expect(thoracic.geometry.groups[1]!.count, 'triangles of the thoracic piece\'s bottom cap').toBe(0)
    mannequin.dispose()
  })
})

/**
 * Every face piece rides the head (owner point: "a mouth was left behind"): in the rest and in poses with the head turned 60 degrees and tilted, each piece is where the head
 * transform puts its local offset (0.1 mm), the jaw node shares the head's transform with the mouth shut, and the lips lie on the face surface.
 */
describe('mannequin face follows the head', () => {
  const FACE = /^(cranium|jaw|brow|ear|nose-.*|lip-.*|mouth|eyeball:.*|pupil|lid.*)$/
  const posesOf = (skeleton: ReturnType<typeof buildSkeleton>): [string, Float64Array][] => {
    const set = (pose: Float64Array, joint: string, axis: string, value: number): void => {
      pose[skeleton.slot[skeleton.index.get(joint)!]! + skeleton.defs[skeleton.index.get(joint)!]!.axes.findIndex((a) => a.name === axis)] = value
    }
    const turned = createPose(skeleton)
    set(turned, 'neck', 'twist', 40)
    set(turned, 'head', 'twist', 20)
    const tilted = createPose(skeleton)
    set(tilted, 'neck', 'flexion', 25)
    set(tilted, 'head', 'lateralFlexion', 12)
    set(tilted, 'neck', 'lateralFlexion', 20)
    const both = createPose(skeleton)
    set(both, 'neck', 'twist', -40)
    set(both, 'head', 'twist', -20)
    set(both, 'neck', 'flexion', -25)
    const walk = createPose(skeleton)
    sampleSequence(compileSequence(skeleton, DEMO_SEQUENCES.find((q) => q.id === 'walk')!), 0.3, walk)
    return [['rest', createPose(skeleton)], ['turned 60', turned], ['tilted', tilted], ['turned the other way and up', both], ['walk', walk]]
  }

  it.each(MANNEQUIN_ROW.map((body) => [body.id, body] as const))('keeps every face piece of "%s" on the head transform and the lips on the face', (_id, body) => {
    const skeleton = buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    const head = mannequin.nodes.get('head')!
    const jaw = mannequin.nodes.get('jaw')!
    for (const [label, pose] of posesOf(skeleton)) {
      poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      // shut, the jaw node turns with the head; it sits at the TMJ, which the rest-offset check below places on the head transform
      expect(jaw.matrixWorld.elements.every((v, k) => k % 4 === 3 || k >= 12 || Math.abs(v - head.matrixWorld.elements[k]!) < 1e-4), `${label}: jaw node turns with the head`).toBe(true)
      let seen = 0
      mannequin.root.traverse((object) => {
        if (!FACE.test(object.name) || object.parent === mannequin.root) return
        // the piece hangs from the head, the jaw or an eye node, and that node sits where the head transform puts its rest offset
        let owner = object.parent
        while (owner && owner !== head && !['jaw', 'eyeL', 'eyeR'].includes(owner.name)) owner = owner.parent
        expect(owner, `${label}: ${object.name} hangs from the head, the jaw or an eye`).not.toBeNull()
        const k = skeleton.index.get(owner!.name)!
        const h = skeleton.index.get('head')!
        const offset = new THREE.Vector3(skeleton.reference[k * 3]! - skeleton.reference[h * 3]!, skeleton.reference[k * 3 + 1]! - skeleton.reference[h * 3 + 1]!, skeleton.reference[k * 3 + 2]! - skeleton.reference[h * 3 + 2]!)
        const expected = offset.applyMatrix4(head.matrixWorld)
        expect(new THREE.Vector3().setFromMatrixPosition(owner!.matrixWorld).distanceTo(expected), `${label}: ${object.name} node`).toBeLessThan(1e-4)
        seen++
      })
      expect(seen).toBeGreaterThan(10)
    }
    // the lips lie on the face: in the head frame, in front of the jaw surface at their height and not behind the skull's front plane
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    mannequin.root.updateMatrixWorld(true)
    const inverse = head.matrixWorld.clone().invert()
    const surface = new THREE.Box3()
    for (const name of ['cranium', 'jaw']) mannequin.root.traverse((object) => object.name === name && surface.union(new THREE.Box3().setFromObject(object).applyMatrix4(inverse)))
    for (const name of ['lip-upper', 'lip-lower']) {
      mannequin.root.traverse((object) => {
        if (object.name !== name) return
        const box = new THREE.Box3().setFromObject(object).applyMatrix4(inverse)
        expect(box.max.z, name).toBeGreaterThan(0)
        expect(box.max.z, `${name} reaches the face`).toBeGreaterThanOrEqual(surface.max.z * 0.7)
        expect(box.max.z, `${name} not floating off the face`).toBeLessThanOrEqual(surface.max.z + 1e-3)
      })
    }
    mannequin.dispose()
  })
})

export type { Mannequin }
