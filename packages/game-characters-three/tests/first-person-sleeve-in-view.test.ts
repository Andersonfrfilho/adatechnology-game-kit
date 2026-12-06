import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HandTargets } from '@adatechnology/game-contracts'

import { createFirstPersonArms, FIRST_PERSON_RIG } from '../src'

// The first-person shoulder is put where the view frames the arm, and it moves: a far hand (into a fridge, a cabinet, a sink) brings it forward toward the hand, and a forearm
// laid along a hand turned back at the eye puts it behind that forearm. Either way it can come into the view, and the upper sleeve, drawn from the shoulder, ended there in its
// flat cut: an arm coming out of nowhere in the middle of the screen, or a sleeve cut square at the bottom edge. The sleeve must start outside the view in every pose.

const camera = (): THREE.PerspectiveCamera => {
  const view = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 100)
  view.updateMatrixWorld(true)
  return view
}
const quaternionOf = (x: number, y: number, z: number): [number, number, number, number] => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray() as [number, number, number, number]
/** How a hand may be turned: fingers to the side, ahead, back at the eye (a palm rubbing the other), up, and down into a basin. */
const TURNS: Readonly<Record<string, [number, number, number, number]>> = {
  side: quaternionOf(0, 0, 0),
  ahead: quaternionOf(0, Math.PI / 2, 0),
  atTheEye: quaternionOf(0, -Math.PI / 2, 0),
  up: quaternionOf(0, 0, Math.PI / 2),
  down: quaternionOf(0, Math.PI / 2, -Math.PI / 2),
}
const XS = [-0.3, -0.12, 0, 0.12, 0.3]
const YS = [-0.45, -0.25, -0.05, 0.12]
const ZS = [-0.25, -0.45, -0.7, -0.95]

/** How far inside the view a point is (camera space): the largest of the planes' values, below zero inside. */
const insideBy = (point: THREE.Vector3, view: THREE.PerspectiveCamera): number => {
  const tanV = Math.tan((view.fov * Math.PI) / 360)
  const tanH = tanV * view.aspect
  const { x, y, z } = point
  return Math.max(z + view.near, x + tanH * z, -x + tanH * z, y + tanV * z, -y + tanV * z)
}
const uppersOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = []
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.isMesh && mesh.geometry instanceof THREE.CylinderGeometry && mesh.geometry.parameters.height === FIRST_PERSON_RIG.upper) found.push(mesh)
  })
  return found
}

describe('the upper sleeve starts outside the view', () => {
  for (const [rigName, rig] of [['the preset rig', {}], ['no elbow put in the view', { elbowView: [null, null] as const }]] as const) {
    for (const [turnName, quaternion] of Object.entries(TURNS)) {
      it(`${rigName}, the hands turned ${turnName}, near and far`, () => {
        const view = camera()
        const worst: string[] = []
        for (const z of ZS) {
          for (const y of YS) {
            for (const x of XS) {
              const arms = createFirstPersonArms(THREE, { rig })
              const targets: HandTargets = { R: { position: [x, y, z], quaternion }, L: { position: [-x, y, z], quaternion: [quaternion[0], -quaternion[1], -quaternion[2], quaternion[3]] } }
              for (let frame = 0; frame < 30; frame++) arms.update(1 / 60, { camera: view, targets, stance: 'hold' })
              const uppers = uppersOf(arms.root)
              expect(uppers.length).toBe(2)
              for (const upper of uppers) {
                if (!upper.visible) continue
                const by = insideBy(upper.position, view)
                if (by < 0) worst.push(`hand at [${x}, ${y}, ${z}]: sleeve starts ${(-by * 100).toFixed(1)} cm inside the view at [${upper.position.toArray().map((v) => v.toFixed(2))}]`)
              }
            }
          }
        }
        expect(worst).toEqual([])
      })
    }
  }
})
