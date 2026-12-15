import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { it } from 'vitest'

import { createMannequin } from '../src/mannequin'
import { ROW_BODIES, SEQUENCES } from './helpers/mannequin-volumes'

/** PR 0b experiment: each saddle treatment is the identity at rest (largest move against PR 0, mm) and the strip's size. Not a guard. */
it('rest', () => {
  const g = globalThis as { __PR0?: boolean; __PR0B?: string; __PR0B_ITERS?: number }
  g.__PR0 = true
  for (const body of ROW_BODIES) {
    const { skeleton } = body
    const restOf = (variant: string, posedAt?: number): Float32Array => {
      g.__PR0B = variant
      const m = createMannequin(skeleton, { THREE })
      const posed = pure.createPosedSkeleton(skeleton)
      const pose = pure.createPose(skeleton)
      if (posedAt !== undefined) pure.sampleSequence(pure.compileSequence(skeleton, SEQUENCES(skeleton).find((q) => q.id === 'legs')!), posedAt, pose)
      pure.poseSkeleton(skeleton, pose, posed)
      m.apply(posed)
      let mesh!: THREE.Mesh
      m.root.traverse((o) => { if (o.name === 'skin:pelvis') mesh = o as THREE.Mesh })
      const out = (mesh.geometry.getAttribute('position').array as Float32Array).slice()
      m.dispose()
      return out
    }
    const base = restOf('')
    const line: string[] = []
    for (const v of ['A', 'B', 'C', 'CA', 'D']) {
      const p = restOf(v)
      let worst = 0
      for (let i = 0; i < p.length; i++) worst = Math.max(worst, Math.abs(p[i]! - base[i]!))
      const q = restOf(v, 6)
      const qb = restOf('', 6)
      let moved = 0
      for (let i = 0; i < q.length; i++) moved = Math.max(moved, Math.abs(q[i]! - qb[i]!))
      line.push(`${v} rest ${(worst * 1000).toFixed(4)} legs6 ${(moved * 1000).toFixed(1)}`)
    }
    console.log(`REST ${body.id}: ${line.join(', ')}`)
  }
}, 600_000)
