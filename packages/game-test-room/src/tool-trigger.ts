/**
 * What happens to a tool's trigger after it was pulled: its clock, the shot a double-action pull ends in and the trigger let go (a cooked grenade leaves the hand then).
 */
import type { ToolHand } from '@adatechnology/game-contracts'
import type { TriggerResult, Vec3, WeaponState } from '@adatechnology/game-weapons'

export const createToolTrigger = (room: {
  slot(hand: ToolHand): { readonly id: string; readonly state: WeaponState } | null
  aim(): { readonly origin: Vec3; readonly direction: Vec3 }
  flush(id: string, state: WeaponState, hand: ToolHand): void
  /** A pull ended in the tool's step: what it did, to be played out as a trigger's answer is. */
  settle(id: string, state: WeaponState, result: TriggerResult, dt: number, hand: ToolHand): void
  apply(result: TriggerResult, dt: number, hand: ToolHand): void
  /** The hands are at something else: a pull on its way is lost. */
  isBusy(): boolean
  /** How many times slower than its own the tool is reloaded, as the body is now. */
  pace(): number
}) => ({
  /** One step of a tool's clock; `hand` null: it is in no hand (put away, stowed, taken), and a pull it had is lost. */
  step(id: string, state: WeaponState, hand: ToolHand | null, dt: number): void {
    if (state.pulling !== null && (hand === null || room.isBusy())) state.dropPull()
    let early: TriggerResult | null = null
    if (state.pulling !== null) {
      // the shot leaves along the aim of this step
      const { origin, direction } = room.aim()
      early = state.followPull(origin, direction)
    }
    state.beltPace = room.pace()
    state.update(dt)
    const done = early ?? (hand ? state.followPull() : null)
    if (done && hand) room.settle(id, state, done, dt, hand)
    room.flush(id, state, hand ?? 'R')
  },
  /** The trigger goes up: a grenade being cooked leaves the hand now, with the fuse that is left (or has already gone off in it). */
  release(hand: ToolHand = 'R'): void {
    const slot = room.slot(hand)
    if (!slot) return
    if (!slot.state.cooking) {
      slot.state.release()
      return
    }
    const { origin, direction } = room.aim()
    const result = slot.state.release(origin, direction)
    room.flush(slot.id, slot.state, hand)
    if (result) room.apply(result, 0, hand)
  },
})
