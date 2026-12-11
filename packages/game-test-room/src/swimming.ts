/**
 * The room's swimming, for every water the terrain holds (a pool's pit, a pond): a body in water deeper than its chest leaves the floor and swims
 * (`createSwim` of game-player). The walk keys stroke it across, the walls and colliders stop it as they stop a walk; Space goes up, Ctrl or the crouch key
 * goes down, and let go it floats back to the surface. Under water the breath runs out and then the body drowns a little every second. It climbs out the
 * way it climbs anything: the pool's ladder and the edge are taken by the ladder climb, which hands the body back here when it leaves the water.
 */
import { createSwim } from '@adatechnology/game-player'
import type { Swim, SwimStep, SwimWater } from '@adatechnology/game-player'
import type { Player } from './player'

const STANDING_EYE = 1.7
const UP_KEYS = ['Space'] as const
const DOWN_KEYS = ['ControlLeft', 'ControlRight', 'KeyC'] as const

export type SwimmingOptions = {
  readonly player: Player
  /** The water standing at a point on the floor: its top and how deep it is there; null where there is none. */
  waterAt(x: number, z: number): { readonly level: number; readonly depth: number } | null
  /** The floor the body stands on there (the pool's shell over the dug ground, a step), the highest top within a step over `ground` (the water's ground): the swim never goes under it. */
  floorAt(x: number, z: number, ground: number): number
  /** Health lost to drowning in this frame. */
  onDrown?(health: number): void
  onSwim?(): void
  onWade?(): void
  /** How high over the feet the eyes the view is drawn from stand (the body's own, `RoomAvatar.eye`): the swim floats those out of the water. Default 1.7. */
  eyeHeight?(): number | undefined
}

export type Swimming = {
  /** Once a frame, before the player moves (off any ladder): floats, strokes and dives the body in deep water. */
  update(dt: number): void
  /** The swim now, null on the feet. */
  readonly step: SwimStep | null
  /** Hands the body back to the walk without moving it (a ladder taken from the water, the room reset). */
  release(): void
}

export function createSwimming(o: SwimmingOptions): Swimming {
  const { player } = o
  const eyeHeightNow = (): number => o.eyeHeight?.() ?? STANDING_EYE
  // asked first at the first update: the host's body may not be made yet when the swimming is
  let eyeHeight = STANDING_EYE
  let swim: Swim = createSwim({ from: player.position, eyeHeight })
  let swimming = false
  const waterUnder = (): SwimWater | null => {
    const [x, , z] = player.position
    const here = o.waterAt(x, z)
    if (!here) return null
    // asked from the water's ground, not from the feet: a swimmer's feet hang anywhere in the water, and a top asked from them is the deck at the edge or nothing at all
    const ground = here.level - here.depth
    return { level: here.level, floor: Math.max(ground, o.floorAt(x, z, ground)) }
  }
  const held = (codes: readonly string[]): boolean => codes.some((code) => player.keys.has(code))
  const toWalk = (): void => {
    swimming = false
    player.setAfloat(false)
    player.setWalkHeld(false)
  }
  return {
    update(dt) {
      if (player.flying || player.knocked) return
      // out of the water the body may change (another avatar, its size): the swim takes the eyes of the body that goes in
      if (!swimming && eyeHeightNow() !== eyeHeight) {
        eyeHeight = eyeHeightNow()
        swim = createSwim({ from: player.position, eyeHeight })
      }
      const step = swim.step(dt, waterUnder(), { feet: player.position, wish: player.walkIntent, up: held(UP_KEYS), down: held(DOWN_KEYS) })
      if (!swim.swimming) {
        if (swimming) {
          toWalk()
          o.onWade?.()
        }
        return
      }
      if (!swimming) {
        // the water holds the body: it does not fall nor walk the floor, the swim places it
        swimming = true
        player.setAfloat(true)
        player.setWalkHeld(true)
        o.onSwim?.()
      }
      if (step.drowning > 0) o.onDrown?.(step.drowning)
      player.setPose([step.feet[0], step.feet[1] + STANDING_EYE, step.feet[2]], player.yaw, player.pitch)
      player.moveBy(step.velocity[0] * dt, step.velocity[2] * dt)
    },
    get step() {
      return swimming ? swim.state : null
    },
    release() {
      if (swimming) toWalk()
      eyeHeight = eyeHeightNow()
      swim = createSwim({ from: player.position, eyeHeight })
    },
  }
}
