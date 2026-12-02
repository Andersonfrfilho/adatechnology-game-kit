import { describe, expect, it } from 'vitest'

import { lehmer } from '../src/random'
import type { VfxCore } from '../src/core'
import { Enclosures } from '../src/enclosures'
import { createChunkPool, spawnChunk } from '../src/pools/chunks'
import { updateChunks } from '../src/pools/chunk-motion'
import { WorkshopEngine } from '../src/workshop/engine'

/**
 * Effect debris (workshop pool and explosion chunks) at sizes from 5 cm to 2 m: once settled, a piece lies on a face, on the ground (not in it, not over
 * it), no higher than it was thrown from, and stays still. The same class as the planks standing on end (spec 020): rules written for a chip, applied to
 * a bonnet.
 */

type Shape = 'cube' | 'plate' | 'plank'
type Size3 = readonly [number, number, number]

const LENGTHS = [0.05, 0.1, 0.3, 0.6, 1.0, 1.6, 2.0] as const
const SHAPES: readonly Shape[] = ['cube', 'plate', 'plank']
const THROWS = 40
const STEP = 1 / 60
const SECONDS = 20
/** Thrown from 0.8 m, or from just above the ground for a piece bigger than that. */
const spawnHeightFor = (size: Size3): number => Math.max(0.8, Math.hypot(...size) * 0.5 + 0.05)
/** A face is down when one local axis is within ~2.5 degrees of vertical. */
const FACE_DOWN = 0.999
/** Contact error a viewer cannot see, metres or share of the thinnest side, whichever is larger. */
const CONTACT_TOLERANCE = 0.002
/** `chunk-motion.ts` seats a chunk 5% of its height into the ground on purpose (floor at 0.45 · sy): just above that is a defect. */
const CONTACT_SHARE = 0.06

const sizeOf = (shape: Shape, length: number): Size3 => {
  if (shape === 'cube') return [length, length, length]
  if (shape === 'plate') return [length, length * 0.04, length * 0.75]
  return [length, length * 0.05, length * 0.15]
}

type Pose = { readonly x: number; readonly y: number; readonly z: number; readonly rx: number; readonly ry: number; readonly rz: number }

type RestReading = {
  /** No local axis vertical: resting on an edge or a corner. */
  readonly onEdge: boolean
  /** Resting on a face, but not the biggest one (a plate on its rim). */
  readonly onNarrowFace: boolean
  /** Standing taller than the narrow side of the face it is on (a plank on its end or edge, a plate on its rim): it would topple. */
  readonly standsTall: boolean
  /** Metres of the drawn box below the ground (positive) or over it (negative). */
  readonly sink: number
  readonly thickness: number
}

/** The drawn box (three.js Euler XYZ, columns of Rx·Ry·Rz): which axis points down and how far the lowest point is from the ground at 0. */
function readRest(pose: Pose, size: Size3): RestReading {
  const cx = Math.cos(pose.rx), sx = Math.sin(pose.rx), cy = Math.cos(pose.ry), sy = Math.sin(pose.ry), cz = Math.cos(pose.rz), sz = Math.sin(pose.rz)
  // world y component of each local axis
  const up = [sx * sy * cz + cx * sz, cx * cz - sx * sy * sz, -sx * cy] as const
  const half = [size[0] / 2, size[1] / 2, size[2] / 2] as const
  const halfHeight = Math.abs(up[0]) * half[0] + Math.abs(up[1]) * half[1] + Math.abs(up[2]) * half[2]
  const downAxis = up.findIndex((component) => Math.abs(component) > FACE_DOWN)
  const thickness = Math.min(...size)
  const sortedHalves = [...half].sort((a, b) => a - b)
  return {
    onEdge: downAxis < 0,
    onNarrowFace: downAxis >= 0 && half[downAxis]! > sortedHalves[0]! * 1.01,
    standsTall: downAxis >= 0 && half[downAxis]! > Math.min(half[(downAxis + 1) % 3]!, half[(downAxis + 2) % 3]!) * 1.01,
    sink: halfHeight - pose.y,
    thickness,
  }
}

type Tally = {
  shape: Shape
  length: number
  thrown: number
  neverRested: number
  onEdge: number
  onNarrowFace: number
  standsTall: number
  buried: number
  floating: number
  aboveSpawn: number
  movedAfterRest: number
  worstSink: number
  worstFloat: number
  tipSpeedAtLaunch: number
}

