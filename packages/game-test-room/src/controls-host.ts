/**
 * What the room lends an object's controls (`TestableItem.controls`): the hand (the piece held, with the liquid in it), the parts the room moves itself (a leaf by
 * the door code, a knob or a rocker by its `on_*` / `off_*` clip), a place inside the object for what the hand puts in, the emptying of what lies inside it, and the
 * items its uses take (`RoomControlsDeps.items`).
 * Object-local points of the controls become world points through the object's drawing.
 */
import type * as THREE_NS from 'three'
import type { ControlledHand, ItemControls, ItemControlsHost, LooseThing, Vec3 } from '@adatechnology/game-contracts'
import type { FluidWorld, LiquidId } from '@adatechnology/game-fluids'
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
  /** The room's liquids: an object's basin water is its fluid container (`containerOf`), and what goes over a rim splashes on the floor. */
  readonly fluids?: FluidWorld
  /** The fluid container of an object (its `TestableItem.fluid`), or undefined. */
  containerOf?(objectId: string): string | undefined
  /** Kg of a loose object of the room. */
  massOf?(objectId: string): number
  /** The sex of the player's body, when the room draws one. */
  bodySex?(): 'male' | 'female' | undefined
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
/** Seconds a loose thing takes down a drain before it leaves the room, and how small it gets on the way. */
const SWALLOW_SECONDS = 0.5
const SWALLOW_SCALE = 0.2
/** Seconds the liquid going over a rim is gathered before it splashes on the floor (one stain grows, not one per frame). */
const SPILL_EVERY = 0.25
/** m/s the liquid leaves over a rim: out from the front and down. */
const SPILL_OUT = 0.6

/** An object-local point as the controls hand it (read-only). */
type Point = readonly [number, number, number]

type Swallowing = { readonly objectId: string; readonly node: THREE_NS.Object3D; readonly from: THREE_NS.Vector3; readonly to: THREE_NS.Vector3; readonly scale: number; time: number }
type Spilling = { readonly objectId: string; readonly local: Point; litres: number; liquid: LiquidId; time: number }

export function createRoomControls(deps: RoomControlsDeps): RoomControls {
  const { THREE } = deps
  const controls = new Map<string, ItemControls>()
  const hosts = new Map<string, ItemControlsHost>()
  /** Where each clip part was last sent, by `objectId:part`: a knob's clip leaves it there. */
  const clipped = new Map<string, number>()
  const point = new THREE.Vector3()
  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  const swallowing: Swallowing[] = []
  const spills = new Map<string, Spilling>()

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

  const spill = (objectId: string, local: Point, litres: number, liquid: string): void => {
    const id: LiquidId = deps.fluids?.liquids.has(liquid) ? liquid : 'water'
    const now = spills.get(objectId) ?? { objectId, local, litres: 0, liquid: id, time: 0 }
    now.litres += litres
    now.liquid = id
    spills.set(objectId, now)
  }

  const swallow = (objectId: string, thing: string, local: Point): void => {
    const node = [...deps.objects()].find(([id]) => id === thing)?.[1]
    const to = worldOf(objectId, local, new THREE.Vector3())
    if (!node || !to) return void deps.remove(thing)
    swallowing.push({ objectId: thing, node, from: node.getWorldPosition(new THREE.Vector3()), to, scale: node.scale.x, time: 0 })
  }

  const stepSwallowing = (dt: number): void => {
    for (const s of swallowing) {
      s.time += dt
      const k = Math.min(1, s.time / SWALLOW_SECONDS)
      s.node.position.lerpVectors(s.from, s.to, k)
      s.node.scale.setScalar(s.scale * (1 - (1 - SWALLOW_SCALE) * k))
      if (k >= 1) deps.remove(s.objectId)
    }
    for (let i = swallowing.length - 1; i >= 0; i--) if ((swallowing[i] as Swallowing).time >= SWALLOW_SECONDS) swallowing.splice(i, 1)
  }

  const stepSpills = (dt: number): void => {
    for (const s of spills.values()) {
      s.time += dt
      if (s.time < SPILL_EVERY || s.litres <= 0) continue
      const root = deps.rootOf(s.objectId)
      const at = worldOf(s.objectId, s.local, point)
      if (root && at) {
        const out = new THREE.Vector3(0, 0, SPILL_OUT).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()))
        deps.fluids?.splash(s.liquid, [at.x, at.y, at.z], s.litres, [out.x, -SPILL_OUT, out.z])
      }
      s.litres = 0
      s.time = 0
    }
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
    body: () => {
      const sex = deps.bodySex?.()
      return sex ? { sex } : null
    },
    setBasin: (_basin, litres) => setBasin(objectId, litres),
    spill: (local, litres, liquid) => spill(objectId, local, litres, liquid),
    looseInside: (from, to) => looseInside(objectId, from, to),
    swallow: (thing, local) => swallow(objectId, thing, local),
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
      spills.delete(objectId)
    },
    of: (objectId) => controls.get(objectId),
    hostOf,
    update(dt) {
      for (const [objectId, objectControls] of controls) objectControls.update(dt, hostOf(objectId))
      stepSwallowing(dt)
      stepSpills(dt)
    },
  }
}
