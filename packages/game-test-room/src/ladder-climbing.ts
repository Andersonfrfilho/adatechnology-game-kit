/**
 * The room's ladders, the one mechanic for every ladder: the ladder out of a pool an item brings (`TestRoomItem.ladders`) and those a module hands the host
 * (`ModuleHost.setLadders`, the pool of a house's lot) are climbed the same way. A body at the foot of one that walks toward it takes it (`ladderToClimb` of
 * game-player); while it climbs the walk is held, the view faces the ladder, the hands hold the rails in both views and the body is posed by the climb.
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandTargets, ItemLadder, Vec3 } from '@adatechnology/game-contracts'
import { createLadderClimb, ladderToClimb } from '@adatechnology/game-player'
import type { LadderClimb, LadderClimbStep } from '@adatechnology/game-player'
import type { Player } from './player'

const STANDING_EYE = 1.7
/** How far either side of the ladder the view may turn while climbing (rad). */
const CLIMB_LOOK_RANGE = 1.1
/** How closed the fingers are round a rail. */
const RAIL_GRIP = 0.9
/** The view's pitch when the ladder is taken (rad, down): the hands on the rails are under the eye, and in first person they are in view. */
const CLIMB_LOOK_PITCH = -0.75

export type LadderClimbingOptions = {
  readonly THREE: typeof THREE_NS
  readonly player: Player
  /** Every ladder in the room now, in the world. */
  ladders(): readonly ItemLadder[]
  /** What the hands hold is let go before they take the rails, and comes back once on top. */
  readonly hands?: LadderClimbingHands
  onClimb?(ladder: ItemLadder): void
  onTop?(ladder: ItemLadder): void
}

/** The room's hands for a climb: both are on the rails, nothing else in them. */
export type LadderClimbingHands = {
  /** The hands let go of what they hold: a carried thing is put down, the weapons and tools go to the body. */
  free(): void
  /** What went to the body for the climb comes back to the hands. */
  give(): void
}

export type LadderClimbing = {
  /** Once a frame, before the player moves: takes a ladder walked into, or goes on up the one taken. */
  update(dt: number): void
  /** The climb now, or null off any ladder. */
  readonly step: LadderClimbStep | null
  /** The body's yaw (its facing on a ladder, else the view's). */
  bodyYaw(viewYaw: number): number
  /** Where the hands hold the rails, null off a ladder. */
  handTargets(): HandTargets | null
  /** Lets go of the ladder without moving the player (the room is reset). */
  release(): void
}

/** A hand closed round a vertical rail: the fingers toward the ladder, the thumb up (`HandPose` of game-contracts: +x to the knuckles, +z to the little finger). */
function railHand(THREE: typeof THREE_NS, at: Vec3, yaw: number, side: 'R' | 'L'): HandPose {
  const way = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
  const little = new THREE.Vector3(0, side === 'R' ? -1 : 1, 0)
  const back = new THREE.Vector3().crossVectors(little, way)
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(way, back, little))
  return { position: [at[0], at[1], at[2]], quaternion: [q.x, q.y, q.z, q.w] }
}

export function createLadderClimbing(o: LadderClimbingOptions): LadderClimbing {
  const { player } = o
  let climb: LadderClimb | null = null
  let ladder: ItemLadder | null = null
  /** The ladder was just taken: the view goes down to the hands once, then it is the player's again. */
  let lookDown = false
  const place = (step: LadderClimbStep): void => {
    player.setPose([step.feet[0], step.feet[1] + STANDING_EYE, step.feet[2]], step.yaw, lookDown ? CLIMB_LOOK_PITCH : player.pitch)
    lookDown = false
  }
  const letGo = (): void => {
    player.setSeated(false)
    player.setWalkHeld(false)
    player.setLookLimit(null)
    climb = null
    ladder = null
  }
  const take = (found: ItemLadder): void => {
    o.hands?.free()
    climb = createLadderClimb({ ladder: found, from: player.position, yaw: player.yaw })
    ladder = found
    lookDown = true
    // the body is placed by the climb: it does not fall nor take the rungs for steps
    player.setSeated(true)
    player.setWalkHeld(true)
    o.onClimb?.(found)
  }
  return {
    update(dt) {
      if (!climb) {
        if (player.flying || player.knocked) return
        const found = ladderToClimb({ ladders: o.ladders(), feet: player.position, wish: player.walkIntent })
        if (!found) return
        take(found)
      }
      const current = climb
      if (!current || !ladder) return
      const step = current.step(dt)
      if (step.phase === 'climb') player.setLookLimit({ yaw: step.yaw, range: CLIMB_LOOK_RANGE })
      place(step)
      if (!current.done) return
      const top = ladder
      letGo()
      o.hands?.give()
      // standing on top, on its own feet and looking ahead: the walk takes it from there
      player.setPose([step.feet[0], step.feet[1] + STANDING_EYE, step.feet[2]], step.yaw, 0)
      o.onTop?.(top)
    },
    get step() {
      return climb?.state ?? null
    },
    bodyYaw(viewYaw) {
      return climb ? climb.state.yaw : viewYaw
    },
    handTargets() {
      const step = climb?.state
      if (!step || (!step.hands.R && !step.hands.L)) return null
      return {
        R: step.hands.R ? railHand(o.THREE, step.hands.R, step.yaw, 'R') : null,
        L: step.hands.L ? railHand(o.THREE, step.hands.L, step.yaw, 'L') : null,
        grip: RAIL_GRIP,
        gripL: RAIL_GRIP,
        slideL: null,
      }
    },
    release() {
      if (climb) letGo()
    },
  }
}
