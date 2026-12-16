/**
 * What the room lends an object's controls (`TestableItem.controls`): the hand (the piece held, with the liquid in it), the parts the room moves itself (a leaf by
 * the door code, a knob or a rocker by its `on_*` / `off_*` clip), a place inside the object for what the hand puts in, the emptying of what lies inside it, and the
 * items its uses take (`RoomControlsDeps.items`).
 * Object-local points of the controls become world points through the object's drawing.
 */
import type * as THREE_NS from 'three'
import type { ControlledBody, ControlledHand, ItemControls, ItemControlsHost, LooseThing, Vec3 } from '@adatechnology/game-contracts'
import type { FluidWorld, LiquidId } from '@adatechnology/game-fluids'
import { discardObject3D } from '@adatechnology/game-shapes-three'

export interface RoomControlsDeps {
  readonly THREE: typeof THREE_NS
  /** The drawing of an object of the room, while it is in it. */
  rootOf(objectId: string): THREE_NS.Object3D | undefined
  /** What the hand holds now. */
  hand(): ControlledHand | null
  /** Lets the piece held go at a world point, still. */
  placeHeld(point: Vec3, awayFrom?: Vec3): boolean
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
  /** The room's liquids: an object's basin water is its fluid container (`containerOf`), and what goes over a rim splashes on the floor. */
  readonly fluids?: FluidWorld
  /** The fluid container of an object (its `TestableItem.fluid`), or undefined. */
  containerOf?(objectId: string): string | undefined
  /** Kg of a loose object of the room. */
  massOf?(objectId: string): number
  /** The player's body as an object's use moves it (`ControlledBody`), when the room draws one. */
  bodyOf?(objectId: string): ControlledBody | null
}

/** The controls of the room's objects and the host each one is lent. */
export interface RoomControls {
  add(objectId: string, controls: ItemControls): void
  forget(objectId: string): void
  of(objectId: string): ItemControls | undefined
  hostOf(objectId: string): ItemControlsHost
  /** The object with controls the body stands in (a shower stall around the feet, world metres), whose uses are reached without aiming at it; null when none. */
  standingIn(feet: Vec3): string | null
  /** Runs `useId` on the nearest object within `maxDist` (m) that offers it (e.g. a TV remote toggling the nearest TV). */
  toggleNearest(useId: string, from: Vec3, maxDist?: number): boolean
  /** Advances every object with controls. */
  update(dt: number): void
}

const CLIPS = { true: ['on_', 'open_'], false: ['off_', 'close_'] } as const
/** Metres the feet may stand below an object's floor and still be in it (the tray of a shower stall a step up). */
const STEP_UP = 0.3
/** How small a loose thing gets on its way down a drain. */
const SWALLOW_SCALE = 0.2
/** m/s the liquid leaves over a rim: out from the front and down. */
const SPILL_OUT = 0.6

/** An object-local point as the controls hand it (read-only). */
type Point = readonly [number, number, number]

/** Where a thing going down a drain started, for drawing its way down. */
type Swallowing = { readonly node: THREE_NS.Object3D; readonly from: THREE_NS.Vector3; readonly to: THREE_NS.Vector3; readonly scale: number }

