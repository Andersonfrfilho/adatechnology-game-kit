import { skeleton as pure } from '@adatechnology/game-characters'

import type { StepPlanId } from '../avatar/mannequin-npc'

/** The step a body about takes with a kick to its trunk (`pure.trunkKickStepOf`), as a clip solved off the frame: a few ways and two lengths, so that one is there when the kick lands. */
export type KickStep = { readonly id: StepPlanId; readonly plan: pure.Stepping; /** It begins with the feet where the kick found them, not at rest: its clip is of this kick alone. */ readonly found?: true }

/** How far it goes, metres: thrown by the chest, or folded, its hips already back. Chosen. */
const LENGTH = { thrown: 0.4, folded: 0.24 } as const
/** A step whose clip is not there this long after the contact is not taken (seconds): the body goes the way of the push without it. */
export const KICK_STEP_WAIT = 0.12

const stepOf = (sector: number, how: pure.TrunkKickWay): KickStep => ({ id: `stance:kick:${sector}:${how}`, plan: pure.trunkKickStepOf(pure.shoveSectorWay(sector), LENGTH[how]) })
export const kickStepOf = (kick: pure.TrunkKick, feet: pure.StandingFeet | null = null): KickStep =>
  feet ? { id: 'stance:kick:found', plan: pure.trunkKickStepOf(kick.way, LENGTH[kick.how], feet), found: true } : stepOf(pure.shoveSectorOf(kick.way), kick.how)

/** The steps asked for as the player squares up to a body: straight back, and back to the side a roundhouse of its right leg throws it. */
const BACK = pure.shoveSectorOf([0, -1])
export const KICK_STEPS_AHEAD: readonly KickStep[] = [stepOf(BACK, 'thrown'), stepOf(BACK, 'folded'), kickStepOf(pure.trunkKickOf({ kind: 'round', leg: 'R', region: 'chest', away: [0, -1], trained: false })!)]

/** How much the look at the player gives way to the head thrown by the kick, `t` seconds after it. */
export const trunkKickShownAt = (t: number): number => {
  const u = Math.min(1, Math.max(0, (t - 0.5) / 0.4))
  return 1 - u * u * (3 - 2 * u)
}
