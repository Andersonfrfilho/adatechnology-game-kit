/**
 * Swimming, as a body does it in water deeper than its chest (a pool, a pond): it leaves the floor and floats with the head out, strokes where it is told (a crawl
 * when it moves, floating when it does not), dives when it is told to go down and comes back up when let go (the air in the lungs lifts it). Under water the
 * breath runs out, and then the body drowns a little every second until the head is out again. Engine-agnostic and pure: the host hands in the water under the
 * body (its level and its floor, as the terrain's `waterAt` gives them) and moves the body where each step says; climbing out (the pool ladder, the edge) is
 * another mechanic that starts from where this one leaves the body.
 */
import type { Vec3 } from '@adatechnology/game-contracts'

/** `wade` the feet are on the floor (no water, or not deep enough to swim); `surface` it floats with the head out; `under` the head is under water. */
export type SwimMode = 'wade' | 'surface' | 'under'

export interface SwimRules {
  /** Water this deep over the feet, as a share of the eye height, lifts the body off the floor (the chest). */
  readonly chestShare: number
  /** How high the eyes float over the water at rest. */
  readonly eyeAbove: number
  /** How far under the eyes a swimming body reaches: it lies in the water, so the floor stops it this far under the eyes, not at the feet of a body standing. */
  readonly reachUnderEyes: number
  /** Metres a second stroking at the surface (a crawl), and under water. */
  readonly surfaceSpeed: number
  readonly underSpeed: number
  /** Metres a second going down when told to (kicking down), and up when told to. */
  readonly diveSpeed: number
  readonly climbSpeed: number
  /** Metres a second the lungs' air lifts a body let go under water. */
  readonly floatRise: number
  /** How fast the floating body settles at the surface: the stiffness of the water's lift (1/s²) and its damping (1/s). */
  readonly liftStiffness: number
  readonly liftDamping: number
  /** Seconds of breath a body holds under water, and seconds to fill it again with the head out. */
  readonly breathSeconds: number
  readonly refillSeconds: number
  /** Health lost each second a body is under water with no breath left. */
  readonly drownPerSecond: number
  /** Metres swum by one stroke of the arms (the arms and legs move by it). */
  readonly strokeLength: number
}

/** A grown body in still water: it floats with the eyes a hand out of the water (the mouth at it), crawls at about a metre a second and holds its breath half a minute. */
export const SWIM_DEFAULTS: SwimRules = {
  chestShare: 0.72,
  eyeAbove: 0.15,
  reachUnderEyes: 0.45,
  surfaceSpeed: 1.1,
  underSpeed: 0.9,
  diveSpeed: 0.9,
  climbSpeed: 1.1,
  floatRise: 0.3,
  liftStiffness: 30,
  liftDamping: 11,
  breathSeconds: 30,
  refillSeconds: 4,
  drownPerSecond: 8,
  strokeLength: 1.3,
}

/** The water under the body: the height of its top and of its floor there. */
export interface SwimWater {
  readonly level: number
  readonly floor: number
}

export interface SwimInput {
  /** Where the host has the feet now: a wading body is walked by the host and swimming starts from there; swimming, the host has moved it across by the last `velocity`. */
  readonly feet: Vec3
  /** Where to swim on the water, a vector of length 0 to 1 in world `[x, z]`. */
  readonly wish: readonly [number, number]
  /** Go up (a jump key), go down (a crouch key). */
  readonly up: boolean
  readonly down: boolean
}

export interface SwimStep {
  readonly mode: SwimMode
  /** Where the body's feet point is now: the eyes are `eyeHeight` over it, as on land (the body is placed by it), though the swimming body lies in the water. */
  readonly feet: Vec3
  /** The body's speed: across the water and up or down (metres a second). */
  readonly velocity: Vec3
  /** The eyes are under the water's top. */
  readonly eyesUnder: boolean
  /** The breath left, 0 to 1. */
  readonly breath: number
  /** Health lost in this step (drowning), 0 while there is breath or the head is out. */
  readonly drowning: number
  /** Strokes swum so far, with the fraction of the next: the arms and legs move by it; it stays put while the body floats still. */
  readonly stroke: number
}

export interface SwimParams {
  /** Where the feet are when the body comes to the water. */
  readonly from: Vec3
  /** The height of the eyes over the feet. */
  readonly eyeHeight: number
  readonly rules?: Partial<SwimRules>
}

