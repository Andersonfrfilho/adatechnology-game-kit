import type * as THREE_NS from 'three'
import type { Dent, Vec3 } from '@adatechnology/game-destruction'
import { markPositionsWritten, rangesWrittenSince } from '@adatechnology/game-shapes-three'
import { BEND_SMOOTH_RADIUS, bendPositions } from './bend'
import { heatColor } from './heat'
import { MeshRayProbe } from './mesh-ray-probe'
import type { Decal, HostVis, MeshVis, PartVis } from './internal'
import { clamp, createRng, lerp } from './math'
import { shellDisplacementAt, type ShellSnapshot } from './skin-dent'
import { HOLE_MIN_MARK, holeMarkGeometry, holeMarkMaterial, type MarkLook } from '@adatechnology/game-vehicles'
import { isFlatLayer } from './flat-layer'
import { builtSolidsOf, takenOverSolidsOf } from './built-solids'
import { pushFittedBoxes } from './fitted-boxes'
import { stairCrackPath, stairCrackStrip } from './stair-crack'
import { raggedHoleGeometry, sameTear, tearDecal, type TearLook } from './cloth-tear'
import { CRATER_VARIANTS, craterFan, craterOutline, craterPose } from './crater-look'
import { DEFERRED_QUEUE_ID, WARM_UP_PROBES_KEY } from '@adatechnology/game-contracts'
import type { DeferredQueue, WorkerCoordinator } from '@adatechnology/game-contracts'
import { shapesTubeKind } from '@adatechnology/game-shapes/worker-kinds'
import { tubeNearReader } from '@adatechnology/game-shapes'
import type { TubeNearReader } from '@adatechnology/game-shapes'
import { tubeGeometry, tubeGeometryOf, tubeOf, type TubeArrays, type TubeCrater, type TubeData, type TubeHole } from '@adatechnology/game-shapes-three'
import { buildTube, swapGeometry, takeTube, tubeDataOf } from './tube-hole'
import { TubeMask, TubeMaskKit, tubeMaskProbes, type MaskCrater, type MaskLook } from './tube-mask'

/**
 * The tube of a mesh in the workers, one at a time: what it was asked as (the mesh's `pendingTube` then), how to drop it, the updates since the oldest crater it holds not
 * drawn yet was asked, the updates since the first ask that came after it and waits for its answer (`queued`, -1 with none: only the latest ask is sent then, the mesh's
 * `pendingTube`), its arrays once they are back, and whether it is past its kind's `latencyFrames` and waits for its turn in `Visuals.tubeQueue` (`due`).
 */
interface TubeJobState {
  readonly tube: TubeData
  /**
   * The latest tube asked of the mesh at the end of a batch (`sendTubes`): `tube`, or one asked since that waits for its answer. What the mesh draws between batches with no
   * worker, so what reads the drawing as it is (`traceMeshes` not `held`) reads it, not the gaps the running batch added since (`pendingTube`).
   */
  latest: TubeData
  readonly abort: AbortController
  waited: number
  queued: number
  arrays: TubeArrays | null
  failed: boolean
  due: boolean
}

type Mesh = THREE_NS.Mesh

const POS_ATTR = 'position'

/**
 * How many meshes keep the reader of their tube asked (`Visuals.tubeReaderOf`): the ones read last. A reader holds what it read of a pole's broken stretch (2 to 28 MB
 * measured on a pole shot all over, PR #967), so a street shot pole after pole would hold hundreds of MB; a burst reads one pole at a time and a spray across a few, so
 * four keep every reader a burst reads again and its inheritance from ask to ask, and a pole left for longer starts over from its gaps when shot again.
 */
const TUBE_READERS = 4

function positionAttr(geo: THREE_NS.BufferGeometry): THREE_NS.BufferAttribute | null {
  const a = geo.getAttribute(POS_ATTR) as THREE_NS.BufferAttribute | THREE_NS.InterleavedBufferAttribute | undefined
  return a && !(a as THREE_NS.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE_NS.BufferAttribute) : null
}

function materialsOf(m: THREE_NS.Material | THREE_NS.Material[]): THREE_NS.Material[] {
  return Array.isArray(m) ? m : [m]
}

function colorOf(m: THREE_NS.Material): THREE_NS.Color | null {
  const c = (m as THREE_NS.MeshStandardMaterial).color
  return c && (c as THREE_NS.Color).isColor ? c : null
}

/**
 * Marks one mesh keeps before its oldest goes (a hole and its crater are two): the marks stay while the object exists (`docs/criterios-fisica-objetos.md`, 18), so a post
 * that takes a hundred rounds keeps them all; the renderer's cap over every mesh (`decalCap`) still bounds the scene.
 */
export const MESH_DECAL_CAP = 240

/** Shared resources for decals (one geometry, a few materials) created lazily and disposed together. */
export class DecalKit {
  private disc: THREE_NS.CircleGeometry | null = null
  private discMat: THREE_NS.MeshBasicMaterial | null = null
  private lineMats = new Map<number, THREE_NS.LineBasicMaterial>()
  private patchMats = new Map<number, THREE_NS.MeshBasicMaterial>()
  private tearMat: THREE_NS.MeshBasicMaterial | null = null
  private readonly craters: Array<THREE_NS.BufferGeometry | undefined> = []
  constructor(private readonly THREE: typeof THREE_NS) {}

  discGeometry(): THREE_NS.CircleGeometry {
    return (this.disc ??= new this.THREE.CircleGeometry(1, 14))
  }

  /** The ragged outline `variant` of a crater (`crater-look.ts`), made once and shared by every crater drawn with it. */
  craterGeometry(variant: number): THREE_NS.BufferGeometry {
    const k = ((variant % CRATER_VARIANTS) + CRATER_VARIANTS) % CRATER_VARIANTS
    let geometry = this.craters[k]
    if (!geometry) {
      const fan = craterFan(craterOutline(k))
      geometry = new this.THREE.BufferGeometry()
      geometry.setAttribute('position', new this.THREE.Float32BufferAttribute(fan.positions, 3))
      geometry.setIndex(fan.indices)
      geometry.computeBoundingSphere()
      this.craters[k] = geometry
    }
    return geometry
  }

  discMaterial(): THREE_NS.MeshBasicMaterial {
    return (this.discMat ??= new this.THREE.MeshBasicMaterial({
      color: 0x050505,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: this.THREE.DoubleSide,
      // flat disc: three would draw transparent + DoubleSide twice and rebuild the program on every draw
      forceSinglePass: true,
    }))
  }

  /** Opaque patch in the colour of what shows under a spalled coat. */
  patchMaterial(color: number): THREE_NS.MeshBasicMaterial {
    let m = this.patchMats.get(color)
    if (!m) {
      m = new this.THREE.MeshBasicMaterial({ color, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
      this.patchMats.set(color, m)
    }
    return m
  }

  tearMaterial(): THREE_NS.MeshBasicMaterial {
    return (this.tearMat ??= new this.THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
  }

  lineMaterial(color: number): THREE_NS.LineBasicMaterial {
    let m = this.lineMats.get(color)
    if (!m) {
      m = new this.THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false })
      this.lineMats.set(color, m)
    }
    return m
  }

  dispose(): void {
    this.disc?.dispose()
    this.discMat?.dispose()
    for (const m of this.lineMats.values()) m.dispose()
    for (const m of this.patchMats.values()) m.dispose()
    this.patchMats.clear()
    this.tearMat?.dispose()
    this.tearMat = null
    for (const geometry of this.craters) geometry?.dispose()
    this.craters.length = 0
    this.disc = null
    this.discMat = null
    this.lineMats.clear()
  }
}

const tmpV = (THREE: typeof THREE_NS) => new THREE.Vector3()

/**
 * The positions a host drew a range with before it took the range out of the merged mesh to draw it another way (the house renderer collapses the range of a
 * wall it draws with holes, `userData.collapsedRanges`, and keeps the first positions in `userData.plainPositions`): a part that leaves the mesh takes those,
 * or it would leave as a collapsed, invisible range that still carries its decals and is still shot at.
 */
export function plainPositions(mesh: THREE_NS.Mesh, v0: number, v1: number): Float32Array | null {
  const { collapsedRanges, plainPositions: plain } = mesh.userData as { collapsedRanges?: ReadonlyArray<readonly [number, number]>; plainPositions?: Float32Array }
  if (!plain || !collapsedRanges?.some(([a, b]) => a < v1 && b > v0)) return null
  return plain
}

/** A whole mesh that leaves with its part draws again the ranges its host collapsed (`plainPositions`): it is the part now, and the part is still there. */
export function showCollapsedRanges(mesh: THREE_NS.Mesh): void {
  const data = mesh.userData as { collapsedRanges?: Array<[number, number]>; plainPositions?: Float32Array }
  const plain = data.plainPositions
  const position = mesh.geometry?.getAttribute(POS_ATTR) as THREE_NS.BufferAttribute | undefined
  if (!plain || !data.collapsedRanges?.length || !position) return
  const array = position.array as Float32Array
  for (const [v0, v1] of data.collapsedRanges) array.set(plain.subarray(v0 * 3, v1 * 3), v0 * 3)
  for (const [v0, v1] of data.collapsedRanges) markPositionsWritten(mesh, v0, v1)
  data.collapsedRanges = []
  mesh.geometry.computeBoundingBox()
  mesh.geometry.computeBoundingSphere()
}

/** Mesh-level visual changes: copy-on-write geometry and materials, dents, decals, char, glow, melt, hiding, restoring. */
/** A dent reaches at least this many vertices of a mesh: fewer and the mesh cannot show its curve (it would be invisible or a sharp spike). */
const MIN_DENT_VERTICES = 10
/** The reach of a dent that had to widen is this many times the distance to the farthest of those vertices, so they all get a falloff above zero. */
const WIDEN_MARGIN = 1.1
/**
 * A dent widens to at most this many times its own radius: enough to push the nearest ring of a coarse can visibly in (61 mm off a 12 mm dent, `NEAREST_MARGIN`), never the far corners of a
 * cabinet's side drawn as one box, which keeps its shape while the mark shows the blow. Widened to those corners, the 27 mm dish of a 9 mm round sank the whole
 * side of a washing machine, 32 cm from the hole.
 */
const MAX_WIDEN = 8
/** A skin follows its shell this share of the way in: the two meshes triangulate the dent differently, and a skin left a bit outside never lets the shell through. */
const SKIN_FOLLOW = 0.85
/** And stays this many metres outside, so the thin gap of a label (a millimetre) survives the two meshes triangulating the rim differently. */
const SKIN_SLACK = 0.0005
/** Extra slack per metre a skin lies above its shell: skins stacked on one another (a label and its band) keep their order while the dent bends them. */
const SKIN_LAYER_SLACK = 4
/** And at least this many times the distance to the nearest vertex, so even the nearest one is pushed visibly. */
const NEAREST_MARGIN = 1.5
/**
 * The first positions of a merged mesh: `userData._p0` when another drawing keeps them there (the house renderer, which collapses the ranges of what it
 * draws itself, `userData.collapsedRanges`), else those of the geometry it was bound with.
 */
const basePositions = (host: { mesh: Mesh; origGeometry: THREE_NS.BufferGeometry }): Float32Array | null => {
  const p0 = host.mesh.userData._p0 as Float32Array | undefined
  if (p0) return p0
  const op = positionAttr(host.origGeometry)
  return op ? (op.array as unknown as Float32Array) : null
}

/** Collapses in `arr` the ranges another drawing hides on the mesh (`userData.collapsedRanges`, each to its first vertex). */
const collapseForeign = (mesh: Mesh, arr: Float32Array): void => {
  for (const [v0, v1] of (mesh.userData.collapsedRanges as Array<[number, number]> | undefined) ?? []) {
    for (let k = v0 + 1; k < v1; k++) {
      arr[k * 3] = arr[v0 * 3]!
      arr[k * 3 + 1] = arr[v0 * 3 + 1]!
      arr[k * 3 + 2] = arr[v0 * 3 + 2]!
    }
  }
}

/** Whether two position arrays hold the same vertices in the range. */
const sameRange = (a: ArrayLike<number>, b: ArrayLike<number>, range: readonly [number, number]): boolean => {
  for (let i = range[0] * 3; i < range[1] * 3; i++) if (a[i] !== b[i]) return false
  return true
}

/** Metres along its normal a mark looks for the drawn face under it (`onFace`). */
const DECAL_SNAP = 0.03
/** The edge kept to the ball a mark's tube was read in (`Visuals.markRead`), metres: a ray that comes this near its end reads for itself. */
const READ_EDGE = 1e-6
/** How far (metres) the face under a mark's middle may move when its tube is drawn anew and the mark still lie on it (`dropLooseMarks`): a millimetre, the float of the drawing. */
const LOOSE_MARK_REACH = 0.001
/**
 * Metres the outline of a mark laid over a curved face (`conformed`) and its rings may stand off the true round and the true face between two vertices:
 * the sides and rings follow from it and the mark's size and the face's bend (`conformSteps`), so a big mark seen from close is as round as a small one.
 */
const CONFORM_CHORD = 0.0002
/** Fewest and most sides and rings of a mark laid over a curved face. */
const CONFORM_SIDES = [12, 64] as const
const CONFORM_RINGS = [3, 16] as const
/** Cells a side of the grid the face's triangles under a mark are sorted into, so each vertex of the mark is tried against the few over it. */
const CONFORM_GRID = 16
/** Metres a vertex of a mark may stand off the face before the mark is laid over it, not drawn flat. */
const CONFORM_FLAT = 0.0005
/** Below this cosine between two corner normals of a face (8°) the face is drawn curved. */
const CURVED_FACE_DOT = 0.99
/** Shares of its way out from the middle a vertex past the face's silhouette is tried at, in turn, until it lies on the face. */
const CONFORM_PULL_IN = [1, 0.75, 0.5, 0.25, 0] as const

/**
 * Sides and rings of a mark `radius` metres across laid over a face that bends `bend` radians a metre: enough sides for its outline to stand within
 * `CONFORM_CHORD` of a true round, and rings close enough for the face between two of them to stand within it of the mark (a ring step `d` over a bend `k`
 * leaves `d² k / 8`).
 */
export function conformSteps(radius: number, bend: number): { sides: number; rings: number } {
  const clamp = (n: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, Math.ceil(n)))
  const sides = radius > CONFORM_CHORD ? Math.PI / Math.acos(1 - CONFORM_CHORD / radius) : 0
  const ring = bend > 0 ? Math.sqrt((8 * CONFORM_CHORD) / bend) : Infinity
  return { sides: clamp(sides, CONFORM_SIDES), rings: clamp(radius / ring, CONFORM_RINGS) }
}
/**
 * Draw order of a gap's shadow: after its rim (`addSpall`, 1) and before the cracks (2). The marks write no depth, so which of two patches in the same place shows
 * is their draw order alone; with one order for both, three breaks the tie by material id and the rim of a crater could cover its hollow.
 */
const GAP_SHADOW_ORDER = 1.5
/** Points round the rim of a flat patch looked for on the face (`keepOnFace`), and the shares of its size it is drawn in to, in turn, when one is not. */
const RIM_PROBES = 8
const RIM_SHARES = [0.8, 0.6, 0.4] as const
/** Where `reseatMarks` looks under a mark: its middle, then this far (metres) off it each way across its face, in its own axes (x y pairs). */
const RESEAT_PROBES = [0, 0, 1, 0, -1, 0, 0, 1, 0, -1] as const
const RESEAT_PROBE_OFF = 0.004
/** Metres a stair-step crack sits off the face, and how narrow its far end is (share of its width). */
const STAIR_CRACK_LIFT = 0.002
const STAIR_CRACK_TAPER = 0.35

/** A round's mark on sheet metal: what it looks like (`bulletHoleShape` of the kit), the material it is drawn for and the round's path. */
export interface BulletMark {
  readonly look: MarkLook
  readonly material: string
  readonly along?: THREE_NS.Vector3
}

