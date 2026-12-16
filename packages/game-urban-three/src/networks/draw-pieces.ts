import type * as THREE_NS from 'three'

import type { DistributionSpec } from '@adatechnology/game-urban'
import { shapeGeometries } from '@adatechnology/game-shapes-three'

import { mastTubeGeometry } from './mast-tube'
import type { WorldBox, WorldCylinder, WorldMast } from './pieces'

type Three = typeof THREE_NS

/** Sides of the cylinders: the transformer tank and the reserve coil. */
const CYLINDER_SEGMENTS = 10

export type DrawnPieces = {
  readonly meshes: readonly THREE_NS.InstancedMesh[]
  /** Hides or gives back every instance fixed on a pole (the pole is drawn by its own object while it is a body of the world). */
  setPoleVisible(pole: string, visible: boolean): void
  dispose(): void
}

/** The masts of each spec (one instanced mesh per spec), the hardware boxes, and the cylinders, each instanced with its colour. */
export function drawPieces(THREE: Three, { masts, boxes, cylinders, specOf }: { readonly masts: readonly WorldMast[]; readonly boxes: readonly WorldBox[]; readonly cylinders: readonly WorldCylinder[]; readonly specOf: (id: string) => DistributionSpec }): DrawnPieces {
  const T = shapeGeometries(THREE)
  const owned: Array<{ dispose(): void }> = []
  const meshes: THREE_NS.InstancedMesh[] = []
  const matrix = new THREE.Matrix4()
  const quaternion = new THREE.Quaternion()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const axis = new THREE.Vector3()
  const color = new THREE.Color()
  const byPole = new Map<string, Array<{ readonly mesh: THREE_NS.InstancedMesh; readonly slot: number; readonly matrix: THREE_NS.Matrix4 }>>()
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  const own = (pole: string | undefined, mesh: THREE_NS.InstancedMesh, slot: number): void => {
    if (pole === undefined) return
    const list = byPole.get(pole) ?? []
    byPole.set(pole, list)
    list.push({ mesh, slot, matrix: matrix.clone() })
  }
  const instanced = (geometry: THREE_NS.BufferGeometry, material: THREE_NS.Material, count: number, name: string): THREE_NS.InstancedMesh => {
    owned.push(geometry, material)
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    meshes.push(mesh)
    return mesh
  }
  for (const specId of new Set(masts.map((mast) => mast.specId))) {
    const { mast } = specOf(specId)
    // a spun concrete pole is a tube, its bore open (`mastTubeGeometry`, as its object draws it); a solid post is a tapered square with its faces to the road and along
    // the line (a 4-sided cylinder turned 45°); the foot on the ground
    const geometry = (mast.wall !== undefined
      ? mastTubeGeometry(T, { radiusTop: mast.radiusTop, radiusBottom: mast.radiusBottom, height: mast.height, segments: mast.segments ?? 16, wall: mast.wall })
      : new T.CylinderGeometry(mast.radiusTop, mast.radiusBottom, mast.height, mast.segments ?? 4)
    ).rotateY(Math.PI / 4).translate(0, mast.height / 2, 0)
    const ofSpec = masts.filter((item) => item.specId === specId)
    const mesh = instanced(geometry, new THREE.MeshStandardMaterial({ color: mast.color, roughness: 0.9 }), ofSpec.length, `network:masts:${specId}`)
    ofSpec.forEach((item, index) => {
      mesh.setMatrixAt(index, matrix.compose(position.set(item.x, item.y, item.z), quaternion.setFromAxisAngle(up, item.ry), scale.set(1, 1, 1)))
      own(item.pole, mesh, index)
    })
  }
  if (boxes.length > 0) {
    const mesh = instanced(new T.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }), boxes.length, 'network:hardware')
    boxes.forEach((box, index) => {
      mesh.setMatrixAt(index, matrix.compose(position.set(box.x, box.y, box.z), quaternion.setFromAxisAngle(up, box.ry), scale.set(box.width, box.height, box.depth)))
      mesh.setColorAt(index, color.set(box.color))
      own(box.pole, mesh, index)
    })
  }
  if (cylinders.length > 0) {
    const mesh = instanced(new T.CylinderGeometry(1, 1, 1, CYLINDER_SEGMENTS), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.3 }), cylinders.length, 'network:cylinders')
    cylinders.forEach((cylinder, index) => {
      quaternion.setFromUnitVectors(up, axis.set(cylinder.axis[0], cylinder.axis[1], cylinder.axis[2]).normalize())
      mesh.setMatrixAt(index, matrix.compose(position.set(cylinder.x, cylinder.y, cylinder.z), quaternion, scale.set(cylinder.radius, cylinder.height, cylinder.radius)))
      mesh.setColorAt(index, color.set(cylinder.color))
      own(cylinder.pole, mesh, index)
    })
  }
  return {
    meshes,
    setPoleVisible(pole, visible) {
      for (const entry of byPole.get(pole) ?? []) {
        entry.mesh.setMatrixAt(entry.slot, visible ? entry.matrix : hidden)
        entry.mesh.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose()
      for (const item of owned.splice(0)) item.dispose()
    },
  }
}
