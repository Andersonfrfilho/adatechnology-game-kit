import * as THREE from 'three'

import { nearestInView, ownDrawnBy } from './own-view'
import { openPunchBench } from './punch-bench'

/** The first-person view of the room read frame by frame: where the camera is off the body's feet (the player's own walk taken out), across the look, up and along it, and which way it looks. */

/** A shake: the view goes `SWING` metres one way and back within `WITHIN` seconds. Before this rule a bump moved it 10 cm to the side and a punch 4 cm in one frame. */
const SWING = 0.005
const WITHIN = 0.2

/** How many times a signal turns back (by more than `SWING`) within `WITHIN` seconds of the turn before; a value every `dt` seconds. */
export const shakes = (values: readonly number[], { dt = 1 / 60 }: { readonly dt?: number } = {}): number => {
  const window = Math.round(WITHIN / dt)
  let way = 0, far = values[0]!, farAt = 0, last = -Infinity, fast = 0
  values.forEach((value, i) => {
    if (way === 0) {
      if (Math.abs(value - far) > SWING) [way, far, farAt] = [Math.sign(value - far), value, i]
    } else if ((value - far) * way > 0) [far, farAt] = [value, i]
    else if ((far - value) * way > SWING) {
      if (farAt - last <= window) fast++
      last = farAt
      ;[way, far, farAt] = [-way, value, i]
    }
  })
  return fast
}
export const range = (values: readonly number[]): number => Math.max(...values) - Math.min(...values)
export const step = (values: readonly number[]): number => Math.max(...values.slice(1).map((v, i) => Math.abs(v - values[i]!)))

export const openView = async () => {
  const bench = await openPunchBench({ perTest: true, falls: true })
  const { room, host, play, frames, avatar } = bench
  room.setCameraMode('first')
  // the clips of the stumbles and the falls are solved off the frame
  for (let i = 0; i < 200; i++) {
    frames(5)
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  const camera = host.camera as THREE.PerspectiveCamera
  camera.aspect = 16 / 9
  camera.updateProjectionMatrix()
  const look = new THREE.Euler()
  /** `count` frames of `dt` seconds, the first entry the view before them; `own`: how near the lens any part of the own body is inside the view, every other frame; `off`: the farthest the view was from the eyes of the head. */
  const record = (count: number, { each, dt = 1 / 60, own = false }: { readonly each?: (frame: number) => void; readonly dt?: number; readonly own?: boolean } = {}) => {
    let near = Infinity, off = 0
    const seen = { side: [] as number[], y: [] as number[], ahead: [] as number[], yaw: [] as number[], pitch: [] as number[], roll: [] as number[] }
    for (let i = -1; i < count; i++) {
      if (i >= 0) {
        each?.(i)
        room.update(dt)
      }
      off = Math.max(off, camera.position.distanceTo(avatar().eye()))
      const feet = avatar().root.position
      look.setFromQuaternion(camera.quaternion, 'YXZ')
      // across and along the look
      const dx = camera.position.x - feet.x, dz = camera.position.z - feet.z
      seen.side.push(dx * Math.cos(look.y) - dz * Math.sin(look.y))
      seen.y.push(camera.position.y)
      seen.ahead.push(-dx * Math.sin(look.y) - dz * Math.cos(look.y))
      seen.yaw.push(look.y)
      seen.pitch.push(look.x)
      seen.roll.push(look.z)
      if (own && i % 2 === 0) near = Math.min(near, nearestInView(camera, ownDrawnBy(avatar(), camera)).depth)
    }
    return { ...seen, near, off }
  }
  /** A view asked by a script stays where it was asked until the player moves: a hair of a move gives it to the body's eyes, as in play. */
  const unscript = (): void => room.viewControl.moveBy!(1e-4, 0)
  const turned = (seen: ReturnType<typeof record>): number => Math.max(range(seen.yaw), range(seen.pitch), range(seen.roll))
  /** The player `at` metres in front of the body, looking at `region` with the body's own eyes. */
  const stand = (at: number, region: 'chest' | 'thighL' = 'chest'): void => {
    bench.rested('tall_m')
    bench.standAt('tall_m', at, bench.placeOf('tall_m', region))
    frames(20)
    unscript()
    frames(40)
  }
  return { ...bench, record, stand, unscript, turned, play }
}

export const press = (type: 'keydown' | 'keyup', code: string): void => void window.dispatchEvent(new KeyboardEvent(type, { code }))
