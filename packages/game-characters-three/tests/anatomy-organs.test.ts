import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { organMassOf } from '@adatechnology/game-characters'
import type { OrganMassId } from '@adatechnology/game-characters'
import { coincidentFacesOf, describeCoincidentFaces, GAME_DEPTH_PRECISION } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { AnatomyMeshInfo } from '../src/mannequin'
import { ANATOMY_ASSET } from '../src/mannequin/anatomy/asset.generated'
import { anatomyMeshes, applyPose, depthTo, isInside, mannequinAt, outsideSkin, poseName, REST, skeletonOf } from './helpers/anatomy'
import type { PoseAt, Surface } from './helpers/anatomy'

/**
 * The organ level (spec 027, niveis-musculos-orgaos.md, PR 3): BodyParts3D's organs registered in each body's rib cage, abdomen and pelvis, scaled to ICRP 89's reference mass
 * for the body's sex and age, and skinned along the spine. What it must hold across the grid (the man, the woman, the child, the elderly, the thin and the heavy): every organ is
 * there (the prostate in men only), its mass is ICRP's, it stays inside the skin, it does not run through a bone nor into another organ beyond the ledger (which says why, and only
 * goes down), its faces do not fight, it moves with the trunk, nothing is allocated per frame, and the level frees what it built.
 */

const LEDGER = join(process.cwd(), 'tests/fixtures/anatomy-organ-ledger.json')
type Ledger = {
  readonly toleranceMm: number
  readonly why: Readonly<Record<string, string>>
  /** Per organ: how far it may stand out of the skin. */
  readonly skin: Readonly<Record<string, number>>
  /** Per organ and bone (`organ|bone`): how far into the bone. */
  readonly bones: Readonly<Record<string, number>>
  /** Per pair of organs (`a|b`, a's points in b): how far in. */
  readonly organs: Readonly<Record<string, number>>
  readonly zFighting: Readonly<Record<string, number>>
}

const BODIES = ['average_m', 'average_f', 'child', 'elder_m', 'elder_f', 'thin_f', 'full_m', 'strong_m', 'teen_f'] as const
const POSES: readonly PoseAt[] = [REST, { sequence: 'walk', share: 0.3 }, { sequence: 'trunk_twist', share: 0.5 }, { sequence: 'touch_toes', share: 0.5 }]
const REQUIRED = ['brain', 'heart', 'lung_right_upper', 'lung_right_middle', 'lung_right_lower', 'lung_left_upper', 'lung_left_lower', 'trachea', 'bronchus_right', 'bronchus_left', 'oesophagus', 'diaphragm', 'liver', 'stomach', 'spleen', 'pancreas', 'kidney_left', 'kidney_right', 'duodenum', 'jejunum', 'ileum', 'colon_ascending', 'colon_transverse', 'colon_descending', 'rectum', 'bladder']

const organMesh = (root: THREE.Object3D): THREE.Mesh | undefined => anatomyMeshes(root).find((mesh) => (mesh.userData.anatomy as AnatomyMeshInfo).layer === 'organ')
const organOf = new Map(ANATOMY_ASSET.pieces.filter((p) => p.layer === 'organ').map((p) => [p.id, p.organ ?? p.id]))
const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

/** Each piece of a mesh as a closed surface of its own (the pieces of one mesh are index ranges). */
const pieceSurfaces = (mesh: THREE.Mesh): Surface[] => {
  const info = mesh.userData.anatomy as AnatomyMeshInfo
  const position = mesh.geometry.getAttribute('position')
  const index = mesh.geometry.index!
  const p = new THREE.Vector3()
  return info.pieces.map((piece) => {
    const triangles = new Float64Array(piece.count * 3)
    const box = new THREE.Box3()
    for (let k = 0; k < piece.count; k++) {
      p.fromBufferAttribute(position, index.getX(piece.start + k)).applyMatrix4(mesh.matrixWorld)
      triangles[k * 3] = p.x
      triangles[k * 3 + 1] = p.y
      triangles[k * 3 + 2] = p.z
      box.expandByPoint(p)
    }
    return { name: `${piece.id}${piece.side ?? ''}`, triangles, box }
  })
}

/** The volume a surface encloses (cubic metres). */
const volumeOf = (surface: Surface): number => {
  const t = surface.triangles
  let sum = 0
  for (let k = 0; k < t.length; k += 9) sum += t[k]! * (t[k + 4]! * t[k + 8]! - t[k + 5]! * t[k + 7]!) - t[k + 1]! * (t[k + 3]! * t[k + 8]! - t[k + 5]! * t[k + 6]!) + t[k + 2]! * (t[k + 3]! * t[k + 7]! - t[k + 4]! * t[k + 6]!)
  return sum / 6
}

