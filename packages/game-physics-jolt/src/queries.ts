import type JoltNS from 'jolt-physics/wasm-compat'

import { FIXED_LAYERS, LAYER_PAIRS, LAYERS } from '@adatechnology/game-physics'
import type { BodyId, Layer, QueryFilter, Quat, RayHit, ShapeDesc, Vec3 } from '@adatechnology/game-physics'

import { layerOf } from './constants'
import type { BodyEntry } from './entries'
import { shapeKey } from './ragdoll-cache'
import type { JoltWorldHost } from './world-host'

/** A ray or a sphere swept: where from, which way (unit), how far. */
export interface Cast {
  readonly from: Vec3
  readonly direction: Vec3
  readonly length: number
}

const filterFor = (w: JoltWorldHost, filter?: QueryFilter): JoltNS.ObjectLayerFilter => {
  if (!filter?.layers) return w.objFilter
  // the filter is found by the layers it lets through, as a bit mask: the same for a constant list and for a list written inline at the call, and nothing allocated
  const layers = filter.layers
  let mask = 0
  for (let index = 0; index < layers.length; index++) mask |= 1 << layerOf(layers[index]!)
  let f = w.layerFilters.get(mask)
  if (!f) {
    const allowed = new Set(layers.map((l) => layerOf(l)))
    f = new w.J.ObjectLayerFilterJS()
    f.ShouldCollide = (layer: number) => allowed.has(layer)
    w.layerFilters.set(mask, f)
  }
  return f
}

/** The body filter of a query: the world's (lets everything through) unless the query names bodies to leave out, or the only bodies it asks of (`releaseBodies` after it). */
const bodiesFor = (w: JoltWorldHost, filter?: QueryFilter): JoltNS.BodyFilter => {
  if (filter?.among) {
    if (filter.ignore && filter.ignore.length > 0) throw new Error('QueryFilter: `among` and `ignore` together; leave the ignored bodies out of `among`')
    return amongFilter(w, filter.among, -1 as BodyId)
  }
  if (!filter?.ignore || filter.ignore.length === 0) return w.bodyFilter
  const ignoring = (w.ignoreFilter ??= new w.J.IgnoreMultipleBodiesFilter())
  ignoring.Clear()
  for (const id of filter.ignore) ignoring.IgnoreBody(w.entry(id).id)
  return ignoring
}

/** After a query of `bodiesFor`: the set of `among` is the caller's, not held past the query (CLAUDE.md §8). */
const releaseBodies = (w: JoltWorldHost, filter?: QueryFilter): void => {
  if (!filter?.among) return
  w.among.set = NO_BODIES
  w.among.self = -1
}

const hitOf = (w: JoltWorldHost, bodyKey: number, sub: JoltNS.SubShapeID, distance: number): RayHit => {
  const e = w.bodies.get(bodyKey)
  const tag = e ? e.body.GetShape().GetSubShapeUserData(sub) | 0 : -1
  return { body: bodyKey as BodyId, user: e?.user ?? -1, tag, distance }
}

const aimRay = (w: JoltWorldHost, c: Cast): void => {
  w.ray.mOrigin.Set(c.from[0], c.from[1], c.from[2])
  w.ray.mDirection.Set(c.direction[0] * c.length, c.direction[1] * c.length, c.direction[2] * c.length)
}

export const rayAll = (w: JoltWorldHost, c: Cast, out: RayHit[], filter?: QueryFilter): number => {
  aimRay(w, c)
  const col = w.rayCollector
  col.Reset()
  w.system.GetNarrowPhaseQuery().CastRay(w.ray, w.raySettings, col, w.bpFilter, filterFor(w, filter), bodiesFor(w, filter), w.shapeFilter)
  releaseBodies(w, filter)
  col.Sort()
  out.length = 0
  const hits = col.mHits
  for (let i = 0; i < hits.size(); i++) {
    const h = hits.at(i)
    out.push(hitOf(w, h.mBodyID.GetIndexAndSequenceNumber(), h.mSubShapeID2, h.mFraction * c.length))
  }
  return out.length
}

