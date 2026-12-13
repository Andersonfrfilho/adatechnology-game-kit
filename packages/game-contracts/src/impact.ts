import { checkReadCost } from './impact-cost'
import type { CostOptions } from './impact-cost'
import type { DamageType, DestructibleSpec, DestructionEvent, Hit, JointSpec, ObjectState, ToolKind, Vec3 } from './destruction'

/**
 * What a game module implements for an object whose behaviour it owns (a vehicle with its own panel deformation, a creature, a machine). The
 * world (`DestructionWorld.register`) hosts it next to its own objects: raycast, shoot, explode, hit, disassemble, extinguish, update, state,
 * reset and `on` all route to it.
 *
 * Space: the impl receives hits in WORLD space and returns events in WORLD space (it owns its transform; the transform given to `register` or
 * `setTransform` is only used by the world for raycasts and blast range). Every event must carry `object === id` and name parts listed by
 * `describe()`.
 */
/** World-space ray for `DestructibleImpl.surfaceRay`. */
export interface SurfaceRay {
  readonly origin: Vec3
  readonly direction: Vec3
  readonly maxDistance: number
  /**
   * Rays asked in a row while nothing moves (the steps of the smoke of one frame) carry the same number: a body may keep what it worked out for the first of them
   * (its drawn meshes in world space) and answer the rest from it. Absent: nothing is assumed, every ray reads the body as it is.
   */
  readonly pass?: number
  ignored?(part: string): boolean
}

export interface SurfaceRayHit {
  readonly part: string
  readonly point: Vec3
  readonly normal: Vec3
  readonly distance: number
  /** Thickness the ray crosses in this part, metres. */
  readonly pathLen: number
}

/**
 * One drawn piece of a hosted body as a solid for a physics engine, in the impl's frame (`DestructibleImpl.colliders`): a box turned as drawn where a box fits the piece
 * (every corner within 1 cm of a vertex), else the piece's triangles (`mesh`, with the box around them). `id` is the part of `describe()` the piece is.
 * A piece handed back is never changed in place: a piece that changed is a new object (the world reuses what it made of an object it has seen, `hostedSolids`).
 */
export interface DrawnCollider {
  readonly id: string
  /** Names the piece across lists (a piece measured again is the same piece): without it, the place in the list. */
  readonly key?: string
  readonly center: Vec3
  readonly half: Vec3
  readonly rotation: [number, number, number, number]
  /**
   * The piece's triangles, in the impl's frame; with `frame`, in that frame placed in the impl's (a part posed since its triangles were made: the same arrays, moved, so a
   * host moves what it made of them instead of making it again).
   */
  readonly mesh?: { readonly vertices: Float32Array; readonly indices: Uint32Array; readonly frame?: { readonly position: Vec3; readonly rotation: [number, number, number, number] } }
}

/**
 * One box of a hosted body's proxy (`DestructibleImpl.proxy`), in the impl's frame: `center`, half sizes along the box's own axes and the turn of those axes.
 */
export interface ProxyBox {
  readonly center: Vec3
  readonly half: Vec3
  readonly rotation: [number, number, number, number]
}