/** The points of a surface (every corner once is enough: a sample of every third triangle's corners). */
const cornersOf = (surface: Surface, step = 1): THREE.Vector3[] => {
  const out: THREE.Vector3[] = []
  const t = surface.triangles
  for (let k = 0; k < t.length; k += 9 * step) out.push(new THREE.Vector3(t[k], t[k + 1], t[k + 2]))
  return out
}

/** How deep each surface of `a` reaches into each surface of `b` whose box it meets (mm, the worst corner), keyed `a|b`. */
const penetrations = (a: readonly Surface[], b: readonly Surface[], step: number, keyOf: (x: Surface, y: Surface) => string | null): Map<string, number> => {
  const worst = new Map<string, number>()
  for (const x of a) {
    const points = cornersOf(x, step)
    for (const y of b) {
      if (x === y || !x.box.intersectsBox(y.box)) continue
      const key = keyOf(x, y)
      if (!key) continue
      for (const point of points) {
        if (!isInside(y, point)) continue
        const mm = depthTo([y], point, 1) * 1000
        if (mm > (worst.get(key) ?? 0)) worst.set(key, mm)
      }
    }
  }
  return worst
}

const organName = (surface: Surface): string => organOf.get(surface.name.replace(/[LR]$/, '')) ?? surface.name
const boneName = (surface: Surface): string => surface.name.replace(/[LR]$/, '')

