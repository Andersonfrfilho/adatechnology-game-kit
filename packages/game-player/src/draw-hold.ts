/**
 * Holding a bow at full draw (owner, 2026-12-08): the arm that holds the string back works the whole time, and a long hold tires it. The work is the force held over the
 * most the archer's arm holds (`holdN`, from the strength): a 40 lb recurve (178 N at full draw) is half of an average archer's 330 N, a compound bow lets off 75 % of
 * its 60 lb peak at full draw (67 N) and tires the arm a third as fast. Held at the arm's full force the arm gives out in `enduranceSeconds` (6 s: Rohmert's curve of
 * static work at 100 % of the maximal force); at a share of it, that much longer.
 *
 * The aim holds steady for the first `steadyShare` of that endurance (about 3 s with the recurve, as archers loose within 2 to 4 s of reaching full draw); then the
 * tired muscles shake and the bore wanders, slowly and unevenly, more the more tired the arm, up to `maxSwayRad` when it gives out. Past that the arm no longer keeps the
 * full draw: the string pulls the hand forward (`creepPerFatigue` of the draw for each endurance past it, down to `minDraw`), and the arrow takes less of the bow's
 * energy. Letting the string down or loosing rests the arm, which comes back with `recoverySeconds` (an exponential: two thirds rested in that time).
 *
 * The sway is two channels (pitch, yaw) of smooth value noise, seeded: the same seed and the same steps give the same sway. Nothing is allocated per step.
 */
import defaults from './data/defaults.json'

export interface DrawHoldRules {
  /** The most force (N) an archer of strength `strengthBase` holds a string back with at full draw. */
  readonly holdN: number
  /** The strength attribute `holdN` is for, and the share of it each point above or below adds or takes. */
  readonly strengthBase: number
  readonly strengthPerPoint: number
  /** Seconds the arm holds its full force before it gives out (static work at 100 % of the maximal force). */
  readonly enduranceSeconds: number
  /** The share of the endurance the aim stays steady for. */
  readonly steadyShare: number
  /** How far (rad) the bore wanders when the arm gives out. */
  readonly maxSwayRad: number
  /** The tremor's knots per second (the shake) and the slow drift's (the wander of the whole arm). */
  readonly shakeHz: number
  readonly driftHz: number
  /** The drift's share of the sway, the shake has the rest. */
  readonly driftShare: number
  /** Seconds the sway takes to follow the arm (it fades this fast when the string is let down). */
  readonly settleSeconds: number
  /** The share of the draw lost per endurance held past giving out, and the least of the draw the arm still keeps. */
  readonly creepPerFatigue: number
  readonly minDraw: number
  /** Seconds the arm takes to rest (two thirds of the tiredness gone), with the string let down. */
  readonly recoverySeconds: number
}

export const DRAW_HOLD_DEFAULTS: DrawHoldRules = {
  holdN: 330,
  strengthBase: 5,
  strengthPerPoint: 0.06,
  enduranceSeconds: 6,
  steadyShare: 0.27,
  maxSwayRad: 0.02,
  shakeHz: 2.5,
  driftHz: 0.6,
  driftShare: 0.4,
  settleSeconds: 0.15,
  creepPerFatigue: 1,
  minDraw: 0.6,
  recoverySeconds: 5,
}

/** The most force (N) an archer of `strength` holds a string back with. */
export const archerHoldN = (strength: number = defaults.attributes.strength, rules: DrawHoldRules = DRAW_HOLD_DEFAULTS): number =>
  rules.holdN * Math.max(0.1, 1 + (strength - rules.strengthBase) * rules.strengthPerPoint)

/** Seconds a string held with `heldN` stays steady in the hand of an archer holding at most `holdN`: the steady share of the endurance at that load. */
export const steadyHoldSeconds = (heldN: number, holdN: number, rules: DrawHoldRules = DRAW_HOLD_DEFAULTS): number =>
  heldN > 0 ? (rules.steadyShare * rules.enduranceSeconds * holdN) / heldN : Number.POSITIVE_INFINITY

