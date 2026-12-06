/**
 * What the player's body does for each thing of the house worked by hand (CLAUDE.md §18: every action has a body animation): the gesture the host plays with the free hand
 * (`ModuleHost.gesture`) before the house moves the thing. A swing door's leaf has its own reach (`ModuleHost.reachFor`: the hand on the handle as the leaf swings); every other
 * door, gate, lid, curtain, drawer and switch is here. An object of the interactables kit inside the house says its own gesture (`Interactable.gesture`); a part of it the kit
 * leaves to the host (a cabinet's door, a drawer) is pulled.
 */
import type { BodyGesture, KnobTurn } from '@adatechnology/game-contracts'

import type { TargetRef } from '../kernel-types-systems.js'

/** The house's own things a hand works, by `HouseInteractable.type`. */
export const HOUSE_GESTURES = {
  door: 'pull',
  garage_door: 'pull',
  gate: 'pull',
  walk_in_door: 'pull',
  mailbox: 'pull',
  lid: 'pull',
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

/** What the body does for a target of the house and where the hand goes, house coordinates (`HouseRenderer.target(eye).target`). */
export interface HouseTargetGesture {
  readonly gesture: BodyGesture
  readonly at: readonly number[]
  /** How the knob a kit object turns goes now (`Interactable.turn`), house axes. */
  readonly turn?: KnobTurn
}

/**
 * The gesture of a target of the house and the point the hand works (house coordinates): a leaf by its handle side, an item by its anchor, a kit object by its point; null when
 * the body has none to play. Any host with a body plays it (`createGestureHands` of game-player) and works the house (`interact`) when the hand gets there.
 */
export function gestureOfHouseTarget(ref: TargetRef): HouseTargetGesture | null {
  const thing = ref as TargetRef & { handleNames?: unknown; anchor?: readonly number[]; pos?: readonly number[]; item?: { gesture?: BodyGesture; turn?: KnobTurn } }
  if (thing.handleNames) {
    const at = (thing.pub as { pos?: readonly number[] } | undefined)?.pos
    return at ? { gesture: 'pull', at } : null
  }
  const gesture = houseGestureOf(thing.type, thing.kit ? thing.item?.gesture : undefined)
  const at = thing.kit ? thing.pos : thing.anchor
  const turn = thing.kit ? thing.item?.turn : undefined
  return gesture && at ? { gesture, at, ...(turn ? { turn } : {}) } : null
}
