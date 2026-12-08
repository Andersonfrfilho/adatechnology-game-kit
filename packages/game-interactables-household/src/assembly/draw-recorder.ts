// The api a household builder draws through while it is assembled: movable parts go straight to the host's api, static primitives are kept for the pieces.
import type { HouseholdApi } from '../types'
import { describePrimitive } from './geometry'
import type { PrimitiveKind, RecordedMover, RecordedPrimitive } from './geometry'

const KINDS: readonly PrimitiveKind[] = ['box', 'cylinder', 'plane', 'leaf', 'lathe']

type AnyCall = (...args: unknown[]) => void

export interface DrawRecorder {
  api: HouseholdApi
  statics: RecordedPrimitive[]
  movers: Map<string, RecordedMover>
  /**
   * Replays the statics into one `part` group per piece of the assembly; `laid` are the statics the pieces were planned on (a member laid in stretches). A piece with
   * `revealedBy` is drawn hidden until one of those leaves (`HouseholdApi.hidden`).
   */
  flush(pieces: ReadonlyArray<{ id: string; indices: readonly number[]; revealedBy?: readonly string[] }>, laid?: readonly RecordedPrimitive[]): void
}

/** An api that draws nothing: the assembly only measures what the builder draws. */
export const NOOP_API: HouseholdApi = { part: (_id, _pivot, _ry, draw) => draw(), box() {}, cylinder() {}, plane() {}, leaf() {}, light() {}, lathe() {} }

const callOf = (api: HouseholdApi, kind: PrimitiveKind): AnyCall => api[kind] as unknown as AnyCall

/**
 * Wraps the api a household builder draws through. Primitives drawn inside `part` go straight to `inner` (and are recorded per part); static primitives are only
 * recorded, and `flush` replays them into the destruction pieces of the assembly (one `part` group per piece), so the drawing and the destruction share the same pieces.
 */
export function createDrawRecorder(inner: HouseholdApi): DrawRecorder {
  const statics: RecordedPrimitive[] = []
  const movers = new Map<string, RecordedMover>()
  const stack: string[] = []
  let fittings = 0
  let enclosures = 0
  /** Inside `laid`'s `drawn`: the primitives it draws, given to the ones `planned` recorded. */
  let drawing: RecordedPrimitive[] | null = null
  const api = {
    laid(planned: () => void, drawn: () => void) {
      if (stack.length > 0) {
        drawn()
        return
      }
      const first = statics.length
      planned()
      const drawnPrims: RecordedPrimitive[] = []
      drawing = drawnPrims
      try {
        drawn()
      } finally {
        drawing = null
      }
      const plannedPrims = statics.slice(first)
      if (drawnPrims.length !== plannedPrims.length || drawnPrims.some((prim, i) => prim.fn !== plannedPrims[i].fn)) throw new Error('laid: drawn must draw one primitive of the same kind for each one planned draws')
      plannedPrims.forEach((prim, i) => (prim.drawnArgs = drawnPrims[i].args))
    },
    fitting(draw: () => void) {
      fittings++
      try {
        draw()
      } finally {
        fittings--
      }
    },
    enclosed(draw: () => void) {
      enclosures++
      try {
        draw()
      } finally {
        enclosures--
      }
    },
    light: (...args: Parameters<NonNullable<HouseholdApi['light']>>) => inner.light?.(...args),
    part(id: string, pivot: [number, number, number], ry: number, draw: () => void) {
      stack.push(id)
      movers.set(id, { id, pivot: [...pivot], ry: ry || 0, prims: [] })
      inner.part(id, pivot, ry, draw)
      stack.pop()
    },
  } as HouseholdApi
  for (const fn of KINDS) {
    ;(api as unknown as Record<PrimitiveKind, AnyCall>)[fn] = (...args: unknown[]) => {
      const prim: RecordedPrimitive = { fn, args, ...describePrimitive(fn, args), ...(fittings > 0 ? { fitting: true as const } : {}), ...(enclosures > 0 ? { enclosed: true as const } : {}) }
      const open = stack[stack.length - 1]
      if (open === undefined) {
        ;(drawing ?? statics).push(prim)
        return
      }
      movers.get(open)?.prims.push(prim)
      callOf(inner, fn)(...args)
    }
  }
  const flush: DrawRecorder['flush'] = (pieces, laid = statics) => {
    for (const piece of pieces) {
      inner.part(piece.id, [0, 0, 0], 0, () => {
        for (const i of piece.indices) callOf(inner, laid[i].fn)(...(laid[i].drawnArgs ?? laid[i].args))
      })
      if (piece.revealedBy) inner.hidden?.(piece.id, piece.revealedBy)
    }
  }
  return { api, statics, movers, flush }
}
