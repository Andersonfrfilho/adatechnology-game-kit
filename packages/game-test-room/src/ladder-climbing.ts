/**
 * The room's ladders, the one mechanic for every ladder: the ladder out of a pool an item brings (`TestRoomItem.ladders`) and those a module hands the host
 * (`ModuleHost.setLadders`, the pool of a house's lot) are climbed the same way. A body at the foot of one that walks toward it takes it (`ladderToClimb` of
 * game-player); while it climbs the walk is held, the view faces the ladder, the hands hold the rails in both views and the body is posed by the climb.
 * An edge is climbed the same way (`createLedgeClimb` of game-player): a jump in front of a wall, a counter or the side of a pit takes its edge when the body's
 * measures say it can (`climbVerdict`), and the hands hold the edge as they hold the rails.
 */
import type * as THREE_NS from 'three'
import type { HandPose, HandTargets, ItemLadder, Vec3 } from '@adatechnology/game-contracts'
import { SWIM_DEFAULTS, createLadderClimb, createLedgeClimb, ladderToClimb } from '@adatechnology/game-player'
import type { ClimbVerdict, LadderClimb, LadderClimbStep, Ledge } from '@adatechnology/game-player'
import type { RoomAvatarState, RoomVault, RoomVaultWall } from './avatar'
import type { Player } from './player'
import type { Swimming } from './swimming'
import { createWallVault } from './wall-vault'
import type { LowWall, WallVault } from './wall-vault'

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
  /** How the body worn goes over a low wall in one move (`RoomAvatar.vault`), and the height of what lies on the ground at (x, z). */
  readonly vaults?: { of(wall: RoomVaultWall): RoomVault | null; groundAt(x: number, z: number): number }
  /** The edges a jump takes: the one in front of the body now, measured and judged; null when nothing taller than a step is in front. */
  readonly ledges?: LedgeClimbing
  /** The body in deep water swims (`createSwimming`); a ladder or an edge taken from the water hands it to the climb. */
  readonly swimming?: Swimming
}

/** The edge side of the climb, the room's: what is in front, what to do when the body cannot take it, and the log. */
export type LedgeClimbing = {
  find(): { readonly ledge: Ledge; readonly verdict: ClimbVerdict } | null
  /** The edge is a low wall with the floor on its other side: its measures, square to its face; null when it is no such wall. */
  wallOf?(ledge: Ledge): LowWall | null
  onVault?(ledge: Ledge): void
  /** The body cannot take it (`verdict.reason`): a light piece gets the body's weight, the log says why. */
  refused?(ledge: Ledge, verdict: ClimbVerdict): void
  onClimb?(ledge: Ledge): void
  onTop?(ledge: Ledge): void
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
  /** The body's pose for the avatar: on a ladder (`climb`) or in the water (`swim`), each null when the body is not. */
  avatarPose(): Pick<RoomAvatarState, 'climb' | 'swim' | 'vault'>
  /** Lets go of the ladder without moving the player (the room is reset). */
  release(): void
}

