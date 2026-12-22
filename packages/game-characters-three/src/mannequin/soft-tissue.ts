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
