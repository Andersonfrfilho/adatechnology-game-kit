/**
 * The room's seats, the one mechanic for every seat: an item of the catalogue that brings seats (`TestRoomItem.seats`) and what a module hands the host
 * (`ModuleHost.seating`, the furniture of a house) are sat on the same way. Sitting and getting up are animated (the body goes from its feet to the seat and back);
 * seated, the walk is held, the view stays within reach of the seat's facing and pitch, and a walk key, E or Space gets the player up at the seat's exit.
 */
import type * as THREE_NS from 'three'
import type { HostSeatHolder, HostSeating, ItemSeat, Vec3 } from '@adatechnology/game-contracts'
import type { WayState } from './item-leaves'
import type { Player } from './player'
import { SEATED_BOOM_PITCH, SEAT_LOOK, SEAT_SECONDS, STAND_KEYS, ease, lerpAngle, lerpVec } from './seat-motion'

const SIT_EYE = 0.62
const LIE_EYE = 0.18
const STANDING_EYE = 1.7
/** How far from the seat (m) the spot the body sat down from still counts as a way out: a vehicle seat driven off is not left back where it was boarded. */
const CAME_FROM_REACH = 2.5

/** Something the player can sit on: where its object is drawn now and the seats it brings. */
export type SeatHolder = {
  readonly objectId: string
  readonly root: THREE_NS.Object3D
  readonly seats: readonly ItemSeat[]
}

/** The seat the player is on. */
export type RoomSeat = {
  readonly objectId: string
  readonly seatId: string
  readonly pose: ItemSeat['pose']
  /** The point of the seat's surface under the hips (sit) or the pelvis (lie), in the world. */
  readonly hips: Vec3
  /** The view's yaw that looks the way the seat faces. */
  readonly facing: number
}

/** How far the body is in the seat now: 0 on its feet, 1 seated; the room hands it to the body. */
export type SeatMotion = {
  readonly pose: ItemSeat['pose']
  /** World height of the seat's surface. */
  readonly surface: number
  readonly facing: number
  readonly progress: number
}

export type SeatingOptions = {
  readonly THREE: typeof THREE_NS
  readonly player: Player
  /** The aimed thing that has seats, or null. */
  pick(): SeatHolder | null
  /** The thing with that object id, or null when it is gone. */
  find(objectId: string): SeatHolder | null
  /** Height of the ground at a point, where the player stands when getting up. */
  groundAt(x: number, z: number): number
  /**
   * The leaf of the object that closes the way from a seat's entry to the seat (the door of a sauna), opened by the hand: answers whether it is open enough to go
   * through yet, or null when nothing closes the way. The body waits on its feet until it is open, then goes in.
   */
  openWay?(objectId: string, from: Vec3, to: Vec3): (() => WayState) | null
  onSit?(seat: RoomSeat): void
  onStand?(seat: RoomSeat): void
  /** The room draws a body that sits by its pose: the eye is the body's, the player's own stays at standing height over the floor. */
  hasBody?(): boolean
}

