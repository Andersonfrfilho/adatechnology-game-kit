import { skinning } from '@adatechnology/game-characters'
import type { skeleton as pure } from '@adatechnology/game-characters'
import { drainDetached } from '@adatechnology/game-contracts'
import type { DeferredQueue, TaskKind } from '@adatechnology/game-contracts'

import type { HairStyle } from '../mannequin/hair'
import type { MannequinColors } from '../mannequin/kit'
import { createSoftTissueMotion } from '../mannequin/soft-tissue'
import type { THREE_NS, Three } from '../three'
import { startBake, trainingPosesOf } from './bake'
import type { BakedMannequin, BakedWear } from './bake'
import type { MannequinClothes } from '../mannequin/clothes'
import type { JointCover } from '../mannequin/joint-skin'
import { FULL_LEVEL_BUDGET, budgetFullLevel, createBudgetScratch, createSkinnedBatch } from './batch'
import type { BatchView, MarkRay, SkinMark, SkinnedBatch } from './batch'
import type { Decay } from './decay'
import type { RestHit } from './rest-hit'

/**
 * Many mannequins drawn on the GPU (spec of the hordes, 2026-12-20): batches per kind of body (a skeleton, its hair and its extra clips), each body a row of bones. A body is added once
 * (`add`), its pose written every frame (`set`), taken out with `remove` (the last body of its batch takes its row); `commit` hands the frame's bones to the GPU.
 *
 * The bake of a kind (`bake.ts`) runs off the frame (CLAUDE.md §14): slices of at most `sliceMs` in macrotasks between frames, the fit of the weights a job of the worker
 * (`skinning.skinWeightsKind`, through `solve`). `warm` starts it before the bodies are wanted (at the area's load); `add` gives null until it is done (and starts it). A bake is kept for
 * the skeleton's life, so a crowd laid again does not bake again; the batches of a kind share its attributes and the last one to leave frees them.
 *
 * A batch holds at most `maxRows` bodies (a row of the bone texture each; 2048, the least `MAX_TEXTURE_SIZE` of WebGL2, unless told the renderer's): past it the kind gets another batch.
 * Without WebGL2 the batches cannot draw: `supported` turns false after the first frame and the caller draws the bodies its other way.
 */

/** A body in the crowd (its batch and row change when another body leaves). */
export type CrowdBody = { readonly kind: number; readonly batch: number; readonly slot: number }

/** A kind of body's look: its hair, the colours of its mannequin (a skin tone: the undead's pallor) and the clips its weights are fitted over besides the training ones. */
export type CrowdLook = { readonly hair?: HairStyle; readonly colors?: Partial<MannequinColors>; readonly clothes?: MannequinClothes; readonly coverJoints?: JointCover; readonly wear?: BakedWear; /** Drawn as a dead body. */ readonly decay?: Decay; readonly extra?: readonly pure.CompiledSequence[] }

/** A heavy job off the frame (the area's `OffFrame.solve`): in the worker coordinator, or `here` on this thread. */
export type CrowdSolve = <In, Out>(kind: TaskKind<In, Out>, input: In, here: () => Out, wanted: () => boolean, apply: (out: Out) => void, settled: () => void) => void

export type MannequinCrowdOptions = {
  readonly solve?: CrowdSolve
  /** The rows of a batch at most (the renderer's `capabilities.maxTextureSize`; default 2048). */
  readonly maxRows?: number
  /** The longest slice of a bake, ms (default 8). */
  readonly sliceMs?: number
  /** The bodies of the whole crowd at the full level at most: the nearest moving ones (default `FULL_LEVEL_BUDGET`). */
  readonly fullBudget?: number
  /** The bodies cast shadows (`SkinnedBatchOptions.castShadow`; default false). */
  readonly castShadow?: boolean
}

export type CrowdKindStats = { readonly bodies: number; readonly batches: number; readonly vertices: number; readonly triangles: number; readonly levelTriangles: readonly number[]; readonly perLevel: readonly number[]; readonly bones: number; readonly fit: BakedMannequin['fit']; readonly bakeMs: number; readonly longestSliceMs: number }

