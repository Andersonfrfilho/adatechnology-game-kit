import type { Object3D } from 'three'

import type { ModelKit } from './kit'

type CylinderHolesParams = {
  readonly parent: Object3D
  readonly chambers: number
  readonly x: number
  readonly ringRadius: number
  readonly holeRadius: number
}

/** The mouths of every chamber as one mesh that casts no shadow: a hole per chamber would cost two draws each on the shapes bench. */
export function cylinderHoles(kit: ModelKit, params: CylinderHolesParams): void {
  const { THREE, M } = kit
  const { parent, chambers, x, ringRadius, holeRadius } = params
  const pieces = Array.from({ length: chambers }, (_, i) => {
    const angle = (i * 2 * Math.PI) / chambers
    const piece = new THREE.CylinderGeometry(holeRadius, holeRadius, 0.002, 16).rotateZ(-Math.PI / 2).translate(x, Math.cos(angle) * ringRadius, Math.sin(angle) * ringRadius)
    return piece.toNonIndexed()
  })
  const merged = new THREE.BufferGeometry()
  for (const name of ['position', 'normal'] as const) {
    const arrays = pieces.map((piece) => piece.getAttribute(name).array as Float32Array)
    const joined = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0))
    let at = 0
    for (const array of arrays) {
      joined.set(array, at)
      at += array.length
    }
    merged.setAttribute(name, new THREE.BufferAttribute(joined, 3))
  }
  parent.add(new THREE.Mesh(merged, M.hole))
}