export type Seating = {
  /** Sits on `objectId` (default: the aimed thing), on `seatId` (default: the seat nearest the player, of `pose` when the thing has one). Null when there is no seat there. */
  sit(objectId?: string, seatId?: string, pose?: ItemSeat['pose']): RoomSeat | null
  /** Whether `objectId` has a seat the player can sit on: `seatId`, or any. */
  has(objectId: string, seatId?: string): boolean
  /** Sits on a seat a module hands the room (`ModuleHost.seating`); `onStand` is called once when the player gets up. */
  sitOn(holder: SeatHolder | HostSeatHolder, seatId: string, onStand?: () => void): RoomSeat | null
  /** Starts getting up at the seat's exit; false when not seated or the exit is blocked. */
  stand(): boolean
  /** Once a frame, before the player moves: the animation runs, and a walk key or a jump gets up. */
  update(dt: number): void
  /**
   * A key went down: seated (or getting up), E and Space are the seat's (true) and a fresh press gets up. The key goes no further, not to the room (E would grab
   * the seat) nor to a module that listens to it (a house would sit again).
   */
  takesKey(code: string, event?: Pick<KeyboardEvent, 'repeat' | 'stopImmediatePropagation'>): boolean
  /** Lets go of the seat without moving the player (the room is reset). */
  release(): void
  /** The seat the player is on, getting on or getting off; null on its feet. */
  readonly seat: RoomSeat | null
  readonly motion: SeatMotion | null
  /** The yaw the body faces: the seat's while seated, the view's on its feet, eased between. */
  bodyYaw(viewYaw: number): number
  /** What the body is told of the seat (`RoomAvatarState.seat`), the surface measured from the feet drawn at `feet`; null on its feet. */
  bodySeat(feet: number): { readonly pose: ItemSeat['pose']; readonly surface: number; readonly progress: number; readonly recline?: number } | null
  /** The third-person boom's pitch: seated it stays over the body (a boom under the seat would look up through the furniture), eased in with the seat. */
  boomPitch(viewPitch: number): number
  /** The seating a module gets (`ModuleHost.seating`). */
  readonly host: HostSeating
}

type Phase = {
  kind: 'in' | 'seated' | 'out'
  seconds: number
  /** Where the player's eye starts (in) or ends (out). */
  end: Vec3
  /** Where the eye passes on its way in, over the seat's entry (a doorway), when the seat has one. */
  via?: Vec3
  fromYaw: number
  fromPitch: number
  /** The floor under the seat, where a body's feet stay. */
  floor: number
  onStand?: () => void
  /** The leaf on the way in is not open yet: the body waits on its feet until it is (`SeatingOptions.openWay`). */
  door?: () => WayState
}