export type MannequinCrowd = {
  /** Starts the bake of this kind off the frame; resolves when it is done. */
  warm(skeleton: pure.Skeleton, look: CrowdLook): Promise<void>
  /** A body of this skeleton and look, or null while its kind bakes; `capacity` sizes the kind's first batch (and the next ones, up to `maxRows`). */
  add(skeleton: pure.Skeleton, look: CrowdLook, capacity: number): CrowdBody | null
  /** Takes the body out: the last body of its batch takes its row (its handle changes with it). */
  remove(body: CrowdBody): void
  /** `frameSeconds` moves the body's secondary motion (bounce and sway) from its pose; without it the skin stays still. */
  set(body: CrowdBody, posed: skinning.BonePose, place: skinning.BodyPlace, frameSeconds?: number, missing?: number): void
  /** Moves the body to a new place without a new pose: only its root is sent (a far body's bones skipped, never its place). */
  move(body: CrowdBody, place: skinning.BodyPlace): void
  /** The marks on the body's skin, all of them; a body added has none. */
  setMarks(body: CrowdBody, marks: readonly SkinMark[]): void
  /** How much of its rot shows on `body` and on every other of its kind (`SkinnedBatch.setDecayShare`). */
  setDecayShare(body: CrowdBody, share: number): void
  /** Where a line meets the body as it was last posed, in the world and in its rest pose (`SkinnedBatch.restHitOf`). */
  restHitOf(body: CrowdBody, ray: MarkRay): RestHit | null
  /** A body that does not move (a corpse held on the floor) is drawn one level of detail lower. */
  setStill(body: CrowdBody, still: boolean): void
  /** Hands the frame's bones to the GPU, each body at the level of detail of its distance to `view` (the camera; none: every body at the full mesh), the full level for the `fullBudget` nearest. */
  commit(view?: BatchView | null): void
  /** Shows or hides every batch (the rich bodies drawn instead, for a comparison). */
  setVisible(visible: boolean): void
  readonly drawCalls: number
  /** Triangles drawn by the last commit, and bytes of bones the last frame sent to the GPU. */
  readonly triangles: number
  readonly uploadedBytes: number
  /** False once a batch drew on a renderer without WebGL2. */
  readonly supported: boolean
  readonly kinds: readonly CrowdKindStats[]
  dispose(): void
}

type Bake = {
  baked: BakedMannequin | null
  ms: number
  longestSliceMs: number
  readonly done: Promise<void>
  /** Batch geometries alive (their attributes the bake's), and those of batches gone, freed with the last one. */
  readonly users: Set<THREE_NS.BufferGeometry>
  readonly retired: THREE_NS.BufferGeometry[]
}

type BakedEntry = Bake & { readonly baked: BakedMannequin }

const bakes = new WeakMap<pure.Skeleton, Map<string, Bake>>()