export const rayFirst = (w: JoltWorldHost, c: Cast, filter?: QueryFilter): RayHit | null => {
  aimRay(w, c)
  const col = w.rayClosest
  col.Reset()
  w.system.GetNarrowPhaseQuery().CastRay(w.ray, w.raySettings, col, w.bpFilter, filterFor(w, filter), bodiesFor(w, filter), w.shapeFilter)
  releaseBodies(w, filter)
  if (!col.HadHit()) return null
  return hitOf(w, col.mHit.mBodyID.GetIndexAndSequenceNumber(), col.mHit.mSubShapeID2, col.mHit.mFraction * c.length)
}

const NO_HIT = (): void => undefined

/**
 * A collide sink that adds each body once, however many of its triangles or sub shapes the query met (a ground heightfield is thousands): nothing is kept per hit, in the
 * engine or here (the engine's all-hit collector held a result per triangle, megabytes after a blast on the ground). One handler per world, made once: the query names
 * the list it fills in `collectInto` instead of making a closure over it.
 */
let collectInto: BodyId[] = []
const collectBody = (hit: JoltNS.CollideShapeResult): void => {
  const body = hit.mBodyID2.GetIndexAndSequenceNumber() as BodyId
  if (!collectInto.includes(body)) collectInto.push(body)
}
const collectBodies = (w: JoltWorldHost, out: BodyId[]): void => {
  collectInto = out
  w.onCollide = collectBody
}

const sphere = (w: JoltWorldHost, radius: number): JoltNS.Shape => {
  const key = Math.round(radius * 1000)
  let s = w.sphereShapes.get(key)
  if (!s) {
    s = w.makeShape({ kind: 'sphere', radius: key / 1000 })
    w.sphereShapes.set(key, s)
  }
  return s
}

export const overlapSphere = (w: JoltWorldHost, at: { readonly center: Vec3; readonly radius: number }, out: BodyId[], filter?: QueryFilter): number => {
  const shape = sphere(w, at.radius)
  w.r1.Set(at.center[0], at.center[1], at.center[2])
  // the world's own translation matrix (rotation identity), moved: not a new one in the engine's heap and its wrapper per query
  w.queryAt.SetTranslation(w.r1)
  w.v2.Set(1, 1, 1)
  const c = w.collideCollector
  c.Reset()
  w.r1.Set(0, 0, 0)
  out.length = 0
  collectBodies(w, out)
  try {
    w.system.GetNarrowPhaseQuery().CollideShape(shape, w.v2, w.queryAt, w.collideSettings, w.r1, c, w.bpFilter, filterFor(w, filter), bodiesFor(w, filter), w.shapeFilter)
  } finally {
    releaseBodies(w, filter)
    w.onCollide = NO_HIT
  }
  return out.length
}

/** The most shapes held for `overlapShape`: a kit asks with a handful, a caller with new dimensions every time must not fill the heap. */
const QUERY_SHAPES_MAX = 32

/** A shape with no value key (a compound, a hull, a mesh) is held by the description's identity. */
const identityKeys = new WeakMap<ShapeDesc, string>()
let identityCount = 0

const queryKey = (desc: ShapeDesc): string => {
  const byValue = shapeKey(desc)
  if (byValue !== null) return byValue
  let key = identityKeys.get(desc)
  if (key === undefined) {
    key = `object:${++identityCount}`
    identityKeys.set(desc, key)
  }
  return key
}

/** The shape for the description, made once per type and dimensions (the least recently asked for is let go of when 32 are held). */
const queryShape = (w: JoltWorldHost, desc: ShapeDesc): JoltNS.Shape => {
  const key = queryKey(desc)
  const held = w.queryShapes.get(key)
  if (held) {
    w.queryShapes.delete(key)
    w.queryShapes.set(key, held)
    return held
  }
  if (w.queryShapes.size >= QUERY_SHAPES_MAX) {
    const [oldest, shape] = w.queryShapes.entries().next().value as [string, JoltNS.Shape]
    shape.Release()
    w.queryShapes.delete(oldest)
  }
  const made = w.makeShape(desc)
  w.queryShapes.set(key, made)
  return made
}

