import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import type { openPunchBench } from './punch-bench'

/** How deep the player's body as drawn is in another body, part by part: the points of the skin of its meshes (legs, feet and trunk too) against the skin of the other one. */

type Bench = Awaited<ReturnType<typeof openPunchBench>>
/** The deepest point of each part of the player that is in the body, metres; `depth` the deepest of all. */
export type Depth = { readonly depth: number; readonly parts: Readonly<Record<string, number>> }

/** About as many points of each mesh are read. */
const POINTS = 60
/** The ways out looked for (`Reading.shortest`), and how fine, metres. */
const WAYS_OUT = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].filter((z) => x || y || z).map((z) => new THREE.Vector3(x, y, z).normalize())))
const FINE = 0.002

export type Reading = {
  /** The parts read, every one when left out. */
  readonly only?: RegExp
  /** A point is as deep as the shortest way out of the body from it. Left out, as far as the side of the piece it is in: one a millimetre under the top of a shoulder is then as deep as the trunk is thick. */
  readonly shortest?: boolean
}

export const createBodyDepth = ({ play, avatar, room }: Bench, { only, shortest = false }: Reading = {}) => {
  const skin = pure.createBodySkin()
  const at = new THREE.Vector3()
  const turned = new THREE.Quaternion()
  /** Body `id` as its joints are drawn, in the world: on the floor too, where the pose alone does not say how it lies. */
  const drawnOf = (id: string): pure.PosedSkeleton => {
    const { skeleton } = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(skeleton)
    const root = room.scene.getObjectByName(`play-${id}`)!
    root.updateMatrixWorld(true)
    skeleton.defs.forEach(({ id: joint }, j) => {
      const node = root.getObjectByName(joint)!
      node.getWorldPosition(at).toArray(posed.position, j * 3)
      node.getWorldQuaternion(turned).toArray(posed.orientation, j * 4)
    })
    return posed
  }
  const partOf = (mesh: THREE.Object3D): string => {
    const { index } = avatar().skeleton
    for (let node: THREE.Object3D | null = mesh; node; node = node.parent) if (index.has(node.name)) return node.name
    return mesh.name
  }
  const out = new THREE.Vector3()
  /** The shortest way out of the body from `p`, no farther than `most`, metres. */
  const wayOut = (p: THREE.Vector3, most: number): number => {
    for (let far = FINE; far < most; far += FINE) for (const way of WAYS_OUT) if (skin.distance(out.copy(p).addScaledVector(way, far).x, out.y, out.z, FINE) >= 0) return far
    return most
  }
  /** The deepest point of the player in body `id` now, metres (0 outside it), and of each part by its joint (`shortest`: only the deepest of all is sure, a part that cannot be it is left out). */
  return (id: string): Depth => {
    skin.read({ skeleton: play.npcOf(id)!.skeleton, posed: drawnOf(id), frame: { x: 0, y: 0, z: 0, yaw: 0 } })
    const { root } = avatar()
    root.updateMatrixWorld(true)
    const parts: Record<string, number> = {}
    const inside: { readonly part: string; readonly side: number; readonly p: THREE.Vector3 }[] = []
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const part = partOf(mesh)
      if (only && !only.test(part)) return
      const position = mesh.geometry.getAttribute('position')
      const every = Math.max(1, Math.floor(position.count / POINTS))
      for (let k = 0; k < position.count; k += every) {
        at.fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld)
        const side = -skin.distance(at.x, at.y, at.z, 0.05)
        if (shortest && side > 0) inside.push({ part, side, p: at.clone() })
        else if (!shortest && side > (parts[part] ?? 0)) parts[part] = side
      }
    })
    // no way out is longer than the side is far: past the deepest found the rest cannot beat it
    let deepest = 0
    for (const { part, side, p } of inside.sort((a, b) => b.side - a.side)) {
      if (side <= deepest) break
      const depth = wayOut(p, side)
      if (depth > (parts[part] ?? 0)) parts[part] = depth
      deepest = Math.max(deepest, depth)
    }
    return { parts, depth: Math.max(0, ...Object.values(parts)) }
  }
}
