import type { BodyMeasures, DoorOpening, FitResult, SeatSpace } from '@adatechnology/game-contracts'

import { ENTRY_DUCK_FACTOR } from './cabin'

/** Arguments for checking whether a body fits a vehicle seat and optional door opening (Spec 012 R7). */
export type FitCheckParams = {
  readonly body: BodyMeasures
  readonly seat: SeatSpace
  readonly door?: DoorOpening | undefined
}

const FIT_OK: FitResult = { fits: true }
const REJECT_DOOR: FitResult = { fits: false, reason: 'door' }
const REJECT_HEAD: FitResult = { fits: false, reason: 'head' }
const REJECT_LEGS: FitResult = { fits: false, reason: 'legs' }
const REJECT_SHOULDERS: FitResult = { fits: false, reason: 'shoulders' }

/**
 * Pure ergonomic check deciding whether `body` can enter through `door` (when present) and occupy `seat` (Spec 012 R7).
 * Order: `door` -> `head` -> `legs` -> `shoulders`. Zero side effects, zero three.js imports.
 */
export function fits(params: FitCheckParams): FitResult {
  const { body, seat, door } = params
  if (door !== undefined) {
    if (body.shoulderWidthMetres > door.widthMetres) return REJECT_DOOR
    const isRoofHatch = door.id.startsWith('hatch_')
    const requiredHeight = isRoofHatch ? body.shoulderWidthMetres : body.heightMetres * ENTRY_DUCK_FACTOR
    if (requiredHeight > door.heightMetres) return REJECT_DOOR
  }
  if (body.seatedHeightMetres > seat.headroomMetres) return REJECT_HEAD
  if (body.thighLengthMetres > seat.legroomMetres) return REJECT_LEGS
  if (body.shoulderWidthMetres > seat.widthMetres) return REJECT_SHOULDERS
  return FIT_OK
}
