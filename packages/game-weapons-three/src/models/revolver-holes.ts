import type { BufferGeometry, Mesh, Object3D } from 'three'
import { markShared } from '@adatechnology/game-shapes-three'

import type { ModelKit } from './kit'

type CylinderFaceParams = {
  readonly parent: Object3D
  readonly chambers: number
  readonly x: number
  readonly ringRadius: number
  /** Radius of each mouth, metres. */
  readonly radius?: number
}

const geometriesByKit = new WeakMap<ModelKit, Map<string, BufferGeometry>>()

/** One geometry per shape for every revolver a kit builds: the chambers are the same cylinders in each one. */
function sharedGeometry(kit: ModelKit, key: string, create: () => BufferGeometry): BufferGeometry {
  let geometries = geometriesByKit.get(kit)
  if (!geometries) geometriesByKit.set(kit, (geometries = new Map()))
  let geometry = geometries.get(key)
  if (!geometry) {
    geometry = create()
    markShared(geometry)
    geometries.set(key, geometry)
  }
  return geometry
}

/** The mouths of every chamber as one mesh that casts no shadow: a mesh per chamber would cost two draws each on the shapes bench. */
export function cylinderHoles(kit: ModelKit, params: CylinderFaceParams): void {
  const { THREE, M } = kit
  const { parent, chambers, x, ringRadius, radius = 0.0068 } = params
  const geometry = sharedGeometry(kit, `holes ${chambers} ${x} ${ringRadius} ${radius}`, () => {
    const pieces = Array.from({ length: chambers }, (_, i) => {
      const angle = (i * 2 * Math.PI) / chambers
      return new THREE.CylinderGeometry(radius, radius, 0.002, 16).rotateZ(-Math.PI / 2).translate(x, Math.cos(angle) * ringRadius, Math.sin(angle) * ringRadius).toNonIndexed()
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
    return merged
  })
  parent.add(new THREE.Mesh(geometry, M.hole))
}

/** One cartridge head in a chamber: every head of a kit shares one geometry, and casts no shadow. */
export function cartridgeHead(kit: ModelKit, parent: Object3D, position: { readonly x: number; readonly y: number; readonly z: number; /** Of its rim. */ readonly radius?: number }): Mesh {
  const { THREE, M } = kit
  const { radius = 0.0056 } = position
  const head = new THREE.Mesh(sharedGeometry(kit, `head ${radius}`, () => new THREE.CylinderGeometry(radius, radius, 0.0015, 14)), M.brass)
  head.rotation.z = -Math.PI / 2
  head.position.set(position.x, position.y, position.z)
  parent.add(head)
  return head
}
