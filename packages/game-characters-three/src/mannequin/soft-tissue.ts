/** Relative footfall intensity for the secondary motion of the skin. */
export const softTissueGait = (id: string): number => {
  switch (id) {
    case 'run':
    case 'side_run':
    case 'side_run_right':
      return 1
    case 'walk':
    case 'side_step':
    case 'side_step_right':
      return 0.72
    case 'crouch_run':
      return 0.62
    case 'crouch_walk':
    case 'sneak_walk':
      return 0.36
    default:
      return 0
  }
}

/** The fast and slow velocity estimates leave a small, damped response to changes in pose.
 * The same motion can drive any clip or blended pose without knowing its name. */
export const createSoftTissueAxis = () => {
  let ready = false
  let previous = 0
  let fast = 0
  let slow = 0
  let response = 0
  return (position: number, dt: number): number => {
    if (!ready || !(dt > 0 && dt <= 0.12)) {
      ready = dt > 0 && dt <= 0.12
      previous = position
      fast = slow = response = 0
      return 0
    }
    const velocity = Math.max(-2.5, Math.min(2.5, (position - previous) / Math.max(dt, 1 / 240)))
    previous = position
    fast += (velocity - fast) * -Math.expm1(-32 * dt)
    slow += (velocity - slow) * -Math.expm1(-9 * dt)
    response += ((slow - fast) * 2.1 - response) * -Math.expm1(-20 * dt)
    return Math.abs(response) < 0.0001 ? 0 : Math.max(-1, Math.min(1, response))
  }
}
