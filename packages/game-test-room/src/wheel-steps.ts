/** One notch of a mouse wheel, in pixels. */
export const WHEEL_NOTCH_PX = 100
/** The least time between two weapon changes from the wheel, in milliseconds. */
export const WHEEL_MIN_GAP_MS = 120

/** What a wheel gesture has gathered so far: the pixels not yet spent on a step, and when the last step was taken. */
export interface WheelState {
  accum: number
  lastStepMs: number
}

export const createWheelState = (): WheelState => ({ accum: 0, lastStepMs: Number.NEGATIVE_INFINITY })

/** A wheel event's delta in pixels (`deltaMode` 1 is lines, 2 is pages). */
export const wheelDeltaPx = (deltaY: number, deltaMode: number): number => (deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY)

/**
 * Gathers wheel deltas and says whether to take a step (1 or -1) or none (0): a step needs a whole notch gathered and `WHEEL_MIN_GAP_MS` since the last step,
 * so a smooth touchpad gesture changes one or two weapons, not thirty. A direction change drops what was gathered the other way.
 */
export const wheelStep = (state: WheelState, deltaPx: number, nowMs: number): 1 | -1 | 0 => {
  if (deltaPx === 0) return 0
  if (Math.sign(deltaPx) !== Math.sign(state.accum)) state.accum = 0
  state.accum += deltaPx
  if (Math.abs(state.accum) < WHEEL_NOTCH_PX || nowMs - state.lastStepMs < WHEEL_MIN_GAP_MS) return 0
  const dir = state.accum > 0 ? 1 : -1
  state.accum = 0
  state.lastStepMs = nowMs
  return dir
}
