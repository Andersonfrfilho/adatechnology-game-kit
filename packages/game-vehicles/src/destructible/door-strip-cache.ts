/**
 * The strips along the side a door takes with it, cut ahead of time with its skin (`door-strip-kind.ts`): which meshes the car hands to the job when
 * it makes it (`gatherDoorStrips`), and, when a door comes off, the strip as the job cut it in place of the cut in the frame (`DoorStrips.take`). A
 * strip is taken from here only when its geometry is the one the job read, unchanged, in the job's frame at the same door edges; otherwise it is cut
 * in the frame as before (`cutStripCached`).
 */
import type { BufferGeometry, Matrix4, Mesh } from '../three-types'
import type { BuildContext, KitShared, Three } from '../types'
import { cutStripOverDoor } from './door-open'
import type { StripCutParams } from './door-open'
import type { DoorSkinSpec } from './door-skin-cache'
import type { DoorSkinMesh } from './door-skin-kind'
import type { DoorStripCut, DoorStripJob, DoorStripMesh } from './door-strip-kind'

/** The door's edges along the car are this far inside its zone (`cutStripsAcross`, `fitToDoor`). */
const DOOR_EDGE_IN = 0.03
/** A strip cut across the opening (`cutStripsAcross`): thin across the car, low, over the door this much, standing over the sill, at most this far over its top. */
const STRIP_THIN = 0.13
const STRIP_TALL = 0.22
const STRIP_OVER = 0.05
const STRIP_SILL = 0.25
/** The top of the door's window is not known here: a strip up to this over the zone's top may be one along the window line. */
const STRIP_ABOVE = 0.8
/** A part that goes with the door and is cut at its edges (`fitToDoor`): its middle in the zone (this much wider for a door card), no bigger than this,
 *  reaching past an edge by more than the slack and over the door at least this much. */
const PART_MARGIN = 0.03
const PART_SIZE = 1.4
const PART_SLACK = 0.01
const PART_OVER = 0.03
/** A mesh of more vertices than this is the body, not a strip (`DOOR_STRIP_VERTICES`). */
const STRIP_VERTICES = 60000
/** A strip's frame may differ from the job's by this much, per matrix element (`door-skin-cache.ts`'s `FRAME_TOLERANCE`). */
const FRAME_TOLERANCE = 1e-6
/** The attributes the cut keeps, in its order (`cutGeometry`). */
const CUT_ATTRIBUTES = ['position', 'color', 'uv'] as const

/** A strip the job cut at one door's edges, as the car had it then. */
export type DoorStripRecord = { mesh: Mesh; geometry: BufferGeometry; versions: number[]; rel: Float64Array; x0: number; x1: number; names: string[]; sizes: number[] }

/** The body a door's skin left of a mesh unchanged since the job (`DoorSkinCache.take`): the strip the job cut over it is that geometry, as it was then. */
export type SkinnedBody = (mesh: Mesh) => { readonly geometry: BufferGeometry; readonly versions: readonly number[] } | undefined

/** What the car's visuals give the gathering of the strips. */
export type DoorStripHost = { readonly THREE: Three; readonly c: BuildContext; readonly I: KitShared }

function versionsOf(geometry: BufferGeometry): number[] {
  return CUT_ATTRIBUTES.map((name) => (geometry.attributes[name] as { version?: number } | undefined)?.version ?? -1)
}

