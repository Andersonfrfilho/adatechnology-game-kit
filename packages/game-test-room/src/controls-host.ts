/**
 * What the room lends an object's controls (`TestableItem.controls`): the hand (the piece held, with the liquid in it), the parts the room moves itself (a leaf by
 * the door code, a knob or a rocker by its `on_*` / `off_*` clip), a place inside the object for what the hand puts in, the emptying of what lies inside it, and the
 * items its uses take (`RoomControlsDeps.items`).
 * Object-local points of the controls become world points through the object's drawing.
 */
import type * as THREE_NS from 'three'
import type { ControlledHand, ItemControls, ItemControlsHost, Vec3 } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

export interface RoomControlsDeps {
  readonly THREE: typeof THREE_NS
  /** The drawing of an object of the room, while it is in it. */
  rootOf(objectId: string): THREE_NS.Object3D | undefined
  /** What the hand holds now. */
  hand(): ControlledHand | null
  /** Lets the piece held go at a world point, still. */
  placeHeld(point: Vec3): boolean
  /** Pours litres out of the liquid of the piece held; returns the litres poured. */
  decant(litres: number): number
  /** Plays a clip of the object (its parts' `on_*`, `off_*`, `open_*`, `close_*`); false when it has none of that id. */
  play(objectId: string, clipId: string): boolean
  /** How open a leaf the door code moves is, or null when the part is not a leaf. */
  leafOpening(objectId: string, part: string): number | null
  /** The objects of the room lying anywhere, by id, with their drawing (the object itself among them). */
  objects(): Iterable<readonly [string, THREE_NS.Object3D]>
  remove(objectId: string): void
  say(text: string): void
  /** The item uses lent to the object (`createRoomItems`): the items it finds, holds, fills, washes. */
  items?(objectId: string): Partial<ItemControlsHost>
}

/** The controls of the room's objects and the host each one is lent. */
export interface RoomControls {
  add(objectId: string, controls: ItemControls): void
  forget(objectId: string): void
  of(objectId: string): ItemControls | undefined
  hostOf(objectId: string): ItemControlsHost
  /** Advances every object with controls. */
  update(dt: number): void
}

const CLIPS = { true: ['on_', 'open_'], false: ['off_', 'close_'] } as const

export function createRoomControls(deps: RoomControlsDeps): RoomControls {
  const { THREE } = deps
  const controls = new Map<string, ItemControls>()
  const hosts = new Map<string, ItemControlsHost>()
  /** Where each clip part was last sent, by `objectId:part`: a knob's clip leaves it there. */
  const clipped = new Map<string, number>()
  const point = new THREE.Vector3()

  const inside = (root: THREE_NS.Object3D, node: THREE_NS.Object3D, from: Vec3, to: Vec3): boolean => {
    root.worldToLocal(node.getWorldPosition(point))
    return point.x >= from[0] && point.x <= to[0] && point.y >= from[1] && point.y <= to[1] && point.z >= from[2] && point.z <= to[2]
  }

  const emptyInside = (objectId: string, from: Vec3, to: Vec3): number => {
    const root = deps.rootOf(objectId)
    if (!root) return 0
    root.updateMatrixWorld(true)
    const loose = [...deps.objects()].filter(([id, other]) => id !== objectId && inside(root, other, from, to)).map(([id]) => id)
    loose.forEach(deps.remove)
    const drawn: THREE_NS.Object3D[] = []
    root.traverse((node) => {
      if (node.userData.contents && inside(root, node, from, to)) drawn.push(node)
    })
    drawn.forEach((node) => discardObject3D(node))
    return loose.length + drawn.length
  }

  const hostFor = (objectId: string): ItemControlsHost => ({
    hand: deps.hand,
    placeHand: (local) => {
      const root = deps.rootOf(objectId)
      if (!root) return false
      root.updateMatrixWorld(true)
      root.localToWorld(point.set(local[0], local[1], local[2]))
      return deps.placeHeld([point.x, point.y, point.z])
    },
    pourHand: deps.decant,
    setPart: (part, open) => {
      const played = CLIPS[`${open}`].some((prefix) => deps.play(objectId, `${prefix}${part}`))
      if (played) clipped.set(`${objectId}:${part}`, open ? 1 : 0)
      return played
    },
    partOpening: (part) => deps.leafOpening(objectId, part) ?? clipped.get(`${objectId}:${part}`) ?? 0,
    emptyInside: (from, to) => emptyInside(objectId, [from[0], from[1], from[2]], [to[0], to[1], to[2]]),
    say: deps.say,
    ...deps.items?.(objectId),
  })

  const hostOf = (objectId: string): ItemControlsHost => {
    let host = hosts.get(objectId)
    if (!host) hosts.set(objectId, (host = hostFor(objectId)))
    return host
  }

  return {
    add: (objectId, objectControls) => void controls.set(objectId, objectControls),
    forget(objectId) {
      controls.get(objectId)?.dispose()
      controls.delete(objectId)
      hosts.delete(objectId)
      for (const key of [...clipped.keys()]) if (key.startsWith(`${objectId}:`)) clipped.delete(key)
    },
    of: (objectId) => controls.get(objectId),
    hostOf,
    update(dt) {
      for (const [objectId, objectControls] of controls) objectControls.update(dt, hostOf(objectId))
    },
  }
}
