import type * as THREE_NS from 'three'
import { PARKING_RULES } from '@adatechnology/game-urban/networks'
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

export type DrawnParking = { readonly root: THREE_NS.Object3D; /** The centre of a bay's lane: where a car stands (x, z). */ centreOf(bay: ParkingBay): readonly [number, number]; dispose(): void }

const PAINT = 0xf0f0ea
const LINE = 0.1
const RAMP_WIDTH = 0.5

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
  for (const side of [0, 1] as const) {
    const run = bays.filter((bay) => bay.side === side).sort((a, b) => a.x0 - b.x0)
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
    centreOf: (bay) => [(bay.x0 + bay.x1) / 2, laneMid(bay.side)],
    dispose() {
      box.dispose()
      paint.dispose()
      concrete.dispose()
      root.removeFromParent()
    },
  }
}