export interface Swim {
  /** One step of `dt` seconds in `water` (null: none under the body). */
  step(dt: number, water: SwimWater | null, input: SwimInput): SwimStep
  readonly state: SwimStep
  /** The body floats or is under water (the host's walk and gravity hold off while it does). */
  readonly swimming: boolean
}

/** Whether water this deep over the floor lifts a body of these eyes off it. Pure. */
export function deepEnoughToSwim(water: SwimWater | null, eyeHeight: number, rules?: Partial<SwimRules>): boolean {
  const r = { ...SWIM_DEFAULTS, ...rules }
  return water !== null && water.level - water.floor >= eyeHeight * r.chestShare
}

/** A body that may swim: it wades on its feet until the water is deep enough, and swims from then on. */
export function createSwim({ from, eyeHeight, rules }: SwimParams): Swim {
  const r = { ...SWIM_DEFAULTS, ...rules }
  const feet: [number, number, number] = [from[0], from[1], from[2]]
  const velocity: [number, number, number] = [0, 0, 0]
  let mode: SwimMode = 'wade'
  let breath = r.breathSeconds
  let stroke = 0
  let state: SwimStep = { mode, feet: [...feet], velocity: [0, 0, 0], eyesUnder: false, breath: 1, drowning: 0, stroke }

  const step = (dt: number, water: SwimWater | null, input: SwimInput): SwimStep => {
    const wishLength = Math.min(1, Math.hypot(input.wish[0], input.wish[1]))
    const wishX = wishLength > 0 ? (input.wish[0] / Math.hypot(input.wish[0], input.wish[1])) * wishLength : 0
    const wishZ = wishLength > 0 ? (input.wish[1] / Math.hypot(input.wish[0], input.wish[1])) * wishLength : 0
    // across the water the host moves the body by `velocity` (its walls and colliders stop it); up and down this places it
    feet[0] = input.feet[0]
    feet[2] = input.feet[2]
    if (mode === 'wade') feet[1] = input.feet[1]
    if (!water || !deepEnoughToSwim(water, eyeHeight, r)) {
      // the floor is in reach again (or there is no water): the body stands and the host walks it
      mode = 'wade'
      velocity[0] = velocity[1] = velocity[2] = 0
    } else {
      // floating, the feet hang this far under the water's top; told to go down the body leaves the surface, let go it rises back to it
      const floatFeet = water.level + r.eyeAbove - eyeHeight
      if (mode === 'wade') {
        mode = 'surface'
        velocity[1] = 0
      }
      if (input.down && !input.up) mode = 'under'
      const speed = mode === 'under' ? r.underSpeed : r.surfaceSpeed
      velocity[0] = wishX * speed
      velocity[2] = wishZ * speed
      if (mode === 'under') {
        velocity[1] = input.down && !input.up ? -r.diveSpeed : input.up && !input.down ? r.climbSpeed : r.floatRise
        // back at the floating height, not held down: it floats again
        if (velocity[1] > 0 && feet[1] + velocity[1] * dt >= floatFeet) mode = 'surface'
      }
      if (mode === 'surface') {
        // the water lifts the body to its floating height as a damped spring: a body that jumps in sinks a little and comes back up, never snapped
        velocity[1] += (r.liftStiffness * (floatFeet - feet[1]) - r.liftDamping * velocity[1]) * dt
      }
      feet[1] += velocity[1] * dt
      // never through the floor (the body lies in the water: the floor stops it under the eyes), never out of the water by more than the floating height
      const lowest = water.floor + r.reachUnderEyes - eyeHeight
      if (feet[1] < lowest) {
        feet[1] = lowest
        if (velocity[1] < 0) velocity[1] = 0
      }
      if (feet[1] > floatFeet && mode === 'under') feet[1] = floatFeet
      stroke += (Math.hypot(velocity[0], velocity[2]) * dt) / r.strokeLength
    }
    const eyesUnder = water !== null && mode !== 'wade' && feet[1] + eyeHeight < water.level
    let drowning = 0
    if (eyesUnder) {
      const held = Math.min(breath, dt)
      breath -= held
      drowning = (dt - held) * r.drownPerSecond
    } else {
      breath = Math.min(r.breathSeconds, breath + (dt * r.breathSeconds) / r.refillSeconds)
    }
    state = { mode, feet: [feet[0], feet[1], feet[2]], velocity: [velocity[0], velocity[1], velocity[2]], eyesUnder, breath: breath / r.breathSeconds, drowning, stroke }
    return state
  }

  return {
    step,
    get state() {
      return state
    },
    get swimming() {
      return mode !== 'wade'
    },
  }
}
