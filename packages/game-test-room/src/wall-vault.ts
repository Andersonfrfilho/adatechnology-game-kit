/**
 * A low wall gone over by the body in one move (`RoomAvatar.vault`), for a body that has one: the room carries its place over the wall by the move's own way, square to the wall, and the body plays it. It is driven as any
 * climb (`LadderClimb`), with no hands of the room's: the body's own are in the move.
 */
import type { Vec3 } from '@adatechnology/game-contracts'
import type { LadderClimb, LadderClimbStep } from '@adatechnology/game-player'

import type { RoomVault } from './avatar'

/** The wall in front: the middle of its face where the body goes over, how high its top is over the feet, how thick it is, the way over it, square to its face (on the floor, unit), and how high the
 * floor is past it, clear of its foot: a body put down beside the wall would take the foot of it for a step. */
export type LowWall = { readonly face: Vec3; readonly height: number; readonly depth: number; readonly over: readonly [number, number]; readonly floor: number }

export type WallVaultParams = {
  readonly wall: LowWall
  readonly vault: RoomVault
  readonly from: Vec3
  readonly yaw: number
  /** What lies on the ground at (x, z), by its height (paving). */
  groundAt(x: number, z: number): number
}

/** The body turns to the wall and its place comes to where the move has it in this long, seconds. */
const SQUARES = 0.24
/** Times faster than the move was drawn: a game's body goes over with something behind it. */
const PACE = 1.25
const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))

export type WallVault = LadderClimb & { /** Seconds into the body's move. */ readonly time: number }

export function createWallVault({ wall, vault, from, yaw, groundAt }: WallVaultParams): WallVault {
  const [ox, oz] = wall.over
  const ahead = (wall.face[0] - from[0]) * ox + (wall.face[2] - from[2]) * oz
  const { from: begins, to: ends } = vault.span(ahead)
  // where the body's place is at the start of the move for the wall to be where the move has it
  const place = ahead - vault.front
  const [startX, startZ] = [from[0] + ox * place, from[2] + oz * place]
  const [offX, offZ] = [from[0] - startX - ox * vault.along(begins), from[2] - startZ - oz * vault.along(begins)]
  const turn = Math.atan2(Math.sin(Math.atan2(-ox, -oz) - yaw), Math.cos(Math.atan2(-ox, -oz) - yaw))
  const goneFrom = vault.along(begins)
  const goneTo = vault.along(ends)
  const floor = Math.max(wall.floor, groundAt(startX + ox * goneTo, startZ + oz * goneTo))
  let time = begins
  const make = (): LadderClimbStep => {
    const gone = vault.along(time)
    const left = 1 - ease((time - begins) / SQUARES)
    const progress = Math.min(1, (time - begins) / (ends - begins))
    // the floor it comes down on is taken as it is over the wall
    const over = ease((gone - goneFrom) / Math.max(1e-6, goneTo - goneFrom))
    return {
      phase: progress >= 1 ? 'done' : 'climb',
      feet: [startX + ox * gone + offX * left, from[1] + (floor - from[1]) * over, startZ + oz * gone + offZ * left],
      yaw: yaw + turn * (1 - left),
      hands: { R: null, L: null },
      feetOn: { R: null, L: null },
      stride: 0,
      progress,
    }
  }
  let state = make()
  return {
    step(dt) {
      time = Math.min(ends, time + dt * PACE)
      state = make()
      return state
    },
    get state() {
      return state
    },
    get done() {
      return state.phase === 'done'
    },
    get time() {
      return time
    },
  }
}
