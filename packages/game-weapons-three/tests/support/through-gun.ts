import type { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import type { createBodyGuns } from '../../src'

type Tool = NonNullable<ReturnType<ReturnType<typeof createBodyGuns>['create']>>['tool']
type Side = 'R' | 'L'
const DIGITS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const
const bonesOf = (digit: (typeof DIGITS)[number]): string[] => (digit === 'thumb' ? ['thumbMCP', 'thumbIP'] : [`${digit}MCP`, `${digit}PIP`, `${digit}DIP`])
/** Points along each bone, from its middle on (its root is in the palm, which lies on the grip). */
const SHARES = [0.25, 0.5, 0.75, 1] as const

const trianglesOf = new WeakMap<THREE.BufferGeometry, Float32Array>()
const trianglesIn = (geometry: THREE.BufferGeometry): Float32Array => {
  const known = trianglesOf.get(geometry)
  if (known) return known
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  const out = Float32Array.from(flat.getAttribute('position').array)
  trianglesOf.set(geometry, out)
  geometry.computeBoundingBox()
  return out
}

const triangle = new THREE.Triangle(), near = new THREE.Vector3(), at = new THREE.Vector3()
/** How deep a ball is in a drawn mesh, metres (0: outside): by the triangles themselves, not by the blocks the hand is closed over. */
const deepIn = (geometry: THREE.BufferGeometry, point: THREE.Vector3, radius: number): number => {
  const triangles = trianglesIn(geometry)
  if (geometry.boundingBox!.distanceToPoint(point) >= radius) return 0
  let least = Infinity, turns = 0
  for (let i = 0; i < triangles.length; i += 9) {
    triangle.a.fromArray(triangles, i)
    triangle.b.fromArray(triangles, i + 3)
    triangle.c.fromArray(triangles, i + 6)
    least = Math.min(least, triangle.closestPointToPoint(point, near).distanceToSquared(point))
    // the crossings of a line straight up (a hair off the axes) with their way: more in than out, the point is inside, whatever shells overlap
    const { a, b, c } = triangle
    const [ax, az, bx, bz, cx, cz] = [a.x - point.x - 1.3e-7, a.z - point.z - 1.7e-7, b.x - point.x - 1.3e-7, b.z - point.z - 1.7e-7, c.x - point.x - 1.3e-7, c.z - point.z - 1.7e-7]
    const u = bx * cz - cx * bz, v = cx * az - ax * cz, w = ax * bz - bx * az, area = u + v + w
    if (area !== 0 && ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) && (u * a.y + v * b.y + w * c.y) / area > point.y) turns += Math.sign(area)
  }
  const distance = Math.sqrt(least)
  return turns !== 0 ? radius + distance : Math.max(0, radius - distance)
}

const nameOf = (mesh: THREE.Object3D): string => {
  const names: string[] = []
  for (let at: THREE.Object3D | null = mesh; at && names.length < 3; at = at.parent) if (at.name) names.push(at.name)
  return names.join(' < ')
}
/** How deep the digits of a hand are in the gun as it is drawn now, metres: the deepest bone. The trigger gives way to the index and does not count. */
export const throughGun = (skeleton: pure.Skeleton, posed: { readonly position: ArrayLike<number>; readonly end: ArrayLike<number> }, tool: Tool, side: Side): { readonly deep: number; readonly bone: string; /** The drawn piece it is deepest in. */ readonly piece: string } => {
  const { hand } = skeleton.measures.sections
  const { model } = tool
  model.updateMatrixWorld(true)
  const inGun = new THREE.Matrix4().compose(tool.placed!.offset, tool.placed!.quaternion, new THREE.Vector3(1, 1, 1)).invert().premultiply(model.matrixWorld)
  const meshes: { readonly geometry: THREE.BufferGeometry; readonly into: THREE.Matrix4; readonly name: string }[] = []
  model.traverseVisible((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && !mesh.userData.gives) meshes.push({ geometry: mesh.geometry, into: mesh.matrixWorld.clone().invert().multiply(inGun), name: nameOf(mesh) })
  })
  let deep = 0, bone = '', within = ''
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  for (const digit of DIGITS) {
    const radius = digit === 'thumb' ? hand.thumbBreadth * 0.48 : hand.fingerBreadth * 0.475
    for (const name of bonesOf(digit)) {
      const joint = skeleton.index.get(`${name}${side}`)! * 3
      a.set(posed.position[joint]!, posed.position[joint + 1]!, posed.position[joint + 2]!)
      b.set(posed.end[joint]!, posed.end[joint + 1]!, posed.end[joint + 2]!)
      for (const share of SHARES) for (const { geometry, into, name: piece } of meshes) {
        const inside = deepIn(geometry, at.lerpVectors(a, b, share).applyMatrix4(into), radius)
        if (inside > deep) {
          deep = inside
          bone = name
          within = piece
        }
      }
    }
  }
  return { deep, bone, piece: within }
}
