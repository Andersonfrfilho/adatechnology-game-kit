/**
 * The watch on the player's feet (owner, 2026-11-29: after a gas bottle went off the player walked aside and fell under the floor for good, and nobody could make it
 * happen again): the moment the feet are more than `FALL_WATCH_DEPTH` under the floor, what the body stood on and how it got there is told once, as a failure, so the
 * log the owner downloads names the cause. It watches; it moves nothing.
 */
import type { Vec3 } from '@adatechnology/game-destruction'
import type { GroundTileInfo } from '@adatechnology/game-destruction-three'

/** How far (m) under the floor the feet go before the watch tells. */
export const FALL_WATCH_DEPTH = 0.3

/** What the walker stood on in the last step (`PhysicsWorld.readCharacterGround`): none, or the body's `user`, its normal's height and its vertical speed. */
export type FallGround = { readonly user: number; readonly normalY: number; readonly velocityY: number } | null

/** One fixed step of the body, as the watch reads it. */
export type FallSample = {
  readonly feet: Vec3
  /** The floor (terrain) under the feet. */
  readonly floor: number
  readonly supported: boolean
  readonly stance: string
  readonly knocked: boolean
  /** m/s, down negative, over the last step. */
  readonly verticalSpeed: number
  /** The fixed step (s). */
  readonly step: number
  readonly ground: FallGround
  /** The engine's ground tile under the feet, when the host can tell. */
  readonly tile: GroundTileInfo | null
  /** Fixed steps the loop ran in the last frame and the seconds it dropped since start (a slow frame). */
  readonly substeps: number | null
  readonly droppedSeconds: number | null
}

export type FallReport = FallSample & { readonly depth: number }

export type FallWatch = {
  /** Whether to tell now: the feet are `under` m under the floor, past the depth for the first time in this fall; it tells again only after they were back near the floor. */
  shouldTell(under: number): boolean
}

export const createFallWatch = (depth: number = FALL_WATCH_DEPTH): FallWatch => {
  let told = false
  return {
    shouldTell(under) {
      if (under < depth / 2) told = false
      if (told || under <= depth) return false
      told = true
      return true
    },
  }
}

const fixed = (value: number, digits: number): string => value.toFixed(digits)

const tileWords = (tile: GroundTileInfo | null): string => {
  if (tile === null) return '?'
  if (tile.kind === 'none') return 'none'
  return `${tile.kind}${tile.updatesAgo === null ? '' : ` ${tile.updatesAgo}`}${tile.dirty ? ' dirty' : ''}${tile.pending ? ' pending' : ''}`
}

/** The report as words for the log line: where, how deep, the tile, what it stood on, the stance and the frame. */
export const describeFall = (report: FallReport): Record<string, string> => ({
  x: fixed(report.feet[0], 2),
  y: fixed(report.feet[1], 2),
  z: fixed(report.feet[2], 2),
  depth: fixed(report.depth, 2),
  floor: fixed(report.floor, 2),
  tile: tileWords(report.tile),
  ground: report.ground === null ? 'none' : `${report.ground.user} n${fixed(report.ground.normalY, 2)} v${fixed(report.ground.velocityY, 2)}`,
  stance: `${report.stance}${report.knocked ? ' knocked' : ''}${report.supported ? ' supported' : ''}`,
  speed: fixed(report.verticalSpeed, 2),
  step: fixed(report.step * 1000, 1),
  substeps: report.substeps === null ? '?' : String(report.substeps),
  dropped: report.droppedSeconds === null ? '?' : fixed(report.droppedSeconds, 2),
})
