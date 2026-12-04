/**
 * What the player's body does for each interaction and use of an object (CLAUDE.md §18: every action has a body animation): the gesture the host plays with the free hand
 * (`ItemControl.gesture`, `createGestureTimeline` of game-player) before the object reacts. Null: the host plays the action with a body move of its own (a leaf opened by
 * the door code, a seat sat on, an item taken by the take sequence) or the use plays a hand use clip or a body pose of its own (washing, drinking, relieving oneself, working a plunger).
 */
import type { BodyGesture } from '@adatechnology/game-contracts'

import type { Action, UseSpec } from './types'

export const GESTURE_OF_ACTION: Readonly<Record<Action['do'], BodyGesture | null>> = {
  toggle_part: null,
  open_container: null,
  take: null,
  sit: null,
  toggle_device: 'press',
  cycle_device: 'press',
  toggle_switch: 'flip',
  toggle_breaker: 'flip',
  toggle_main: 'flip',
  toggle_fixture: 'turn',
  toggle_burner: 'turn',
  ignite: 'strike',
  toggle_fuel: 'turn',
  read: 'read',
}

export const GESTURE_OF_USE: Readonly<Record<UseSpec['do'], BodyGesture | null>> = {
  program: 'press',
  put_in: 'put_in',
  put_on: 'put_in',
  empty: 'tip',
  fill: 'pour',
  relieve: null,
  plunge: null,
  wash: null,
  drink: null,
}
