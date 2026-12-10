import type { ContainerSpec, ItemStack, PartSpec, SlotSpec, World } from '@adatechnology/game-interactables'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { applyPose } from './pose'
import type { ThreeLib, ThreeNS } from './types'

/** Draws one stack as the real item with the host's `THREE`: origin at the bottom centre, y up, metres (`createContainedItemModel` of `game-items-three`). Null draws nothing. */
export type ContentsItemBuilder = (stack: ItemStack, THREE: ThreeLib) => ThreeNS.Object3D | null

export interface ContentsViewOptions {
  world: World
  objectId: string
  /** The object's group, in the object-local frame (the `group` of `createMeshApi().finish`). The contents hang under it. */
  root: ThreeNS.Object3D
  /** The real model of each stack; the host injects it (the items catalogue's renderer), so this package never draws a stand-in. */
  buildItem: ContentsItemBuilder
}

/** One drawn stack. */
export interface ContentsViewItem {
  readonly container: string
  readonly slot: number
  readonly type: string
  readonly object: ThreeNS.Object3D
}

/** The items in an object's containers, drawn and moving with the part their slot rides on. */
export interface ContentsView {
  /** The group under `root` that holds every item. */
  readonly group: ThreeNS.Group
  /**
   * Brings the drawing in line with the world: draws the stacks that arrived, discards the ones taken, poses each slot's part at its current t and shows a
   * container from the first instant its access part leaves 0 (closed, it is hidden). Call it when the object is built and on every frame one of its parts moves.
   */
  sync(): void
  items(): ContentsViewItem[]
  /** Discards every item (`discardObject3D`) and the group. */
  dispose(): void
}

/** The turn that lays an item on its side (`SlotSpec.lay`): its height (y) along +x, or along +z. */
const LAY_TURN: Readonly<Record<NonNullable<SlotSpec['lay']>, readonly [number, number, number]>> = { x: [0, 0, -Math.PI / 2], z: [Math.PI / 2, 0, 0] }

/**
 * Puts a drawn item (origin at the bottom centre, y up) on a slot: turned by `yaw` about y, and laid on its side when the slot says (`SlotSpec.lay`), with the
 * middle of what then touches the slot at `at`. Exported for the hosts that draw contents of their own, so every room lays the same item the same way.
 */
export function placeOnSlot(THREE: ThreeLib, object: ThreeNS.Object3D, at: readonly [number, number, number], yaw = 0, lay?: SlotSpec['lay']): void {
  object.position.set(0, 0, 0)
  object.rotation.set(0, yaw, 0)
  if (!lay) {
    object.position.set(at[0], at[1], at[2])
    return
  }
  const [rx, ry, rz] = LAY_TURN[lay]
  object.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)))
  const parent = object.parent
  parent?.remove(object)
  object.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(object)
  parent?.add(object)
  const middle = box.getCenter(new THREE.Vector3())
  object.position.set(at[0] - middle.x, at[1] - box.min.y, at[2] - middle.z)
}

interface Drawn {
  type: string
  object: ThreeNS.Object3D
}

/**
 * The contents of an object's containers as real items. Each slot on a part (a drawer, a door shelf) hangs under a carrier posed with the engine's own pose of
 * that part, so the items slide or swing with it from the first frame of the motion and `world.slotPosition` always agrees; nothing is built when the motion ends.
 */
