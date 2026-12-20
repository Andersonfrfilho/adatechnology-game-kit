import type { skeleton as pure } from '@adatechnology/game-characters'

import type { HairStyle } from '../mannequin/hair'
import type { THREE_NS, Three } from '../three'
import { bakeMannequin, trainingPosesOf } from './bake'
import type { BakedMannequin } from './bake'
import { createSkinnedBatch } from './batch'
import type { SkinnedBatch } from './batch'
import type { BodyPlace, BonePose } from './bone-pack'

/**
 * Many mannequins drawn on the GPU (spec of the hordes, 2026-12-20): one batch per kind of body (a skeleton and its hair), each body a row of bones. A body is added once (`add`) and its
 * pose written every frame (`set`); `commit` hands the frame's bones to the GPU. The bake of a kind (`bake.ts`, about half a second) is made the first time the kind is added and kept for
 * the skeleton's life, so a crowd laid again does not bake again.
 */

export type CrowdBody = { readonly kind: number; readonly slot: number }

export type MannequinCrowd = {
  /** A body of this skeleton and hair; `capacity` the bodies of its kind the batch is made for (read the first time the kind is added). */
  add(skeleton: pure.Skeleton, look: { readonly hair?: HairStyle; readonly extra?: readonly pure.CompiledSequence[] }, capacity: number): CrowdBody
  set(body: CrowdBody, posed: BonePose, place: BodyPlace): void
  commit(): void
  /** Shows or hides every batch (the rich bodies drawn instead, for a comparison). */
  setVisible(visible: boolean): void
  readonly drawCalls: number
  readonly kinds: readonly { readonly bodies: number; readonly vertices: number; readonly triangles: number; readonly bones: number; readonly fit: BakedMannequin['fit']; readonly bakeMs: number }[]
  dispose(): void
}

const bakes = new WeakMap<pure.Skeleton, Map<string, { readonly baked: BakedMannequin; readonly ms: number }>>()

/** The bake of a skeleton with a hair, made once (see the file's note). */
export const bakedMannequinOf = (THREE: Three, skeleton: pure.Skeleton, look: { readonly hair?: HairStyle; readonly extra?: readonly pure.CompiledSequence[] }): { readonly baked: BakedMannequin; readonly ms: number } => {
  let byHair = bakes.get(skeleton)
  if (!byHair) bakes.set(skeleton, (byHair = new Map()))
  const key = look.hair ?? ''
  let found = byHair.get(key)
  if (!found) {
    const t0 = performance.now()
    const baked = bakeMannequin(THREE, skeleton, { chestProfile: 'auto', ...(look.hair ? { hair: look.hair } : {}), poses: trainingPosesOf(skeleton, { ...(look.extra ? { extra: look.extra } : {}) }) })
    byHair.set(key, (found = { baked, ms: performance.now() - t0 }))
  }
  return found
}

export const createMannequinCrowd = (THREE: Three, scene: () => THREE_NS.Object3D | null): MannequinCrowd => {
  const kinds: { skeleton: pure.Skeleton; hair: string; batch: SkinnedBatch; baked: BakedMannequin; bakeMs: number; bodies: number }[] = []
  let visible = true
  return {
    add(skeleton, look, capacity) {
      const hair = look.hair ?? ''
      let kind = kinds.findIndex((k) => k.skeleton === skeleton && k.hair === hair)
      if (kind < 0) {
        const { baked, ms } = bakedMannequinOf(THREE, skeleton, look)
        const batch = createSkinnedBatch(THREE, baked, capacity)
        batch.mesh.visible = visible
        scene()?.add(batch.mesh)
        kind = kinds.push({ skeleton, hair, batch, baked, bakeMs: ms, bodies: 0 }) - 1
      }
      const entry = kinds[kind]!
      if (entry.bodies >= entry.batch.max) throw new Error('mannequin crowd: more bodies of a kind than its capacity')
      return { kind, slot: entry.bodies++ }
    },
    set(body, posed, place) {
      kinds[body.kind]?.batch.set(body.slot, posed, place)
    },
    commit() {
      for (const kind of kinds) kind.batch.commit(kind.bodies)
    },
    setVisible(next) {
      visible = next
      for (const kind of kinds) kind.batch.mesh.visible = next
    },
    get drawCalls() {
      return kinds.reduce((sum, kind) => sum + kind.batch.drawCalls, 0)
    },
    get kinds() {
      return kinds.map((kind) => ({ bodies: kind.bodies, vertices: kind.baked.vertices, triangles: kind.baked.triangles, bones: kind.baked.bones, fit: kind.baked.fit, bakeMs: kind.bakeMs }))
    },
    dispose() {
      for (const kind of kinds) kind.batch.dispose()
      kinds.length = 0
    },
  }
}
