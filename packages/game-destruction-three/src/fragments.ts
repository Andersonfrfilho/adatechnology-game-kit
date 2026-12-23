import type * as THREE_NS from 'three'
import { markKitOrigin } from '@adatechnology/game-contracts'
import type { Fragment, SplitForm } from '@adatechnology/game-destruction'

import { pushFittedBoxes } from './fitted-boxes'
import { applyInverseInertia, createSupport, findSupport, inertiaAbout, SUPPORT_SHARE, turnToLanding, writeCorners } from './fragment-support'
import type { BoxHalves, Support } from './fragment-support'
import { FragmentInstances } from './fragment-instances'
import type { FragmentInstanceStats } from './fragment-instances'
import { FRAGMENT_SHAPE_VARIANTS, buildBrokenBoardGeometry, buildLumpGeometry, buildRubbleGeometry, buildSliverGeometry, buildVeneerGeometry } from './fragment-shapes'
import { buildBentSheetGeometry, buildPlateGeometry, buildStripGeometry, isThinFragment } from './fragment-shapes-thin'
import { createRng, hashString } from './math'
import { PoseTrail } from './pose-trail'
import { WEDGE_MARGIN, extentAlong, turnToFit } from './fragment-wedge'
import { clipConvex, isOverSupport, planHull } from './support-hull'
import type { PlanPoint } from './support-hull'
import type { LooseBody } from './types'

/** @internal */
export interface Live {
  mesh: THREE_NS.Mesh
  /** The surface under the fragment (ground or what is built), and where it was measured: measured again once the fragment moves off that spot. */
  floor: { x: number; z: number; y: number; ridge?: { x: number; z: number } | null; ridgeX?: number; ridgeZ?: number } | null
  home: string
  vel: THREE_NS.Vector3
  ang: THREE_NS.Vector3
  half: THREE_NS.Vector3
  baseScale: THREE_NS.Vector3
  still: number
  asleep: boolean
  /** It touched what is under it in its last step. */
  contact: boolean
  /** It met a face in its last step in a gap narrower than itself: held between the two sides (`hitWall`), turned to fit between them when it can (`wedgeNormal`). */
  wedged: boolean
  /** The normal of the face it is wedged against (`hitWall`), to look for the two sides again while it lies; null when it is not wedged. */
  wedgeNormal: readonly [number, number, number] | null
  /** The height (m) of its centre where the two sides were found. */
  wedgeY: number
  /** How far (m) from its centre each side was found. */
  wedgeReach: number
  /** How far (m) it may still be lifted out of a floor its turn to fit put a corner into: what the turn lowered its lowest point by. */
  wedgeLift: number
  /** Seconds at rest. */
  rest: number
  /** 1 while alive; counts down to 0 while shrinking away. */
  fade: number
  dying: boolean
  /** Air drag per second: a loose sheet (a page) glides and flutters down instead of dropping. */
  air: number
  /** A big one (`isBig`): it stays where it lies, and what walks steps on it or kicks it. */
  body: LooseBody | null
  /** The rigid body that moves it (`FragmentSystemOptions.rigid`), or null: it moves by the light physics. */
  rigid: RigidHandle | null
  /** What it is made of (`Fragment.material`) and its mass (kg): a round that lands on it breaks it by them (`rigidPiece`). */
  material: string
  mass: number
  /** The `update` count when it was made. */
  born: number
  /** Seconds it stays at rest before it fades (0 = forever). */
  life: number
  /** Its box in the world while it rests, for what lands on it (`pileUnder`); dropped when it wakes. */
  box?: RestingBox | undefined
  /** Creation order: the order the fragments are stepped in, kept by the awake list. */
  seq: number
  /** The `clock` after which a fragment asleep fades away (Infinity: not asleep, or it never fades). */
  deadline: number
  /** In the awake list (`FragmentSystem.active`). */
  isActive: boolean
  /** In the list of the mortal sleepers (`FragmentSystem.mortal`; entries that woke are dropped at the next scan). */
  isMortal: boolean
  /** Times it came down balanced on a ridge (`ridgeUnder`): each tries another way off it. */
  ridgeTries: number
  /** Times the way off a ridge ran into a wall and it was turned to the other side (`tipToFreeSide`), counted apart from the landings that told it a new way. */
  ridgeFlips: number
  /** The way it slides off the ridge it is balanced on, kept until it lies on something else; null when on none. */
  ridgeWay: { x: number; z: number } | null
}

/** The floor area a box covers, seen from above: a shape built from the floor images of its three half edges (x, z of each, in turn), centred on the box. */
type Shadow = readonly [number, number, number, number, number, number]

/** @internal */
export interface RestingBox {
  readonly shadow: Shadow
  readonly x: number
  readonly z: number
  readonly reachX: number
  readonly reachZ: number
  readonly top: number
  /** Its lowest point: what lies beside a fragment at the same height is not under it. */
  readonly bottom: number
  /** Height of its centre, its turn (column-major, as `rotationOf`) and half extents: where its upper face is over a point (`surfaceOver`). */
  readonly y: number
  readonly turn: readonly number[]
  readonly half: { readonly x: number; readonly y: number; readonly z: number }
}

/**
 * The top of the turned box `box` along the upright line through (`x`, `z`), or -Infinity when the line misses it. A board leaning or on its edge is as high as its
 * highest corner only at that corner; anywhere else its face is lower.
 */
/**
 * The highest of `box`'s top over the floor area a fragment covers (its shadow `mine` about (`x`, `z`)), or -Infinity over none of it: under the fragment's middle and corners,
 * and at the box's own corners that stand over that area (where the box's top is highest when the fragment covers its edge).
 */
function faceOver(box: RestingBox, mine: Shadow, x: number, z: number): number {
  let best = surfaceOver(box, x, z)
  const e = box.turn
  const h = box.half
  for (let corner = 0; corner < 8; corner++) {
    const a = corner & 1 ? 1 : -1, b = corner & 2 ? 1 : -1, c = corner & 4 ? 1 : -1
    best = Math.max(best, surfaceOver(box, x + a * mine[0] + b * mine[2] + c * mine[4], z + a * mine[1] + b * mine[3] + c * mine[5]))
    const cx = box.x + a * e[0]! * h.x + b * e[4]! * h.y + c * e[8]! * h.z
    const cz = box.z + a * e[2]! * h.x + b * e[6]! * h.y + c * e[10]! * h.z
    if (shadowsOverlap(mine, POINT, cx - x, cz - z)) best = Math.max(best, box.y + a * e[1]! * h.x + b * e[5]! * h.y + c * e[9]! * h.z)
  }
  return best
}

function surfaceOver(box: RestingBox, x: number, z: number): number {
  const e = box.turn
  const dx = x - box.x, dz = z - box.z
  let low = Number.NEGATIVE_INFINITY, high = Number.POSITIVE_INFINITY
  for (let i = 0; i < 3; i++) {
    const h = i === 0 ? box.half.x : i === 1 ? box.half.y : box.half.z
    const across = e[i * 4]! * dx + e[i * 4 + 2]! * dz
    const up = e[i * 4 + 1]!
    if (Math.abs(up) < 1e-9) {
      if (Math.abs(across) > h) return Number.NEGATIVE_INFINITY
      continue
    }
    const a = (-h - across) / up, b = (h - across) / up
    low = Math.max(low, Math.min(a, b))
    high = Math.min(high, Math.max(a, b))
  }
  return low > high ? Number.NEGATIVE_INFINITY : box.y + high
}

/** The rotation of a unit quaternion as a column-major 4×4 array, like `Matrix4.elements`. */
function rotationOf(q: THREE_NS.Quaternion): readonly number[] {
  const { x, y, z, w } = q
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
  ]
}

/** The world box of a resting fragment: its centre, how far it reaches along x and z, and its top. */
/** The floor images of the half edges of a box turned by the column-major rotation `e`. */
function shadowOf(e: ArrayLike<number>, half: { readonly x: number; readonly y: number; readonly z: number }): Shadow {
  return [e[0]! * half.x, e[2]! * half.x, e[4]! * half.y, e[6]! * half.y, e[8]! * half.z, e[10]! * half.z]
}

/** `shadowOf` written into `out`: the moving fragment asks for its own every step, against every other one. */
function shadowInto(e: ArrayLike<number>, half: { readonly x: number; readonly y: number; readonly z: number }, out: [number, number, number, number, number, number]): Shadow {
  out[0] = e[0]! * half.x
  out[1] = e[2]! * half.x
  out[2] = e[4]! * half.y
  out[3] = e[6]! * half.y
  out[4] = e[8]! * half.z
  out[5] = e[10]! * half.z
  return out
}

/** How far a shadow reaches along (nx, nz): the sum of its three half edges' projections. */
const reachAlong = (shadow: Shadow, nx: number, nz: number): number => Math.abs(nx * shadow[0] + nz * shadow[1]) + Math.abs(nx * shadow[2] + nz * shadow[3]) + Math.abs(nx * shadow[4] + nz * shadow[5])

/** The floor area a shadow covers, centred at (cx, cz): the hull of its eight corners, counter-clockwise. */
function shadowPolygon(shadow: Shadow, cx: number, cz: number): PlanPoint[] {
  const corners: PlanPoint[] = []
  for (let k = 0; k < 8; k++) {
    const a = k & 1 ? 1 : -1, b = k & 2 ? 1 : -1, c = k & 4 ? 1 : -1
    corners.push([cx + a * shadow[0] + b * shadow[2] + c * shadow[4], cz + a * shadow[1] + b * shadow[3] + c * shadow[5]])
  }
  return planHull(corners)
}

/**
 * Where a piece, with the floor shadow `mine` and its centre at the origin, touches the boxes it lies on: the corners of the areas its shadow shares with each of theirs.
 * Its centre over the hull of these is held, as a body at rest is when its centre of mass is over its contacts (a chip across a gap between two others stands).
 */
function contactsOf(mine: Shadow, under: readonly RestingBox[], x: number, z: number): PlanPoint[] {
  const own = shadowPolygon(mine, 0, 0)
  const points: PlanPoint[] = []
  for (const box of under) points.push(...clipConvex(own, shadowPolygon(box.shadow, box.x - x, box.z - z)))
  return points
}

/** Whether two shadows, `dx` and `dz` apart, share floor area: the separating axis test on the normals of the six half edges (exact for shapes made of segments). */
function shadowsOverlap(first: Shadow, second: Shadow, dx: number, dz: number): boolean {
  return !separatesAlongEdgesOf(first, first, second, dx, dz) && !separatesAlongEdgesOf(second, first, second, dx, dz)
}

/** Whether a normal of one of `axes`' half edges separates the two shadows (the half of `shadowsOverlap` for one shadow's axes; called per pair of fragments, so no array of the two). */
function separatesAlongEdgesOf(axes: Shadow, first: Shadow, second: Shadow, dx: number, dz: number): boolean {
  for (let g = 0; g < 6; g += 2) {
    const nx = -axes[g + 1]!
    const nz = axes[g]!
    if (nx * nx + nz * nz < 1e-12) continue
    if (Math.abs(dx * nx + dz * nz) > reachAlong(first, nx, nz) + reachAlong(second, nx, nz)) return true
  }
  return false
}

/** The world box of a resting fragment: its centre, how far it reaches along x and z, its top, and the floor area it really covers. Exported for tests. */
export function restingBox(f: Live): RestingBox {
  const e = rotationOf(f.mesh.quaternion)
  const { x, y, z } = f.half
  const p = f.mesh.position
  return {
    shadow: shadowOf(e, f.half),
    x: p.x,
    z: p.z,
    reachX: Math.abs(e[0]) * x + Math.abs(e[4]) * y + Math.abs(e[8]) * z,
    reachZ: Math.abs(e[2]) * x + Math.abs(e[6]) * y + Math.abs(e[10]) * z,
    top: p.y + Math.abs(e[1]) * x + Math.abs(e[5]) * y + Math.abs(e[9]) * z,
    bottom: p.y - Math.abs(e[1]) * x - Math.abs(e[5]) * y - Math.abs(e[9]) * z,
    y: p.y,
    turn: e,
    half: { x, y, z },
  }
}

/** What a fragment's resting time can depend on: the fragment (its material, size, shape) and the id of the object it came from. */
export type FragmentLifeRule = (fragment: Fragment, objectId: string) => number

/** A piece of debris moved as a rigid body (`RigidDebris`): what the fragment system reads of it. */
export interface RigidHandle {
  readonly sleeping: boolean
}

/**
 * Who moves the big debris (`isBig`, or `lasting`): the rigid bodies of the host, where a board metres long falls, leans and lies as every loose piece does. The fragment
 * system keeps the mesh, its budget and its life; the body writes the mesh's position and turn.
 */
export interface RigidDebris {
  /** The mesh becomes a body with the box `half` (m, the mesh's own axes) about its origin. */
  add(mesh: THREE_NS.Mesh, half: readonly [number, number, number], mass: number, velocity: readonly [number, number, number], angular: readonly [number, number, number]): RigidHandle
  remove(handle: RigidHandle): void
  /** Gives it this speed on the floor (m/s), as a kick does. */
  push(handle: RigidHandle, velocityX: number, velocityZ: number): void
  /** Adds this speed (m/s) and this turn (rad/s) to what it has, as a blast does. */
  shove(handle: RigidHandle, velocity: readonly [number, number, number], spin: readonly [number, number, number]): void
}

/**
 * A loose piece that moved since the last update (`FragmentSystemOptions.movers`): its parts carry what lies on or in them, and a fragment it moves into meets the face
 * that came at it, never passes through it.
 */
export interface MovingSolid {
  /** The box (world: min x, y, z, max x, y, z) it took at the last update and takes now. */
  readonly box: readonly number[]
  /** Where a point fixed to it at the last update is now: a column-major 4×4 (`Matrix4.elements`). */
  readonly delta: ArrayLike<number>
  /** The id of the object it is, for a sweep that leaves out the faces of pieces that move (`FragmentSystemOptions.sweep`). */
  readonly object?: string
  /** The first face of its parts, as they stand now, on the way from `from` along the unit `direction` within `distance`. */
  sweep(from: readonly [number, number, number], direction: readonly [number, number, number], distance: number): { point: readonly number[]; normal: readonly number[] } | null
}

