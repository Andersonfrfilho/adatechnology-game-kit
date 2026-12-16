import type * as THREE_NS from 'three'

import { latheBoxes } from '@adatechnology/game-shapes'
import { tubeGeometry } from '@adatechnology/game-shapes-three'

type Three = typeof THREE_NS

/** A tapered tube: its outer radius at the top and the bottom, its height and the sides it is drawn with, and its wall. Centred on its middle, along y. */
export interface MastTube {
  readonly radiusTop: number
  readonly radiusBottom: number
  readonly height: number
  readonly segments: number
  readonly wall: number
}

/**
 * A spun concrete pole as it is cast: a tapered tube, its outer face, the face of its bore, and its two ends rings of its wall with the bore open (Neoenergia DIS-ETE-011
 * rev. 06, 4.2.2.3). Each face has its own normals, so the edges stay sharp: the four are not one smooth lathe. Centred on its middle, along y, as a `CylinderGeometry`.
 */
export function mastTubeGeometry(THREE: Three, tube: MastTube): THREE_NS.BufferGeometry {
  // one builder for the tube whole and with the gaps a round broke through its wall (game-destruction-three builds it again with them)
  return tubeGeometry(THREE, tube)
}

/** One solid of the tube (`userData.solids`, game-destruction-three `BuiltSolid`): a box in the mesh's space, turned about y. */
export interface MastTubeSolid {
  readonly center: readonly [number, number, number]
  readonly half: readonly [number, number, number]
  readonly rotation: readonly [number, number, number, number]
  readonly kind: 'box'
}

/**
 * What the tube collides as (CLAUDE.md §12): its wall as a ring of boxes round the bore, one per sector (`latheBoxes` of game-shapes, as a hollow lathe is held), the
 * bore left open. A box round the whole round would hold the air of the bore and stand in front of the drawn face where a round broke the wall out.
 */
export function mastTubeSolids(tube: MastTube): MastTubeSolid[] {
  const { radiusTop: rt, radiusBottom: rb, height: h, wall } = tube
  const profile: Array<readonly [number, number]> = [
    [Math.max(0, rb - wall), -h / 2],
    [rb, -h / 2],
    [rt, h / 2],
    [Math.max(0, rt - wall), h / 2],
  ]
  const boxes = latheBoxes(profile, Math.max(3, Math.floor(tube.segments)), 0, Math.PI * 2) ?? []
  return boxes.map((box) => ({
    center: [box.center[0], box.center[1], box.center[2]],
    half: [box.half[0], box.half[1], box.half[2]],
    rotation: [0, Math.sin(box.turn / 2), 0, Math.cos(box.turn / 2)],
    kind: 'box',
  }))
}
