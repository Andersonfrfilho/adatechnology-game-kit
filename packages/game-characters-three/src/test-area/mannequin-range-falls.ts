import { skeleton as pure } from '@adatechnology/game-characters'

import { GROUND_AHEAD, animationsFor, armedGroundClips, playerSkeletonOf, solveKeyOf } from '../runtime/player-mannequin'
import { AVATAR_CLIPS } from '../avatar/mannequin-avatar'
import { fallRiseClipIdsOf } from './mannequin-fall-rise'

/** The falls a target of the range plays, and the hand it is made for. */
export const TARGET_FALLS = ['knockout', 'sweep'] as const
export const targetFallClips = (): readonly string[] => fallRiseClipIdsOf(TARGET_FALLS, 'right')

type Packed = { readonly $array: string; readonly values: readonly number[] }
/** Solved answers by their key as text (`readRangeFalls` reads it back). */
export const packSolved = (solved: Readonly<Record<string, unknown>>): string =>
  JSON.stringify(solved, (_key, value: unknown) => (ArrayBuffer.isView(value) ? { $array: value.constructor.name, values: [...(value as Float64Array)] } satisfies Packed : value))

const ARRAYS = { Float64Array, Float32Array, Int32Array, Int16Array, Int8Array, Uint32Array, Uint16Array, Uint8Array } as const

/**
 * The falls of the range's bodies, and the knee, the belly and the crawl of the one who shoots, solved ahead, as text a page carries (`MannequinRangeOptions.falls`): a minute of a processor, always the same answer for the same body, so a page's build does it
 * once and the page opens without it (owner, 2026-12-23: "deixa um loading até tudo estar pronto"; the falls were most of the wait).
 */
export const solveRangeFalls = (sex: 'male' | 'female'): string => {
  const skeleton = playerSkeletonOf({ sex })
  const animationOf = animationsFor(skeleton)
  const solved: Record<string, unknown> = {}
  for (const clip of new Set([...GROUND_AHEAD, ...targetFallClips(), ...armedGroundClips('R'), ...armedGroundClips('L')])) solved[solveKeyOf(pure.groundKeysKind, { measures: skeleton.measures, clip })] = { clip, keys: (animationOf(clip) as pure.ground.GroundAnimation).keys }
  return packSolved(solved)
}

/** The legs of the clips a body of the range walks and crouches with, solved ahead (`MannequinRangeOptions.clips`): a quarter of a second for each of the sideways ones. */
export const solveRangeClips = (sex: 'male' | 'female'): string => {
  const skeleton = playerSkeletonOf({ sex })
  const animationOf = animationsFor(skeleton)
  for (const clip of AVATAR_CLIPS) {
    const animation = animationOf(clip)
    if (animation) pure.sharedSequence(skeleton, animation)
  }
  return pure.writeClipLegs()
}

/** The answers of `solveRangeFalls` by their key (`sharedSolve`). */
export const readRangeFalls = (text: string): Map<string, unknown> =>
  new Map(
    Object.entries(
      JSON.parse(text, (_key, value: unknown) => {
        const packed = value as Packed | null
        return typeof packed === 'object' && packed !== null && '$array' in packed ? ARRAYS[packed.$array as keyof typeof ARRAYS].from(packed.values) : value
      }) as Record<string, unknown>,
    ),
  )
