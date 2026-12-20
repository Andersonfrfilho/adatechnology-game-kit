import type * as THREE_NS from 'three'

import { discardObject3D } from '@adatechnology/game-shapes-three'
import { createUrban } from '@adatechnology/game-urban'
import { KERB_WIDTH, createUrbanThree, drawKerbs, kerbRunsOf } from '@adatechnology/game-urban-three'
import type { DrawnKerbs, StreetFrame } from '@adatechnology/game-urban-three'

type Three = typeof THREE_NS

/**
 * The street's own pieces that need no world, the one way the kit lays them (CLAUDE.md §17): the kerb stones of a street (`drawStreetKerbs`, what `attachStreet` lays) and a bare stretch of
 * street, its asphalt and its two kerbs and nothing else (`attachStreetStretch`): no lot, no networks, no parking, no trees. A room that only needs ground to walk on (people crossing a street)
 * lays it here instead of drawing a road and kerbs of its own. Its own entry (`@adatechnology/game-kit-scene/stretch`), so such a room does not load the fleet and the vegetation of `attachStreet`.
 */

/** A lowered stretch of kerb (a lot's vehicle gate) on one side of the street. */
export type KerbGap = { readonly x0: number; readonly x1: number; readonly side: 0 | 1 }

/** The kerb stones of a street along x: one row on each edge of the road, side 0 broken at its lowered kerbs (`gaps`), and the stones round the planting beds. */
export function drawStreetKerbs(THREE: Three, frame: StreetFrame, { gaps = [], beds = [] }: { readonly gaps?: readonly KerbGap[]; readonly beds?: readonly (readonly [number, number, number, number])[] } = {}): DrawnKerbs {
  const road = frame.axisZ - frame.halfRoad
  const near = gaps.filter((gap) => gap.side === 0)
  return drawKerbs(THREE, { kerbs: [...kerbRunsOf({ x0: frame.x0, x1: frame.x1, z0: road - KERB_WIDTH, z1: road, gaps: near }), [frame.x0, frame.axisZ + frame.halfRoad, frame.x1, frame.axisZ + frame.halfRoad + KERB_WIDTH]], beds })
}

export type StreetStretchParams = {
  readonly THREE: Three
  readonly scene: THREE_NS.Object3D
  /** The street along x: from `x0` to `x1`, its axis at `axisZ`, `halfRoad` from the axis to each kerb (the sidewalk is not laid). */
  readonly frame: Pick<StreetFrame, 'x0' | 'x1' | 'axisZ' | 'halfRoad'>
  readonly seed: number
  /** The asphalt's colour (game-urban's road by default). */
  readonly roadColor?: number
}

export type StreetStretch = {
  /** The asphalt and the kerbs, in the world's frame. */
  readonly root: THREE_NS.Group
  /** Takes it out of the scene and frees what it drew (CLAUDE.md §8). */
  dispose(): void
}

/** game-urban's road plane stands 2 cm up: lowered to leave it 2 mm over a floor at 0 (rule 13). */
const ROAD_DROP = -0.018

/** A bare stretch of street: game-urban's asphalt and the kerb stones of `attachStreet`, nothing else. */
export function attachStreetStretch({ THREE, scene, frame, seed, roadColor }: StreetStretchParams): StreetStretch {
  const length = frame.x1 - frame.x0
  const width = frame.halfRoad * 2
  const centreX = (frame.x0 + frame.x1) / 2
  const urban = createUrban(roadColor === undefined ? {} : { streets: { road: { color: roadColor } } })
  const b = urban.builder({ seed })
  urban.streets.road(b, centreX, frame.axisZ, width, length, 'x')
  const road = createUrbanThree(THREE).draw(b.scene())
  road.root.position.y = ROAD_DROP
  const kerbs = drawStreetKerbs(THREE, { ...frame, sidewalk: 0 })
  const root = new THREE.Group()
  root.name = 'street-stretch'
  root.add(road.root, kerbs.kerb)
  scene.add(root)
  return {
    root,
    dispose() {
      // out of the scene and every geometry and material it drew freed (the road's and the kerbs' own, all under `root`)
      discardObject3D(root)
    },
  }
}
