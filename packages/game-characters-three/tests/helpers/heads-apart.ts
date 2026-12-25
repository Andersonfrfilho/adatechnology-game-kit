import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import type { Vec, openPunchBench } from './punch-bench'

/** How near the head of a body about, as it is drawn (its skin and its hair), comes to the player's eye and into the player's own head. */

type Bench = Awaited<ReturnType<typeof openPunchBench>>
export type HeadsApart = {
  /** From the camera to the nearest triangle of the other head, metres. */
  readonly view: number
  /** From the eyes of the player's body to it, metres. */
  readonly eye: number
  /** How deep the other head is in the player's (its shell), metres: 0 out of it. */
  readonly depth: number
}

export const createHeadsApart = ({ room, avatar }: Bench) => {
  const meshesOf = new Map<string, THREE.Mesh[]>()
  /** The meshes drawn under the head joint of body `id`, listed once. */
  const headOf = (id: string): readonly THREE.Mesh[] => {
    const known = meshesOf.get(id)
    if (known) return known
    const root = room.scene.getObjectByName(`play-${id}`)
    const meshes: THREE.Mesh[] = []
    for (const joint of ['head', 'jaw', 'eyeL', 'eyeR']) {
      root?.getObjectByName(joint)?.traverse((part) => {
        if ((part as THREE.Mesh).isMesh) meshes.push(part as THREE.Mesh)
      })
    }
    if (meshes.length === 0) throw new Error(`the head of ${id} is not drawn`)
    meshesOf.set(id, meshes)
    return meshes
  }
  const triangle = new THREE.Triangle(), near = new THREE.Vector3(), eye = new THREE.Vector3(), camera = new THREE.Vector3()
  let points = new Float64Array(0)
  const corners = [triangle.a, triangle.b, triangle.c]
  return (id: string): HeadsApart => {
    const me = avatar()
    me.root.updateMatrixWorld(true)
    me.eye(eye)
    room.camera.getWorldPosition(camera)
    const shell = pure.interaction.bodyShellOf(me.skeleton)
    const { x, y, z } = me.root.position
    const yaw = me.root.rotation.y
    let view = Infinity, fromEye = Infinity, depth = 0
    for (const mesh of headOf(id)) {
      if (!mesh.visible) continue
      mesh.updateWorldMatrix(true, false)
      const position = mesh.geometry.getAttribute('position')
      const index = mesh.geometry.index
      if (points.length < position.count * 3) points = new Float64Array(position.count * 3)
      for (let v = 0; v < position.count; v++) {
        near.fromBufferAttribute(position, v).applyMatrix4(mesh.matrixWorld).toArray(points, v * 3)
      }
      for (let t = 0; t < (index ? index.count : position.count); t += 3) {
        corners.forEach((corner, n) => corner.fromArray(points, (index ? index.getX(t + n) : t + n) * 3))
        view = Math.min(view, triangle.closestPointToPoint(camera, near).distanceTo(camera))
        fromEye = Math.min(fromEye, triangle.closestPointToPoint(eye, near).distanceTo(eye))
        const [dx, dy, dz]: Vec = [triangle.a.x - x, triangle.a.y - y, triangle.a.z - z]
        depth = Math.max(depth, pure.interaction.depthIn(shell, me.drawn, dx * Math.cos(yaw) - dz * Math.sin(yaw), dy, dx * Math.sin(yaw) + dz * Math.cos(yaw), { head: true }))
      }
    }
    return { view, eye: fromEye, depth }
  }
}