/** A hand on an edge: the palm down on the top, the fingers over the edge, away from the body. */
function edgeHand(THREE: typeof THREE_NS, at: Vec3, yaw: number, side: 'R' | 'L'): HandPose {
  const way = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
  const back = new THREE.Vector3(0, 1, 0)
  const little = new THREE.Vector3().crossVectors(way, back).multiplyScalar(side === 'R' ? 1 : -1)
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(way, back, little))
  return { position: [at[0], at[1] + 0.03, at[2]], quaternion: [q.x, q.y, q.z, q.w] }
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
  let ledge: Ledge | null = null
  let over: { readonly wall: RoomVaultWall; readonly move: WallVault } | null = null
  /** Space was down last frame: a jump is the press, not the hold. */
  let jumpWasDown = false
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
    ledge = null
    over = null
  }
  const begin = (next: LadderClimb): void => {
    o.hands?.free()
    climb = next
    lookDown = over === null
    // the body is placed by the climb: it does not fall nor take the rungs for steps
    player.setSeated(true)
    player.setWalkHeld(true)
  }
  const take = (found: ItemLadder): void => {
    o.swimming?.release()
    begin(createLadderClimb({ ladder: found, from: player.position, yaw: player.yaw }))
    ladder = found
    o.onClimb?.(found)
  }
  /** A jump pressed in front of an edge: taken when the body can, else the room is told why not and the jump stays a jump. */
  const jumpAt = (): boolean => {
    const jumpDown = player.keys.has('Space')
    const pressed = jumpDown && !jumpWasDown
    jumpWasDown = jumpDown
    // a swimmer at the surface takes the pool's edge as a body on its feet takes a wall's
    if (!pressed || !o.ledges || !(player.grounded || o.swimming?.step?.mode === 'surface')) return false
    const found = o.ledges.find()
    if (!found) return false
    if (!found.verdict.ok || !found.ledge.edge || !found.ledge.landing) {
      o.ledges.refused?.(found.ledge, found.verdict)
      return false
    }
    const wall = o.vaults && player.grounded ? (o.ledges.wallOf?.(found.ledge) ?? null) : null
    const vault = wall ? o.vaults!.of(wall) : null
    if (wall && vault) {
      const move = createWallVault({ wall, vault, from: player.position, yaw: player.yaw, groundAt: o.vaults!.groundAt })
      over = { wall, move }
      begin(move)
      o.ledges.onVault?.(found.ledge)
      return true
    }
    o.swimming?.release()
    begin(createLedgeClimb({ ledge: { ...found.ledge, edge: found.ledge.edge, landing: found.ledge.landing }, from: player.position, yaw: player.yaw }))
    ledge = found.ledge
    o.ledges.onClimb?.(found.ledge)
    return true
  }
  return {
    update(dt) {
      if (!climb) {
        if (player.flying || player.knocked) return
        const found = ladderToClimb({ ladders: o.ladders(), feet: player.position, wish: player.walkIntent })
        if (found) take(found)
        else if (!jumpAt()) {
          o.swimming?.update(dt)
          return
        }
      }
      const current = climb
      if (!current) return
      const step = current.step(dt)
      if (step.phase === 'climb') player.setLookLimit({ yaw: step.yaw, range: CLIMB_LOOK_RANGE })
      place(step)
      if (!current.done) return
      const top = ladder
      const onEdge = ledge
      const vaulted = over !== null
      letGo()
      o.hands?.give()
      // standing on top, on its own feet and looking ahead: the walk takes it from there
      player.setPose([step.feet[0], step.feet[1] + STANDING_EYE, step.feet[2]], step.yaw, vaulted ? player.pitch : 0)
      if (top) o.onTop?.(top)
      if (onEdge) o.ledges?.onTop?.(onEdge)
    },
    get step() {
      return climb?.state ?? null
    },
    avatarPose() {
      const step = climb?.state
      const swim = o.swimming?.step ?? null
      return {
        vault: over && step && step.phase !== 'done' ? { wall: over.wall, time: over.move.time } : null,
        climb: step && !over && step.phase !== 'done' ? { stride: step.stride, progress: step.progress } : null,
        swim: swim && !climb ? { stroke: swim.stroke, moving: Math.min(1, Math.hypot(swim.velocity[0], swim.velocity[2]) / SWIM_DEFAULTS.surfaceSpeed) } : null,
      }
    },
    bodyYaw(viewYaw) {
      return climb ? climb.state.yaw : viewYaw
    },
    handTargets() {
      const step = climb?.state
      if (!step || (!step.hands.R && !step.hands.L)) return null
      const hand = ledge ? edgeHand : railHand
      return {
        R: step.hands.R ? hand(o.THREE, step.hands.R, step.yaw, 'R') : null,
        L: step.hands.L ? hand(o.THREE, step.hands.L, step.yaw, 'L') : null,
        grip: RAIL_GRIP,
        gripL: RAIL_GRIP,
        slideL: null,
      }
    },
    release() {
      if (climb) letGo()
      o.swimming?.release()
    },
  }
}
