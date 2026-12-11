import type { Vec3 } from '@adatechnology/game-destruction'
import type { BodyDesc, BodyId, Material, Quat, SeamWorld, ShapeDesc } from '@adatechnology/game-physics'

/** The triangles of a fixed drawn part where no box fits it (three indices a triangle): in world space, or in `frame` (a hosted body's, `HostedMesh`). */
export interface StaticMesh {
  readonly vertices: Float32Array
  readonly indices: Uint32Array
  readonly frame?: { readonly position: Vec3; readonly rotation: Quat }
}

/** A fixed box of what does not move, as it is drawn: centre, half sizes and rotation (world). With `mesh` the part is those triangles, and the box is the one around them. */
export interface StaticSolid {
  readonly center: Vec3
  readonly half: Vec3
  readonly rotation: Quat
  readonly mesh?: StaticMesh
  /** Names the part across lists (a part measured again is the same part): without it, the place in the list. */
  readonly key?: string
  /** A round primitive: a cylinder along the solid's own y, its radius the mean of its x and z halves (see `PartBox.round`). */
  readonly round?: true
  /** The Coulomb friction and rolling resistance of the part's material; without it the body has the ground's. */
  readonly friction?: { readonly static: number; readonly dynamic: number; readonly rolling: number; readonly rollingDamping?: number }
  /**
   * Of a vehicle's body: `piece`, a drawn piece (layer `vehiclePiece`: what `static` meets, never a hull); `standIn`, a box of its proxy (layer `vehicleStandIn`: what
   * another vehicle's hull and what flies off a blast meet in place of the pieces). A stand-in is not a part: no ray, blow or piece born inside is asked about it.
   */
  readonly vehicle?: 'piece' | 'standIn'
}

interface Held {
  solid: StaticSolid
  id: BodyId
  /** Its new triangles waited for the budget in the last update: it is served before the parts that changed since (none waits for ever behind a part that changes every update). */
  stale?: boolean
}

interface Fixed {
  readonly objectId: string
  /** The list the host gave (by reference: the same list is the same parts), and the parts the engine holds. */
  solids: readonly StaticSolid[]
  held: Map<string, Held>
  /** Meshes left for a later update. */
  waiting: number
  /** Held parts whose triangles changed and whose new shape waits for a later update (the body keeps the last one meanwhile, so the object stays covered). */
  stale: number
  /** Every part was made once: from then on what lies by a part that came or went wakes (when the house is first filled, nothing lies there). */
  settled: boolean
}

/** Triangles of meshes made per update (about a millisecond for a thousand): an object with hundreds of conduits and frames fills in over a few updates, not one frame. */
const TRIANGLES_PER_UPDATE = 1200

/** Equal within this (m, and for the rotation's components) is the same box: the host measures again to the same numbers in new arrays. */
const SAME = 1e-6
/** How far past a box that changed (m) what lies there is woken. */
const WAKE_MARGIN = 0.05

const near = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > SAME) return false
  return true
}

/** The same triangles, wherever they are placed (the very arrays, or the same numbers). */
const sameTriangles = (a: StaticMesh, b: StaticMesh): boolean =>
  (a.vertices === b.vertices || (a.vertices.length === b.vertices.length && near(a.vertices, b.vertices))) &&
  (a.indices === b.indices || (a.indices.length === b.indices.length && a.indices.every((v, i) => v === b.indices[i])))

const sameFrame = (a: StaticMesh['frame'], b: StaticMesh['frame']): boolean =>
  a === b || (a !== undefined && b !== undefined && near(a.position, b.position) && near(a.rotation, b.rotation))

const sameMesh = (a: StaticMesh | undefined, b: StaticMesh | undefined): boolean => {
  if (!a || !b) return a === b
  return sameFrame(a.frame, b.frame) && sameTriangles(a, b)
}

const sameFriction = (a: StaticSolid['friction'], b: StaticSolid['friction']): boolean =>
  a === b || (a !== undefined && b !== undefined && a.static === b.static && a.dynamic === b.dynamic && a.rolling === b.rolling && a.rollingDamping === b.rollingDamping)

const sameShape = (a: StaticSolid, b: StaticSolid): boolean => near(a.center, b.center) && near(a.half, b.half) && near(a.rotation, b.rotation) && sameMesh(a.mesh, b.mesh)

/** The same box with the same surface: a part whose material changed (its friction) is a changed part too. */
const sameBox = (a: StaticSolid, b: StaticSolid): boolean => a === b || (sameShape(a, b) && sameFriction(a.friction, b.friction))

