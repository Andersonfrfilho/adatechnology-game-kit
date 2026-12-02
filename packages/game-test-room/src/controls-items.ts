/**
 * The items the room lends an object's uses (`ItemControlsHost.itemAt` and the rest): the cup in the hand or on the counter, the dishes in a basin, the detergent
 * and the sponge. The room keeps per item how dirty it is, the foam on it and what is left of a consumable, and draws them through the item's own hooks
 * (`TestableItem.wash`); the foam on the body is kept too, for the avatar to draw. A drawn content of a piece (`userData.contents`: a plate in the sink's basin) is
 * offered like a loose item and becomes one, at its place, the first time a use acts on it.
 */
import type * as THREE_NS from 'three'
import { bodyFoamOf, isBodyWashTarget } from '@adatechnology/game-contracts'
import type { BodyFoamAmounts, BodyWashTarget, ItemControlsHost, ItemDose, ReachedItem, Vec3 } from '@adatechnology/game-contracts'
import type { DestructionWorld } from '@adatechnology/game-destruction'
import type { Piece } from '@adatechnology/game-destruction-three'
import type { FluidWorld } from '@adatechnology/game-fluids'
import { addFoam, aimHandUse, barScale, emptyFoam, foamLeft, fullConsumable, remainingShare, rinseFoam, takeDose } from '@adatechnology/game-items'
import type { ConsumableState, FoamState, HandUseDef } from '@adatechnology/game-items'
import type { ObjectRegistry } from '@adatechnology/game-kit-defaults/world'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { GRAB_REACH } from './contents-take'
import { catalogIdOf, holdsThings, matchItemId, pickReached } from './controls-items-pick'
import type { Entry } from './room-entry'
import type { TestRoomItem } from './types'

/** The item uses `ItemControlsHost` asks of the room beyond the hand and the parts. */
export type ItemsHost = Required<Pick<ItemControlsHost, 'itemAt' | 'itemsInside' | 'takeDose' | 'playUse' | 'holdItem' | 'placeItem' | 'setDirt' | 'fillItem' | 'drinkItem' | 'drinkFromHands' | 'lather' | 'rinse' | 'vesselAt' | 'handsFree' | 'approach'>>

export interface RoomItemsDeps {
  readonly THREE: typeof THREE_NS
  readonly entries: Pick<ObjectRegistry<Entry>, 'get' | 'values' | 'on'>
  readonly fluids: Pick<FluidWorld, 'container' | 'fill' | 'drink'>
  readonly handUses: readonly HandUseDef[]
  readonly pieces: ReadonlyMap<string, Piece>
  readonly world: Pick<DestructionWorld, 'setTransform'>
  /** The room's catalogue, for a drawn content to become the item it is. */
  readonly catalog: ReadonlyMap<string, TestRoomItem>
  /** The object in the hand now (closed on it, not on its way), or null. */
  heldId(): string | null
  /** The player's eye, world metres: reach is measured from it. */
  eye(): Vec3
  /** Both hands free: nothing held, no weapon or tool in them. */
  handsFree(): boolean
  /** One step of the body toward a world point (`createStepToward`); true once there or stopped. */
  stepToward(point: Vec3, dt: number): boolean
  /** The body drinks `litres` of `liquid` not held in any vessel of the world (from the cupped hands): its thirst goes down as from a glass. Returns the litres drunk. */
  quench(liquid: string, litres: number): number
  /** A world point in the frame of the eye the hand uses are keyed in (x right, y up, z back toward the eye). */
  eyeFrame(point: Vec3): Vec3
  /** What the item's module built under the room's root (the hooks draw on it). */
  drawnOf(root: THREE_NS.Object3D): THREE_NS.Object3D
  /** The catalogue item made an object of the world at `position`; returns its id. */
  spawn(catalogId: string, position: Vec3, rotationY: number): string
  /** The hand reaches for the piece and closes on it; false when it cannot (too heavy, the hand busy). */
  grab(objectId: string, piece: Piece): boolean
  /** The piece held let go still at a world point. */
  placeHeld(point: Vec3): boolean
  /**
   * The body plays the hand use on the item drawn at `root`, as a pose only (no effect, nothing spent), and answers what plays it; null while another use plays,
   * unless the one playing is `over` (a pose these uses started gives way to the next step of the same routine: filling the glass, then drinking it).
   */
  playPose(def: HandUseDef, root: THREE_NS.Object3D, over: object | null): object | null
}

