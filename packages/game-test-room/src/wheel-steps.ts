/** Pixels gathered for one step (a Chromium/Linux notch is about 53 px, a Firefox line notch 3 x 16 = 48 px). */
export const WHEEL_NOTCH_PX = 50
/** A first event after a pause of at least this size (the notch of a mouse) steps at once. */
export const WHEEL_FIRST_STEP_PX = 40
/** Milliseconds without events after which the next event counts as the start of a new gesture. */
export const WHEEL_PAUSE_MS = 150
/** Milliseconds without events after which what was gathered is forgotten. */
export const WHEEL_FORGET_MS = 300
/** The least time between two weapon changes from the wheel, in milliseconds. */
export const WHEEL_MIN_GAP_MS = 120

/** What a wheel gesture has gathered so far: the pixels not yet spent on a step, when the last event came and when the last step was taken. */
export interface WheelState {
  accum: number
  lastEventMs: number
  lastStepMs: number
}

export const createWheelState = (): WheelState => ({ accum: 0, lastEventMs: Number.NEGATIVE_INFINITY, lastStepMs: Number.NEGATIVE_INFINITY })

/** A wheel event's delta in pixels (`deltaMode` 1 is lines, 2 is pages). */
export const wheelDeltaPx = (deltaY: number, deltaMode: number): number => (deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY)

/**
 * Gathers wheel deltas and says whether to take a step (1 or -1) or none (0). The first event after a pause that is a whole mouse notch steps at once;
 * smaller deltas (a touchpad) gather up to `WHEEL_NOTCH_PX`. Never two steps closer than `WHEEL_MIN_GAP_MS`, so a smooth gesture changes one or two weapons, not thirty.
 * A direction change, or a pause of `WHEEL_FORGET_MS`, drops what was gathered.
 */
export const wheelStep = (state: WheelState, deltaPx: number, nowMs: number): 1 | -1 | 0 => {
  if (deltaPx === 0) return 0
  const idle = nowMs - state.lastEventMs
  state.lastEventMs = nowMs
  if (idle >= WHEEL_FORGET_MS || Math.sign(deltaPx) !== Math.sign(state.accum)) state.accum = 0
  const spaced = nowMs - state.lastStepMs >= WHEEL_MIN_GAP_MS
  const dir = deltaPx > 0 ? 1 : -1
  if (idle >= WHEEL_PAUSE_MS && Math.abs(deltaPx) >= WHEEL_FIRST_STEP_PX && spaced) {
    state.accum = 0
    state.lastStepMs = nowMs
    return dir
  }
  state.accum += deltaPx
  if (Math.abs(state.accum) < WHEEL_NOTCH_PX || !spaced) return 0
  state.accum = 0
  state.lastStepMs = nowMs
  return dir
}
