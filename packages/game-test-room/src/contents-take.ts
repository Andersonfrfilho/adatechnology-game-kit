/**
 * What is inside a piece of furniture (`userData.contents` of a drawn stack: a carton of milk on the shelf of an open fridge) taken with the hand: the eye looks into the
 * open piece, the aim lands on the stack and E takes it, before the door it stands behind is worked. A stack behind a shut door is not drawn (`visible` false) and is not
 * taken. The stack leaves the shelf and becomes an object of the world in the hand (`ModuleHost.takeInHand`), weighed and measured by its catalogue entry when the room has
 * one.
 */
import type * as THREE_NS from 'three'
import type { CarryHands, HostTakenItem, Vec3 } from '@adatechnology/game-contracts'
import { interactionHandsFor } from '@adatechnology/game-player'

import { UNKNOWN_DENSITY_KG_PER_M3 } from './piece-lift'

/** What `userData.contents` of a drawn stack says: the catalogue id of the item and how many. */
export interface ContentsTag {
  readonly item: string
  readonly qty?: number
}

export interface ContentsHit {
  /** The drawn stack (the node that carries `userData.contents`). */
  readonly node: THREE_NS.Object3D
  readonly tag: ContentsTag
  /** Where the aim landed on it, world space. */
  readonly point: Vec3
  readonly distance: number
}

/** How far the hand reaches for something to take (m): the aim of E. */
export const GRAB_REACH = 3.2

const tagOf = (node: THREE_NS.Object3D | null): { node: THREE_NS.Object3D; tag: ContentsTag } | null => {
  for (let at = node; at; at = at.parent) {
    const tag = at.userData?.contents as ContentsTag | undefined
    if (tag && typeof tag.item === 'string') return { node: at, tag }
  }
  return null
}

const shown = (node: THREE_NS.Object3D): boolean => {
  for (let at: THREE_NS.Object3D | null = node; at; at = at.parent) if (!at.visible) return false
  return true
}

/** The nearest drawn stack of `root` the aim lands on within `max` metres, or null: a surface of the piece nearer than the stack (a shut lid, a wall of the box) hides it. */
export function aimedContents(THREE: typeof THREE_NS, root: THREE_NS.Object3D, origin: Vec3, direction: Vec3, max: number): ContentsHit | null {
  const ray = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction).normalize(), 0, max)
  // the meshes of a piece the batcher drew in its own layer are still the walls of the piece: they hide what is behind them
  ray.layers.enableAll()
  root.updateMatrixWorld(true)
  for (const hit of ray.intersectObject(root, true)) {
    if (!shown(hit.object)) continue
    const found = tagOf(hit.object)
    if (found) return { ...found, point: [hit.point.x, hit.point.y, hit.point.z], distance: hit.distance }
    if ((hit.object as THREE_NS.Mesh).isMesh) return null
  }
  return null
}

/** A catalogue entry of the room for a stack: the id itself, or the room's entry that ends with it (`item_milk_carton` for `milk_carton`). */
export interface ContentsCatalogEntry {
  readonly id: string
  readonly name: string
  readonly physical?: { readonly weightKg: number; readonly size: readonly [number, number, number] }
}

/**
 * The stack as an item handed to the player: drawn as it stood on the shelf (a copy sharing its geometry), at the point taken, with the hands its weight and size take.
 * The drawn stack leaves the shelf (it is in the hand now); its geometry stays, the copy draws with it.
 */
export function takeContents(THREE: typeof THREE_NS, hit: ContentsHit, entry: ContentsCatalogEntry | undefined): HostTakenItem {
  const box = new THREE.Box3().setFromObject(hit.node)
  const size = box.getSize(new THREE.Vector3())
  const at = box.getCenter(new THREE.Vector3())
  // a stack the catalogue does not know is weighed and measured by its drawing: its box, at the density of unknown stuff (not a flat 0.5 kg whatever it is)
  const physical = entry?.physical ?? { weightKg: size.x * size.y * size.z * UNKNOWN_DENSITY_KG_PER_M3, size: [size.x, size.y, size.z] as const }
  const hands: CarryHands = interactionHandsFor({ massKg: physical.weightKg, size: physical.size })
  const drawn = hit.node.clone(true)
  drawn.position.set(0, 0, 0)
  drawn.rotation.set(0, 0, 0)
  drawn.scale.copy(hit.node.getWorldScale(new THREE.Vector3()))
  delete drawn.userData.contents
  // eslint-disable-next-line kit/no-bare-remove -- its geometry and materials draw on in the copy in the hand; the room releases them when that object leaves
  hit.node.removeFromParent()
  return {
    itemId: entry?.id ?? hit.tag.item,
    name: entry?.name ?? hit.tag.item,
    position: [at.x, box.min.y, at.z],
    build: () => drawn.clone(true),
    hands,
    physical: { weightKg: physical.weightKg, size: [physical.size[0], physical.size[1], physical.size[2]] },
  }
}

