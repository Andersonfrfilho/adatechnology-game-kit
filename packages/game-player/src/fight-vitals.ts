/**
 * A body's vitals in a fist fight (owner, 2026-12-19: "lutando sério até um cair desmaiado"): health, stamina and the stun that piles up with blows to the head, for any body that fights (the
 * player's and a person of the game alike). Pure and allocation-free per step; the numbers are one exported object (`FIGHT_VITALS_DEFAULTS`) a game patches.
 *
 * It reuses the player's body: the most health and stamina come from the sheet (`deriveVitals`, the team game's `DERIV`: 100 and 90 at every attribute 5), throwing a blow costs what a melee
 * swing costs the player (`numbers.meleeCostLight` a punch, `meleeCostHeavy` a kick) and the stamina comes back at the player's rate (`regenStill` out of the fight, a share of `regenMoving` in it).
 *
 * What is chosen here and not measured (no source opened gives them for a game): the health a blow takes by where it lands, how much a block absorbs, the stun a blow to the head adds, the
 * share of stamina under which the body tires, and the knockout threshold. The ORDER of the blows' force is measured: peak punch force on an instrumented head, Olympic boxers (Walilko,
 * Viano, Bir. Biomechanics of the head for Olympic boxer punches to the face. Br J Sports Med 2005;39:710-719): hook 4405 N, straight (cross) 3427 N, uppercut 2445 N; the caller passes a
 * blow's force as a share of the strongest (`FightBlow.force`).
 */
import { PLAYER_DEFAULTS, deriveVitals } from './player'
import type { Attributes } from './types'

/** Where a blow lands: the face (`head`), the stomach, the ribs, the thigh (a low kick). */
export type FightZone = 'head' | 'stomach' | 'ribs' | 'thigh'
/** What spends stamina: throwing a punch or a kick, blocking a blow, slipping one. */
export type FightEffort = 'punch' | 'kick' | 'block' | 'dodge'
/** What laid the body out: the stun past its threshold, or no health left. */
export type KnockoutCause = 'stun' | 'health'

export type FightVitalsRules = {
  /** Health a blow at full force (`force` 1) takes, by where it lands (chosen: the head and the ribs hurt most, a thigh least). */
  readonly damage: Readonly<Record<FightZone, number>>
  /** Share of a blow's health and stamina a block takes off (chosen: "o bloqueio absorve quase tudo"). */
  readonly blockAbsorb: number
  /** Share of a blow's stun a block takes off (a blocked blow to the head still rocks it a little). */
  readonly blockStunAbsorb: number
  /** Stamina each effort costs: a punch and a kick are the player's melee costs (`meleeCostLight`, `meleeCostHeavy`), a block and a slip are chosen. */
  readonly cost: Readonly<Record<FightEffort, number>>
  /** Stamina a landed blow knocks out of the body at full force, by where it lands (a blow to the stomach winds it). */
  readonly winded: Readonly<Record<FightZone, number>>
  /** Stamina back a second out of the fight (the player's `regenStill`) and in it (a quarter of the player's `regenMoving`: chosen, so a bout of half a minute tires). */
  readonly regenStill: number
  readonly regenFight: number
  /** Under this share of its stamina the body tires: its guard drops and its blows slow, all the way at 0. */
  readonly tiredBelow: number
  /** At full tiredness: how much slower its blows go (share of their speed lost) and how much lower its guard is (share of its block chance lost). */
  readonly tiredSlow: number
  readonly tiredGuard: number
  /** Stun a blow to the head adds at full force; another within `comboSeconds` of the last one that landed adds `comboFactor` times as much ("golpes seguidos"). */
  readonly stunPerHead: number
  readonly comboSeconds: number
  readonly comboFactor: number
  /** Stun lost a second once `stunHold` seconds passed since the last blow to the head. */
  readonly stunDecay: number
  readonly stunHold: number
  /** The stun that lays the body out (it is 0 to this). */
  readonly knockoutStun: number
  /** What the body wakes up with after a knockout: shares of its most health (at least) and stamina. */
  readonly wakeHealth: number
  readonly wakeStamina: number
}