/** The bodies a shape overlaps when put at `at` (`PhysicsWorld.overlapShape`): the shape is kept for the next ask of the same dimensions. */
export const overlapShape = (w: JoltWorldHost, at: { readonly shape: ShapeDesc; readonly position: Vec3; readonly rotation: Quat }, out: BodyId[], filter?: QueryFilter): number => {
  const J = w.J
  const shape = queryShape(w, at.shape)
  w.r1.Set(at.position[0], at.position[1], at.position[2])
  w.q1.Set(at.rotation[0], at.rotation[1], at.rotation[2], at.rotation[3])
  const m = J.RMat44.prototype.sRotationTranslation(w.q1, w.r1)
  w.v2.Set(1, 1, 1)
  const c = w.collideCollector
  c.Reset()
  w.r1.Set(0, 0, 0)
  out.length = 0
  collectBodies(w, out)
  try {
    w.system.GetNarrowPhaseQuery().CollideShape(shape, w.v2, m, w.collideSettings, w.r1, c, w.bpFilter, filterFor(w, filter), bodiesFor(w, filter), w.shapeFilter)
  } finally {
    releaseBodies(w, filter)
    w.onCollide = NO_HIT
    J.destroy(m)
  }
  return out.length
}

/** How close (m) a body must be to another for them to count as touching when it sleeps (resting bodies overlap by up to the slop, or sit at 0). */
const TOUCH_MARGIN = 0.01

/** The layers a body of `layer` meets, without sensors (they are overlapped, never touched): what its touching partners are looked for among. */
const touchable = new Map<Layer, QueryFilter>()
const touchableBy = (layer: Layer): QueryFilter => {
  let filter = touchable.get(layer)
  if (!filter) {
    filter = { layers: LAYERS.filter((other) => other !== 'sensor' && LAYER_PAIRS.some(([a, b]) => (a === layer && b === other) || (b === layer && a === other))) }
    touchable.set(layer, filter)
  }
  return filter
}

/**
 * The bodies a body touches now (`PhysicsWorld.contactBodies`). A body that sleeps has no contacts in the engine (they are dropped as it falls asleep), so its touching
 * partners are found by a query of its own shape widened by `TOUCH_MARGIN`.
 */
export const contactBodies = (w: JoltWorldHost, id: BodyId, out: BodyId[]): number => {
  out.length = 0
  const e = w.entry(id)
  if (!w.bi.IsActive(e.id)) {
    const J = w.J
    w.v2.Set(1, 1, 1)
    const c = w.collideCollector
    c.Reset()
    w.r1.Set(0, 0, 0)
    const was = w.collideSettings.mMaxSeparationDistance
    w.collideSettings.mMaxSeparationDistance = TOUCH_MARGIN
    const self = new J.IgnoreSingleBodyFilter(e.id)
    collectBodies(w, out)
    try {
      w.system.GetNarrowPhaseQuery().CollideShape(e.body.GetShape(), w.v2, e.body.GetCenterOfMassTransform(), w.collideSettings, w.r1, c, w.bpFilter, filterFor(w, touchableBy(e.layer)), self, w.shapeFilter)
    } finally {
      w.onCollide = NO_HIT
      w.collideSettings.mMaxSeparationDistance = was
      J.destroy(self)
    }
    return out.length
  }
  const partners = w.partners.get(id)
  if (partners) for (const other of partners.keys()) out.push(other as BodyId)
  return out.length
}

// the nearest hit of each body of one `sphereCastAll`, in the order the engine met the bodies: arrays kept between queries (a query is done before the next starts),
// filled by one handler made once (a Map and an object per body, and a closure per query, were what the query allocated besides the engine's own call per hit)
const castBodies: number[] = []
const castFractions: number[] = []
const castSubs: number[] = []
const keepNearest = (hit: JoltNS.ShapeCastResult): void => {
  const body = hit.mBodyID2.GetIndexAndSequenceNumber()
  const held = castBodies.indexOf(body)
  if (held < 0) {
    castBodies.push(body)
    castFractions.push(hit.mFraction)
    castSubs.push(hit.mSubShapeID2.GetValue())
  } else if (castFractions[held]! > hit.mFraction) {
    castFractions[held] = hit.mFraction
    castSubs[held] = hit.mSubShapeID2.GetValue()
  }
}

