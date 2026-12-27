import * as THREE from 'three'
import { expect, it } from 'vitest'

import { armCoverOfCentre, nearestInView, ownDrawnBy } from './helpers/own-view'
import { CROSS, openPlayerRising } from './helpers/player-rising'
import type { Camera } from './helpers/player-rising'

/**
 * The player struck while it gets up, by its own eyes: the hand a hurt takes to the face, and the arms of a fall begun again, do not come to the eye (cut by the near plane they showed hollow in the middle
 * of the view). It is only the view's: the body the rules read stays as it was posed, and the third person draws it.
 */

/** No forearm or hand comes nearer the eye than this, metres, and they cover no more of the central rectangle than this share. */
const CLEAR = 0.12
const MOST = 0.1
/** The most the drawn wrist goes off the true one, or back, in a frame, metres. */
const STEP = 0.15
/** Frames a jab thrown standing takes to its contact, and how far in front of the body the head is brought by it, metres. */
const CONTACT = 33
const AWAY = 0.58

const WRISTS = ['wristL', 'wristR'] as const

const struck = async (camera: Camera, rise: 'firm' | 'one-leg', blow: string, share: number) => {
  const bench = await openPlayerRising(camera)
  const { play, room, frames, avatar, at, throwIt, cameTo, fell, reset, placeIt } = bench
  room.camera.aspect = 16 / 9
  room.camera.updateProjectionMatrix()
  reset()
  await fell(rise)
  const path = [at('head')]
  frames(1200, () => (path.push(at('head')), play.playerDown === null))
  reset()
  await fell(rise)
  const from = Math.max(1, Math.round(share * path.length) - CONTACT)
  frames(from)
  placeIt('head', AWAY, path[Math.min(path.length - 1, from + CONTACT)]!.clone().sub(path[from]!).setY(0))
  frames(1)
  const was = cameTo(blow)
  expect(throwIt(blow)).toBe(true)
  /** How far the wrist drawn is from where the body has it, metres, in the body's frame. */
  const off = (): THREE.Vector3[] =>
    WRISTS.map((name) => {
      const { skeleton, drawn } = avatar()
      const o = skeleton.index.get(name)! * 3
      return avatar().mannequin.nodes.get(name)!.position.clone().sub(new THREE.Vector3(drawn.position[o]!, drawn.position[o + 1]!, drawn.position[o + 2]!))
    })
  let last = off()
  let near = Infinity, cover = 0, step = 0, moved = 0, i = 0
  frames(150, () => {
    const now = off()
    now.forEach((p, k) => {
      moved = Math.max(moved, p.length())
      step = Math.max(step, p.distanceTo(last[k]!))
    })
    last = now
    if (i++ % 2 || camera === 'third') return false
    room.camera.updateMatrixWorld(true)
    const meshes = ownDrawnBy(avatar(), room.camera)
    near = Math.min(near, nearestInView(room.camera, meshes).depth)
    cover = Math.max(cover, armCoverOfCentre(room.camera, meshes))
    return false
  })
  expect(cameTo(blow)).not.toBe(was)
  console.log(`view rising: ${rise} ${blow} at ${share} ${camera}: nearest ${(near * 100).toFixed(1)} cm, arms cover ${(cover * 100).toFixed(1)} % of the centre, drawn off the true wrist ${(moved * 100).toFixed(1)} cm, ${(step * 100).toFixed(1)} cm a frame at most`)
  return { near, cover, step, moved }
}

// the jab on the face of a body standing up (the hurt's hand goes there) and the fall begun again by it
it.each([['firm', CROSS, 0.85], ['one-leg', 'jab', 0.66], ['one-leg', 'jab', 0.5]] as const)('getting up %s, the %s at %d keeps the arms off the eye', async (rise, blow, share) => {
  const { near, cover, step } = await struck('first', rise, blow, share)
  expect(near).toBeGreaterThan(CLEAR)
  expect(cover).toBeLessThan(MOST)
  expect(step).toBeLessThan(STEP)
}, 170000)

it('in the third person the arms are drawn where the body has them', async () => {
  const { moved } = await struck('third', 'firm', CROSS, 0.85)
  expect(moved).toBeLessThan(1e-6)
}, 170000)
