import type * as THREE_NS from 'three'

import { latheBoxes } from '@adatechnology/game-shapes'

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
  const { radiusTop: rt, radiusBottom: rb, height: h, wall } = tube
  const n = Math.max(3, Math.floor(tube.segments))
  const it = Math.max(0, rt - wall), ib = Math.max(0, rb - wall)
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number): number => {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    uvs.push(u, v)
    return positions.length / 3 - 1
  }
  // a side of the tube, outward (`out` 1, the outer face) or into the bore (-1): its normal leans by the taper
  const side = (top: number, bottom: number, out: 1 | -1): void => {
    const slope = (bottom - top) / h
    const len = Math.hypot(1, slope)
    const first = positions.length / 3
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2
      const s = Math.sin(a), c = Math.cos(a)
      const nx = (out * s) / len, ny = (out * slope) / len, nz = (out * c) / len
      vertex(top * s, h / 2, top * c, nx, ny, nz, k / n, 1)
      vertex(bottom * s, -h / 2, bottom * c, nx, ny, nz, k / n, 0)
    }
    for (let k = 0; k < n; k++) {
      const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
      if (out === 1) index.push(a, b, c, b, d, c)
      else index.push(a, c, b, b, c, d)
    }
  }
  // an end of the tube: the ring of its wall between the bore and the outer face, facing up (`up` 1) or down
  const end = (outer: number, inner: number, y: number, up: 1 | -1): void => {
    const first = positions.length / 3
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2
      const s = Math.sin(a), c = Math.cos(a)
      vertex(outer * s, y, outer * c, 0, up, 0, 0.5 + 0.5 * s, 0.5 + 0.5 * c)
      vertex(inner * s, y, inner * c, 0, up, 0, 0.5 + (0.5 * s * inner) / outer, 0.5 + (0.5 * c * inner) / outer)
    }
    for (let k = 0; k < n; k++) {
      const a = first + 2 * k, b = a + 1, c = a + 2, d = a + 3
      if (up === 1) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  }
  side(rt, rb, 1)
  side(it, ib, -1)
  end(rt, it, h / 2, 1)
  end(rb, ib, -h / 2, -1)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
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