export const sameSolids = (a: readonly StaticSolid[], b: readonly StaticSolid[]): boolean => a.length === b.length && a.every((s, i) => sameBox(s, b[i]))

/** The triangles a part's change builds anew: its mesh's, unless the mesh only moved (`reshape` keeps the shape then) or there is none. */
const rebuiltTriangles = (was: StaticSolid, now: StaticSolid): number =>
  now.mesh && !(was.mesh && sameTriangles(was.mesh, now.mesh)) ? now.mesh.indices.length / 3 : 0

const NONE: ReadonlySet<string> = new Set()
const MESH_ORIGIN: Vec3 = [0, 0, 0]
const MESH_ROTATION: Quat = [0, 0, 0, 1]

/** Where the body of a part's triangles sits: their frame, or the origin for triangles in world space. */
const meshPlace = (mesh: StaticMesh): { readonly position: Vec3; readonly rotation: Quat } => mesh.frame ?? { position: MESH_ORIGIN, rotation: MESH_ROTATION }

/** `top:0` is mesh 0 of the part `top`. */
const partOfKey = (named: string): string => {
  // a second solid of the same mesh is named with a '+' after the key (`named`): it draws the same part
  const key = named.replace(/\+*$/, '')
  const colon = key.lastIndexOf(':')
  // a key from a module of its own is the part id as it is: only a number after the last colon is a mesh number
  return colon < 0 || !/^\d+$/.test(key.slice(colon + 1)) ? key : key.slice(0, colon)
}

const hasSize = (s: StaticSolid): boolean => s.half[0] > 0 && s.half[1] > 0 && s.half[2] > 0

/** How far the turned box reaches from its centre along each world axis. */
const orientedReach = (s: StaticSolid): Vec3 => {
  const [x, y, z, w] = s.rotation
  const row = (a: number, b: number, c: number): number => Math.abs(a) * s.half[0] + Math.abs(b) * s.half[1] + Math.abs(c) * s.half[2]
  return [
    row(1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)),
    row(2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)),
    row(2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)),
  ]
}

/** Whether any body it holds for the object draws a part (not only a vehicle's stand-in boxes). */
const holdsDrawn = (f: Fixed): boolean => {
  for (const h of f.held.values()) if (h.solid.vehicle !== 'standIn') return true
  return false
}

const shapeOf = (s: StaticSolid): ShapeDesc => {
  if (s.mesh) return { kind: 'trimesh', vertices: s.mesh.vertices, indices: s.mesh.indices }
  if (s.round) return { kind: 'cylinder', halfHeight: s.half[1], radius: (s.half[0] + s.half[2]) / 2 }
  return { kind: 'box', half: s.half }
}

/**
 * The host's fixed things in the engine: one static body per drawn part of an object, a box turned as drawn or the triangles where no box fits. A new list for an object is
 * compared part by part with the last: an unchanged part is left alone, a changed one keeps its body and takes the new shape in place (`setShape`: what touches it keeps its
 * contacts), a part that went loses its body and a new one gets its own, so an object of hundreds of parts costs one body when one part breaks, and a leaking water tank's box wakes
 * only what lies by it (the room's `single_storey_a` after a blast). What wakes is only what lies by a part that went, came or moved. A mesh costs to build: each update
 * makes new ones, and new triangles for a held part, up to `TRIANGLES_PER_UPDATE` triangles and leaves the rest for the next (boxes are made at once).
 */
export class EngineStatics {
  readonly bodies = new Map<string, Fixed>()
  /** The bodies that were made, changed or went in the last `lay`: what an outside input under a piece is, for a probe. */
  readonly changed = new Set<BodyId>()
  /** Every body it holds now: what a piece made or put is checked against (`EnginePieces.outOfStatics`; the ground has its own rule). */
  readonly ids = new Set<BodyId>()
  /** The stand-in boxes of the vehicles it holds (`StaticSolid.vehicle`): not parts (no ray or blow asks about them), but debris made inside one passes through it. */
  readonly standIns = new Set<BodyId>()
  /** The object each held body is a part of (what a ray that meets the body says about the object). */
  readonly ownerOf = new Map<BodyId, string>()
  /** The part of the object each held body draws (the key without its mesh number): what a blow on the body hits. */
  readonly partOf = new Map<BodyId, string>()
  /** The box around the meshes of each object that has any (min x, y, z then max x, y, z): the triangles are what the engine meets, but the world tests the volume the part is drawn in. */
  readonly meshBounds = new Map<string, Float64Array>()
  /** Changes whenever an answer of `covers` may have (an object came, went, or was fitted again). */
  coverageRevision = 0
  private unsure: ReadonlySet<string> = NONE

