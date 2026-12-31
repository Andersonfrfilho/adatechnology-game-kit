export type WalkPlan = { x: number; z: number; remaining: number }

export type StepWalkPlanParams = {
  readonly plan: WalkPlan | null
  readonly dt: number
  readonly player: { readonly x: number; readonly z: number; moveBy(dx: number, dz: number): void }
}

/**
 * Moves the player `dt` of the way along a scripted walk; the plan left, or null when it arrived. The way left is from where the body is, never from the view: the feet are drawn a step of the room
 * behind the world, and what pushed the body back since (a block it leaned on) is not in them yet.
 */
export function stepWalkPlan({ plan, dt, player }: StepWalkPlanParams): WalkPlan | null {
  if (!plan) return null
  const fraction = plan.remaining <= dt ? 1 : dt / plan.remaining
  player.moveBy((plan.x - player.x) * fraction, (plan.z - player.z) * fraction)
  plan.remaining -= dt
  return plan.remaining <= 1e-9 ? null : plan
}
