import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { coincidentFacesOf, describeCoincidentFaces, GAME_DEPTH_PRECISION } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { ANATOMY_CREDITS } from '../src/mannequin'
import type { AnatomyMeshInfo } from '../src/mannequin'
import { ANATOMY_ASSET } from '../src/mannequin/anatomy/asset.generated'
import { anatomyMeshes, applyPose, drawnPieces, mannequinAt, outsideSkin, poseName, REST, sequencePoses } from './helpers/anatomy'
import type { DrawnPiece, PoseAt } from './helpers/anatomy'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * The muscle level (spec 027, niveis-musculos-orgaos.md): the muscles of BodyParts3D (DBCLS, CC BY 4.0; 4.0's is-a set and, for the four 4.0 does not have, 3.0's) over the
 * bones, registered on each body with the limbs thickened by its muscle (sex, age, muscularity) and skinned to the joints each muscle crosses. What it must hold on every body of
 * the grid: the muscles are there, they stay inside the skin in the demo poses (to a tolerance and a ledger that only goes down), they stay on their own bones as the joints move
 * (they bend, they do not float), they do not tear, their faces do not fight, and the level frees what it built.
 */

const LEDGER = join(process.cwd(), 'tests/fixtures/anatomy-muscle-ledger.json')
type Ledger = { readonly toleranceMm: number; readonly why: Readonly<Record<string, string>>; readonly pieces: Readonly<Record<string, number>> }

/** Muscles every body must show, both sides: the ones a reader names first in each region. */
const REQUIRED = [
  'deltoid_acromial', 'biceps_long', 'triceps_lateral', 'brachioradialis', 'flexor_carpi_ulnaris_humeral', 'extensor_digitorum',
  'pectoralis_major_sternocostal', 'serratus_anterior', 'trapezius_descending', 'latissimus_dorsi', 'sternocleidomastoid', 'masseter_superficial', 'temporalis',
  'rectus_abdominis', 'external_oblique', 'gluteus_maximus', 'rectus_femoris', 'vastus_lateralis', 'biceps_femoris_long', 'gastrocnemius_medial', 'soleus', 'tibialis_anterior',
].flatMap((id) => [`${id}L`, `${id}R`])