const emptyTally = (shape: Shape, length: number): Tally => ({
  shape, length, thrown: 0, neverRested: 0, onEdge: 0, onNarrowFace: 0, standsTall: 0, buried: 0, floating: 0, aboveSpawn: 0, movedAfterRest: 0, worstSink: 0, worstFloat: 0, tipSpeedAtLaunch: 0,
})

function tallyRest(tally: Tally, pose: Pose, size: Size3, spawnY: number): void {
  const reading = readRest(pose, size)
  const tolerance = Math.max(CONTACT_TOLERANCE, reading.thickness * CONTACT_SHARE)
  if (reading.onEdge) tally.onEdge++
  if (reading.onNarrowFace) tally.onNarrowFace++
  if (reading.standsTall) tally.standsTall++
  if (reading.sink > tolerance) tally.buried++
  if (-reading.sink > tolerance) tally.floating++
  if (pose.y > spawnY + 1e-6) tally.aboveSpawn++
  tally.worstSink = Math.max(tally.worstSink, reading.sink)
  tally.worstFloat = Math.max(tally.worstFloat, -reading.sink)
}

const poseOf = (piece: Pose): Pose => ({ x: piece.x, y: piece.y, z: piece.z, rx: piece.rx, ry: piece.ry, rz: piece.rz })
const samePose = (a: Pose, b: Pose): boolean => a.x === b.x && a.y === b.y && a.z === b.z && a.rx === b.rx && a.ry === b.ry && a.rz === b.rz

/** Workshop debris: one piece per engine, thrown from 0.8 m (higher for a big piece) with the recipes' defaults (spin 12 rad/s, bounce 0.3), flat ground at 0. */
function measureWorkshop(shape: Shape, length: number): Tally {
  const tally = emptyTally(shape, length)
  const size = sizeOf(shape, length)
  const spawnHeight = spawnHeightFor(size)
  for (let seed = 1; seed <= THROWS; seed++) {
    const engine = new WorkshopEngine({ random: lehmer(seed), groundAt: () => 0 })
    engine.debrisPiece({ p: [0, spawnHeight, 0], dir: [0, 1, 0], cone: 1.3, sp: [2, 6], size, k: [1, 1], life: SECONDS + 5 })
    const piece = engine.debris.pieces.find((entry) => entry.on)!
    tally.thrown++
    tally.tipSpeedAtLaunch = Math.max(tally.tipSpeedAtLaunch, Math.hypot(piece.ax, piece.ay, piece.az) * Math.hypot(...size) * 0.5)
    let restPose: Pose | undefined
    for (let frame = 0; frame < SECONDS / STEP; frame++) {
      engine.debris.update(STEP)
      if (piece.rest && !restPose) restPose = poseOf(piece)
    }
    if (!restPose) {
      tally.neverRested++
      continue
    }
    if (!samePose(restPose, poseOf(piece))) tally.movedAfterRest++
    tallyRest(tally, piece, size, spawnHeight)
  }
  return tally
}

/** A core with only what `updateChunks` reads: the chunks, gravity, flat ground at 0, no solids, and no marks or smoke. */
function chunkCore(): VfxCore {
  const core = { chunks: createChunkPool(1, lehmer(1)), confiner: new Enclosures(), gravity: 9.8, groundAt: () => 0, layers: { mark: false, smoke: false } }
  return core as unknown as VfxCore
}

/** Explosion chunks: thrown as `composeDebris` throws them (4-11 m/s up and out, spin ±12 rad/s), at the size under test. */
function measureChunks(shape: Shape, length: number): Tally {
  const tally = emptyTally(shape, length)
  const size = sizeOf(shape, length)
  const spawnHeight = spawnHeightFor(size)
  for (let seed = 1; seed <= THROWS; seed++) {
    const core = chunkCore()
    const random = lehmer(seed)
    const speed = random.between(4, 11)
    const chunk = spawnChunk(core.chunks, random, { x: 0, y: spawnHeight, z: 0, vx: speed * 0.3, vy: speed * 0.9 + 2, vz: 0, sx: size[0], sy: size[1], sz: size[2] })
    tally.thrown++
    tally.tipSpeedAtLaunch = Math.max(tally.tipSpeedAtLaunch, Math.hypot(chunk.ax, chunk.ay, chunk.az) * Math.hypot(...size) * 0.5)
    let restPose: Pose | undefined
    for (let frame = 0; frame < SECONDS / STEP; frame++) {
      updateChunks(core, STEP)
      if (chunk.rest && !restPose) restPose = poseOf(chunk)
    }
    if (!restPose) {
      tally.neverRested++
      continue
    }
    if (!samePose(restPose, poseOf(chunk))) tally.movedAfterRest++
    tallyRest(tally, chunk, size, spawnHeight)
  }
  return tally
}