export interface DestructibleImpl {
  readonly id: string
  readonly name?: string
  /**
   * `vehicle`: the impl is a vehicle's body. An engine files the pieces it holds of it (`colliders`) as a vehicle's: another vehicle's hull never meets them, and its
   * `proxy` boxes stand in for them against that hull and against what flies off a blast. Said by the impl, not guessed from `proxy` (a body of another kind may have one).
   */
  readonly collidesAs?: 'vehicle'
  /**
   * Parts, joints and structure in the impl's local space, for raycast, inspector and log.
   * COST CONTRACT (D8): called per frame by the renderer, so it is O(1), allocation-free and cached between changes: the same object comes
   * back until a hit, tool, fire or pose change alters it. `checkDestructible(impl, { cost: true })` measures it.
   */
  describe(): DestructibleSpec
  /** Apply one hit (see `IMPACT_CONTRACT` for the fields per type) and return the events it caused. */
  hit(hit: Hit): DestructionEvent[]
  /**
   * The real surface a ray meets, for an impl whose drawn shape is not its boxes (a car body): the boxes of `describe()` only say where to look, and a shot that crosses
   * them without touching the drawn surface goes on. `ignored` answers for the parts the round already went through. Null when the ray meets nothing.
   */
  surfaceRay?(ray: SurfaceRay): SurfaceRayHit | null
  /**
   * The body's stand-in for what does not need its drawn surface (smoke, dust, small debris): a few boxes, in the frame `describe()` answers in, that hold all it
   * draws as built, the space inside its cabin too, placed where the body stands now in that frame. A part that comes off or is dented does not change them. A ray
   * of the air meets these and never reads the drawn surface (`RaycastOptions.bodies`). Same cost contract as `describe()`: the same array back until the body
   * moves in its frame. Undefined when there is none: the drawn surface answers then.
   */
  proxy?(): readonly ProxyBox[] | undefined
  /**
   * The pieces the impl draws, as what an engine collides with in their place (in the frame `describe()` answers in): one per drawn piece, none for a part that broke or
   * came off. Without it the engine takes the boxes of `describe()`. Same cost contract as `describe()`: the world asks again only when state, place or a pose changes.
   */
  colliders?(): readonly DrawnCollider[]
  /** True while `colliders()` still has pieces to make (a vehicle that just spawned fills in over several updates): the world asks again at the next update. */
  collidersPending?(): boolean
  /** Advance fire, melting, collapse and other timed behaviour. */
  update?(dt: number): DestructionEvent[]
  /**
   * COST CONTRACT (D8): the host reads it per part per frame, so it is O(1), allocation-free and cached between changes (see `describe()`).
   * The cached object is shared with every reader: treat it as read-only, copy before changing it.
   */
  state(): Readonly<ObjectState>
  reset?(): void
  /** The world took the object out (`DestructionWorld.remove`): the impl lets go of what it joined (shared queues, listeners). */
  dispose?(): void
  /** Same contract as `DestructionWorld.disassemble`: progress 0..1, or -1 when the tool cannot undo the joint. */
  disassemble?(jointId: string, tool: ToolKind, dt: number): number
  extinguish?(partId?: string): void
  /** Optional: an animation moved a part; `position` / `rotation` (Euler XYZ, radians) are object-local. Keep raycast and hit shapes in sync. */
  setPartPose?(partId: string, position: Vec3, rotation?: Vec3): void
  /** Plain JSON of the impl's own state, stored in `DestructionSnapshot.impls`. */
  serialize?(): unknown
  load?(data: unknown): void
}

/** The fields a weapon or hazard must put in a `Hit`, per damage type. THE impact contract. */
export interface ImpactContract {
  required: string[]
  optional: string[]
  note: string
}

export const IMPACT_CONTRACT: Record<DamageType, ImpactContract> = {
  ballistic: { required: ['type', 'point', 'direction', 'energy', 'caliber'], optional: ['space', 'source', 'pieces'], note: 'bullets and pellets: joules and diameter in millimetres' },
  blunt: { required: ['type', 'point', 'energy'], optional: ['direction', 'radius', 'space', 'source'], note: 'contact radius in metres (default 3 cm)' },
  slash: { required: ['type', 'point', 'energy'], optional: ['direction', 'radius', 'space', 'source'], note: 'axes, knives, machetes' },
  explosive: { required: ['type', 'point', 'energy', 'radius'], optional: ['lethalRadius', 'space', 'source'], note: 'point is the centre of the blast, radius the range in metres' },
  fire: { required: ['type', 'point', 'temperature', 'radius'], optional: ['duration', 'space', 'source'], note: 'flame temperature in °C; duration in seconds (call every frame with `dt`)' },
  heat: { required: ['type', 'point', 'temperature', 'radius'], optional: ['duration', 'space', 'source'], note: 'heat without flame (cutting torch, hot plate)' },
}

/** Problems with a hit according to the impact contract (empty when it is valid). */
export const checkHit = (hit: Hit): string[] => {
  const c = IMPACT_CONTRACT[hit.type]
  if (!c) return [`unknown damage type "${String(hit.type)}"`]
  const out: string[] = []
  for (const f of c.required) {
    const v = (hit as unknown as Record<string, unknown>)[f]
    if (v === undefined || (Array.isArray(v) ? v.some((n) => !Number.isFinite(n)) : typeof v === 'number' && !Number.isFinite(v))) out.push(`${hit.type} hit needs "${f}"`)
  }
  if (hit.pieces !== undefined && !(Number.isFinite(hit.pieces) && hit.pieces >= 1)) out.push(`${hit.type} hit "pieces" must be a finite number of at least 1`)
  return out
}

export interface CheckOptions {
  /**
   * Ids of every material the impl may use (the contracts package does not know the materials of your world: pass the ids of
   * `world.materials`, or the built-in plus your own). When omitted, the material check is skipped.
   */
  materials?: Iterable<string>
  /** Opt-in cost measurement (D8): `true` for the defaults, or the limits to use. */
  cost?: boolean | CostOptions
}

const finiteJson = (v: unknown, path: string, out: string[]) => {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) out.push(`${path} is not a finite number`)
  } else if (Array.isArray(v)) v.forEach((x, i) => finiteJson(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) finiteJson(x, `${path}.${k}`, out)
  else if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') out.push(`${path} is not JSON`)
}