export const sphereCastAll = (w: JoltWorldHost, c: Cast & { readonly radius: number }, out: RayHit[], filter?: QueryFilter): number => {
  const J = w.J
  const shape = sphere(w, c.radius)
  w.r1.Set(c.from[0], c.from[1], c.from[2])
  w.queryAt.SetTranslation(w.r1)
  w.v1.Set(c.direction[0] * c.length, c.direction[1] * c.length, c.direction[2] * c.length)
  w.v2.Set(1, 1, 1)
  const cast = new J.RShapeCast(shape, w.v2, w.queryAt, w.v1)
  const col = w.castCollector
  col.Reset()
  w.r1.Set(0, 0, 0)
  // one hit per body (the nearest): a body of thousands of triangles must not become thousands of results
  castBodies.length = 0
  castFractions.length = 0
  castSubs.length = 0
  w.onCast = keepNearest
  try {
    w.system.GetNarrowPhaseQuery().CastShape(cast, w.castSettings, w.r1, col, w.bpFilter, filterFor(w, filter), bodiesFor(w, filter), w.shapeFilter)
  } finally {
    releaseBodies(w, filter)
    w.onCast = NO_HIT
    J.destroy(cast)
  }
  out.length = 0
  for (let index = 0; index < castBodies.length; index++) {
    w.subShape.SetValue(castSubs[index]!)
    out.push(hitOf(w, castBodies[index]!, w.subShape, castFractions[index]! * c.length))
  }
  out.sort(byDistance)
  return out.length
}

/** What stands fixed that a hull collides with (`LAYER_PAIRS`): a parked car's drawn pieces (`vehiclePiece`) let a hull through. */
const FIXED_TO_HULL: QueryFilter = { layers: FIXED_LAYERS.filter((fixed) => LAYER_PAIRS.some(([a, b]) => (a === fixed && b === 'vehicle') || (a === 'vehicle' && b === fixed))) }

/** Casts a body's own shape from `lift` over where it stands by (dx, dy, dz) against what stands fixed that a hull collides with, each hit handed to `onHit`. */
export const castAgainstFixed = (w: JoltWorldHost, e: BodyEntry, lift: number, dx: number, dy: number, dz: number, onHit: (hit: JoltNS.ShapeCastResult) => void): void => {
  const J = w.J
  w.v1.Set(dx, dy, dz)
  w.v2.Set(1, 1, 1)
  const from = e.body.GetCenterOfMassTransform()
  const centre = e.body.GetCenterOfMassPosition()
  w.r1.Set(centre.GetX(), centre.GetY() + lift, centre.GetZ())
  from.SetTranslation(w.r1)
  const cast = new J.RShapeCast(e.body.GetShape(), w.v2, from, w.v1)
  w.castCollector.Reset()
  w.r1.Set(0, 0, 0)
  w.onCast = onHit
  try {
    w.system.GetNarrowPhaseQuery().CastShape(cast, w.castSettings, w.r1, w.castCollector, w.bpFilter, filterFor(w, FIXED_TO_HULL), w.bodyFilter, w.shapeFilter)
  } finally {
    w.onCast = NO_HIT
    J.destroy(cast)
  }
}

const byDistance = (a: RayHit, b: RayHit): number => a.distance - b.distance

// what one `boundsCastAll` fills and asks of each body: set for the query and let go after it (a query never runs inside another)
let boundsOut: BodyId[] = []
let boundsAmong: ReadonlySet<BodyId> | null = null
let boundsIgnore: readonly BodyId[] | null = null
const NO_OUT: BodyId[] = []

