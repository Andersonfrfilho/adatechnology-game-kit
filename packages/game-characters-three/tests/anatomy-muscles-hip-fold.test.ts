import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { AnatomyMeshInfo } from '../src/mannequin'
import { anatomyMeshes, depthTo, drawnPieces, isInside, mannequinAt, skinSurfaces } from './helpers/anatomy'
import type { DrawnPiece } from './helpers/anatomy'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The muscles of the pelvis and the thigh through the range of the hip and the knee together (CLAUDE.md §16: the cause, not a ceiling). The skin over the pelvis does not blend, it folds
 * (mannequin.ts, `skinLower`: sectors turned, compressed and stretched about the hips' side axis), and the muscle layer takes that same fold (anatomy/fold.ts); before, the tensor fasciae
 * latae, the gluteus medius and minimus, the iliacus and the sartorius stood 14 to 25 mm out of the skin with the hip flexed to 110 degrees, and the hamstrings' origins 6 to 9 mm out
 * at 30 to 70. So in no pose of the range may a muscle of the pelvis or the thigh stand further out of the skin than it does at rest, in the same vertex, beyond the ledger's tolerance
 * (the hip flexed to 110 degrees and the knee to 130, alone and together, are the squat, the deep crouch and the crouched run).
 *
 * `OPEN_MM`: what the fold leaves, measured on 2026-12-16 on the nine bodies of the row (excess over rest, mm, rounded up). The muscle takes the skin's function at its own point; the
 * skin is a mesh of triangles about a centimetre across, and where the function kinks (the edges of the compressed and the stretched sectors, which a flexed hip puts across the iliac
 * crest and the front of the thigh) a point on a triangle is not on the posed triangle. Holding each point to the posed triangle nearest it (barycentric, along the normal) was tried and
 * was worse (the groin's wedge folds the normals). The knee has no fold at all (the thigh's skin is rigid to its hip down to the hinge and the shank's rigid to the knee): the
 * semimembranosus's insertion stands out by what the hinge's two skins leave. Open debt, not tolerance: each ceiling can only go down (the last test lists the ones that did).
 */
const HIP = [0, 30, 60, 70, 85, 110]
const KNEE = [0, 60, 95, 120, 130]
const LEG = /^(semitendinosus|semimembranosus|biceps_femoris_long|biceps_femoris_short|tensor_fasciae_latae|gluteus_(maximus|medius|minimus)|gracilis|sartorius|rectus_femoris|vastus_[a-z]+|adductor_[a-z]+|pectineus|iliacus|psoas_major|piriformis|obturator_[a-z]+|gemellus_[a-z]+|quadratus_femoris)$/
const OPEN_MM: Readonly<Record<string, number>> = { tensor_fasciae_latae: 9, rectus_femoris: 6, sartorius: 4.5, iliacus: 4.5, semimembranosus: 4 }
/** The worst each piece was, over every body (the last test compares it with `OPEN_MM`). */
const WORST = new Map<string, number>()
const LEDGER = join(process.cwd(), 'tests/fixtures/anatomy-muscle-ledger.json')
const toleranceMm = (JSON.parse(readFileSync(LEDGER, 'utf8')) as { readonly toleranceMm: number }).toleranceMm
/** The arms hang beside the hips at rest, and their skin hides a muscle of the hip that is out of the legs' and the trunk's: only the skin of the trunk and the legs is the reference. */
const ARM_SKIN = /(shoulder|upperArm|elbow|forearm|wrist|palm|thumb|index|middle|ring|little)/i
/** The points of each piece that are looked at: its vertices that stand farthest from its centre along this many directions (a golden spiral over the sphere) and every STRIDE-th vertex, taken at rest, so the same vertices are measured in every pose. */
const STRIDE = 12
const DIRECTIONS = Array.from({ length: 96 }, (_, k) => {
  const y = 1 - (2 * (k + 0.5)) / 96
  const r = Math.sqrt(1 - y * y)
  const a = k * Math.PI * (3 - Math.sqrt(5))
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
})
const outermostOf = (piece: DrawnPiece): number[] => {
  const position = piece.mesh.geometry.getAttribute('position')
  const centre = new THREE.Vector3()
  for (const v of piece.vertices) centre.add(new THREE.Vector3().fromBufferAttribute(position, v))
  centre.divideScalar(piece.vertices.length)
  const p = new THREE.Vector3()
  const picks = new Set<number>()
  for (const d of DIRECTIONS) {
    let best = -Infinity
    let pick = -1
    for (const v of piece.vertices) {
      const s = p.fromBufferAttribute(position, v).sub(centre).dot(d)
      if (s > best) {
        best = s
        pick = v
      }
    }
    picks.add(pick)
  }
  for (let k = 0; k < piece.vertices.length; k += STRIDE) picks.add(piece.vertices[k]!)
  return [...picks]
}

const poseOf = (skeleton: pure.Skeleton, hip: number, knee: number): pure.PosedSkeleton => {
  const pose = pure.createPose(skeleton)
  for (const side of ['L', 'R']) {
    pose[pure.poseSlot(skeleton, `hip${side}`, 'flexion')] = hip
    pose[pure.poseSlot(skeleton, `knee${side}`, 'flexion')] = knee
  }
  const posed = pure.createPosedSkeleton(skeleton)
  pure.poseSkeleton(skeleton, pose, posed)
  return posed
}

describe('anatomy: the muscles of the pelvis and the thigh through the hip and the knee together', () => {
  it.each(MANNEQUIN_ROW.map((body) => body.id))('%s: no muscle of the pelvis or the thigh stands further out of the skin than at rest, in any hip and knee flexion of the range', async (id) => {
    const { skeleton, mannequin } = await mannequinAt(id, 'muscles')
    for (const mesh of anatomyMeshes(mannequin.root)) if ((mesh.userData.anatomy as AnatomyMeshInfo).layer !== 'muscle') mesh.removeFromParent()
    mannequin.root.updateMatrixWorld(true)
    const pieces = drawnPieces(mannequin.root).filter((piece) => LEG.test(piece.id)).map((piece) => ({ piece, vertices: outermostOf(piece) }))
    const point = new THREE.Vector3()
    /** How far outside the skin each looked-at vertex stands (mm, 0 inside), keyed by piece and vertex, in the pose. */
    const measure = async (hip: number, knee: number): Promise<Map<string, number>> => {
      mannequin.apply(poseOf(skeleton, hip, knee))
      mannequin.root.updateMatrixWorld(true)
      await new Promise((resolve) => setImmediate(resolve))
      const found = new Map<string, number>()
      const skin = skinSurfaces(mannequin.root).filter((surface) => !ARM_SKIN.test(surface.name))
      for (const { piece, vertices } of pieces) {
        const position = piece.mesh.geometry.getAttribute('position')
        for (const v of vertices) {
          point.fromBufferAttribute(position, v).applyMatrix4(piece.mesh.matrixWorld)
          found.set(`${piece.key}:${v}`, skin.some((surface) => isInside(surface, point)) ? 0 : depthTo(skin, point) * 1000)
        }
      }
      return found
    }
    const rest = await measure(0, 0)
    const worst = new Map<string, number>()
    for (const hip of HIP) {
      for (const knee of KNEE) {
        const found = await measure(hip, knee)
        for (const [key, mm] of found) {
          const excess = mm - rest.get(key)!
          const piece = key.split(':')[0]!.replace(/[LR]$/, '')
          if (excess > (WORST.get(piece) ?? 0)) WORST.set(piece, excess)
          if (excess > Math.max(toleranceMm, OPEN_MM[piece] ?? 0) && excess > (worst.get(piece) ?? 0)) worst.set(piece, excess)
        }
      }
    }
    const report = [...worst].map(([piece, mm]) => `${piece}: ${mm.toFixed(1)} mm further out than at rest (tolerance ${toleranceMm} mm, open ${OPEN_MM[piece] ?? 0} mm)`)
    mannequin.dispose()
    expect(report, `${id}: leg muscles further out of the skin than at rest, in a vertex of theirs`).toEqual([])
  }, 900_000)

  it('the open ceilings are no larger than needed', () => {
    const stale = Object.entries(OPEN_MM).filter(([piece, mm]) => (WORST.get(piece) ?? 0) < mm - 1.5).map(([piece, mm]) => `${piece}: ceiling ${mm} mm, measured ${(WORST.get(piece) ?? 0).toFixed(1)} mm`)
    expect(stale, 'lower OPEN_MM').toEqual([])
  })
})
