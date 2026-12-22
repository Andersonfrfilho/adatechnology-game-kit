export type WalkPlan = { x: number; z: number; remaining: number }

export type StepWalkPlanParams = {
  readonly plan: WalkPlan | null
  readonly dt: number
  /** The player: where it is (x and z its place on the floor, not the camera's: over the shoulder the camera stands behind it) and how it is moved. */
  readonly player: { moveBy(dx: number, dz: number): void; readonly position: readonly [number, number, number] }
}

/** Moves the player `dt` of the way along a scripted walk; the plan left, or null when it arrived. */
export function stepWalkPlan({ plan, dt, player }: StepWalkPlanParams): WalkPlan | null {
  if (!plan) return null
  const fraction = plan.remaining <= dt ? 1 : dt / plan.remaining
  player.moveBy((plan.x - player.position[0]) * fraction, (plan.z - player.position[2]) * fraction)
  plan.remaining -= dt
  return plan.remaining <= 1e-9 ? null : plan
}
