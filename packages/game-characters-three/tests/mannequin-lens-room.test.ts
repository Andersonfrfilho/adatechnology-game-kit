import * as THREE from 'three'
import { expect, it } from 'vitest'

import { LENS_ROOM, createLensRoom } from '../src/avatar/mannequin-lens-room'
import type { ArmsAround } from '../src/avatar/mannequin-avatar'

/** The view goes back before a fist that comes to the eye, a little at a time, and stays put with nothing there (`mannequin-lens-room-blow.test.ts` reads it off the meshes in the room). */

const JOINT = 'middleMCPL'
const EYE = new THREE.Vector3(0, 1.6, 0)
const DT = 1 / 60

/** A body that is one knuckle, `position` in its own frame (its place is the origin). */
const fist = () => {
  const position = new Float64Array([0, 1.6, -2])
  const body = { skeleton: { index: new Map([[JOINT, 0]]) }, posed: { position }, x: 0, y: 0, z: 0, yaw: 0 }
  return { position, around: { bodies: [body], count: () => 1 } as unknown as ArmsAround }
}

/** The view looking along -z from the eyes. */
const view = () => {
  const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 100)
  camera.position.copy(EYE)
  camera.updateMatrixWorld(true)
  return camera
}

/** The fist at `depth` metres along the look and `across` to its side, frame after frame; how far back the view is each. */
const run = (frames: number, depth: (i: number) => number, across = 0): number[] => {
  const room = createLensRoom(THREE)
  const camera = view()
  const { position, around } = fist()
  return Array.from({ length: frames }, (_, i) => {
    position.set([across, EYE.y, -depth(i)])
    room.step(EYE, camera, around, DT)
    return room.pull(EYE.clone()).distanceTo(EYE)
  })
}

const stepOf = (all: readonly number[]): number => Math.max(...all.map((back, i) => Math.abs(back - (all[i - 1] ?? 0))))

it('with nothing near the lens the eye is the same one', () => {
  expect(Math.max(...run(30, () => 0.6))).toBe(0)
  expect(Math.max(...run(30, () => 0.03, 0.5))).toBe(0)
  expect(Math.max(...run(30, () => -0.5))).toBe(0)
})

it('a punch to the face takes the view back ahead of it, inside the head, and back after it', () => {
  // out to the eye in 12 frames, held, and drawn back
  const depth = (i: number): number => (i < 12 ? 0.6 - 0.05 * i : i < 20 ? 0 : 0.05 * (i - 20))
  const all = run(90, depth)
  const short = all.map((back, i) => depth(i) + back).slice(0, 24)
  expect(Math.min(...short)).toBeGreaterThan(LENS_ROOM.clear)
  expect(Math.max(...all)).toBeLessThanOrEqual(LENS_ROOM.most)
  expect(stepOf(all)).toBeLessThanOrEqual(LENS_ROOM.in * DT + 1e-9)
  expect(all.at(-1)).toBe(0)
})

it('out of the first person it lets go at once', () => {
  const room = createLensRoom(THREE)
  const { position, around } = fist()
  position.set([0, EYE.y, -0.02])
  for (let i = 0; i < 20; i++) room.step(EYE, view(), around, DT)
  expect(room.pull(EYE.clone()).distanceTo(EYE)).toBeGreaterThan(0)
  room.step(EYE, null, around, DT)
  expect(room.pull(EYE.clone()).equals(EYE)).toBe(true)
})
