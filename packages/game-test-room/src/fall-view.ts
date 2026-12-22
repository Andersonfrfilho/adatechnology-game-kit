/** How far a falling view tips up or down (radians from the level): never the whole sky, never straight down. */
export const FALL_PITCH_MAX = 1.05
/** How far it rolls onto one side lying, radians. */
export const FALL_ROLL = 0.35
/** The fastest the fall turns the view in pitch and in roll, each (radians per second): 5° each in a 0.05 s frame. */
export const FALL_TURN_RATE = 1.75
/** How fast the view goes after where the fall has it (per second), under the limit above. */
const FALL_EASE = 10

export type FallViewState = {
  /** The pitch the player looks at (radians, positive up). */
  readonly look: number
  /** How far down the body is, 0 on its feet to 1 lying. */
  readonly fallen: number
  /** The elevation of the body's head (radians, positive up), null when the body does not say. */
  readonly head: number | null
  /** Pitched onto its face (used only without `head`). */
  readonly faceDown: boolean
  readonly rollSide: number
}

export type FallView = {
  /** What the fall adds to the view's pitch and roll now, radians. */
  readonly pitch: number
  readonly roll: number
  step(dt: number, state: FallViewState): void
  reset(): void
}

/**
 * The turn a fall gives the first-person view: it goes where the body's head faces (the sky only when the head is turned up), eased and never faster than `FALL_TURN_RATE`.
 * Without a head to follow it tips to `FALL_PITCH_MAX`, up on the back and down on the face.
 */
export const createFallView = (): FallView => {
  let pitch = 0
  let roll = 0
  const toward = (from: number, to: number, dt: number): number => {
    const limit = FALL_TURN_RATE * dt
    const next = from + Math.max(-limit, Math.min(limit, (to - from) * Math.min(1, dt * FALL_EASE)))
    return Math.abs(next) < 1e-4 && to === 0 ? 0 : next
  }
  return {
    get pitch() {
      return pitch
    },
    get roll() {
      return roll
    },
    step(dt, { look, fallen, head, faceDown, rollSide }) {
      const faces = Math.max(-FALL_PITCH_MAX, Math.min(FALL_PITCH_MAX, head ?? (faceDown ? -FALL_PITCH_MAX : FALL_PITCH_MAX)))
      pitch = toward(pitch, fallen > 0 ? (faces - look) * fallen : 0, dt)
      roll = toward(roll, FALL_ROLL * rollSide * fallen, dt)
    },
    reset() {
      pitch = 0
      roll = 0
    },
  }
}