export class Visuals {
  readonly kit: DecalKit
  private readonly a: THREE_NS.Vector3
  private readonly b: THREE_NS.Vector3
  private readonly m4: THREE_NS.Matrix4
  private readonly q: THREE_NS.Quaternion
  private readonly meshRays: MeshRayProbe
  private readonly ray: THREE_NS.Raycaster
  /** The temporaries of `conformed`, made once. */
  private readonly conform: { toWorld: THREE_NS.Matrix4; fromWorld: THREE_NS.Matrix4; normal: THREE_NS.Vector3; centre: THREE_NS.Vector3; at: THREE_NS.Vector3; vertex: THREE_NS.Vector3; laid: THREE_NS.Vector3; a: THREE_NS.Vector3; b: THREE_NS.Vector3; c: THREE_NS.Vector3; hit: THREE_NS.Vector3 }
  private readonly box: THREE_NS.Box3
  private readonly t: THREE_NS.Vector3
  private readonly lbox: THREE_NS.Box3
  /** Scratch of `fittedBoxes` for a built solid: its turn, its scale (one) and its matrix in the world. */
  private readonly solidQ: THREE_NS.Quaternion
  private readonly solidS: THREE_NS.Vector3
  private readonly solidM: THREE_NS.Matrix4
  /** Scratch of `shapeCrater`: the turn of a crater about its normal, and that normal (+z of a mark). */
  private readonly craterTurn: THREE_NS.Quaternion
  private readonly zAxis: THREE_NS.Vector3
  /** Scratch of `reseatMarks`: the way in through a mark. */
  private readonly inward: THREE_NS.Vector3
  /** Scratch of `onFaceHit`, once per ray: the way in and out of the face, the ray's far end, a face's normal, the hits and the answer. */
  private readonly faceN: THREE_NS.Vector3
  private readonly faceFrom: THREE_NS.Vector3
  private readonly faceTo: THREE_NS.Vector3
  private readonly faceTri: THREE_NS.Vector3
  private readonly faceHits: THREE_NS.Intersection[] = []
  private readonly faceAnswer: { point: THREE_NS.Vector3; hit: THREE_NS.Intersection | null; drawn: boolean }
  /**
   * The tube a mark is laid on, read once for the rest of its rays (`conformed` reads it): the mesh, the tube asked and the mesh's place it was read as, and the ball of the world,
   * `readCentre` and `reach`, whose triangles the stand-in holds (`askedAround`). A ray (`decalPose`, `keepOnFace`) or a read (`conformed`) that stays in that ball meets the
   * triangles it would have read for itself, so the marks of one round (its spall, its shadow, its hole) read the tube once while the gaps asked stay the same; one that goes
   * out of the ball, or of the tube as asked, reads on its own. Held to the end of the batch of events, or of the mark outside one (`batchRebuilds`).
   */
  private markRead: { readonly mesh: Mesh; readonly tube: object; readonly matrix: THREE_NS.Matrix4; readonly reach: number } | null = null
  private readonly readCentre: THREE_NS.Vector3
  /** The parts that hold marks on each mesh, for `reseatMarks` (a merged house mesh holds the marks of many). */
  private readonly marked = new WeakMap<Mesh, MeshVis[]>()
  /** Total live decals across meshes (kept in sync by add/remove). */
  decalCount = 0
  /** What the tubes' damage masks share (`TubeMask`): made at the first round on a tube, freed with the renderer. */
  private maskKit: TubeMaskKit | null = null
  /** The warm-up sources this put on the tube meshes it bound (`userData[WARM_UP_PROBES_KEY]`), taken off when they are unbound (`unbindMesh`). */
  private readonly maskProbes = new WeakSet<object>()
  /** Scratch of `traceMeshes` for the masks: the world to a mesh's frame, and a hit's point in it. */
  private readonly maskInverse: THREE_NS.Matrix4
  private readonly maskPoint: THREE_NS.Vector3

  constructor(
    private readonly THREE: typeof THREE_NS,
    private readonly lowQuality: boolean,
    private readonly decalCap: number,
  ) {
    this.kit = new DecalKit(THREE)
    this.maskInverse = new THREE.Matrix4()
    this.maskPoint = new THREE.Vector3()
    this.a = tmpV(THREE)
    this.b = tmpV(THREE)
    this.m4 = new THREE.Matrix4()
    this.q = new THREE.Quaternion()
    this.meshRays = new MeshRayProbe(THREE)
    this.ray = new THREE.Raycaster()
    const v = (): THREE_NS.Vector3 => new THREE.Vector3()
    this.conform = { toWorld: new THREE.Matrix4(), fromWorld: new THREE.Matrix4(), normal: v(), centre: v(), at: v(), vertex: v(), laid: v(), a: v(), b: v(), c: v(), hit: v() }
    // batched meshes leave the camera layer (createStaticBatcher), not the world: rays still find them
    this.ray.layers.enableAll()
    this.box = new THREE.Box3()
    this.t = tmpV(THREE)
    this.lbox = new THREE.Box3()
    this.solidQ = new THREE.Quaternion()
    this.solidS = new THREE.Vector3(1, 1, 1)
    this.solidM = new THREE.Matrix4()
    this.craterTurn = new THREE.Quaternion()
    this.zAxis = new THREE.Vector3(0, 0, 1)
    this.inward = new THREE.Vector3()
    this.faceN = v()
    this.faceFrom = v()
    this.faceTo = v()
    this.faceTri = v()
    this.readCentre = v()
    this.faceAnswer = { point: v(), hit: null, drawn: true }
  }

  /**
   * @param range vertex range `[v0, v1)` of a merged mesh this part is drawn by (see `MeshRange`); `hosts` caches the shared state per mesh for one `bind`.
   */
  makeMeshVis(mesh: Mesh, home: string, range?: [number, number], hosts?: Map<Mesh, HostVis>): MeshVis {
    let host: HostVis | null = null
    if (range) {
      host = hosts?.get(mesh) ?? null
      if (!host) {
        const attribute = positionAttr(mesh.geometry)
        host = { mesh, origGeometry: mesh.geometry, origMaterial: mesh.material, ownGeo: false, work: null, ownMat: false, sharers: [], seen: { attribute, version: attribute?.version ?? 0 }, collapsedSeen: [] }
        hosts?.set(mesh, host)
      }
    }
    const mv: MeshVis = {
      mesh,
      home,
      origGeometry: mesh.geometry,
      origMaterial: mesh.material,
      origVisible: mesh.visible,
      origParent: mesh.parent,
      origPosition: mesh.position.clone(),
      origQuaternion: mesh.quaternion.clone(),
      origScale: mesh.scale.clone(),
      ownMat: false,
      ownGeo: false,
      work: null,
      baseColors: null,
      decals: [],
      meltApplied: 0,
      bottomY: 0,
      moved: false,
      host,
      range: range ? [range[0], range[1]] : null,
      merged: host && range ? { host, range: [range[0], range[1]] } : null,
      loose: false,
      collapsed: false,
      hidden: false,
      touched: false,
      shapeVersion: 0,
      charK: 0,
      charHex: 0,
      glowHex: 0,
      glowK: 0,
    }
    host?.sharers.push(mv)
    // a tube of its own draws rounds on a mask (`markTube`): its programs are linked at load with the scene, not at the first round (game-contracts `WARM_UP_PROBES_KEY`)
    if (!range && tubeOf(mesh.geometry) && !Array.isArray(mesh.material) && mesh.userData[WARM_UP_PROBES_KEY] === undefined) {
      const base = mesh.material
      const source = tubeMaskProbes(this.THREE, mesh, () => base)
      this.maskProbes.add(source)
      mesh.userData[WARM_UP_PROBES_KEY] = source
    }
    return mv
  }

  /** The mesh leaves the renderer: the warm-up source it was given goes with it. */
  unbindMesh(mv: MeshVis): void {
    const source = mv.mesh.userData[WARM_UP_PROBES_KEY] as object | undefined
    if (source && this.maskProbes.has(source)) delete mv.mesh.userData[WARM_UP_PROBES_KEY]
  }

  /**
   * A crater (or a coat off) on the tube `mv` draws, drawn on its damage mask (`TubeMask`): the material cloned and given the mask at the first one, the texture
   * stamped and uploaded, nothing of the tube read nor built. Answers whether the wall is open in its middle now.
   */
  markTube(mv: MeshVis, crater: MaskCrater, look: MaskLook): boolean {
    let mask = mv.tubeMask
    if (!mask) {
      const tube = tubeDataOf(mv)
      if (!tube || Array.isArray(mv.mesh.material)) return false
      this.ownMaterial(mv)
      this.maskKit ??= new TubeMaskKit(this.THREE)
      mask = new TubeMask(this.THREE, mv.mesh, tube, look, this.maskKit)
      mv.tubeMask = mask
    }
    return mask.add(crater)
  }

  /** The craters of the rounds on `mv`'s mask that lie in the blocks `holes` opened, for the tube built with them (`holeTubeMesh`'s `roundsIn`). */
  roundsIn(mv: MeshVis, holes: readonly TubeHole[], tube: TubeData): readonly TubeCrater[] {
    return mv.tubeMask?.roundsIn(holes, tube) ?? []
  }

  /** The mask of `mv` freed (its texture, its shadow materials, its rings): the mesh restored or discarded (CLAUDE.md §8). */
  private forgetMask(mv: MeshVis): void {
    const mask = mv.tubeMask
    if (!mask) return
    delete mv.tubeMask
    mask.dispose()
  }

  vertexCount(mv: MeshVis): number {
    if (mv.range) return mv.range[1] - mv.range[0]
    return mv.mesh.geometry.getAttribute(POS_ATTR)?.count ?? 0
  }

  /**
   * Does another drawing hide some of the part's vertices on its mesh (`userData.collapsedRanges`: the breach of a house wall collapses the plain wall and
   * draws it again with its gaps)? Then the mesh no longer shows the part there.
   */
  drawnElsewhere(mv: MeshVis): boolean {
    const collapsed = mv.mesh.userData.collapsedRanges as ReadonlyArray<readonly [number, number]> | undefined
    if (!collapsed?.length) return false
    if (!mv.range) return true
    const [v0, v1] = mv.range
    return collapsed.some(([a, b]) => a < v1 && b > v0)
  }

  /** Is the part drawn? (A ranged part shares its mesh, so `mesh.visible` says nothing about it.) */
  shown(mv: MeshVis): boolean {
    return mv.host ? !mv.hidden : mv.mesh.visible
  }

  /** Box of the part's vertices in the space of its mesh (the whole geometry for a plain mesh). */
  localBox(mv: MeshVis, out: THREE_NS.Box3): THREE_NS.Box3 {
    out.makeEmpty()
    if (!mv.host || !mv.range) {
      const geo = this.shapeGeometryOf(mv)
      if (!geo.boundingBox) geo.computeBoundingBox()
      return geo.boundingBox ? out.copy(geo.boundingBox) : out
    }
    const arr = mv.host.work ?? (positionAttr(mv.mesh.geometry)?.array as unknown as ArrayLike<number> | undefined)
    if (!arr) return out
    for (let i = mv.range[0] * 3; i < mv.range[1] * 3; i += 3) out.expandByPoint(this.t.set(arr[i], arr[i + 1], arr[i + 2]))
    return out
  }

  /**
   * The current positions of the mesh the part is drawn by (its dented copy when it has one) and the vertex range of the part in them, with what says they are the same
   * as before without reading them: the same `source` with the same `version` (and the same `shapeVersion` of the part) is the same vertices. A part of a merged mesh
   * counts its writes in `shapeVersion` (its source is the host); a mesh of its own is its position attribute and its `version`, so **every write of the positions of a
   * mesh bound here must set `needsUpdate`** (three.js bumps `version` there; a write that does not is not drawn after the first upload either). A writer of a merged mesh
   * declares its range with `markPositionsWritten` (game-shapes-three), which flags it.
   */
  positionsOf(mv: MeshVis): {
    readonly array: ArrayLike<number>
    readonly from: number
    readonly to: number
    readonly source: object
    readonly version: number
    /** The ranges another drawing collapses on the mesh (each to its first vertex): drawn so (`rebuildHost`) but not in `work`, so they are applied to what is measured. */
    readonly collapsed?: ReadonlyArray<readonly [number, number]>
  } | null {
    if (mv.host) this.follow(mv.host)
    const attribute = positionAttr(mv.mesh.geometry)
    const work = mv.host?.work
    const array = work ?? (attribute?.array as unknown as ArrayLike<number> | undefined)
    if (!array) return null
    const source: object = mv.host ?? (attribute as THREE_NS.BufferAttribute)
    const from = mv.range ? mv.range[0] : 0
    const to = mv.range ? mv.range[1] : array.length / 3
    const collapsed = work ? (mv.mesh.userData.collapsedRanges as ReadonlyArray<readonly [number, number]> | undefined) : undefined
    return { array, from, to, source, version: mv.host ? 0 : (attribute as THREE_NS.BufferAttribute).version, ...(collapsed?.length ? { collapsed } : {}) }
  }

  /**
   * Counts on the sharers' `shapeVersion` what was written to the mesh's own positions since the last look, while the parts are measured by them (`work` is null): the
   * ranges the writes declared (`markPositionsWritten`), or every part when one did not.
   */
  private follow(host: HostVis): void {
    if (host.work) {
      this.followCollapsed(host)
      return
    }
    const attribute = positionAttr(host.mesh.geometry)
    const seen = host.seen
    if (seen.attribute === attribute && (!attribute || seen.version === attribute.version)) return
    const ranges = attribute && seen.attribute === attribute ? rangesWrittenSince(attribute, seen.version) : null
    for (const s of host.sharers) {
      if (s.host !== host || !s.range) continue
      const [a, b] = s.range
      if (!ranges || ranges.some(([v0, v1]) => v0 < b && v1 > a)) s.shapeVersion++
    }
    host.seen = { attribute, version: attribute?.version ?? 0 }
  }

  /**
   * Once the mesh's positions are copied (`work`), what another drawing collapses is applied when measuring (`positionsOf`): a range it collapsed or drew again since the
   * last look counts on the sharers drawn there. The list is small (the walls of a house drawn with holes), so it is compared whole.
   */
  private followCollapsed(host: HostVis): void {
    const list = (host.mesh.userData.collapsedRanges as ReadonlyArray<readonly [number, number]> | undefined) ?? []
    const seen = host.collapsedSeen
    if (seen.length === list.length * 2 && list.every(([v0, v1], i) => seen[i * 2] === v0 && seen[i * 2 + 1] === v1)) return
    const now = list.flatMap(([v0, v1]) => [v0, v1])
    const changed: Array<readonly [number, number]> = []
    const has = (flat: readonly number[], v0: number, v1: number): boolean => {
      for (let i = 0; i < flat.length; i += 2) if (flat[i] === v0 && flat[i + 1] === v1) return true
      return false
    }
    for (let i = 0; i < now.length; i += 2) if (!has(seen, now[i]!, now[i + 1]!)) changed.push([now[i]!, now[i + 1]!])
    for (let i = 0; i < seen.length; i += 2) if (!has(now, seen[i]!, seen[i + 1]!)) changed.push([seen[i]!, seen[i + 1]!])
    for (const s of host.sharers) {
      if (s.host !== host || !s.range) continue
      const [a, b] = s.range
      if (changed.some(([v0, v1]) => v0 < b && v1 > a)) s.shapeVersion++
    }
    host.collapsedSeen = now
  }

  /** The part's positions changed where it is measured: it, and every part drawn by a range of the same mesh that overlaps its own, measures again (`drawnSolidsOf`). */
  private reshaped(mv: MeshVis): void {
    mv.shapeVersion++
    const host = mv.host
    const range = mv.range
    if (!host || !range) return
    for (const s of host.sharers) if (s !== mv && s.host === host && s.range && s.range[0] < range[1] && s.range[1] > range[0]) s.shapeVersion++
  }

  /** The part's vertices (a ranged part: its own range only) through `matrix` (from its mesh's space), appended to `out` as x y z. */
  rangePoints(mv: MeshVis, matrix: THREE_NS.Matrix4, out: number[]): void {
    const arr = mv.host?.work ?? (positionAttr(mv.mesh.geometry)?.array as unknown as ArrayLike<number> | undefined)
    if (!arr) return
    const from = mv.range ? mv.range[0] : 0
    const to = mv.range ? mv.range[1] : arr.length / 3
    for (let i = from * 3; i < to * 3; i += 3) {
      this.t.set(arr[i], arr[i + 1], arr[i + 2]).applyMatrix4(matrix)
      out.push(this.t.x, this.t.y, this.t.z)
    }
  }

  /** Box of the part in world space. */
  /** Appends the boxes that follow the mesh in the world (`pushFittedBoxes`) to `out`. */
  fittedBoxes(mv: MeshVis, out: number[]): void {
    const box = new this.THREE.Box3()
    mv.mesh.updateWorldMatrix(true, false)
    // a mesh that says what it was built from (spec 019) is the boxes of those solids, turned as drawn: an L of two walls is two boards, never the box of air between them;
    // a range another drawing took over (the breach of a house wall) is what that drawing says stands of it
    const range = mv.range ?? [0, mv.mesh.geometry.getAttribute(POS_ATTR)?.count ?? 0]
    const built = (this.drawnElsewhere(mv) ? takenOverSolidsOf(mv.mesh, range[0], range[1]) : null) ?? (mv.host ? null : builtSolidsOf(mv.mesh))
    if (built) {
      for (const solid of built) {
        box.min.set(-solid.half[0], -solid.half[1], -solid.half[2])
        box.max.set(solid.half[0], solid.half[1], solid.half[2])
        this.solidQ.set(solid.rotation[0], solid.rotation[1], solid.rotation[2], solid.rotation[3])
        this.solidM.compose(this.t.set(solid.center[0], solid.center[1], solid.center[2]), this.solidQ, this.solidS).premultiply(mv.mesh.matrixWorld)
        pushFittedBoxes(box, this.solidM, out)
      }
      return
    }
    if (mv.host) this.localBox(mv, box)
    else {
      const geometry = mv.mesh.geometry
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      if (geometry.boundingBox) box.copy(geometry.boundingBox)
      else box.makeEmpty()
    }
    if (box.isEmpty()) return
    pushFittedBoxes(box, mv.mesh.matrixWorld, out)
  }

  worldBox(mv: MeshVis, out: THREE_NS.Box3): THREE_NS.Box3 {
    // the mesh's own drawing, never what hangs on it (its decals, a wire fixed on the piece): those take no part in what the part is or meets
    if (!mv.host) {
      const geometry = this.shapeGeometryOf(mv)
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      mv.mesh.updateWorldMatrix(true, false)
      return out.copy(geometry.boundingBox!).applyMatrix4(mv.mesh.matrixWorld)
    }
    this.localBox(mv, out)
    mv.mesh.updateWorldMatrix(true, false)
    return out.isEmpty() ? out : out.applyMatrix4(mv.mesh.matrixWorld)
  }

  private readonly tints = new WeakMap<MeshVis, THREE_NS.Color | null>()

