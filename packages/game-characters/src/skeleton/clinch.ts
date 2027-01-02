/**
 * The standing clinch (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): what `closeActionOf` calls a `grab`. One body holds the other
 * for a moment, both sway and shuffle together, and it always ends: by a shove, by a knee to the belly, by letting go, or by the one held breaking out. Pure rule and clock, no pose
 * (`clinch-pose.ts`) and no drawing. It draws no luck of its own: `roll` is the caller's seeded number.
 *
 * Nothing is measured: every number of `CLINCH` is CHOSEN, and a game passes its own.
 */
export type ClinchEnding = 'shove' | 'knee' | 'release' | 'broken'
/** `reach` the arms go round, `hold`, `knee` (the knee goes up and in), `leave` the two part, `over`. */
export type ClinchPhase = 'reach' | 'hold' | 'knee' | 'leave' | 'over'

export type ClinchRules = {
  /** Seconds the arms take to go round, the hold lasts (the shortest and the longest), the knee takes to its contact and stays in, and the two take to part. */
  readonly reach: number
  readonly hold: readonly [number, number]
  readonly knee: number
  readonly kneeStays: number
  readonly leave: number
  /** How much of the parting the arms stay as they were before they go back: let go, and pushed off. */
  readonly keeps: readonly [number, number]
  /** How a hold nobody breaks ends: the share of the shove, the rest is a knee. A spent body (`spent` of tiredness on) has no knee in it. It never just opens its arms (`release` is only `letGo`). */
  readonly shove: number
  readonly spent: number
  /** Seconds a fresh body as strong as the one that holds it takes to break out; it takes longer the more tired it is than the other and the weaker. */
  readonly breakOut: number
  /** What each press of somebody held takes off the hold (1 breaks it), fresh and spent. */
  readonly press: readonly [number, number]
}
export const CLINCH: ClinchRules = Object.freeze({
  reach: 0.5,
  hold: [1, 2.2] as const,
  knee: 0.34,
  kneeStays: 0.1,
  leave: 0.85,
  keeps: [0.38, 0.5] as const,
  shove: 0.55,
  spent: 0.85,
  breakOut: 1.7,
  press: [0.4, 0.25] as const,
})

export type ClinchFighter = {
  /** 0 fresh to 1 spent (`FightVitals.tiredness()`). */
  readonly tiredness: number
  /** Against a grown man of 1.76 m in his prime, 1. */
  readonly strength: number
}
/** How strong a body is for a hold, by its size, its sex and its age. */
export const clinchStrengthOf = (body: { readonly stature: number; readonly sex: 'male' | 'female'; readonly age: number }): number =>
  (body.stature / 1.76) ** 2 * (body.sex === 'female' ? 0.72 : 1) * (1 - 0.4 * Math.max(0, Math.min(1, (body.age - 45) / 35)))

export type ClinchPlan = {
  readonly seconds: number
  readonly ending: ClinchEnding
  /** Who ends it (default: the holder, or the one held when it is `broken`). */
  readonly by?: 0 | 1
}
/** How long the hold lasts and how it ends. `rolls`: two numbers from 0 to 1. */
export const clinchPlanOf = (params: { readonly holder: ClinchFighter; readonly held: ClinchFighter; readonly rolls: readonly [number, number]; readonly rules?: ClinchRules }): ClinchPlan => {
  const { holder, held, rolls, rules = CLINCH } = params
  const seconds = rules.hold[0] + (rules.hold[1] - rules.hold[0]) * rolls[0]
  const effort = (body: ClinchFighter): number => Math.max(0.1, body.strength * (1 - 0.6 * body.tiredness))
  const breaks = (rules.breakOut * effort(holder)) / effort(held)
  if (breaks < seconds) return { seconds: Math.max(rules.hold[0], breaks), ending: 'broken' }
  const ending = holder.tiredness >= rules.spent || rolls[1] < rules.shove ? 'shove' : 'knee'
  return { seconds, ending }
}

