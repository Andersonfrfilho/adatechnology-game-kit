import type { SkillLevel } from './animation-catalogue'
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

/** The reading of each skill (declared; the reaction times are the duel data's: `duel-timing.json`). */
export const DEFENCE_READING: Readonly<Record<SkillLevel, DefenceReading>> = Object.freeze({
  trained: { reaction: 0.15, error: 0.1 },
  untrained: { reaction: 0.22, error: 0.45 },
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
