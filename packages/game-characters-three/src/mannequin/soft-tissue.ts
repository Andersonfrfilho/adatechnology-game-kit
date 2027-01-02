import type { skeleton as pure, skinning } from '@adatechnology/game-characters'

export type SoftTissueMotion = { readonly bounce: number; readonly sway: number }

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
const createSoftTissueAxis = () => {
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
    // Low-pass estimates of the pose's speed, not a body being integrated: each moves a fraction of the way to the sample.
    const fastBlend = -Math.expm1(-32 * dt)
    const slowBlend = -Math.expm1(-9 * dt)
    fast += (velocity - fast) * fastBlend
    slow += (velocity - slow) * slowBlend
    response += ((slow - fast) * 2.1 - response) * -Math.expm1(-20 * dt)
    return Math.abs(response) < 0.0001 ? 0 : Math.max(-1, Math.min(1, response))
  }
}

/** A separate history for each moving body, shared by the rich and instanced renderers. */
export const createSoftTissueMotion = (skeleton: pure.Skeleton) => {
  const vertical = createSoftTissueAxis()
  const lateral = createSoftTissueAxis()
  const pelvis = skeleton.index.get('pelvis')! * 3
  const thoracic = skeleton.index.get('thoracic')!
  const chest = thoracic * 3
  const rotation = thoracic * 4
  const wristL = skeleton.index.get('wristL')! * 3
  const wristR = skeleton.index.get('wristR')! * 3
  const motion = { bounce: 0, sway: 0 }
  let timed = false

  /** `dt` null: the same frame drawn again, its motion kept as it is (0 forgets it). */
  return (pose: skinning.BonePose, height: number, dt: number | null): SoftTissueMotion => {
    if (dt === null || (dt === 0 && !timed)) return motion
    timed = dt !== 0
    const p = pose.position
    const q = pose.orientation
    const qx = q[rotation]!, qy = q[rotation + 1]!, qz = q[rotation + 2]!, qw = q[rotation + 3]!
    // The chest's front also moves when its centre holds still during a turn.
    const frontY = 2 * (qy * qz - qx * qw)
    const frontX = 2 * (qx * qz + qy * qw)
    motion.bounce = vertical(height + 0.48 * p[pelvis + 1]! + 0.42 * p[chest + 1]!
      + 0.05 * (p[wristL + 1]! + p[wristR + 1]!) - 0.20 * (p[chest + 2]! - p[pelvis + 2]!) + 0.06 * frontY, dt)
    motion.sway = lateral(0.48 * p[pelvis]! + 0.42 * p[chest]!
      + 0.05 * (p[wristL]! + p[wristR]!) + 0.06 * frontX, dt)
    return motion
  }
}