export function createRoomControls(deps: RoomControlsDeps): RoomControls {
  const { THREE } = deps
  const controls = new Map<string, ItemControls>()
  const hosts = new Map<string, ItemControlsHost>()
  /** Where each clip part was last sent, by `objectId:part`: a knob's clip leaves it there. */
  const clipped = new Map<string, number>()
  const point = new THREE.Vector3()
  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  const swallowing = new Map<string, Swallowing>()
  const quaternion = new THREE.Quaternion()
  const out = new THREE.Vector3()

  const inside = (root: THREE_NS.Object3D, node: THREE_NS.Object3D, from: Point, to: Point): boolean => {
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

  const worldOf = (objectId: string, local: Point, out: THREE_NS.Vector3): THREE_NS.Vector3 | null => {
    const root = deps.rootOf(objectId)
    if (!root) return null
    root.updateMatrixWorld(true)
    return root.localToWorld(out.set(local[0], local[1], local[2]))
  }

  const looseInside = (objectId: string, from: Point, to: Point): LooseThing[] => {
    const root = deps.rootOf(objectId)
    if (!root) return []
    root.updateMatrixWorld(true)
    return [...deps.objects()]
      .filter(([id, other]) => id !== objectId && inside(root, other, from, to))
      .map(([id, other]) => {
        box.setFromObject(other).getSize(size)
        return { id, size: [size.x, size.y, size.z] as const, kg: deps.massOf?.(id) ?? 0.1 }
      })
  }

  /** The basin's water is the object's fluid container: filled or emptied to the litres asked. */
  const setBasin = (objectId: string, litres: number): void => {
    const id = deps.containerOf?.(objectId)
    const now = id ? deps.fluids?.container(id)?.liters : undefined
    if (!id || now === undefined || Math.abs(litres - now) < 1e-4) return
    if (litres > now) deps.fluids?.fill(id, 'water', litres - now)
    else deps.fluids?.decant(id, now - litres)
  }

  /** What went over the object's rim splashes on the floor there, out from its front (the object gathered it). */
  const spill = (objectId: string, local: Point, litres: number, liquid: string): void => {
    const id: LiquidId = deps.fluids?.liquids.has(liquid) ? liquid : 'water'
    const root = deps.rootOf(objectId)
    const at = worldOf(objectId, local, point)
    if (!root || !at) return
    out.set(0, 0, SPILL_OUT).applyQuaternion(root.getWorldQuaternion(quaternion))
    deps.fluids?.splash(id, [at.x, at.y, at.z], litres, [out.x, -SPILL_OUT, out.z])
  }

  /** Draws a thing on its way down the object's drain (the object runs the time) and lets it go out of the room at the end. */
  const swallow = (objectId: string, thing: string, local: Point, progress: number): void => {
    let s = swallowing.get(thing)
    if (!s) {
      const node = [...deps.objects()].find(([id]) => id === thing)?.[1]
      const to = worldOf(objectId, local, new THREE.Vector3())
      if (!node || !to) return void deps.remove(thing)
      s = { node, from: node.getWorldPosition(new THREE.Vector3()), to, scale: node.scale.x }
      swallowing.set(thing, s)
    }
    s.node.position.lerpVectors(s.from, s.to, progress)
    s.node.scale.setScalar(s.scale * (1 - (1 - SWALLOW_SCALE) * progress))
    if (progress < 1) return
    swallowing.delete(thing)
    deps.remove(thing)
  }

  const hostFor = (objectId: string): ItemControlsHost => ({
    hand: deps.hand,
    placeHand: (local) => {
      const root = deps.rootOf(objectId)
      if (!root) return false
      root.updateMatrixWorld(true)
      root.localToWorld(point.set(local[0], local[1], local[2]))
      return deps.placeHeld([point.x, point.y, point.z], [root.position.x, root.position.y, root.position.z])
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
    body: () => deps.bodyOf?.(objectId) ?? null,
    setBasin: (_basin, litres) => setBasin(objectId, litres),
    spill: (local, litres, liquid) => spill(objectId, local, litres, liquid),
    looseInside: (from, to) => looseInside(objectId, from, to),
    swallow: (thing, local, progress) => swallow(objectId, thing, local, progress),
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
    standingIn(feet) {
      for (const objectId of controls.keys()) {
        const root = deps.rootOf(objectId)
        if (!root || box.setFromObject(root).isEmpty()) continue
        // over its floor plan, from its floor (a tray a step up) to its top
        if (feet[0] >= box.min.x && feet[0] <= box.max.x && feet[2] >= box.min.z && feet[2] <= box.max.z && feet[1] >= box.min.y - STEP_UP && feet[1] <= box.max.y) return objectId
      }
      return null
    },
    toggleNearest(useId, from, maxDist = 10) {
      let bestId: string | null = null
      let bestDist = maxDist
      for (const [objectId, objectControls] of controls) {
        const root = deps.rootOf(objectId)
        if (!root) continue
        const host = hostOf(objectId)
        if (!objectControls.list(host).some((u) => u.id === useId)) continue
        root.getWorldPosition(point)
        const d = Math.hypot(point.x - from[0], point.y - from[1], point.z - from[2])
        if (d <= bestDist) {
          bestDist = d
          bestId = objectId
        }
      }
      if (!bestId) return false
      const host = hostOf(bestId)
      const res = controls.get(bestId)!.run(useId, host)
      if (res.text) host.say(res.text)
      return res.ok
    },
    update(dt) {
      for (const [objectId, objectControls] of controls) objectControls.update(dt, hostOf(objectId))
    },
  }
}
