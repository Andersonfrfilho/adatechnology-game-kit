/**
 * The leaves of the room's objects (a door, a lid, a drawer: each part an `open_*` clip of the item moves) and the one that closes a way through an object (the door of
 * a sauna between its doorway and its bench), which the hand opens before the body goes through it (CLAUDE.md §18: the hand opens it, the body does not pass through it).
 */
import type * as THREE_NS from 'three'
import type { AnimationClipSpec, Vec3 } from '@adatechnology/game-contracts'

import type { RoomLeaf } from './door-open'

/** How open a leaf is when the body goes through it, 0 closed to 1 open. */
export const WAY_OPEN = 0.9

export type ItemLeavesOptions = {
  readonly THREE: typeof THREE_NS
  /** The clips of the item an object was built from (`TestableItem.animations`), read live. */
  clipsOf(objectId: string): readonly AnimationClipSpec[] | undefined
  /** The drawing of a part of an object. */
  partOf(objectId: string, part: string): THREE_NS.Object3D | null
  /** How open a leaf is now, 0 to 1. */
  opening(objectId: string, part: string): number
  /** Opens a leaf by hand (the body walks to it and the hand pulls it); false when the object has no such leaf or no hand is free. */
  open(objectId: string, part: string): boolean
  /** Whether a hand is still working a leaf (walking to it, pulling it). */
  busy(): boolean
}

/** Where the way through a leaf is: open to go through, the hand still `opening` it, or `shut` (the hand let go and it did not open: in the way, locked). */
export type WayState = 'open' | 'opening' | 'shut'

export type ItemLeaves = {
  /** The leaves of an object: each part its `open_*` clips move, with the clip that opens it (a clip of its own wins over one that opens several together). */
  of(objectId: string): RoomLeaf[]
  /**
   * The leaf of the object that stands across the way from `from` to `to` (world points), opened by hand when it is not: answers where the way is now, or null when
   * nothing of the object closes it.
   */
  openWay(objectId: string, from: Vec3, to: Vec3): (() => WayState) | null
}

export function createItemLeaves(options: ItemLeavesOptions): ItemLeaves {
  const { THREE } = options
  const cache = new WeakMap<readonly AnimationClipSpec[], RoomLeaf[]>()
  const box = new THREE.Box3()
  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  const of = (objectId: string): RoomLeaf[] => {
    const clips = options.clipsOf(objectId)
    if (!clips?.length) return []
    const cached = cache.get(clips)
    if (cached) return cached
    const byPart = new Map<string, { clip: AnimationClipSpec; n: number }>()
    for (const clip of clips) {
      if (!clip.id.startsWith('open_')) continue
      const parts = new Set<string>()
      for (const k of clip.keys) for (const id of Object.keys(k.parts ?? {})) parts.add(id)
      for (const part of parts) {
        const had = byPart.get(part)
        if (!had || parts.size < had.n) byPart.set(part, { clip, n: parts.size })
      }
    }
    // one leaf per clip: the parts it moves go together (a drawer's front, pull and box), taken by the first the clip names (the front)
    const byClip = new Map<AnimationClipSpec, string[]>()
    for (const [part, v] of byPart) byClip.set(v.clip, [...(byClip.get(v.clip) ?? []), part])
    const leaves = [...byClip].map(([clip, parts]) => ({ part: parts[0] as string, clip, parts }))
    cache.set(clips, leaves)
    return leaves
  }
  /** Whether the segment from `from` to `to` crosses the drawing of a part, over the floor plan (the way is walked, its height is the body's). */
  const crosses = (node: THREE_NS.Object3D, from: Vec3, to: Vec3): boolean => {
    box.setFromObject(node)
    if (box.isEmpty()) return false
    box.min.y = -Infinity
    box.max.y = Infinity
    const length = Math.hypot(to[0] - from[0], to[2] - from[2])
    if (length < 1e-6) return false
    ray.origin.set(from[0], 0, from[2])
    ray.direction.set((to[0] - from[0]) / length, 0, (to[2] - from[2]) / length)
    return ray.intersectBox(box, hit) !== null && hit.distanceTo(ray.origin) <= length
  }
  return {
    of,
    openWay(objectId, from, to) {
      for (const leaf of of(objectId)) {
        const node = options.partOf(objectId, leaf.part)
        if (!node || !crosses(node, from, to)) continue
        const state = (): WayState => (options.opening(objectId, leaf.part) >= WAY_OPEN ? 'open' : options.busy() ? 'opening' : 'shut')
        if (state() === 'shut' && !options.open(objectId, leaf.part)) return () => 'shut'
        return state
      }
      return null
    },
  }
}