export interface RoomItems {
  /** The item uses of the host lent to the object `objectId`. */
  hostFor(objectId: string): ItemsHost
  /** The item `objectId` is this dirty now (an area's placement, a use's scrub). */
  setDirt(objectId: string, dirt: number): void
  /** The foam on the body, by the regions the avatar draws. */
  bodyFoam(): BodyFoamAmounts
}

/** What `userData.contents` of a drawn stack says (game-interactables-three `contents.ts`). */
interface DrawnTag {
  readonly item: string
  readonly object?: string
  readonly container?: string
  readonly slot?: number
  readonly data?: { readonly dirt?: unknown }
}

interface Drawn {
  readonly key: string
  readonly node: THREE_NS.Object3D
  readonly tag: DrawnTag
}

/** Metres a piece's origin may lie past the reach while what is drawn in it is within reach (a long counter, a wardrobe). */
const CONTENTS_HOLDER_MARGIN = 3

/** Prefix of the id the room gives a drawn content while it is not an object of the world yet. */
export const CONTENTS_ID_PREFIX = 'contents:'

const tagOf = (node: THREE_NS.Object3D): DrawnTag | undefined => {
  const tag: unknown = node.userData.contents
  return typeof tag === 'object' && tag !== null && typeof (tag as DrawnTag).item === 'string' ? (tag as DrawnTag) : undefined
}

const shown = (node: THREE_NS.Object3D): boolean => {
  for (let at: THREE_NS.Object3D | null = node; at; at = at.parent) if (!at.visible) return false
  return true
}

const clampShare = (value: number): number => Math.min(1, Math.max(0, value))
/** The most a vessel to drink from holds, litres: a glass, a mug or a coffee cup fits a hand; a bucket is not drunk from. */
export const DRINKING_VESSEL_LITRES = 1

