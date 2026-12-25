import * as THREE from 'three'
import { expect, it } from 'vitest'

import { nearestInView, ownDrawnBy } from './helpers/own-view'
import { CROSS, openPlayerRising } from './helpers/player-rising'

/**
 * A punch on the face of the player, by its own eyes: the striker's fist came to 0.4 to 3 cm of the lens, under the near plane (5 cm), and showed cut open and hollow. From the throw to a while past the contact no
 * skin of the striker in the view comes to the near plane, and the own body does not come into the view as the lens goes back.
 */

/** No part of the striker nearer than this, metres: the near plane and a margin. */
const CLEAR = 0.055
/** The own body no nearer than this while the view is back, metres. */
const OWN_CLEAR = 0.12
/** The most the view goes back or forth in a frame, metres. */
const STEP = 0.025
/** Frames to the contact of a punch thrown standing, how far in front of the striker the head is brought by it (metres), and the frames read after it. */
const CONTACT = 33
const AWAY = 0.58
const AFTER = 12

const struck = async (blow: string, share: number) => {
  const bench = await openPlayerRising('first')
  const { play, room, frames, avatar, at, throwIt, cameTo, fell, reset, placeIt, id } = bench
  room.camera.aspect = 16 / 9
  room.camera.updateProjectionMatrix()
  reset()
  if (share === 0) {
    frames(120)
    placeIt('head', AWAY, new THREE.Vector3())
    frames(30)
  } else {
    await fell()
    const path = [at('head')]
    frames(1200, () => (path.push(at('head')), play.playerDown === null))
    reset()
    await fell()
    const from = Math.max(1, Math.round(share * path.length) - CONTACT)
    frames(from)
    placeIt('head', AWAY, path[Math.min(path.length - 1, from + CONTACT)]!.clone().sub(path[from]!).setY(0))
    frames(1)
  }
  /** How far the camera is from where the body has its eyes for it, metres. */
  const backNow = (): number => room.camera.position.distanceTo(avatar().viewEye!(new THREE.Vector3()).lerp(avatar().eye(), 1))
  const still = backNow()
  const was = cameTo(blow)
  expect(throwIt(blow)).toBe(true)
  const striker = room.scene.getObjectByName(`play-${id}`)!
  let near = Infinity, own = Infinity, step = 0, most = 0, last = still, contact = -1, i = 0
  frames(130, () => {
    i++
    if (contact < 0 && cameTo(blow) !== was) contact = i
    if (contact >= 0 && i > contact + AFTER) return true
    room.camera.updateMatrixWorld(true)
    striker.updateMatrixWorld(true)
    const meshes: THREE.Mesh[] = []
    striker.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (mesh.isMesh && (Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material).visible) meshes.push(mesh)
    })
    near = Math.min(near, nearestInView(room.camera, meshes).depth)
    const back = backNow()
    step = Math.max(step, Math.abs(back - last))
    most = Math.max(most, back)
    last = back
    if (back > 0.02) own = Math.min(own, nearestInView(room.camera, ownDrawnBy(avatar(), room.camera)).depth)
    return false
  })
  expect(contact).toBeGreaterThan(0)
  console.log(`lens room: ${blow} at ${share}: striker nearest ${(near * 100).toFixed(1)} cm, view back ${(most * 100).toFixed(1)} cm (${(step * 100).toFixed(1)} a frame), before the blow ${(still * 100).toFixed(2)} cm, own nearest ${(own * 100).toFixed(1)} cm`)
  return { near, own, step, still }
}

it.each([['jab', 0], [CROSS, 0.6]] as const)('the %s on the face at share %d of the rise shows the fist whole', async (blow, share) => {
  const { near, own, step, still } = await struck(blow, share)
  expect(still).toBeLessThan(1e-6)
  expect(near).toBeGreaterThan(CLEAR)
  expect(own).toBeGreaterThan(OWN_CLEAR)
  expect(step).toBeLessThan(STEP)
}, 400000)