  /**
   * Average vertex colour of a mesh whose material uses `vertexColors` (computed once per mesh, from its original geometry), else null. Fragments
   * and debris of such a mesh multiply it by `material.color`; without it they come out white.
   */
  vertexTint(mv: MeshVis): THREE_NS.Color | null {
    if (this.tints.has(mv)) return this.tints.get(mv) ?? null
    let tint: THREE_NS.Color | null = null
    const used = materialsOf(mv.origMaterial).some((m) => (m as THREE_NS.MeshStandardMaterial).vertexColors === true)
    const attr = used ? (mv.origGeometry.getAttribute('color') as THREE_NS.BufferAttribute | undefined) : undefined
    if (attr && attr.count > 0 && attr.itemSize >= 3) {
      // a ranged part averages its own vertices only
      const from = mv.merged ? mv.merged.range[0] : 0
      const to = mv.merged ? Math.min(attr.count, mv.merged.range[1]) : attr.count
      let r = 0, g = 0, b = 0
      for (let i = from; i < to; i++) {
        r += attr.getX(i)
        g += attr.getY(i)
        b += attr.getZ(i)
      }
      const n = Math.max(1, to - from)
      tint = new this.THREE.Color(r / n, g / n, b / n)
    }
    this.tints.set(mv, tint)
    return tint
  }

  /** Colour of the original material (before any char) times the vertex tint, `0xRRGGBB`, or -1. */
  baseColorHex(mv: MeshVis): number {
    const c = mv.baseColors?.[0] ?? colorOf(materialsOf(mv.origMaterial)[0])
    if (!c) return -1
    const tint = this.vertexTint(mv)
    return tint ? c.clone().multiply(tint).getHex() : c.getHex()
  }

  /** Is the original material transparent? */
  isTransparent(mv: MeshVis): boolean {
    return materialsOf(mv.origMaterial).some((m) => m.transparent && m.opacity < 1)
  }

  ownMaterial(mv: MeshVis): void {
    if (mv.ownMat) return
    mv.ownMat = true
    const src = materialsOf(mv.origMaterial)
    const cloned = src.map((m) => m.clone())
    mv.baseColors = src.map((m) => colorOf(m)?.clone() ?? new this.THREE.Color(0x888888))
    mv.mesh.material = Array.isArray(mv.origMaterial) ? cloned : cloned[0]
  }

  /** Clone the geometry (vertex edits); false when its positions cannot be edited. */
  ownGeometry(mv: MeshVis): boolean {
    if (mv.host) return this.ownHostGeometry(mv.host)
    if (mv.ownGeo) return true
    const pos = positionAttr(mv.mesh.geometry)
    if (!pos) return false
    mv.ownGeo = true
    const g = mv.mesh.geometry.clone()
    mv.mesh.geometry = g
    mv.work = new Float32Array((positionAttr(g) as THREE_NS.BufferAttribute).array as ArrayLike<number>)
    return true
  }

  private ownHostGeometry(host: HostVis): boolean {
    if (host.ownGeo) return true
    const pos = positionAttr(host.mesh.geometry)
    if (!pos) return false
    this.follow(host)
    host.ownGeo = true
    const g = host.mesh.geometry.clone()
    host.mesh.geometry = g
    const base = basePositions(host)
    host.work = new Float32Array(base ?? ((positionAttr(g) as THREE_NS.BufferAttribute).array as ArrayLike<number>))
    // the parts were measured by the mesh's positions: the first ones differ only where another drawing collapsed a range, and those parts measure again (from now on
    // with that range collapsed on what is measured, as it is drawn)
    if (base) for (const s of host.sharers) if (s.host === host && s.range && !sameRange(pos.array as ArrayLike<number>, base, s.range)) s.shapeVersion++
    host.collapsedSeen = ((host.mesh.userData.collapsedRanges as ReadonlyArray<readonly [number, number]> | undefined) ?? []).flatMap(([v0, v1]) => [v0, v1])
    return true
  }

  // ------------------------------------------------------------------------------------------------------------------------------------
  // Dents
  // ------------------------------------------------------------------------------------------------------------------------------------