export function createContentsView(THREE: ThreeLib, options: ContentsViewOptions): ContentsView {
  const { world, objectId, root, buildItem } = options
  const group = new THREE.Group()
  group.name = `contents:${objectId}`
  root.add(group)
  const carriers = new Map<string, ThreeNS.Group>()
  const drawn = new Map<string, Drawn>()
  const spec = world.get(objectId)?.spec
  const partsById = new Map<string, PartSpec>((spec?.parts ?? []).map((p) => [p.id, p]))

  const carrierOf = (partId: string | undefined): ThreeNS.Object3D => {
    const part = partId === undefined ? undefined : partsById.get(partId)
    if (!part) return group
    let carrier = carriers.get(part.id)
    if (!carrier) {
      carrier = new THREE.Group()
      carrier.name = `contents:${part.id}`
      carrier.position.set(part.pivot[0], part.pivot[1], part.pivot[2])
      carrier.rotation.set(0, part.ry ?? 0, 0)
      group.add(carrier)
      carriers.set(part.id, carrier)
    }
    return carrier
  }

  const place = (object: ThreeNS.Object3D, carrier: ThreeNS.Object3D, slot: SlotSpec, part: PartSpec | undefined): void => {
    carrier.add(object)
    if (!part) {
      placeOnSlot(THREE, object, slot.pos, 0, slot.lay)
      return
    }
    // object-local point at rest -> the carrier's rest frame (pivot at the origin, turned by ry)
    const ry = part.ry ?? 0
    const x = slot.pos[0] - part.pivot[0]
    const z = slot.pos[2] - part.pivot[2]
    const c = Math.cos(ry)
    const s = Math.sin(ry)
    placeOnSlot(THREE, object, [c * x - s * z, slot.pos[1] - part.pivot[1], s * x + c * z], -ry, slot.lay)
  }

  function sync(): void {
    const live = new Set<string>()
    for (const c of spec?.containers ?? []) {
      const shown = c.access === undefined || world.partT(objectId, c.access) > 0
      const stacks = world.contents(objectId, c.id)
      c.slots.forEach((slot, i) => {
        const stack = stacks[i]
        const key = `${c.id}#${i}`
        const had = drawn.get(key)
        if (had && (!stack || stack.type !== had.type)) {
          discardObject3D(had.object)
          drawn.delete(key)
        }
        if (!stack) return
        live.add(key)
        let now = drawn.get(key)
        if (!now) {
          const object = buildItem(stack, THREE)
          if (!object) return
          object.name = `contents_${c.id}_${i}`
          object.userData.contents = { object: objectId, container: c.id, slot: i, item: stack.type, qty: stack.qty, ...(stack.data ? { data: stack.data } : {}), ...(slot.on ? { on: slot.on } : {}) }
          place(object, carrierOf(slot.part), slot, slot.part === undefined ? undefined : partsById.get(slot.part))
          now = { type: stack.type, object }
          drawn.set(key, now)
        }
        now.object.visible = shown
      })
    }
    for (const [key, d] of drawn) {
      if (live.has(key)) continue
      discardObject3D(d.object)
      drawn.delete(key)
    }
    for (const [partId, carrier] of carriers) {
      const part = partsById.get(partId)
      if (part) applyPose(THREE, carrier, part.motion, world.partT(objectId, partId))
    }
  }

  return {
    group,
    sync,
    items: () =>
      [...drawn].map(([key, d]) => {
        const cut = key.lastIndexOf('#')
        return { container: key.slice(0, cut), slot: Number(key.slice(cut + 1)), type: d.type, object: d.object }
      }),
    dispose() {
      discardObject3D(group)
      drawn.clear()
      carriers.clear()
    },
  }
}

/** What a host without a world (a furniture room) draws in a piece's containers: `drawSlotContents`. */
export interface SlotContentsOptions {
  /** The real model of each stack (the items catalogue's renderer, wear and all), null for an id it does not have. */
  readonly buildItem: ContentsItemBuilder
  /** What fills the slots the piece leaves free (a pool rolled for a fridge): one stack or null per free slot, in their order. Left out, they stay empty. */
  readonly roll?: (container: ContainerSpec, free: readonly SlotSpec[]) => ReadonlyArray<ItemStack | null>
}

/**
 * Draws the items in a piece's containers for a host that has no interactables world: first what the piece always comes with (`ContainerSpec.contents`, the soap on
 * a washbasin's counter), slot by slot, then what `roll` puts in the slots left free. Each item is laid on its slot like `createContentsView` lays it
 * (`placeOnSlot`), named `contents_<container>_<n>` (n its place among the slots that do not ride a part, which are left out) and tagged
 * `userData.contents = { container, slot, item, qty, data?, on? }`, `slot` its index in the container, `on` what it rests on (`SlotSpec.on`): the host takes it, reads its
 * data (a dish's dirt) and lets it fall once what it rests on is gone by those.
 */
export function drawSlotContents(THREE: ThreeLib, group: ThreeNS.Object3D, spec: { readonly containers?: readonly ContainerSpec[] }, options: SlotContentsOptions): ThreeNS.Object3D[] {
  const drawn: ThreeNS.Object3D[] = []
  const draw = (container: ContainerSpec, slot: SlotSpec, index: number, at: number, stack: ItemStack): void => {
    const object = options.buildItem(stack, THREE)
    if (!object) return
    group.add(object)
    placeOnSlot(THREE, object, slot.pos, 0, slot.lay)
    object.name = `contents_${container.id}_${at}`
    object.userData.contents = { container: container.id, slot: index, item: stack.type, qty: stack.qty, ...(stack.data ? { data: stack.data } : {}), ...(slot.on ? { on: slot.on } : {}) }
    drawn.push(object)
  }
  for (const container of spec.containers ?? []) {
    const slots = container.slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => !slot.part)
    const fixed = container.contents ?? []
    slots.forEach(({ slot, index }, at) => {
      const stack = fixed[index]
      if (stack) draw(container, slot, index, at, stack)
    })
    const free = slots.map((entry, at) => ({ ...entry, at })).filter(({ index }) => !fixed[index])
    if (!options.roll || free.length === 0) continue
    options.roll(container, free.map(({ slot }) => slot)).forEach((stack, n) => {
      const entry = free[n]
      if (stack && entry) draw(container, entry.slot, entry.index, entry.at, stack)
    })
  }
  return drawn
}
