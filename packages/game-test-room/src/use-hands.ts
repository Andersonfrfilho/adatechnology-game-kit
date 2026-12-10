/**
 * Which hand's thing a use plays on (docs/checklist-ajustes.md §0 grupos A e B, CLAUDE.md §5): the working hand's (F) or the other hand's (Alt+F), the hand that
 * holds it (a left hand plays the mirror image of the use, `handUseForSide`), and what the HUD shows of the uses of both hands. The room keeps the use player; this
 * keeps whose it is.
 */
import type { BodyHand } from '@adatechnology/game-player'

import type { RoomUsePlayer } from './hand-item-use'

/** The thing a use may play on: its uses. */
type UsedThing = { readonly uses: readonly string[] }

export type UseHandsDeps<TEntry extends UsedThing> = {
  /** The hand the working hand's thing was taken with (`HeldHands.hand`). */
  readonly workingHand: () => BodyHand | 'both' | null
  /** The hand the other hand's thing is in (`OffHand.hand`). */
  readonly otherHand: () => BodyHand | null
  /** The working hand's thing and the other hand's, when there is one. */
  readonly workEntry: () => TEntry | undefined
  readonly otherEntry: () => TEntry | undefined
  /** The use playing now. */
  readonly player: () => RoomUsePlayer | null
}

export type UseHands<TEntry extends UsedThing> = {
  /** Whose thing the use plays on. */
  on: 'work' | 'other'
  /** The hand that holds the thing used: the left one plays the mirror image. */
  hand(): BodyHand
  /** The entry the use plays on. */
  entry(): TEntry | undefined
  /** The use on the working hand's thing (the other hand's rides its own hand). */
  work(): RoomUsePlayer | null
  /** The use on the other hand's thing. */
  other(): RoomUsePlayer | null
  /** A use moves the arm of the working hand: a thing held in both is carried, not used. */
  inView(): boolean
  /** The uses of the thing in the other hand (Alt+F, Alt+Shift+F). */
  otherUses(): readonly string[]
  /** What the body wears, the item ids in the order they were put on (`wear` uses). */
  readonly worn: string[]
}

export function createUseHands<TEntry extends UsedThing>(deps: UseHandsDeps<TEntry>): UseHands<TEntry> {
  const state: UseHands<TEntry> = {
    on: 'work',
    hand: () => (state.on === 'other' ? (deps.otherHand() ?? 'L') : deps.workingHand() === 'L' ? 'L' : 'R'),
    entry: () => (state.on === 'other' ? deps.otherEntry() : deps.workEntry()),
    work: () => (state.on === 'work' ? deps.player() : null),
    other: () => (state.on === 'other' ? deps.player() : null),
    inView: () => state.work() !== null && deps.workingHand() !== 'both' && deps.workingHand() !== null,
    otherUses: () => deps.otherEntry()?.uses ?? [],
    worn: [],
  }
  return state
}

/** The keys of the uses of the working hand's thing in the HUD: F, then C (or Shift+F while C crouches), then V. */
export const workUseKeys = (crouchOnC: boolean): readonly string[] => ['F', crouchOnC ? 'Shift+F' : 'C', 'V']
/** The keys of the uses of the other hand's thing. */
export const OTHER_USE_KEYS: readonly string[] = ['Alt+F', 'Alt+Shift+F']

/** The uses of both hands as the HUD lists them: the working hand's first, then the other hand's with its thing's name. */
export const handsHudUses = (params: {
  readonly work: readonly string[]
  readonly other: readonly string[]
  readonly otherName: string
  readonly crouchOnC: boolean
  readonly label: (use: string) => string
}): Array<{ key: string; label: string }> => [
  ...params.work.map((use, i) => ({ key: workUseKeys(params.crouchOnC)[i] ?? '', label: params.label(use) })),
  ...params.other.slice(0, OTHER_USE_KEYS.length).map((use, i) => ({ key: OTHER_USE_KEYS[i] ?? '', label: `${params.label(use)} (${params.otherName})` })),
]