export interface FragmentSystemOptions {
  /**
   * The loose pieces that moved since the last update; `surfaceAt` and `sweep` already see them where they are now. What is under a fragment inside the box of one is measured
   * each step, and its way is swept as seen from the piece: a shelf going over carries the scraps on it and a back panel coming down meets the paper under it. Default: none.
   */
  movers?: () => readonly MovingSolid[]
  /** The rigid bodies the big debris moves by. Default: none, and it moves by the light physics of the splinters, which knows no lever and no leaning. */
  rigid?: RigidDebris
  /** Keep the pose of the step before the last, to draw between it and the step's (`presentPose`). Default off: the meshes are always the step's. */
  interpolate?: boolean
  scene: THREE_NS.Scene
  groundAt: (x: number, z: number) => number
  gravity: number
  max: number
  /** Seconds a resting fragment stays before it fades (0 = forever), or a rule that gives it per fragment. */
  life: number | FragmentLifeRule
  /** How a material comes apart (`MaterialDef.splitForm`): MDF lumps and plywood veneer get shapes of their own. Default: none. */
  formOf?: (materialId: string) => SplitForm | undefined
  /**
   * The top of whatever is under (x, z) below height y: the ground, or a slab, a wall, a piece of furniture a piece of rubble lands on. Default: the
   * ground (`groundAt`). Never below `groundAt(x, z)`: a resting fragment lying on the ground under no pile casts no ray at all, since nothing under it could be lost.
   */
  surfaceAt?: (x: number, y: number, z: number) => number
  /**
   * The first face of a standing part of the world on the way from `from` along the unit `direction`, within `distance`: what a flying fragment meets (a wall, a ceiling, a
   * piece of furniture) before it gets through it. Without it a fragment flies through walls and lands on whatever lies under it inside them (the head of a door in the wall,
   * the top of a slab), left showing out of the plaster. Default: none (only what is under it stops it).
   */
  sweep?: (from: readonly [number, number, number], direction: readonly [number, number, number], distance: number, except?: readonly MovingSolid[]) => { point: readonly number[]; normal: readonly number[] } | null
  /** Whether a material crumbles (`MaterialDef.fracture` 'crumble': brick, block, concrete, plaster): its chunks are drawn broken, not as cut boxes. */
  crumbles?: (materialId: string) => boolean
  /**
   * Most fragments moving at once. Over it, the oldest that lie on what is under them and are as slow as one that settles (`isSlow`) are put to sleep where they lie at once,
   * instead of after `SETTLE_SECONDS`. Default: no limit.
   */
  maxAwake?: number
}

const BUILDERS: Record<Exclude<SharedShape, 'shard'>, (THREE: typeof THREE_NS, seed: number) => THREE_NS.BufferGeometry> = {
  sliver: buildSliverGeometry,
  lump: buildLumpGeometry,
  veneer: buildVeneerGeometry,
  board: buildBrokenBoardGeometry,
  rubble: buildRubbleGeometry,
  plate: buildPlateGeometry,
  strip: buildStripGeometry,
  sheet: buildBentSheetGeometry,
}

/** The shared shapes a fragment can take besides the box: glass shards, wood splinters, MDF lumps, plywood veneer and the torn stub of a broken board. */
type SharedShape = 'shard' | 'sliver' | 'lump' | 'veneer' | 'board' | 'rubble' | 'plate' | 'strip' | 'sheet'

/** How far (m) a fragment moves before what is under it is measured again. */
const FLOOR_REMEASURE = 0.5
/** Thickest scrap that flies as a sheet (m), its air drag (1/s) and how hard it sways (m/s²). */
const SHEET_MAX = 0.004
const SHEET_AIR = 2.5
const SHEET_SWAY = 3
/** A fragment at least this long (m) and this wide is a piece of the thing (half a board), not a splinter; a shard of glass never is. */
const BIG_LENGTH = 0.2
/** Dynamic friction of debris sliding on a floor (wood, brick, concrete or glass on concrete, tile or soil: 0.4 to 0.6). */
const DEBRIS_FRICTION = 0.5
const BIG_WIDTH = 0.03
/** The seed of the fragments' random stream (their spin and sway); `reset` takes it back here. */
const FRAGMENT_SEED = 0x51ed270b

/** Fragments asleep whose ground is looked at again each update, in turn, and how far (m) over it one may lie before it falls: the table it lay on broke. */
const SUPPORT_CHECKS = 32
const SUPPORT_GAP = 0.02
/** How far down (per metre out to it, about 8.5 degrees) a top past a pile's edge may be and still hold a fragment lying across the two (`isHeldPastEdge`). */
const HELD_SLOPE = 0.15
/** Share of its size a fragment slides on the floor it keeps before whether it lies on a ridge (`ridgeUnder`) is asked again. */
const RIDGE_RETELL = 0.1
/** How far (m) above a falling fragment's bottom a resting top may be and still be what it lands on: a step it slides up onto rather than sinks into. */
const PILE_STEP = 0.01
/**
 * How far (m) above its bottom the top of a piece it came to sideways may be and still be ridden up onto: what it slides into higher than that is the side of it, met as a
 * wall. A sliver sliding off a chip into the next one rode up the 2 mm of its side, slid off it back onto the first, and went from one to the other for good.
 */
const SIDE_STEP = 0.001
/** How far (m) before the end of its way a face must be for a fragment to have crossed it: one at the end of it is what it lies on (`keepOutOfFaces`). */
const CROSS_SKIN = 1e-4
/** How far (m) past its own reach a fragment is put out of the face it crossed: more than the renderer's 1 mm in which a read from a top looks under it (`hitWall` leaves the same). */
const CROSS_ROOM = 0.002
/** Most times a fragment is looked at again for a face on its way after being put out of one (`keepOutOfFaces`). */
const CROSS_ROUNDS = 3
/** Speed (m/s) across and turn (rad/s) a piece lying with its centre off what holds it gets each step it stays so: it slides and tips off the edge. */
const TIP_SPEED = 0.6
/** Times a chip on a ridge, its way off walled in, is turned to the other side before it is left leaning on the wall. */
const RIDGE_FLIPS = 4
const TIP_TURN = 3
/** The turn (rad) between the ways a fragment balanced on a ridge tries in turn when none of its lowest corners is over anything: the golden angle, so no two repeat. */
const RIDGE_TURN = Math.PI * (3 - Math.sqrt(5))
/** How much lower (m) the bottom of a resting piece must be than a fragment's to be under it rather than beside it. */
const SIDE_BY_SIDE = 1e-4
/** No room taken: a point, for whether a centre is over a shadow. */
const POINT: Shadow = [0, 0, 0, 0, 0, 0]

/** How many shard shapes there are; a fragment takes one by the hash of its id. */
const SHARD_SHAPES = 6

/**
 * Slowest fragment (m/s) whose way is swept for walls: a slower one moves a few centimetres a step and only what is under it matters (one lying on a floor falls g dt, a third
 * of a metre a second at 30 updates a second, into the floor every step, and the floor is the ground contact's).
 */
const SWEEP_MIN_SPEED = 1
/** Share of the speed into a face it keeps bouncing back (brick or glass off plaster: little), and of the speed along it. */
const WALL_RESTITUTION = 0.25
/** Shortest way across (m) in a step that is swept: less is a fragment lying still, whose box already keeps it off what is beside it. */
const ACROSS_MIN_STEP = 1e-4
/** How far off a face the way out of it starts (`hitWall`): past the face it was stopped on, so the sweep meets only what stands beyond it. */
const WALL_SKIN = 1e-4
const WALL_GLIDE = 0.7

/** The reach (m) of the debris the tumble of a landing was set for (a chip, a shard): a longer piece is turned less, so its end moves as fast as theirs. */
const TUMBLE_REACH = 0.1

/** Share of the speed into the floor a fragment's point of impact keeps bouncing back (brick, wood or glass on concrete: little), of its speed along the floor, and of its spin. */
const GROUND_RESTITUTION = 0.25
const GROUND_GLIDE = 0.7
const GROUND_SPIN_KEPT = 0.55
/**
 * A hit on the floor bounces it only when the rebound would lift it by more than this share of its thinnest half ((e v)² / 2 g): a lower one is not seen and it stays on the
 * floor. A share of its size, so a board ten times as big bounces as often as the small one (a speed in m/s would let the big one bounce more times).
 */
const BOUNCE_LIFT_SHARE = 0.05
/**
 * Neither the floor nor a broken piece is flat: a hit lands up to this share of the piece's longest half off the point the box would touch, so a piece coming down flat is
 * tipped a little, as much as its size and inertia give (the same share at any size: the spin it gets goes as v / L, as gravity's scaling asks).
 */
const ROUGHNESS_SHARE = 0.05
/** It is laid down on what holds it while slower than a fall of twice its longest half gives (√(4 g a)): faster, it slides on (a chip at 2 m/s, a board 2 m long at 6). */
const SETTLE_FALL_HALVES = 2
/** One balanced on a face too narrow for it (`STAND_RATIO`) or on an edge is let over: given this share more than the energy that lifts its centre over the edge, a breath. */
const NUDGE_ENERGY_SHARE = 0.1
/**
 * On other debris (a pile) a fragment keeps the pile's own rules (`restOnDebris`): this light physics knows one support under a piece, and a piece leaning on two (the pile and
 * the floor, or two pieces) cannot be tipped by its weight there. It bounces over this speed (m/s), tumbles by the speed of its end over `TUMBLE_REACH`, and is laid flat at
 * `DEBRIS_LAY_RATE` of its lean a second until its end is `LAID_GAP` (m) from lying.
 */
const DEBRIS_BOUNCE_SPEED = 0.6
const DEBRIS_LAY_RATE = 7
const LAID_GAP = 0.005

/** A fragment stays on a face other than its flattest only when that face is at least this fraction of its height across (it would tip past atan(0.6), 31°). */
const STAND_RATIO = 0.6
/** Seconds a fragment takes to shrink away once its life is over. */
const FADE_SECONDS = 0.6
/** Seconds a fragment stays slow on what is under it before it sleeps. */
const SETTLE_SECONDS = 0.4

/** As slow as a fragment that settles: under about 0.11 m/s and 0.45 rad/s. */
const isSlow = (f: Live): boolean => f.vel.lengthSq() < 0.012 && f.ang.lengthSq() < 0.2

const isBig = (size: readonly number[]): boolean => {
  const [, middle, longest] = [...size].sort((a, b) => a - b)
  return longest >= BIG_LENGTH && middle >= BIG_WIDTH
}

