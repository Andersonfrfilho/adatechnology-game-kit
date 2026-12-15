import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { coincidentFacesOf, describeCoincidentFaces, GAME_DEPTH_PRECISION } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { ANATOMY_CREDITS, BODY_LEVELS } from '../src/mannequin'
import type { AnatomyMeshInfo } from '../src/mannequin'
import { ANATOMY_ASSET } from '../src/mannequin/anatomy/asset.generated'
import { anatomyMeshes, applyPose, depthTo, drawnPieces, isInside, mannequinAt, outsideSkin, poseName, REST, sequencePoses, surfaceOf } from './helpers/anatomy'
import type { DrawnPiece, PoseAt } from './helpers/anatomy'

/**
 * The skeleton level (spec 027, niveis-musculos-orgaos.md): the bones of BodyParts3D (DBCLS, CC BY 4.0), registered on each body by its joints and measures
 * (src/mannequin/anatomy/register.ts), each hanging from the node of its joint. What it must hold on every body: the real bones are there (not a stick figure), they stay inside the skin
 * in every pose of the demo sequences (to a declared tolerance, and the pieces the kit's own drawing cannot hold yet in a ledger that only goes down), they follow their joints, the
 * two legs' and the arms' and trunk's bones do not pass through each other, no two faces fight, and the credit the licence asks for is carried.
 */

const LEDGER = join(process.cwd(), 'tests/fixtures/anatomy-skin-ledger.json')
type Ledger = {
  readonly toleranceMm: number
  readonly why: Readonly<Record<string, string>>
  readonly pieces: Readonly<Record<string, number>>
  readonly ulnaCarpusGapMm: { readonly max: number; readonly why: string }
}

/** Pieces every skeleton must have (both sides where sided): the bones of each region the spec lists. */
const REQUIRED = [
  'frontal', 'parietalL', 'parietalR', 'occipital', 'temporalL', 'sphenoid', 'maxillaL', 'zygomaticL', 'nasalL', 'mandible',
  'atlas', 'axis', 'c7', 't1', 't12', 'l1', 'l5', 'disc_l5', 'sacrum',
  ...Array.from({ length: 12 }, (_, k) => [`rib${k + 1}L`, `rib${k + 1}R`]).flat(), 'manubrium', 'sternum_body', 'xiphoid', 'costal_cartilage1L',
  'clavicleL', 'clavicleR', 'scapulaL', 'scapulaR', 'hip_boneL', 'hip_boneR',
  'humerusL', 'ulnaL', 'radiusL', 'scaphoidL', 'metacarpal_firstL', 'index_distalL', 'little_proximalR',
  'femurL', 'femurR', 'patellaL', 'tibiaL', 'fibulaL', 'talusL', 'calcaneusL', 'metatarsal_firstL', 'toe_big_distalR',
]