  constructor(
    private readonly world: SeamWorld,
    private readonly material: Material,
  ) {}

  /** Whether the engine has a body for the object's drawn parts (what the kit's sweep need not set a piece back from); a vehicle's stand-in boxes are not drawn parts. */
  has(objectId: string): boolean {
    const f = this.bodies.get(objectId)
    return f !== undefined && holdsDrawn(f)
  }

  /**
   * Whether every part a ray can hit has its body: only then is a ray's miss of its bodies a miss of the object. An object whose list is only partly measured, or leaves out a part the
   * world still tests (a loose or hidden one), is not covered: `lay`'s `unsure`.
   */
  covers(objectId: string): boolean {
    const f = this.bodies.get(objectId)
    return f !== undefined && holdsDrawn(f) && f.waiting === 0 && !this.unsure.has(objectId)
  }

  /** `now` is the host's list per object; `unsure` names the objects whose list is not all of what a ray can hit (see `covers`). */
  lay(now: ReadonlyMap<string, readonly StaticSolid[]>, unsure: ReadonlySet<string> = NONE): void {
    this.changed.clear()
    if (unsure.size !== this.unsure.size || [...unsure].some((id) => !this.unsure.has(id))) {
      this.unsure = new Set(unsure)
      this.coverageRevision++
    }
    for (const [id, f] of this.bodies) {
      if (now.has(id)) continue
      for (const h of f.held.values()) this.release(h, f.settled)
      this.bodies.delete(id)
      this.meshBounds.delete(id)
      this.coverageRevision++
    }
    const budget = { triangles: TRIANGLES_PER_UPDATE }
    // the objects with a part waiting for its triangles first, for the same reason
    let isWaiting = false
    for (const f of this.bodies.values()) isWaiting ||= f.stale > 0
    const order = !isWaiting ? now : [...now].sort(([a], [b]) => Number((this.bodies.get(b)?.stale ?? 0) > 0) - Number((this.bodies.get(a)?.stale ?? 0) > 0))
    for (const [id, solids] of order) {
      const f = this.bodies.get(id)
      if (f?.solids === solids && f.waiting === 0 && f.stale === 0) continue
      const fixed = f ?? { objectId: id, solids, held: new Map<string, Held>(), waiting: 0, stale: 0, settled: false }
      this.bodies.set(id, fixed)
      fixed.solids = solids
      this.coverageRevision++
      this.fit(fixed, budget)
    }
  }

  clear(): void {
    for (const f of this.bodies.values()) for (const h of f.held.values()) this.drop(h.id)
    this.bodies.clear()
    this.meshBounds.clear()
    this.coverageRevision++
    this.changed.clear()
  }

  /** The object's parts of a list by name, the ones with a size only. */
  private named(solids: readonly StaticSolid[]): Map<string, StaticSolid> {
    const out = new Map<string, StaticSolid>()
    solids.forEach((s, i) => {
      if (!hasSize(s)) return
      let key = s.key ?? String(i)
      while (out.has(key)) key += '+'
      out.set(key, s)
    })
    return out
  }

  private fit(f: Fixed, budget: { triangles: number }): void {
    const next = this.named(f.solids)
    for (const [key, h] of f.held) {
      // a part that is now of another kind (a car's piece once it has no stand-in boxes, so the fixed world again) is on another layer: a body of its own
      const now = next.get(key)
      if (now !== undefined && now.vehicle === h.solid.vehicle) continue
      this.release(h, f.settled)
      f.held.delete(key)
    }
    const fresh: Array<{ key: string; solid: StaticSolid }> = []
    let waiting = 0
    let stale = 0
    // the parts that waited for their triangles first, then the list's order (a stable sort)
    const order = f.stale > 0 ? [...next].sort(([a], [b]) => Number(f.held.get(b)?.stale ?? false) - Number(f.held.get(a)?.stale ?? false)) : next
    for (const [key, solid] of order) {
      const h = f.held.get(key)
      if (!h) {
        const cost = solid.mesh ? solid.mesh.indices.length / 3 : 0
        // a mesh over what is left waits, unless it is the first of the update (one bigger than the whole budget is made alone)
        if (cost > budget.triangles && budget.triangles < TRIANGLES_PER_UPDATE) {
          waiting++
          continue
        }
        budget.triangles -= cost
        fresh.push({ key, solid })
        continue
      }
      h.stale = false
      if (h.solid === solid || sameBox(h.solid, solid)) continue
      // new triangles are built like a new mesh, out of the same budget (a dented car's panels after a blast were 50-90 ms of one frame): over it, the part keeps its
      // last shape and takes the new one in a later update, before the parts that changed after it
      const cost = rebuiltTriangles(h.solid, solid)
      if (cost > budget.triangles && budget.triangles < TRIANGLES_PER_UPDATE) {
        stale++
        h.stale = true
        continue
      }
      budget.triangles -= cost
      if (f.settled) {
        this.wakeAround(h.solid)
        this.wakeAround(solid)
      }
      this.reshape(h, solid)
    }
    if (fresh.length > 0) {
      const ids = this.world.createBodies(fresh.map((x) => this.describe(x.solid)))
      fresh.forEach((x, i) => {
        const id = ids[i]
        f.held.set(x.key, { solid: x.solid, id })
        this.changed.add(id)
        if (x.solid.vehicle === 'standIn') this.standIns.add(id)
        else {
          this.ids.add(id)
          this.ownerOf.set(id, f.objectId)
          this.partOf.set(id, partOfKey(x.key))
        }
        if (f.settled) this.wakeAround(x.solid)
      })
    }
    f.waiting = waiting
    f.stale = stale
    if (waiting === 0) f.settled = true
    this.boundMeshes(f)
  }

