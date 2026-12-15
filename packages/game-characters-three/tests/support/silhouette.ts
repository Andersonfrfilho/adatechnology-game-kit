import type * as THREE from 'three'

import type { Mannequin } from '../../src/mannequin'

/** The skin of the trunk, neck, head and legs (the arms and hands hang in front of the contour and are left out). */
const SKIN = /^(skin:(pelvis|lumbar|thoracic|neck|thigh|shank)$|cranium$|jaw$)/

/**
 * The profile of the mannequin seen from the side: for each height, the farthest the skin goes back (`back`, the smallest z) and forward (`front`, the largest z), from the
 * triangles of the drawn meshes cut by the horizontal plane at that height. `NaN` where no skin crosses the plane.
 */
export const profileOf = (mannequin: Mannequin, heights: readonly number[]): { back: number[]; front: number[] } => {
  mannequin.root.updateMatrixWorld(true)
  const back = heights.map(() => Infinity)
  const front = heights.map(() => -Infinity)
  mannequin.root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !SKIN.test(mesh.name)) return
    const position = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const e = mesh.matrixWorld.elements
    const at = (v: number): [number, number] => {
      const x = position.getX(v)
      const y = position.getY(v)
      const z = position.getZ(v)
      return [e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!]
    }
    const triangles = index ? index.count / 3 : position.count / 3
    for (let t = 0; t < triangles; t++) {
      const corners = [0, 1, 2].map((c) => at(index ? index.getX(t * 3 + c) : t * 3 + c))
      const lo = Math.min(corners[0]![0], corners[1]![0], corners[2]![0])
      const hi = Math.max(corners[0]![0], corners[1]![0], corners[2]![0])
      heights.forEach((h, k) => {
        if (h < lo || h > hi) return
        for (let c = 0; c < 3; c++) {
          const [y0, z0] = corners[c]!
          const [y1, z1] = corners[(c + 1) % 3]!
          if ((y0 - h) * (y1 - h) > 0 || y0 === y1) continue
          const z = z0 + ((z1 - z0) * (h - y0)) / (y1 - y0)
          back[k] = Math.min(back[k]!, z)
          front[k] = Math.max(front[k]!, z)
        }
      })
    }
  })
  return { back: back.map((v) => (Number.isFinite(v) ? v : NaN)), front: front.map((v) => (Number.isFinite(v) ? v : NaN)) }
}

/** The largest change of direction, in degrees, between consecutive segments of a contour sampled every `step` metres of height (heights evenly spaced, `z` one per height). */
export const maxTurningDegrees = (z: readonly number[], step: number): number => {
  let worst = 0
  for (let k = 1; k < z.length - 1; k++) {
    const a = Math.atan2(z[k]! - z[k - 1]!, step)
    const b = Math.atan2(z[k + 1]! - z[k]!, step)
    worst = Math.max(worst, (Math.abs(b - a) * 180) / Math.PI)
  }
  return worst
}

export const range = (from: number, to: number, step: number): number[] => {
  const out: number[] = []
  for (let h = from; h <= to + 1e-9; h += step) out.push(h)
  return out
}
