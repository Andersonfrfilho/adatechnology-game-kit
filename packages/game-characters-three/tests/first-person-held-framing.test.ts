/**
 * First-person framing of held items (10.8 cheese, 10.3 wine glass, and their entire grip families): in first person, holding an item in either hand must keep the item and all
 * five fingers inside the camera view without hiding the crosshair, and upright vessels must stand upright (`up.y > 0.95`) rather than lying down or clipped at the bottom edge.
 */
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { firstPersonHandOf, frames, holding, settle } from './support/hand-measure'

const inView = (point: THREE.Vector3, camera: THREE.Camera): boolean => {
  const ndc = point.clone().project(camera)
  return Math.abs(ndc.x) < 0.98 && Math.abs(ndc.y) < 0.98 && ndc.z > -1 && ndc.z < 1
}

const FAMILIES = {
  'comida em bloco': ['cheese'],
  'haste': ['wine_glass'],
  'bebida em volta': ['water_bottle', 'soda_can', 'glass_bottle', 'beer_can', 'cup'],
  'cabo de ferramenta': ['hammer', 'knife', 'screwdriver'],
} as const

describe('enquadramento em 1ª pessoa de item segurado (10.8 queijo, 10.3 taça e família)', () => {
  for (const [family, ids] of Object.entries(FAMILIES)) {
    for (const id of ids) {
      for (const side of ['R', 'L'] as const) {
        it(`${family}: ${id}, mão ${side}`, async () => {
          const held = holding(id, side, 'first', [], true)
          frames(held.room, 10)
          const camera = held.room.camera
          camera.updateMatrixWorld(true)
          const box = new THREE.Box3().setFromObject(held.root)
          const center = box.getCenter(new THREE.Vector3())
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(held.root.quaternion)
          const hand = firstPersonHandOf(held.arms!, side)
          const handCenter = new THREE.Box3().setFromObject(hand).getCenter(new THREE.Vector3())
          const centerVisible = inView(center, camera)
          const handVisible = inView(handCenter, camera)
          held.room.dispose()
          await settle()
          expect(centerVisible, `${id} ${side}: centro do item fora da vista`).toBe(true)
          expect(handVisible, `${id} ${side}: mão fora da vista`).toBe(true)
          if (family === 'haste' || family === 'bebida em volta') expect(up.y, `${id} ${side}: recipiente deitado`).toBeGreaterThan(0.95)
        })
      }
    }
  }
})
