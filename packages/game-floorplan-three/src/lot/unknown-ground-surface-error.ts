/** A plan declares a ground (of a lot zone or a ground cover) that has no terrain surface: map it in `lot/ground-layout`, never let it fall to grass. */
export class UnknownGroundSurfaceError extends Error {
  readonly code = 'FLOORPLAN_GROUND_SURFACE_UNKNOWN'
  readonly ground: string

  constructor(ground: string) {
    super(`game-floorplan-three: the ground "${ground}" of the plan has no terrain surface`)
    this.name = 'UnknownGroundSurfaceError'
    this.ground = ground
  }
}
