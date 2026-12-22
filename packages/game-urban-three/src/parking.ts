import type * as THREE_NS from 'three'
import { PARKING_RULES, bayKindOf } from '@adatechnology/game-urban/networks'
import type { ParkingBay } from '@adatechnology/game-urban/networks'

type Three = typeof THREE_NS

export type ParkingDrawParams = {
  readonly bays: readonly ParkingBay[]
  /** z of the road's edge at each kerb (side 0 is the one with the smaller z): the bay lane lies on the road from it. */
  readonly kerbZ: readonly [number, number]
  /** Width of the gutter along each kerb (default 0): the lines across the bays start past it, on the road's own surface, never over the concrete of the gutter that rises to the kerb. */
  readonly gutter?: number
}

export type DrawnParking = { readonly root: THREE_NS.Object3D; /** The centre of a bay's lane: where a car stands, or the middle of a bike (x, z). */ centreOf(bay: ParkingBay): readonly [number, number]; dispose(): void }

const PAINT = 0xf0f0ea
const LINE = 0.1
const GLYPH_HEIGHT = 0.5
const GLYPH_WIDTH = 0.34
const GLYPH_GAP = 0.12
const STROKE = 0.08
/** The word's middle, this far inside the bay's front line: the bikes stand behind it (the bay is `bikeLength` plus the word's strip deep). */
const WORD_OFFSET = 0.3

/** The paint is flat: a stroke over another lies this much higher (rule 13: a detail lifts at least 2 mm), strokes of one layer never overlap. */
const PAINT_Y = 0.007
const LAYER_STEP = 0.002

/** u across, v up, and the layer of the stroke: the strokes that overlap each other (a bar over the end of a stem) are on different layers. */
type Stroke = readonly [u0: number, v0: number, u1: number, v1: number, layer: number]
/** The letters of "MOTO" as strokes on a unit box: painted road lettering, no texture. */
const GLYPHS: Record<'M' | 'O' | 'T', readonly Stroke[]> = {
  M: [[0, 0, 0, 1, 0], [1, 0, 1, 1, 0], [0, 1, 0.5, 0.45, 1], [0.5, 0.45, 1, 1, 2]],
  O: [[0, 0, 0, 1, 0], [1, 0, 1, 1, 0], [0, 0, 1, 0, 1], [0, 1, 1, 1, 1]],
  T: [[0.5, 0, 0.5, 1, 0], [0, 1, 1, 1, 1]],
}
const MOTO_WORD = ['M', 'O', 'T', 'O'] as const

/** The kerb of a stretch with gaps cut for the lowered kerbs: the runs of stone left, as footprints for `drawKerbs`. */
export function kerbRunsOf({ x0, x1, z0, z1, gaps }: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly gaps: readonly { readonly x0: number; readonly x1: number }[] }): [number, number, number, number][] {
  const runs: [number, number, number, number][] = []
  let cursor = x0
  for (const gap of [...gaps].sort((a, b) => a.x0 - b.x0)) {
    if (gap.x0 > cursor) runs.push([cursor, z0, gap.x0, z1])
    cursor = Math.max(cursor, gap.x1)
  }
  if (cursor < x1) runs.push([cursor, z0, x1, z1])
  return runs
}

/**
 * The bays painted on the road: a line across at each bay's end and one along the lane's inner edge over each run of bays (white, 10 cm). No ramp is laid at a lowered kerb: its access ramp belongs to the sidewalk (`drivewayOf` of game-urban), never to the lane. Flat quads of one shared material; nothing per frame.
 */