  /**
   * Push the vertices of the mesh within `dent.radius` of `worldPoint` inwards along `worldNormal` by `depth * (1 - (d/r)^2)^2`: the struck surface and what lies
   * less deep behind it than the dent (the back of a thin sheet, which dishes with it). What lies deeper behind the struck surface goes nowhere: the far face of a
   * book stays where it is, as its near face goes in. Moved with it, a dent widened to reach the corners of a box (`dentReach`) pushed its far face out, the drawn
   * book grew 2.2 cm past its body and sank into the case lying on it.
   * Returns false when nothing was changed (too far, low quality on a heavy mesh, or no editable positions).
   */
  applyDent(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, dent: Dent, reachWorld = 0): boolean {
    const mesh = mv.mesh
    if (this.lowQuality && this.vertexCount(mv) > 20000) return false
    mesh.updateWorldMatrix(true, false)
    const s = mesh.matrixWorld.getMaxScaleOnAxis() || 1
    const lp = mesh.worldToLocal(this.a.copy(worldPoint))
    const ln = this.b.copy(worldNormal).transformDirection(this.m4.copy(mesh.matrixWorld).invert()).normalize()
    const r = Math.max(dent.radius, reachWorld) / s
    const depth = dent.depth / s
    // quick reject: the point must be near the mesh bounds
    const geo = mesh.geometry
    let bb: THREE_NS.Box3 | null
    if (mv.host) bb = this.localBox(mv, this.lbox)
    else {
      if (!geo.boundingBox) geo.computeBoundingBox()
      bb = geo.boundingBox
    }
    if (bb && !bb.isEmpty() && bb.distanceToPoint(lp) > r) return false
    if (!this.ownGeometry(mv)) return false
    const work = (mv.host ? mv.host.work : mv.work) as Float32Array
    const pos = positionAttr(mesh.geometry) as THREE_NS.BufferAttribute
    const from = mv.range ? mv.range[0] * 3 : 0
    const to = mv.range ? mv.range[1] * 3 : work.length
    const reach = r
    const reach2 = reach * reach
    for (let i = from; i < to; i += 3) {
      const dx = work[i] - lp.x
      const dy = work[i + 1] - lp.y
      const dz = work[i + 2] - lp.z
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 >= reach2) continue
      // how far behind the struck surface the vertex lies (along the normal); deeper than the dent it does not move
      const behind = -(dx * ln.x + dy * ln.y + dz * ln.z)
      if (behind >= depth) continue
      const f = 1 - d2 / reach2
      const k = depth * f * f * (behind > 0 ? 1 - behind / depth : 1)
      work[i] -= ln.x * k
      work[i + 1] -= ln.y * k
      work[i + 2] -= ln.z * k
    }
    mv.touched = true
    this.reshaped(mv)
    this.writePositions(mv, pos)
    return true
  }

  /**
   * World radius a dent needs on this mesh to reach `MIN_DENT_VERTICES` vertices (the dent's own radius when the mesh is fine enough). A part with several meshes
   * (a shell and its label) must dent them all with the largest of these, so the skin and the shell follow the same smooth surface and never cross.
   */
  dentReach(mv: MeshVis, worldPoint: THREE_NS.Vector3, dent: Dent): number {
    const mesh = mv.mesh
    mesh.updateWorldMatrix(true, false)
    const s = mesh.matrixWorld.getMaxScaleOnAxis() || 1
    const lp = mesh.worldToLocal(this.a.copy(worldPoint))
    const source = (mv.host ? mv.host.work : mv.work) ?? ((positionAttr(mesh.geometry) as THREE_NS.BufferAttribute | undefined)?.array as ArrayLike<number> | undefined)
    if (!source) return dent.radius
    // a mesh the dent does not touch (the far cap of a can) must not widen it
    let bounds: THREE_NS.Box3 | null
    if (mv.host) bounds = this.localBox(mv, this.lbox)
    else {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      bounds = mesh.geometry.boundingBox
    }
    if (bounds && !bounds.isEmpty() && bounds.distanceToPoint(lp) > dent.radius / s) return dent.radius
    const from = mv.range ? mv.range[0] * 3 : 0
    const to = mv.range ? mv.range[1] * 3 : source.length
    const r2 = (dent.radius / s) ** 2
    const distances: number[] = []
    let inside = 0
    for (let i = from; i < to; i += 3) {
      const dx = source[i]! - lp.x
      const dy = source[i + 1]! - lp.y
      const dz = source[i + 2]! - lp.z
      const d2 = dx * dx + dy * dy + dz * dz
      if (d2 < r2) inside++
      distances.push(d2)
    }
    if (inside >= MIN_DENT_VERTICES || distances.length < MIN_DENT_VERTICES) return dent.radius
    distances.sort((x, y) => x - y)
    const nearest = Math.sqrt(distances[0]!)
    return Math.min(dent.radius * MAX_WIDEN, Math.max(dent.radius, Math.sqrt(distances[MIN_DENT_VERTICES - 1]!) * s * WIDEN_MARGIN, nearest * s * NEAREST_MARGIN))
  }

  /**
   * Dent all the meshes of a part. The shells take the dent as `applyDent` gives it; a skin (label, coat: `userData.destructionSkin`, or any mesh with no thickness:
   * a pane, a screen, a dial drawn as a plane on the body, `isFlatLayer`) sits a hair above its shell and moves with the shell's surface instead (see
   * `shellDisplacementAt`), so the shell never shows through it whatever the two meshes' vertex grids are.
   */
  applyPartDent(meshes: readonly MeshVis[], worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, dent: Dent, reachWorld: number): void {
    const isSkin = (mv: MeshVis): boolean => !mv.host && (mv.mesh.userData.destructionSkin === true || isFlatLayer(mv.origGeometry))
    const shells = meshes.filter((mv) => !isSkin(mv))
    const snapshots: ShellSnapshot[] = []
    for (const mv of shells) {
      const heavy = this.lowQuality && this.vertexCount(mv) > 20000
      const plain = !mv.host && !heavy && this.ownGeometry(mv) && mv.work
      const before = plain ? new Float32Array(mv.work as Float32Array) : null
      this.applyDent(mv, worldPoint, worldNormal, dent, reachWorld)
      if (before) snapshots.push({ mesh: mv.mesh, before, after: mv.work as Float32Array })
    }
    const displacement = this.t
    const vertex = this.a
    for (const mv of meshes) {
      if (!isSkin(mv)) continue
      if (snapshots.length === 0) {
        this.applyDent(mv, worldPoint, worldNormal, dent, reachWorld)
        continue
      }
      if (!this.ownGeometry(mv)) continue
      const work = mv.work as Float32Array
      const mesh = mv.mesh
      mesh.updateWorldMatrix(true, false)
      const toLocal = this.m4.copy(mesh.matrixWorld).invert()
      const scale = mesh.matrixWorld.getMaxScaleOnAxis() || 1
      let touched = false
      for (let i = 0; i < work.length; i += 3) {
        vertex.set(work[i]!, work[i + 1]!, work[i + 2]!).applyMatrix4(mesh.matrixWorld)
        if (vertex.distanceTo(worldPoint) > reachWorld) continue
        const height = shellDisplacementAt(this.THREE, vertex, snapshots, displacement)
        const length = displacement.length()
        if (length === 0) continue
        // the shell's facets lie outside a dip (deeper than the shell, the skin would sink under it) and inside a rim (the smooth dent is shallower there): take the shallower of the two
        const falloff = 1 - (vertex.distanceTo(worldPoint) / reachWorld) ** 2
        const smooth = dent.depth * falloff * falloff
        const pull = Math.max(0, Math.min(length, smooth) * SKIN_FOLLOW - SKIN_SLACK - height * SKIN_LAYER_SLACK)
        displacement.transformDirection(toLocal).multiplyScalar(pull / scale)
        work[i] += displacement.x
        work[i + 1] += displacement.y
        work[i + 2] += displacement.z
        touched = true
      }
      if (!touched) continue
      this.reshaped(mv)
      this.writePositions(mv, positionAttr(mesh.geometry) as THREE_NS.BufferAttribute)
    }
  }

  /**
   * Bend the mesh of a plate by `angle` about the line through `worldPoint` along `worldAxis`, turning what lies towards `worldSide` (see `bendPositions`).
   * Works on the same `work` positions as the dents, so a bend keeps the dents the plate already has. Returns false when the mesh could not be edited.
   */
  applyBend(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldAxis: THREE_NS.Vector3, worldSide: THREE_NS.Vector3, angle: number): boolean {
    const mesh = mv.mesh
    if (this.lowQuality && this.vertexCount(mv) > 20000) return false
    mesh.updateWorldMatrix(true, false)
    if (!this.ownGeometry(mv)) return false
    const scale = mesh.matrixWorld.getMaxScaleOnAxis() || 1
    const toLocal = this.m4.copy(mesh.matrixWorld).invert()
    const point = mesh.worldToLocal(this.a.copy(worldPoint))
    const axis = this.b.copy(worldAxis).transformDirection(toLocal)
    const side = this.t.copy(worldSide).transformDirection(toLocal)
    const work = (mv.host ? mv.host.work : mv.work) as Float32Array
    const from = mv.range ? mv.range[0] * 3 : 0
    const to = mv.range ? mv.range[1] * 3 : work.length
    bendPositions(work, from, to, [point.x, point.y, point.z], [axis.x, axis.y, axis.z], [side.x, side.y, side.z], angle, BEND_SMOOTH_RADIUS / scale)
    mv.touched = true
    this.reshaped(mv)
    this.writePositions(mv, positionAttr(mesh.geometry) as THREE_NS.BufferAttribute)
    return true
  }

  /** Copy `work` (dents) into the geometry, adding the melt sag when the mesh is melting. */
  private writePositions(mv: MeshVis, pos: THREE_NS.BufferAttribute): void {
    if (mv.host) {
      this.rebuildHost(mv.host)
      return
    }
    const work = mv.work as Float32Array
    const arr = pos.array as unknown as Float32Array
    const melt = mv.meltApplied
    if (melt <= 0 || (this.lowQuality && work.length / 3 > 20000)) {
      arr.set(work)
    } else {
      const geo = mv.mesh.geometry
      if (!geo.boundingBox) geo.computeBoundingBox()
      const bb = geo.boundingBox as THREE_NS.Box3
      const h = Math.max(1e-4, bb.max.y - bb.min.y)
      const minY = bb.min.y
      for (let i = 0, v = 0; i < work.length; i += 3, v++) {
        const n = ((Math.imul(v + 1, 2654435761) >>> 0) % 1000) / 1000
        const n2 = ((Math.imul(v + 7, 40503) >>> 0) % 1000) / 1000
        const lowness = 1 - (work[i + 1] - minY) / h // 1 at the bottom, 0 at the top
        const spread = 1 + 0.12 * melt * (0.4 + n2) * (0.3 + lowness)
        arr[i] = work[i] * spread
        arr[i + 2] = work[i + 2] * spread
        arr[i + 1] = Math.max(minY, work[i + 1] - n * melt * h * 0.08)
      }
    }
    pos.needsUpdate = true
    const geo = mv.mesh.geometry
    geo.computeVertexNormals()
    geo.boundingBox = null
    geo.boundingSphere = null
  }

  // ------------------------------------------------------------------------------------------------------------------------------------
  // Decals
  // ------------------------------------------------------------------------------------------------------------------------------------

  /**
   * The point on the drawn face of `mesh` under a world point, within `DECAL_SNAP` metres along the normal: the world's box of a part and the face
   * the renderer drew (a coat of plaster, a merged house mesh) can be a few millimetres apart, and a mark behind the drawn face does not show.
   */
  private onFace(mesh: Mesh, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3): THREE_NS.Vector3 {
    return this.onFaceHit(mesh, worldPoint, worldNormal).point
  }

  /** `onFace`, with the face it was laid on (null when none of `mesh` was met). */
  private onFaceHit(mesh: Mesh, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3): { point: THREE_NS.Vector3; hit: THREE_NS.Intersection | null; drawn: boolean } {
    if (!(mesh as { isMesh?: boolean }).isMesh || !mesh.geometry?.attributes?.position) return { point: worldPoint, hit: null, drawn: true }
    this.flushRebuilds(false, mesh)
    const n = this.faceN.copy(worldNormal).normalize()
    const from = this.faceFrom.copy(worldPoint).addScaledVector(n, DECAL_SNAP)
    this.ray.set(from, this.faceTo.copy(n).negate())
    this.ray.near = 0
    this.ray.far = 2 * DECAL_SNAP
    const hits = this.faceHits
    hits.length = 0
    // a mesh that waits for a tube is looked at as the tube asked (as a round meets it, `traceMeshes`): no mark over a hole asked and not drawn yet, and one where a face
    // is asked goes on that face, not on the old drawing (CLAUDE.md §12). A tube read for a mark (`conformed`) is met on that read, where the ray lies in it.
    const far = this.faceTo.copy(n).multiplyScalar(-2 * DECAL_SNAP).add(from)
    const asked = this.askedTubeOf(mesh)
    if (this.markRead && this.readCovers(mesh, asked, from, 0) && this.readCovers(mesh, asked, far, 0)) this.raycastStand(mesh, hits)
    else {
      // (a ray out of the ball read reads for itself, on the stand-in the mark's read is held on: that read is let go of)
      this.dropRead()
      if (asked) this.raycastTubeAsked(asked, this.ray, hits)
      else this.meshRays.raycast(mesh, this.ray, hits)
    }
    // a wall the house cut where it was shot is drawn by a mesh of its own next to the merged one (`breach-shell` of the house renderer); where it is
    // cut (`userData.cutAt`), the mark goes on what shows through (`userData.behind`: the bricks)
    for (const c of mesh.parent?.children ?? []) {
      if (c === mesh || c.name !== 'breach-shell') continue
      c.raycast(this.ray, hits)
      const behind = (c.userData.behind as (() => THREE_NS.Object3D | null) | undefined)?.()
      if (behind) behind.raycast(this.ray, hits)
    }
    let best: THREE_NS.Intersection | null = null
    let met = false
    for (const h of hits) {
      if ((h.object.userData.cutAt as ((p: THREE_NS.Vector3) => boolean) | undefined)?.(h.point)) continue
      met = true
      if (h.face && this.faceTri.copy(h.face.normal).transformDirection(h.object.matrixWorld).dot(n) <= 0.3) continue
      if (!best || Math.abs(h.distance - DECAL_SNAP) < Math.abs(best.distance - DECAL_SNAP)) best = h
    }
    // `drawn`: something drawn is there (the mesh, or what a drawing shows in its place), even a face turned across the shot (a leafy crown, a rounded
    // cushion: the mark stays on the world's point, on the drawing); with nothing within reach, the world's point is in the air beside the drawing
    // (a face of the tube asked numbers the vertices of the triangles read near the ray, not the mesh's: `conformed` reads it again on the tube asked round the mark)
    const answer = this.faceAnswer
    answer.point = best ? best.point : worldPoint
    answer.hit = best?.object === mesh ? best : null
    answer.drawn = met
    return answer
  }

  /** Whether the ball of `reach` round `point` (world) lies in the ball the tube `asked` of `mesh` was read in (`markRead`), as it is asked and where the mesh is: the stand-in then holds every triangle it can meet. */
  private readCovers(mesh: Mesh, asked: MeshVis | null, point: THREE_NS.Vector3, reach: number): boolean {
    const read = this.markRead
    if (!read || !asked || read.mesh !== mesh || read.tube !== asked.pendingTube || !read.matrix.equals(mesh.matrixWorld)) return false
    const room = read.reach - reach - READ_EDGE
    return room >= 0 && point.distanceToSquared(this.readCentre) <= room * room
  }

  /** `ray` met on the stand-in the tube was read on (`markRead`), as the mesh it is the tube of. */
  private raycastStand(mesh: Mesh, hits: THREE_NS.Intersection[]): void {
    const first = hits.length
    this.standOf().mesh.raycast(this.ray, hits)
    for (let i = first; i < hits.length; i++) hits[i]!.object = mesh
  }

  /** The tube read for a mark is let go of (the batch is over, or a ray out of that read comes): what is laid on the stand-in goes, and the rays that follow read for themselves. */
  private dropRead(): void {
    if (!this.markRead) return
    this.markRead = null
    this.releaseStand()
  }

  /** The part drawn by `mesh` when it waits for a tube held by the batch or in a worker (`waitsTube`), else null. Nothing waiting walks nothing. */
  private askedTubeOf(mesh: Mesh): MeshVis | null {
    if (this.tubeJobs.size === 0 && this.tubeBuilds.size === 0) return null
    for (const mv of this.tubeJobs.keys()) if (mv.mesh === mesh && this.waitsTube(mv, true)) return mv
    for (const mv of this.tubeBuilds.keys()) if (mv.mesh === mesh && this.waitsTube(mv, true)) return mv
    return null
  }

  /** Whether `hit`, the face a mark was just laid on (`onFace`), is a curved one: its corners' normals part (a pole drawn smooth), where a flat face's are one. */
  private isCurvedFace(mesh: Mesh, geometry: THREE_NS.BufferGeometry, hit: THREE_NS.Intersection | null): boolean {
    const face = hit?.object === mesh ? hit.face : null
    const normals = geometry.getAttribute('normal') as THREE_NS.BufferAttribute | undefined
    if (!face || !normals) return false
    const t = this.conform
    t.a.fromBufferAttribute(normals, face.a)
    t.b.fromBufferAttribute(normals, face.b)
    t.c.fromBufferAttribute(normals, face.c)
    return Math.min(t.a.dot(t.b), t.b.dot(t.c), t.c.dot(t.a)) < CURVED_FACE_DOT
  }

  /**
   * The nearest face of `meshes` along a ray between `near` and `far` (world), with its world normal turned against the ray; null when the ray meets none of them. A tube
   * asked and not drawn yet is read as it is asked (`raycastTubeAsked`), as if drawn first: the tubes in the workers always (`settleTubeJobs`), and with `held` those the
   * running batch holds too (`flushTubes`); none of them is built.
   */
  traceMeshes(meshes: readonly MeshVis[], query: { readonly origin: Vec3; readonly direction: Vec3; readonly near: number; readonly far: number }, held: boolean): { distance: number; normal: Vec3 } | null {
    const [ox, oy, oz] = query.origin
    const [dx, dy, dz] = query.direction
    this.ray.set(new this.THREE.Vector3(ox, oy, oz), new this.THREE.Vector3(dx, dy, dz))
    this.ray.near = query.near
    this.ray.far = query.far
    const hits: THREE_NS.Intersection[] = []
    for (const mv of meshes) {
      this.flushRebuilds(false, mv.mesh)
      mv.mesh.updateWorldMatrix(true, false)
      const first = hits.length
      if (this.waitsTube(mv, held)) this.raycastTubeAsked(mv, this.ray, hits, held ? mv.pendingTube! : (this.tubeJobs.get(mv)?.latest ?? mv.pendingTube!))
      else this.meshRays.raycast(mv.mesh, this.ray, hits)
      if (mv.tubeMask && hits.length > first) this.passMask(mv, hits, first)
    }
    let best: THREE_NS.Intersection | null = null
    for (const h of hits) if (h.face && (!best || h.distance < best.distance)) best = h
    if (!best?.face) return null
    const n = best.face.normal.clone().transformDirection(best.object.matrixWorld)
    if (n.x * dx + n.y * dy + n.z * dz > 0) n.negate()
    return { distance: best.distance, normal: [n.x, n.y, n.z] }
  }

  /** The hits of `mv` from `first` on where its mask has the wall open taken out: a round passes the hole a round before it opened, as the drawing shows it. */
  private passMask(mv: MeshVis, hits: THREE_NS.Intersection[], first: number): void {
    const mask = mv.tubeMask!
    const inverse = this.maskInverse.copy(mv.mesh.matrixWorld).invert()
    let kept = first
    for (let i = first; i < hits.length; i++) {
      const h = hits[i]!
      const p = this.maskPoint.copy(h.point).applyMatrix4(inverse)
      if (!mask.openAt(p.x, p.y, p.z)) hits[kept++] = h
    }
    hits.length = kept
  }

  /**
   * Whether `mv` would be drawn as the tube it was asked and not drawn yet (`pendingTube`) by drawing the tubes in the workers (`settleTubeJobs`: it is in one), or with
   * `held` by drawing those the running batch holds too (`flushTubes`: it is held by the batch or in a worker). Either draws exactly `tubeGeometry` of that tube.
   */
  private waitsTube(mv: MeshVis, held: boolean): boolean {
    return !!mv.pendingTube && (this.tubeJobs.has(mv) || (held && this.tubeBuilds.has(mv)))
  }

  /**
   * The stand-in a ray meets a tube asked and not drawn yet on (`raycastTubeAsked`), never in a scene nor drawn: its one geometry (its bounds kept, a sphere no ray misses:
   * the whole tube's are not known) and its scratch, made once; between two rays it holds nothing of a mesh.
   */
  private tubeStand: { readonly mesh: Mesh; readonly geometry: THREE_NS.BufferGeometry; readonly idle: THREE_NS.Material; readonly inverse: THREE_NS.Matrix4; readonly lift: THREE_NS.Matrix4; readonly from: THREE_NS.Vector3; readonly to: THREE_NS.Vector3 } | null = null

  /** The stand-in of a ray on its own (`raycastTubeAsked`), apart from the one a mark's read is held on (`markRead`): a ray met between two marks of a batch (`traceMeshes`) empties its own, not the read. */
  private rayStand: Visuals['tubeStand'] = null

  private standOf(own = false): NonNullable<Visuals['tubeStand']> {
    const held = own ? this.rayStand : this.tubeStand
    if (held) return held
    const THREE = this.THREE
    const geometry = new THREE.BufferGeometry()
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
    const idle = new THREE.MeshBasicMaterial()
    const mesh = new THREE.Mesh(geometry, idle)
    mesh.matrixAutoUpdate = false
    const made = { mesh, geometry, idle, inverse: new THREE.Matrix4(), lift: new THREE.Matrix4(), from: new THREE.Vector3(), to: new THREE.Vector3() }
    if (own) this.rayStand = made
    else this.tubeStand = made
    return made
  }

  /**
   * A ray on the tube `mv` is asked to be drawn as (`waitsTube`), not on what it draws now, without drawing the tube: only the triangles of it the ray's segment may meet
   * are laid (game-shapes `tubeNearReader`, `tubeReaderOf`: the numbers `tubeArrays` gives them, in its order, moved by the tube's offset as `tubeGeometryOf` moves them) and the ray is
   * cast on those with the mesh's place and material. Each hit is the one the tube drawn gives: the same point, distance and face (`tube-near.test.ts`,
   * `trace-tube-asked.test.ts`), so what reads where a round meets the wall (`traceSurface`, `drawnExit`) does not depend on when a worker answers, and the tube is drawn
   * once, by the worker or its queue (CLAUDE.md §14), not again here for every round of a burst.
   */
  private raycastTubeAsked(mv: MeshVis, raycaster: THREE_NS.Raycaster, hits: THREE_NS.Intersection[], tube: TubeData = mv.pendingTube!): void {
    const t = this.standOf(true)
    const mesh = mv.mesh
    const ray = raycaster.ray
    t.inverse.copy(mesh.matrixWorld).invert()
    // as far as the ray may go and still meet the tube: its far end, or past the whole tube from where it starts (an endless ray)
    const centre = t.to.set(0, tube.offset ?? 0, 0).applyMatrix4(mesh.matrixWorld)
    const span = Math.hypot(tube.height / 2, Math.max(tube.radiusTop, tube.radiusBottom) + tube.wall) * mesh.matrixWorld.getMaxScaleOnAxis()
    const reach = Math.min(raycaster.far, ray.origin.distanceTo(centre) + 2 * span) / (ray.direction.length() || 1)
    const from = t.from.copy(ray.origin).applyMatrix4(t.inverse)
    const to = t.to.copy(ray.direction).multiplyScalar(reach).add(ray.origin).applyMatrix4(t.inverse)
    const arrays = this.tubeReaderOf(mv, tube).near([from.x, from.y, from.z], [to.x, to.y, to.z])
    if (arrays.index.length === 0) return
    const geometry = t.geometry
    const position = new this.THREE.BufferAttribute(arrays.positions, 3)
    // (moved as `tubeGeometryOf` moves a tube's arrays: `translate`, the same matrix on the same floats)
    const offset = tube.offset ?? 0
    if (offset !== 0) position.applyMatrix4(t.lift.makeTranslation(0, offset, 0))
    geometry.setAttribute('position', position)
    geometry.setIndex(new this.THREE.BufferAttribute(arrays.index, 1))
    const stand = t.mesh
    stand.material = mesh.material
    stand.matrixWorld.copy(mesh.matrixWorld)
    const first = hits.length
    stand.raycast(raycaster, hits)
    for (let i = first; i < hits.length; i++) hits[i]!.object = mesh
    // (the stand-in keeps no vertices nor material of a mesh that may be discarded later, CLAUDE.md §8)
    geometry.deleteAttribute('position')
    geometry.setIndex(null)
    stand.material = t.idle
  }

  /**
   * The reader of `tube`, asked of `mv` (`pendingTube`, or the latest of its job, `TubeJobState.latest`), one a tube asked: every read of it (`raycastTubeAsked`, `askedAround`) reads what the reads before read, and
   * the reader of the next tube asked takes over from it what its gaps added do not reach (game-shapes `tubeNearReader`), so a round of a burst costs the flakes
   * round it, not the whole stretch broken, once, not once a read.
   */
  private tubeReaderOf(mv: MeshVis, tube: TubeData): TubeNearReader {
    // (the meshes read last first out: a burst on one pole keeps its reader, the oldest beyond `TUBE_READERS` lets go of its own, CLAUDE.md §8)
    const at = this.tubeReaders.indexOf(mv)
    if (at >= 0) this.tubeReaders.splice(at, 1)
    // a mesh whose reader went with it (a severed piece gone, `severMesh`) frees its place
    for (let i = this.tubeReaders.length - 1; i >= 0; i--) if (this.tubeReaders[i]!.tubeReader === undefined) this.tubeReaders.splice(i, 1)
    this.tubeReaders.push(mv)
    while (this.tubeReaders.length > TUBE_READERS) delete this.tubeReaders.shift()!.tubeReader
    const known = mv.tubeReader
    if (known?.tube === tube) return known
    const reader = tubeNearReader(tube, tube.gaps, known)
    mv.tubeReader = reader
    return reader
  }

  /** Decal pose in mesh space: position and a rotation taking +Z to the surface normal. */
  /**
   * Null when no drawn face of the mesh is within `DECAL_SNAP` of the world's point: the world's box of a part can reach past what is drawn of it (a wall's part
   * runs half its thickness past the drawn end to close a corner), and a mark laid at the world's point there hangs in the air beside the piece (bugs-rua R34).
   */
  private decalPose(mesh: Mesh, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, lift: number): { s: number; pos: THREE_NS.Vector3; quat: THREE_NS.Quaternion; face: THREE_NS.Intersection | null } | null {
    mesh.updateWorldMatrix(true, false)
    const laid = this.onFaceHit(mesh, worldPoint, worldNormal)
    if (!laid.drawn) return null
    const s = mesh.matrixWorld.getMaxScaleOnAxis() || 1
    const ln = worldNormal.clone().transformDirection(this.m4.copy(mesh.matrixWorld).invert()).normalize()
    const pos = mesh.worldToLocal(laid.point.clone()).addScaledVector(ln, lift / s)
    const quat = new this.THREE.Quaternion().setFromUnitVectors(new this.THREE.Vector3(0, 0, 1), ln)
    return { s, pos, quat, face: laid.hit }
  }

  private addDecal(mv: MeshVis, decal: Decal): void {
    decal.obj.userData.destructionDebris = true
    mv.mesh.add(decal.obj)
    if (mv.decals.length === 0) this.markedOn(mv)
    mv.decals.push(decal)
    this.decalCount++
    while (mv.decals.length > MESH_DECAL_CAP || this.decalCount > this.decalCap) {
      const old = mv.decals.shift()
      if (!old) break
      this.disposeDecal(old)
    }
  }

  /**
   * Keeps `mv` among the parts with marks on its mesh, and gives the mesh `userData.reseatMarks(shells)`: a drawing that cuts the face the marks were laid on
   * (the house's breach, whose shells say where they are cut, `userData.cutAt`, and what shows there, `userData.behind`) calls it once it drew the cut.
   */
  private markedOn(mv: MeshVis): void {
    const mesh = mv.mesh
    let list = this.marked.get(mesh)
    if (!list) {
      list = []
      this.marked.set(mesh, list)
      mesh.userData.reseatMarks = (shells: readonly THREE_NS.Object3D[]) => this.reseatMarks(mesh, shells)
    }
    if (!list.includes(mv)) list.push(mv)
  }

  /**
   * The marks on `mesh` laid on a coat another drawing has since cut away there (`shells`, each with `userData.cutAt(point)` and `userData.behind()`, the house's
   * breach) go onto what shows under the coat, as far off its face as they were off the coat's; with nothing under them (the unit went too) they go. A hole in
   * the plaster stays on the brick the round went into, never in the air in front of it (bugs-rua R34, R35). Event-driven: the drawing calls it after a cut.
   */
  reseatMarks(mesh: Mesh, shells: readonly THREE_NS.Object3D[]): void {
    const parts = this.marked.get(mesh)
    if (!parts || shells.length === 0) return
    mesh.updateWorldMatrix(true, false)
    const point = this.a
    const normal = this.b
    const hits: THREE_NS.Intersection[] = []
    for (const mv of parts) {
      if (mv.mesh !== mesh) continue
      for (let i = mv.decals.length - 1; i >= 0; i--) {
        const decal = mv.decals[i]!
        point.copy(decal.obj.position).applyMatrix4(mesh.matrixWorld)
        let shell: THREE_NS.Object3D | null = null
        for (const c of shells) if ((c.userData.cutAt as ((p: THREE_NS.Vector3) => boolean) | undefined)?.(point)) shell = c
        if (!shell) continue
        normal.set(0, 0, 1).applyQuaternion(decal.obj.quaternion).transformDirection(mesh.matrixWorld)
        const lift = decal.lift ?? STAIR_CRACK_LIFT
        const behind = (shell.userData.behind as (() => THREE_NS.Object3D | null) | undefined)?.()
        // just painted, it may not have been drawn yet: its place in the world is brought up to date first
        behind?.updateWorldMatrix(true, false)
        this.inward.copy(normal).negate()
        this.ray.near = 0
        this.ray.far = 2 * DECAL_SNAP
        // from the coat's face out, back in through where the coat was, to what shows under it: through the mark's middle, else a little off it (a joint between
        // two units, 2 mm, is no reason for a mark to go when the units round it are there)
        let depth = Infinity
        for (let k = 0; k < RESEAT_PROBES.length && depth === Infinity && behind; k += 2) {
          this.t.set(RESEAT_PROBES[k]!, RESEAT_PROBES[k + 1]!, 0).applyQuaternion(decal.obj.quaternion).transformDirection(mesh.matrixWorld)
          this.ray.ray.origin.copy(point).addScaledVector(this.t, RESEAT_PROBE_OFF).addScaledVector(normal, DECAL_SNAP - lift)
          this.ray.ray.direction.copy(this.inward)
          hits.length = 0
          behind.raycast(this.ray, hits)
          // the nearest face met coming in is the one that shows
          for (const h of hits) depth = Math.min(depth, h.distance)
        }
        if (depth === Infinity) {
          this.disposeDecal(decal)
          mv.decals.splice(i, 1)
          continue
        }
        decal.obj.position.copy(mesh.worldToLocal(point.addScaledVector(normal, DECAL_SNAP - depth)))
      }
    }
  }

  private disposeDecal(d: Decal): void {
    d.obj.parent?.remove(d.obj)
    d.geometry?.dispose()
    this.decalCount = Math.max(0, this.decalCount - 1)
  }

  /**
   * Takes away the decals of a mesh that sit inside a box (world `center`, `half` extents along the axes of the world `rotation`): the surface they
   * marked is gone (a unit came out of the wall with its bullet holes and spalls).
   */
  clearDecals(mv: MeshVis, center: THREE_NS.Vector3, half: THREE_NS.Vector3, rotation: THREE_NS.Quaternion): void {
    if (mv.decals.length === 0) return
    // every decal is a child of the mesh: its world position is the mesh's matrix applied to its own, so the chain up to the root is walked once, not once per decal
    mv.mesh.updateWorldMatrix(true, false)
    const inv = this.q.copy(rotation).invert()
    const p = this.a
    for (let i = mv.decals.length - 1; i >= 0; i--) {
      const d = mv.decals[i]!
      p.copy(d.obj.position).applyMatrix4(mv.mesh.matrixWorld).sub(center).applyQuaternion(inv)
      if (Math.abs(p.x) > half.x || Math.abs(p.y) > half.y || Math.abs(p.z) > half.z) continue
      this.disposeDecal(d)
      mv.decals.splice(i, 1)
    }
  }

  /**
   * Takes away the decals of a mesh that reach past a world plane (`point` on it, `normal` toward the side that went): the mesh is drawn cut there (`severMesh`),
   * and a mark laid on the face before the cut would hang past the broken end, on concrete that is no longer there (CLAUDE.md §12).
   */
  clearDecalsPast(mv: MeshVis, point: Vec3, normal: Vec3): void {
    if (mv.decals.length === 0) return
    mv.mesh.updateWorldMatrix(true, true)
    const plane = new this.THREE.Plane().setFromNormalAndCoplanarPoint(this.b.set(normal[0], normal[1], normal[2]).normalize(), this.a.set(point[0], point[1], point[2]))
    const box = this.box
    const corner = this.a
    for (let i = mv.decals.length - 1; i >= 0; i--) {
      const d = mv.decals[i]!
      box.setFromObject(d.obj)
      if (box.isEmpty()) continue
      let past = false
      for (let c = 0; c < 8 && !past; c++) {
        corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z)
        past = plane.distanceToPoint(corner) > 1e-4
      }
      if (!past) continue
      this.disposeDecal(d)
      mv.decals.splice(i, 1)
    }
  }

  /**
   * A mark laid on a curved face (a pole, a pipe) goes over it, not across it as a flat plate: each vertex of `disc` is laid on the face along the mark's
   * normal, `lift` metres off it, and where the face turns away from under the mark (past the silhouette) the vertex is drawn in toward the middle until it
   * is on the face. Null on a flat face, where the plate already lies on it (it keeps its shared geometry), and on a range of a merged mesh (a house's flat wall).
   */
  private conformed(mv: MeshVis, disc: Mesh, look: { base?: THREE_NS.BufferGeometry; lift: number; face: THREE_NS.Intersection | null }): THREE_NS.BufferGeometry | null {
    const mesh = mv.mesh
    const { base, lift, face } = look
    if ((mv.host && !mv.loose) || !(mesh as { isMesh?: boolean }).isMesh || !mesh.geometry?.attributes?.position) return null
    this.flushRebuilds(false, mesh)
    mesh.updateWorldMatrix(true, false)
    disc.updateMatrix()
    const t = this.conform
    t.toWorld.multiplyMatrices(mesh.matrixWorld, disc.matrix)
    t.fromWorld.copy(t.toWorld).invert()
    t.normal.set(0, 0, 1).transformDirection(t.toWorld)
    t.centre.set(0, 0, 0).applyMatrix4(t.toWorld)
    const radius = t.at.set(1, 0, 0).applyMatrix4(t.toWorld).distanceTo(t.centre)
    const probe = Math.min(radius, DECAL_SNAP) + DECAL_SNAP
    // a mesh that waits for a tube is laid on as the tube asked (`onFaceHit`), so the mark is laid over that tube's face round it, not the old drawing's
    // (CLAUDE.md §12, §13): only its triangles within reach of the mark are laid, as a round's are, and the face under the mark is read on them
    const asked = this.askedTubeOf(mesh)
    // the rays of the mark that follow (`keepOnFace`: up to `RIM_PROBES` x `RIM_SHARES`), and the marks of the same round (while the tube asked is the same), meet the tube as it is read
    // here when they lie in this ball: they do not read it again each
    const held = this.markRead !== null && this.readCovers(mesh, asked, t.centre, radius + probe)
    if (!held) this.dropRead()
    const shape = !asked ? mesh.geometry : held ? this.standOf().geometry : this.askedAround(asked, t.centre, radius + probe)
    if (asked && !held) {
      const stand = this.standOf()
      stand.mesh.material = mesh.material
      stand.mesh.matrixWorld.copy(mesh.matrixWorld)
      this.readCentre.copy(t.centre)
      this.markRead = { mesh, tube: asked.pendingTube!, matrix: mesh.matrixWorld.clone(), reach: radius + probe }
    }
    const under = asked ? this.askedFace(mesh, face, t.normal) : face
    // only a curved face (a pole, a pipe drawn smooth) needs the mark laid over it: on a flat one (a wall, a slab) the plate is the mark, and nothing is read
    if (!this.isCurvedFace(mesh, shape, under)) return null
    return this.laidOver(mesh, shape, under, { base, lift, radius, probe })
  }

  /**
   * The tube `mv` is asked to be drawn as, laid on the stand-in (`standOf`) round a mark: the triangles of it within `reach` (world) of `centre` (game-shapes `tubeNearReader`, `tubeReaderOf`: the numbers and order `tubeArrays` gives them, moved by its offset as `tubeGeometryOf` moves them), with their
   * normals. Held until `releaseStand`.
   */
  private askedAround(mv: MeshVis, centre: THREE_NS.Vector3, reach: number): THREE_NS.BufferGeometry {
    const t = this.standOf()
    const tube = mv.pendingTube!
    const mesh = mv.mesh
    t.inverse.copy(mesh.matrixWorld).invert()
    // what is laid round the mark lies within `reach` of its middle (`trianglesNear`, the rays of `laidOver` and `askedFace`): the read is that ball, not a segment
    // `reach` long each way along the normal, whose inner end comes so near the axis that the read is taken all round the pole (game-shapes `tubeNearReader`)
    const at = t.from.copy(centre).applyMatrix4(t.inverse)
    const arrays = this.tubeReaderOf(mv, tube).near([at.x, at.y, at.z], [at.x, at.y, at.z], reach / (mesh.matrixWorld.getMaxScaleOnAxis() || 1))
    const position = new this.THREE.BufferAttribute(arrays.positions, 3)
    const offset = tube.offset ?? 0
    if (offset !== 0) position.applyMatrix4(t.lift.makeTranslation(0, offset, 0))
    t.geometry.setAttribute('position', position)
    t.geometry.setAttribute('normal', new this.THREE.BufferAttribute(arrays.normals, 3))
    t.geometry.setIndex(new this.THREE.BufferAttribute(arrays.index, 1))
    return t.geometry
  }

  /** The stand-in lets go of the tube laid on it (`askedAround`): it keeps nothing of a mesh that may be discarded later (CLAUDE.md §8). */
  private releaseStand(): void {
    const t = this.standOf()
    t.geometry.deleteAttribute('position')
    t.geometry.deleteAttribute('normal')
    t.geometry.setIndex(null)
    t.mesh.material = t.idle
  }

  /**
   * The face `hit` (met on the tube asked, `onFaceHit`) among the triangles laid on the stand-in round the mark (`askedAround`): met again by the same ray along the
   * mark's `normal`, the one nearest where `onFaceHit` looks and turned to it, as it picks.
   */
  private askedFace(mesh: Mesh, hit: THREE_NS.Intersection | null, normal: THREE_NS.Vector3): THREE_NS.Intersection | null {
    if (hit?.object !== mesh) return null
    const t = this.standOf()
    t.mesh.material = mesh.material
    t.mesh.matrixWorld.copy(mesh.matrixWorld)
    this.ray.set(t.from.copy(hit.point).addScaledVector(normal, DECAL_SNAP), t.to.copy(normal).negate())
    this.ray.near = 0
    this.ray.far = 2 * DECAL_SNAP
    const hits: THREE_NS.Intersection[] = []
    t.mesh.raycast(this.ray, hits)
    let best: THREE_NS.Intersection | null = null
    for (const h of hits) {
      if (h.face && h.face.normal.clone().transformDirection(mesh.matrixWorld).dot(normal) <= 0.3) continue
      if (!best || Math.abs(h.distance - DECAL_SNAP) < Math.abs(best.distance - DECAL_SNAP)) best = h
    }
    if (best) best.object = mesh
    return best
  }

  /** `conformed` past its checks: the mark laid over the curved face `face` of `shape` (the mesh's geometry, or the tube it is asked as), placed as `mesh`. */
  private laidOver(mesh: Mesh, shape: THREE_NS.BufferGeometry, face: THREE_NS.Intersection | null, look: { base: THREE_NS.BufferGeometry | undefined; lift: number; radius: number; probe: number }): THREE_NS.BufferGeometry | null {
    const { base, lift, radius, probe } = look
    const t = this.conform
    this.ray.near = 0
    this.ray.far = 2 * probe
    // the triangles of the face under the mark, read once (a pole's stretch is a few hundred): each vertex of the mark is then tried against those only
    const tris = this.trianglesNear(mesh, shape, t.centre, radius + probe)
    const ray = this.ray.ray
    /** Lays the point `t.at` on the face along the mark's normal, `lift` off it; false when the face is not under it. */
    const layOnFace = (): boolean => {
      ray.origin.copy(t.at).addScaledVector(t.normal, probe)
      ray.direction.copy(t.normal).negate()
      let nearest = Infinity
      t.hit.copy(t.at).applyMatrix4(t.fromWorld)
      const cell = grid.cells[grid.cellOf(t.hit.x, t.hit.y)]
      if (!cell) return false
      for (const k of cell) {
        t.a.fromArray(tris, k)
        t.b.fromArray(tris, k + 3)
        t.c.fromArray(tris, k + 6)
        if (!ray.intersectTriangle(t.a, t.b, t.c, false, t.hit)) continue
        const distance = t.hit.distanceTo(ray.origin)
        if (distance <= 2 * probe && distance < nearest) {
          nearest = distance
          t.laid.copy(t.hit)
        }
      }
      if (nearest === Infinity) return false
      t.laid.addScaledVector(t.normal, lift)
      return true
    }
    const grid = this.trianglesOver(tris, t.fromWorld)
    const steps = conformSteps(radius, this.faceBend(mesh, shape, face))
    const geometry = base ? base.clone() : new this.THREE.RingGeometry(0, 1, steps.sides, steps.rings)
    const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
    let bent = false
    for (let i = 0; i < position.count; i++) {
      t.vertex.fromBufferAttribute(position, i).applyMatrix4(t.toWorld)
      let onFace = false
      for (const share of CONFORM_PULL_IN) {
        t.at.copy(t.centre).lerp(t.vertex, share)
        if ((onFace = layOnFace())) break
      }
      if (!onFace) continue
      if (t.laid.distanceTo(t.vertex) > CONFORM_FLAT) bent = true
      t.laid.applyMatrix4(t.fromWorld)
      position.setXYZ(i, t.laid.x, t.laid.y, t.laid.z)
    }
    if (!bent) {
      geometry.dispose()
      return null
    }
    position.needsUpdate = true
    geometry.computeBoundingSphere()
    return geometry
  }

  /** The world corners (9 numbers a triangle) of the triangles of `geometry`, placed as `mesh`, whose box comes within `reach` of `centre`. */
  private trianglesNear(mesh: Mesh, geometry: THREE_NS.BufferGeometry, centre: THREE_NS.Vector3, reach: number): number[] {
    const out: number[] = []
    const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
    const index = geometry.getIndex()
    const count = index ? index.count : position.count
    const corner = (k: number, v: THREE_NS.Vector3): THREE_NS.Vector3 => v.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(mesh.matrixWorld)
    const t = this.conform
    const reach2 = reach * reach
    for (let k = 0; k + 2 < count; k += 3) {
      corner(k, t.a)
      corner(k + 1, t.b)
      corner(k + 2, t.c)
      // the box round the triangle within reach (a long facet of a pole has its corners far off and its face under the mark)
      const dx = Math.max(Math.min(t.a.x, t.b.x, t.c.x) - centre.x, 0, centre.x - Math.max(t.a.x, t.b.x, t.c.x))
      const dy = Math.max(Math.min(t.a.y, t.b.y, t.c.y) - centre.y, 0, centre.y - Math.max(t.a.y, t.b.y, t.c.y))
      const dz = Math.max(Math.min(t.a.z, t.b.z, t.c.z) - centre.z, 0, centre.z - Math.max(t.a.z, t.b.z, t.c.z))
      if (dx * dx + dy * dy + dz * dz > reach2) continue
      out.push(t.a.x, t.a.y, t.a.z, t.b.x, t.b.y, t.b.z, t.c.x, t.c.y, t.c.z)
    }
    return out
  }

  /**
   * `tris` (world corners, 9 numbers a triangle) sorted by where they lie across a mark (`fromWorld` takes the world into the mark's space, where it is the
   * unit disc facing +z): a ray along the mark's normal through a point meets only triangles over that point's cell.
   */
  private trianglesOver(tris: readonly number[], fromWorld: THREE_NS.Matrix4): { cells: number[][]; cellOf: (x: number, y: number) => number } {
    const t = this.conform
    // the mark's vertices are laid within its unit disc (and drawn in toward its middle, never out)
    const half = 1.05
    const size = (2 * half) / CONFORM_GRID
    const index = (v: number): number => Math.min(CONFORM_GRID - 1, Math.max(0, Math.floor((v + half) / size)))
    const cells: number[][] = Array.from({ length: CONFORM_GRID * CONFORM_GRID }, () => [])
    for (let k = 0; k < tris.length; k += 9) {
      t.a.fromArray(tris, k).applyMatrix4(fromWorld)
      t.b.fromArray(tris, k + 3).applyMatrix4(fromWorld)
      t.c.fromArray(tris, k + 6).applyMatrix4(fromWorld)
      const x0 = Math.min(t.a.x, t.b.x, t.c.x)
      const x1 = Math.max(t.a.x, t.b.x, t.c.x)
      const y0 = Math.min(t.a.y, t.b.y, t.c.y)
      const y1 = Math.max(t.a.y, t.b.y, t.c.y)
      if (x1 < -half || x0 > half || y1 < -half || y0 > half) continue
      for (let i = index(x0); i <= index(x1); i++) for (let j = index(y0); j <= index(y1); j++) cells[j * CONFORM_GRID + i]!.push(k)
    }
    return { cells, cellOf: (x, y) => (Math.abs(x) > half || Math.abs(y) > half ? -1 : index(y) * CONFORM_GRID + index(x)) }
  }

  /** How much `hit`, the curved face a mark is laid on, bends: radians its drawn normal turns a metre across it (1 / its radius for a pole). */
  private faceBend(mesh: Mesh, geometry: THREE_NS.BufferGeometry, hit: THREE_NS.Intersection | null): number {
    const face = hit?.object === mesh ? hit.face : null
    const normals = geometry.getAttribute('normal') as THREE_NS.BufferAttribute | undefined
    const position = geometry.getAttribute('position') as THREE_NS.BufferAttribute
    if (!face || !normals) return 0
    const t = this.conform
    const corners = [face.a, face.b, face.c] as const
    let bend = 0
    for (let e = 0; e < 3; e++) {
      const i = corners[e]!
      const j = corners[(e + 1) % 3]!
      t.a.fromBufferAttribute(normals, i)
      t.b.fromBufferAttribute(normals, j)
      const turn = Math.acos(Math.min(1, Math.max(-1, t.a.dot(t.b))))
      t.a.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      t.b.fromBufferAttribute(position, j).applyMatrix4(mesh.matrixWorld)
      const across = t.a.distanceTo(t.b)
      if (across > 1e-6) bend = Math.max(bend, turn / across)
    }
    return bend
  }

  addHole(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, diameter: number, raggedSeed?: number, craterSeed?: number): void {
    try {
      this.layHole(mv, worldPoint, worldNormal, diameter, raggedSeed, craterSeed)
    } finally {
      if (!this.rebuildBatch) this.dropRead()
    }
  }

  private layHole(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, diameter: number, raggedSeed?: number, craterSeed?: number): void {
    const pose = this.decalPose(mv.mesh, worldPoint, worldNormal, 0.0025)
    if (!pose) return
    const { s, pos, quat, face } = pose
    const work = (mv.host ? mv.host.work : mv.work) as Float32Array | undefined
    if (work && mv.touched) {
      const ln = worldNormal.clone().transformDirection(this.m4.copy(mv.mesh.matrixWorld).invert()).normalize()
      let minDistSq = Infinity
      let nearestDisp = 0
      const from = mv.range ? mv.range[0] * 3 : 0
      const to = mv.range ? mv.range[1] * 3 : work.length
      for (let i = from; i < to; i += 3) {
        const dx = work[i]! - pos.x
        const dy = work[i + 1]! - pos.y
        const dz = work[i + 2]! - pos.z
        const d2 = dx * dx + dy * dy + dz * dz
        if (d2 < minDistSq) {
          minDistSq = d2
          nearestDisp = dx * ln.x + dy * ln.y + dz * ln.z
        }
      }
      if (minDistSq < (0.06 / s) ** 2 && nearestDisp < 0) {
        pos.addScaledVector(ln, nearestDisp)
      }
    }
    const ragged = raggedSeed === undefined ? undefined : raggedHoleGeometry(this.THREE, raggedSeed)
    const disc = new this.THREE.Mesh(ragged ?? this.kit.discGeometry(), this.kit.discMaterial())
    disc.position.copy(pos)
    disc.quaternion.copy(quat)
    disc.scale.setScalar((Math.max(0.004, diameter) * 0.5 * 1.25) / s)
    // the round's pit in broken material (masonry, concrete) is as ragged as the crater round it, never a punched disc
    if (!ragged && craterSeed !== undefined) this.shapeCrater(disc, craterSeed, (Math.max(0.004, diameter) * 0.5 * 1.25) / s)
    disc.renderOrder = 2
    const fitted = this.conformed(mv, disc, { ...(ragged ? { base: ragged } : craterSeed !== undefined ? { base: disc.geometry } : {}), lift: 0.0025, face })
    if (fitted) {
      ragged?.dispose()
      disc.geometry = fitted
    }
    const own = fitted ?? ragged
    this.addDecal(mv, own ? { obj: disc, geometry: own, lift: 0.0025 } : { obj: disc, lift: 0.0025 })
  }

  /** The shadow in the middle of a gap a unit left (`addSpall` is its broken rim), half a millimetre over the rim so the two never fight for the same depth. */
  addGapShadow(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, radius: number, color: number, seed?: number): void {
    this.addPatch(mv, { worldPoint, worldNormal, radius: Math.max(0.005, radius), color, lift: 0.002, seed, order: GAP_SHADOW_ORDER })
  }

  /**
   * A patch where a surface coat came off, in the colour of the core under it; drawn under the bullet holes. With the shot's `seed` it is a ragged crater turned,
   * stretched and sized by it (`crater-look.ts`), never the same disc for every round.
   */
  addSpall(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, radius: number, color: number, seed?: number): void {
    this.addPatch(mv, { worldPoint, worldNormal, radius: Math.max(0.01, radius), color, lift: 0.0015, seed, order: 1 })
  }

  private addPatch(mv: MeshVis, look: { worldPoint: THREE_NS.Vector3; worldNormal: THREE_NS.Vector3; radius: number; color: number; lift: number; seed: number | undefined; order: number }): void {
    try {
      this.layPatch(mv, look)
    } finally {
      if (!this.rebuildBatch) this.dropRead()
    }
  }

  private layPatch(mv: MeshVis, look: { worldPoint: THREE_NS.Vector3; worldNormal: THREE_NS.Vector3; radius: number; color: number; lift: number; seed: number | undefined; order: number }): void {
    const pose = this.decalPose(mv.mesh, look.worldPoint, look.worldNormal, look.lift)
    if (!pose) return
    const { s, pos, quat, face } = pose
    const disc: THREE_NS.Mesh = new this.THREE.Mesh(this.kit.discGeometry(), this.kit.patchMaterial(look.color))
    disc.position.copy(pos)
    disc.quaternion.copy(quat)
    disc.scale.setScalar(look.radius / s)
    if (look.seed !== undefined) this.shapeCrater(disc, look.seed, look.radius / s)
    disc.renderOrder = look.order
    const fitted = this.conformed(mv, disc, { ...(look.seed !== undefined ? { base: disc.geometry } : {}), lift: look.lift, face })
    if (fitted) disc.geometry = fitted
    else this.keepOnFace(mv.mesh, disc, look.worldNormal)
    this.addDecal(mv, fitted ? { obj: disc, geometry: fitted, lift: look.lift } : { obj: disc, lift: look.lift })
  }

  /**
   * A flat patch laid near the edge of a face (a crater at the corner of a pillar) is drawn in until its rim is on the face: each of `RIM_PROBES` points round its
   * rim is looked for on the drawn face (`onFaceHit`), and the patch shrinks by the least share of its way out that lands there, never past `RIM_LEAST`. A patch
   * standing out past the edge of what it marks hangs in the air (bugs-rua R34). Once per mark, never per frame.
   */
  private keepOnFace(mesh: Mesh, disc: THREE_NS.Mesh, worldNormal: THREE_NS.Vector3): void {
    mesh.updateWorldMatrix(true, false)
    disc.updateMatrix()
    const toWorld = this.conform.toWorld.multiplyMatrices(mesh.matrixWorld, disc.matrix)
    let share = 1
    for (let k = 0; k < RIM_PROBES; k++) {
      const a = (k / RIM_PROBES) * Math.PI * 2
      for (const step of RIM_SHARES) {
        if (step >= share) continue
        const rim = this.conform.at.set(Math.cos(a) * share, Math.sin(a) * share, 0).applyMatrix4(toWorld)
        if (this.onFaceHit(mesh, rim, worldNormal).drawn) break
        share = step
      }
    }
    if (share < 1) disc.scale.set(disc.scale.x * share, disc.scale.y * share, disc.scale.z)
  }

  /** Draws `disc` (laid facing its +z, `radius` across in its mesh's units) as the crater of the shot `seed`: one of the shared ragged outlines, turned, stretched and sized by it. */
  private shapeCrater(disc: THREE_NS.Mesh, seed: number, radius: number): void {
    const pose = craterPose(seed)
    disc.geometry = this.kit.craterGeometry(pose.variant)
    disc.scale.set(radius * pose.size * pose.across, radius * pose.size * pose.along, radius)
    disc.quaternion.multiply(this.craterTurn.setFromAxisAngle(this.zAxis, pose.turn))
  }

  /** A tear in a coat that tears (`cloth-tear.ts`); a tear the world widened at the same place replaces the one drawn there and grows from its outline. */
  addTear(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, look: TearLook): void {
    const pose = this.decalPose(mv.mesh, worldPoint, worldNormal, 0.0015)
    if (!pose) return
    const { s, pos, quat } = pose
    const i = mv.decals.findIndex((d) => sameTear(d.obj, pos, quat, 0.001 / s))
    const previous = i < 0 ? undefined : mv.decals.splice(i, 1)[0]
    if (previous) this.disposeDecal(previous)
    const tear = tearDecal(this.THREE, this.kit.tearMaterial(), { look: { ...look, radius: Math.max(0.003, look.radius) / s }, pos, quat, previous: previous?.obj })
    this.addDecal(mv, { obj: tear, geometry: tear.geometry })
  }

  /**
   * A round's mark on sheet metal, drawn as the kit draws it on a vehicle's skin (`holeMarkGeometry` / `holeMarkMaterial` of `game-vehicles`: the bowl disc and the texture of its
   * style, one per material): the same hole on a car door, a gate leaf or an appliance. `along` (world) is the round's path, which a gouge lies along.
   */
  addBulletMark(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, mark: BulletMark): void {
    const pose = this.decalPose(mv.mesh, worldPoint, worldNormal, 0.0025)
    if (!pose) return
    const { s, pos, quat } = pose
    const T = this.THREE
    const across = Math.max(HOLE_MIN_MARK, mark.look.markDiameter) / 2 / s
    const disc = new T.Mesh(holeMarkGeometry(T), holeMarkMaterial({ THREE: T, document: globalThis.document }, mark.material, mark.look.style))
    disc.position.copy(pos)
    disc.quaternion.copy(quat)
    if (mark.along) {
      // the mark's x axis lies along the round's path over the face: turn it about the normal from where the face's own turn left it
      const ln = new T.Vector3(0, 0, 1).applyQuaternion(quat)
      const want = mark.along.clone().transformDirection(this.m4.copy(mv.mesh.matrixWorld).invert())
      want.addScaledVector(ln, -want.dot(ln))
      if (want.lengthSq() > 1e-8) {
        const x = new T.Vector3(1, 0, 0).applyQuaternion(quat)
        const turn = Math.atan2(new T.Vector3().crossVectors(x, want).dot(ln), x.dot(want))
        disc.quaternion.multiply(this.craterTurn.setFromAxisAngle(this.zAxis, turn))
      }
    }
    disc.scale.set(across * mark.look.elongation, across, 1)
    disc.renderOrder = 2
    disc.userData.bulletMark = mark.look.style
    this.addDecal(mv, { obj: disc })
  }

  /** A star of jagged lines: `rays` rays up to `length` metres, seeded so the same event always draws the same star. */
  addCrack(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, rays: number, length: number, color: number, seed: number): void {
    const pose = this.decalPose(mv.mesh, worldPoint, worldNormal, 0.002)
    if (!pose) return
    const { s, pos, quat } = pose
    const rnd = createRng(seed)
    const verts: number[] = []
    const n = clamp(Math.round(rays), 3, 16)
    const L = Math.max(0.02, length) / s
    for (let r = 0; r < n; r++) {
      let ang = (r / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5
      let x = 0
      let y = 0
      const segs = 3
      const total = L * (0.6 + 0.4 * rnd())
      for (let k = 0; k < segs; k++) {
        const step = (total / segs) * (0.7 + 0.6 * rnd())
        ang += (rnd() - 0.5) * 0.45
        const nx = x + Math.cos(ang) * step
        const ny = y + Math.sin(ang) * step
        verts.push(x, y, 0, nx, ny, 0)
        if (k > 0 && rnd() < 0.5) {
          const ba = ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5)
          const bl = step * (0.6 + 0.6 * rnd())
          verts.push(nx, ny, 0, nx + Math.cos(ba) * bl, ny + Math.sin(ba) * bl, 0)
        }
        x = nx
        y = ny
      }
    }
    // a faint ring around the impact
    const ringR = L * 0.12
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2
      const a1 = ((k + 1) / 8) * Math.PI * 2
      if (rnd() < 0.75) verts.push(Math.cos(a0) * ringR, Math.sin(a0) * ringR, 0, Math.cos(a1) * ringR, Math.sin(a1) * ringR, 0)
    }
    const geo = new this.THREE.BufferGeometry()
    geo.setAttribute('position', new this.THREE.Float32BufferAttribute(verts, 3))
    const lines = new this.THREE.LineSegments(geo, this.kit.lineMaterial(color))
    lines.position.copy(pos)
    lines.quaternion.copy(quat)
    lines.renderOrder = 2
    this.addDecal(mv, { obj: lines, geometry: geo })
  }

  /**
   * A stair-step crack through the joints of a wall (settlement): from `worldPoint` on the face whose outward normal is `worldNormal`, climbing toward
   * `worldToward` (the side that went down) one unit at a time, `width` metres wide at its start. A strip of triangles in the mesh's space, owned by the
   * part's marks: it goes with them (cleared, restored, disposed).
   */
  addStairCrack(mv: MeshVis, worldPoint: THREE_NS.Vector3, worldNormal: THREE_NS.Vector3, worldToward: THREE_NS.Vector3, spec: { length: number; step: readonly [number, number]; width: number; color: number; seed: number }): void {
    const mesh = mv.mesh
    mesh.updateWorldMatrix(true, false)
    const n = worldNormal.clone().normalize()
    const up = new this.THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize()
    const side = worldToward.clone().addScaledVector(n, -worldToward.dot(n)).addScaledVector(up, -worldToward.dot(up))
    if (side.lengthSq() < 1e-8) side.crossVectors(up, n)
    side.normalize()
    const start = this.onFace(mesh, worldPoint, n).clone().addScaledVector(n, STAIR_CRACK_LIFT)
    const flat = stairCrackStrip(stairCrackPath({ length: spec.length, step: spec.step, seed: spec.seed }), spec.width, STAIR_CRACK_TAPER)
    // the strip is wound counter-clockwise from side x up; it has to face out of the wall
    const flip = new this.THREE.Vector3().crossVectors(side, up).dot(n) < 0
    const verts: number[] = []
    const point = this.a
    for (let i = 0; i < flat.length; i += 6) {
      const order = flip ? [0, 2, 1] : [0, 1, 2]
      for (const k of order) {
        point.copy(start).addScaledVector(side, flat[i + k * 2]!).addScaledVector(up, flat[i + k * 2 + 1]!)
        mesh.worldToLocal(point)
        verts.push(point.x, point.y, point.z)
      }
    }
    const geo = new this.THREE.BufferGeometry()
    geo.setAttribute('position', new this.THREE.Float32BufferAttribute(verts, 3))
    const strip = new this.THREE.Mesh(geo, this.kit.patchMaterial(spec.color))
    strip.renderOrder = 2
    this.addDecal(mv, { obj: strip, geometry: geo })
  }

  // ------------------------------------------------------------------------------------------------------------------------------------
  // Settlement
  // ------------------------------------------------------------------------------------------------------------------------------------

  /**
   * Moves the part's vertices and its marks down by `dropAt(world point)` metres (negative: up), where each of them is: a part that settled more at
   * one end tilts. Writes the geometry unless `write` is false (several parts of one merged mesh are then written once by `commit`).
   */
  sink(mv: MeshVis, dropAt: (world: THREE_NS.Vector3) => number, write = true, toward?: THREE_NS.Vector3): boolean {
    if (!this.ownGeometry(mv)) return false
    const mesh = mv.mesh
    mesh.updateWorldMatrix(true, false)
    const scale = mesh.matrixWorld.getMaxScaleOnAxis() || 1
    const down = (toward ? this.b.copy(toward) : this.b.set(0, -1, 0)).transformDirection(this.m4.copy(mesh.matrixWorld).invert())
    const work = (mv.host ? mv.host.work : mv.work) as Float32Array
    const from = mv.range ? mv.range[0] * 3 : 0
    const to = mv.range ? mv.range[1] * 3 : work.length
    const point = this.a
    for (let i = from; i < to; i += 3) {
      const d = dropAt(point.set(work[i]!, work[i + 1]!, work[i + 2]!).applyMatrix4(mesh.matrixWorld)) / scale
      work[i] += down.x * d
      work[i + 1] += down.y * d
      work[i + 2] += down.z * d
    }
    for (const decal of mv.decals) decal.obj.position.addScaledVector(down, dropAt(decal.obj.getWorldPosition(point)) / scale)
    mv.touched = true
    this.reshaped(mv)
    if (write) this.commit(mv)
    return true
  }

  /** Writes what `sink` moved into the geometry. */
  commit(mv: MeshVis): void {
    const pos = positionAttr(mv.mesh.geometry)
    if (pos) this.writePositions(mv, pos)
  }

  // ------------------------------------------------------------------------------------------------------------------------------------
  // Char and heat glow
  // ------------------------------------------------------------------------------------------------------------------------------------

  setChar(pv: PartVis, char: number, charColor: number): void {
    if (Math.abs(char - pv.charApplied) < 0.004) return
    pv.charApplied = char
    const target = new this.THREE.Color(charColor)
    for (const mv of pv.meshes) {
      if (mv.host) {
        mv.charK = clamp(char, 0, 1)
        mv.charHex = charColor
        this.paint(mv)
        continue
      }
      this.ownMaterial(mv)
      const mats = materialsOf(mv.mesh.material)
      mats.forEach((m, i) => {
        const c = colorOf(m)
        const base = mv.baseColors?.[i]
        if (c && base) c.copy(base).lerp(target, clamp(char, 0, 1))
      })
    }
  }

  /** Emissive glow of a hot part. `temperature` below the glow threshold switches it off. */
  setGlow(pv: PartVis, temperatureC: number): void {
    const hex = heatColor(temperatureC)
    const key = hex === 0 ? 0 : Math.round(temperatureC / 5) * 5
    if (key === pv.glowApplied) return
    pv.glowApplied = key
    const intensity = hex === 0 ? 0 : clamp(0.35 + (temperatureC - 450) / 900, 0, 1.4)
    for (const mv of pv.meshes) {
      if (mv.host) {
        mv.glowHex = hex
        mv.glowK = intensity
        this.paint(mv)
        continue
      }
      this.ownMaterial(mv)
      for (const m of materialsOf(mv.mesh.material)) {
        const e = (m as THREE_NS.MeshStandardMaterial).emissive
        if (e && (e as THREE_NS.Color).isColor) {
          e.setHex(hex)
          ;(m as THREE_NS.MeshStandardMaterial).emissiveIntensity = intensity
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------------------------------------
  // Melt
  // ------------------------------------------------------------------------------------------------------------------------------------

  /** Sag the part: shorter in Y (down to 25 %), a bit wider, vertices pushed down with noise, the bottom stays put. */
  setMelt(pv: PartVis, melt: number): void {
    const m = clamp(melt, 0, 1)
    if (Math.abs(m - pv.meltApplied) < 0.01) return
    pv.meltApplied = m
    for (const mv of pv.meshes) {
      const mesh = mv.mesh
      if (mv.host) {
        // a range of a shared mesh cannot scale the mesh: squash and widen its own vertices
        mv.meltApplied = m
        mv.touched = true
        this.reshaped(mv)
        if (!(this.lowQuality && this.vertexCount(mv) > 20000) && this.ownGeometry(mv)) this.rebuildHost(mv.host)
        continue
      }
      if (mv.meltApplied === 0 && m > 0) {
        mesh.updateWorldMatrix(true, false)
        mv.bottomY = this.box.setFromObject(mesh).min.y
      }
      mv.meltApplied = m
      mv.moved = true
      const sy = lerp(1, 0.25, m)
      const sxz = 1 + 0.18 * m
      mesh.scale.set(mv.origScale.x * sxz, mv.origScale.y * sy, mv.origScale.z * sxz)
      mesh.position.copy(mv.origPosition)
      mesh.updateWorldMatrix(true, false)
      const bottom = this.box.setFromObject(mesh).min.y
      const dy = mv.bottomY - bottom
      if (Math.abs(dy) > 1e-6 && mesh.parent) {
        mesh.parent.updateWorldMatrix(true, false)
        const inv = this.m4.copy(mesh.parent.matrixWorld).invert()
        this.a.set(0, dy, 0).applyMatrix4(inv)
        this.b.set(0, 0, 0).applyMatrix4(inv)
        mesh.position.copy(mv.origPosition).add(this.a.sub(this.b))
      }
      if (!(this.lowQuality && this.vertexCount(mv) > 20000) && this.ownGeometry(mv)) {
        this.reshaped(mv)
        this.writePositions(mv, positionAttr(mesh.geometry) as THREE_NS.BufferAttribute)
      }
    }
  }

  // ------------------------------------------------------------------------------------------------------------------------------------
  // Visibility and restore
  // ------------------------------------------------------------------------------------------------------------------------------------

  hide(pv: PartVis, reason: PartVis['gone']): void {
    pv.gone = reason
    for (const mv of pv.meshes) {
      if (!mv.host || mv.loose) {
        mv.mesh.visible = false
        mv.hidden = true
        continue
      }
      // a range of a shared mesh: collapse its vertices to a point and hide what was drawn on it
      mv.hidden = true
      for (const d of mv.decals) d.obj.visible = false
      this.collapse(mv)
    }
  }

  // ------------------------------------------------------------------------------------------------------------------------------------
  // Parts drawn by a vertex range of a merged mesh
  // ------------------------------------------------------------------------------------------------------------------------------------

  /** Collapse the part's vertices in the merged mesh to one point (its triangles become degenerate and vanish). */
  private collapse(mv: MeshVis): void {
    if (!mv.merged || !this.ownHostGeometry(mv.merged.host)) return
    mv.collapsed = true
    mv.touched = true
    this.reshaped(mv)
    this.rebuildHost(mv.merged.host, true)
  }

  /** Within a batch (`batchRebuilds`): the merged meshes written once already, and whether a change since is still to be written. */
  private rebuildBatch: Map<HostVis, { stale: boolean; urgent: boolean }> | null = null
  /** Within a batch: the tubes asked to be drawn again with new gaps (`deferTube`), each built once at its end, the latest ask of each. */
  private readonly tubeBuilds = new Map<MeshVis, () => void>()

  /** Builds the tube of `mv` again (`build`): at once outside a batch, once at the end of it within one (`batchRebuilds`), or when `flushTubes` asks for it before. */
  deferTube(mv: MeshVis, build: () => void): void {
    if (!this.rebuildBatch) {
      this.redrawTube(mv, build)
      return
    }
    this.tubeBuilds.set(mv, build)
  }

  /** The tube of `mv` drawn anew by `draw`, and the marks laid on what it drew before that no longer lie on the face (`dropLooseMarks`). */
  private redrawTube(mv: MeshVis, draw: () => unknown): void {
    const before = mv.mesh.geometry
    const under = mv.decals.length > 0 ? mv.decals.map((decal) => this.faceUnder(mv, decal)) : null
    draw()
    if (under && mv.mesh.geometry !== before) this.dropLooseMarks(mv, under)
  }

  /**
   * How far behind each point of a mark, along its normal, the mesh's drawn face lies (metres; Infinity with no face within `DECAL_SNAP`): its middle and its outline
   * (the corners and the middles of the sides of its drawing's box on its face), so a mark whose edge only reaches over a crater is seen there too. With `tube`, the face
   * of that tube asked of the mesh and not drawn (`raycastTubeAsked`).
   */
  private faceUnder(mv: MeshVis, decal: Decal, tube?: TubeData): number[] {
    const mesh = mv.mesh
    mesh.updateWorldMatrix(true, false)
    const obj = decal.obj
    obj.updateMatrix()
    const drawn = (obj as Mesh).geometry ?? decal.geometry
    if (drawn && !drawn.boundingBox) drawn.computeBoundingBox()
    const box = drawn?.boundingBox
    const spots: Array<readonly [number, number]> = [[0, 0]]
    if (box && !box.isEmpty()) {
      const xs = [box.min.x, (box.min.x + box.max.x) / 2, box.max.x], ys = [box.min.y, (box.min.y + box.max.y) / 2, box.max.y]
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) spots.push([xs[i]!, ys[j]!])
    }
    this.b.set(0, 0, 1).applyQuaternion(obj.quaternion).transformDirection(mesh.matrixWorld)
    const back = this.b.clone().negate()
    return spots.map(([x, y]) => {
      this.a.set(x, y, 0).applyMatrix4(obj.matrix).applyMatrix4(mesh.matrixWorld)
      this.ray.set(this.a.addScaledVector(this.b, DECAL_SNAP), back)
      this.ray.near = 0
      this.ray.far = 2 * DECAL_SNAP
      const hits: THREE_NS.Intersection[] = []
      if (tube) this.raycastTubeAsked(mv, this.ray, hits, tube)
      else this.meshRays.raycast(mesh, this.ray, hits)
      return hits.reduce((best, h) => Math.min(best, h.distance - DECAL_SNAP), Infinity)
    })
  }

  /**
   * The marks of a mesh drawn anew as a tube that no longer lie on its face (`under`: where the face lay behind each point of each before): a mark laid on the wall as it
   * was drawn (a spall of the world, a crater's shadow) before a crater or a block asked of it in the same frame, or still in a worker, was drawn, and the face under it
   * sank or opened since. One with any point (its middle or its outline) whose face moved more than `LOOSE_MARK_REACH` goes (the crater drawn in the wall is the mark
   * there now): nothing hangs in the air over a hole, not even the edge of a mark (CLAUDE.md §12). With `tube`, the face now is that of the tube asked and not drawn yet.
   */
  private dropLooseMarks(mv: MeshVis, under: ReadonlyArray<readonly number[]>, tube?: TubeData): void {
    const kept = mv.decals.slice()
    for (let i = kept.length - 1; i >= 0; i--) {
      const decal = kept[i]!
      const before = under[i]!
      const now = this.faceUnder(mv, decal, tube)
      if (now.every((d, k) => d === before[k] || Math.abs(d - before[k]!) <= LOOSE_MARK_REACH)) continue
      this.disposeDecal(decal)
      mv.decals.splice(mv.decals.indexOf(decal), 1)
    }
  }

  /**
   * The coordinator a batch's tubes are drawn in (`shapes.tube`, CLAUDE.md §14): at its end each is handed to a worker instead of built here, the mesh drawing what it drew
   * until the arrays come back (`takeTubes`). Null: built here at the end of the batch, as always.
   */
  tubeWorkers: WorkerCoordinator | null = null
  /** The tubes handed to the workers and not drawn yet (`sendTubes`), the latest ask of each mesh. */
  private readonly tubeJobs = new Map<MeshVis, TubeJobState>()

  /** Whether tubes are asked and not drawn yet: held by a batch (`deferTube`) or in the workers (`sendTubes`). */
  holdsTubes(): boolean {
    return this.tubeBuilds.size > 0 || this.tubeJobs.size > 0
  }

  /** Builds now the tubes asked and not drawn yet (those of `meshes` only, when given), here, the workers' jobs dropped: something is about to read or replace their geometry. */
  flushTubes(meshes?: readonly MeshVis[]): void {
    // called on every round the world traces (`traceSurface`): nothing waiting allocates nothing
    if (this.tubeBuilds.size === 0 && this.tubeJobs.size === 0) return
    for (const [mv, build] of [...this.tubeBuilds]) {
      if (meshes && !meshes.includes(mv)) continue
      this.tubeBuilds.delete(mv)
      this.redrawTube(mv, build)
    }
    this.settleTubeJobs(meshes)
  }

  /**
   * Draws now the tubes of `meshes` (all, when not given) still in the workers, not those a running batch holds: the drawing is then the one it is with no worker, where
   * each batch's tubes were built at its end. For what reads the drawn faces and must not depend on when a worker answers (a round's exit on the wall, the low points and
   * solids read from a geometry, CLAUDE.md §14).
   */
  settleTubeJobs(meshes?: readonly MeshVis[]): void {
    if (this.tubeJobs.size === 0) return
    for (const [mv, job] of [...this.tubeJobs]) {
      if (meshes && !meshes.includes(mv)) continue
      this.dropTube(mv)
      // arrays already back for the tube asked are drawn as they are: the same bytes, no build
      const arrays = mv.pendingTube === job.tube ? job.arrays : null
      this.redrawTube(mv, arrays ? () => takeTube(this.THREE, mv, job.tube, arrays) : () => buildTube(this.THREE, mv))
    }
  }

  /** The end of a batch: each tube it holds is handed to the workers (`tubeWorkers`), or built here without them. */
  private sendTubes(): void {
    for (const [mv, build] of [...this.tubeBuilds]) {
      this.tubeBuilds.delete(mv)
      const tube = mv.pendingTube
      if (!this.tubeWorkers || !tube) {
        this.redrawTube(mv, build)
        continue
      }
      // one tube of a mesh in the workers at a time: an ask that comes while one is there waits for its answer (only the latest ask is sent then, `takeTubes`) and
      // never cancels it, so a burst faster than the worker still draws its craters as the answers come (CLAUDE.md §12, §14)
      const running = this.tubeJobs.get(mv)
      // the marks the tube asked leaves off its face go now, as they go when it is built here at the end of the batch (`redrawTube`), not when a worker answers: the face
      // before is the one drawn with no worker (the latest tube asked of the mesh, `TubeJobState.latest`), so none hangs over a crater asked meanwhile (CLAUDE.md §12, §14)
      if (mv.decals.length > 0) this.dropLooseMarks(mv, mv.decals.map((decal) => this.faceUnder(mv, decal, running?.latest)), tube)
      if (running) {
        if (running.queued < 0) running.queued = 0
        running.latest = tube
        continue
      }
      this.sendTube(mv, tube, 0)
    }
  }

  /** `tube` handed to the workers for `mv`, the oldest of its craters not drawn yet asked `waited` updates ago. */
  private sendTube(mv: MeshVis, tube: TubeData, waited: number): void {
    const { gaps, ...shape } = tube
    const job: TubeJobState = { tube, latest: tube, abort: new AbortController(), waited, queued: -1, arrays: null, failed: false, due: false }
    this.tubeJobs.set(mv, job)
    this.tubeWorkers!.run(shapesTubeKind, gaps ? { shape, gaps } : { shape }, job.abort.signal).then(
      (arrays) => {
        job.arrays = arrays
      },
      () => {
        job.failed = true
      },
    )
  }

  /** The job of `mv` in the workers dropped (its answer thrown away when it comes). */
  private dropTube(mv: MeshVis): void {
    const job = this.tubeJobs.get(mv)
    if (!job) return
    this.tubeJobs.delete(mv)
    if (job.due) this.overdueTubes.splice(this.overdueTubes.indexOf(mv), 1)
    job.abort.abort()
  }

  /** The tubes past their kind's `latencyFrames` with no answer (or whose worker failed), in the order they fell due: each is one unit of `tubeQueue`. */
  private readonly overdueTubes: MeshVis[] = []
  /** Whether a frame budget runs `tubeQueue`; with none, `takeTubes` builds one overdue tube an update. */
  private isTubeQueueAttached = false
  /**
   * The overdue tubes as a `DeferredQueue` for the host's frame budget (id `destruction.tubes`), one tube built per unit, so the tubes of a batch that fall due together are
   * spread over frames within the budget instead of built all in one frame. The worker's answer, when it comes before a tube's turn, is still drawn instead.
   */
  readonly tubeQueue: DeferredQueue = {
    id: DEFERRED_QUEUE_ID.DESTRUCTION_TUBES,
    pending: () => this.overdueTubes.length,
    run: (deadline, clock) => {
      let ran = 0
      while (this.overdueTubes.length > 0) {
        this.buildOverdue()
        ran++
        if (clock() >= deadline) break
      }
      return ran
    },
    flush: () => {
      while (this.overdueTubes.length > 0) this.buildOverdue()
    },
    attach: () => {
      this.isTubeQueueAttached = true
    },
    detach: () => {
      this.isTubeQueueAttached = false
    },
  }

  /** The updates a tube may wait for its worker: `latencyFrames` of `shapes.tube` as this coordinator runs it (a game changes it by id, CLAUDE.md §14). */
  private tubeDueFrames(): number {
    return (this.tubeWorkers ? this.tubeWorkers.scheduleOf(shapesTubeKind).latencyFrames : shapesTubeKind.latencyFrames) ?? 1
  }

  /** The first overdue tube drawn: from its arrays if they came back meanwhile, else built here. */
  private buildOverdue(): void {
    const mv = this.overdueTubes[0]!
    const job = this.tubeJobs.get(mv)!
    this.dropTube(mv)
    // (the answer of an older ask than the latest is not what the mesh is to draw: the latest is built)
    const arrays = mv.pendingTube === job.tube ? job.arrays : null
    this.redrawTube(mv, arrays ? () => takeTube(this.THREE, mv, job.tube, arrays) : () => buildTube(this.THREE, mv))
  }

  /**
   * Once an update, before anything reads the meshes: each tube whose arrays came back is drawn with them (`takeTube`: the same geometry built here); one the mesh was asked
   * again or restored since is thrown away; one whose worker failed, or that waited its kind's `latencyFrames` updates, joins `tubeQueue` (with no frame budget running it,
   * one of them is built here each update).
   */
  takeTubes(): void {
    // called every update: nothing in the workers allocates nothing
    if (this.tubeJobs.size === 0) return
    const due = this.tubeDueFrames()
    for (const [mv, job] of [...this.tubeJobs]) {
      const latest = mv.pendingTube
      if (!latest) {
        this.dropTube(mv)
        continue
      }
      if (job.queued >= 0) job.queued++
      if (job.arrays) {
        const arrays = job.arrays
        this.dropTube(mv)
        if (latest === job.tube) {
          this.redrawTube(mv, () => takeTube(this.THREE, mv, job.tube, arrays))
          continue
        }
        // the answer of an ask the mesh was asked again since: drawn (its craters show now), and the latest ask sent, as old as the first that waited for it
        const { gaps, ...shape } = job.tube
        this.redrawTube(mv, () => swapGeometry(mv, tubeGeometryOf(this.THREE, arrays, shape, gaps)))
        this.sendTube(mv, latest, Math.max(0, job.queued))
        continue
      }
      if (job.due || (!job.failed && ++job.waited <= due)) continue
      job.due = true
      this.overdueTubes.push(mv)
    }
    if (!this.isTubeQueueAttached && this.overdueTubes.length > 0) this.buildOverdue()
  }

  /** Plain tubes of the tubes asked (their shapes with no gaps), for what reads a tube's place and not its drawing (`tubeShapeOf`). Never drawn: nothing on the GPU to free. */
  private readonly plainTubes = new WeakMap<TubeData, THREE_NS.BufferGeometry>()
  /** The meshes with a reader of their tube asked, the one read last at the end (`tubeReaderOf`): never more than `TUBE_READERS`. */
  private readonly tubeReaders: MeshVis[] = []

  /**
   * What a mesh's place is read from: for a mesh drawn as a tube, the plain tube of its shape (game-shapes-three `tubeGeometry` with no gaps; the gaps only ever sink its faces
   * into the wall, so its box is the drawing's), the same whether its broken drawing is built yet or still in a worker; else its geometry. Its box and the outline a piece
   * rolls on are read from this, so the bodies a broken tube makes are the same with or without workers (CLAUDE.md §14).
   */
  shapeGeometryOf(mv: MeshVis): THREE_NS.BufferGeometry {
    const tube = tubeDataOf(mv)
    if (!tube) return mv.mesh.geometry
    let plain = this.plainTubes.get(tube)
    if (!plain) {
      const { gaps: _gaps, ...shape } = tube
      plain = tubeGeometry(this.THREE, shape)
      this.plainTubes.set(tube, plain)
    }
    return plain
  }

  /**
   * Runs `work`, writing a merged mesh into its geometry for the first change it sees and once more at the end if others followed, not once per change. The geometry is a function of what
   * the host keeps (`work`, the collapsed ranges, the melt), so the last write is the same as the last of many; the first stays because `extract` of the next part reads the normals that write leaves.
   */
  batchRebuilds(work: () => void): void {
    if (this.rebuildBatch) {
      work()
      return
    }
    const hosts = (this.rebuildBatch = new Map<HostVis, { stale: boolean; urgent: boolean }>())
    let failure: { readonly error: unknown } | undefined
    try {
      work()
    } finally {
      this.rebuildBatch = null
      this.dropRead()
      try {
        this.sendTubes()
      } catch (error) {
        failure ??= { error }
      }
      // a host that fails to write neither skips the others nor replaces the error `work` threw
      for (const [host, state] of hosts) {
        if (!state.stale) continue
        try {
          this.writeHost(host)
        } catch (error) {
          failure ??= { error }
        }
      }
    }
    if (failure) throw failure.error
  }

  /** Write `work` into the geometry again with the melt of ranged parts and the collapsed ranges applied. */
  private rebuildHost(host: HostVis, isCollapse = false): void {
    const batch = this.rebuildBatch
    if (batch) {
      const seen = batch.get(host)
      if (seen) {
        seen.stale = true
        // a change of the part's own vertices (dent, melt) must be in the geometry before `extract` reads its normals; another part's collapse need not
        if (!isCollapse) seen.urgent = true
        return
      }
      batch.set(host, { stale: false, urgent: false })
    }
    this.writeHost(host)
  }

  /** Within a batch: writes the merged meshes with a pending change (only the `urgent` ones, or every stale one), so a read of the geometry sees what a write per change would have left. */
  private flushRebuilds(onlyUrgent: boolean, mesh?: Mesh): void {
    const batch = this.rebuildBatch
    if (!batch) return
    for (const [key, state] of batch) {
      if (!state.stale || (onlyUrgent && !state.urgent) || (mesh && key.mesh !== mesh)) continue
      state.stale = false
      state.urgent = false
      this.writeHost(key)
    }
  }

  /** Within a batch: writes every merged mesh with a pending change, for a reader of the geometry's bounds that is not tied to one mesh (`shownArea`, `clipToDrawn`). */
  flushPendingRebuilds(): void {
    this.flushRebuilds(false)
  }

  private writeHost(host: HostVis): void {
    const geo = host.mesh.geometry
    const pos = positionAttr(geo)
    const work = host.work
    if (!pos || !work) return
    const arr = pos.array as unknown as Float32Array
    arr.set(work)
    collapseForeign(host.mesh, arr)
    for (const s of host.sharers) {
      if (s.merged && s.merged.host === host) {
        if (s.collapsed) this.collapseRange(arr, s.merged.range)
        else if (s.meltApplied > 0 && !s.loose) this.meltRange(arr, work, s.merged.range, s.meltApplied)
      } else if (s.host === host && s.range && s.meltApplied > 0) this.meltRange(arr, work, s.range, s.meltApplied)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    geo.boundingBox = null
    geo.boundingSphere = null
  }

  private collapseRange(arr: Float32Array, range: [number, number]): void {
    const x = arr[range[0] * 3]
    const y = arr[range[0] * 3 + 1]
    const z = arr[range[0] * 3 + 2]
    for (let i = range[0] * 3; i < range[1] * 3; i += 3) {
      arr[i] = x
      arr[i + 1] = y
      arr[i + 2] = z
    }
  }

  /** Melt of one range: shorter in Y (down to 25 %) with the bottom fixed, a bit wider around its centre, with the same noise as a whole mesh. */
  private meltRange(arr: Float32Array, work: Float32Array, range: [number, number], melt: number): void {
    let minY = Infinity
    let maxY = -Infinity
    let cx = 0
    let cz = 0
    const n = Math.max(1, range[1] - range[0])
    for (let i = range[0] * 3; i < range[1] * 3; i += 3) {
      minY = Math.min(minY, work[i + 1])
      maxY = Math.max(maxY, work[i + 1])
      cx += work[i]
      cz += work[i + 2]
    }
    cx /= n
    cz /= n
    const h = Math.max(1e-4, maxY - minY)
    const sy = lerp(1, 0.25, melt)
    const sxz = 1 + 0.18 * melt
    for (let i = range[0] * 3, v = 0; i < range[1] * 3; i += 3, v++) {
      const noise = ((Math.imul(v + 1, 2654435761) >>> 0) % 1000) / 1000
      arr[i] = cx + (work[i] - cx) * sxz
      arr[i + 2] = cz + (work[i + 2] - cz) * sxz
      arr[i + 1] = Math.max(minY, minY + (work[i + 1] - minY) * sy - noise * melt * h * 0.04)
    }
  }

  /** The colour attribute of the host's current geometry (created white when there is none) with vertex colours switched on in its material. */
  private ensureColors(host: HostVis): THREE_NS.BufferAttribute | null {
    if (!this.ownHostGeometry(host)) return null
    const geo = host.mesh.geometry
    let attr = geo.getAttribute('color') as THREE_NS.BufferAttribute | undefined
    if (!attr) {
      const n = geo.getAttribute(POS_ATTR).count
      attr = new this.THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)
      geo.setAttribute('color', attr)
    }
    if (!host.ownMat) {
      host.ownMat = true
      const src = materialsOf(host.mesh.material)
      const cloned = src.map((m) => m.clone())
      host.mesh.material = Array.isArray(host.mesh.material) ? cloned : cloned[0]
    }
    for (const m of materialsOf(host.mesh.material)) {
      if ((m as THREE_NS.MeshStandardMaterial).vertexColors !== true) {
        ;(m as THREE_NS.MeshStandardMaterial).vertexColors = true
        m.needsUpdate = true
      }
    }
    return attr
  }

  /** Colour of the part's vertices from the original colours, its char and its heat. Only the part's range is written. */
  private paint(mv: MeshVis): void {
    if (!mv.host || !mv.range || !mv.merged) return
    const idle = mv.charK <= 0 && mv.glowK <= 0
    if (idle && !mv.touched) return
    const attr = this.ensureColors(mv.host)
    if (!attr) return
    const size = attr.itemSize
    const arr = attr.array as unknown as Float32Array
    const orig = mv.merged.host.origGeometry.getAttribute('color') as THREE_NS.BufferAttribute | undefined
    const oSize = orig?.itemSize ?? 3
    const oArr = orig?.array as unknown as ArrayLike<number> | undefined
    const shift = mv.merged.range[0] - mv.range[0]
    const ch = new this.THREE.Color(mv.charHex)
    const heat = new this.THREE.Color(mv.glowHex)
    const k = clamp(mv.charK, 0, 1)
    const gk = clamp(mv.glowK, 0, 1)
    const boost = 1 + Math.max(0, mv.glowK - 1)
    for (let i = mv.range[0]; i < mv.range[1]; i++) {
      const o = (i + shift) * oSize
      let r = oArr ? oArr[o] : 1
      let g = oArr ? oArr[o + 1] : 1
      let b = oArr ? oArr[o + 2] : 1
      if (k > 0) {
        r = lerp(r, ch.r, k)
        g = lerp(g, ch.g, k)
        b = lerp(b, ch.b, k)
      }
      if (gk > 0) {
        r = lerp(r, heat.r * boost, gk)
        g = lerp(g, heat.g * boost, gk)
        b = lerp(b, heat.b * boost, gk)
      }
      arr[i * size] = r
      arr[i * size + 1] = g
      arr[i * size + 2] = b
    }
    mv.touched = true
    attr.needsUpdate = true
  }

  /**
   * Move a ranged part to a mesh of its own: the faces whose vertices all lie in its range are copied (with the current dents and colours) into a
   * new mesh that takes the merged mesh's transform and material, then attached to `group`; the range is collapsed in the merged mesh. Decals
   * go with it.
   */
  /**
   * A mesh of its own drawing the range of a ranged part as it is drawn now (the faces whose vertices all lie in it, with the current dents and colours), with the merged
   * mesh's transform and a copy of its material, added beside it; the merged mesh keeps the range.
   */
  rangeMesh(mv: MeshVis): THREE_NS.Mesh {
    const host = mv.host as HostVis
    this.flushRebuilds(true, host.mesh)
    const [v0, v1] = mv.range as [number, number]
    const src = host.mesh.geometry
    const geo = new this.THREE.BufferGeometry()
    const count = v1 - v0
    for (const name of Object.keys(src.attributes)) {
      const a = src.getAttribute(name) as THREE_NS.BufferAttribute
      if ((a as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute) continue
      const size = a.itemSize
      const from = (name === POS_ATTR ? plainPositions(host.mesh, v0, v1) ?? host.work : null) ?? (a.array as unknown as Float32Array)
      const slice = (from as unknown as { slice(a: number, b: number): ArrayLike<number> }).slice(v0 * size, v1 * size)
      const Ctor = (a.array as unknown as { constructor: new (x: ArrayLike<number>) => ArrayLike<number> }).constructor
      geo.setAttribute(name, new this.THREE.BufferAttribute(new Ctor(slice) as never, size, a.normalized))
    }
    const index = src.getIndex()
    if (index) {
      const out: number[] = []
      for (let i = 0; i + 2 < index.count; i += 3) {
        const a = index.getX(i)
        const b = index.getX(i + 1)
        const c = index.getX(i + 2)
        if (a >= v0 && a < v1 && b >= v0 && b < v1 && c >= v0 && c < v1) out.push(a - v0, b - v0, c - v0)
      }
      geo.setIndex(count > 65535 ? new this.THREE.Uint32BufferAttribute(out, 1) : new this.THREE.Uint16BufferAttribute(out, 1))
    }
    const mats = materialsOf(host.mesh.material).map((m) => m.clone())
    const loose = new this.THREE.Mesh(geo, mats[0])
    loose.name = `${host.mesh.name || 'mesh'}:${v0}-${v1}`
    loose.castShadow = host.mesh.castShadow
    loose.receiveShadow = host.mesh.receiveShadow
    loose.renderOrder = host.mesh.renderOrder
    loose.frustumCulled = host.mesh.frustumCulled
    loose.layers.mask = host.mesh.layers.mask
    loose.position.copy(host.mesh.position)
    loose.quaternion.copy(host.mesh.quaternion)
    loose.scale.copy(host.mesh.scale)
    const parent = host.mesh.parent
    if (parent) parent.add(loose)
    loose.updateMatrixWorld(true)
    return loose
  }

  /**
   * The part's vertices past a plane (world `point`, `normal` toward the side that went) put on it: a straight member's drawing (a box, a ranged part of a merged mesh)
   * ends at the plane, its end face moved onto it, and is measured so (`reshaped`). False when nothing was past it or the positions cannot be written.
   */
  flattenPast(mv: MeshVis, point: THREE_NS.Vector3, normal: THREE_NS.Vector3): boolean {
    const mesh = mv.mesh
    mesh.updateWorldMatrix(true, false)
    if (!this.ownGeometry(mv)) return false
    const toLocal = this.m4.copy(mesh.matrixWorld).invert()
    const plane = new this.THREE.Plane().setFromNormalAndCoplanarPoint(this.b.copy(normal).normalize(), this.a.copy(point)).applyMatrix4(toLocal)
    const work = (mv.host ? mv.host.work : mv.work) as Float32Array
    const from = mv.range ? mv.range[0] * 3 : 0
    const to = mv.range ? mv.range[1] * 3 : work.length
    let moved = false
    for (let i = from; i < to; i += 3) {
      const d = plane.normal.x * work[i]! + plane.normal.y * work[i + 1]! + plane.normal.z * work[i + 2]! + plane.constant
      if (d <= 0) continue
      work[i] -= plane.normal.x * d
      work[i + 1] -= plane.normal.y * d
      work[i + 2] -= plane.normal.z * d
      moved = true
    }
    if (!moved) return false
    mv.touched = true
    this.reshaped(mv)
    this.writePositions(mv, positionAttr(mesh.geometry) as THREE_NS.BufferAttribute)
    return true
  }

  extract(mv: MeshVis, group: THREE_NS.Object3D): void {
    if (!mv.host || !mv.range || !mv.merged || mv.loose) return
    const loose = this.rangeMesh(mv)
    const geo = loose.geometry
    const count = mv.range[1] - mv.range[0]
    // the merged mesh loses the range; the decals and the part's state follow the new mesh
    this.collapse(mv)
    for (const d of mv.decals) {
      d.obj.visible = true
      loose.add(d.obj)
    }
    const lp = positionAttr(geo) as THREE_NS.BufferAttribute
    const lh: HostVis = {
      mesh: loose,
      origGeometry: geo,
      origMaterial: loose.material,
      ownGeo: true,
      work: new Float32Array(lp.array as ArrayLike<number>),
      ownMat: true,
      sharers: [mv],
      seen: { attribute: lp, version: lp.version },
      collapsedSeen: [],
    }
    mv.host = lh
    mv.range = [0, count]
    mv.mesh = loose
    mv.loose = true
    mv.moved = true
    this.reshaped(mv)
    group.attach(loose)
    for (const m of materialsOf(loose.material)) m.needsUpdate = true
  }

  private restoreRanged(mv: MeshVis): void {
    const merged = mv.merged as NonNullable<MeshVis['merged']>
    const host = merged.host
    for (const d of mv.decals) this.disposeDecal(d)
    mv.decals.length = 0
    if (mv.loose) {
      const loose = mv.mesh
      loose.parent?.remove(loose)
      loose.geometry.dispose()
      for (const m of materialsOf(loose.material)) m.dispose()
      mv.host = host
      mv.range = [merged.range[0], merged.range[1]]
      mv.mesh = host.mesh
      mv.loose = false
      mv.moved = false
    }
    this.reshaped(mv)
    mv.collapsed = false
    mv.hidden = false
    mv.meltApplied = 0
    mv.charK = 0
    mv.glowK = 0
    mv.touched = false
    if (!host.ownGeo) return
    // positions and colours of the range go back to the original ones
    const work = host.work as Float32Array
    const op = basePositions(host)
    const [v0, v1] = merged.range
    if (op) work.set(op.subarray(v0 * 3, v1 * 3), v0 * 3)
    const attr = host.mesh.geometry.getAttribute('color') as THREE_NS.BufferAttribute | undefined
    if (attr) {
      const orig = host.origGeometry.getAttribute('color') as THREE_NS.BufferAttribute | undefined
      const size = attr.itemSize
      const a = attr.array as unknown as Float32Array
      for (let i = v0; i < v1; i++) {
        for (let c = 0; c < 3; c++) a[i * size + c] = orig ? orig.array[i * orig.itemSize + c] : 1
      }
      attr.needsUpdate = true
    }
    if (host.sharers.every((s) => !s.touched)) {
      host.mesh.geometry.dispose()
      host.mesh.geometry = host.origGeometry
      // the original geometry as it is now: its first positions, with what another drawing keeps collapsed
      const base = basePositions(host), back = positionAttr(host.origGeometry)
      if (base && back) {
        const arr = back.array as unknown as Float32Array
        arr.set(base)
        collapseForeign(host.mesh, arr)
        back.needsUpdate = true
      }
      host.work = null
      host.ownGeo = false
      // measured by the mesh's own positions again, from what was just written there
      host.seen = { attribute: back, version: back?.version ?? 0 }
      for (const s of host.sharers) if (s.host === host) s.shapeVersion++
      if (host.ownMat) {
        for (const m of materialsOf(host.mesh.material)) m.dispose()
        host.mesh.material = host.origMaterial
        host.ownMat = false
      }
    } else this.rebuildHost(host)
  }

  /**
   * The tube asked of `mv` and not drawn yet given up: its build at the end of the batch, its job in the workers (cancelled, the answer thrown away) and its turn in
   * `tubeQueue`. For a mesh restored or discarded: nothing is written later into a geometry no one frees, nor built for an object gone (CLAUDE.md §8).
   */
  forgetTube(mv: MeshVis): void {
    this.tubeBuilds.delete(mv)
    this.dropTube(mv)
    delete mv.pendingTube
    delete mv.tubeReader
    const at = this.tubeReaders.indexOf(mv)
    if (at >= 0) this.tubeReaders.splice(at, 1)
  }

  /**
   * A mesh made for a part that leaves for good (the side a cut parted, `Renderer.restoreHome`), before `discardObject3D` frees what it draws: its tube given up, its decals
   * and the geometry it was made with freed. Nothing is put back into it (`restoreMesh` would write its first geometry into a mesh that goes, CLAUDE.md §8).
   */
  forgetMesh(mv: MeshVis): void {
    this.forgetTube(mv)
    for (const d of mv.decals) this.disposeDecal(d)
    mv.decals.length = 0
    if (mv.ownGeo && mv.origGeometry !== mv.mesh.geometry) mv.origGeometry.dispose()
  }

  /** Bring one mesh back to how it was when it was bound. */
  restoreMesh(mv: MeshVis): void {
    this.forgetTube(mv)
    this.forgetMask(mv)
    if (mv.merged) {
      this.restoreRanged(mv)
      return
    }
    const mesh = mv.mesh
    for (const d of mv.decals) this.disposeDecal(d)
    mv.decals.length = 0
    this.reshaped(mv)
    if (mv.ownGeo) {
      mesh.geometry.dispose()
      mesh.geometry = mv.origGeometry
      mv.ownGeo = false
      mv.work = null
    }
    if (mv.ownMat) {
      for (const m of materialsOf(mesh.material)) m.dispose()
      mesh.material = mv.origMaterial
      mv.ownMat = false
      mv.baseColors = null
    }
    mesh.visible = mv.origVisible
    if (mv.origParent && mesh.parent !== mv.origParent) {
      mv.origParent.add(mesh)
      mv.moved = true
    }
    if (mv.moved) {
      mesh.position.copy(mv.origPosition)
      mesh.quaternion.copy(mv.origQuaternion)
      mesh.scale.copy(mv.origScale)
      mv.moved = false
    }
    mv.meltApplied = 0
  }

  restorePart(pv: PartVis): void {
    for (const mv of pv.meshes) this.restoreMesh(mv)
    delete pv.settled
    delete pv.sagged
    pv.charApplied = 0
    pv.glowApplied = 0
    pv.meltApplied = 0
    pv.gone = 'none'
  }

  dispose(): void {
    for (const mv of [...this.tubeJobs.keys()]) this.dropTube(mv)
    this.kit.dispose()
    this.maskKit?.dispose()
    this.maskKit = null
  }
}
