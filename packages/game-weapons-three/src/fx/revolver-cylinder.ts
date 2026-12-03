import type { ModelParts } from '../models'

/** How fast the cylinder's index chases the one the rule's ammo asks for, per second (a shot turns it a chamber in about a twentieth of a second). */
export const CYLINDER_RATE = 32

/** What a revolver's cylinder shows for `ammo` rounds left and a hammer cocked or not: the chambers it has turned and which of them hold a round. */
export interface RevolverView {
  /** Chambers the cylinder has turned from the first one at the barrel (a cocked hammer has already brought the next one). */
  readonly step: number
  /** By chamber, in the order they fire: true while it holds a live round, false for an empty hole or a spent case already ejected. */
  readonly loaded: readonly boolean[]
}

export function revolverView(params: { chambers: number; ammo: number; cocked: boolean }): RevolverView {
  const { chambers, cocked } = params
  const ammo = Math.max(0, Math.min(chambers, params.ammo))
  const fired = chambers - ammo
  return { step: fired + (cocked ? 1 : 0), loaded: Array.from({ length: chambers }, (_, index) => index >= fired) }
}

/** The turn of the cylinder about its axis for `step` chambers: chamber 0 is at the barrel at rest (the models are built so). */
export const cylinderAngleOf = (chambers: number, step: number): number => -((2 * Math.PI) / chambers) * step

/** Shows the heads of the rounds the view says are loaded and turns the cylinder toward its step: `eased` is the step drawn so far, and the step it moved to is returned. */
export function drawRevolver(parts: ModelParts, view: RevolverView, eased: number | null, dt: number): number {
  const cylinder = parts.cylinder
  if (!cylinder) return view.step
  const chambers = parts.chambers?.length ?? view.loaded.length
  const next = eased === null ? view.step : eased + (view.step - eased) * Math.min(1, dt * CYLINDER_RATE)
  cylinder.rotation.x = cylinderAngleOf(chambers, Math.abs(view.step - next) < 1e-3 ? view.step : next)
  parts.rounds?.forEach((head, index) => {
    head.visible = view.loaded[index] === true
  })
  return Math.abs(view.step - next) < 1e-3 ? view.step : next
}