const numbers = PLAYER_DEFAULTS.numbers

/** The numbers of a fist fight (see the file's comment for what is reused, measured and chosen). */
export const FIGHT_VITALS_DEFAULTS: FightVitalsRules = Object.freeze({
  damage: Object.freeze({ head: 14, stomach: 10, ribs: 12, thigh: 7 }),
  blockAbsorb: 0.85,
  blockStunAbsorb: 0.9,
  cost: Object.freeze({ punch: numbers.meleeCostLight, kick: numbers.meleeCostHeavy, block: 3, dodge: 4 }),
  winded: Object.freeze({ head: 2, stomach: 10, ribs: 6, thigh: 3 }),
  regenStill: numbers.regenStill,
  regenFight: numbers.regenMoving * 0.25,
  tiredBelow: 0.3,
  tiredSlow: 0.35,
  tiredGuard: 0.6,
  stunPerHead: 0.35,
  comboSeconds: 2.5,
  comboFactor: 1.6,
  stunDecay: 0.06,
  stunHold: 1.5,
  knockoutStun: 1,
  wakeHealth: 0.25,
  wakeStamina: 0.5,
})

/** A blow on the body: where it lands, how hard (0 to 1, a share of the strongest blow: `force`), and whether the guard took it. */
export type FightBlow = { readonly zone: FightZone; readonly force: number; readonly blocked: boolean }

/** What a blow did: health and stamina it took, stun it added, and the knockout it caused (null: still up). */
export type FightBlowResult = { readonly damage: number; readonly stamina: number; readonly stun: number; readonly knockout: KnockoutCause | null }

export type FightVitalsState = {
  health: number
  stamina: number
  stun: number
  /** Laid out (until `wake`), and why. */
  knockedOut: boolean
  cause: KnockoutCause | null
  /** Seconds since the last blow to the head landed (the combo and the stun's hold read it). */
  sinceHead: number
  /** Blows landed on the body and, of them, to the head; blows its guard took. */
  taken: number
  headTaken: number
  blocked: number
}

export type FightVitals = {
  readonly state: FightVitalsState
  readonly maxHealth: number
  readonly maxStamina: number
  readonly rules: FightVitalsRules
  /** Pays the stamina of `effort`: false (and nothing paid) when there is not enough of it, or the body is out. */
  spend(effort: FightEffort): boolean
  /** Whether the body has the stamina for `effort` now. */
  canAfford(effort: FightEffort): boolean
  /** A blow lands on the body (blocked or not): the health, stamina and stun it takes, and the knockout. */
  take(blow: FightBlow): FightBlowResult
  /** `dt` seconds: the stamina comes back (`fighting`: at the fight's rate), the stun wears off. */
  step(dt: number, fighting: boolean): void
  /** How tired the body is, 0 (fresh) to 1 (no stamina left): `tiredBelow`. */
  tiredness(): number
  /** The share of its speed its blows keep (1 fresh, `1 - tiredSlow` spent). */
  speed(): number
  /** The share of its block chance its guard keeps (1 fresh, `1 - tiredGuard` spent). */
  guard(): number
  /** Wakes from a knockout: stun gone, at least `wakeHealth` of its health and `wakeStamina` of its stamina. */
  wake(): void
  /** Back to fresh. */
  reset(): void
}

export type FightVitalsOptions = {
  /** The body's sheet (default every attribute 5: `PLAYER_DEFAULTS.attributes`): its most health and stamina (`deriveVitals`). */
  readonly attributes?: Partial<Attributes>
  readonly rules?: Partial<FightVitalsRules>
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))

/** How tired a body with `stamina` of `maxStamina` is (0 to 1) under `rules`. */
export const tirednessOf = (params: { readonly stamina: number; readonly maxStamina: number; readonly rules?: FightVitalsRules }): number => {
  const rules = params.rules ?? FIGHT_VITALS_DEFAULTS
  return clamp01((rules.tiredBelow - params.stamina / params.maxStamina) / rules.tiredBelow)
}