const colorsKeyOf = (colors: Partial<MannequinColors> | undefined): string => (colors ? Object.entries(colors).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}:${value}`).join(';') : '')
const clothesKeyOf = (clothes: MannequinClothes | undefined): string => (clothes ? `${clothes.upper ?? ''}/${clothes.lower ?? ''}/${clothes.torn ?? 0}/${clothes.patch ?? ''}/${clothes.sleeves ?? ''}/${clothes.gloves ?? ''}` : '')
const keyOf = (look: CrowdLook): string => `${look.hair ?? ''}|${colorsKeyOf(look.colors)}|${clothesKeyOf(look.clothes)}|${look.coverJoints ?? ''}|${look.wear ? JSON.stringify(look.wear) : ''}|${(look.extra ?? []).map((clip) => clip.sequence.id).join(',')}`

const DEFAULT_MAX_ROWS = 2048
const DEFAULT_SLICE_MS = 8

const solveLater: CrowdSolve = (_kind, _input, here, wanted, apply, settled) => {
  setTimeout(() => {
    if (wanted()) apply(here())
    settled()
  }, 0)
}

const isBaked = (entry: Bake): entry is BakedEntry => entry.baked !== null

/**
 * The bake of a skeleton with a look, started once (see the file's note): in slices of `sliceMs` between frames, the fit through `solve`; with `now`, all of it at once on this thread
 * (the tests).
 */
export const bakeOf = (THREE: Three, skeleton: pure.Skeleton, look: CrowdLook, options: { readonly solve?: CrowdSolve; readonly sliceMs?: number; readonly now?: boolean } = {}): Bake => {
  let byLook = bakes.get(skeleton)
  if (!byLook) bakes.set(skeleton, (byLook = new Map()))
  const key = keyOf(look)
  const found = byLook.get(key)
  if (found) return found
  const run = startBake(THREE, skeleton, { chestProfile: 'auto', ...(look.wear ? { wear: look.wear } : {}), ...(look.hair ? { hair: look.hair } : {}), ...(look.colors ? { colors: look.colors } : {}), ...(look.clothes ? { clothes: look.clothes } : {}), ...(look.coverJoints ? { coverJoints: look.coverJoints } : {}), poses: trainingPosesOf(skeleton, { ...(look.extra ? { extra: look.extra } : {}) }) })
  let resolve = (): void => undefined
  let reject: (error: unknown) => void = () => undefined
  const entry: Bake = { baked: null, ms: 0, longestSliceMs: 0, done: new Promise<void>((yes, no) => ((resolve = yes), (reject = no))), users: new Set(), retired: [] }
  byLook.set(key, entry)
  if (options.now) {
    const t0 = performance.now()
    while (run.phase !== 'done') {
      if (run.phase === 'fit') run.takeFit(skinning.fitSkinWeights(run.fitJob()))
      else run.step()
    }
    entry.baked = run.baked
    entry.ms = entry.longestSliceMs = performance.now() - t0
    resolve()
    return entry
  }
  const waiting = (): boolean => run.phase !== 'fit' && run.phase !== 'done'
  // the units of the bake as a deferred queue: `drainDetached` (the sanctioned clock outside game-runtime, CLAUDE.md §15) says how many go in a slice
  const queue: DeferredQueue = {
    id: 'characters.mannequin-bake',
    pending: () => (waiting() ? 1 : 0),
    run(deadline, clock) {
      let ran = 0
      while (waiting() && (ran === 0 || clock() < deadline)) {
        run.step()
        ran++
      }
      return ran
    },
    flush() {
      while (waiting()) run.step()
    },
  }
  const solve = options.solve ?? solveLater
  const slice = (): void => {
    const t0 = performance.now()
    try {
      drainDetached(queue, options.sliceMs ?? DEFAULT_SLICE_MS)
    } catch (error) {
      byLook.delete(key)
      reject(error)
      return
    }
    const spent = performance.now() - t0
    entry.ms += spent
    entry.longestSliceMs = Math.max(entry.longestSliceMs, spent)
    if (run.phase === 'done') {
      entry.baked = run.baked
      resolve()
    } else if (run.phase === 'fit') {
      const job = run.fitJob()
      solve(skinning.skinWeightsKind, job, () => skinning.fitSkinWeights(job), () => true, (fit) => run.takeFit(fit), () => setTimeout(slice, 0))
    } else setTimeout(slice, 0)
  }
  setTimeout(slice, 0)
  return entry
}

/** The bake of a skeleton with a look at once, on this thread (the tests; a page uses `warm`). */
export const bakedMannequinOf = (THREE: Three, skeleton: pure.Skeleton, look: CrowdLook): BakedEntry => {
  const entry = bakeOf(THREE, skeleton, look, { now: true })
  if (!isBaked(entry)) throw new Error('bakedMannequinOf: this kind is baking off the frame')
  return entry
}

type Body = { kind: number; batch: number; slot: number; motion?: ReturnType<typeof createSoftTissueMotion> }

type Kind = { readonly skeleton: pure.Skeleton; readonly key: string; readonly decay?: Decay; readonly bake: BakedEntry; readonly capacity: number; readonly batches: { readonly batch: SkinnedBatch; readonly bodies: Body[] }[] }

export const createMannequinCrowd = (THREE: Three, scene: () => THREE_NS.Object3D | null, options: MannequinCrowdOptions = {}): MannequinCrowd => {
  const kinds: Kind[] = []
  const maxRows = Math.max(1, options.maxRows ?? DEFAULT_MAX_ROWS)
  let visible = true
  const fullBudget = options.fullBudget ?? FULL_LEVEL_BUDGET
  const scratch = createBudgetScratch()
  const all: SkinnedBatch[] = []
  const bakeOptions = { ...(options.solve ? { solve: options.solve } : {}), ...(options.sliceMs !== undefined ? { sliceMs: options.sliceMs } : {}) }

  const releaseOf = (bake: Bake) => (geometry: THREE_NS.BufferGeometry) => {
    bake.users.delete(geometry)
    bake.retired.push(geometry)
    if (bake.users.size > 0) return
    // the last batch of the kind left: the attributes go with the geometries (a later batch uploads them again from the bake)
    for (const gone of bake.retired.splice(0)) gone.dispose()
  }

  const kindOf = (skeleton: pure.Skeleton, look: CrowdLook, capacity: number): number => {
    const key = `${keyOf(look)}|${look.decay ? JSON.stringify(look.decay) : ''}`
    const at = kinds.findIndex((k) => k.skeleton === skeleton && k.key === key)
    if (at >= 0) return at
    const bake = bakeOf(THREE, skeleton, look, bakeOptions)
    if (!isBaked(bake)) return -1
    return kinds.push({ skeleton, key, ...(look.decay ? { decay: look.decay } : {}), bake, capacity: Math.max(1, capacity), batches: [] }) - 1
  }

  return {
    warm(skeleton, look) {
      return bakeOf(THREE, skeleton, look, bakeOptions).done
    },
    add(skeleton, look, capacity) {
      const kind = kindOf(skeleton, look, capacity)
      if (kind < 0) return null
      const entry = kinds[kind]!
      let batch = entry.batches.findIndex((b) => b.bodies.length < b.batch.max)
      if (batch < 0) {
        const made = createSkinnedBatch(THREE, entry.bake.baked, Math.min(maxRows, entry.capacity), { releaseGeometry: releaseOf(entry.bake), ...(options.castShadow ? { castShadow: true } : {}), ...(entry.decay ? { decay: entry.decay } : {}) })
        all.push(made)
        for (const level of made.levels) entry.bake.users.add(level.geometry)
        made.mesh.visible = visible
        scene()?.add(made.mesh)
        batch = entry.batches.push({ batch: made, bodies: [] }) - 1
      }
      const bodies = entry.batches[batch]!.bodies
      const body: Body = { kind, batch, slot: bodies.length }
      if (skeleton.measures.age >= 18) body.motion = createSoftTissueMotion(skeleton)
      bodies.push(body)
      entry.batches[batch]!.batch.setStill(body.slot, false)
      entry.batches[batch]!.batch.setMarks(body.slot, [])
      return body
    },
    remove(body) {
      const holder = kinds[body.kind]?.batches[body.batch]
      const own = holder?.bodies[body.slot]
      if (!holder || !own || own.slot !== body.slot || own.kind !== body.kind || own.batch !== body.batch) return
      const last = holder.bodies.pop()
      if (last && last !== own) {
        holder.batch.copy(last.slot, own.slot)
        holder.bodies[own.slot] = last
        last.slot = own.slot
      }
      own.slot = -1
    },
    set(body, posed, place, frameSeconds = 0, missing = 0) {
      const holder = kinds[body.kind]?.batches[body.batch]
      const own = holder?.bodies[body.slot]
      if (!holder || own !== body) return
      holder.batch.set(body.slot, posed, place, own.motion?.(posed, place.y ?? 0, frameSeconds), missing)
    },
    move(body, place) {
      kinds[body.kind]?.batches[body.batch]?.batch.move(body.slot, place)
    },
    setDecayShare(body, share) {
      kinds[body.kind]?.batches[body.batch]?.batch.setDecayShare(share)
    },
    setMarks(body, marks) {
      kinds[body.kind]?.batches[body.batch]?.batch.setMarks(body.slot, marks)
    },
    restHitOf(body, ray) {
      return kinds[body.kind]?.batches[body.batch]?.batch.restHitOf(body.slot, ray) ?? null
    },
    setStill(body, still) {
      kinds[body.kind]?.batches[body.batch]?.batch.setStill(body.slot, still)
    },
    commit(view) {
      for (const kind of kinds) for (const { batch, bodies } of kind.batches) batch.choose(bodies.length, view)
      if (view) budgetFullLevel(all, fullBudget, scratch)
      for (const batch of all) batch.build()
    },
    setVisible(next) {
      visible = next
      for (const kind of kinds) for (const { batch } of kind.batches) batch.mesh.visible = next
    },
    get drawCalls() {
      return kinds.reduce((sum, kind) => sum + kind.batches.reduce((calls, { batch }) => calls + batch.drawCalls, 0), 0)
    },
    get triangles() {
      return kinds.reduce((sum, kind) => sum + kind.batches.reduce((all, { batch }) => all + (batch.mesh.visible ? batch.triangles : 0), 0), 0)
    },
    get uploadedBytes() {
      return kinds.reduce((sum, kind) => sum + kind.batches.reduce((all, { batch }) => all + batch.uploadedBytes, 0), 0)
    },
    get supported() {
      return kinds.every((kind) => kind.batches.every(({ batch }) => batch.supported))
    },
    get kinds() {
      return kinds.map((kind) => {
        const { baked, ms, longestSliceMs } = kind.bake
        const perLevel = baked.levels.map((_, level) => kind.batches.reduce((sum, { batch }) => sum + (batch.perLevel[level] ?? 0), 0))
        return { bodies: kind.batches.reduce((sum, b) => sum + b.bodies.length, 0), batches: kind.batches.length, vertices: baked.vertices, triangles: baked.triangles, levelTriangles: baked.levels.map((level) => level.triangles), perLevel, bones: baked.bones, fit: baked.fit, bakeMs: ms, longestSliceMs }
      })
    },
    dispose() {
      for (const kind of kinds) for (const { batch } of kind.batches) batch.dispose()
      kinds.length = 0
      all.length = 0
    },
  }
}
