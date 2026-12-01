/**
 * What the player's body does for each thing of the house worked by hand (CLAUDE.md §18: every action has a body animation): the gesture the host plays with the free hand
 * (`ModuleHost.gesture`) before the house moves the thing. A swing door's leaf has its own reach (`ModuleHost.reachFor`: the hand on the handle as the leaf swings); every other
 * door, gate, lid, curtain, drawer and switch is here. An object of the interactables kit inside the house says its own gesture (`Interactable.gesture`); a part of it the kit
 * leaves to the host (a cabinet's door, a drawer) is pulled.
 */
import type { BodyGesture } from '@adatechnology/game-contracts'

/** The house's own things a hand works, by `HouseInteractable.type`. */
export const HOUSE_GESTURES = {
  door: 'pull',
  garage_door: 'pull',
  gate: 'pull',
  walk_in_door: 'pull',
  mailbox: 'pull',
  light_switch: 'flip',
  curtain: 'pull',
  drawer: 'pull',
  cabinet: 'pull',
} as const satisfies Readonly<Record<string, BodyGesture>>

export type HouseThingType = keyof typeof HOUSE_GESTURES

/** The gesture for a target of the house (`TargetRef.type`, `kit:<kind>` for a kit object, with the kit's own `gesture` when it has one); null when the body has none to play. */
export function houseGestureOf(type: string | undefined, kitGesture?: BodyGesture): BodyGesture | null {
  if (!type) return null
  if (type.startsWith('kit:')) return kitGesture ?? (type === 'kit:toggle_part' || type === 'kit:open_container' ? 'pull' : null)
  return (HOUSE_GESTURES as Readonly<Record<string, BodyGesture>>)[type] ?? null
}