export function createSeating(o: SeatingOptions): Seating {
  const { THREE, player } = o
  const v = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  let current: RoomSeat | null = null
  let phase: Phase | null = null
  const handed = new Map<string, SeatHolder>()

  const toWorld = (root: THREE_NS.Object3D, local: Vec3): Vec3 => {
    root.updateWorldMatrix(true, false)
    v.set(local[0], local[1], local[2]).applyMatrix4(root.matrixWorld)
    return [v.x, v.y, v.z]
  }
  const yawOf = (root: THREE_NS.Object3D): number => {
    root.getWorldQuaternion(q)
    return e.setFromQuaternion(q, 'YXZ').y
  }
  const holderOf = (objectId: string): SeatHolder | null => handed.get(objectId) ?? o.find(objectId)
  const seatOf = (seat: RoomSeat): ItemSeat | undefined => holderOf(seat.objectId)?.seats.find((s) => s.id === seat.seatId)
  const nearest = (holder: SeatHolder, pose?: ItemSeat['pose']): ItemSeat | undefined => {
    let best: ItemSeat | undefined
    let bestDistance = Infinity
    const ofPose = holder.seats.filter((seat) => seat.pose === pose)
    for (const seat of ofPose.length > 0 ? ofPose : holder.seats) {
      const [x, , z] = toWorld(holder.root, seat.pos)
      const distance = Math.hypot(x - player.x, z - player.z)
      if (distance < bestDistance) {
        best = seat
        bestDistance = distance
      }
    }
    return best
  }
  /** The player's own eye when seated: at standing height over the floor with a body (the body's eye is the camera), over the seat without one. */
  const seatedEye = (seat: RoomSeat, floor: number): Vec3 => {
    const y = o.hasBody?.() ? floor + STANDING_EYE : seat.hips[1] + (seatOf(seat)?.eye ?? (seat.pose === 'lie' ? LIE_EYE : SIT_EYE))
    return [seat.hips[0], y, seat.hips[2]]
  }
  const hold = (): void => {
    player.setSeated(true)
    player.setWalkHeld(true)
    if (current) player.setLookLimit({ yaw: current.facing, ...SEAT_LOOK[current.pose] })
  }
  const release = (): void => {
    player.setSeated(false)
    player.setWalkHeld(false)
    player.setLookLimit(null)
    if (current) handed.delete(current.objectId)
    current = null
    phase = null
  }
  const begin = (holder: SeatHolder, seat: ItemSeat, onStand?: () => void): RoomSeat => {
    if (current) release()
    // a seat faces the front of its item (+z); the view looks down -z at yaw 0
    current = { objectId: holder.objectId, seatId: seat.id, pose: seat.pose, hips: toWorld(holder.root, seat.pos), facing: yawOf(holder.root) + seat.ry + Math.PI }
    const entry = seat.entry ? toWorld(holder.root, seat.entry) : undefined
    const door = entry ? o.openWay?.(holder.objectId, entry, current.hips) : null
    phase = { kind: 'in', seconds: 0, end: [player.x, player.feet + STANDING_EYE, player.z], ...(entry ? { via: [entry[0], player.feet + STANDING_EYE, entry[2]] as Vec3 } : {}), fromYaw: player.yaw, fromPitch: player.pitch, floor: player.feet, ...(onStand ? { onStand } : {}), ...(door ? { door } : {}) }
    if (holder.root !== o.find(holder.objectId)?.root) handed.set(holder.objectId, holder)
    if (!door) hold()
    o.onSit?.(current)
    return current
  }
  /** The leaf on the way in is open: the body goes in from where the hand left it. */
  const throughDoor = (p: Phase): void => {
    delete p.door
    p.end = [player.x, player.feet + STANDING_EYE, player.z]
    p.fromYaw = player.yaw
    p.fromPitch = player.pitch
    hold()
  }
  /** A seat that moves (the seat of a vehicle driven) takes the seated body with it: the hips, the facing, the floor under the feet and the view turn with the holder. */
  const follow = (): void => {
    if (!current || !phase) return
    const holder = holderOf(current.objectId)
    const seat = seatOf(current)
    if (!holder || !seat) return
    const hips = toWorld(holder.root, seat.pos)
    const facing = yawOf(holder.root) + seat.ry + Math.PI
    const turn = facing - current.facing
    const rise = hips[1] - current.hips[1]
    if (!turn && !rise && hips[0] === current.hips[0] && hips[2] === current.hips[2]) return
    current = { ...current, hips, facing }
    phase.floor += rise
    player.setPose(seatedEye(current, phase.floor), player.yaw + turn, player.pitch)
  }
  /** The seat is gone under the player: on its feet where it is, at once. */
  const dropOff = (): void => {
    const left = current
    const onStand = phase?.kind === 'out' ? undefined : phase?.onStand
    player.setPose([player.x, o.groundAt(player.x, player.z) + STANDING_EYE, player.z], player.yaw, player.pitch)
    release()
    if (left) o.onStand?.(left)
    onStand?.()
  }

  const seating: Seating = {
    sit(objectId, seatId, pose) {
      const holder = objectId ? holderOf(objectId) : o.pick()
      if (!holder) return null
      const seat = seatId ? holder.seats.find((s) => s.id === seatId) : nearest(holder, pose)
      return seat ? begin(holder, seat) : null
    },
    has(objectId, seatId) {
      const seats = holderOf(objectId)?.seats ?? []
      return seatId ? seats.some((s) => s.id === seatId) : seats.length > 0
    },
    sitOn(holder, seatId, onStand) {
      const seat = holder.seats.find((s) => s.id === seatId)
      if (!seat) return null
      return begin({ objectId: holder.objectId, root: holder.root as THREE_NS.Object3D, seats: holder.seats }, seat, onStand)
    },
    stand() {
      if (!current || !phase) return false
      if (phase.kind === 'out') return true
      const seat = seatOf(current)
      const holder = holderOf(current.objectId)
      if (!holder || !seat) {
        dropOff()
        return true
      }
      // the seat's own exit; blocked (that side of a bed against the wall), the exits of the item's other seats, then where the body stood to sit down
      const exits = [seat, ...holder.seats.filter((other) => other !== seat)].map((other) => toWorld(holder.root, other.exit))
      if (Math.hypot(phase.end[0] - current.hips[0], phase.end[2] - current.hips[2]) < CAME_FROM_REACH) exits.push(phase.end)
      const exit = exits.find(([x, , z]) => player.canStand(x, z))
      if (!exit) return false
      const [x, , z] = exit
      const onStand = phase.onStand
      const floor = o.groundAt(x, z)
      phase = { kind: 'out', seconds: 0, end: [x, floor + STANDING_EYE, z], fromYaw: player.yaw, fromPitch: player.pitch, floor: phase.floor }
      o.onStand?.(current)
      onStand?.()
      return true
    },
    update(dt) {
      if (!current || !phase) return
      if (!holderOf(current.objectId)) {
        dropOff()
        return
      }
      const way = phase.door?.()
      if (way === 'opening') return
      // the hand let go and the leaf did not open (in the way, locked): the body stays on its feet, outside
      if (way === 'shut') return dropOff()
      if (way === 'open') throughDoor(phase)
      phase.seconds += dt
      const k = ease(phase.seconds / SEAT_SECONDS[current.pose])
      if (phase.kind === 'in') {
        const look = SEAT_LOOK[current.pose]
        const eye = seatedEye(current, phase.floor)
        const at = !phase.via ? lerpVec(phase.end, eye, k) : k < 0.5 ? lerpVec(phase.end, phase.via, k * 2) : lerpVec(phase.via, eye, (k - 0.5) * 2)
        player.setPose(at, lerpAngle(phase.fromYaw, current.facing, k), phase.fromPitch + (look.pitch - phase.fromPitch) * k)
        if (k >= 1) phase.kind = 'seated'
        hold()
        return
      }
      if (phase.kind === 'out') {
        player.setPose(lerpVec(seatedEye(current, phase.floor), phase.end, k), player.yaw, player.pitch)
        if (k >= 1) release()
        else hold()
        return
      }
      follow()
      const [walkX, walkZ] = player.walkIntent
      if (walkX || walkZ || player.keys.has('Space')) {
        seating.stand()
        return
      }
      // pushing or carrying lets the walk go when it ends: the seat holds it again
      hold()
    },
    takesKey(code, event) {
      if (!current || !STAND_KEYS.includes(code)) return false
      if (!event?.repeat) seating.stand()
      event?.stopImmediatePropagation()
      return true
    },
    release,
    get seat() {
      return current
    },
    get motion() {
      if (!current || !phase) return null
      const k = ease(phase.seconds / SEAT_SECONDS[current.pose])
      const progress = phase.kind === 'seated' ? 1 : phase.kind === 'in' ? k : 1 - k
      return { pose: current.pose, surface: current.hips[1], facing: current.facing, progress }
    },
    bodyYaw(viewYaw) {
      const motion = seating.motion
      return motion ? lerpAngle(viewYaw, motion.facing, motion.progress) : viewYaw
    },
    bodySeat(feet) {
      const motion = seating.motion
      if (!motion) return null
      const recline = current ? seatOf(current)?.recline : undefined
      return { pose: motion.pose, surface: motion.surface - feet, progress: motion.progress, ...(recline ? { recline } : {}) }
    },
    boomPitch(viewPitch) {
      const motion = seating.motion
      return motion ? Math.min(viewPitch, viewPitch + (SEATED_BOOM_PITCH - viewPitch) * motion.progress) : viewPitch
    },
    host: {
      sit: (holder, seatId, onStand) => seating.sitOn(holder, seatId, onStand) !== null,
      stand: () => seating.stand(),
      get current() {
        return current ? { objectId: current.objectId, seatId: current.seatId, pose: current.pose, progress: seating.motion?.progress ?? 1 } : null
      },
    },
  }
  return seating
}