/**
 * Contract checker for the test room (it needs no world): `describe()` is valid, a 500 J ballistic hit at a part centre returns well-formed events of this impl, `state()`
 * matches `describe()`, hit points never go negative, `update(0.016)` returns an array and every event is JSON-serializable. It hits the impl
 * (and calls `reset()` afterwards when there is one). With `options.cost` it also times `state()` and `describe()` (the cost contract of D8).
 */
export const checkDestructible = (impl: DestructibleImpl, options: CheckOptions = {}): { ok: boolean; problems: string[] } => {
  const problems: string[] = []
  const known = options.materials ? new Set(options.materials) : null
  let spec: DestructibleSpec | undefined
  try {
    spec = impl.describe()
  } catch (e) {
    return { ok: false, problems: [`describe() threw: ${String(e)}`] }
  }
  if (!spec || !Array.isArray(spec.parts) || spec.parts.length === 0) return { ok: false, problems: ['describe() must return at least one part'] }
  const ids = new Set<string>()
  for (const p of spec.parts) {
    if (ids.has(p.id)) problems.push(`duplicate part id "${p.id}"`)
    ids.add(p.id)
    if (known && !known.has(p.material)) problems.push(`part "${p.id}" has unknown material "${p.material}"`)
    if (!p.shape || !['box', 'cylinder', 'sphere', 'prism'].includes(p.shape.kind)) problems.push(`part "${p.id}" has no valid shape`)
    if (!Array.isArray(p.position) || p.position.length !== 3) problems.push(`part "${p.id}" has no position`)
  }
  const jointIds = new Set<string>()
  for (const j of (spec.joints ?? []) as JointSpec[]) {
    if (!ids.has(j.a) || !ids.has(j.b)) problems.push(`joint "${j.id ?? `${j.a}~${j.b}`}" references an unknown part`)
    const jid = j.id ?? `${j.a}~${j.b}`
    if (jointIds.has(jid)) problems.push(`duplicate joint id "${jid}"`)
    jointIds.add(jid)
  }
  const checkState = (label: string) => {
    let st: ObjectState
    try {
      st = impl.state()
    } catch (e) {
      problems.push(`state() threw ${label}: ${String(e)}`)
      return
    }
    const sids = st.parts.map((p) => p.id).sort().join(',')
    if (sids !== [...ids].sort().join(',')) problems.push(`state() part ids do not match describe() ${label}`)
    for (const p of st.parts) if (!(p.hp >= 0)) problems.push(`part "${p.id}" has negative or invalid hp ${label}`)
  }
  const checkEvents = (events: unknown, label: string) => {
    if (!Array.isArray(events)) {
      problems.push(`${label} must return an array`)
      return
    }
    const evs = events as DestructionEvent[]
    evs.forEach((e, i) => {
      if (e.object !== impl.id) problems.push(`${label} event ${i} (${e.type}) has object "${String(e.object)}", expected "${impl.id}"`)
      const part = (e as { part?: string }).part
      if (part !== undefined && !ids.has(part)) problems.push(`${label} event ${i} (${e.type}) names unknown part "${part}"`)
    })
    const bad: string[] = []
    finiteJson(evs, 'events', bad)
    problems.push(...bad.map((b) => `${label}: ${b}`))
    try {
      const s = JSON.stringify(evs)
      if (JSON.stringify(JSON.parse(s)) !== s) problems.push(`${label} events do not survive a JSON round trip`)
    } catch (e) {
      problems.push(`${label} events are not JSON-serializable: ${String(e)}`)
    }
  }
  checkState('before the hit')
  const target = spec.parts[0]
  try {
    const hit: Hit = { type: 'ballistic', point: [target.position[0], target.position[1], target.position[2]], direction: [0, 0, -1], energy: 500, caliber: 9 }
    checkEvents(impl.hit(hit), 'hit()')
  } catch (e) {
    problems.push(`hit() threw: ${String(e)}`)
  }
  checkState('after the hit')
  if (impl.update) {
    try {
      checkEvents(impl.update(0.016), 'update()')
    } catch (e) {
      problems.push(`update() threw: ${String(e)}`)
    }
    checkState('after update')
  }
  try {
    impl.reset?.()
  } catch (e) {
    problems.push(`reset() threw: ${String(e)}`)
  }
  if (options.cost) {
    const cost = options.cost === true ? {} : options.cost
    try {
      checkReadCost({ name: 'state', read: () => impl.state(), options: cost, problems })
      checkReadCost({ name: 'describe', read: () => impl.describe(), options: cost, problems })
    } catch (e) {
      problems.push(`cost measurement threw: ${String(e)}`)
    }
  }
  return { ok: problems.length === 0, problems }
}