  private boundMeshes(f: Fixed): void {
    let bounds: Float64Array | undefined
    for (const h of f.held.values()) {
      const s = h.solid
      if (!s.mesh) continue
      bounds ??= new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
      const reach = orientedReach(s)
      for (let axis = 0; axis < 3; axis++) {
        bounds[axis] = Math.min(bounds[axis] as number, (s.center[axis] as number) - (reach[axis] as number))
        bounds[axis + 3] = Math.max(bounds[axis + 3] as number, (s.center[axis] as number) + (reach[axis] as number))
      }
    }
    if (bounds) this.meshBounds.set(f.objectId, bounds)
    else this.meshBounds.delete(f.objectId)
  }

  /** The held part takes the new solid: its shape where that changed, its surface where that did (only the friction: the same shape, no new one). */
  private reshape(h: Held, solid: StaticSolid): void {
    const was = h.solid
    h.solid = solid
    if (!sameFriction(was.friction, solid.friction)) this.world.setMaterial(h.id, this.materialOf(solid))
    this.changed.add(h.id)
    if (sameShape(was, solid)) return
    // a mesh sits where its triangles' frame is (the origin for world triangles), whatever box it was before
    const place = solid.mesh ? meshPlace(solid.mesh) : { position: solid.center, rotation: solid.rotation }
    this.world.setPose(h.id, place.position, place.rotation, false)
    // the same triangles in a frame that moved (a car's bumper hanging loose, its wheel on its spring, the car itself): the body goes there, its shape stays (making the mesh
    // shapes again was a third of a car blast's peak)
    if (was.mesh && solid.mesh && sameTriangles(was.mesh, solid.mesh)) return
    this.world.setShape(h.id, shapeOf(solid))
  }

  private describe(solid: StaticSolid): BodyDesc {
    const place = solid.mesh ? meshPlace(solid.mesh) : { position: solid.center, rotation: solid.rotation }
    const layer = solid.vehicle === 'piece' ? 'vehiclePiece' : solid.vehicle === 'standIn' ? 'vehicleStandIn' : 'static'
    return { shape: shapeOf(solid), motion: 'static', position: place.position, rotation: place.rotation, material: this.materialOf(solid), layer, user: 0 }
  }

  private materialOf(solid: StaticSolid): Material {
    return solid.friction ? { ...this.material, frictionStatic: solid.friction.static, frictionDynamic: solid.friction.dynamic, rolling: solid.friction.rolling, rollingDamping: solid.friction.rollingDamping ?? 0 } : this.material
  }

  private release(h: Held, wake: boolean): void {
    if (wake) this.wakeAround(h.solid)
    this.changed.add(h.id)
    this.drop(h.id)
  }

  private drop(id: BodyId): void {
    this.ids.delete(id)
    this.standIns.delete(id)
    this.ownerOf.delete(id)
    this.partOf.delete(id)
    this.world.removeBody(id)
  }

  private wakeAround(s: StaticSolid): void {
    const r = Math.hypot(s.half[0], s.half[1], s.half[2]) + WAKE_MARGIN
    this.world.wakeInBox([s.center[0] - r, s.center[1] - r, s.center[2] - r], [s.center[0] + r, s.center[1] + r, s.center[2] + r])
  }
}
