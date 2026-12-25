import { mergeByMaterial } from '@adatechnology/game-shapes-three'
import type * as THREE_NS from 'three'

import { drawnSolidsOf, movedSolids, type DrawnSolid } from './drawn-solids'
import { sharedGeometry } from './geometry-cache'
import type { ModelKit } from './kit'
import type { ModelParts } from './types'

/** Every object a clip, a shot or a fitting reaches through the model's parts. */
const reachedFrom = (value: unknown, found: Set<object>): void => {
  if (typeof value !== 'object' || value === null || found.has(value)) return
  if ((value as THREE_NS.Object3D).isObject3D) found.add(value)
  else if (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype) for (const each of Object.values(value)) reachedFrom(each, found)
}

/**
 * Joins what a gun draws and never moves apart into one mesh per material: a pistol of ninety boxes and outlines is a draw call per part and coat instead of ninety. What moves, glows, hides or is
 * named stays its own node, with its own joined meshes. The joined geometry is made once per `key` and shared; the blocks the fingers go round (`userData.solids`) are joined with it.
 */
export const joinParts = (kit: ModelKit, root: THREE_NS.Group, parts: ModelParts, key: string): void => {
  const { THREE } = kit
  const reached = new Set<object>([root])
  reachedFrom(parts, reached)
  const isApart = (object: THREE_NS.Object3D): boolean => reached.has(object) || object.name !== '' || !object.visible || Object.keys(object.userData).some((name) => name !== 'solids')
  const nodes: THREE_NS.Object3D[] = []
  root.traverse((object) => { if (isApart(object)) nodes.push(object) })
  root.updateMatrixWorld(true)
  const toRoot = root.matrixWorld.clone().invert()
  nodes.forEach((node, index) => {
    const meshes = new Map<THREE_NS.Material, THREE_NS.Mesh[]>()
    const collect = (parent: THREE_NS.Object3D): void => {
      for (const child of parent.children) {
        if (isApart(child)) continue
        const mesh = child as THREE_NS.Mesh
        if (mesh.isMesh && !Array.isArray(mesh.material)) {
          const same = meshes.get(mesh.material)
          if (same) same.push(mesh)
          else meshes.set(mesh.material, [mesh])
        }
        collect(child)
      }
    }
    collect(node)
    // a turned part (a raked grip) is joined upright, about its own origin: its box is then the box of what it draws
    const upright = toRoot.clone().multiply(node.matrixWorld)
    upright.makeTranslation(upright.elements[12]!, upright.elements[13]!, upright.elements[14]!).premultiply(root.matrixWorld)
    const inverse = upright.clone().invert()
    ;[...meshes].forEach(([material, drawn], place) => {
      if (drawn.length < 2) return
      const geometry = sharedGeometry(kit, `joined:${key}:${index}:${place}`, () => {
        const apart = new THREE.Group()
        for (const mesh of drawn) {
          const copy = new THREE.Mesh(mesh.geometry, material)
          copy.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld))
          apart.add(copy)
        }
        apart.updateMatrixWorld(true)
        const joined = mergeByMaterial(THREE, apart, apart)[0]!.geometry
        joined.userData.solids = drawn.flatMap((mesh): DrawnSolid[] => movedSolids(THREE, drawnSolidsOf(THREE, mesh), inverse.clone().multiply(mesh.matrixWorld)))
        return joined
      })
      const whole = new THREE.Mesh(geometry, material)
      whole.castShadow = drawn.some((mesh) => mesh.castShadow)
      whole.receiveShadow = drawn.some((mesh) => mesh.receiveShadow)
      whole.userData.solids = geometry.userData.solids
      whole.applyMatrix4(node.matrixWorld.clone().invert().multiply(upright))
      for (const mesh of drawn) {
        // a mesh that carries others stays as the node they hang from
        if (mesh.children.length > 0) {
          const holder = new THREE.Group()
          holder.applyMatrix4(mesh.matrix)
          holder.add(...mesh.children)
          mesh.parent!.add(holder)
        }
        // eslint-disable-next-line kit/no-bare-remove -- never drawn: a model being built has nothing on the GPU, and its shared outlines go on being used
        mesh.removeFromParent()
      }
      node.add(whole)
    })
  })
  const empty: THREE_NS.Object3D[] = []
  root.traverse((object) => { if (!isApart(object) && !(object as THREE_NS.Mesh).isMesh && object.children.length === 0) empty.push(object) })
  // eslint-disable-next-line kit/no-bare-remove -- groups with nothing left in them
  for (const object of empty) object.removeFromParent()
}