export function createRoomItems(deps: RoomItemsDeps): RoomItems {
  const { THREE, entries, fluids } = deps
  const dirt = new Map<string, number>()
  const foam = new Map<string, FoamState>()
  const consumed = new Map<string, ConsumableState>()
  const sizes = new Map<string, number>()
  /** A drawn content made an object of the world: its content id to the object's id. */
  const materialized = new Map<string, string>()
  const bodyFoam = new Map<BodyWashTarget, FoamState>()
  const point = new THREE.Vector3()
  const box = new THREE.Box3()

  entries.on((event) => {
    if (event.kind !== 'removed') return
    for (const kept of [dirt, foam, consumed, sizes]) kept.delete(event.id)
    for (const [key, id] of materialized) if (id === event.id || key.startsWith(`${CONTENTS_ID_PREFIX}${event.id}/`)) materialized.delete(key)
    for (const key of dirt.keys()) if (key.startsWith(`${CONTENTS_ID_PREFIX}${event.id}/`)) dirt.delete(key)
  })

  const catalogEntry = (item: string): TestRoomItem | undefined => [...deps.catalog.values()].find((entry) => matchItemId(catalogIdOf(entry.id, entry), [item]) !== undefined)
  const contentsOf = (root: THREE_NS.Object3D, ownerId: string): Drawn[] => {
    const drawn: Drawn[] = []
    root.traverse((node) => {
      const tag = tagOf(node)
      if (tag && node.parent && shown(node)) drawn.push({ key: `${CONTENTS_ID_PREFIX}${tag.object ?? ownerId}/${tag.container ?? ''}/${tag.slot ?? node.id}`, node, tag })
    })
    return drawn
  }
  const loose = (): Entry[] => [...entries.values()].filter((e) => e.piece !== null && !e.arena)
  const dirtOf = (id: string, tag?: DrawnTag): number => dirt.get(id) ?? (typeof tag?.data?.dirt === 'number' ? clampShare(tag.data.dirt) : 0)
  const worldOf = (node: THREE_NS.Object3D): Vec3 => {
    node.getWorldPosition(point)
    return [point.x, point.y, point.z]
  }
  const local = (root: THREE_NS.Object3D | undefined, at: Vec3): Vec3 | undefined => {
    if (!root) return undefined
    root.updateMatrixWorld(true)
    root.worldToLocal(point.set(at[0], at[1], at[2]))
    return [point.x, point.y, point.z]
  }
  const boxOf = (node: THREE_NS.Object3D): { min: Vec3; max: Vec3 } => {
    box.setFromObject(node)
    return { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] }
  }

  const liquidOf = (e: Entry): ReachedItem['liquid'] => {
    const c = e.containerId ? fluids.container(e.containerId) : null
    return c ? { ...(c.liquid ? { kind: c.liquid } : {}), litres: c.liters, capacity: c.capacity } : undefined
  }
  const remainingOf = (e: Entry): number | undefined => {
    const spec = e.item?.consumable
    return spec ? remainingShare(spec, consumed.get(e.so.objectId) ?? fullConsumable(spec)) : undefined
  }
  const reachedEntry = (e: Entry, itemId: string, where: ReachedItem['where'], asker: THREE_NS.Object3D | undefined): ReachedItem => {
    const at = local(asker, worldOf(e.so.root))
    const remaining = remainingOf(e)
    const liquid = liquidOf(e)
    return { objectId: e.so.objectId, itemId, name: e.name, where, dirt: dirtOf(e.so.objectId), ...(at ? { at } : {}), ...(remaining !== undefined ? { remaining } : {}), ...(liquid ? { liquid } : {}) }
  }
  const reachedDrawn = (d: Drawn, itemId: string, where: ReachedItem['where'], asker: THREE_NS.Object3D | undefined): ReachedItem => {
    const entry = catalogEntry(d.tag.item)
    const at = local(asker, worldOf(d.node))
    const capacity = entry?.fluid?.container.capacity
    const liquid = capacity !== undefined ? { ...(entry?.fluid?.container.liquid ? { kind: entry.fluid.container.liquid } : {}), litres: entry?.fluid?.container.liters ?? 0, capacity } : undefined
    return { objectId: d.key, itemId, name: entry?.name ?? d.tag.item, where, dirt: dirtOf(d.key, d.tag), ...(at ? { at } : {}), ...(entry?.consumable ? { remaining: 1 } : {}), ...(liquid ? { liquid } : {}) }
  }

  const isVessel = (e: Entry | undefined, item: TestRoomItem | undefined): boolean => Boolean(e?.containerId ?? item?.fluid)
  /** Whether a drawn thing stands inside the vessel drawn at `node` (a toothbrush in a mug). */
  const filled = (node: THREE_NS.Object3D, drawn: readonly Drawn[]): boolean => holdsThings(boxOf(node), drawn.filter((d) => d.node !== node).map((d) => worldOf(d.node)))

  /** Which items a use asks for: the catalogue id an item answers as, or undefined when it is not one. */
  type Match = (catalogId: string, entry: Entry | undefined, item: TestRoomItem | undefined) => string | undefined
  const byIds = (ids: readonly string[]): Match => (catalogId) => matchItemId(catalogId, ids)
  /** A vessel to drink from, by what it is: its container is open and fits a hand (`DRINKING_VESSEL_LITRES`). */
  const asVessel: Match = (catalogId, entry, item) => {
    const live = entry?.containerId ? fluids.container(entry.containerId) : null
    const container = live ? { capacity: live.capacity, closed: live.closed } : item?.fluid?.container
    return container && !container.closed && container.capacity <= DRINKING_VESSEL_LITRES ? catalogId : undefined
  }

  const itemAt = (objectId: string, match: Match): ReachedItem | null => {
    const asker = entries.get(objectId)?.so.root
    const heldId = deps.heldId()
    const held = heldId ? entries.get(heldId) : undefined
    const heldItem = held ? match(catalogIdOf(held.so.itemId, held.item), held, held.item) : undefined
    if (held && heldItem) return reachedEntry(held, heldItem, 'hand', asker)
    const eye = deps.eye()
    const eyePoint = new THREE.Vector3(eye[0], eye[1], eye[2])
    const near = [...entries.values()].filter((e) => e.so.root.getWorldPosition(point).distanceTo(eyePoint) <= GRAB_REACH + CONTENTS_HOLDER_MARGIN)
    const drawn = near.flatMap((e) => contentsOf(e.so.root, e.so.objectId))
    type Candidate = { where: 'reach'; dirt: number; distance: number; reached: () => ReachedItem }
    const candidates: Candidate[] = []
    for (const e of loose()) {
      const itemId = match(catalogIdOf(e.so.itemId, e.item), e, e.item)
      const distance = e.so.root.getWorldPosition(point).distanceTo(eyePoint)
      if (!itemId || e.so.objectId === heldId || distance > GRAB_REACH || (isVessel(e, e.item) && filled(e.so.root, drawn))) continue
      candidates.push({ where: 'reach', dirt: dirtOf(e.so.objectId), distance, reached: () => reachedEntry(e, itemId, 'reach', asker) })
    }
    for (const d of drawn) {
      const itemId = match(d.tag.item, undefined, catalogEntry(d.tag.item))
      const distance = d.node.getWorldPosition(point).distanceTo(eyePoint)
      if (!itemId || distance > GRAB_REACH || (isVessel(undefined, catalogEntry(d.tag.item)) && filled(d.node, drawn))) continue
      candidates.push({ where: 'reach', dirt: dirtOf(d.key, d.tag), distance, reached: () => reachedDrawn(d, itemId, 'reach', asker) })
    }
    return pickReached(candidates)?.reached() ?? null
  }

  const itemsInside = (objectId: string, ids: readonly string[], from: Vec3, to: Vec3): ReachedItem[] => {
    const asker = entries.get(objectId)?.so.root
    if (!asker) return []
    const within = (at: Vec3): boolean => {
      const p = local(asker, at)
      return p !== undefined && p.every((value, axis) => value >= (from[axis] ?? 0) && value <= (to[axis] ?? 0))
    }
    const found: ReachedItem[] = []
    for (const e of loose()) {
      const itemId = matchItemId(catalogIdOf(e.so.itemId, e.item), ids)
      if (itemId && e.so.objectId !== objectId && within(worldOf(e.so.root))) found.push(reachedEntry(e, itemId, 'inside', asker))
    }
    for (const d of contentsOf(asker, objectId)) {
      const itemId = matchItemId(d.tag.item, ids)
      if (itemId && within(worldOf(d.node))) found.push(reachedDrawn(d, itemId, 'inside', asker))
    }
    return found
  }

  /** The object of the world an id names: a drawn content becomes one, at its place, the first time. */
  const resolve = (id: string): Entry | undefined => {
    const made = materialized.get(id)
    if (made) return entries.get(made)
    if (!id.startsWith(CONTENTS_ID_PREFIX)) return entries.get(id)
    const drawn = [...entries.values()].flatMap((e) => contentsOf(e.so.root, e.so.objectId)).find((d) => d.key === id)
    const entry = drawn ? catalogEntry(drawn.tag.item) : undefined
    if (!drawn || !entry) return undefined
    const { min, max } = boxOf(drawn.node)
    const yaw = new THREE.Euler().setFromQuaternion(drawn.node.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y
    const objectId = deps.spawn(entry.id, [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2], yaw)
    materialized.set(id, objectId)
    const startDirt = dirtOf(id, drawn.tag)
    dirt.delete(id)
    discardObject3D(drawn.node)
    if (startDirt > 0) setDirt(objectId, startDirt)
    return entries.get(objectId)
  }

  const setDirt = (objectId: string, value: number): void => {
    const e = resolve(objectId)
    if (!e) return
    const now = clampShare(value)
    dirt.set(e.so.objectId, now)
    e.item?.wash?.dirt?.(deps.drawnOf(e.so.root), now)
  }

  const putStill = (e: Entry, at: Vec3): boolean => {
    if (deps.heldId() === e.so.objectId) return deps.placeHeld(at)
    const piece = deps.pieces.get(e.so.objectId)
    if (!piece) return false
    piece.root.position.set(at[0], at[1], at[2])
    const q = piece.root.quaternion
    deps.world.setTransform(e.so.objectId, at, [q.x, q.y, q.z, q.w])
    piece.velocity = [0, 0, 0]
    piece.angularVelocity = [0, 0, 0]
    piece.sleeping = true
    return true
  }

  const hold = (e: Entry): boolean => {
    const heldId = deps.heldId()
    if (heldId === e.so.objectId) return true
    const piece = deps.pieces.get(e.so.objectId)
    return heldId === null && piece !== undefined && deps.grab(e.so.objectId, piece)
  }

  const dose = (objectId: string, amount?: number): ItemDose => {
    const e = resolve(objectId)
    const spec = e?.item?.consumable
    if (!e || !spec) return { taken: e ? 1 : 0, short: !e, empty: !e }
    const id = e.so.objectId
    const result = takeDose(spec, consumed.get(id) ?? fullConsumable(spec), amount)
    consumed.set(id, result.state)
    if (spec.form === 'bar') {
      const size = sizes.get(id) ?? e.so.root.scale.x
      sizes.set(id, size)
      e.so.root.scale.setScalar(size * barScale(spec, result.state))
    }
    return { taken: result.taken, short: result.short, empty: result.empty }
  }

  const foamOn = (target: string, change: (state: FoamState) => FoamState): number => {
    if (isBodyWashTarget(target)) {
      const now = change(bodyFoam.get(target) ?? emptyFoam())
      bodyFoam.set(target, now)
      return foamLeft(now)
    }
    const e = resolve(target)
    if (!e) return 0
    const now = change(foam.get(e.so.objectId) ?? emptyFoam())
    foam.set(e.so.objectId, now)
    e.item?.wash?.foam?.(deps.drawnOf(e.so.root), foamLeft(now))
    return foamLeft(now)
  }

  // the pose these uses started last: the next one of a routine takes its place
  let ownPose: object | null = null
  let lastPose: object | null = null
  let nothingHeld: THREE_NS.Object3D | null = null
  const emptyHands = (): THREE_NS.Object3D => (nothingHeld ??= new deps.THREE.Object3D())

  /** An object-local point of the object `objectId` in world space (its own point where the object is gone). */
  const localToWorld = (objectId: string, at: readonly [number, number, number]): Vec3 => {
    const root = entries.get(objectId)?.so.root
    if (!root) return [at[0], at[1], at[2]]
    root.updateMatrixWorld(true)
    root.localToWorld(point.set(at[0], at[1], at[2]))
    return [point.x, point.y, point.z]
  }

  const hostFor = (objectId: string): ItemsHost => ({
    itemAt: (ids) => itemAt(objectId, byIds(ids)),
    itemsInside: (ids, from, to) => itemsInside(objectId, ids, [from[0], from[1], from[2]], [to[0], to[1], to[2]]),
    takeDose: dose,
    playUse: (clip, itemId, at) => {
      const found = deps.handUses.find((use) => use.id === clip)
      const def = found && at ? aimHandUse(found, deps.eyeFrame(localToWorld(objectId, at))) : found
      const e = itemId === undefined ? undefined : resolve(itemId)
      if (!def || (itemId !== undefined && !e)) return false
      if (e) hold(e)
      const heldId = deps.heldId()
      // empty hands (washing them, drinking from them) play the same use on nothing in them
      const root = e?.so.root ?? (heldId ? entries.get(heldId)?.so.root : undefined) ?? emptyHands()
      ownPose = deps.playPose(def, root, ownPose) ?? ownPose
      return ownPose !== null && lastPose !== ownPose ? ((lastPose = ownPose), true) : false
    },
    holdItem: (itemId) => {
      const e = resolve(itemId)
      return e !== undefined && hold(e)
    },
    placeItem: (itemId, at) => {
      const e = resolve(itemId)
      const asker = entries.get(objectId)?.so.root
      if (!e || !asker) return false
      asker.updateMatrixWorld(true)
      asker.localToWorld(point.set(at[0], at[1], at[2]))
      return putStill(e, [point.x, point.y, point.z])
    },
    setDirt,
    fillItem: (itemId, liquid, litres) => {
      const e = resolve(itemId)
      if (!e?.containerId) return 0
      const took = fluids.fill(e.containerId, liquid, litres)
      if (e.fluidStart !== undefined) e.fluidStart += took
      return took
    },
    drinkItem: (itemId, litres) => {
      const e = resolve(itemId)
      const drunk = e?.containerId ? (fluids.drink(e.containerId, litres)?.liters ?? 0) : 0
      if (e) e.fluidUsed = (e.fluidUsed ?? 0) + drunk
      return drunk
    },
    // the pace of the handfuls is the use's (DRINK_HANDS_LPS of game-interactables); the rest of the stream runs off through the fingers into the bowl
    drinkFromHands: (liquid, litres) => deps.quench(liquid, Math.max(0, litres)),
    vesselAt: () => itemAt(objectId, asVessel),
    handsFree: () => deps.handsFree(),
    approach: (at, dt) => deps.stepToward(localToWorld(objectId, at), dt),
    lather: (target, amount) => foamOn(target, (state) => addFoam(state, amount)),
    rinse: (target, flowLps, dt) => foamOn(target, (state) => rinseFoam(state, { flowLps }, dt)),
  })

  return {
    hostFor,
    setDirt,
    bodyFoam: () => bodyFoamOf((target) => foamLeft(bodyFoam.get(target) ?? emptyFoam())),
  }
}