export function drawParking(THREE: Three, { bays, kerbZ, gutter = 0 }: ParkingDrawParams): DrawnParking {
  const root = new THREE.Group()
  root.name = 'street:parking'
  const paint = new THREE.MeshStandardMaterial({ color: PAINT, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const laneEdge = (side: 0 | 1): number => (side === 0 ? kerbZ[0] + PARKING_RULES.bayWidth : kerbZ[1] - PARKING_RULES.bayWidth)
  const laneMid = (side: 0 | 1): number => (side === 0 ? kerbZ[0] + PARKING_RULES.bayWidth / 2 : kerbZ[1] - PARKING_RULES.bayWidth / 2)
  const paintBox = (x0: number, z0: number, x1: number, z1: number, layer = 0): void => {
    const mesh = new THREE.Mesh(flat, paint)
    mesh.scale.set(x1 - x0, 1, z1 - z0)
    mesh.position.set((x0 + x1) / 2, PAINT_Y + layer * LAYER_STEP, (z0 + z1) / 2)
    root.add(mesh)
  }
  const paintWord = (bay: ParkingBay, far: number): void => {
    // the word reads from the sidewalk of its side: left to right as that person sees it, its top toward the road
    const word = MOTO_WORD.length * GLYPH_WIDTH + (MOTO_WORD.length - 1) * GLYPH_GAP
    const sign = bay.side === 0 ? -1 : 1
    const centre: readonly [number, number] = [(bay.x0 + bay.x1) / 2, far + sign * WORD_OFFSET]
    MOTO_WORD.forEach((letter, index) => {
      const start = -word / 2 + index * (GLYPH_WIDTH + GLYPH_GAP)
      for (const [u0, v0, u1, v1, layer] of GLYPHS[letter]) {
        const at = (u: number, v: number): readonly [number, number] => [centre[0] + sign * (start + u * GLYPH_WIDTH), centre[1] - sign * (v - 0.5) * GLYPH_HEIGHT]
        const [ax, az] = at(u0, v0)
        const [bx, bz] = at(u1, v1)
        const stroke = new THREE.Mesh(flat, paint)
        const length = Math.hypot(bx - ax, bz - az) + STROKE
        stroke.scale.set(length, 1, STROKE)
        // over the bay's lines (layers 0 and 1), which the word's strokes may touch at the edge
        stroke.position.set((ax + bx) / 2, PAINT_Y + (layer + 2) * LAYER_STEP, (az + bz) / 2)
        stroke.rotation.y = -Math.atan2(bz - az, bx - ax)
        root.add(stroke)
      }
    })
  }
  /** The bays of one kind on a side, split into the runs that touch end to end. */
  const runsOf = (side: 0 | 1, kind: 'car' | 'moto'): ParkingBay[][] => {
    const runs: ParkingBay[][] = []
    for (const bay of bays.filter((entry) => entry.side === side && bayKindOf(entry) === kind).sort((a, b) => a.x0 - b.x0)) {
      const run = runs[runs.length - 1]
      if (run && Math.abs(bay.x0 - run[run.length - 1]!.x1) < 1e-6) run.push(bay)
      else runs.push([bay])
    }
    return runs
  }
  for (const side of [0, 1] as const) {
    const near = kerbZ[side]
    const motoFar = side === 0 ? near + PARKING_RULES.motoBayDepth : near - PARKING_RULES.motoBayDepth
    const carFar = laneEdge(side)
    const motoRuns = runsOf(side, 'moto')
    const carRuns = runsOf(side, 'car')
    // one line across at each boundary, however many runs share it: the farthest reach of the runs that end or start there
    const reach = new Map<number, number>()
    const reachAt = (x: number, far: number): void => {
      const key = Math.round(x * 1e4)
      const current = reach.get(key)
      if (current === undefined || Math.abs(far - near) > Math.abs(current - near)) reach.set(key, far)
    }
    for (const [runs, far] of [[motoRuns, motoFar], [carRuns, carFar]] as const) {
      for (const run of runs) for (const x of [run[0]!.x0, ...run.map((bay) => bay.x1)]) reachAt(x, far)
    }
    for (const [key, far] of reach) {
      const x = key / 1e4
      const from = near + gutter * Math.sign(far - near)
      paintBox(x - LINE / 2, Math.min(from, far), x + LINE / 2, Math.max(from, far))
    }
    // the line along the far edge of a run lies a layer over the lines across it
    for (const [runs, far] of [[motoRuns, motoFar], [carRuns, carFar]] as const) {
      for (const run of runs) paintBox(run[0]!.x0 - LINE / 2, far - LINE / 2, run[run.length - 1]!.x1 + LINE / 2, far + LINE / 2, 1)
    }
    for (const run of motoRuns) for (const bay of run) paintWord(bay, motoFar)
  }
  return {
    root,
    centreOf: (bay) => [(bay.x0 + bay.x1) / 2, bayKindOf(bay) === 'moto' ? kerbZ[bay.side] + (bay.side === 0 ? 1 : -1) * PARKING_RULES.bikeLength / 2 : laneMid(bay.side)],
    dispose() {
      flat.dispose()
      paint.dispose()
      root.removeFromParent()
    },
  }
}
