/**
 * The weapon in the hand as a thing to throw (G; the owner, 2026-12-07: G did nothing with a pistol or the vz. 61 drawn from the hotbar). A weapon in hand is the world object
 * it is: the hand carries it forward along the aim (the `thrown` holster move, seen like the toss) and lets go, and the object flies with the push of any throw (`throwImpulse`).
 * What the weapon was rides with the object: its damage (a tool picked up from the world, `saved`) and its rounds and accessories (`WeaponState.snapshot`), which come back
 * when it is picked up again (`restore`). With a weapon in each hand the right one goes first and the left one comes to the working hand for the next G. Nothing is thrown in
 * silence: what cannot be thrown says why.
 */
import { HANDS_TIMING } from '@adatechnology/game-player'
import type { HandPose, HostEvent } from '@adatechnology/game-contracts'
import type { DestructionWorld, Quat, Vec3 } from '@adatechnology/game-destruction'
import type { WeaponState } from '@adatechnology/game-weapons'

/** The holster slot of a thrown weapon (`THROWN_SLOT` of game-weapons-three): the hand carries it forward and lets go. */
export const THROWN_SLOT = 'thrown'

/** The push of a throw at `speed` (m/s) along `direction` on a thing of `massKg`, with a little lift: the same for a piece held and a weapon. */
export const throwImpulse = (direction: readonly number[], speed: number, massKg: number): Vec3 => [(direction[0] ?? 0) * speed * massKg, ((direction[1] ?? 0) * speed + 1.2) * massKg, (direction[2] ?? 0) * speed * massKg]

export type SavedObject = NonNullable<ReturnType<DestructionWorld['serializeObject']>>
export type WeaponSnapshot = ReturnType<WeaponState['snapshot']>
/** A tool of the arsenal picked up from the world: the object it was, damage and all. */
export type CarriedTool = { readonly weaponId: string; readonly itemId: string; readonly name: string; readonly saved: SavedObject }
type HandTool = { readonly id: string; readonly state: WeaponState }

export type WeaponThrowHost = {
  readonly world: Pick<DestructionWorld, 'state' | 'loadObject' | 'setTransform' | 'has'>
  /** The catalogue: the item whose `weapon` is the weapon is the object a weapon of the hotbar is. */
  readonly catalog: readonly { readonly id: string; readonly name?: string; readonly weapon?: string }[]
  /** The hotbar: a weapon thrown leaves it while no hand holds it, and comes back when it is picked up. */
  readonly loadout: string[]
  /** The weapon states of the hotbar by id: the one thrown leaves (its state goes with the object), so the next one drawn is a fresh one. */
  readonly tools: Map<string, WeaponState>
  readonly carried: { get(): CarriedTool | null; set(carried: CarriedTool | null): void }
  /** The weapon in each hand (`L` null with one). */
  hands(): { readonly R: HandTool; readonly L: HandTool | null }
  /** The right hand bare (`hand`), or the left hand's weapon brought to it (`left`). */
  free(next: 'hand' | 'left'): void
  /** The tool picked up leaves the hand: the bag's hand slot and its condition. */
  release(weaponId: string): void
  /** A weapon state rebuilt from its snapshot, put in `tools`. */
  adopt(snapshot: WeaponSnapshot): void
  aim(): { readonly origin: Vec3; readonly direction: Vec3 }
  feet(): { readonly x: number; readonly z: number; readonly yaw: number }
  groundAt(x: number, z: number): number
  spawn(itemId: string, position: Vec3, yaw: number): string
  redraw(objectId: string): void
  pieceOf(objectId: string): { readonly mass: number; velocity: Vec3 } | undefined
  impulse(objectId: string, impulse: Vec3): void
  /** The object left the hand along `direction` at `speed` (a blade thrown turns end over end, `thrown-blades.ts`). */
  launched?(objectId: string, weapon: string, flight: { readonly direction: Vec3; readonly speed: number }): void
  /** Where the right hand holds its weapon now, for the move to start from it. */
  handPose(): HandPose | null
  /** True with no body whose hands could be seen: the throw is at once. */
  instant(): boolean
  emit(event: HostEvent): void
  sound(position: Vec3, volume: number): void
  /** The log line of a throw or a drop, the HUD line of what could not be thrown. */
  report(type: 'throw' | 'drop', what: { readonly objectId: string; readonly itemId: string; readonly name: string }, data?: Readonly<Record<string, unknown>>): void
  say(key: 'hud.throw_nothing' | 'hud.throw_no_item', weapon?: string): void
}

export type WeaponThrow = {
  /** Throws the weapon of the working hand at `speed`; false, and the HUD says why, with nothing to throw. */
  throw(speed: number): boolean
  /** The tool picked up goes back into the world at the feet as the object it was, damage and all. */
  putDown(): void
  /** The tool picked up goes back into the world upright at `point` (e.g. a skillet set on a burner), damage and all. */
  putDownAt(point: Vec3, yaw?: number): boolean
  /** An object taken out of the world comes back with its damage: at the feet, or ahead along the aim when `thrown`. */
  respawn(itemId: string, saved: SavedObject | null, thrown: boolean): string
  /** The weapon picked up as `objectId` gets back the rounds and accessories it was thrown with; false for an object that was never a weapon in hand. */
  restore(objectId: string): boolean
  /** Moves the throws on their way by the frame's `dt`: each object leaves the hand at the end of its move. */
  update(dt: number): void
}

