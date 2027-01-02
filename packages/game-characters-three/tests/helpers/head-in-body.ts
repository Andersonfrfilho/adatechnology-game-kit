import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'

import type { openPunchBench } from './punch-bench'

/** How far the head of a body about, as it is drawn (its skin and its hair), is from the skin of the player's head and of the player's trunk. */

type Bench = Awaited<ReturnType<typeof openPunchBench>>
/** Metres between the two skins, negative one in the other; past `FAR`, `FAR`. */
export type HeadGaps = { readonly head: number; readonly chest: number }
const FAR = 0.5
const isHead = (region: pure.AimRegion): boolean => region === 'head' || region === 'neck'
const isChest = (region: pure.AimRegion): boolean => ['chest', 'ribsL', 'ribsR', 'stomach'].includes(region)

export const createHeadInBody = ({ room, avatar }: Bench) => {
  const skins = { head: pure.createBodySkin(isHead), chest: pure.createBodySkin(isChest) }
  const at = new THREE.Vector3()
  return (id: string): HeadGaps => {
    const { skeleton, drawn, root } = avatar()
    const { x, y, z } = root.position
    const gaps = { head: FAR, chest: FAR }
    const head = room.scene.getObjectByName(`play-${id}`)!.getObjectByName('head')!
    head.updateWorldMatrix(true, true)
    for (const part of ['head', 'chest'] as const) {
      skins[part].read({ skeleton, posed: drawn, frame: { x, y, z, yaw: root.rotation.y } })
      head.traverse((node) => {
        const mesh = node as THREE.Mesh
        if (!mesh.isMesh || !mesh.visible) return
        const position = mesh.geometry.getAttribute('position')
        for (let k = 0; k < position.count; k++) {
          at.fromBufferAttribute(position, k).applyMatrix4(mesh.matrixWorld)
          gaps[part] = Math.min(gaps[part], skins[part].distance(at.x, at.y, at.z, FAR))
        }
      })
    }
    return gaps
  }
}
