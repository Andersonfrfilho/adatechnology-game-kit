import type { RoomAvatar } from './avatar'
import { PLAYER_RADIUS } from './locomotion'
import type { Player } from './player'
import { MAX_STRIDE_SPEED } from './room-constants'

/** A body that needs room to kneel walks to it at this speed, m/s. */
const GIVES_ROOM = 0.8
/** The ways it looks for what is too near. */
const WAYS = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)] as const)
/** Of a step asked, less than this share taken: there is no way there. */
const STUCK = 0.2
const SPEED_FOLLOW = 15
const STANDS = 0.02
/** The player put nearer than this to where it is has not left its place (the view alone was set), metres. */
const PUT_FROM = 1e-3

export type BodyPlaceOptions = {
  readonly player: Pick<Player, 'x' | 'z' | 'drawnX' | 'drawnZ' | 'drawnFeet' | 'comes' | 'grounded' | 'walkIntent' | 'canStand' | 'moveBy'>
  readonly avatar: () => RoomAvatar | null
  /** A ladder has the body: it is not at the player's feet. */
  readonly isClimbing: () => boolean
  /** A ladder, a seat or a push has the player: the body asks for no other place. */
  readonly isHeld: () => boolean
}

/** Where the body the player wears stands, and how fast it goes: one place for the player's capsule, the view and the body. */
export type BodyPlace = {
  /** Crouched where nothing gives its knee room. */
  readonly isTight: boolean
  /** Puts the body where the feet are drawn this frame. */
  draw(): void
  /** Before the body's update: puts it where this frame is going to draw it (posed where the last one did, a foot on the floor slid by what two frames differ, 2.7 cm as A turns into D), and the speed its feet go there at. `isCrouched`: a body that kneels needs room round its knee, and walks to it first. */
  speed(dt: number, isCrouched: boolean): number
  /** After it: the player goes to the place the body asks for (`RoomAvatar.settlePlace`). */
  settle(): void
  /** Has `move` put the player somewhere else: that is no stride, however near it is and whatever the speed it looks like. */
  put(move: () => void): void
  /** The next place is not a stride from this one. */
  forget(): void
}

export const createBodyPlace = ({ player, avatar, isClimbing, isHeld }: BodyPlaceOptions): BodyPlace => {
  let was: [number, number] | null = null
  let speed = 0
  /** No way to the room it needs: it squats, until it stands up or walks. */
  let isStuck = false
  const move = (dx: number, dz: number): readonly [number, number] => {
    const { x, z } = player
    player.moveBy(dx, dz, true)
    const went = [player.x - x, player.z - z] as const
    if (was) was = [was[0] + went[0], was[1] + went[1]]
    return went
  }
  /** One step out of what is too near the knee; false: none to take. */
  const giveRoom = (dt: number): boolean => {
    const spot = isStuck || isHeld() || !player.grounded || player.walkIntent.some(Boolean) ? null : avatar()?.kneelsAt?.()
    if (!spot) return false
    let x = 0, z = 0, near = 0
    const off = spot.radius - PLAYER_RADIUS
    for (const [wayX, wayZ] of WAYS) {
      if (player.canStand(spot.x + wayX * off, spot.z + wayZ * off)) continue
      near++
      x -= wayX
      z -= wayZ
    }
    const far = Math.hypot(x, z)
    if (near === 0) return false
    // as near on both sides
    if (far < 0.01) {
      isStuck = true
      return false
    }
    const step = GIVES_ROOM * dt, from = [player.x, player.z] as const
    player.moveBy((x / far) * step, (z / far) * step, true)
    isStuck = Math.hypot(player.x - from[0], player.z - from[1]) < step * STUCK
    return !isStuck
  }
  return {
    get isTight() {
      return isStuck
    },
    draw() {
      const body = avatar()
      if (!body || isClimbing()) return
      const { position } = body.root
      if (position.x === player.drawnX && position.y === player.drawnFeet && position.z === player.drawnZ) return
      position.set(player.drawnX, player.drawnFeet, player.drawnZ)
      body.root.updateMatrixWorld(true)
    },
    speed(dt, isCrouched) {
      if (!isCrouched || player.walkIntent.some(Boolean)) isStuck = false
      const isGivingRoom = dt > 0 && isCrouched && giveRoom(dt)
      const { x, z } = player.comes()
      avatar()?.root.position.set(x, player.drawnFeet, z)
      if (dt > 0 && was) {
        // a jump of position faster than the player can run is a teleport (`look`, an area opening), not a stride
        const raw = Math.hypot(x - was[0], z - was[1]) / dt
        speed = raw > MAX_STRIDE_SPEED ? 0 : speed + (raw - speed) * (1 - Math.exp(-dt * SPEED_FOLLOW))
        if (speed < STANDS) speed = 0
        // from its first step: read at rest it would kneel there
        if (isGivingRoom) speed = Math.max(speed, GIVES_ROOM)
      }
      was = [x, z]
      return speed
    },
    settle() {
      if (!isHeld()) avatar()?.settlePlace?.(move)
    },
    put(move) {
      const { x, z } = player
      move()
      if (Math.hypot(player.x - x, player.z - z) <= PUT_FROM) return
      was = null
      speed = 0
    },
    forget() {
      was = null
    },
  }
}