export type ClinchEvent = 'held' | 'knee' | 'parted' | 'over'
export type Clinch = {
  readonly phase: ClinchPhase
  /** Seconds in the phase. */
  readonly t: number
  readonly ending: ClinchEnding
  /** Who knees and who shoves the other away: the holder (0) unless the other broke out by it (1). */
  readonly by: 0 | 1
  /** How much of the hold is on (0 to 1): the arms on the other. */
  readonly grip: number
  /** How far the two have parted (0 to 1). */
  readonly parted: number
  /** How far in the knee is (0 to 1). */
  readonly knee: number
  /** Seconds the knee takes back down as the two part. */
  readonly lowers: number
  /** Seconds the arms take to go round. */
  readonly reaches: number
  /** Seconds the two take to part. */
  readonly leaves: number
  /** How hard the one held struggles now, -1 to 1: to one side and the other. */
  readonly struggle: number
  /** `dt` seconds on: what happened in them (the array is reused). */
  step(dt: number): readonly ClinchEvent[]
  /** The one held (or `by`) pulls once: it breaks out when it has pulled enough. `tiredness` its own. */
  pull(tiredness: number, by?: 0 | 1): void
  /** The one held (or `by`) breaks out now by a knee or a shove of its own, as soon as its arms are up. */
  breakBy(how: 'knee' | 'shove', by?: 0 | 1): void
  /** It ends now, whatever it was at: the two part (`leave`). */
  letGo(): void
}

const smooth = (x: number): number => {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}
/** The most of a frame the clock takes at a time: a long one goes through every moment of it. */
const TICK = 1 / 60
/** The struggle comes and goes with this time, seconds. */
const STRAIN = 0.12
/** The bodies are apart by this much of the parting: the arms go back after them. */
const PARTS = 0.8

export const createClinch = (plan: ClinchPlan, rules: ClinchRules = CLINCH): Clinch => {
  let phase: ClinchPhase = 'reach'
  let t = 0
  let clock = 0
  let ending = plan.ending
  let by: 0 | 1 = plan.by ?? (plan.ending === 'broken' ? 1 : 0)
  let grip = 0
  let from = 0
  let pulled = 0
  /** How much the one held struggles: comes in with the hold and dies out after it. */
  let strain = 0
  let wanted: 'knee' | 'shove' | null = null
  let breaker: 0 | 1 = 1
  /** The knee as the two began to part. */
  let kneeAt = 0
  const lowers = rules.leave * 0.55
  const events: ClinchEvent[] = []
  const go = (to: ClinchPhase): void => {
    kneeAt = kneeOf()
    phase = to
    t = 0
    from = grip
  }
  const kneeOf = (): number => (phase === 'knee' ? smooth(t / rules.knee) : phase === 'leave' ? kneeAt * (1 - smooth(t / lowers)) : 0)
  const tick = (dt: number): void => {
    clock += dt
    t += dt
    strain += ((phase === 'hold' ? 1 : 0) - strain) * (1 - Math.exp(-dt / STRAIN))
    if (phase === 'reach') {
      grip = smooth(t / rules.reach)
      if (t < rules.reach) return
      go('hold')
      events.push('held')
    } else if (phase === 'hold') {
      grip = 1
      if (pulled >= 1 || wanted) {
        ending = wanted === 'knee' ? 'knee' : 'broken'
        by = breaker
      } else if (t < plan.seconds) return
      if (ending !== 'knee') events.push('parted')
      go(ending === 'knee' ? 'knee' : 'leave')
    } else if (phase === 'knee') {
      const before = t - dt
      if (before < rules.knee && t >= rules.knee) events.push('knee')
      if (t < rules.knee + rules.kneeStays) return
      go('leave')
      events.push('parted')
    } else if (phase === 'leave') {
      // a shove keeps the palms on until the arms are out
      const late = rules.keeps[ending === 'release' ? 0 : 1]
      grip = from * (1 - smooth((t / rules.leave - late) / (1 - late)))
      if (t < rules.leave) return
      grip = 0
      go('over')
      events.push('over')
    }
  }
  return {
    get phase() { return phase },
    get t() { return t },
    get ending() { return ending },
    get by() { return by },
    get grip() { return grip },
    get parted() { return phase === 'over' ? 1 : phase === 'leave' ? smooth(t / (rules.leave * PARTS)) : 0 },
    get knee() { return kneeOf() },
    lowers,
    reaches: rules.reach,
    leaves: rules.leave,
    get struggle() {
      // two beats that never meet
      return strain * (0.65 * Math.sin(clock * 7.3) + 0.35 * Math.sin(clock * 11.9))
    },
    step(dt) {
      events.length = 0
      for (let left = dt; left > 1e-9 && phase !== 'over'; left -= TICK) tick(Math.min(left, TICK))
      return events
    },
    pull(tiredness, who = 1) {
      if (phase !== 'reach' && phase !== 'hold') return
      if (!wanted) breaker = who
      pulled += rules.press[0] + (rules.press[1] - rules.press[0]) * Math.max(0, Math.min(1, tiredness))
    },
    breakBy(how, who = 1) {
      if (wanted || (phase !== 'reach' && phase !== 'hold')) return
      wanted = how
      breaker = who
    },
    letGo() {
      if (phase === 'leave' || phase === 'over') return
      ending = 'release'
      go('leave')
    },
  }
}
