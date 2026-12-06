/**
 * Where a hand use is between two of its keys: the surfaces of the key it left and of the key it goes to, and how far along it is. A use worked against the body
 * (`HandUseDef.between: 'body'`) names on every key what the palm works there, so the other hand can be where that surface is (the forearm held under the soap).
 */
import type { HandUseDef, HandUseSurface } from './hand-use'

export type HandUseSegment = {
  /** The surface of the key the pose left, or undefined (the rest at the start). */
  readonly from: HandUseSurface | undefined
  /** The surface of the key the pose goes to, or undefined (the rest at the end). */
  readonly to: HandUseSurface | undefined
  /** How far from the one to the other, 0..1. */
  readonly share: number
}

/** The segment of `def` the pose is on at `time` (seconds from the use's start). */
export const handUseSegmentAt = (def: Pick<HandUseDef, 'keys'>, time: number): HandUseSegment => {
  const keys = [...def.keys].sort((a, b) => a.t - b.t)
  let index = 0
  while (index + 1 < keys.length && keys[index + 1]!.t <= time) index++
  const a = keys[index]
  const b = keys[Math.min(index + 1, keys.length - 1)]
  if (!a || !b) return { from: undefined, to: undefined, share: 0 }
  const share = b.t > a.t ? Math.min(1, Math.max(0, (time - a.t) / (b.t - a.t))) : 1
  return { from: a.surface, to: b.surface, share }
}

/** The places the thing goes over a surface (the stroke along the forearm): the positions of the keys on `surface`, in the order they are played. */
export const handUseStrokeOf = (def: Pick<HandUseDef, 'keys'>, surface: HandUseSurface): readonly (readonly [number, number, number])[] =>
  [...def.keys].sort((a, b) => a.t - b.t).filter((key) => key.surface === surface).map((key) => key.position)