export interface DrawHold {
  /** How tired the arm is: 0 rested, 1 it gives out (and more, held past it). */
  readonly fatigue: number
  /** The bore's wander now (rad): up and down, and to the side. */
  readonly swayPitch: number
  readonly swayYaw: number
  /** What the sway moved in the last step (rad), for a host that turns its view by it. */
  readonly turnPitch: number
  readonly turnYaw: number
  /** The share of the full draw the arm keeps, 1 until it gives out. */
  readonly draw: number
  /** One step of `dt` seconds holding the string back with `heldN` newtons (0: let down, the arm rests). */
  step(dt: number, heldN: number): void
  /** Rested, steady and at full draw again. */
  reset(): void
}

export interface DrawHoldOptions {
  readonly seed?: number
  /** The archer's strength attribute (the player's default when left out). */
  readonly strength?: number
  readonly rules?: Partial<DrawHoldRules>
}

/** A hash of `index` on `seed` to 0..1 (no state: any knot of the noise is drawn on its own). */
const knot = (seed: number, index: number): number => {
  let h = Math.imul(seed ^ Math.imul(index | 0, 0x9e3779b1), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth value noise in -1..1 at `x` knots: the seeded knots joined by smoothstep. */
const noise = (seed: number, x: number): number => {
  const i = Math.floor(x)
  const f = x - i
  const s = f * f * (3 - 2 * f)
  const a = knot(seed, i)
  return 2 * (a + (knot(seed, i + 1) - a) * s) - 1
}

export const createDrawHold = (options: DrawHoldOptions = {}): DrawHold => {
  const rules: DrawHoldRules = { ...DRAW_HOLD_DEFAULTS, ...options.rules }
  const holdN = archerHoldN(options.strength, rules)
  const seed = (options.seed ?? 1) >>> 0
  const seeds = [knot(seed, 1) * 4294967296, knot(seed, 2) * 4294967296, knot(seed, 3) * 4294967296, knot(seed, 4) * 4294967296].map((s) => s >>> 0) as [number, number, number, number]
  let fatigue = 0
  let amplitude = 0
  let clock = 0
  const state = { fatigue: 0, swayPitch: 0, swayYaw: 0, turnPitch: 0, turnYaw: 0, draw: 1 }
  const swayOf = (pitchSeed: number, driftSeed: number): number =>
    amplitude * ((1 - rules.driftShare) * noise(pitchSeed, clock * rules.shakeHz) + rules.driftShare * noise(driftSeed, clock * rules.driftHz))
  return {
    get fatigue() {
      return state.fatigue
    },
    get swayPitch() {
      return state.swayPitch
    },
    get swayYaw() {
      return state.swayYaw
    },
    get turnPitch() {
      return state.turnPitch
    },
    get turnYaw() {
      return state.turnYaw
    },
    get draw() {
      return state.draw
    },
    step(dt, heldN) {
      if (!(dt > 0)) {
        state.turnPitch = 0
        state.turnYaw = 0
        return
      }
      clock += dt
      // held: the load over the arm's force wears the endurance down; let down: the arm rests
      if (heldN > 0) fatigue += ((heldN / holdN) * dt) / rules.enduranceSeconds
      else fatigue *= Math.exp(-dt / rules.recoverySeconds)
      const tired = heldN > 0 ? Math.max(0, Math.min(1, (fatigue - rules.steadyShare) / (1 - rules.steadyShare))) : 0
      amplitude += (rules.maxSwayRad * tired - amplitude) * (1 - Math.exp(-dt / rules.settleSeconds))
      const pitch = swayOf(seeds[0], seeds[1])
      const yaw = swayOf(seeds[2], seeds[3])
      state.turnPitch = pitch - state.swayPitch
      state.turnYaw = yaw - state.swayYaw
      state.swayPitch = pitch
      state.swayYaw = yaw
      state.fatigue = fatigue
      state.draw = heldN > 0 ? Math.max(rules.minDraw, 1 - rules.creepPerFatigue * Math.max(0, fatigue - 1)) : 1
    },
    reset() {
      fatigue = 0
      amplitude = 0
      clock = 0
      state.fatigue = 0
      state.swayPitch = 0
      state.swayYaw = 0
      state.turnPitch = 0
      state.turnYaw = 0
      state.draw = 1
    },
  }
}
