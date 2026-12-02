import type * as THREE_NS from 'three'
import type { VfxWorld } from '@adatechnology/game-vfx'

import type { ThreeNamespace } from './types'

/** A part's fire lasts until the part stops burning; this is only the ceiling the effects world needs. */
const BODY_FIRE_CEILING_SECONDS = 3600
/** Burning parts of one object closer than this (m) burn as one body, about the height a part's flames reach: the books of a shelf and the shelves of a bookcase are one fire. */
const MERGE_GAP = 0.5
/** Half width of a body's fire (m): a burning matchbox still shows a flame, a burning wardrobe is not one wider than a room. */
const MIN_RADIUS = 0.12
const MAX_RADIUS = 1.6

interface Body {
  object: string
  /** What the effects world's fire follows: base centre, half width and height of the body, rewritten every frame. */
  readonly follow: { x: number; y: number; z: number; radius: number; height: number }
  readonly box: THREE_NS.Box3
  handle: number
  /** The body was fed by a burning part in this frame. */
  fed: boolean
}

interface Gathered {
  object: string
  box: THREE_NS.Box3
  smokeColor: number | undefined
}

/**
 * The fires of the burning parts of the objects, one per burning body: the parts of an object that burn next to each other are one fire as tall and as wide as
 * they are (`FireBody`), so a bookcase burns as a column of flame from its foot to its top, never as a stack of small fires at the foot of each book and shelf.
 * Fed every frame (`feed`) with the world box of each burning part; a body no part fed in a frame goes out at `settle`.
 */
export class BodyFires {
  private readonly bodies: Body[] = []
  private readonly gathered: Gathered[] = []
  private readonly spare: THREE_NS.Box3[] = []
  private used = 0
  private readonly grown: THREE_NS.Box3
  private readonly centre: THREE_NS.Vector3
  private readonly extent: THREE_NS.Vector3

  constructor(private readonly THREE: ThreeNamespace, private readonly vfx: VfxWorld) {
    this.grown = new THREE.Box3()
    this.centre = new THREE.Vector3()
    this.extent = new THREE.Vector3()
  }

  /** A part of `object` burns this frame over `box` (world space), giving off smoke of `smokeColor`. */
  feed(object: string, box: THREE_NS.Box3, smokeColor: number | undefined): void {
    const copy = (this.spare[this.used] ??= new this.THREE.Box3()).copy(box)
    this.used++
    for (const entry of this.gathered) {
      if (entry.object !== object || !this.near(entry.box, copy)) continue
      entry.box.union(copy)
      return
    }
    this.gathered.push({ object, box: copy, smokeColor })
  }

  /** The frame's burning bodies take over the fires of the last one where they overlap; new bodies light, bodies nothing fed go out. */
  settle(): void {
    this.mergeTouching()
    for (const body of this.bodies) body.fed = false
    for (const entry of this.gathered) {
      const body = this.matchOf(entry.object, entry.box) ?? this.light(entry)
      body.fed = true
      body.box.copy(entry.box)
      this.shape(body)
    }
    for (let index = this.bodies.length - 1; index >= 0; index--) {
      const body = this.bodies[index]!
      if (body.fed) continue
      this.vfx.stop(body.handle)
      this.bodies.splice(index, 1)
    }
    this.gathered.length = 0
    this.used = 0
  }

  /** A split moved the parts of `from` to `to`: their body goes on burning under the new id. */
  rename(from: string, to: string): void {
    for (const body of this.bodies) if (body.object === from) body.object = to
  }

  /** Every body's fire goes out at once. */
  clear(): void {
    for (const body of this.bodies) this.vfx.stop(body.handle)
    this.bodies.length = 0
    this.gathered.length = 0
    this.used = 0
  }

  /** How many bodies burn now. */
  get count(): number {
    return this.bodies.length
  }

  private near(a: THREE_NS.Box3, b: THREE_NS.Box3): boolean {
    return this.grown.copy(a).expandByScalar(MERGE_GAP).intersectsBox(b)
  }

  /** Two gathered boxes of one object that grew into each other (fed apart, joined by a third) are one body. */
  private mergeTouching(): void {
    for (let a = 0; a < this.gathered.length; a++) {
      for (let b = this.gathered.length - 1; b > a; b--) {
        const first = this.gathered[a]!
        const second = this.gathered[b]!
        if (first.object !== second.object || !this.near(first.box, second.box)) continue
        first.box.union(second.box)
        this.gathered.splice(b, 1)
      }
    }
  }

  private matchOf(object: string, box: THREE_NS.Box3): Body | undefined {
    for (const body of this.bodies) if (!body.fed && body.object === object && this.near(body.box, box)) return body
    return undefined
  }

  private light(entry: Gathered): Body {
    const body: Body = { object: entry.object, follow: { x: 0, y: 0, z: 0, radius: MIN_RADIUS, height: 0 }, box: entry.box.clone(), handle: 0, fed: true }
    this.shape(body)
    const { x, y, z, radius, height } = body.follow
    const smoke = entry.smokeColor !== undefined ? { smokeColor: entry.smokeColor } : {}
    body.handle = this.vfx.fire({ point: [x, y, z], radius, height, life: BODY_FIRE_CEILING_SECONDS, follow: body.follow, source: entry.object, ...smoke })
    this.bodies.push(body)
    return body
  }

  private shape(body: Body): void {
    const centre = body.box.getCenter(this.centre)
    const extent = body.box.getSize(this.extent)
    body.follow.x = centre.x
    body.follow.y = body.box.min.y
    body.follow.z = centre.z
    body.follow.radius = Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, Math.max(extent.x, extent.z) * 0.5))
    body.follow.height = extent.y
  }
}
