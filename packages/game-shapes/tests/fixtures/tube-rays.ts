import * as THREE from 'three'

import type { TubeGaps, TubeShape } from '../../src'
import { seeded } from './tube-gaps'

/** A ray in the world at a tube-frame point `at` (aimed from `from`, both tube frame), with the reach a round gives it. */
export const rayAt = (mesh: THREE.Mesh, from: THREE.Vector3, at: THREE.Vector3, far = 12): THREE.Raycaster => {
  const o = from.clone().applyMatrix4(mesh.matrixWorld)
  const d = at.clone().applyMatrix4(mesh.matrixWorld).sub(o).normalize()
  return new THREE.Raycaster(o, d, 0, far)
}

/**
 * The rays a sample is tried with: from all round the pole at the burst's craters and holes (and through them), at random over the pole, from the bore out, from above
 * onto the top, and on the lines of the drawing (the heights of the fine rows and the turns of the sides), where two triangles share an edge.
 */
export const raysOf = (mesh: THREE.Mesh, tube: TubeShape, gaps: TubeGaps, seed: number, count: number): THREE.Raycaster[] => {
  const rnd = seeded(seed * 7919)
  const off = tube.offset ?? 0
  const { height: h } = tube
  const r = Math.max(tube.radiusTop, tube.radiusBottom)
  const onWall = (a: number, y: number, radius: number): THREE.Vector3 => new THREE.Vector3(Math.sin(a) * radius, y + off, Math.cos(a) * radius)
  const rays: THREE.Raycaster[] = []
  const targets = [...(gaps.craters ?? []).map((c) => [c.angle, c.y] as const), ...(gaps.holes ?? []).map((o) => [o.angle, (o.y0 + o.y1) / 2] as const)]
  for (let i = 0; i < count; i++) {
    const pick = rnd()
    if (pick < 0.55 && targets.length > 0) {
      // at a crater or a hole, from the street, a little off its middle
      const [a, y] = targets[Math.floor(rnd() * targets.length)]!
      const at = onWall(a + (rnd() - 0.5) * 0.15, y + (rnd() - 0.5) * 0.04, r - tube.wall / 2)
      const from = onWall(a + (rnd() - 0.5) * 1.2, y + (rnd() - 0.5) * 0.6, 3 + rnd() * 4)
      rays.push(rayAt(mesh, from, at))
    } else if (pick < 0.75) {
      const a = rnd() * Math.PI * 2, y = (rnd() - 0.5) * h
      rays.push(rayAt(mesh, onWall(a + (rnd() - 0.5), y + (rnd() - 0.5), 4), onWall(a, y, r * rnd())))
    } else if (pick < 0.85) {
      // from inside the bore out through the wall (a round's exit read back from where it came out)
      const a = rnd() * Math.PI * 2, y = targets.length > 0 ? targets[Math.floor(rnd() * targets.length)]![1] : (rnd() - 0.5) * h
      rays.push(rayAt(mesh, onWall(a + Math.PI, y, (r - tube.wall) * 0.5), onWall(a, y + (rnd() - 0.5) * 0.02, r), 1))
    } else if (pick < 0.93) {
      // from above, onto the top ring and down into the bore
      const a = rnd() * Math.PI * 2
      rays.push(rayAt(mesh, onWall(a, h / 2 + 2, rnd() * r), onWall(a + (rnd() - 0.5) * 0.4, h / 2 - rnd() * 0.2, r - tube.wall * rnd())))
    } else {
      // on an edge of the drawing: a side's turn and a fine row's height (8 mm rows from the stretch's foot), straight in
      const k = Math.floor(rnd() * tube.segments)
      const a = (k / tube.segments) * Math.PI * 2
      const y = targets.length > 0 ? targets[0]![1] + Math.round((rnd() - 0.5) * 6) * 0.008 : 0
      rays.push(rayAt(mesh, onWall(a, y, 5), onWall(a, y, 0)))
    }
  }
  return rays
}
