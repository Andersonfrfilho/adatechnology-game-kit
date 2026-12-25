import type * as THREE_NS from 'three'

import { sharedGeometry } from './geometry-cache'
import type { ModelKit } from './kit'

/** A small block: its middle, its half sizes and its turn in the gun's own plane, metres and radians. */
export type Boxed = { readonly at: readonly [number, number, number]; readonly half: readonly [number, number, number]; readonly turn: number }

const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const
/** Many small blocks in one geometry: a row of serrations is one thing to draw. */
export const boxesOf = (kit: ModelKit, key: string, boxes: () => readonly Boxed[]): THREE_NS.BufferGeometry => sharedGeometry(kit, key, () => {
  const position: number[] = [], normal: number[] = [], uv: number[] = []
  const a = new kit.THREE.Vector3(), n = new kit.THREE.Vector3(), up = new kit.THREE.Vector3(0, 0, 1)
  for (const { at, half, turn } of boxes()) for (let axis = 0; axis < 3; axis++) for (const way of [1, -1] as const) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3
    n.set(0, 0, 0).setComponent(axis, way).applyAxisAngle(up, turn)
    for (const corner of way > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      const [across, along] = CORNERS[corner]!
      a.setComponent(axis, way * half[axis]!).setComponent(u, across * half[u]!).setComponent(v, along * half[v]!).applyAxisAngle(up, turn)
      position.push(a.x + at[0], a.y + at[1], a.z + at[2])
      normal.push(n.x, n.y, n.z)
      uv.push((across + 1) / 2, (along + 1) / 2)
    }
  }
  const geometry = new kit.THREE.BufferGeometry()
  geometry.setAttribute('position', new kit.THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new kit.THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new kit.THREE.Float32BufferAttribute(uv, 2))
  return geometry
})