/** The strip's attributes as the cut reads them, copied (the coordinator hands them to the worker), or null when the cut could not read one. */
function stripOf(geometry: BufferGeometry, rel: Float64Array): DoorStripMesh | null {
  const names = CUT_ATTRIBUTES.filter((name) => !!geometry.attributes[name])
  if (names[0] !== 'position') return null
  const arrays: Float32Array[] = []
  const sizes: number[] = []
  for (const name of names) {
    const a = geometry.attributes[name] as unknown as { isInterleavedBufferAttribute?: boolean; itemSize: number; array: ArrayLike<number> }
    if (a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array) || (name === 'position' && a.itemSize !== 3)) return null
    arrays.push(a.array.slice())
    sizes.push(a.itemSize)
  }
  const corners = geometry.index ? geometry.index.count : geometry.attributes.position!.count
  if (corners % 3 !== 0 || geometry.attributes.position!.count > STRIP_VERTICES) return null
  return { names, sizes, arrays, index: geometry.index ? Uint32Array.from(geometry.index.array as ArrayLike<number>) : null, rel }
}

/**
 * The meshes each door may cut as a strip when it comes off (`cutStripsAcross`, `fitToDoor`): on the vehicle, shown, not glass, a mark or the cabin, on the
 * door's side, thin across the car and lying over the door. A sheet the door's skin cuts too (`cutBy`: its index among the skin job's meshes; a mesh that
 * goes whole with the door is not there) is read from the skin's job, and cut as the skin leaves it. More than the frame cuts: a strip the door does not
 * cut costs the cache its arrays, never a wrong cut.
 */
export function gatherDoorStrips(host: DoorStripHost, specs: readonly DoorSkinSpec[], inv: Matrix4, cutBy: (spec: DoorSkinSpec) => ReadonlyMap<Mesh, { readonly mesh: number; readonly whole: boolean; readonly job: DoorSkinMesh }>): { job: DoorStripJob; records: DoorStripRecord[] } {
  const { THREE, c, I } = host
  const meshes: DoorStripMesh[] = []
  const index = new Map<Mesh, number>()
  const cuts: { mesh: number; skin: boolean; door: number; x0: number; x1: number }[] = []
  const records: DoorStripRecord[] = []
  const size = new THREE.Vector3()
  const mid = new THREE.Vector3()
  const deform = new Set<unknown>(c.deform ?? [])
  specs.forEach((spec, door) => {
    if (spec.lid) return
    const B = spec.zone.box
    const x0 = B.x0 + DOOR_EDGE_IN
    const x1 = B.x1 - DOOR_EDGE_IN
    const own = cutBy(spec)
    for (const child of c.vehicle.children) {
      const o = child as Mesh
      const target = own.get(o)
      if (!o.isMesh || !o.visible || target?.whole || o.userData.glass || o.userData.decal || o.userData.cabin || !o.geometry?.attributes.position) continue
      const box = I.localBox(c, o, inv)
      if (box.isEmpty()) continue
      box.getSize(size)
      box.getCenter(mid)
      const over = Math.min(box.max.x, x1) - Math.max(box.min.x, x0)
      const across = Math.sign(mid.z) === Math.sign(spec.zone.side) && size.z <= STRIP_THIN && size.y <= STRIP_TALL && over >= STRIP_OVER && mid.y >= B.y0 + STRIP_SILL && mid.y <= B.y1 + STRIP_ABOVE
      const inZone = mid.x > B.x0 - PART_MARGIN && mid.x < B.x1 + PART_MARGIN && mid.y > B.y0 && mid.y < B.y1 && mid.z > B.z0 - PART_MARGIN && mid.z < B.z1 + PART_MARGIN
      const part = !deform.has(o) && inZone && Math.max(size.x, size.y, size.z) <= PART_SIZE && (box.min.x < x0 - PART_SLACK || box.max.x > x1 + PART_SLACK) && over >= PART_OVER
      if (!across && !part) continue
      if (target) {
        if (o.geometry.attributes.position!.count > STRIP_VERTICES) continue
        cuts.push({ mesh: target.mesh, skin: true, door, x0, x1 })
        records.push({ mesh: o, geometry: o.geometry, versions: versionsOf(o.geometry), rel: target.job.rel, x0, x1, names: [...target.job.names], sizes: [...target.job.sizes] })
        continue
      }
      let at = index.get(o)
      if (at === undefined) {
        const strip = stripOf(o.geometry, Float64Array.from(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).elements))
        if (!strip) continue
        at = meshes.length
        index.set(o, at)
        meshes.push(strip)
      }
      const strip = meshes[at]!
      cuts.push({ mesh: at, skin: false, door, x0, x1 })
      records.push({ mesh: o, geometry: o.geometry, versions: versionsOf(o.geometry), rel: strip.rel, x0, x1, names: [...strip.names], sizes: [...strip.sizes] })
    }
  })
  return { job: { meshes, cuts }, records }
}