/**
 * What blow `blow` does to a body in `state` (pure: nothing changes): the health and stamina it takes (a block takes `blockAbsorb` off both), the stun it adds (a blow to the head, more in a
 * combination: `comboFactor`), and the knockout it causes.
 */
export const fightBlowOf = (params: { readonly state: Readonly<FightVitalsState>; readonly blow: FightBlow; readonly rules?: FightVitalsRules }): FightBlowResult => {
  const { state, blow } = params
  const rules = params.rules ?? FIGHT_VITALS_DEFAULTS
  const force = clamp01(blow.force)
  const kept = blow.blocked ? 1 - rules.blockAbsorb : 1
  const damage = Math.min(state.health, rules.damage[blow.zone] * force * kept)
  const stamina = Math.min(state.stamina, rules.winded[blow.zone] * force * kept)
  let stun = 0
  if (blow.zone === 'head') {
    const combo = !blow.blocked && state.headTaken > 0 && state.sinceHead <= rules.comboSeconds ? rules.comboFactor : 1
    stun = rules.stunPerHead * force * combo * (blow.blocked ? 1 - rules.blockStunAbsorb : 1)
  }
  const knockout: KnockoutCause | null = state.knockedOut ? null : state.health - damage <= 1e-9 ? 'health' : state.stun + stun >= rules.knockoutStun ? 'stun' : null
  return { damage, stamina, stun, knockout }
}

export function createFightVitals(options: FightVitalsOptions = {}): FightVitals {
  const rules: FightVitalsRules = { ...FIGHT_VITALS_DEFAULTS, ...options.rules }
  const derived = deriveVitals({ ...PLAYER_DEFAULTS.attributes, ...options.attributes })
  const maxHealth = derived.maxHealth
  const maxStamina = derived.maxStamina
  const fresh = (): FightVitalsState => ({ health: maxHealth, stamina: maxStamina, stun: 0, knockedOut: false, cause: null, sinceHead: Infinity, taken: 0, headTaken: 0, blocked: 0 })
  const state = fresh()
  const tiredness = (): number => tirednessOf({ stamina: state.stamina, maxStamina, rules })
  return {
    state,
    maxHealth,
    maxStamina,
    rules,
    canAfford: (effort) => !state.knockedOut && state.stamina >= rules.cost[effort],
    spend(effort) {
      if (state.knockedOut || state.stamina < rules.cost[effort]) return false
      state.stamina -= rules.cost[effort]
      return true
    },
    take(blow) {
      const result = fightBlowOf({ state, blow, rules })
      state.health -= result.damage
      state.stamina -= result.stamina
      state.stun = Math.min(rules.knockoutStun, state.stun + result.stun)
      if (blow.blocked) state.blocked++
      else {
        state.taken++
        if (blow.zone === 'head') {
          state.headTaken++
          state.sinceHead = 0
        }
      }
      if (result.knockout) {
        state.knockedOut = true
        state.cause = result.knockout
        state.health = Math.max(0, state.health)
      }
      return result
    },
    step(dt, fighting) {
      if (dt <= 0) return
      state.sinceHead += dt
      if (state.knockedOut) return
      state.stamina = Math.min(maxStamina, state.stamina + (fighting ? rules.regenFight : rules.regenStill) * dt)
      if (state.sinceHead > rules.stunHold) state.stun = Math.max(0, state.stun - rules.stunDecay * dt)
    },
    tiredness,
    speed: () => 1 - rules.tiredSlow * tiredness(),
    guard: () => 1 - rules.tiredGuard * tiredness(),
    wake() {
      state.knockedOut = false
      state.cause = null
      state.stun = 0
      state.health = Math.max(state.health, rules.wakeHealth * maxHealth)
      state.stamina = Math.max(state.stamina, rules.wakeStamina * maxStamina)
    },
    reset() {
      Object.assign(state, fresh())
    },
  }
}