describe('anatomy: the skeleton level', () => {
  it('the levels go from the skin to the bones, and nothing of the anatomy is built before a level shows it', async () => {
    expect(BODY_LEVELS.map((level) => level.id)).toEqual(['skin', 'skin_translucent', 'muscles', 'organs', 'skeleton'])
    const { mannequin } = await mannequinAt('average_m', 'skin')
    expect(anatomyMeshes(mannequin.root), 'the skin level builds no bone').toHaveLength(0)
    mannequin.setLevel('skeleton')
    await mannequin.levelReady()
    const meshes = anatomyMeshes(mannequin.root)
    expect(meshes.length).toBeGreaterThan(20)
    for (const mesh of meshes) {
      const info = mesh.userData.anatomy as AnatomyMeshInfo
      expect(mesh.visible).toBe(true)
      // under its joint's node; the radius under a pivot of the elbow's, which turns it about its own axis as the forearm pronates
      const node = mannequin.nodes.get(info.joint)
      expect(mesh.parent === node || mesh.parent?.parent === node, mesh.name).toBe(true)
    }
    mannequin.setLevel('skin')
    expect(meshes.every((mesh) => !mesh.visible)).toBe(true)
    mannequin.dispose()
  })

  it('shows the real bones: skull, vertebrae, ribs and sternum, girdles, every long bone, the hands and the feet', async () => {
    for (const id of ['child', 'average_f', 'full_m']) {
      const { mannequin } = await mannequinAt(id, 'skeleton')
      const keys = new Set(drawnPieces(mannequin.root).map((piece) => piece.key))
      expect(REQUIRED.filter((key) => !keys.has(key)), `${id}: missing pieces`).toEqual([])
      expect(keys.size, `${id}: pieces`).toBe(ANATOMY_ASSET.pieces.reduce((n, piece) => n + (piece.layer === 'muscle' || piece.layer === 'organ' ? 0 : piece.sided ? 2 : 1), 0))
      mannequin.dispose()
    }
  })

  it('stays inside the skin in every pose of the demo sequences, to the declared tolerance and the ledger', async () => {
    const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger
    const runs: [string, readonly PoseAt[]][] = [
      ['average_m', [REST, ...sequencePoses(2)]],
      ['child', [REST, ...sequencePoses(1)]],
      ...['thin_m', 'average_f', 'full_m', 'full_f', 'strong_m', 'elder_f'].map((id): [string, readonly PoseAt[]] => [id, [REST, { sequence: 'walk', share: 0.3 }]]),
    ]
    const measured = new Map<string, { mm: number; where: string }>()
    for (const [id, poses] of runs) {
      const { skeleton, mannequin } = await mannequinAt(id, 'skeleton')
      for (const at of poses) {
        applyPose(skeleton, mannequin, at)
        await new Promise((resolve) => setImmediate(resolve)) // a long measure must not starve the test runner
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
    }
    const over = [...measured].filter(([piece, m]) => m.mm > Math.max(ledger.toleranceMm, ledger.pieces[piece] ?? 0)).map(([piece, m]) => `${piece}: ${m.mm.toFixed(1)} mm (${m.where})`)
    expect(over, 'pieces outside the skin beyond the tolerance and the ledger').toEqual([])
    // the ledger only goes down: an entry the drawing no longer needs is taken out
    const stale = Object.entries(ledger.pieces).filter(([piece, mm]) => (measured.get(piece)?.mm ?? 0) < Math.max(ledger.toleranceMm, mm - 1)).map(([piece, mm]) => `${piece}: ledger ${mm} mm, measured ${(measured.get(piece)?.mm ?? 0).toFixed(1)} mm`)
    expect(stale, 'ledger entries larger than needed (UPDATE_ANATOMY_LEDGER=1 lowers them)').toEqual([])
    for (const piece of Object.keys(ledger.pieces)) expect(Object.keys(ledger.why).some((group) => group.split(',').includes(piece)), `${piece}: the ledger says why`).toBe(true)
  }, 300_000)

  it('each long bone follows its joints: it spans them and stays on the line between them, in every pose', async () => {
    const SPANS: Readonly<Record<string, readonly [string, string]>> = {
      humerus: ['shoulder', 'elbow'], ulna: ['elbow', 'wrist'], radius: ['elbow', 'wrist'], femur: ['hip', 'knee'], tibia: ['knee', 'ankle'], fibula: ['knee', 'ankle'],
    }
    const { skeleton, mannequin } = await mannequinAt('average_f', 'skeleton')
    const pieces = drawnPieces(mannequin.root).filter((piece) => SPANS[piece.id])
    expect(pieces).toHaveLength(12)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const p = new THREE.Vector3()
    const centroid = new THREE.Vector3()
    const off: string[] = []
    for (const at of [REST, ...sequencePoses(3)]) {
      applyPose(skeleton, mannequin, at)
      for (const piece of pieces) {
        const side = piece.key.slice(-1)
        const [from, to] = SPANS[piece.id]!
        mannequin.nodes.get(`${from}${side}`)!.getWorldPosition(a)
        mannequin.nodes.get(`${to}${side}`)!.getWorldPosition(b)
        const axis = b.clone().sub(a)
        const length = axis.length()
        axis.divideScalar(length)
        const position = piece.mesh.geometry.getAttribute('position')
        let lo = Infinity
        let hi = -Infinity
        centroid.set(0, 0, 0)
        for (const v of piece.vertices) {
          p.fromBufferAttribute(position, v).applyMatrix4(piece.mesh.matrixWorld)
          centroid.add(p)
          const share = p.sub(a).dot(axis) / length
          lo = Math.min(lo, share)
          hi = Math.max(hi, share)
        }
        centroid.divideScalar(piece.vertices.length).sub(a)
        const fromLine = centroid.clone().sub(axis.clone().multiplyScalar(centroid.dot(axis))).length()
        // the shaft runs from the proximal joint to the distal one (a bone end may stand past its joint centre, never short of it by more than a tenth of the length)
        if (lo > 0.1 || hi < 0.9 || fromLine > 0.03) off.push(`${piece.key} ${poseName(at)}: from ${lo.toFixed(2)} to ${hi.toFixed(2)} of ${from}-${to}, ${(fromLine * 1000).toFixed(0)} mm off the line`)
      }
    }
    expect(off).toEqual([])
    mannequin.dispose()
  }, 120_000)

  it('the bones of the two legs, of the arms and the trunk, and of the turning forearm do not pass through each other in any pose', async () => {
    /** Deeper than this inside another bone is a crossing (the bones of a joint touch through their cartilage; the decimated surfaces are within a millimetre or two). */
    const CROSSING = 0.004
    const LEG = /^(hip_bone|femur|patella|tibia|fibula|talus|calcaneus|navicular|cuboid|.*cuneiform|metatarsal_.*|toe_.*)$/
    const ARM = /^(humerus|ulna|radius|scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate|metacarpal_.*|thumb_.*|index_.*|middle_.*|ring_.*|little_.*)$/
    const CARPUS = /^(scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$/
    const TRUNK = /^(rib\d+|sternum_body|manubrium|xiphoid|hip_bone|sacrum|[tl]\d+)$/
    const { skeleton, mannequin } = await mannequinAt('average_m', 'skeleton')
    const pieces = drawnPieces(mannequin.root)
    const pairs: [DrawnPiece, DrawnPiece][] = []
    for (const p of pieces)
      for (const q of pieces) {
        const legs = LEG.test(p.id) && LEG.test(q.id) && p.key.endsWith('L') && q.key.endsWith('R') && p.id !== 'hip_bone'
        const armTrunk = ARM.test(p.id) && TRUNK.test(q.id)
        // the forearm turning: the radius over the ulna, and the carpus (which the radius carries) against both
        const sameSide = p.key.slice(-1) === q.key.slice(-1)
        const forearm = sameSide && ((p.id === 'radius' && q.id === 'ulna') || (CARPUS.test(p.id) && (q.id === 'radius' || q.id === 'ulna')))
        if (legs || armTrunk || forearm) pairs.push([p, q])
      }
    const crossings = new Map<string, string>()
    const point = new THREE.Vector3()
    let tested = 0
    // every demo sequence, and the forearm through its whole range (elbows: pronation to supination)
    const elbows = Array.from({ length: 9 }, (_, k) => ({ sequence: 'elbows', share: k / 8 }))
    for (const at of [REST, ...sequencePoses(3), ...elbows]) {
      applyPose(skeleton, mannequin, at)
      await new Promise((resolve) => setImmediate(resolve))
      const boxes = new Map(pieces.map((piece) => [piece, new THREE.Box3().setFromBufferAttribute(piece.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(piece.mesh.matrixWorld)]))
      for (const [p, q] of pairs) {
        if (!boxes.get(p)!.intersectsBox(boxes.get(q)!) || crossings.has(`${p.key}|${q.key}`)) continue
        tested++
        const surface = surfaceOf(q.key, [pieceMesh(q)])
        const position = p.mesh.geometry.getAttribute('position')
        for (const v of p.vertices) {
          point.fromBufferAttribute(position, v).applyMatrix4(p.mesh.matrixWorld)
          if (!isInside(surface, point)) continue
          const depth = depthTo([surface], point)
          if (depth > CROSSING) crossings.set(`${p.key}|${q.key}`, `${poseName(at)} ${(depth * 1000).toFixed(1)} mm`)
        }
      }
    }
    // the poses bring them close: the hands to the trunk (touch_toes, arm_behind_head, trunk_twist), the feet together (legs, side_split)
    expect(tested, 'pairs of bones close enough to be tested').toBeGreaterThan(50)
    expect([...crossings].map(([pair, where]) => `${pair}: ${where}`)).toEqual([])
    mannequin.dispose()
  }, 180_000)

  it('the carpus stays at the ulnar head through the forearm\'s turn, to the ledger (the kit\'s twist axis is the debt)', async () => {
    const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger
    const { skeleton, mannequin } = await mannequinAt('average_m', 'skeleton')
    const pieces = drawnPieces(mannequin.root)
    const worldOf = (key: string): THREE.Vector3[] => {
      const piece = pieces.find((p) => p.key === key)!
      const position = piece.mesh.geometry.getAttribute('position')
      return piece.vertices.map((v) => new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(piece.mesh.matrixWorld))
    }
    const gapOf = (a: readonly THREE.Vector3[], b: readonly THREE.Vector3[]): number => Math.min(...a.map((p) => Math.min(...b.map((q) => p.distanceTo(q)))))
    let worst = 0
    for (const at of [REST, ...Array.from({ length: 9 }, (_, k) => ({ sequence: 'elbows', share: k / 8 }))]) {
      applyPose(skeleton, mannequin, at)
      const gap = gapOf(worldOf('ulnaL'), worldOf('lunateL')) * 1000
      if (at === REST) expect(gap, 'the lunate at the ulnar head with the forearm neutral (mm)').toBeLessThan(5)
      worst = Math.max(worst, gap)
    }
    expect(worst, 'the widest gap between the ulnar head and the lunate as the forearm turns (mm)').toBeLessThanOrEqual(ledger.ulnaCarpusGapMm.max)
    expect(worst, 'the ledger only goes down: lower it').toBeGreaterThan(ledger.ulnaCarpusGapMm.max - 2)
    mannequin.dispose()
  }, 120_000)

  it('no two faces of the bones and cartilages fight at the depth the game tells apart (§13), on three bodies at rest and with the forearm turned', async () => {
    for (const id of ['average_m', 'child', 'full_f']) {
      const { skeleton, mannequin } = await mannequinAt(id, 'skeleton')
      for (const at of [REST, { sequence: 'elbows', share: 0.3 }, { sequence: 'elbows', share: 0.8 }]) {
        applyPose(skeleton, mannequin, at)
        // one mesh per piece, so a hit names the bones (the drawn meshes merge the pieces of a joint)
        const group = new THREE.Group()
        for (const piece of drawnPieces(mannequin.root)) {
          const copy = pieceMesh(piece)
          copy.name = piece.key
          piece.mesh.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
          group.add(copy)
        }
        // overlaps under 5 mm² are left: BodyParts3D's skull bones meet at the sutures (the temporal's squama over the parietal) by a few square millimetres, a pixel or two at
        // the bench's distance; anything the size of a face of a piece is a hit
        const hits = coincidentFacesOf(group, { depth: GAME_DEPTH_PRECISION, minArea: 5e-6, maxHits: 20 })
        expect(hits.length, `${id} ${poseName(at)}: ${describeCoincidentFaces(hits, 6)}`).toBe(0)
        await new Promise((resolve) => setImmediate(resolve))
      }
      mannequin.dispose()
    }
  }, 300_000)

  it('dispose frees every geometry of the level', async () => {
    const { mannequin } = await mannequinAt('child', 'skeleton')
    const geometries = anatomyMeshes(mannequin.root).map((mesh) => mesh.geometry)
    let freed = 0
    for (const geometry of geometries) geometry.addEventListener('dispose', () => freed++)
    mannequin.dispose()
    expect(geometries.length).toBeGreaterThan(20)
    expect(freed).toBe(geometries.length)
  })

  it('carries the credit CC BY 4.0 asks for: in the asset, the package and its CREDITS.md', () => {
    expect(ANATOMY_CREDITS.license).toBe('CC BY 4.0')
    expect(ANATOMY_ASSET.source.attribution).toBe(ANATOMY_CREDITS.attribution)
    expect(ANATOMY_ASSET.source.license).toBe(ANATOMY_CREDITS.license)
    expect(ANATOMY_ASSET.source.licenseUrl).toBe('https://creativecommons.org/licenses/by/4.0/')
    const credits = readFileSync(join(process.cwd(), 'CREDITS.md'), 'utf8')
    expect(credits).toContain(ANATOMY_CREDITS.attribution)
    expect(credits).toContain(ANATOMY_CREDITS.licenseUrl)
    const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { files?: string[] }
    expect(pkg.files, 'CREDITS.md ships with the package').toContain('CREDITS.md')
  })

  it('the per-frame work of the levels makes no tuple per vertex: no Math.hypot, no Vector3.set or applyQuaternion fed numbers', () => {
    for (const file of ['build.ts', 'muscles.ts']) {
      const source = readFileSync(join(process.cwd(), 'src/mannequin/anatomy', file), 'utf8')
      const at = source.indexOf('follow(posed) {')
      expect(at, file).toBeGreaterThan(0)
      expect(source.slice(at), file).not.toMatch(/Math\.hypot|\.set\(|applyQuaternion|new [A-Z]|\[\s*[^\]]+,[^\]]+\]/)
    }
  })
})

/** The piece alone, as a mesh with the posed placement of its bucket. */
const pieceMesh = (piece: DrawnPiece): THREE.Mesh => {
  const source = piece.mesh.geometry
  const info = piece.mesh.userData.anatomy as AnatomyMeshInfo
  const own = info.pieces.find((p) => `${p.id}${p.side ?? ''}` === piece.key)!
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', source.getAttribute('position'))
  geometry.setIndex(Array.from({ length: own.count }, (_, k) => source.index!.getX(own.start + k)))
  const mesh = new THREE.Mesh(geometry, piece.mesh.material)
  mesh.matrixWorld.copy(piece.mesh.matrixWorld)
  return mesh
}
