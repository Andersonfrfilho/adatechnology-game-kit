/**
 * Which target each hand follows in a frame, when several things want the hands at once (a push, a ladder's rails, a gesture, the off hand's piece, a door's handle, a use, a
 * carried piece, the tool in the hands). One rule for every host that draws a body, so a game and the test room put the hands in the same place (CLAUDE.md §17).
 *
 * From the strongest down:
 * - a push poses the hands itself: no targets at all;
 * - on a ladder the hands follow the rails, whatever else wants them;
 * - a gesture going on (a button, a take off the floor) puts its hand on the gesture; the other hand keeps what it had;
 * - the off hand's piece puts that hand on the piece;
 * - a door's handle takes the hand that opens it, laid over what the hands hold;
 * - what the hands hold: with a piece carried, a twist stroke on it, else the carry; without one, the carry, else the tool in the hands.
 *
 * The carry is itself chosen: a use with nothing in the hands (water in the cupped hands) moves the arms by its own pose; a use seen in the view with a gripped piece moves them by the
 * piece's use pose, and with no gripped piece holds nothing; with no use (or a use not seen), the hands' own carry.
 *
 * Pure: it keeps no state and knows no renderer; the sources are read through the functions given, each read at most once and in the order above from the weakest up (what the hands
 * hold, then the rails, then the off hand, then the gesture), the hold read even under a push.
 */
import type { HandTargets } from '@adatechnology/game-contracts'

/** A use going on that moves the arms (a drink, a bite, water from the cupped hands). */
export interface HandUse {
  /** Whether the use is seen in the view (a use the view does not show leaves the arms to nothing). */
  readonly inView: () => boolean
  /** The arms' targets for the use made with nothing in the hands (the cupped hands). */
  readonly bare: () => HandTargets | null
  /** The arms' targets for the use of the piece in the hand; null when the piece has no grip known. */
  readonly withPiece: () => HandTargets | null
}

/** Everything that may want the hands this frame. */
export interface HandSources {
  /** A push going on: it poses the hands itself. */
  readonly pushing: boolean
  /** The ladder's rails the hands are on, null off a ladder. Not read under a push. */
  readonly rails: () => HandTargets | null
  /** The hand on a door's handle, null when no door is being worked. */
  readonly door: HandTargets | null
  /** The use going on, null when none. */
  readonly use: HandUse | null
  /** A piece is carried in the hand. */
  readonly piece: boolean
  /** A piece is carried in the off hand. */
  readonly offPiece: boolean
  /** The hands' own carry (what they hold with no use). */
  readonly carry: () => HandTargets | null
  /** A twist stroke on the carried piece (a lid, a cap), null when none. */
  readonly twist: HandTargets | null
  /** The targets the tool in the hands asks for, null when it asks none. */
  readonly tool: () => HandTargets | null
  /** Lays the off hand's piece over the targets given. */
  readonly offHand: (base: HandTargets | null) => HandTargets | null
  /** Lays the gesture going on over the targets given (its hand only). */
  readonly gesture: (base: HandTargets | null) => HandTargets | null
}

/** The frame's choice: the targets the arms reach for, and the rails' own (a stance on a ladder holds whatever the targets). */
export interface HandArbitration {
  readonly targets: HandTargets | null
  readonly rails: HandTargets | null
}

const carriedOf = (sources: HandSources): HandTargets | null => {
  const { use } = sources
  if (use && !sources.piece && !sources.offPiece) return use.bare()
  if (use && use.inView()) return sources.piece ? use.withPiece() : null
  return sources.carry()
}

/** Chooses the target each hand follows this frame (see the module's note for the order). */
export const arbitrateHands = (sources: HandSources): HandArbitration => {
  const carried = carriedOf(sources)
  const held = sources.piece ? (sources.twist ?? carried) : (carried ?? sources.tool())
  if (sources.pushing) return { targets: null, rails: null }
  const rails = sources.rails()
  if (rails) return { targets: rails, rails }
  const base = sources.door ? { ...(held ?? {}), ...sources.door } : held
  return { targets: sources.gesture(sources.offHand(base)), rails: null }
}
