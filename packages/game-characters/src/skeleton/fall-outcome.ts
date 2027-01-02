import { shoveOutcomeOf, shoveSideOf } from './shove'
import type { ShoveBalance, ShoveBase } from './shove'

/**
 * How far a fall goes (owner, 2026-12-20: "pode ter quedas onde ele cai de 4 e consegue subir novamente, e outras quedas completas"): a body that keeps some tone catches itself on the hands
 * and knees (`partial`: the trunk never reaches the floor, it gets straight up from there), or goes all the way down (`complete`). The energy of the push, the sweep or the bump, how the body
 * stood and how tired it was, and the fall's seed decide it: deterministic, the same request and seed give the same outcome. A knockout is always complete (nothing holds the body up). A
 * partial fall goes forward onto the hands: thrown back or to a side the body goes down (sits, lies on its side) as before. A sweep is always complete: it takes the feet out ahead, so the
 * body goes down on its back or a side (`SWEEP_CLIPS`), never forward onto the hands (review, 2026-12-21: 10% of sweeps ended on the hands and knees, falling face first).
 */
export type FallOutcome = 'partial' | 'complete'

/** The numbers of the outcome (CHOSEN, no source gives them): the chance a fall is complete for each cause, how the energy and the balance raise it. */
export const FALL_OUTCOME_RULES = {
  /** A shove or a bump that fells: the chance at the threshold and what the push over it adds (up to twice the threshold), more when it is hard (a weak one tends to be partial). */
  shove: { base: 0.1, over: 0.4, hard: 0.3 },
  /** What tiredness (0 to 1) adds. */
  tired: 0.25,
  /** What the stance adds: a guard holds the body, one leg or a turned body goes down further. */
  stance: { guard: -0.1, standing: 0, 'one-leg': 0.2, turned: 0.15 } as Readonly<Record<ShoveBase, number>>,
} as const

/** What `fallOutcomeOf` reads of a fall asked for (a subset of `FallRequest`). */
export type FallOutcomeRequest = {
  readonly direction: readonly [number, number]
  readonly cause: 'sweep' | 'shove' | 'knockout' | 'bump' | 'groin'
  readonly energy: number
  readonly balance?: ShoveBalance
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

/** The chance (0 to 1) that a fall for `request` goes all the way down (`FALL_OUTCOME_RULES`); 1 for a knockout, a sweep, a kick in the groin and a body thrown back or to a side. */
export const completeChanceOf = (request: FallOutcomeRequest): number => {
  if (request.cause === 'knockout' || request.cause === 'sweep' || request.cause === 'groin') return 1
  const balance = request.balance ?? { base: 'standing', tiredness: 0 }
  const lean = FALL_OUTCOME_RULES.tired * clamp01(balance.tiredness) + FALL_OUTCOME_RULES.stance[balance.base]
  // a shove or a bump: only one that throws the body forward can end on its hands
  if (shoveSideOf(request.direction) !== 'forward') return 1
  const outcome = shoveOutcomeOf(request.energy, request.direction, balance)
  const rules = FALL_OUTCOME_RULES.shove
  return clamp01(rules.base + rules.over * clamp01(outcome.ratio - 1) + (outcome.hard ? rules.hard : 0) + lean)
}

/** The outcome of a fall for `request` with seed `seed` (0 to 1, `fallSeedOf`): complete when the seed's draw falls under `completeChanceOf`. The draw is the seed spread again, so it does not follow the motion's own variation. */
export const fallOutcomeOf = (request: FallOutcomeRequest, seed: number): FallOutcome => {
  const x = Math.sin(seed * 91.3458 + 4.1983) * 23421.631
  const draw = x - Math.floor(x)
  return draw < completeChanceOf(request) ? 'complete' : 'partial'
}

/**
 * How a body gets up after a fall (owner, 2026-12-21): `firm`, through the full squat on both flat feet and up on that base (a rested, strong body); `one-leg`, one leg after the other: the half
 * kneel, the hand pushing on the front thigh, up over the front leg and the back foot brought to it after ("quando estamos cansados, ou pessoas que não têm muita força, usam uma perna depois a
 * outra"). A knockout always rises on one leg.
 */
export type RiseForm = 'firm' | 'one-leg'

/**
 * The numbers of the choice (CHOSEN, no source gives them): `oneLeg`, the share of the rises on one leg of a rested, middle-aged, medium body (owner, 2026-12-21: "com uma perna de apoio na
 * maioria das vezes", the firm rise on both feet looked odd: about 4 in 5 one leg after the other, 1 in 5 on both feet); the tiredness (0 to 1, `ShoveBalance.tiredness`: a game reads it off
 * the body's stamina, `tirednessOf` of `game-player`) over which the rest of the firm rises go one-leg, and the same for the age (the strength to rise from the floor falls with age: past 55
 * more people push off one leg and a hand); what the build adds (a weak body tends to one leg, a strong one to the firm rise); and the chance that a one-leg rise wobbles (`wobble`: the
 * front knee gives for a moment, the owner's "pode até simular às vezes uma bambeada"): `rested` of them rested, `tired` more at full tiredness.
 */
export const RISE_FORM_RULES = {
  oneLeg: 0.8,
  tired: [0.3, 0.7] as const,
  age: [55, 80] as const,
  muscularity: { weak: 0.25, medium: 0, strong: -0.15 } as Readonly<Record<'weak' | 'medium' | 'strong', number>>,
  wobble: { rested: 0.1, tired: 0.4 },
} as const

/** What `riseFormOf` reads of the body that rises: its age and its build (`BodyMeasures`). */
export type RiseBody = { readonly age: number; readonly muscularity?: 'weak' | 'medium' | 'strong' }

const ramp = (x: number, [from, to]: readonly [number, number]): number => clamp01((x - from) / (to - from))
/** A draw 0 to 1 of `seed` salted with `salt` (spread again: it does not follow the outcome's own draw). */
const drawOf = (seed: number, salt: number): number => {
  const x = Math.sin(seed * salt + 1.7319) * 43758.5453
  return x - Math.floor(x)
}

/** The chance (0 to 1) that body `body` rises from a fall for `request` on one leg (`RISE_FORM_RULES`): 1 after a knockout. */
export const oneLegChanceOf = (request: FallOutcomeRequest, body: RiseBody): number => {
  if (request.cause === 'knockout') return 1
  const rules = RISE_FORM_RULES
  return clamp01(rules.oneLeg + (1 - rules.oneLeg) * (ramp(request.balance?.tiredness ?? 0, rules.tired) + ramp(body.age, rules.age)) + rules.muscularity[body.muscularity ?? 'medium'])
}

/** How body `body` rises from a fall for `request` with seed `seed` (0 to 1, `fallSeedOf`), and whether a one-leg rise wobbles on the way: deterministic, the same request, body and seed give the same. */
export const riseFormOf = (request: FallOutcomeRequest, body: RiseBody, seed: number): { readonly form: RiseForm; readonly wobble: boolean } => {
  const form: RiseForm = drawOf(seed, 57.913) < oneLegChanceOf(request, body) ? 'one-leg' : 'firm'
  const wobble = form === 'one-leg' && drawOf(seed, 13.177) < RISE_FORM_RULES.wobble.rested + RISE_FORM_RULES.wobble.tired * clamp01(request.balance?.tiredness ?? 0)
  return { form, wobble }
}