describe('anatomy: the organ level', () => {
  it('builds the organs only when a level shows them, over the bones, and hides them on the other levels', async () => {
    const { mannequin } = await mannequinAt('average_m', 'muscles')
    expect(organMesh(mannequin.root), 'the muscle level builds no organ').toBeUndefined()
    mannequin.setLevel('organs')
    await mannequin.levelReady()
    const mesh = organMesh(mannequin.root)!
    expect(mesh.visible).toBe(true)
    const muscles = anatomyMeshes(mannequin.root).find((m) => (m.userData.anatomy as AnatomyMeshInfo).layer === 'muscle')!
    expect(muscles.visible, 'no muscles over the organs unless asked').toBe(false)
    mannequin.setLevel('organs', { muscles: true })
    expect(muscles.visible, 'the muscles over the organs on request').toBe(true)
    mannequin.setLevel('skeleton')
    expect(mesh.visible).toBe(false)
    mannequin.dispose()
  })

  it('shows every organ on the bodies of the grid, the prostate in men only, in one draw call', async () => {
    for (const id of ['average_m', 'average_f', 'child', 'elder_f']) {
      const { skeleton, mannequin } = await mannequinAt(id, 'organs')
      const meshes = anatomyMeshes(mannequin.root).filter((m) => (m.userData.anatomy as AnatomyMeshInfo).layer === 'organ')
      expect(meshes, `${id}: one mesh`).toHaveLength(1)
      const keys = new Set((meshes[0]!.userData.anatomy as AnatomyMeshInfo).pieces.map((piece) => piece.id))
      expect(REQUIRED.filter((key) => !keys.has(key)), `${id}: missing organs`).toEqual([])
      expect(keys.has('prostate'), `${id}: prostate`).toBe(skeleton.measures.sex === 'male')
      mannequin.dispose()
    }
  })

  it('weighs what ICRP 89 gives for the body\'s sex and age: each organ\'s drawn volume holds its reference mass at the tissue\'s density', async () => {
    const off: string[] = []
    for (const id of BODIES) {
      const { skeleton, mannequin } = await mannequinAt(id, 'organs')
      applyPose(skeleton, mannequin, REST)
      const { sex, age } = skeleton.measures
      const volumes = new Map<string, number>()
      for (const surface of pieceSurfaces(organMesh(mannequin.root)!)) volumes.set(organName(surface), (volumes.get(organName(surface)) ?? 0) + volumeOf(surface))
      for (const [organ, source] of Object.entries(ANATOMY_ASSET.organs ?? {})) {
        const reference = organMassOf(organ as OrganMassId, sex, age)
        if (!reference) continue
        const expected = reference.volume * (source.drawnVolume / source.sourceVolume)
        const drawn = volumes.get(organ) ?? 0
        // the mass the drawn organ stands for: its drawn volume over the drawn share, at the reference's own density
        const grams = (drawn / expected) * reference.mass
        if (process.env.ANATOMY_PROBE === '1') console.log(`${id} ${organ}: ${grams.toFixed(1)} g, ICRP ${reference.mass.toFixed(1)} g`)
        if (Math.abs(grams / reference.mass - 1) > 0.01) off.push(`${id} ${organ}: ${grams.toFixed(1)} g, ICRP 89 ${reference.mass.toFixed(1)} g`)
      }
      mannequin.dispose()
    }
    expect(off).toEqual([])
  }, 120_000)

  it('a child\'s organs are smaller than a man\'s, and a woman\'s liver and heart smaller than a man\'s, as ICRP 89 has them', async () => {
    const volumeOfOrgan = async (id: string, organ: string): Promise<number> => {
      const { mannequin } = await mannequinAt(id, 'organs')
      mannequin.root.updateMatrixWorld(true)
      const v = pieceSurfaces(organMesh(mannequin.root)!).filter((s) => organName(s) === organ).reduce((sum, s) => sum + volumeOf(s), 0)
      mannequin.dispose()
      return v
    }
    expect(await volumeOfOrgan('child', 'liver')).toBeLessThan(await volumeOfOrgan('average_m', 'liver'))
    expect(await volumeOfOrgan('average_f', 'liver')).toBeLessThan(await volumeOfOrgan('average_m', 'liver'))
    expect(await volumeOfOrgan('average_f', 'heart')).toBeLessThan(await volumeOfOrgan('average_m', 'heart'))
  }, 120_000)

  it('stays inside its cavity: inside the skin, through no bone and into no other organ, in the poses, beyond the tolerance and the ledger', async () => {
    const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger
    const skin = new Map<string, { mm: number; where: string }>()
    const bones = new Map<string, { mm: number; where: string }>()
    const organs = new Map<string, { mm: number; where: string }>()
    const keep = (into: Map<string, { mm: number; where: string }>, key: string, mm: number, where: string): void => {
      if (mm > (into.get(key)?.mm ?? 0)) into.set(key, { mm, where })
    }
    for (const id of BODIES) {
      const { skeleton, mannequin } = await mannequinAt(id, 'organs')
      for (const at of id === 'average_m' ? POSES : POSES.slice(0, 2)) {
        applyPose(skeleton, mannequin, at)
        const where = `${id} ${poseName(at)}`
        // the skin: the organs' outermost points (the bones' own ledger is anatomy-skeleton's)
        const bonesMeshes = anatomyMeshes(mannequin.root).filter((m) => (m.userData.anatomy as AnatomyMeshInfo).layer !== 'organ')
        const parents = bonesMeshes.map((m) => m.parent!)
        bonesMeshes.forEach((m) => m.removeFromParent())
        for (const [key, depth] of outsideSkin(mannequin.root)) keep(skin, organOf.get(key) ?? key, depth * 1000, where)
        bonesMeshes.forEach((m, k) => parents[k]!.add(m))
        mannequin.root.updateMatrixWorld(true)
        const organSurfaces = pieceSurfaces(organMesh(mannequin.root)!)
        const boneSurfaces = bonesMeshes.filter((m) => (m.userData.anatomy as AnatomyMeshInfo).layer === 'bone').flatMap(pieceSurfaces)
        for (const [key, mm] of penetrations(organSurfaces, boneSurfaces, 2, (o, b) => `${organName(o)}|${boneName(b)}`)) keep(bones, key, mm, where)
        for (const [key, mm] of penetrations(organSurfaces, organSurfaces, 2, (a, b) => (organName(a) === organName(b) ? null : `${organName(a)}|${organName(b)}`))) keep(organs, key, mm, where)
        await tick()
      }
      mannequin.dispose()
    }
    // two organs may run into each other as far as BodyParts3D's own do, plus the tolerance: the source's overlap is the source's (the asset carries it), the ledger what the kit adds
    const fromSource = (key: string): number => (ANATOMY_ASSET.organOverlapsMm?.[key] ?? 0) + ledger.toleranceMm
    const sorted = (m: Map<string, { mm: number }>): Record<string, number> =>
      Object.fromEntries([...m].filter(([k, v]) => v.mm > (m === organs ? fromSource(k) : ledger.toleranceMm)).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, Math.ceil(v.mm * 2) / 2]))
    if (process.env.UPDATE_ANATOMY_LEDGER === '1') {
      writeFileSync(LEDGER, `${JSON.stringify({ ...ledger, skin: sorted(skin), bones: sorted(bones), organs: sorted(organs) }, null, 2)}\n`)
      writeFileSync(join(process.cwd(), '../../.omc/anatomy-organ-measured.json'), `${JSON.stringify({ skin: Object.fromEntries(skin), bones: Object.fromEntries(bones), organs: Object.fromEntries(organs) }, null, 2)}\n`)
    }
    const over = (kind: string, measured: Map<string, { mm: number; where: string }>, allowed: Readonly<Record<string, number>>): string[] =>
      [...measured].filter(([key, m]) => m.mm > Math.max(kind === 'organ' ? fromSource(key) : ledger.toleranceMm, allowed[key] ?? 0)).map(([key, m]) => `${kind} ${key}: ${m.mm.toFixed(1)} mm (${m.where})`)
    expect([...over('skin', skin, ledger.skin), ...over('bone', bones, ledger.bones), ...over('organ', organs, ledger.organs)], 'beyond the tolerance and the ledger').toEqual([])
    const stale = (kind: string, measured: Map<string, { mm: number }>, allowed: Readonly<Record<string, number>>): string[] =>
      Object.entries(allowed).filter(([key, mm]) => (measured.get(key)?.mm ?? 0) < Math.max(kind === 'organ' ? fromSource(key) : ledger.toleranceMm, mm - 1)).map(([key, mm]) => `${kind} ${key}: ledger ${mm}, measured ${(measured.get(key)?.mm ?? 0).toFixed(1)}`)
    expect([...stale('skin', skin, ledger.skin), ...stale('bone', bones, ledger.bones), ...stale('organ', organs, ledger.organs)], 'ledger entries larger than needed (UPDATE_ANATOMY_LEDGER=1 lowers them)').toEqual([])
    const keys = [...Object.keys(ledger.skin), ...Object.keys(ledger.bones), ...Object.keys(ledger.organs)]
    for (const key of keys) expect(Object.keys(ledger.why).some((group) => group.split(',').includes(key)), `${key}: the ledger says why`).toBe(true)
  }, 900_000)

  it('moves with the trunk: bent forward, the organs follow the spine, and at rest they stand where the registration placed them', async () => {
    const { skeleton, mannequin } = await mannequinAt('average_m', 'organs')
    const mesh = organMesh(mannequin.root)!
    const position = mesh.geometry.getAttribute('position')
    applyPose(skeleton, mannequin, REST)
    const rest = Float32Array.from(position.array as Float32Array)
    const thoracic = new THREE.Vector3()
    mannequin.nodes.get('thoracic')!.getWorldPosition(thoracic)
    const restThoracic = thoracic.clone()
    applyPose(skeleton, mannequin, { sequence: 'touch_toes', share: 0.5 })
    mannequin.nodes.get('thoracic')!.getWorldPosition(thoracic)
    // the heart's centre goes forward and down with the thorax, by about as much as the thorax's joint
    const info = mesh.userData.anatomy as AnatomyMeshInfo
    const heart = info.pieces.find((piece) => piece.id === 'heart')!
    const centre = (array: ArrayLike<number>): THREE.Vector3 => {
      const c = new THREE.Vector3()
      const seen = new Set<number>()
      for (let k = heart.start; k < heart.start + heart.count; k++) seen.add(mesh.geometry.index!.getX(k))
      for (const v of seen) c.add(new THREE.Vector3(array[v * 3], array[v * 3 + 1], array[v * 3 + 2]))
      return c.multiplyScalar(1 / seen.size)
    }
    const moved = centre(position.array as Float32Array).sub(centre(rest))
    expect(moved.length(), 'the heart moves with the bent trunk (metres)').toBeGreaterThan(0.1)
    expect(moved.y, 'down').toBeLessThan(0)
    expect(thoracic.distanceTo(restThoracic)).toBeGreaterThan(0)
    applyPose(skeleton, mannequin, REST)
    let worst = 0
    for (let k = 0; k < rest.length; k++) worst = Math.max(worst, Math.abs(position.array[k]! - rest[k]!))
    expect(worst, 'metres').toBeLessThan(1e-5)
    mannequin.dispose()
  })

  it('is ready to breathe: the breath lowers the diaphragm\'s dome and the lungs\' bases, and nothing moves at zero', async () => {
    const { skeleton, mannequin } = await mannequinAt('average_m', 'organs')
    const mesh = organMesh(mannequin.root)!
    const position = mesh.geometry.getAttribute('position')
    applyPose(skeleton, mannequin, REST)
    const rest = Float32Array.from(position.array as Float32Array)
    mannequin.setBreath(1)
    applyPose(skeleton, mannequin, REST)
    const info = mesh.userData.anatomy as AnatomyMeshInfo
    const dropOf = (id: string): number => {
      const piece = info.pieces.find((p) => p.id === id)!
      let most = 0
      for (let k = piece.start; k < piece.start + piece.count; k++) {
        const v = mesh.geometry.index!.getX(k)
        most = Math.max(most, rest[v * 3 + 1]! - position.getY(v))
      }
      return most
    }
    expect(dropOf('diaphragm'), 'the floor of a quiet breath in men (Boussuges 2009)').toBeCloseTo(0.01, 3)
    expect(dropOf('lung_right_lower')).toBeGreaterThan(0.005)
    expect(dropOf('liver'), 'the breath moves the diaphragm and the lungs only').toBe(0)
    mannequin.setBreath(0)
    applyPose(skeleton, mannequin, REST)
    let worst = 0
    for (let k = 0; k < rest.length; k++) worst = Math.max(worst, Math.abs(position.array[k]! - rest[k]!))
    expect(worst).toBeLessThan(1e-6)
    mannequin.dispose()
  })

  it('no two faces of the organs fight at the depth the game tells apart (§13), on three bodies at rest and in the walk, beyond the ledger', async () => {
    const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger
    const measured: Record<string, number> = {}
    const where: string[] = []
    for (const id of ['average_m', 'child', 'average_f']) {
      const { skeleton, mannequin } = await mannequinAt(id, 'organs')
      for (const at of [REST, { sequence: 'walk', share: 0.3 }]) {
        applyPose(skeleton, mannequin, at)
        const group = new THREE.Group()
        const source = organMesh(mannequin.root)!.geometry
        for (const piece of (organMesh(mannequin.root)!.userData.anatomy as AnatomyMeshInfo).pieces) {
          const geometry = new THREE.BufferGeometry()
          geometry.setAttribute('position', source.getAttribute('position'))
          geometry.setIndex(Array.from({ length: piece.count }, (_, k) => source.index!.getX(piece.start + k)))
          const copy = new THREE.Mesh(geometry)
          copy.name = piece.id
          group.add(copy)
        }
        const hits = coincidentFacesOf(group, { depth: GAME_DEPTH_PRECISION, minArea: 5e-6, maxHits: 200 })
        const key = `${id} ${poseName(at)}`
        measured[key] = hits.length
        if (hits.length > (ledger.zFighting[key] ?? 0)) where.push(`${key}: ${hits.length} hits, ledger ${ledger.zFighting[key] ?? 0}\n${describeCoincidentFaces(hits, 8)}`)
        await tick()
      }
      mannequin.dispose()
    }
    if (process.env.UPDATE_ANATOMY_LEDGER === '1') {
      const current = JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger
      const zFighting = Object.fromEntries(Object.entries(current.zFighting).map(([at, n]) => [at, Math.min(n, measured[at] ?? 0)]).filter(([, n]) => (n as number) > 0))
      writeFileSync(LEDGER, `${JSON.stringify({ ...current, zFighting }, null, 2)}\n`)
    }
    expect(where, 'flush faces beyond the ledger').toEqual([])
  }, 300_000)

  it('dispose frees the organs\' geometry with the bones\'', async () => {
    const { mannequin } = await mannequinAt('child', 'organs')
    const geometries = anatomyMeshes(mannequin.root).map((mesh) => mesh.geometry)
    let freed = 0
    for (const geometry of geometries) geometry.addEventListener('dispose', () => freed++)
    expect(organMesh(mannequin.root)).toBeDefined()
    mannequin.dispose()
    expect(freed).toBe(geometries.length)
  })

  it('the organs come from BodyParts3D under CC BY 4.0, 3.0 where 4.0 has no closed surface of them', () => {
    const fromThree = ANATOMY_ASSET.pieces.filter((piece) => piece.layer === 'organ' && piece.file.startsWith('FMA')).map((piece) => piece.id)
    expect(fromThree.sort()).toEqual(['heart', 'ileum', 'jejunum', 'liver', 'lung_left_lower', 'lung_left_upper', 'lung_right_lower', 'lung_right_middle', 'lung_right_upper'])
    expect(skeletonOf('average_m').measures.sex).toBe('male')
  })
})