/** Light physics for fracture debris: gravity, ground bounce and friction, spin damping, settling flat, sleep, shrink-away and removal. */
export class FragmentSystem {
  private readonly list: Live[] = []
  /** What `update` steps, in creation order: the fragments awake or fading. A fragment asleep costs nothing per frame. */
  private readonly active: Live[] = []
  /** The fragments asleep that fade away after their `life`; looked at only once the clock passes `nextDeadline`. */
  private mortal: Live[] = []
  private clock = 0
  private nextDeadline = Infinity
  private nextSeq = 0
  private readonly box: THREE_NS.BoxGeometry
  /** The mesh box of a fragment before its scale. */
  private readonly unitBox = { min: { x: -0.5, y: -0.5, z: -0.5 }, max: { x: 0.5, y: 0.5, z: 0.5 } }
  private shardGeos: THREE_NS.BufferGeometry[] = []
  private readonly shapeGeos = new Map<Exclude<SharedShape, 'shard'>, THREE_NS.BufferGeometry[]>()
  private readonly materials = new Map<string, THREE_NS.Material>()
  private readonly q: THREE_NS.Quaternion
  private readonly dq: THREE_NS.Quaternion
  private readonly m: THREE_NS.Matrix4
  private readonly v: THREE_NS.Vector3
  private readonly w: THREE_NS.Vector3
  private rng = createRng(FRAGMENT_SEED)
  /** The corners of the fragment being stepped (`writeCorners`), what of them it rests on, its halves at its fade, and its centre over that support: kept between calls. */
  private readonly corners = new Float64Array(24)
  private readonly probeFrom: [number, number, number] = [0, 0, 0]
  private readonly probeAlong: [number, number, number] = [0, 0, 0]
  /** The corners of `corners` from the lowest (`ridgeUnder`). */
  private readonly lowCorners: number[] = [0, 0, 0, 0, 0, 0, 0, 0]
  private readonly support: Support = createSupport()
  private readonly halves = { x: 0, y: 0, z: 0 }
  private readonly lever = { x: 0, y: 0, z: 0 }
  /** The fragments in flight drawn by instances, a draw per shared geometry and material (`FragmentInstances`). */
  private readonly instances: FragmentInstances
  /** The instanced probe of the last `warmMeshes` (a new one each call, as the other probes are new meshes), freed by the next call or by `dispose`. */
  private warmInstanced: THREE_NS.InstancedMesh | null = null
  /** The floor shadow of the fragment `pileUnder` asks about, kept between calls. */
  private readonly mine: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0]
  /** The pieces a fragment lies on (`pileUnder`), kept between calls. */
  private readonly under: RestingBox[] = []
  /** Count of `update` calls: what makes the fragments of one burst tell apart from older ones. */
  private tick = 0
  private supportTurn = 0
  /** The pose before the last update and after it, of the fragments that were awake (`interpolate`); null when the option is off. */
  private readonly trail: PoseTrail | null
  /** Fragments crushed so far under a moving piece that came down on them with no room left (`meetMover`): they fade where they were. */
  crushed = 0
  /** The pieces moving this update (`FragmentSystemOptions.movers`). */
  private moving: readonly MovingSolid[] = []
  /** Where a fragment was when its step began, and that point carried by a moving piece. */
  private readonly before: THREE_NS.Vector3
  private readonly carried: THREE_NS.Vector3
  /** The share of a resting fragment's spin about the line from its foot to its centre (`restOn`). */
  private readonly twist: THREE_NS.Vector3
  /** The move of a piece since the last update, and its inverse. */
  private readonly shift: THREE_NS.Matrix4
  private readonly unshift: THREE_NS.Matrix4

  constructor(
    private readonly THREE: typeof THREE_NS,
    private readonly o: FragmentSystemOptions,
  ) {
    this.box = new THREE.BoxGeometry(1, 1, 1)
    this.q = new THREE.Quaternion()
    this.dq = new THREE.Quaternion()
    this.m = new THREE.Matrix4()
    this.v = new THREE.Vector3()
    this.w = new THREE.Vector3()
    this.before = new THREE.Vector3()
    this.carried = new THREE.Vector3()
    this.moved = new THREE.Vector3()
    this.twist = new THREE.Vector3()
    this.shift = new THREE.Matrix4()
    this.unshift = new THREE.Matrix4()
    this.instances = new FragmentInstances(THREE, o.scene)
    this.trail = o.interpolate ? new PoseTrail() : null
  }

  /** What the instances draw now: their draws and the fragments in them. */
  instanceStats(): FragmentInstanceStats {
    return this.instances.stats()
  }

  /** The instanced meshes that draw the fragments in flight (tests). */
  instancedMeshes(): THREE_NS.InstancedMesh[] {
    return this.instances.instancedMeshes()
  }

  get count(): number {
    return this.list.length
  }

  /** Meshes of every live fragment (tests and picking). */
  meshes(): THREE_NS.Mesh[] {
    return this.list.map((f) => f.mesh)
  }

  /** Meshes of the fragments asleep in the scene, without marks on them (a mark is a mesh of its own on the fragment). */
  restingMeshes(): THREE_NS.Mesh[] {
    return this.list.filter((f) => f.asleep && !f.dying && f.mesh.children.length === 0 && f.mesh.parent === this.o.scene).map((f) => f.mesh)
  }

  /** One shared material per source material id + colour (+ transparency). */
  materialFor(materialId: string, color: number, transparent: boolean, opacity = 0.5): THREE_NS.Material {
    const key = `${materialId}:${color}:${transparent ? 1 : 0}`
    let m = this.materials.get(key)
    if (!m) {
      // one pass: three draws a transparent double-sided mesh twice, and the shards of one window are a hundred meshes of one colour
      m = transparent
        ? new this.THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.1, transparent: true, opacity, side: this.THREE.DoubleSide, forceSinglePass: true, depthWrite: false })
        : new this.THREE.MeshLambertMaterial({ color })
      this.materials.set(key, m)
    }
    return m
  }

  private shardGeometry(seed: number): THREE_NS.BufferGeometry {
    const idx = seed % SHARD_SHAPES
    let g = this.shardGeos[idx]
    if (!g) {
      const r = createRng(1000 + idx)
      const n = 3 + Math.floor(r() * 3) // triangle, quad or pentagon, irregular
      const shape = new this.THREE.Shape()
      const pts: Array<[number, number]> = []
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.7
        const rad = 0.35 + r() * 0.15
        pts.push([Math.cos(a) * rad, Math.sin(a) * rad])
      }
      shape.moveTo(pts[0][0], pts[0][1])
      for (let i = 1; i < n; i++) shape.lineTo(pts[i][0], pts[i][1])
      shape.closePath()
      g = new this.THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
      g.translate(0, 0, -0.5)
      this.shardGeos[idx] = g
    }
    return g
  }

  private sharedGeometry(shape: Exclude<SharedShape, 'shard'>, seed: number): THREE_NS.BufferGeometry {
    const idx = seed % FRAGMENT_SHAPE_VARIANTS
    let variants = this.shapeGeos.get(shape)
    if (!variants) {
      variants = []
      this.shapeGeos.set(shape, variants)
    }
    let g = variants[idx]
    if (!g) {
      g = BUILDERS[shape](this.THREE, idx)
      variants[idx] = g
    }
    return g
  }

  /**
   * The geometry a fragment is drawn with: a splinter is a pointed, frayed sliver; MDF breaks in lumps, plywood peels in ragged veneer, the stub of a broken
   * board ends in torn strands at +x; the rest are boxes.
   */
  private geometryOf(f: Fragment): THREE_NS.BufferGeometry {
    if (f.outline && f.outline.length >= 3) return this.outlineGeometry(f.outline)
    const seed = hashString(f.id)
    if (f.shape === 'shard') return this.shardGeometry(seed)
    if (f.shape === 'splinter') return this.sharedGeometry('sliver', seed)
    const form = this.o.formOf?.(f.material)
    if (f.shape === 'chunk' && form === 'granules') return this.sharedGeometry('lump', seed)
    if (f.shape === 'scrap' && form === 'plies') return this.sharedGeometry('veneer', seed)
    if (f.shape === 'slab' && (form === 'slivers' || form === 'plies')) return this.sharedGeometry('board', seed)
    // a thin piece of plastic cracks into flat plates, of cloth or paper tears into ribbons, of sheet metal into bent jagged pieces: never the cut box of a solid
    // block; a thick lump of the same material (a block of steel, a chunk of solid plastic) is no sheet, and stays a block
    const thin = isThinFragment(f.size)
    if (thin && form === 'plates') return this.sharedGeometry('plate', seed)
    if (thin && form === 'strips') return this.sharedGeometry('strip', seed)
    if (thin && form === 'sheets') return this.sharedGeometry('sheet', seed)
    // whole bricks and blocks that came out at their joints keep their faces (a laid unit is a brick, not a broken lump); a broken face of it is rubble
    if (f.shape === 'chunk' && !f.unit && this.o.crumbles?.(f.material)) return this.sharedGeometry('rubble', seed)
    return this.box
  }

  /** A fragment's own outline drawn through its depth (`Fragment.outline`): its geometry is its own, freed when it goes (`dropOwn`), never drawn by an instance. */
  private outlineGeometry(outline: readonly (readonly [number, number])[]): THREE_NS.BufferGeometry {
    const shape = new this.THREE.Shape(outline.map(([x, y]) => new this.THREE.Vector2(x, y)))
    const g = new this.THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false })
    g.translate(0, 0, -0.5)
    g.userData.fragmentOwn = true
    return g
  }

  /** A fragment's own solid (`spawn`'s `solid`, metres) in shares of its scale `sc`: its geometry is its own, freed when it goes (`dropOwn`). */
  private solidGeometry(solid: readonly number[], sc: THREE_NS.Vector3): THREE_NS.BufferGeometry {
    const g = new this.THREE.BufferGeometry()
    g.setAttribute('position', new this.THREE.Float32BufferAttribute(solid.map((x, n) => x / sc.getComponent(n % 3)), 3))
    g.computeVertexNormals()
    g.userData.fragmentOwn = true
    return g
  }

  /** Frees the geometry a fragment owns (its outline's) once its mesh has left the scene for good. */
  private dropOwn(f: Live): void {
    if (f.mesh.geometry.userData.fragmentOwn === true) f.mesh.geometry.dispose()
  }

  private markGeometry: THREE_NS.CircleGeometry | null = null
  private markMaterial: THREE_NS.MeshBasicMaterial | null = null

  private markParts(): { geometry: THREE_NS.CircleGeometry; material: THREE_NS.MeshBasicMaterial } {
    this.markGeometry ??= new this.THREE.CircleGeometry(1, 10)
    this.markMaterial ??= new this.THREE.MeshBasicMaterial({ color: 0x0b0a09, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    return { geometry: this.markGeometry, material: this.markMaterial }
  }

  /**
   * Meshes, never put in a scene by this class, that draw every shared piece of a fragment once: the box, the six shards, the wood splinters, MDF lumps, plywood veneer, broken masonry, the bullet-hole disc, and the opaque and
   * glass materials. A host draws them at load so the first blast does not upload these buffers in the middle of a frame.
   */
  warmMeshes(): THREE_NS.Mesh[] {
    const opaque = this.materialFor('warm', 0x808080, false)
    const glass = this.materialFor('warm', 0x808080, true)
    const geometries = [this.box, ...Array.from({ length: SHARD_SHAPES }, (_, index) => this.shardGeometry(index))]
    const shaped = (['sliver', 'lump', 'veneer', 'board', 'rubble', 'plate', 'strip', 'sheet'] as const).flatMap((shape) => Array.from({ length: FRAGMENT_SHAPE_VARIANTS }, (_, index) => this.sharedGeometry(shape, index)))
    const { geometry, material } = this.markParts()
    // the fragments in flight draw instanced: that program (and its shadow's) is made at load too
    this.warmInstanced?.dispose()
    this.warmInstanced = new this.THREE.InstancedMesh(this.box, opaque, 1)
    this.warmInstanced.castShadow = true
    return [
      ...geometries.flatMap((shared) => [new this.THREE.Mesh(shared, opaque), new this.THREE.Mesh(shared, glass)]),
      ...shaped.map((shared) => new this.THREE.Mesh(shared, opaque)),
      new this.THREE.Mesh(geometry, material),
      this.warmInstanced,
    ]
  }

  /**
   * Bullet holes that stay on a fragment (`Fragment.marks`): dark discs that are children of its mesh, so they fall, spin and settle with it. The mesh is
   * a unit box scaled to the fragment, so each disc is scaled back; exact for a mark on a face, which is where a bullet hole is.
   */
  addMarks(mesh: THREE_NS.Mesh, f: Fragment): void {
    if (!f.marks?.length) return
    const { geometry, material } = this.markParts()
    const sc = mesh.scale
    for (const mark of f.marks) {
      const disc = new this.THREE.Mesh(geometry, material)
      const radius = Math.max(0.004, mark.diameter) * 0.6
      const n = this.v.set(mark.normal[0], mark.normal[1], mark.normal[2]).normalize()
      disc.position.set(mark.point[0] / sc.x + (n.x * 0.002) / sc.x, mark.point[1] / sc.y + (n.y * 0.002) / sc.y, mark.point[2] / sc.z + (n.z * 0.002) / sc.z)
      disc.quaternion.setFromUnitVectors(this.w.set(0, 0, 1), n)
      disc.scale.set(radius / sc.x, radius / sc.y, radius / sc.z)
      mesh.add(disc)
    }
  }

  /**
   * Create the mesh of a fragment and start its motion. `maxAllowed` is the live budget: over it the oldest fragment still showing fades out to make room, and a burst
   * bigger than the budget (every live fragment was made in this same frame) does not make the rest at all, so a blast never builds a thousand meshes only to fade them
   * out. Returns null when the fragment was not made.
   */
  /**
   * Throws `f` into the scene, within `maxAllowed` live fragments (the oldest small ones make room first). A `lasting` fragment (a steel bar) is debris that
   * stays: it has a body the player and the pieces run into, however thin it is, and it never fades. `solid`: the fragment's own solid as triangles (flat positions,
   * metres, in its frame round `center`), drawn instead of a shape picked for it: a piece that was drawn before it fell (a lump on a bar, `RebarCages.takeLumps`) falls
   * as the piece it was (CLAUDE.md §17).
   */
  spawn(f: Fragment, material: THREE_NS.Material, home: string, maxAllowed: number, lasting = false, solid?: readonly number[]): THREE_NS.Mesh | null {
    if (this.list.length >= maxAllowed) {
      let alive = 0
      let oldest: Live | undefined
      let oldestSmall: Live | undefined
      for (const l of this.list) {
        if (l.dying) continue
        alive++
        oldest ??= l
        if (!l.body) oldestSmall ??= l
      }
      // the splinters go first; the big ones only when nothing else is left
      oldest = oldestSmall ?? oldest
      if (alive >= maxAllowed) {
        if (!oldest || oldest.born === this.tick) return null
        oldest.dying = true
        this.activate(oldest)
      }
    }
    const sz = f.size
    const sc = new this.THREE.Vector3(Math.max(0.005, sz[0]), Math.max(0.005, sz[1]), Math.max(0.003, sz[2]))
    const geo = solid && solid.length >= 9 ? this.solidGeometry(solid, sc) : this.geometryOf(f)
    const mesh = new this.THREE.Mesh(geo, material)
    mesh.position.set(f.center[0], f.center[1], f.center[2])
    mesh.quaternion.set(f.rotation[0], f.rotation[1], f.rotation[2], f.rotation[3]).normalize()
    mesh.scale.copy(sc)
    mesh.castShadow = true
    // pure visual debris: a host that picks with a raycast can skip it
    mesh.userData.destructionDebris = true
    mesh.name = 'fragment'
    markKitOrigin(mesh, { owner: 'game-destruction-three', kind: 'fragment', id: f.material })
    this.o.scene.add(mesh)
    const live: Live = {
      mesh,
      floor: null,
      ridgeTries: 0,
      ridgeFlips: 0,
      ridgeWay: null,
      home,
      vel: new this.THREE.Vector3(f.velocity[0], f.velocity[1], f.velocity[2]),
      ang: new this.THREE.Vector3(f.angularVelocity[0], f.angularVelocity[1], f.angularVelocity[2]),
      // shards are thin: the contact extent uses the real (small) thickness, the chunk uses half of each side
      half: sc.clone().multiplyScalar(0.5),
      baseScale: sc,
      still: 0,
      wedged: false,
      wedgeNormal: null,
      wedgeY: 0,
      wedgeReach: 0,
      wedgeLift: 0,
      asleep: false,
      contact: false,
      rest: 0,
      fade: 1,
      dying: false,
      air: f.shape === 'scrap' && sz[2] <= SHEET_MAX ? SHEET_AIR : 0,
      body: null,
      rigid: null,
      material: f.material,
      mass: f.mass,
      born: this.tick,
      life: lasting ? 0 : Math.max(0, typeof this.o.life === 'function' ? this.o.life(f, home) : this.o.life),
      seq: this.nextSeq++,
      deadline: Infinity,
      isActive: true,
      isMortal: false,
    }
    // a big piece stays where it fell, whatever its shape: a slab of a roof tile is debris as much as a chunk of brick is
    if (lasting || isBig(f.size)) {
      const rigid = this.o.rigid
      if (rigid) live.rigid = rigid.add(mesh, [sc.x / 2, sc.y / 2, sc.z / 2], f.mass, f.velocity, f.angularVelocity)
      live.body = {
        mass: f.mass,
        push: (x, z) => {
          if (rigid && live.rigid) return rigid.push(live.rigid, x, z)
          live.vel.x = x
          live.vel.z = z
          live.vel.y = Math.max(live.vel.y, 0.3)
          this.rouse(live)
        },
      }
    }
    this.list.push(live)
    this.active.push(live)
    this.addMarks(mesh, f)
    return mesh
  }

  /** The boxes of the big fragments around (x, z). */
  solidsNear(x: number, z: number, radius: number, found: (home: string, min: [number, number, number], max: [number, number, number], body: LooseBody) => void): void {
    const boxes: number[] = []
    for (const f of this.list) {
      if (!f.body || f.dying) continue
      const reach = f.half.length() + radius
      if (Math.abs(f.mesh.position.x - x) > reach || Math.abs(f.mesh.position.z - z) > reach) continue
      f.mesh.updateMatrixWorld()
      boxes.length = 0
      pushFittedBoxes(this.unitBox, f.mesh.matrixWorld, boxes)
      for (let i = 0; i < boxes.length; i += 6) {
        if (x < boxes[i] - radius || x > boxes[i + 3] + radius || z < boxes[i + 2] - radius || z > boxes[i + 5] + radius) continue
        found(f.home, [boxes[i], boxes[i + 1], boxes[i + 2]], [boxes[i + 3], boxes[i + 4], boxes[i + 5]], f.body)
      }
    }
  }

  /** Add velocity to every fragment within `radius` of a point (blasts). */
  blast(point: [number, number, number], radius: number, speed: number): void {
    for (const f of this.list) {
      const d = this.v.copy(f.mesh.position).sub(this.w.set(point[0], point[1], point[2]))
      const dist = d.length()
      if (dist > radius || f.dying) continue
      const k = (1 - dist / radius) ** 2 * speed
      d.normalize().multiplyScalar(k)
      d.y += k * 0.4
      const spin = this.w.set(this.rng() - 0.5, this.rng() - 0.5, this.rng() - 0.5).multiplyScalar(k)
      if (f.rigid) {
        // turned by the speed of its end, as a landing turns it (`TUMBLE_REACH`): the same turn that spins a chip would whirl a board
        spin.multiplyScalar(Math.min(1, TUMBLE_REACH / Math.max(f.half.x, f.half.y, f.half.z)))
        this.o.rigid?.shove(f.rigid, [d.x, d.y, d.z], [spin.x, spin.y, spin.z])
        continue
      }
      f.vel.add(d)
      f.ang.add(spin)
      this.rouse(f)
    }
  }

  /** A fragment that came to rest stops having its matrix recomputed on every frame; whatever moves it again calls this first. */
  private rouse(f: Live): void {
    f.asleep = false
    f.wedged = false
    f.wedgeNormal = null
    f.box = undefined
    f.rest = 0
    f.deadline = Infinity
    // what it lay on may be gone: the floor is measured again where it lies
    f.floor = null
    f.mesh.matrixAutoUpdate = true
    this.activate(f)
  }

  /** Into the awake list, at the place of its creation order (the order the fragments were always stepped in). */
  private activate(f: Live): void {
    if (f.isActive) return
    f.isActive = true
    let at = this.active.length
    while (at > 0 && this.active[at - 1].seq > f.seq) at--
    this.active.splice(at, 0, f)
  }

  private deactivate(f: Live): void {
    if (!f.isActive) return
    f.isActive = false
    this.active.splice(this.active.indexOf(f), 1)
  }

  /** The sleepers whose time at rest passed their life start to fade; the ones that woke since leave the list. */
  private expireSleepers(): void {
    if (this.clock <= this.nextDeadline) return
    let next = Infinity
    let kept = 0
    for (let i = 0; i < this.mortal.length; i++) {
      const f = this.mortal[i]
      if (f.deadline === Infinity || f.dying) {
        f.isMortal = false
        continue
      }
      if (this.clock > f.deadline) {
        // a pile fades from the top down: one holding others up waits for them, or they would fall when it goes (8 s after a nightstand broke, its boards still dropping)
        const held = this.heldUntil(f)
        if (held > f.deadline) {
          f.deadline = held
          if (held < next) next = held
          this.mortal[kept++] = f
          continue
        }
        f.isMortal = false
        f.dying = true
        f.mesh.matrixAutoUpdate = true
        this.activate(f)
        continue
      }
      if (f.deadline < next) next = f.deadline
      this.mortal[kept++] = f
    }
    this.mortal.length = kept
    this.nextDeadline = next
  }

  /**
   * When `f` may start to fade: once every chip lying on it (light and small, its bottom on f's top, their floor areas sharing ground) has shrunk away; never while one that
   * never fades lies on it, a settling time from now while one still moves on it, and at `f.deadline` when nothing lies on it.
   */
  private heldUntil(f: Live): number {
    const box = (f.box ??= restingBox(f))
    let until = f.deadline
    for (const other of this.list) {
      // only a chip holds a chip up: a big piece (moved by its body, or a loose body without one) is not this pile's to keep
      if (other === f || other.rigid || other.body) continue
      const on = (other.box ??= restingBox(other))
      const e = rotationOf(other.mesh.quaternion)
      const bottom = other.mesh.position.y - (Math.abs(e[1]!) * other.half.x + Math.abs(e[5]!) * other.half.y + Math.abs(e[9]!) * other.half.z)
      // its bottom on f's top: above f's middle (one beside f on the same floor is not on it) and within the gap a resting one may be left over what holds it
      if (bottom <= f.mesh.position.y || bottom > box.top + SUPPORT_GAP) continue
      if (Math.abs(on.x - box.x) >= on.reachX + box.reachX || Math.abs(on.z - box.z) >= on.reachZ + box.reachZ) continue
      if (!shadowsOverlap(box.shadow, on.shadow, on.x - box.x, on.z - box.z)) continue
      // gone only once it has shrunk away, so it never drops while it shrinks
      const gone = other.dying ? this.clock + other.fade * FADE_SECONDS : other.asleep ? other.deadline + FADE_SECONDS : this.clock + SETTLE_SECONDS
      until = Math.max(until, gone)
    }
    return until
  }

  /** What lies inside the disc looks at the ground again: it was dug or heaped under it. */
  wakeRegion(x: number, z: number, radius: number): void {
    for (const f of this.list) {
      if (!f.asleep || f.rigid || Math.hypot(f.mesh.position.x - x, f.mesh.position.z - z) > radius) continue
      this.rouse(f)
    }
  }

  update(dt: number): void {
    this.tick++
    this.clock += dt
    this.moving = this.o.movers?.() ?? []
    this.wakeUnsupported()
    this.wakeMoved()
    this.wakeRigid()
    this.beginTick()
    const g = this.o.gravity
    for (let i = this.active.length - 1; i >= 0; i--) {
      const f = this.active[i]
      if (f.dying) {
        f.mesh.matrixAutoUpdate = true
        f.fade -= dt / FADE_SECONDS
        if (f.fade <= 0) {
          this.instances.remove(f.mesh)
          this.o.scene.remove(f.mesh)
          this.release(f)
          this.dropOwn(f)
          f.isActive = false
          this.active.splice(i, 1)
          this.list.splice(this.list.indexOf(f), 1)
          continue
        }
        f.mesh.scale.copy(f.baseScale).multiplyScalar(f.fade)
      }
      if (f.asleep) continue
      if (f.rigid) this.follow(f)
      else this.step(f, dt, g)
    }
    this.expireSleepers()
    this.keepBudget()
    this.trail?.commit()
    this.drawInstanced()
  }

  /** The fragment a rigid body moves (a brick a blast threw, lying or flying): its mesh, what it is made of, its mass and the object it came from. Null for none of these. */
  rigidPiece(handle: RigidHandle): { readonly mesh: THREE_NS.Mesh; readonly material: string; readonly mass: number; readonly home: string } | null {
    const f = this.list.find((l) => l.rigid === handle && !l.dying)
    return f ? { mesh: f.mesh, material: f.material, mass: f.mass, home: f.home } : null
  }

  /** Takes the fragment a rigid body moves out at once (a round broke it into smaller pieces, which take its place): its mesh leaves the scene, its body the engine. */
  removeRigid(handle: RigidHandle): void {
    const i = this.list.findIndex((l) => l.rigid === handle)
    if (i < 0) return
    const f = this.list[i]!
    this.instances.remove(f.mesh)
    this.o.scene.remove(f.mesh)
    this.release(f)
    this.dropOwn(f)
    this.deactivate(f)
    f.deadline = Infinity
    this.list.splice(i, 1)
  }

  /** Its body goes with it. */
  private release(f: Live): void {
    if (f.rigid) this.o.rigid?.remove(f.rigid)
    f.rigid = null
  }

  /** A fragment asleep in the box of a piece that moves wakes in the same update: what it lay on, or what lies on it, is going. */
  private wakeMoved(): void {
    if (this.moving.length === 0) return
    for (const f of this.list) if (f.asleep && !f.dying && !f.rigid && this.nearAnyMover(f)) this.rouse(f)
  }

  /** Whether the fragment is in the box of the moving piece (or within its reach of it). */
  private nearMover(f: Live, mover: MovingSolid): boolean {
    const p = f.mesh.position
    const reach = Math.max(f.half.x, f.half.y, f.half.z)
    const b = mover.box
    return p.x >= b[0]! - reach && p.x <= b[3]! + reach && p.y >= b[1]! - reach && p.y <= b[4]! + reach && p.z >= b[2]! - reach && p.z <= b[5]! + reach
  }

  /** Whether the fragment is in the box of any piece moving this update. */
  private nearAnyMover(f: Live): boolean {
    for (const mover of this.moving) if (this.nearMover(f, mover)) return true
    return false
  }

  /** The debris moved by a rigid body that the body's world woke (something fell on it, a blast, its ground dug): it is awake here too. */
  private wakeRigid(): void {
    for (const f of this.list) if (f.rigid && f.asleep && !f.dying && !f.rigid.sleeping) this.rouse(f)
  }

  /** A piece of debris moved by its rigid body: the body wrote its pose; it sleeps here when the body does. */
  private follow(f: Live): void {
    f.box = undefined
    if (f.rigid?.sleeping) this.sleep(f)
  }

  /** The meshes go back to the step's pose and the ones awake are recorded as the previous one (`interpolate`). */
  private beginTick(): void {
    const trail = this.trail
    if (!trail) return
    trail.begin()
    // the rigid ones are drawn between steps by their bodies' system
    for (const f of this.active) if (!f.asleep && !f.rigid) trail.record(f.mesh)
  }

  /** The meshes get the step pose back, before anything reads them. The instances take it at the next `update`. */
  restoreStepPose(): void {
    this.trail?.restore()
  }

  /** The fragments awake drawn `alpha` of the way from their pose before the last update to the step's (1: the step's); the instances take the new transforms. */
  presentPose(alpha: number): void {
    if (!this.trail) return
    this.trail.blend(alpha)
    this.instances.sync()
  }

  /** The fragments in flight are drawn by the instances, those at rest on their own (the settled batches take them): then the instances take the transforms of this update. */
  private drawInstanced(): void {
    for (const f of this.active) {
      // a rigid one is few and big: it is drawn by its own mesh, which its body moves
      if (f.asleep || f.rigid) this.instances.remove(f.mesh)
      else this.instances.add(f.mesh)
    }
    this.instances.sync()
  }

  /** Over `maxAwake` fragments moving, the oldest at rest on what is under them sleep where they lie (`FragmentSystemOptions.maxAwake`). */
  private keepBudget(): void {
    const most = this.o.maxAwake
    if (most === undefined || !Number.isFinite(most)) return
    let awake = 0
    for (const f of this.active) if (!f.asleep && !f.dying && !f.rigid) awake++
    if (awake <= most) return
    for (let i = 0; i < this.active.length; i++) {
      const f = this.active[i]
      if (awake <= most) return
      if (f.asleep || f.dying || f.rigid || !f.contact || !isSlow(f)) continue
      this.sleep(f)
      i--
      awake--
    }
  }

  /** The fragment stops where it lies, and its matrix is no longer recomputed every frame. */
  private sleep(f: Live): void {
    f.asleep = true
    f.box = undefined
    f.mesh.updateMatrix()
    f.mesh.matrixAutoUpdate = false
    f.vel.set(0, 0, 0)
    f.ang.set(0, 0, 0)
    if (f.dying) return
    this.instances.remove(f.mesh)
    this.deactivate(f)
    if (f.life > 0 && !f.body) {
      f.deadline = this.clock + f.life - f.rest
      this.nextDeadline = Math.min(this.nextDeadline, f.deadline)
      if (!f.isMortal) {
        f.isMortal = true
        this.mortal.push(f)
      }
    }
  }

  /** A few fragments asleep each update (`SUPPORT_CHECKS`, in turn) look at the ground under them again: one left over air falls. */
  private wakeUnsupported(): void {
    const n = this.list.length
    for (let k = 0; k < Math.min(SUPPORT_CHECKS, n); k++) {
      this.supportTurn = (this.supportTurn + 1) % n
      const f = this.list[this.supportTurn]
      // what a rigid one lies on is its body's to know
      if (!f.asleep || f.dying || f.rigid) continue
      if (f.wedged && !this.stillBetweenSides(f)) {
        this.rouse(f)
        continue
      }
      if (!this.isHeldUp(f)) this.rouse(f)
    }
  }

  /** Whether what a sleeper lies on is still under it, measured afresh: its ground, or the pile (not past the edge of it). The same look puts a wedged one to sleep, so no sleeper is woken by a rule it was put to sleep against. */
  private isHeldUp(f: Live): boolean {
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    const ext = Math.abs(e[1]) * f.half.x + Math.abs(e[5]) * f.half.y + Math.abs(e[9]) * f.half.z
    // measured afresh: the floor kept from its landing is the top it landed on, which may have broken or been carried off since
    f.floor = null
    const bottom = f.mesh.position.y - ext
    // lying on the ground itself and on no pile above it: nothing it could lose is under it (what is built is never below the ground), so no ray is cast
    const ground = this.o.groundAt(f.mesh.position.x, f.mesh.position.z)
    this.pileFloor = ground
    let pile = this.pileUnder(f, bottom)
    if (bottom <= ground + SUPPORT_GAP && pile <= ground) return true
    const floor = this.floorUnder(f)
    if (floor > ground) {
      this.pileFloor = floor
      pile = this.pileUnder(f, bottom)
    }
    return !(bottom > Math.max(floor, pile) + SUPPORT_GAP || (pile > floor && this.offEdge))
  }

  /** What a fragment lands on: measured where it is, and again only once it moved half its size (at most `FLOOR_REMEASURE` m) off that spot (a ray down is not free). */
  private floorUnder(f: Live): number {
    const p = f.mesh.position
    if (!this.o.surfaceAt) return this.o.groundAt(p.x, p.z)
    const at = f.floor
    // a chip that slid half its own size off the spot may have slid off the edge of what it was on
    const away = Math.min(FLOOR_REMEASURE, Math.max(f.half.x, f.half.y, f.half.z))
    if (!at || Math.abs(at.x - p.x) > away || Math.abs(at.z - p.z) > away || p.y < at.y - FLOOR_REMEASURE) {
      // read from where the step began when that is higher: a resting chip a gravity step sank below the top it lies on (within the millimetre in which a read counts as inside it) reads what is under that top
      f.floor = { x: p.x, z: p.z, y: this.o.surfaceAt(p.x, Math.max(p.y, this.before.y), p.z) }
    }
    return f.floor!.y
  }

  /**
   * Whether the fragment, come down on `floor` (what is built under its centre), lies only on its centre: none of its four lowest corners is over anything that high, so it
   * balances on an edge narrower than itself. Then the way it slides off (towards its lowest corner, or one more `RIDGE_TURN` round each time it lands so again, kept while it
   * slides), else null.
   * Asked again whenever it has slid `RIDGE_RETELL` of its size on the floor it keeps (`floorUnder`).
   */
  private ridgeUnder(f: Live, e: ArrayLike<number>, floor: number): { x: number; z: number } | null {
    const at = f.floor
    const surfaceAt = this.o.surfaceAt
    if (!at || !surfaceAt) return null
    const p = f.mesh.position
    // told for where it lies: the floor is kept while it slides up to half its size, and a sheet that came down with a corner on a book and slid on was left balanced on
    // the book's top by its middle, every corner over nothing (the room's bookcase shot apart, 2026-12-01)
    // asked again once it has slid a tenth of its size from where it was told (each telling is four rays down)
    const again = RIDGE_RETELL * Math.max(f.half.x, f.half.y, f.half.z)
    if (at.ridge !== undefined && Math.abs((at.ridgeX ?? p.x) - p.x) <= again && Math.abs((at.ridgeZ ?? p.z) - p.z) <= again) return at.ridge
    at.ridge = null
    at.ridgeX = p.x
    at.ridgeZ = p.z
    if (floor <= this.o.groundAt(p.x, p.z) + SUPPORT_GAP) return (f.ridgeWay = null)
    const c = this.corners
    const low = this.sortCorners(f, e)
    for (let k = 0; k < 4; k++) {
      const i = low[k]!
      if (surfaceAt(p.x + c[3 * i]!, p.y, p.z + c[3 * i + 2]!) >= floor - SUPPORT_GAP) return (f.ridgeWay = null)
    }
    // still sliding off the same ridge: the same way, or it would rock on it
    if (f.ridgeWay) return (at.ridge = f.ridgeWay)
    const lowest = low[0]!
    const lx = c[3 * lowest]!, lz = c[3 * lowest + 2]!
    const tilt = c[3 * low[3]! + 1]! - c[3 * lowest + 1]!
    const d = Math.hypot(lx, lz)
    f.ridgeTries++
    const angle = f.seq * RIDGE_TURN + f.ridgeTries * RIDGE_TURN
    f.ridgeWay = tilt > SUPPORT_GAP && d > 1e-6 && f.ridgeTries === 1 ? { x: lx / d, z: lz / d } : { x: Math.cos(angle), z: Math.sin(angle) }
    return (at.ridge = f.ridgeWay)
  }

  /** Its corners about its centre (`corners`) and their indices lowest first (`lowCorners`). */
  private sortCorners(f: Live, e: ArrayLike<number>): number[] {
    const c = this.corners
    writeCorners({ e, half: f.half, corners: c })
    const low = this.lowCorners
    for (let i = 0; i < 8; i++) {
      let k = i
      while (k > 0 && c[3 * low[k - 1]! + 1]! > c[3 * i + 1]!) {
        low[k] = low[k - 1]!
        k--
      }
      low[k] = i
    }
    return low
  }

  /**
   * Whether something past the edge of the pile (`top` high) holds the side the fragment would go over on (`way`): one of its four lowest corners on that side is over a top,
   * built or another fragment's, no lower than `HELD_SLOPE` of the way out to it below the pile's (and `SUPPORT_GAP` at most), or above it (under its centre). Then it lies across the two, as a plank across a step does. Without it a
   * sheet lying on a shelf with one edge on the sheet next to it (3 mm up) was tipped off that edge each step, turned up and spun; a scrap lying across a sofa's pile and the
   * rail of its back went from one to the other, and so did one across two scraps 1 cm apart in height, for good (property-break, seed 20261128, case 124;
   * broken-catalogue-settles, sofa_xl).
   */
  private isHeldPastEdge(f: Live, e: ArrayLike<number>, way: { readonly x: number; readonly z: number }, top: number): boolean {
    const p = f.mesh.position
    const c = this.corners
    const low = this.sortCorners(f, e)
    for (let k = 0; k < 4; k++) {
      const i = low[k]!
      const x = c[3 * i]!, z = c[3 * i + 2]!
      const out = x * way.x + z * way.z
      if (out <= 0) continue
      // a top lower than the pile's holds it only as far down as the fragment would lie almost flat across the two: a chip with its far end over the ground a chip's
      // thickness down still goes over (chips-on-a-pile-stand)
      const floor = top - Math.min(SUPPORT_GAP, out * HELD_SLOPE)
      const below = this.o.surfaceAt ? this.o.surfaceAt(p.x + x, p.y, p.z + z) : this.o.groundAt(p.x + x, p.z + z)
      if (below >= floor) return true
      for (const other of this.list) {
        if (other === f || other.dying || other.wedgeNormal) continue
        const box = (other.box ??= restingBox(other))
        if (box.top >= floor && box.top <= p.y && shadowsOverlap(POINT, box.shadow, box.x - p.x - x, box.z - p.z - z)) return true
      }
    }
    return false
  }

  /** The way off a ridge ran into a wall: the chip goes off the other side of the ridge (turned round in place, a few times at most), or null when it is walled in on both. */
  private tipToFreeSide(f: Live, off: { x: number; z: number }): { x: number; z: number } | null {
    if (f.ridgeFlips >= RIDGE_FLIPS) return null
    f.ridgeFlips++
    off.x = -off.x
    off.z = -off.z
    return this.leansOnWallMet(off) ? null : off
  }

  private step(f: Live, dt: number, g: number): void {
    const mesh = f.mesh
    // wedged in a gap narrower than itself (`hitWall`), it stays held by the two sides as it lies until something moves it (`rouse`, a piece coming at it): let go
    // each step, it was laid flat on the floor, turned into a side and wedged again, its turn thrown away each time, and crept along the gap for good (property-break,
    // seed 20261128, a bookcase and an office desk)
    if (f.wedged && !this.nearAnyMover(f)) {
      this.before.copy(mesh.position)
      // it lies where the sides hold it, but on what is under its lowest points: it comes down the gap to that, and a gap that is no longer there lets it go
      const dropping = this.dropWedged(f, dt, g)
      this.keepOutOfFaces(f)
      if (dropping) {
        f.still = 0
        return
      }
      f.still += dt
      if (f.still <= SETTLE_SECONDS) return
      if (this.isHeldUp(f)) {
        this.sleep(f)
        return
      }
      // held by its sides alone (a corner on a ledge, its middle over nothing): it is not at rest, it comes down the gap to what is under it
      f.wedged = false
      f.wedgeNormal = null
      f.still = 0
      return
    }
    f.wedged = false
    f.wedgeNormal = null
    // it moves now: the box others land on is made again from where it ends up
    f.box = undefined
    f.vel.y -= g * dt
    this.before.copy(mesh.position)
    this.wallMet = null
    this.sweptWhole = false
    if (!this.hitWall(f, dt)) mesh.position.addScaledVector(f.vel, dt)
    this.moved.copy(mesh.position)
    const stirred = this.nearAnyMover(f)
    // what is under it may be a piece that moves: measured as it stands now
    if (stirred) f.floor = null
    const w = f.ang.length()
    if (w > 1e-5) {
      this.dq.setFromAxisAngle(this.v.copy(f.ang).multiplyScalar(1 / w), w * dt)
      mesh.quaternion.premultiply(this.dq).normalize()
    }
    // ground contact: lowest point of the oriented box
    this.m.makeRotationFromQuaternion(mesh.quaternion)
    const e = this.m.elements
    const h = f.half
    const sc = f.dying ? f.fade : 1
    const ext = (Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z) * sc
    const was = f.floor
    let floor = this.floorUnder(f)
    // the top it met the side of this step (`meetSide`)
    let side = Number.NEGATIVE_INFINITY
    // a top higher than its bottom that it came to sideways is the side of what stands there: it meets it as a wall, never steps onto it
    if (mesh.position.y - ext < floor - SUPPORT_GAP) {
      const from = was ?? this.floorWhereItWas(ext, floor)
      if (from && floor > from.y + SUPPORT_GAP) {
        side = floor
        floor = this.meetSide(f, from)
      }
    }
    this.pileFloor = floor
    let pile = this.pileUnder(f, mesh.position.y - ext + Math.max(0, -f.vel.y) * dt, this.before)
    // it came sideways into the side of a piece of the pile: it meets it as a wall, back where it was across, as it meets the side of what stands there (`meetSide`)
    if (this.sideOfPile) {
      mesh.position.x = this.before.x
      mesh.position.z = this.before.z
      f.vel.x *= -WALL_RESTITUTION
      f.vel.z *= -WALL_RESTITUTION
      pile = this.pileUnder(f, mesh.position.y - ext + Math.max(0, -f.vel.y) * dt, this.before)
    }
    const gy = Math.max(floor, pile)
    // lying on the pile with its centre past the edge of what holds it: it slides and turns off that edge
    const tip = pile > floor ? this.offEdge : null
    let contact = false
    // still being laid flat (`settle` turns it without a spin): it is not at rest yet, however slow
    let turning = false
    // wedged in a gap this step (`hitWall`), it is held by the two sides as it lies, not by what is under it
    if (f.wedged) {
      turning = this.dropWedged(f, dt, g)
    } else if (mesh.position.y - ext < gy) {
      contact = true
      mesh.position.y = gy + ext
      const off = pile > floor ? null : this.ridgeUnder(f, e, floor)
      // the way off the ridge ran into the side of what stands there this step: it leans on that side and is held by the two, as it lies (a chip on the edge of a
      // sofa's seat, against its back, was pushed off the edge into the back, thrown out of it as off a wall and pushed in again, ten steps round for good)
      const ridge = off && this.leansOnWallMet(off) ? this.tipToFreeSide(f, off) : off
      if (pile > floor) {
        // over the side of what stands higher than the pile (`meetSide`), it leans on the two and is held by them as it lies, as one on a ridge is (`leansOnWallMet`): the
        // way off the pile's edge ran into that side, which put it back, and it was laid flat again and tipped again, a step or two each, for good (broken-catalogue-settles, sofa_2seat)
        turning = this.restOnDebris(f, { g, dt, gy, sc, tip, leans: side > pile })
      } else if (ridge) {
        // held up by its centre alone, on the edge of something narrower than itself (a sheet on the top of a book): it slides off it (a push only, no turn: §12)
        f.vel.y = 0
        f.vel.x += ridge.x * TIP_SPEED * dt * 10
        f.vel.z += ridge.z * TIP_SPEED * dt * 10
        // what holds it is measured again from where it slid to: off the edge, it falls
        f.floor = null
        turning = true
      } else {
        writeCorners({ e, half: this.scaledHalf(f, sc), corners: this.corners })
        findSupport({ corners: this.corners, reach: Math.max(h.x, h.y, h.z) * sc, support: this.support })
        // only a hit from the air bounces: one already on the floor that comes down on another corner (rocking) is held by what it rests on (`restOn`)
        if (!f.contact && this.bounces(f, { g, dt, sc })) {
          this.bounce(f, sc)
        } else {
          f.vel.y = 0
          turning = this.restOn(f, { g, dt, sc })
        }
      }
    } else {
      f.ang.multiplyScalar(Math.exp(-0.15 * dt))
      if (f.air > 0) this.flutter(f, dt)
    }
    // the moving piece has the last word: what lifted it (the pile, the floor) never takes it through a face that came at it
    if (stirred) for (const mover of this.moving) if (this.nearMover(f, mover)) this.meetMover(f, mover, dt)
    // in the air, nothing but its speed moved it, and `hitWall` swept that whole way: no other face is on it
    // in the air, the step's speed alone moved it and `hitWall` swept that whole way: no other face is on it
    if (contact || stirred || !this.sweptWhole || !mesh.position.equals(this.moved)) this.keepOutOfFaces(f)
    f.contact = contact
    if ((contact || f.wedged) && !turning && isSlow(f)) {
      f.still += dt
      if (f.still > SETTLE_SECONDS) this.sleep(f)
    } else {
      f.still = 0
    }
  }

  /**
   * The rule a step ends by, whatever moved the fragment in it (its velocity, a piece that came down on it, the wedge, the floor it was laid on): the way it went crosses no face of
   * what stands. Seen from where the pieces carried its start to where it ended, a face on that way stops it on the face, out of it by its own reach, and what it had into the face
   * is gone. One that began the step inside a part (spawned in the top course of a wall) crosses no face leaving it, and is left as it is.
   */
  private readonly sweepStill = (from: readonly [number, number, number], direction: readonly [number, number, number], distance: number): ReturnType<NonNullable<FragmentSystemOptions['sweep']>> => this.o.sweep?.(from, direction, distance, this.moving) ?? null

  private keepOutOfFaces(f: Live): void {
    const sweep = this.o.sweep
    if (!sweep || f.dying) return
    // put out of one face it may be put into another (between two pieces that move toward each other, each pushes it into the other): asked again until no face is on its way
    for (let round = 0; round < CROSS_ROUNDS; round++) {
      // where it was, for what stands still; and where each piece it is in the box of carried that point, for what a piece moves into its way
      // a piece that moves has its faces met from its own frame below: seen from where the fragment was, its faces at their new place are on the way of a fragment it carried
      let pushed = this.stopAtFace(f, this.before.x, this.before.y, this.before.z, this.sweepStill)
      for (const mover of this.moving) {
        if (!this.nearMover(f, mover)) continue
        const start = this.carried.copy(this.before).applyMatrix4(this.shift.fromArray(mover.delta))
        // carried by the piece, it can only have gone through the piece's own faces: what the carried point is inside of elsewhere is no face on its way
        if (this.stopAtFace(f, start.x, start.y, start.z, mover.sweep)) pushed = true
      }
      if (!pushed || f.dying) return
    }
    // still pushed from one face into another after those: held between them with no room, crushed as under a piece (`meetMover`)
    this.crush(f)
  }

  private crush(f: Live): void {
    f.mesh.position.copy(this.before)
    f.vel.set(0, 0, 0)
    this.crushed++
    f.dying = true
    this.activate(f)
  }

  /** The way of `keepOutOfFaces` from (x, y, z) to where the fragment is: if a face is on it, the fragment is put out of that face. */
  private stopAtFace(f: Live, x: number, y: number, z: number, sweep: NonNullable<FragmentSystemOptions['sweep']>): boolean {
    const p = f.mesh.position
    const dx = p.x - x, dy = p.y - y, dz = p.z - z
    const length = Math.hypot(dx, dy, dz)
    if (length < ACROSS_MIN_STEP) return false
    const from = this.probeFrom, along = this.probeAlong
    from[0] = x
    from[1] = y
    from[2] = z
    along[0] = dx / length
    along[1] = dy / length
    along[2] = dz / length
    const hit = sweep(from, along, length)
    if (!hit) return false
    const nx = hit.normal[0] ?? 0, ny = hit.normal[1] ?? 0, nz = hit.normal[2] ?? 0
    const hx = hit.point[0] ?? p.x, hy = hit.point[1] ?? p.y, hz = hit.point[2] ?? p.z
    // a face it is leaving does not hold it, and one at the end of its way is the one it lies on
    if (dx * nx + dy * ny + dz * nz >= 0 || Math.hypot(hx - x, hy - y, hz - z) >= length - CROSS_SKIN) return false
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    const reach = Math.abs(e[0] * nx + e[1] * ny + e[2] * nz) * f.half.x + Math.abs(e[4] * nx + e[5] * ny + e[6] * nz) * f.half.y + Math.abs(e[8] * nx + e[9] * ny + e[10] * nz) * f.half.z
    // between that face and one across from it that stand closer than its own reach, where it was already: nothing is left to put it out to (two pieces came to rest on one another over it)
    if (this.wasInGap([nx, ny, nz], reach + CROSS_ROOM)) {
      this.crush(f)
      return true
    }
    const off = this.outOfFace([hx, hy, hz], [nx, ny, nz], reach + CROSS_ROOM)
    const ox = hx + nx * off, oy = hy + ny * off, oz = hz + nz * off
    // out of the face it came through, it is under another or below what holds it: between them with no room, it is crushed, as under a piece (`meetMover`)
    if (this.pinched(this.before, ox, oy, oz, off)) {
      this.crush(f)
      return true
    }
    p.set(ox, oy, oz)
    const into = f.vel.x * nx + f.vel.y * ny + f.vel.z * nz
    if (into < 0) f.vel.set(f.vel.x - into * nx, f.vel.y - into * ny, f.vel.z - into * nz)
    f.floor = null
    f.box = undefined
    return true
  }

  /**
   * What a fragment with no floor of its own (born, or thrown off the one it had) stood over where the step began, when its bottom was already under `top` there: it did not
   * come down on that top, it came to its side (a splinter flung upright along a roof's edge, its middle over the roof and its foot below it, was set on the roof, half its own
   * length up in one step). Null when it was above `top`, or over the same height: it lands.
   */
  private floorWhereItWas(ext: number, top: number): NonNullable<Live['floor']> | null {
    const from = this.before
    if (from.y - ext >= top - SUPPORT_GAP) return null
    const y = this.o.surfaceAt ? this.o.surfaceAt(from.x, from.y, from.z) : this.o.groundAt(from.x, from.z)
    return y < top ? { x: from.x, z: from.z, y } : null
  }

  /**
   * A fragment that moved this step into the side of something whose top is above its bottom (the seat of an armchair beside the sofa its scrap was torn off): what lies
   * under its middle there is that top, and reading it as the floor lifted the scrap onto it, top after top (0.55 m in the room). It goes back to where it was across, on
   * the floor it had, and bounces off the side as off a wall (`WALL_RESTITUTION`); its fall is untouched. Returns that floor.
   */
  private meetSide(f: Live, was: NonNullable<Live['floor']>): number {
    f.mesh.position.x = this.before.x
    f.mesh.position.z = this.before.z
    f.vel.x *= -WALL_RESTITUTION
    f.vel.z *= -WALL_RESTITUTION
    f.floor = was
    return was.y
  }

  /**
   * A fragment meets what stands in its way this step (`FragmentSystemOptions.sweep`): it stops on the face, out of it by its own reach along the face's normal, and bounces off
   * it, losing most of the speed into the face and some along it. A shard thrown at a wall falls at the foot of the wall, never into it. True when it met a face (it was moved).
   */
  /** The fragment's reach along a direction: the half extents of its turned box (`e`) projected on it. */
  private reachAlong(f: Live, e: ArrayLike<number>, x: number, y: number, z: number): number {
    return (Math.abs(e[0]! * x + e[1]! * y + e[2]! * z) * f.half.x + Math.abs(e[4]! * x + e[5]! * y + e[6]! * z) * f.half.y + Math.abs(e[8]! * x + e[9]! * y + e[10]! * z) * f.half.z) * (f.dying ? f.fade : 1)
  }

  private hitWall(f: Live, dt: number): boolean {
    const sweep = this.o.sweep
    if (!sweep) return false
    // a slow one, or one sliding or bouncing on what is under it: its fall is the ground contact's, but its way across still meets the side of what stands there
    // one on the floor driven down faster than that (a piece came down on it) is swept down too: the floor under where it ends up is not the one it passed
    const across = f.vel.length() < SWEEP_MIN_SPEED || (f.contact && f.vel.y <= 0 && f.vel.y > -SWEEP_MIN_SPEED && Math.hypot(f.vel.x, f.vel.z) < SWEEP_MIN_SPEED)
    const vy = across ? 0 : f.vel.y
    const speed = Math.hypot(f.vel.x, vy, f.vel.z)
    if (speed * dt < ACROSS_MIN_STEP) return false
    const p = f.mesh.position
    const dir = this.wallDir
    dir[0] = f.vel.x / speed
    dir[1] = vy / speed
    dir[2] = f.vel.z / speed
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    const ahead = this.reachAlong(f, e, dir[0]!, dir[1]!, dir[2]!)
    const start = this.wallStart
    start[0] = p.x
    start[1] = p.y
    start[2] = p.z
    const hit = sweep(start, dir, speed * dt + ahead)
    if (!hit) {
      this.sweptWhole = !across
      return false
    }
    const nx = hit.normal[0] ?? 0, ny = hit.normal[1] ?? 0, nz = hit.normal[2] ?? 0
    const into = f.vel.x * nx + f.vel.y * ny + f.vel.z * nz
    // a face it is leaving (its normal along the way) does not hold it
    if (into >= 0) return false
    const hx = hit.point[0] ?? p.x, hy = hit.point[1] ?? p.y, hz = hit.point[2] ?? p.z
    const room = this.reachAlong(f, e, nx, ny, nz) + 0.002
    const off = this.outOfFace([hx, hy, hz], [nx, ny, nz], room)
    p.set(hx + nx * off, hy + ny * off, hz + nz * off)
    // in a gap narrower than itself it touches both sides: it is wedged there, held by the two. Bounced off one into the other, a chip of a shelf caught between two broken
    // boards was thrown from one to the other every step, falling and never down, in the air for good (broken-catalogue-settles, the shelf unit); put in the middle of the
    // gap as it came, a sheet of a book stood with its corners in the back of the bookcase, over nothing but the air beside the shelf (bookcase-shot-sheets)
    if (off < room * (1 - SUPPORT_SHARE)) {
      const gap = { normal: [nx, ny, nz] as const, halfGap: off }
      if (this.wedgeInGap(f, gap)) return true
      if (this.wasInGap(gap.normal, room)) {
        this.jamInGap(f)
        return true
      }
      // thicker than the gap even lying across it, and coming in from outside: it does not go in, and meets the pair of faces as one wall, back where it was
      p.copy(this.before)
    }
    this.wall.x = nx
    this.wall.z = nz
    this.wallMet = this.wall
    // the speed into the face turns back at a quarter; what runs along the face keeps most of it
    const tx = f.vel.x - into * nx, ty = f.vel.y - into * ny, tz = f.vel.z - into * nz
    f.vel.set(tx * WALL_GLIDE - into * WALL_RESTITUTION * nx, ty * WALL_GLIDE - into * WALL_RESTITUTION * ny, tz * WALL_GLIDE - into * WALL_RESTITUTION * nz)
    f.ang.multiplyScalar(0.55)
    // what it lands on is measured again from where it stopped (it was over the far side of the wall)
    f.floor = null
    return true
  }

  /**
   * A fragment in the middle of a gap narrower than it reaches across (`hitWall`) is turned to lie across the gap (`turnToFit`) until its box fits between the two sides without
   * a corner in either, and is held there by the two, down to what really holds it (`dropWedged`). False, and nothing changed, when it is thicker than the gap even lying across it.
   */
  private wedgeInGap(f: Live, gap: { readonly normal: readonly [number, number, number]; readonly halfGap: number }): boolean {
    const half = this.scaledHalf(f, f.dying ? f.fade : 1)
    const heightBefore = extentAlong(this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements, half, [0, 1, 0])
    if (!turnToFit({ THREE: this.THREE, quaternion: f.mesh.quaternion, half, normal: gap.normal, room: gap.halfGap - WEDGE_MARGIN })) return false
    this.jamInGap(f)
    f.wedgeNormal = gap.normal
    f.wedgeY = f.mesh.position.y
    f.wedgeReach = gap.halfGap + 2 * WEDGE_MARGIN
    f.wedgeLift = Math.max(0, extentAlong(this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements, half, [0, 1, 0]) - heightBefore) + WEDGE_MARGIN
    return true
  }

  /** Held where it lies between the two sides, at rest as on a floor, until something moves it (`rouse`): a fragment thicker than the gap that was in it already keeps as it is. */
  private jamInGap(f: Live): void {
    f.vel.set(0, 0, 0)
    f.ang.set(0, 0, 0)
    f.wedged = true
    f.floor = null
  }

  /** Whether the fragment, where it was a step ago, already had faces close around it on both sides along `normal`: it was in the gap, not coming into it. */
  private wasInGap(normal: readonly [number, number, number], room: number): boolean {
    const sweep = this.o.sweep
    if (!sweep) return false
    const from = this.probeFrom, along = this.probeAlong
    from[0] = this.before.x
    from[1] = this.before.y
    from[2] = this.before.z
    if (sweep(from, normal, 2 * room) === null) return false
    along[0] = -normal[0]
    along[1] = -normal[1]
    along[2] = -normal[2]
    return sweep(from, along, 2 * room) !== null
  }

  /**
   * A wedged fragment lies on what is under its lowest corners, not on the sides (they only keep it from falling over): measured from the corners as it stands, it comes down
   * the gap until its lowest corner is on a surface, and is lifted out of one that holds a corner. True while it is still coming down.
   */
  private dropWedged(f: Live, dt: number, g: number): boolean {
    if (!f.wedgeNormal) return false
    const p = f.mesh.position
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    const half = this.scaledHalf(f, f.dying ? f.fade : 1)
    writeCorners({ e, half, corners: this.corners })
    // under its middle too, at its lowest: held over a rail narrower than itself, every corner over nothing, it fell through the rail's top, was put back on it out of that face
    // (`keepOutOfFaces`) and fell again, for good (property-break, seed 20261128, case 145: a scrap of foam in a sofa)
    const bottom = p.y - (Math.abs(e[1]) * half.x + Math.abs(e[5]) * half.y + Math.abs(e[9]) * half.z)
    let clearance = bottom - (this.o.surfaceAt ? this.o.surfaceAt(p.x, bottom + WEDGE_MARGIN, p.z) : this.o.groundAt(p.x, p.z))
    for (let i = 0; i < 8; i++) {
      const cy = p.y + this.corners[3 * i + 1]!
      const x = p.x + this.corners[3 * i]!, z = p.z + this.corners[3 * i + 2]!
      const under = this.o.surfaceAt ? this.o.surfaceAt(x, cy + WEDGE_MARGIN, z) : this.o.groundAt(x, z)
      clearance = Math.min(clearance, cy - under)
    }
    if (clearance <= SUPPORT_GAP) {
      f.vel.y = 0
      if (clearance < 0 && f.wedgeLift > 0) {
        p.y += Math.min(-clearance, f.wedgeLift)
        f.box = undefined
      }
      f.wedgeLift = 0
      return false
    }
    f.box = undefined
    f.vel.y = Math.min(0, f.vel.y) - g * dt
    const drop = Math.min(clearance, -f.vel.y * dt)
    p.y -= drop
    if (drop >= clearance) f.vel.y = 0
    return true
  }

  /** Whether the two faces a wedged fragment was put between are still there on both sides of it: one that is gone (broken, carried off) lets it go. */
  private stillBetweenSides(f: Live): boolean {
    const sweep = this.o.sweep
    const normal = f.wedgeNormal
    if (!sweep || !normal) return true
    const distance = f.wedgeReach
    const p = f.mesh.position
    const [nx, ny, nz] = normal
    // looked for at the height they were found at: it was lifted off a floor since, and a low side (a rail, a foot) may not reach so high
    const from = this.probeFrom, along = this.probeAlong
    from[0] = p.x
    from[1] = f.wedgeY
    from[2] = p.z
    along[0] = nx
    along[1] = ny
    along[2] = nz
    if (sweep(from, along, distance) === null) return false
    along[0] = -nx
    along[1] = -ny
    along[2] = -nz
    return sweep(from, along, distance) !== null
  }

  /**
   * How far out of a face (at `point`, normal `normal`) a fragment that met it is put: its reach, but never through what stands on that side within it (a book against the
   * board behind it, a standing board beside a falling panel); in a gap narrower than it is across (twice its reach) it stays in the middle of the gap. Looked for only
   * within its reach, a side between one and two reaches away was inside the fragment put out of the first face, and put it back out into the first every step.
   */
  private outOfFace(point: readonly [number, number, number], normal: readonly [number, number, number], reach: number): number {
    const sweep = this.o.sweep
    if (!sweep) return reach
    const [x, y, z] = point
    const [nx, ny, nz] = normal
    const behind = sweep([x + nx * WALL_SKIN, y + ny * WALL_SKIN, z + nz * WALL_SKIN], [nx, ny, nz], 2 * reach)
    if (!behind) return reach
    return Math.min(reach, Math.hypot((behind.point[0] ?? x) - x, (behind.point[1] ?? y) - y, (behind.point[2] ?? z) - z) / 2)
  }

  /**
   * The fragment's way this step as the moving piece sees it: from where the piece carried the fragment's start to where the fragment got. A face of the piece on that way
   * stops it on the face, moving as the piece moves there, with what it had across the face kept as off a wall: a panel coming down on a sheet takes it along.
   */
  private meetMover(f: Live, mover: MovingSolid, dt: number): void {
    const p = f.mesh.position
    const shift = this.shift.fromArray(mover.delta)
    const from = this.carried.copy(this.before).applyMatrix4(shift)
    const rx = p.x - from.x, ry = p.y - from.y, rz = p.z - from.z
    const span = Math.hypot(rx, ry, rz)
    if (span < 1e-6) return
    const dir: [number, number, number] = [rx / span, ry / span, rz / span]
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    const reach = (x: number, y: number, z: number) => (Math.abs(e[0] * x + e[1] * y + e[2] * z) * f.half.x + Math.abs(e[4] * x + e[5] * y + e[6] * z) * f.half.y + Math.abs(e[8] * x + e[9] * y + e[10] * z) * f.half.z) * (f.dying ? f.fade : 1)
    const hit = mover.sweep([from.x, from.y, from.z], dir, span + reach(dir[0], dir[1], dir[2]))
    if (!hit) return
    const nx = hit.normal[0] ?? 0, ny = hit.normal[1] ?? 0, nz = hit.normal[2] ?? 0
    // a face it is leaving does not hold it
    if (rx * nx + ry * ny + rz * nz >= 0) return
    const px = hit.point[0] ?? p.x, py = hit.point[1] ?? p.y, pz = hit.point[2] ?? p.z
    // how fast the face moves where it met the fragment: from where that point of the piece was at the last update
    const was = this.v.set(px, py, pz).applyMatrix4(this.unshift.copy(shift).invert())
    const cx = (px - was.x) / dt, cy = (py - was.y) / dt, cz = (pz - was.z) / dt
    // pressed on the face it lies along it, as a sheet under a panel does: on its thinnest side, whatever way it came turned
    this.alongFace(f, nx, ny, nz)
    const off = this.outOfFace([px, py, pz], [nx, ny, nz], (Math.min(f.half.x, f.half.y, f.half.z) * (f.dying ? f.fade : 1)) + 0.002)
    const qx = px + nx * off, qy = py + ny * off, qz = pz + nz * off
    // pushed by the face onto what holds it or into what stands there, with no room left: crushed between them, it is gone from sight
    if (this.pinched(from, qx, qy, qz, off)) {
      // it fades where it was (not where the piece carried it: that may be inside what the piece was pressed into), moving as the piece does
      p.copy(this.before)
      f.vel.set(cx, cy, cz)
      this.crushed++
      f.dying = true
      this.activate(f)
      return
    }
    p.set(qx, qy, qz)
    // as off a wall (`hitWall`), but against the face as it moves: what went into it turns back at a quarter, what runs along it keeps most of it
    const ux = f.vel.x - cx, uy = f.vel.y - cy, uz = f.vel.z - cz
    const inward = Math.min(0, ux * nx + uy * ny + uz * nz)
    const tx = ux - inward * nx, ty = uy - inward * ny, tz = uz - inward * nz
    f.vel.set(cx + tx * WALL_GLIDE - inward * WALL_RESTITUTION * nx, cy + ty * WALL_GLIDE - inward * WALL_RESTITUTION * ny, cz + tz * WALL_GLIDE - inward * WALL_RESTITUTION * nz)
    f.ang.multiplyScalar(0.55)
  }

  /**
   * Whether a fragment the piece carried to `p` and pushed on to (x, y, z), `off` its reach from the face, gets there through something else or ends below what is under it there.
   */
  private pinched(p: THREE_NS.Vector3, x: number, y: number, z: number, off: number): boolean {
    // read from the highest point of its step: where it ended may already be inside the top it was pressed into
    const top = Math.max(y, p.y, this.before.y)
    const floor = this.o.surfaceAt ? this.o.surfaceAt(x, top, z) : this.o.groundAt(x, z)
    if (y - off < floor) return true
    const sweep = this.o.sweep
    const dx = x - p.x, dy = y - p.y, dz = z - p.z
    const length = Math.hypot(dx, dy, dz)
    if (!sweep || length < 1e-6) return false
    return sweep([p.x, p.y, p.z], [dx / length, dy / length, dz / length], length) !== null
  }

  /** Turns the fragment the least way that lays its thinnest side on the face of normal (nx, ny, nz). */
  private alongFace(f: Live, nx: number, ny: number, nz: number): void {
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    const half = [f.half.x, f.half.y, f.half.z]
    let thin = 0
    for (let i = 1; i < 3; i++) if (half[i]! < half[thin]!) thin = i
    const side = e[thin * 4]! * nx + e[thin * 4 + 1]! * ny + e[thin * 4 + 2]! * nz >= 0 ? 1 : -1
    this.v.set(e[thin * 4]! * side, e[thin * 4 + 1]! * side, e[thin * 4 + 2]! * side)
    this.dq.setFromUnitVectors(this.v, this.w.set(nx, ny, nz))
    f.mesh.quaternion.premultiply(this.dq).normalize()
  }

  /**
   * The top of the debris lying under a falling fragment: a piece lands on the pile, not through it, so two flat pieces never end up inside each other. Only pieces
   * below it count (a resting one keeps its box), those whose top is at or below where the faller's bottom was a step ago plus a small step.
   */
  private pileUnder(f: Live, bottom: number, from?: THREE_NS.Vector3): number {
    const p = f.mesh.position
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    const reachX = Math.abs(e[0]) * f.half.x + Math.abs(e[4]) * f.half.y + Math.abs(e[8]) * f.half.z
    const reachZ = Math.abs(e[2]) * f.half.x + Math.abs(e[6]) * f.half.y + Math.abs(e[10]) * f.half.z
    const mine = shadowInto(e, f.half, this.mine)
    const lowest = p.y - (Math.abs(e[1]) * f.half.x + Math.abs(e[5]) * f.half.y + Math.abs(e[9]) * f.half.z)
    let top = Number.NEGATIVE_INFINITY
    this.sideOfPile = false
    // the pieces it lies on (those whose top is the highest under it) and whether one of them is under its centre
    const under = this.under
    under.length = 0
    for (const other of this.list) {
      // a sheet on edge in a gap, held by its two sides, is a knife edge: nothing balances on it (a chip stood on the top of one in the bookcase, over no drawn surface)
      if (other === f || other.dying || other.wedgeNormal) continue
      // kept until it moves again (`step`, `rouse`, `sleep` drop it)
      const box = (other.box ??= restingBox(other))
      // a piece moving in the same step with its centre under this one's bottom holds it too, however high its top: two pieces that fell together (or were
      // made overlapping) come apart one on the other instead of one ending inside the other
      const beneath = !other.asleep && other.mesh.position.y < bottom
      if ((box.top > bottom + PILE_STEP && !beneath) || box.top < top - PILE_STEP) continue
      // but only one it was in already: one it came to sideways in this step (`from`, where it was) is the side of it, and lifted onto its top a scrap falling past
      // the awake debris of a sofa climbed it top after top, 0.3 to 1.3 m up (property-break, seed 20261128); it meets that side as a wall (`hitWall`) or the next step
      // the wrapping boxes are compared first: `shadowsOverlap` takes doubles, boxed on each call, and a piece far from the faller is the common case (a fifth of a frame's allocation)
      if (from && box.top > lowest + SIDE_STEP && (Math.abs(box.x - from.x) >= box.reachX + reachX || Math.abs(box.z - from.z) >= box.reachZ + reachZ || !shadowsOverlap(mine, box.shadow, box.x - from.x, box.z - from.z))) {
        if (Math.abs(box.x - p.x) < box.reachX + reachX && Math.abs(box.z - p.z) < box.reachZ + reachZ && shadowsOverlap(mine, box.shadow, box.x - p.x, box.z - p.z)) this.sideOfPile = true
        continue
      }
      // one at its own height holds it only when both stand on the same floor, and only if made before it: the newer lies on the older instead of in its plane, face on
      // face; two side by side in the air, over no floor, never hold each other up
      if (box.bottom >= lowest - SIDE_BY_SIDE && (other.seq > f.seq || box.bottom > this.pileFloor + SUPPORT_GAP)) continue
      if (Math.abs(box.x - p.x) >= box.reachX + reachX || Math.abs(box.z - p.z) >= box.reachZ + reachZ) continue
      // the wrapping boxes touch: what counts is whether the floor areas the two really cover do (a turned or leaning box wraps far more than it covers)
      if (!shadowsOverlap(mine, box.shadow, box.x - p.x, box.z - p.z)) continue
      // and only when it is on that piece where it stands, its middle above that piece's face over the floor it covers: beside a board leaning over it, under the board's raised end, a
      // chip was put on the board's top, 10 to 20 cm up, and the awake debris of a wardrobe climbed one another top after top, 0.7 m up (property-break, seed 20261128,
      // case 34)
      let at = box.top
      if (box.top > bottom + PILE_STEP) {
        at = faceOver(box, mine, p.x, p.z)
        if (at === Number.NEGATIVE_INFINITY || at >= p.y) continue
      }
      if (at > top + PILE_STEP) under.length = 0
      under.push(box)
      top = Math.max(top, at)
    }
    // a brick on a brick stays only with its centre over it: one standing out past the edge goes over, away from what is under it
    this.offEdge = null
    if (under.length > 0 && !this.isCentreOverOne(under, top, p.x, p.z)) {
      // over none of them alone, it may still be over the area it touches them in (across a gap, or on three around its centre): then it stands
      const contacts = contactsOf(mine, under, p.x, p.z)
      if (!isOverSupport(contacts, [0, 0], 0)) {
        // it goes over away from where it is held
        let x = 0, z = 0
        for (const [cx, cz] of contacts) {
          x -= cx
          z -= cz
        }
        const d = Math.hypot(x, z)
        const way = d > 1e-6 ? { x: x / d, z: z / d } : { x: 1, z: 0 }
        if (!this.isHeldPastEdge(f, e, way, top)) this.offEdge = way
      }
    }
    return top
  }

  /** Whether the centre (`x`, `z`) is over one of the topmost boxes `under` it (`top` high). */
  private isCentreOverOne(under: readonly RestingBox[], top: number, x: number, z: number): boolean {
    for (const box of under) if (box.top >= top - PILE_STEP && shadowsOverlap(POINT, box.shadow, box.x - x, box.z - z)) return true
    return false
  }

  /** The floor under the fragment `pileUnder` is asked about (`floorUnder`, or the ground when that is all that was measured): what two pieces at one height must both stand on. */
  private pileFloor = 0

  /** The level part of the normal of the face the fragment met this step (`hitWall`), or null when it met none. */
  private wallMet: { x: number; z: number } | null = null
  private readonly wallDir: [number, number, number] = [0, 0, 0]
  private readonly wallStart: [number, number, number] = [0, 0, 0]
  /** Whether `hitWall` swept this step's whole way (speed and fall) and met no face. */
  private sweptWhole = false
  /** Where the step's speed (or the wall it met) left the fragment, before anything else moved it. */
  private readonly moved: THREE_NS.Vector3
  private readonly wall = { x: 0, z: 0 }

  /** Whether the face met this step (`wallMet`) faces the level way `way`: what goes that way runs into it. */
  private leansOnWallMet(way: { readonly x: number; readonly z: number }): boolean {
    const wall = this.wallMet
    return wall !== null && wall.x * way.x + wall.z * way.z < 0
  }

  /** Set by `pileUnder`: the way off the edge when the fragment's centre is past what it lies on, else null. */
  private offEdge: { x: number; z: number } | null = null
  /** Whether `pileUnder`, given where the fragment was, found it came sideways into a piece whose top is above its bottom: the side of that piece. */
  private sideOfPile = false

  /** A sheet in the air: drag slows it to a slow fall, and it sways and turns over as it goes. */
  private flutter(f: Live, dt: number): void {
    f.vel.multiplyScalar(Math.exp(-f.air * dt))
    f.vel.x += (this.rng() - 0.5) * SHEET_SWAY * dt
    f.vel.z += (this.rng() - 0.5) * SHEET_SWAY * dt
    f.ang.x += (this.rng() - 0.5) * SHEET_SWAY * 4 * dt
    f.ang.z += (this.rng() - 0.5) * SHEET_SWAY * 4 * dt
  }

  /**
   * On other debris, by the pile's rules (`DEBRIS_BOUNCE_SPEED`): a bounce with a tumble by the speed of its end, Coulomb friction, its spin damped, off the edge of what holds
   * it when its centre is past it (`tip`), else laid flat (`layOnDebris`); one that leans on a side too (`leans`) stays as it lies. True while it is still being laid flat.
   */
  private restOnDebris(f: Live, params: { readonly g: number; readonly dt: number; readonly gy: number; readonly sc: number; readonly tip: { x: number; z: number } | null; readonly leans: boolean }): boolean {
    const { g, dt, gy, sc, tip, leans } = params
    const h = f.half
    if (f.vel.y < -DEBRIS_BOUNCE_SPEED) {
      f.vel.y = -f.vel.y * GROUND_RESTITUTION
      f.vel.x *= GROUND_GLIDE
      f.vel.z *= GROUND_GLIDE
      f.ang.multiplyScalar(GROUND_SPIN_KEPT)
      // a hit on a corner makes it tumble a little: by the speed of its end, so a board metres long is not turned as fast as a chip
      const tumble = Math.min(1, TUMBLE_REACH / Math.max(h.x, h.y, h.z))
      f.ang.x += (this.rng() - 0.5) * 2 * tumble
      f.ang.z += (this.rng() - 0.5) * 2 * tumble
    } else {
      f.vel.y = 0
      this.slide(f, g, dt)
      if (leans) {
        f.ang.set(0, 0, 0)
        return false
      }
      f.ang.multiplyScalar(Math.exp(-6 * dt))
    }
    if (tip) {
      f.vel.x += tip.x * TIP_SPEED * dt * 10
      f.vel.z += tip.z * TIP_SPEED * dt * 10
      f.ang.x += tip.z * TIP_TURN * dt * 10
      f.ang.z -= tip.x * TIP_TURN * dt * 10
      return false
    }
    if (f.vel.lengthSq() >= 4) return false
    const turning = this.layOnDebris(f, dt)
    // turned flatter, it reaches less far down: it stays on what holds it (a board metres long was left centimetres up by each turn, fell, bounced and stood up again)
    const e = this.m.makeRotationFromQuaternion(f.mesh.quaternion).elements
    f.mesh.position.y = gy + (Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z) * sc
    return turning
  }

  /** Tip the fragment lying on other debris towards lying on its flattest face. True while its end is still more than `LAID_GAP` from lying. */
  private layOnDebris(f: Live, dt: number): boolean {
    const mesh = f.mesh
    this.m.makeRotationFromQuaternion(mesh.quaternion)
    const e = this.m.elements
    const up = [e[1]!, e[5]!, e[9]!]
    const half = [f.half.x, f.half.y, f.half.z]
    let small = 0
    for (let i = 1; i < 3; i++) if (half[i]! < half[small]!) small = i
    let axis = small
    // landed on another face, it stays on it only if that face is wide enough for its height: a lump on its side does, a sheet on its edge or a board on its end goes flat
    if (Math.abs(up[small]!) < 0.35 && !f.body) {
      let standing = 0
      for (let i = 1; i < 3; i++) if (Math.abs(up[i]!) > Math.abs(up[standing]!)) standing = i
      const across = Math.min(...half.filter((_, i) => i !== standing))
      if (across >= STAND_RATIO * half[standing]!) axis = standing
    }
    const sign = up[axis]! >= 0 ? 1 : -1
    this.v.set(e[axis * 4]!, e[axis * 4 + 1]!, e[axis * 4 + 2]!).multiplyScalar(sign)
    this.w.set(0, 1, 0)
    this.dq.setFromUnitVectors(this.v, this.w)
    this.q.copy(this.dq).multiply(mesh.quaternion)
    mesh.quaternion.slerp(this.q, Math.min(1, dt * DEBRIS_LAY_RATE))
    // how far its end still is from lying: the lean left, over its longest half
    return Math.sqrt(Math.max(0, 1 - this.v.y * this.v.y)) * Math.max(half[0]!, half[1]!, half[2]!) > LAID_GAP
  }

  /** The fragment's halves (m) at its fade, into `halves`. */
  private scaledHalf(f: Live, sc: number): BoxHalves {
    this.halves.x = f.half.x * sc
    this.halves.y = f.half.y * sc
    this.halves.z = f.half.z * sc
    return this.halves
  }

  /** The speed (m/s, up) of the point it rests on (`support`): its centre's, and its spin's about the centre there. */
  private supportSpeed(f: Live): number {
    const s = this.support
    return f.vel.y + f.ang.z * s.x - f.ang.x * s.z
  }

  /**
   * It hits the floor hard enough to bounce: the point it comes down on goes into it faster than the rebound that lifts it `BOUNCE_LIFT_SHARE` of its thinnest half, and than one
   * step of gravity gives what lies on it.
   */
  private bounces(f: Live, params: { readonly g: number; readonly dt: number; readonly sc: number }): boolean {
    const { g, dt, sc } = params
    const thinnest = Math.min(f.half.x, f.half.y, f.half.z) * sc
    const least = Math.max(2 * g * dt, Math.sqrt(2 * g * BOUNCE_LIFT_SHARE * thinnest) / GROUND_RESTITUTION)
    return this.supportSpeed(f) < -least
  }

  /**
   * The hit on the floor as an impulse at the point it comes down on (`support`): j = (1 + e) v / (1 + n · ((I⁻¹ (r × n)) × r)) per unit of mass, which sends the centre up
   * and turns it by its own inertia about that point. A box landing flat on a face is not turned; one coming down on a corner tumbles as much as its size and the hit give,
   * so a board metres long is turned as a long body is, not as a chip.
   */
  private bounce(f: Live, sc: number): void {
    const s = this.support
    const into = this.supportSpeed(f)
    const rough = ROUGHNESS_SHARE * Math.max(f.half.x, f.half.y, f.half.z) * sc
    s.x += (this.rng() - 0.5) * 2 * rough
    s.z += (this.rng() - 0.5) * 2 * rough
    // r × n with n up, and I⁻¹ of it: the spin a unit impulse up at the point gives
    const turn = this.w.set(-s.z, 0, s.x)
    applyInverseInertia({ e: this.m.elements, half: this.scaledHalf(f, sc), v: turn })
    const share = 1 + (turn.z * s.x - turn.x * s.z)
    const impulse = (-(1 + GROUND_RESTITUTION) * into) / share
    f.vel.y += impulse
    f.ang.addScaledVector(turn, impulse)
    f.vel.x *= GROUND_GLIDE
    f.vel.z *= GROUND_GLIDE
    f.ang.multiplyScalar(GROUND_SPIN_KEPT)
  }

  /**
   * Coulomb friction on the floor: the sliding speed falls by mu g each second, so a piece leaving at v slides v^2 / (2 mu g), as a body of the piece system does (a snapped
   * shovel handle thrown at 7.5 m/s comes to rest 5.7 m away, near the blade, not a metre from where it broke).
   */
  private slide(f: Live, g: number, dt: number): void {
    const sliding = Math.hypot(f.vel.x, f.vel.z)
    const kept = sliding > 0 ? Math.max(0, sliding - DEBRIS_FRICTION * g * dt) / sliding : 0
    f.vel.x *= kept
    f.vel.z *= kept
  }

  /**
   * On the floor and not bouncing: friction acts on its foot (the point it rests on), which slides or holds while the piece turns over it; it turns only as what it rests on lets
   * it (not at all on a face, only about the edge on an edge), its spin about the vertical falls by the friction under it, and gravity tips it over its foot (`settle`). True
   * while it is still turning over.
   */
  private restOn(f: Live, params: { readonly g: number; readonly dt: number; readonly sc: number }): boolean {
    const { g, dt, sc } = params
    const s = this.support
    const ang = f.ang
    const dx = -s.x, dy = -s.y, dz = -s.z
    // its spin about the line from its foot to its centre (`twist`) moves neither: a slat on its end spinning about its own length. The rest is the turn over the foot,
    // and only that is what the floor lets or stops below. Read as one, the horizontal share of a twist was taken for a turn over the foot, stopped by what it rests on
    // and by the face it would land on, and what was stopped went into the speed of the centre through the whole lever: a sauna's bench slat 1.73 m long that came down
    // on its end spinning about its length left the floor at 60 m/s and went 170 m (property-break, seed 20261128, case 158)
    const reach2 = dx * dx + dy * dy + dz * dz
    const along = reach2 > 0 ? (ang.x * dx + ang.y * dy + ang.z * dz) / reach2 : 0
    const twist = this.twist.set(dx * along, dy * along, dz * along)
    ang.sub(twist)
    // the friction under it slows that twist: a torque mu g r over an inertia r² (r its radius of gyration about the line), into the floor
    const half = this.scaledHalf(f, sc)
    const spun = twist.length()
    if (spun > 0) {
      const gyration = Math.sqrt(inertiaAbout({ e: this.m.elements, half, x: twist.x / spun, y: twist.y / spun, z: twist.z / spun }))
      twist.multiplyScalar(gyration > 0 ? Math.max(0, spun - (DEBRIS_FRICTION * g * dt) / gyration) / spun : 0)
    }
    // and the spin about the vertical that is left, as a torque mu g r over its inertia about the vertical
    const upright = Math.sqrt(inertiaAbout({ e: this.m.elements, half, x: 0, y: 1, z: 0 }))
    if (upright > 0) ang.y = Math.sign(ang.y) * Math.max(0, Math.abs(ang.y) - (DEBRIS_FRICTION * g * dt) / upright)
    // it turns over its foot only as what it rests on lets it; what that stops goes into the floor, not into the speed of its centre (taken off after the foot's speed
    // was read, the foot kept the speed of the turn it no longer had and the centre took it)
    this.heldTurn(ang)
    // the foot's speed along the floor: the centre's less what its turn about the centre moves the foot by
    f.vel.x -= ang.y * dz - ang.z * dy
    f.vel.z -= ang.x * dy - ang.y * dx
    this.slide(f, g, dt)
    const footX = f.vel.x
    const footZ = f.vel.z
    const lever = this.lever
    lever.x = dx
    lever.y = dy
    lever.z = dz
    const slow = footX * footX + footZ * footZ < 2 * g * SETTLE_FALL_HALVES * Math.max(half.x, half.y, half.z)
    const turning = slow && this.settle(f, g, dt)
    // the centre moves as the foot does and as the turn over the foot carries it; the twist turns it about that line
    f.vel.x = footX + (ang.y * lever.z - ang.z * lever.y)
    f.vel.y = ang.z * lever.x - ang.x * lever.z
    f.vel.z = footZ + (ang.x * lever.y - ang.y * lever.x)
    // and the twist turns it only as what it rests on lets it too: a chip lying on its face, its foot off its middle, kept the level share of its twist and rocked on
    // its face for good. Only the twist is held here: the turn `settle` just gave it over an edge is the one that lays it down (held too, the centre kept the speed
    // that turn gave it and slid on for good)
    this.heldTurn(twist)
    ang.add(twist)
    return turning
  }

  /** What of the spin `ang` the support lets turn it over its foot: nothing level on a face, only about the edge on an edge; what it stops goes into the floor. */
  private heldTurn(ang: THREE_NS.Vector3): void {
    const s = this.support
    if (s.count >= 3) {
      ang.x = 0
      ang.z = 0
    } else if (s.count === 2) {
      const onEdge = ang.x * s.edgeX + ang.z * s.edgeZ
      ang.x = onEdge * s.edgeX
      ang.z = onEdge * s.edgeZ
    }
  }

  /**
   * Gravity tips it over what it rests on (`support`), as a rigid body tips over its foot: the turn m g × the lever from the foot to the centre (`lever`), over its inertia about
   * the foot (its own, more the lever squared), so the time to lie down goes as √(L / g), never at a fixed rate. On a face it does not turn; balanced on a face too narrow for
   * it, or on an edge, it is let over (`nudge`, which moves `lever` to that edge). Its turn this step stops where the face it falls onto reaches the floor, and that face then
   * holds it. True while it still turns.
   */
  private settle(f: Live, g: number, dt: number): boolean {
    const s = this.support
    const e = this.m.elements
    const half = this.halves
    const reach = Math.max(half.x, half.y, half.z)
    const lever = this.lever
    // the lever × (0, -g, 0): what gravity turns it by about its foot, as far as what it rests on lets it
    let torqueX = g * lever.z
    let torqueZ = -g * lever.x
    if (s.count >= 3) {
      torqueX = 0
      torqueZ = 0
    } else if (s.count === 2) {
      const along = torqueX * s.edgeX + torqueZ * s.edgeZ
      torqueX = along * s.edgeX
      torqueZ = along * s.edgeZ
    }
    const torque = Math.hypot(torqueX, torqueZ)
    const ang = f.ang
    if (torque <= g * SUPPORT_SHARE * reach && ang.x === 0 && ang.z === 0) {
      if (s.count >= 3 && !this.isUnsteady(f)) return false
      if (!this.nudge(f, g)) return false
    } else if (torque > 0) {
      const axisX = torqueX / torque
      const axisZ = torqueZ / torque
      const along = lever.x * axisX + lever.z * axisZ
      const inertia = inertiaAbout({ e, half, x: axisX, y: 0, z: axisZ }) + lever.x * lever.x + lever.y * lever.y + lever.z * lever.z - along * along
      ang.x += ((axisX * torque) / inertia) * dt
      ang.z += ((axisZ * torque) / inertia) * dt
    }
    const spin = Math.hypot(ang.x, ang.z)
    if (spin === 0) return false
    // it turns over its foot no further than the face it falls onto: that one lands this step, and holds it from the next
    const landing = turnToLanding({ corners: this.corners, pivot: { x: -lever.x, y: -lever.y, z: -lever.z }, axisX: ang.x / spin, axisZ: ang.z / spin, reach })
    if (spin * dt > landing) {
      ang.x *= landing / (spin * dt)
      ang.z *= landing / (spin * dt)
    }
    return true
  }

  /**
   * It stands on a face it would not stay on: a sheet on its edge or a board on its end (the face narrower than `STAND_RATIO` of its height), or a big piece on any face but
   * its flattest.
   */
  private isUnsteady(f: Live): boolean {
    const e = this.m.elements
    const up = [Math.abs(e[1]!), Math.abs(e[5]!), Math.abs(e[9]!)] as const
    const half = [f.half.x, f.half.y, f.half.z] as const
    let small = 0
    let standing = 0
    for (let i = 1; i < 3; i++) {
      if (half[i]! < half[small]!) small = i
      if (up[i]! > up[standing]!) standing = i
    }
    // on a face as flat as its flattest (a cube on any face), it lies
    if (f.body) return half[standing]! > half[small]! * (1 + SUPPORT_SHARE)
    const across = Math.min(...half.filter((_, i) => i !== standing))
    return across < STAND_RATIO * half[standing]!
  }

  /**
   * Let over the edge towards lying on its flattest face, from balance: the spin about that edge that lifts its centre over it with `NUDGE_ENERGY_SHARE` to spare (½ I ω² =
   * m g Δh), so it falls from there by its own weight, as a piece a breath tipped over. The edge becomes the lever (`lever`). False when there is no way down to that face.
   */
  private nudge(f: Live, g: number): boolean {
    const e = this.m.elements
    const half = this.halves
    const tolerance = SUPPORT_SHARE * Math.max(half.x, half.y, half.z)
    let small = 0
    if (half.y < half.x) small = 1
    if (half.z < (small === 1 ? half.y : half.x)) small = 2
    // the flattest face's normal v, up, and the axis that turns it up: v × y
    const sign = e[small * 4 + 1]! >= 0 ? 1 : -1
    const axisX = -e[small * 4 + 2]! * sign
    const axisZ = e[small * 4]! * sign
    const length = Math.hypot(axisX, axisZ)
    if (length < SUPPORT_SHARE) return false
    const kx = axisX / length
    const kz = axisZ / length
    // the edge it goes over: the corners it rests on furthest the way it falls (k × y)
    const c = this.corners
    const floor = this.support.y + tolerance
    let far = -Infinity
    for (let i = 0; i < 8; i++) if (c[3 * i + 1]! <= floor) far = Math.max(far, kx * c[3 * i + 2]! - kz * c[3 * i]!)
    let count = 0, x = 0, y = 0, z = 0
    for (let i = 0; i < 8; i++) {
      if (c[3 * i + 1]! > floor || kx * c[3 * i + 2]! - kz * c[3 * i]! < far - tolerance) continue
      count++
      x += c[3 * i]!
      y += c[3 * i + 1]!
      z += c[3 * i + 2]!
    }
    const lever = this.lever
    lever.x = -x / count
    lever.y = -y / count
    lever.z = -z / count
    const along = lever.x * kx + lever.z * kz
    const square = lever.x * lever.x + lever.y * lever.y + lever.z * lever.z - along * along
    const rise = Math.max(Math.sqrt(square) - lever.y, tolerance)
    const inertia = inertiaAbout({ e, half, x: kx, y: 0, z: kz }) + square
    const spinOfInertia = Math.sqrt((2 * g * rise * (1 + NUDGE_ENERGY_SHARE)) / inertia)
    f.ang.x = kx * spinOfInertia
    f.ang.z = kz * spinOfInertia
    return true
  }

  /** Remove the fragments of one object (after `restore`). */
  removeHome(home: string): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].home === home) {
        this.instances.remove(this.list[i].mesh)
        this.o.scene.remove(this.list[i].mesh)
        this.release(this.list[i])
        this.dropOwn(this.list[i])
        this.deactivate(this.list[i])
        this.list[i].deadline = Infinity
        this.list.splice(i, 1)
      }
    }
  }

  clear(): void {
    this.trail?.clear()
    this.instances.clear()
    for (const f of this.list) {
      this.o.scene.remove(f.mesh)
      this.release(f)
      this.dropOwn(f)
    }
    this.list.length = 0
    this.active.length = 0
    this.mortal.length = 0
    this.nextDeadline = Infinity
  }

  /** `clear`, the random stream back to its seed and the tick to 0: what comes next flies as on a new system. */
  reset(): void {
    this.clear()
    this.rng = createRng(FRAGMENT_SEED)
    this.tick = 0
  }

  dispose(): void {
    this.clear()
    this.instances.dispose()
    this.warmInstanced?.dispose()
    this.warmInstanced = null
    this.box.dispose()
    this.markGeometry?.dispose()
    this.markMaterial?.dispose()
    for (const g of this.shardGeos) g?.dispose()
    this.shardGeos = []
    for (const variants of this.shapeGeos.values()) for (const g of variants) g?.dispose()
    this.shapeGeos.clear()
    for (const m of this.materials.values()) m.dispose()
    this.materials.clear()
  }
}