const muscleMesh = (root: THREE.Object3D): THREE.Mesh | undefined => anatomyMeshes(root).find((mesh) => (mesh.userData.anatomy as AnatomyMeshInfo).layer === 'muscle')
const musclePieces = (root: THREE.Object3D): DrawnPiece[] => drawnPieces(root).filter((piece) => (piece.mesh.userData.anatomy as AnatomyMeshInfo).layer === 'muscle')
/** A muscle vertex this near a bone of its chain at rest is on it (an origin or an insertion), and must stay within ATTACHED_MOVE_MM of that bone point in every pose. */
const ATTACHED = 0.003
const ATTACHED_MOVE_MM = 15
const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('anatomy: the muscle level', () => {
  it('builds the muscles only when a level shows them, over the bones, and hides them on the other levels', async () => {
    const { mannequin } = await mannequinAt('average_m', 'skeleton')
    expect(muscleMesh(mannequin.root), 'the skeleton level builds no muscle').toBeUndefined()
    mannequin.setLevel('muscles')
    await mannequin.levelReady()
    const mesh = muscleMesh(mannequin.root)!
    expect(mesh.visible).toBe(true)
    expect(anatomyMeshes(mannequin.root).filter((m) => m !== mesh).every((m) => m.visible), 'the bones show under the muscles').toBe(true)
    mannequin.setLevel('skeleton')
    expect(mesh.visible).toBe(false)
    mannequin.setLevel('skin')
    expect(anatomyMeshes(mannequin.root).every((m) => !m.visible)).toBe(true)
    mannequin.dispose()
  })

  // one test per body (the four in one test held the worker near the 60 s vitest gives its own RPC on CI)
  it.each(['child', 'average_f', 'strong_m', 'elder_f'])('shows the real muscles of every region, both sides, on the bodies of the grid: %s', async (id) => {
    const all = ANATOMY_ASSET.pieces.filter((piece) => piece.layer === 'muscle').reduce((n, piece) => n + (piece.sided ? 2 : 1), 0)
    const { mannequin } = await mannequinAt(id, 'muscles')
    const keys = new Set(musclePieces(mannequin.root).map((piece) => piece.key))
    expect(REQUIRED.filter((key) => !keys.has(key)), `${id}: missing muscles`).toEqual([])
    expect(keys.size, `${id}: muscles`).toBe(all)
    mannequin.dispose()
  })

  // one test per comparison (both in one test held the worker near the 60 s vitest gives its own RPC on CI)
  it.each([
    ['strong_m', 'weak_m'],
    ['average_m', 'elder_m'],
  ])('a strong body\'s limb muscles stand thicker about the same bones than a weak one\'s, and an old body\'s thinner than a young one\'s: %s over %s', async (thicker, thinner) => {
    /** The mean distance of the left arm's and thigh's muscles from the line of their bone, at rest. */
    const girthOf = async (id: string): Promise<number> => {
      const { mannequin } = await mannequinAt(id, 'muscles')
      mannequin.root.updateMatrixWorld(true)
      const spans = { biceps_long: ['shoulderL', 'elbowL'], triceps_lateral: ['shoulderL', 'elbowL'], vastus_lateralis: ['hipL', 'kneeL'], vastus_medialis: ['hipL', 'kneeL'] } as const
      const a = new THREE.Vector3()
      const b = new THREE.Vector3()
      const p = new THREE.Vector3()
      let sum = 0
      let n = 0
      for (const piece of musclePieces(mannequin.root)) {
        const span = spans[piece.id as keyof typeof spans]
        if (!span || !piece.key.endsWith('L')) continue
        mannequin.nodes.get(span[0])!.getWorldPosition(a)
        mannequin.nodes.get(span[1])!.getWorldPosition(b)
        const axis = b.clone().sub(a).normalize()
        const position = piece.mesh.geometry.getAttribute('position')
        for (const v of piece.vertices) {
          p.fromBufferAttribute(position, v).applyMatrix4(piece.mesh.matrixWorld).sub(a)
          sum += p.clone().sub(axis.clone().multiplyScalar(p.dot(axis))).length()
          n++
        }
      }
      mannequin.dispose()
      return sum / n
    }
    expect(await girthOf(thicker)).toBeGreaterThan(await girthOf(thinner))
  }, 120_000)

  it('stays inside the skin in the demo poses on every body of the grid, to the declared tolerance and the ledger', async () => {
    const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger
    const runs: [string, readonly PoseAt[]][] = GRID_ROW.map((body): [string, readonly PoseAt[]] =>
      body.id === 'average_m' ? [body.id, [REST, ...sequencePoses(1)]] : [body.id, [REST, { sequence: 'walk', share: 0.3 }, { sequence: 'elbows', share: 0.5 }]],
    )
    const measured = new Map<string, { mm: number; where: string }>()
    for (const [id, poses] of runs) {
      const { skeleton, mannequin } = await mannequinAt(id, 'muscles')
      // the bones have their own ledger (anatomy-skeleton.test.ts): here only the muscles are read
      for (const mesh of anatomyMeshes(mannequin.root)) if ((mesh.userData.anatomy as AnatomyMeshInfo).layer !== 'muscle') mesh.removeFromParent()
      for (const at of poses) {
        applyPose(skeleton, mannequin, at)
        await tick()
        for (const [key, depth] of outsideSkin(mannequin.root)) {
          const piece = key.replace(/[LR]$/, '')
          const mm = depth * 1000
          if (mm > (measured.get(piece)?.mm ?? 0)) measured.set(piece, { mm, where: `${id} ${poseName(at)}` })
        }
      }
      mannequin.dispose()
    }
    if (process.env.UPDATE_ANATOMY_LEDGER === '1') {
      const pieces = Object.fromEntries([...measured].filter(([, m]) => m.mm > ledger.toleranceMm).sort(([a], [b]) => a.localeCompare(b)).map(([piece, m]) => [piece, Math.ceil(m.mm * 2) / 2]))
      writeFileSync(LEDGER, `${JSON.stringify({ ...ledger, pieces }, null, 2)}\n`)
      writeFileSync(join(process.cwd(), '../../.omc/anatomy-muscle-outside.json'), `${JSON.stringify(Object.fromEntries(measured), null, 2)}\n`)
    }
    const over = [...measured].filter(([piece, m]) => m.mm > Math.max(ledger.toleranceMm, ledger.pieces[piece] ?? 0)).map(([piece, m]) => `${piece}: ${m.mm.toFixed(1)} mm (${m.where})`)
    expect(over, 'muscles outside the skin beyond the tolerance and the ledger').toEqual([])
    const stale = Object.entries(ledger.pieces).filter(([piece, mm]) => (measured.get(piece)?.mm ?? 0) < Math.max(ledger.toleranceMm, mm - 1)).map(([piece, mm]) => `${piece}: ledger ${mm} mm, measured ${(measured.get(piece)?.mm ?? 0).toFixed(1)} mm`)
    expect(stale, 'ledger entries larger than needed (UPDATE_ANATOMY_LEDGER=1 lowers them)').toEqual([])
    for (const piece of Object.keys(ledger.pieces)) expect(Object.keys(ledger.why).some((group) => group.split(',').includes(piece)), `${piece}: the ledger says why`).toBe(true)
  }, 600_000)

  it('at rest the skinned muscles stand where the registration placed them', async () => {
    const { skeleton, mannequin } = await mannequinAt('average_f', 'muscles')
    const mesh = muscleMesh(mannequin.root)!
    const position = mesh.geometry.getAttribute('position')
    const rest = Float32Array.from(position.array as Float32Array)
    applyPose(skeleton, mannequin, { sequence: 'walk', share: 0.3 })
    applyPose(skeleton, mannequin, REST)
    let worst = 0
    for (let k = 0; k < rest.length; k++) worst = Math.max(worst, Math.abs(position.array[k]! - rest[k]!))
    expect(worst, 'metres').toBeLessThan(1e-5)
    mannequin.dispose()
  })

  it('each muscle stays on its own bones as the joints move: it bends with them and does not float', async () => {
    const { skeleton, mannequin } = await mannequinAt('average_m', 'muscles')
    const bones = drawnPieces(mannequin.root).filter((piece) => (piece.mesh.userData.anatomy as AnatomyMeshInfo).layer === 'bone')
    const groupOf = new Map(ANATOMY_ASSET.pieces.map((piece) => [piece.id, piece.group]))
    const muscles = musclePieces(mannequin.root)
    const p = new THREE.Vector3()
    /** Each muscle's vertices (a sample) with, for each, the bone vertex of its chain's groups nearest at rest: as the joints move, the two must keep their distance. */
    type Tie = { readonly key: string; readonly muscle: DrawnPiece; readonly bone: DrawnPiece[]; readonly pairs: [number, number, number, number][]; readonly attached: [number, number, number, number][] }
    const world = (piece: DrawnPiece, v: number, out: THREE.Vector3): THREE.Vector3 => out.fromBufferAttribute(piece.mesh.geometry.getAttribute('position'), v).applyMatrix4(piece.mesh.matrixWorld)
    applyPose(skeleton, mannequin, REST)
    const q = new THREE.Vector3()
    const ties: Tie[] = muscles.map((muscle) => {
      const source = ANATOMY_ASSET.pieces.find((piece) => piece.id === muscle.id)!
      const groups = new Set([source.group, ...(source.chain ?? []).map((link) => link.group)])
      const side = muscle.key.slice(-1)
      const own = bones.filter((bone) => groups.has(groupOf.get(bone.id)!) && (!/[LR]$/.test(bone.key) || bone.key.endsWith(side) || !source.sided))
      const pairs: [number, number, number, number][] = []
      const attached: [number, number, number, number][] = []
      const step = Math.max(1, Math.floor(muscle.vertices.length / 40))
      // every vertex is looked at for its attachments, a sample of them for the mean
      for (let k = 0; k < muscle.vertices.length; k++) {
        world(muscle, muscle.vertices[k]!, p)
        let best = Infinity
        let pick: [number, number] = [0, 0]
        own.forEach((bone, b) => {
          for (const v of bone.vertices) {
            const d = world(bone, v, q).distanceToSquared(p)
            if (d < best) {
              best = d
              pick = [b, v]
            }
          }
        })
        const pair: [number, number, number, number] = [muscle.vertices[k]!, pick[0], pick[1], Math.sqrt(best)]
        if (k % step === 0) pairs.push(pair)
        if (pair[3] < ATTACHED) attached.push(pair)
      }
      return { key: muscle.key, muscle, bone: own, pairs, attached }
    })
    const off: string[] = []
    let worst = 0
    for (const at of [{ sequence: 'elbows', share: 0.5 }, { sequence: 'walk', share: 0.3 }, { sequence: 'legs', share: 0.5 }, { sequence: 'arms', share: 0.5 }, { sequence: 'blink_jaw', share: 0.5 }]) {
      applyPose(skeleton, mannequin, at)
      for (const tie of ties) {
        let sum = 0
        for (const [v, b, w, rest] of tie.pairs) sum += Math.abs(world(tie.muscle, v, p).distanceTo(world(tie.bone[b]!, w, q)) - rest)
        // a vertex on its bone at rest (an origin or an insertion) stays on it, point by point: the mean would hide the olecranon turning with the radius
        let attached = 0
        for (const [v, b, w, rest] of tie.attached) attached = Math.max(attached, Math.abs(world(tie.muscle, v, p).distanceTo(world(tie.bone[b]!, w, q)) - rest))
        const mean = (sum / tie.pairs.length) * 1000
        if (attached * 1000 > ATTACHED_MOVE_MM) off.push(`${tie.key} ${poseName(at)}: a point attached to its bone moved ${(attached * 1000).toFixed(1)} mm off it`)
        if (process.env.ANATOMY_PROBE === '1') console.log(`${tie.key} ${poseName(at)} attached ${(attached * 1000).toFixed(1)}`)
        worst = Math.max(worst, mean)
        // a muscle on the wrong joint drifts by centimetres off its bone (measured: the adductor magnus skinned along its axis, its ischial origin with the femur, 5 cm in
        // the walk; the forearm's flexors on the humerus alone would leave the radius by some 10 cm as the elbow bends); a small muscle across the bend (the anconeus) moves
        // up to 15 mm against its bones' nearest points as linear blending folds it
        if (mean > 20) off.push(`${tie.key} ${poseName(at)}: ${mean.toFixed(1)} mm off its bones`)
      }
      await tick()
    }
    expect(off).toEqual([])
    expect(worst).toBeGreaterThan(0)
    mannequin.dispose()
  }, 300_000)

  it('no muscle tears as the joints move: no edge stretches past eight times its rest length, and few past twice', async () => {
    // a vertex skinned to the wrong bone flies off with it and stretches its edges by ten times and more (measured: 35 times, the external oblique bending with the wrong
    // level of the spine); linear blending about a joint bent far stretches a few edges of the
    // muscles that cross it (the teres major and the long head of the triceps with the arm raised: the kit's shoulder raises the arm without turning the scapula up with it) and
    // folds the crease (shrinking, which is not a tear)
    const { skeleton, mannequin } = await mannequinAt('strong_m', 'muscles')
    const mesh = muscleMesh(mannequin.root)!
    const info = mesh.userData.anatomy as AnatomyMeshInfo
    const index = mesh.geometry.index!
    const position = mesh.geometry.getAttribute('position')
    const length = (a: number, b: number): number => Math.sqrt((position.getX(a) - position.getX(b)) ** 2 + (position.getY(a) - position.getY(b)) ** 2 + (position.getZ(a) - position.getZ(b)) ** 2)
    const next = (k: number): number => k - (k % 3) + ((k + 1) % 3)
    applyPose(skeleton, mannequin, REST)
    const rest = Float64Array.from({ length: index.count }, (_, k) => length(index.getX(k), index.getX(next(k))))
    const torn: string[] = []
    for (const at of sequencePoses(1)) {
      applyPose(skeleton, mannequin, at)
      for (const piece of info.pieces) {
        let worst = 0
        let over = 0
        for (let k = piece.start; k < piece.start + piece.count; k++) {
          const ratio = length(index.getX(k), index.getX(next(k))) / Math.max(rest[k]!, 1e-4)
          worst = Math.max(worst, ratio)
          if (ratio > 2) over++
        }
        if (worst > 8 || over / piece.count > 0.2) torn.push(`${piece.id}${piece.side ?? ''} ${poseName(at)}: an edge ${worst.toFixed(1)} times its rest length, ${((100 * over) / piece.count).toFixed(0)} % past twice`)
      }
    }
    expect(torn).toEqual([])
    mannequin.dispose()
  }, 120_000)

  it('no two faces of the muscles fight at the depth the game tells apart (§13), on three bodies at rest and in the walk, beyond the ledger that only goes down', async () => {
    const ledger = (JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger & { readonly zFighting: { readonly why: string; readonly hits: Readonly<Record<string, number>> } }).zFighting
    const measured: Record<string, number> = {}
    const where: string[] = []
    for (const id of ['average_m', 'child', 'full_f']) {
      const { skeleton, mannequin } = await mannequinAt(id, 'muscles')
      for (const at of [REST, { sequence: 'walk', share: 0.3 }]) {
        applyPose(skeleton, mannequin, at)
        const group = new THREE.Group()
        const source = muscleMesh(mannequin.root)!.geometry
        for (const piece of (muscleMesh(mannequin.root)!.userData.anatomy as AnatomyMeshInfo).pieces) {
          const geometry = new THREE.BufferGeometry()
          geometry.setAttribute('position', source.getAttribute('position'))
          geometry.setIndex(Array.from({ length: piece.count }, (_, k) => source.index!.getX(piece.start + k)))
          const copy = new THREE.Mesh(geometry)
          copy.name = `${piece.id}${piece.side ?? ''}`
          group.add(copy)
        }
        const hits = coincidentFacesOf(group, { depth: GAME_DEPTH_PRECISION, minArea: 5e-6, maxHits: 200 })
        measured[`${id} ${poseName(at)}`] = hits.length
        if (hits.length > (ledger.hits[`${id} ${poseName(at)}`] ?? 0)) where.push(`${id} ${poseName(at)}: ${hits.length} hits, ledger ${ledger.hits[`${id} ${poseName(at)}`] ?? 0}\n${describeCoincidentFaces(hits, 6)}`)
        await tick()
      }
      mannequin.dispose()
    }
    if (process.env.UPDATE_ANATOMY_LEDGER === '1') {
      const current = JSON.parse(readFileSync(LEDGER, 'utf8')) as Record<string, unknown>
      // the ledger only goes down: a count is lowered to the measure, never raised, and no new pose comes in (ANATOMY_LEDGER_SEED=1 only for the first recording)
      const seed = process.env.ANATOMY_LEDGER_SEED === '1'
      const hits = seed ? Object.fromEntries(Object.entries(measured).filter(([, n]) => n > 0)) : Object.fromEntries(Object.entries(ledger.hits).map(([at, n]) => [at, Math.min(n, measured[at] ?? 0)]).filter(([, n]) => (n as number) > 0))
      writeFileSync(LEDGER, `${JSON.stringify({ ...current, zFighting: { ...ledger, hits } }, null, 2)}\n`)
    }
    expect(where, 'flush faces beyond the ledger').toEqual([])
    const stale = Object.entries(ledger.hits).filter(([at, n]) => (measured[at] ?? 0) < n).map(([at, n]) => `${at}: ledger ${n}, measured ${measured[at] ?? 0}`)
    expect(stale, 'the ledger only goes down: lower it (UPDATE_ANATOMY_LEDGER=1)').toEqual([])
  }, 300_000)

  it('dispose frees the muscles\' geometry with the bones\'', async () => {
    const { mannequin } = await mannequinAt('child', 'muscles')
    const geometries = anatomyMeshes(mannequin.root).map((mesh) => mesh.geometry)
    let freed = 0
    for (const geometry of geometries) geometry.addEventListener('dispose', () => freed++)
    expect(muscleMesh(mannequin.root)).toBeDefined()
    mannequin.dispose()
    expect(freed).toBe(geometries.length)
  })

  it('credits BodyParts3D 3.0 for the muscles 4.0 does not have, under the same CC BY 4.0', () => {
    const fromThree = ANATOMY_ASSET.pieces.filter((piece) => piece.layer === 'muscle' && piece.file.startsWith('FMA')).map((piece) => piece.id)
    expect(fromThree.sort()).toEqual(['latissimus_dorsi', 'masseter_deep', 'masseter_superficial', 'rectus_abdominis', 'temporalis'])
    expect(ANATOMY_ASSET.source.release).toMatch(/3\.0/)
    const credits = readFileSync(join(process.cwd(), 'CREDITS.md'), 'utf8')
    expect(credits).toContain(ANATOMY_CREDITS.attribution)
    expect(credits).toMatch(/BodyParts3D 3\.0/)
  })
})