/** The strips the job cut, until their door comes off or the job is made again. */
export class DoorStrips {
  constructor(
    private readonly records: DoorStripRecord[],
    private readonly cuts: DoorStripCut[],
  ) {}

  /** The meshes the job read: a change on one makes the job again. */
  meshes(): Mesh[] {
    return this.records.map((r) => r.mesh)
  }

  /** The bytes of the cut strips still held. */
  bytes(): number {
    let n = 0
    for (const cut of this.cuts) for (const a of [...cut.over, ...(cut.rest ?? [])]) n += a.byteLength
    return n
  }

  /**
   * The part of a strip over the door, as `cutStripOverDoor` answers it, with the strip left on the body as it would leave it, or null when the job did not
   * cut this strip at these edges as it stands now.
   */
  take(THREE: Three, params: StripCutParams, skinned: SkinnedBody): Mesh | null {
    const strip = params.strip as Mesh
    const at = this.records.findIndex((r) => r.mesh === strip && r.x0 === params.x0 && r.x1 === params.x1)
    const r = this.records[at]
    const cut = this.cuts[at]
    if (!r || !cut) return null
    // a strip the skin reached is the body its cut left, untouched since; any other is the geometry the job read, untouched since (a blast dents a strip
    // or moves it with the body before it tears the door: then it is cut in the frame)
    const was = cut.skinned ? skinned(strip) : r
    if (!was || strip.geometry !== was.geometry) return null
    const versions = versionsOf(strip.geometry)
    if (versions.some((v, i) => v !== was.versions[i])) return null
    const names = CUT_ATTRIBUTES.filter((name) => !!strip.geometry.attributes[name])
    if (names.length !== r.names.length || names.some((name, i) => name !== r.names[i])) return null
    const rel = (params.toVehicle as Matrix4).elements
    if (rel.some((e, k) => Math.abs(e - r.rel[k]!) > FRAME_TOLERANCE)) return null
    this.records.splice(at, 1)
    this.cuts.splice(at, 1)
    // the part over the door: what `cutMesh` makes, its attributes then the normals of `crease`
    const piece = new THREE.BufferGeometry()
    r.names.forEach((name, a) => piece.setAttribute(name, new THREE.BufferAttribute(cut.over[a]!, r.sizes[a]!)))
    piece.setAttribute('normal', new THREE.BufferAttribute(cut.over[r.names.length]!, 3))
    piece.userData.crease = true
    const over = new THREE.Mesh(piece, strip.material)
    // what stays on the body: the parts before and after the door joined (`joinTriangles`), nothing when the door took all of it
    const rest = new THREE.BufferGeometry()
    if (cut.rest) {
      ;[...r.names, 'normal'].forEach((name, a) => rest.setAttribute(name, new THREE.Float32BufferAttribute(cut.rest![a]!, a < r.sizes.length ? r.sizes[a]! : 3)))
      rest.computeBoundingBox()
      rest.computeBoundingSphere()
    }
    strip.geometry.dispose()
    strip.geometry = rest
    return over
  }
}

/** `cutStripOverDoor`, with the strip the workers cut ahead of time when the cache holds it as the strip stands. */
export function cutStripCached(kit: unknown, cache: { strip(params: StripCutParams): unknown } | null, params: StripCutParams): unknown {
  return cache?.strip(params) ?? cutStripOverDoor(kit, params)
}