/** What the room lends the hand that takes from inside a piece. */
export interface ContentsHandHost {
  readonly THREE: typeof THREE_NS
  /** The aim now: origin and direction. */
  aim(): { readonly origin: Vec3; readonly direction: Vec3 }
  /** The world object the aim lands on first within `max` metres, or null (the hands are busy). */
  ray(origin: Vec3, direction: Vec3, max: number): { readonly object: string } | null
  /** The drawing of a world object. */
  rootOf(objectId: string): THREE_NS.Object3D | undefined
  /** The room's catalogue entry for a stack's item id, if it has one. */
  entryOf(item: string): ContentsCatalogEntry | undefined
  /** The stack is out of the piece: the room logs it and the hand closes on it. */
  taken(item: HostTakenItem, objectId: string): boolean
}

const aimedStack = (host: ContentsHandHost): { readonly objectId: string; readonly hit: ContentsHit } | null => {
  const { origin, direction } = host.aim()
  const struck = host.ray(origin, direction, GRAB_REACH)
  const root = struck ? host.rootOf(struck.object) : undefined
  const hit = root ? aimedContents(host.THREE, root, origin, direction, GRAB_REACH) : null
  return struck && hit ? { objectId: struck.object, hit } : null
}

/** E on a stack inside a piece: it leaves the shelf and comes to the hand. False with none where the aim lands. */
export function createContentsHand(host: ContentsHandHost): () => boolean {
  return () => {
    const found = aimedStack(host)
    return found ? host.taken(takeContents(host.THREE, found.hit, host.entryOf(found.hit.tag.item)), found.objectId) : false
  }
}

/** The stack the aim lands on inside a piece, as the action menu lists it. */
export interface AimedContents {
  readonly name: string
  /** The catalogue says the item is read (a letter): it can be read from where it lies. */
  readonly canRead: boolean
}

/** What the room lends for reading what is inside a piece. */
export interface ContentsActionsHost extends ContentsHandHost {
  /** The hand use that reads the item (`HandUseDef.id`), or undefined when the item is not read. */
  readClipOf(item: string): string | undefined
  /** The hand holds something now and is not on its way to it. */
  holding(): boolean
  /** Plays a use of what is in the hand; false when it cannot. */
  useHeld(clip: string): boolean
}

export interface ContentsActions {
  /** The stack the aim lands on inside the piece `objectId`, or null (the aim is on another piece, or on none of what is inside). */
  aimedIn(objectId: string): AimedContents | null
  /** Takes it to the hand (E, the menu's "take"). */
  take(): boolean
  /** Takes it to the hand and, once the hand holds it, plays the use that reads it. */
  read(): boolean
  /** Starts the reading once the hand has closed on what was taken to be read; call every frame. */
  update(dt: number): void
}

/** The longest the hand may take to close on an item taken to be read before the reading is dropped, seconds. */
const READ_WAIT = 4

/** Takes and reads what is inside a piece (a carton on the shelf of a fridge, a letter in a mailbox): the room's E and its action menu. */
export function createContentsActions(host: ContentsActionsHost): ContentsActions {
  const take = createContentsHand(host)
  let pending: { readonly clip: string; waited: number } | null = null
  return {
    aimedIn(objectId) {
      const found = aimedStack(host)
      if (!found || found.objectId !== objectId) return null
      const { item } = found.hit.tag
      return { name: host.entryOf(item)?.name ?? item, canRead: host.readClipOf(item) !== undefined }
    },
    take,
    read() {
      const found = aimedStack(host)
      const clip = found ? host.readClipOf(found.hit.tag.item) : undefined
      if (!clip || !take()) return false
      pending = { clip, waited: 0 }
      return true
    },
    update(dt) {
      if (!pending) return
      pending.waited += dt
      if (host.holding()) {
        const { clip } = pending
        pending = null
        host.useHeld(clip)
      } else if (pending.waited > READ_WAIT) pending = null
    },
  }
}