/** The bodies whose bounds a box swept along the segment meets (`PhysicsWorld.boundsCastAll`): the broad phase's tree only, one call into JavaScript per body. */
export const boundsCastAll = (w: JoltWorldHost, c: Cast & { readonly radius: number }, out: BodyId[], filter?: QueryFilter): number => {
  const J = w.J
  if (filter?.among && filter.ignore && filter.ignore.length > 0) throw new Error('QueryFilter: `among` and `ignore` together; leave the ignored bodies out of `among`')
  if (!w.boundsCast) {
    const collector = new J.CastShapeBodyCollectorJS()
    collector.Reset = () => undefined
    // a `BroadPhaseCastResult` starts with its `BodyID`, one uint32
    collector.AddHit = (pointer: number) => {
      const id = J.HEAPU32[pointer >> 2] as BodyId
      if (boundsAmong && !boundsAmong.has(id)) return
      if (boundsIgnore && boundsIgnore.includes(id)) return
      boundsOut.push(id)
    }
    w.boundsCast = { collector, cast: new J.AABoxCast() }
  }
  const { collector, cast } = w.boundsCast
  const box = cast.mBox
  box.mMin.Set(c.from[0] - c.radius, c.from[1] - c.radius, c.from[2] - c.radius)
  box.mMax.Set(c.from[0] + c.radius, c.from[1] + c.radius, c.from[2] + c.radius)
  cast.mDirection.Set(c.direction[0] * c.length, c.direction[1] * c.length, c.direction[2] * c.length)
  out.length = 0
  boundsOut = out
  boundsAmong = filter?.among ?? null
  boundsIgnore = filter?.ignore && filter.ignore.length > 0 ? filter.ignore : null
  try {
    w.system.GetBroadPhaseQuery().CastAABox(cast, collector, w.bpFilter, filterFor(w, filter))
  } finally {
    boundsOut = NO_OUT
    boundsAmong = null
    boundsIgnore = null
  }
  return out.length
}

/** The deepest overlap of a body with the fixed bodies where it stands, and the way out of it (`PhysicsWorld.penetration`). */
export const penetration = (w: JoltWorldHost, id: BodyId, out: Float64Array, among?: ReadonlySet<BodyId>): number => {
  const J = w.J
  const e = w.entry(id)
  w.v2.Set(1, 1, 1)
  const c = w.collideCollector
  c.Reset()
  w.r1.Set(0, 0, 0)
  // with `among`, a body outside it is left out before the narrow phase, not after: the ground under a thin plate in a crater is thousands of triangle hits otherwise (5 ms)
  const bodies = among ? amongFilter(w, among, id) : new J.IgnoreSingleBodyFilter(e.id)
  let depth = 0
  w.onCollide = (h) => {
    if (h.mPenetrationDepth <= depth || (among && !among.has(h.mBodyID2.GetIndexAndSequenceNumber() as BodyId))) return
    const a = h.mPenetrationAxis
    const l = Math.hypot(a.GetX(), a.GetY(), a.GetZ())
    if (l < 1e-9) return
    depth = h.mPenetrationDepth
    // the axis moves the fixed body out of the query's shape: the query's body goes the other way
    out[0] = -a.GetX() / l
    out[1] = -a.GetY() / l
    out[2] = -a.GetZ() / l
  }
  try {
    w.system.GetNarrowPhaseQuery().CollideShape(e.body.GetShape(), w.v2, e.body.GetCenterOfMassTransform(), w.collideSettings, w.r1, c, w.bpFilter, filterFor(w, STATIC_ONLY), bodies, w.shapeFilter)
  } finally {
    w.onCollide = NO_HIT
  }
  if (among) {
    // the set is the caller's: not held past the query (CLAUDE.md §8)
    w.among.set = NO_BODIES
    w.among.self = -1
  } else J.destroy(bodies)
  return depth
}

const STATIC_ONLY: QueryFilter = { layers: FIXED_LAYERS }

const NO_BODIES: ReadonlySet<BodyId> = new Set()

/**
 * The world's one body filter that lets through only the bodies of `among` but the queried body itself (made once; the set and the body are swapped in per query and cleared
 * after it). A `BodyID` is one uint32 in the heap. Shared state: `penetration` and a query with `QueryFilter.among` use it, and a query never runs inside another, so it is
 * never reentered.
 */
const amongFilter = (w: JoltWorldHost, among: ReadonlySet<BodyId>, self: BodyId): JoltNS.BodyFilter => {
  w.among.set = among
  w.among.self = self
  if (w.among.filter) return w.among.filter
  const J = w.J
  const filter = new J.BodyFilterJS()
  filter.ShouldCollide = (pointer: number) => {
    const id = J.HEAPU32[pointer >> 2] as BodyId
    return id !== w.among.self && w.among.set.has(id)
  }
  filter.ShouldCollideLocked = () => true
  w.among.filter = filter
  return filter
}
