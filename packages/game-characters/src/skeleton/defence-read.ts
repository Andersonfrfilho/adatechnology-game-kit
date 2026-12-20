import type { SkillLevel } from './animation-catalogue'
import duelTiming from './clips/duel-timing.json'
import type { KickKind } from './kicks'

/**
 * How a body reads the blow that is coming and picks its defence (owner, 2026-12-20: "a defesa do NPC é sorteada: trocar por decisão pela leitura do golpe"). The choice is not a draw: the body
 * sees where the blow goes and answers it by what it is, a punch to the head with the guard up (`high`), a punch to the body with the elbows dropped over the ribs (`low`), a kick with the shin raised
 * to check it or a step back out of its reach, a sweep with the foot lifted. What is left to chance is only the body's failing: a blow that comes in less than its reaction time (`reaction`, seconds)
 * is taken, and a blow it reads wrong (`error`, the share of blows, a roll against it) is taken or met at the wrong height. Both numbers are the body's skill's, declared and configurable
 * (`DEFENCE_READING`, or a reading passed by the caller): a trained fighter reacts in 0.15 s and misreads one blow in ten; an untrained body 0.22 s and nearly one in two.
 */

/** A body's reading of a blow: the time it needs to react to it (seconds) and the share of blows it misreads or fumbles (0 to 1). */
export type DefenceReading = { readonly reaction: number; readonly error: number }

/** The reading of each skill: the one place the reaction time and the error of a skill are declared (the reactions are the duel data's: `duel-timing.json`; `duelReactionOf` and the bout's misreading read them from here). */
export const DEFENCE_READING: Readonly<Record<SkillLevel, DefenceReading>> = Object.freeze({
  trained: { reaction: duelTiming.reaction.trained.ms / 1000, error: 0.1 },
  untrained: { reaction: duelTiming.reaction.untrained.ms / 1000, error: 0.45 },
} as Record<SkillLevel, DefenceReading>)

/** The reading of a body of `skill`. */
export const defenceReadingOf = (skill: SkillLevel): DefenceReading => DEFENCE_READING[skill]

/** Where a punch goes, as the defender sees it: the head, or the body (the stomach, the ribs). */
export type PunchHeight = 'head' | 'body'
/** The guard that meets it: up in front of the face, or the elbows dropped over the ribs. */
export type GuardAnswer = 'high' | 'low'

/** The guard a punch to `height` is met with: the head with the guard up, the body with the elbows down. */
export const guardAnswerOf = (height: PunchHeight): GuardAnswer => (height === 'head' ? 'high' : 'low')

/**
 * Whether a body with `reading` meets a blow `toContact` seconds from its contact: not when the blow comes in less than its reaction time (`late`) or when `roll` (a number in [0, 1)) falls under
 * its error (`misread`); else it `meets` it.
 */
export const readingOutcomeOf = (reading: DefenceReading, toContact: number, roll: number): 'meets' | 'late' | 'misread' =>
  toContact <= reading.reaction ? 'late' : roll < reading.error ? 'misread' : 'meets'

/** The guard a body that reads a punch to `height` raises when `roll` says it misreads it: the other one (it covers the head against a blow to the body, the body against one to the head). */
export const guardRaisedOf = (height: PunchHeight, misread: boolean): GuardAnswer => {
  const right = guardAnswerOf(height)
  return misread ? (right === 'high' ? 'low' : 'high') : right
}

/** The shapes of kick a defence is read from (the sweep goes for the foot, not the trunk). */
export type KickRead = { readonly kind: KickKind; readonly target: 'trunk' | 'ribs' | 'thigh' | 'foot' }

/**
 * What a body that reads a kick does to it: the foot lifted from a sweep; the shin raised to check a front kick or a kick to the thigh (the low kicks, the ones a raised shin reaches); a step back
 * out of the reach of the kicks that go for the trunk or the ribs from the side (the roundhouse and the side kick: the shin cannot check a leg that comes round it).
 */
export const kickAnswerOf = (kick: KickRead): 'lift' | 'check' | 'back' => {
  if (kick.kind === 'sweep') return 'lift'
  if (kick.target === 'thigh' || kick.kind === 'front') return 'check'
  return 'back'
}

/** How long after the contact the slip is held, and how long it takes to come back (seconds, declared: the head is off the line while the fist passes, then returns). */
export const SLIP_HOLD = 0.1
export const SLIP_RETURN = 0.3

/**
 * How far into its slip a body that read a blow is (0 to 1), `seen` seconds after the blow's set-up (the first thing it sees) for a blow whose contact is `toContact` seconds from that set-up
 * (owner, 2026-12-20: the lateral dodge begins with the blow's preparation, not at the impact). It reads the blow for `reading.reaction`, and from then on the head goes off the line, to be all the way
 * off it at the contact; held `SLIP_HOLD`, back in `SLIP_RETURN`. A blow read too late (contact within its reaction) is not slipped: 0 throughout.
 */
export const slipWeightOf = (reading: DefenceReading, toContact: number, seen: number): number => {
  if (toContact <= reading.reaction) return 0
  if (seen <= reading.reaction) return 0
  if (seen < toContact) {
    const u = (seen - reading.reaction) / (toContact - reading.reaction)
    return u * u * (3 - 2 * u)
  }
  const after = seen - toContact - SLIP_HOLD
  if (after <= 0) return 1
  if (after >= SLIP_RETURN) return 0
  const u = after / SLIP_RETURN
  return 1 - u * u * (3 - 2 * u)
}
