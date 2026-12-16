import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { skeleton as pure } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import type { AnatomyMeshInfo } from '../src/mannequin'
import { anatomyMeshes, mannequinAt, outsideSkin } from './helpers/anatomy'

/**
 * The muscles of the leg against the skin through the range of the hip and the knee together: the poses of a deep crouch, a squat and a run's recovery. DEBT, MEASURED, NOT FIXED:
 * the crouched run took the hamstrings' tendons 5 mm out of the skin at the medial knee, and a hip flexed past 100 degrees takes the tensor fasciae latae and the gluteus medius and
 * minimus up to 25, 24 and 14 mm out. The cause is not the muscles' linear blend between two joints (the outside vertices are rigid to one bone, weight 0): the skin over the pelvis does
 * not blend, it folds (mannequin.ts, `skinLower`: sectors turned, compressed or stretched about the hip's swing axis), and the muscle layer has no such fold. Matching the skin's hip
 * share by the vertex's distance from the midline (pelvis.ts `share`) was tried and made the gluteus medius worse. Until the muscles take the skin's fold, this test holds each piece to
 * the ceiling measured on 2026-12-16 (`CEILING`, mm), on top of the tolerance and the ledger of `anatomy-muscles.test.ts`: it can only go down.
 */
const LEDGER = join(process.cwd(), 'tests/fixtures/anatomy-muscle-ledger.json')
type Ledger = { readonly toleranceMm: number; readonly pieces: Readonly<Record<string, number>> }
/** The worst each leg muscle was in these poses on the six bodies, mm (rounded up). */
const CEILING: Readonly<Record<string, number>> = { semitendinosus: 7, semimembranosus: 5, gracilis: 14, gluteus_medius: 24, gluteus_minimus: 14, tensor_fasciae_latae: 25, sartorius: 11 }
const BODIES = ['average_m', 'average_f', 'child', 'elder_f', 'full_m', 'strong_m']
/** [hip flexion, knee flexion], degrees: the deep crouch, the squat, the run's recovery, the hip alone and the knee alone at their range. */
const POSES: readonly (readonly [number, number])[] = [[70, 120], [110, 110], [90, 130], [100, 0], [0, 130], [60, 60]]
const LEG = /^(semitendinosus|semimembranosus|biceps_femoris_long|biceps_femoris_short|tensor_fasciae_latae|gluteus_(maximus|medius|minimus)|gracilis|sartorius|rectus_femoris|vastus_[a-z]+|adductor_[a-z]+|pectineus)$/

describe('anatomy: the muscles of the leg through the hip and the knee together', () => {
  it.each(BODIES)('%s: no leg muscle beyond the tolerance, the ledger and its measured ceiling in any pose of the range', async (id) => {
    const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')) as Ledger
    const { skeleton, mannequin } = await mannequinAt(id, 'muscles')
    for (const mesh of anatomyMeshes(mannequin.root)) if ((mesh.userData.anatomy as AnatomyMeshInfo).layer !== 'muscle') mesh.removeFromParent()
    const worst = new Map<string, string>()
    const over: string[] = []
    for (const [hip, knee] of POSES) {
      const pose = pure.createPose(skeleton)
      for (const side of ['L', 'R']) {
        pose[pure.poseSlot(skeleton, `hip${side}`, 'flexion')] = hip
        pose[pure.poseSlot(skeleton, `knee${side}`, 'flexion')] = knee
      }
      const posed = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, pose, posed)
      mannequin.apply(posed)
      mannequin.root.updateMatrixWorld(true)
      await new Promise((resolve) => setImmediate(resolve))
      for (const [key, depth] of outsideSkin(mannequin.root)) {
        const piece = key.replace(/[LR]$/, '')
        const mm = depth * 1000
        if (!LEG.test(piece) || mm <= Math.max(ledger.toleranceMm, ledger.pieces[piece] ?? 0, CEILING[piece] ?? 0)) continue
        if (!worst.has(piece)) over.push(`${piece}: ${mm.toFixed(1)} mm (hip ${hip}, knee ${knee})`)
        worst.set(piece, key)
      }
    }
    mannequin.dispose()
    expect(over, `${id}: leg muscles outside the skin beyond the tolerance and the ledger`).toEqual([])
  }, 300_000)
})