type Flight = { readonly weapon: string; readonly itemId: string; readonly name: string; readonly saved: SavedObject | null; readonly snapshot: WeaponSnapshot; readonly speed: number; left: number }

export const createWeaponThrow = (host: WeaponThrowHost): WeaponThrow => {
  const flights: Flight[] = []
  /** The weapon states that rode with the objects thrown, by object id; an object gone from the world is forgotten at the next throw. */
  const riding = new Map<string, WeaponSnapshot>()
  const respawnAt = (itemId: string, saved: SavedObject | null, point: Vec3, yaw: number): string => {
    const objectId = host.spawn(itemId, point, yaw)
    if (!saved) return objectId
    const pose = host.world.state(objectId)
    host.world.loadObject(saved, objectId)
    if (pose) host.world.setTransform(objectId, [pose.position[0], pose.position[1], pose.position[2]], [pose.rotation[0], pose.rotation[1], pose.rotation[2], pose.rotation[3]] as Quat)
    host.redraw(objectId)
    return objectId
  }
  const respawn = (itemId: string, saved: SavedObject | null, thrown: boolean): string => {
    const { origin, direction } = host.aim()
    const feet = host.feet()
    const x = thrown ? origin[0] + direction[0] * 0.5 : feet.x - Math.sin(feet.yaw) * 0.7
    const z = thrown ? origin[2] + direction[2] * 0.5 : feet.z - Math.cos(feet.yaw) * 0.7
    const y = thrown ? origin[1] - 0.3 + direction[1] * 0.5 : host.groundAt(x, z)
    return respawnAt(itemId, saved, [x, y, z], feet.yaw)
  }
  const launch = (flight: Flight): void => {
    const objectId = respawn(flight.itemId, flight.saved, true)
    for (const id of riding.keys()) if (!host.world.has(id)) riding.delete(id)
    riding.set(objectId, flight.snapshot)
    const piece = host.pieceOf(objectId)
    const mass = piece?.mass ?? 0
    if (piece) {
      piece.velocity = [0, 0, 0]
      const direction = host.aim().direction
      host.impulse(objectId, throwImpulse(direction, flight.speed, mass))
      host.launched?.(objectId, flight.weapon, { direction, speed: flight.speed })
    }
    const at = host.world.state(objectId)?.position
    if (at) host.sound([at[0], at[1], at[2]], Math.min(1, 0.3 + flight.speed * 0.04))
    host.report('throw', { objectId, itemId: flight.itemId, name: flight.name }, { speedMs: flight.speed, massKg: mass, weapon: flight.weapon, rounds: flight.snapshot.ammo })
  }
  const update = (dt: number): void => {
    for (const flight of [...flights]) {
      flight.left -= dt
      if (flight.left > 0) continue
      flights.splice(flights.indexOf(flight), 1)
      launch(flight)
    }
  }
  return {
    throw(speed) {
      const { R, L } = host.hands()
      if (R.state.def.category === 'hand' && !L) {
        host.say('hud.throw_nothing')
        return false
      }
      const carried = host.carried.get()
      const own = carried?.weaponId === R.id ? carried : null
      const entry = own ? { id: own.itemId, name: own.name } : host.catalog.find((candidate) => candidate.weapon === R.id)
      if (!entry) {
        host.say('hud.throw_no_item', R.id)
        return false
      }
      const from = host.handPose()
      const seconds = host.instant() ? 0 : HANDS_TIMING.drop
      if (own) {
        host.carried.set(null)
        host.release(R.id)
      }
      if (host.tools.get(R.id) === R.state) host.tools.delete(R.id)
      host.free(L ? 'left' : 'hand')
      if (host.hands().R.id !== R.id && host.loadout.includes(R.id)) host.loadout.splice(host.loadout.indexOf(R.id), 1)
      host.emit({ type: 'holster', weapon: R.id, slot: THROWN_SLOT, on: true, ...(from ? { from } : {}), seconds })
      flights.push({ weapon: R.id, itemId: entry.id, name: entry.name ?? R.id, saved: own?.saved ?? null, snapshot: R.state.snapshot(), speed, left: seconds })
      update(0)
      return true
    },
    putDown() {
      const tool = host.carried.get()
      if (!tool) return
      host.carried.set(null)
      host.release(tool.weaponId)
      const objectId = respawn(tool.itemId, tool.saved, false)
      host.report('drop', { objectId, itemId: tool.itemId, name: tool.name })
    },
    putDownAt(point, yawOverride) {
      const tool = host.carried.get()
      if (!tool) return false
      host.carried.set(null)
      host.release(tool.weaponId)
      const yaw = yawOverride ?? host.feet().yaw
      // cast_iron_skillet's pan bowl is centered at local x = -0.09 m (handle extends to +X), so shift spawn by +0.09 m along local +X to center the pan on the burner
      const at: Vec3 = tool.itemId === 'cast_iron_skillet' || tool.itemId === 'item_cast_iron_skillet'
        ? [point[0] + 0.09 * Math.cos(yaw), point[1], point[2] - 0.09 * Math.sin(yaw)]
        : point
      const objectId = respawnAt(tool.itemId, tool.saved, at, yaw)
      host.free('hand')
      host.report('drop', { objectId, itemId: tool.itemId, name: tool.name })
      return true
    },
    respawn,
    restore(objectId) {
      const snapshot = riding.get(objectId)
      if (!snapshot) return false
      riding.delete(objectId)
      host.adopt(snapshot)
      return true
    },
    update,
  }
}
