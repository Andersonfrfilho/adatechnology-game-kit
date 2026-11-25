import type * as THREE_NS from 'three'
import { PARKING_RULES, bayKindOf } from '@adatechnology/game-urban/networks'
import type { ParkingBay } from '@adatechnology/game-urban/networks'

import { KERB_HEIGHT } from './kerbs'

type Three = typeof THREE_NS

export type ParkingDrawParams = {
  readonly bays: readonly ParkingBay[]
  /** z of the road's edge at each kerb (side 0 is the one with the smaller z): the bay lane lies on the road from it. */
  readonly kerbZ: readonly [number, number]
  /** The lowered kerbs (guia rebaixada): the gap in the kerb stone is the caller's (`kerbRunsOf`), this lays the ramp. */
  readonly lowered: readonly { readonly x0: number; readonly x1: number; readonly side: 0 | 1 }[]
}

export type DrawnParking = { readonly root: THREE_NS.Object3D; /** The centre of a bay's lane: where a car stands, or the middle of the moto bay's depth (x, z). */ centreOf(bay: ParkingBay): readonly [number, number]; dispose(): void }

const PAINT = 0xf0f0ea
const LINE = 0.1
const RAMP_WIDTH = 0.5
const GLYPH_HEIGHT = 0.5
const GLYPH_WIDTH = 0.34
const GLYPH_GAP = 0.12
const STROKE = 0.08
/** The word stands just past the bay's front line: the bikes cover the bay's whole depth, so inside it the word would be hidden. */
const WORD_OFFSET = 0.35

type Stroke = readonly [u0: number, v0: number, u1: number, v1: number]
/** The letters of "MOTO" as strokes on a unit box (u across, v up): painted road lettering, no texture. */
const GLYPHS: Record<'M' | 'O' | 'T', readonly Stroke[]> = {
  M: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 1, 0.5, 0.45], [0.5, 0.45, 1, 1]],
  O: [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0, 1, 0], [0, 1, 1, 1]],
  T: [[0.5, 0, 0.5, 1], [0, 1, 1, 1]],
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
 * The bays painted on the road: a line across at each bay's end and one along the lane's inner edge over each run of bays (white, 10 cm), and a ramp laid in the gap of each lowered kerb, falling from the
 * kerb's height to the road. Boxes of two shared materials; nothing per frame.
 */
export function drawParking(THREE: Three, { bays, kerbZ, lowered }: ParkingDrawParams): DrawnParking {
  const root = new THREE.Group()
  root.name = 'street:parking'
  const paint = new THREE.MeshStandardMaterial({ color: PAINT, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb4b2ab, roughness: 0.9 })
  const box = new THREE.BoxGeometry(1, 1, 1)
  const laneEdge = (side: 0 | 1): number => (side === 0 ? kerbZ[0] + PARKING_RULES.bayWidth : kerbZ[1] - PARKING_RULES.bayWidth)
  const laneMid = (side: 0 | 1): number => (side === 0 ? kerbZ[0] + PARKING_RULES.bayWidth / 2 : kerbZ[1] - PARKING_RULES.bayWidth / 2)
  const paintBox = (x0: number, z0: number, x1: number, z1: number): void => {
    const mesh = new THREE.Mesh(box, paint)
    mesh.scale.set(x1 - x0, 0.006, z1 - z0)
    mesh.position.set((x0 + x1) / 2, 0.004, (z0 + z1) / 2)
    root.add(mesh)
  }
  const paintMotoBay = (bay: ParkingBay): void => {
    const near = kerbZ[bay.side]
    const far = bay.side === 0 ? near + PARKING_RULES.motoBayDepth : near - PARKING_RULES.motoBayDepth
    const [z0, z1] = near < far ? [near, far] : [far, near]
    paintBox(bay.x0 - LINE / 2, z0, bay.x0 + LINE / 2, z1)
    paintBox(bay.x1 - LINE / 2, z0, bay.x1 + LINE / 2, z1)
    paintBox(bay.x0, far - LINE / 2, bay.x1, far + LINE / 2)
    // the word reads from the sidewalk of its side: left to right as that person sees it, its top toward the road
    const word = MOTO_WORD.length * GLYPH_WIDTH + (MOTO_WORD.length - 1) * GLYPH_GAP
    const sign = bay.side === 0 ? -1 : 1
    const centre: readonly [number, number] = [(bay.x0 + bay.x1) / 2, far - sign * WORD_OFFSET]
    MOTO_WORD.forEach((letter, index) => {
      const start = -word / 2 + index * (GLYPH_WIDTH + GLYPH_GAP)
      for (const [u0, v0, u1, v1] of GLYPHS[letter]) {
        const at = (u: number, v: number): readonly [number, number] => [centre[0] + sign * (start + u * GLYPH_WIDTH), centre[1] - sign * (v - 0.5) * GLYPH_HEIGHT]
        const [ax, az] = at(u0, v0)
        const [bx, bz] = at(u1, v1)
        const stroke = new THREE.Mesh(box, paint)
        const length = Math.hypot(bx - ax, bz - az) + STROKE
        stroke.scale.set(length, 0.006, STROKE)
        stroke.position.set((ax + bx) / 2, 0.004, (az + bz) / 2)
        stroke.rotation.y = -Math.atan2(bz - az, bx - ax)
        root.add(stroke)
      }
    })
  }
  for (const side of [0, 1] as const) {
    for (const bay of bays) if (bay.side === side && bayKindOf(bay) === 'moto') paintMotoBay(bay)
    const run = bays.filter((bay) => bay.side === side && bayKindOf(bay) === 'car').sort((a, b) => a.x0 - b.x0)
    const lane = [kerbZ[side] , laneEdge(side)].sort((a, b) => a - b) as [number, number]
    let runStart: ParkingBay | undefined
    let last: ParkingBay | undefined
    const closeRun = (): void => {
      if (runStart && last) paintBox(runStart.x0, laneEdge(side) - LINE / 2, last.x1, laneEdge(side) + LINE / 2)
      runStart = undefined
    }
    for (const bay of run) {
      if (last && Math.abs(bay.x0 - last.x1) > 1e-6) closeRun()
      if (!runStart) {
        runStart = bay
        paintBox(bay.x0 - LINE / 2, lane[0], bay.x0 + LINE / 2, lane[1])
      }
      paintBox(bay.x1 - LINE / 2, lane[0], bay.x1 + LINE / 2, lane[1])
      last = bay
    }
    closeRun()
  }
  for (const way of lowered) {
    const mesh = new THREE.Mesh(box, concrete)
    const slope = Math.atan(KERB_HEIGHT / RAMP_WIDTH)
    const toward = way.side === 0 ? 1 : -1
    mesh.scale.set(way.x1 - way.x0, 0.03, Math.hypot(RAMP_WIDTH, KERB_HEIGHT))
    mesh.rotation.x = toward * slope
    mesh.position.set((way.x0 + way.x1) / 2, KERB_HEIGHT / 2, kerbZ[way.side] + toward * (RAMP_WIDTH / 2))
    root.add(mesh)
  }
  return {
    root,
    centreOf: (bay) => [(bay.x0 + bay.x1) / 2, bayKindOf(bay) === 'moto' ? kerbZ[bay.side] + (bay.side === 0 ? 1 : -1) * PARKING_RULES.motoBayDepth / 2 : laneMid(bay.side)],
    dispose() {
      box.dispose()
      paint.dispose()
      concrete.dispose()
      root.removeFromParent()
    },
  }
}