const failures = (tally: Tally): number =>
  tally.neverRested + tally.onEdge + tally.standsTall + tally.buried + tally.floating + tally.aboveSpawn + tally.movedAfterRest

/** The tips of a piece thrown with the default spin move at about the same speed at every size (a long piece turns slower, it does not whip faster). */
function expectTipSpeedBlindToSize(tallies: readonly Tally[]): void {
  const speeds = tallies.map((t) => t.tipSpeedAtLaunch)
  expect(Math.max(...speeds) / Math.min(...speeds)).toBeLessThan(1.5)
}

function report(label: string, tallies: readonly Tally[]): void {
  const rows = tallies.map((t) => ({
    shape: t.shape, length: t.length, onEdge: t.onEdge, narrowFace: t.onNarrowFace, standsTall: t.standsTall, buried: t.buried, floating: t.floating, neverRested: t.neverRested,
    worstSinkCm: +(t.worstSink * 100).toFixed(1), worstFloatCm: +(t.worstFloat * 100).toFixed(1), tipMs: +t.tipSpeedAtLaunch.toFixed(1),
  }))
  console.log(`\n${label} (${THROWS} throws each)`)
  console.table(rows)
}

/** The car explosion's big pieces (`effects/vehicles/boom.ts`), with their own spin and bounce, thrown as the recipe throws them. */
const BOOM_PIECES = [
  { name: 'bonnet', size: [1.6, 0.06, 1.2] as Size3, v: [0, 9, 0] as Size3, spin: 6, bounce: 0.2 },
  { name: 'door', size: [0.06, 0.7, 1.1] as Size3, v: [4, 3, 0] as Size3, spin: 5, bounce: 0.2 },
  { name: 'wheel', size: [0.3, 0.76, 0.76] as Size3, v: [3, 4, 2] as Size3, spin: 8, bounce: 0.4 },
] as const

function measureBoomPiece(piece: (typeof BOOM_PIECES)[number]): Tally & { name: string } {
  const tally = { ...emptyTally('plate', Math.max(...piece.size)), name: piece.name }
  for (let seed = 1; seed <= THROWS; seed++) {
    const engine = new WorkshopEngine({ random: lehmer(seed), groundAt: () => 0 })
    engine.debrisPiece({ p: [0, 1, 0], v: [piece.v[0], piece.v[1], piece.v[2]], sp: 0, size: piece.size, spin: piece.spin, bounce: piece.bounce, life: SECONDS + 5 })
    const drawn = engine.debris.pieces.find((entry) => entry.on)!
    tally.thrown++
    tally.tipSpeedAtLaunch = Math.max(tally.tipSpeedAtLaunch, Math.hypot(drawn.ax, drawn.ay, drawn.az) * Math.hypot(...piece.size) * 0.5)
    for (let frame = 0; frame < SECONDS / STEP; frame++) engine.debris.update(STEP)
    if (!drawn.rest) tally.neverRested++
    else tallyRest(tally, drawn, piece.size, 1)
  }
  return tally
}

describe('effect debris lies down at every size (5 cm to 2 m)', () => {
  it('car explosion pieces (bonnet, doors, wheel)', () => {
    const tallies = BOOM_PIECES.map(measureBoomPiece)
    console.log(`\neffects/vehicles/boom.ts (${THROWS} throws each)`)
    console.table(tallies.map((t) => ({ piece: t.name, onEdge: t.onEdge, narrowFace: t.onNarrowFace, standsTall: t.standsTall, buried: t.buried, worstSinkCm: +(t.worstSink * 100).toFixed(1), tipMs: +t.tipSpeedAtLaunch.toFixed(1) })))
    expect(tallies.filter((t) => failures(t) > 0).map((t) => t.name)).toEqual([])
  })

  it('workshop debris pool', () => {
    const tallies = SHAPES.flatMap((shape) => LENGTHS.map((length) => measureWorkshop(shape, length)))
    report('workshop/debris.ts', tallies)
    expectTipSpeedBlindToSize(tallies)
    expect(tallies.filter((t) => failures(t) > 0).map((t) => `${t.shape} ${t.length} m`)).toEqual([])
  })

  it('explosion chunks', () => {
    const tallies = SHAPES.flatMap((shape) => LENGTHS.map((length) => measureChunks(shape, length)))
    report('pools/chunk-motion.ts', tallies)
    expectTipSpeedBlindToSize(tallies)
    expect(tallies.filter((t) => failures(t) > 0).map((t) => `${t.shape} ${t.length} m`)).toEqual([])
  })
})
