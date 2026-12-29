import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { RoomAvatar } from '../src'
import { makeRoom } from './helpers'

// Owner, 2026-12-28: "o personagem está tremendo andando em 3ª pessoa": the body was drawn where the frame before had the feet and the camera where this one has them, so it jumped by what two frames differ.
describe('the body of a player who walks', () => {
  it('is drawn where the feet are this frame, and reads one speed, whatever the frames take', () => {
    const speeds: number[] = []
    const root = new THREE.Group()
    const avatar: RoomAvatar = { root, update: (_, state) => void speeds.push(state.speed) }
    const room = makeRoom({ avatar, cameraMode: 'third' })
    const frames = [1 / 60, 1 / 60, 1 / 30, 1 / 60, 1 / 20, 1 / 60]
    for (let i = 0; i < 6; i++) room.update(1 / 60)
    const from = root.position.z
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    let was: { readonly body: number; readonly view: number } | null = null
    let jumps = 0
    for (let i = 0; i < 60; i++) {
      room.update(frames[i % frames.length]!)
      const back = room.applyCamera()
      const now = { body: root.position.z, view: room.camera.position.z }
      back()
      if (i > 25 && was) jumps = Math.max(jumps, Math.abs(now.body - was.body - (now.view - was.view)))
      was = now
    }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
    expect(Math.abs(root.position.z - from)).toBeGreaterThan(0.5)
    expect(jumps).toBeLessThan(1e-6)
    const steady = speeds.slice(-30)
    expect(Math.max(...steady) - Math.min(...steady)).toBeLessThan(0.01)
    room.dispose()
  })

  // posed a frame behind, the foot on the floor went over it by what two frames differ: 2.7 cm as A turns into D (`mannequin-side.test.ts` of game-characters-three)
  it('is posed where it is drawn, as it sets off, turns round and stops', () => {
    const root = new THREE.Group()
    const posed = { x: 0, z: 0 }
    const avatar: RoomAvatar = { root, update: () => void Object.assign(posed, { x: root.position.x, z: root.position.z }) }
    const room = makeRoom({ avatar, cameraMode: 'third' })
    const frames = [1 / 60, 1 / 60, 1 / 30, 0.0111, 1 / 144, 0.0123, 1 / 60, 0.0217]
    const press = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }))
    for (let i = 0; i < 6; i++) room.update(1 / 60)
    const from = root.position.x
    let off = 0, went = 0
    for (const key of ['KeyA', 'KeyD', 'KeyA', 'KeyD', null]) {
      if (key) press('keydown', key)
      for (let i = 0; i < 16; i++) {
        room.update(frames[i % frames.length]!, { live: true })
        off = Math.max(off, Math.hypot(root.position.x - posed.x, root.position.z - posed.z))
        went = Math.max(went, Math.abs(root.position.x - from))
      }
      if (key) press('keyup', key)
    }
    expect(went).toBeGreaterThan(0.1)
    expect(off).toBeLessThan(1e-3)
    room.dispose()
  })

  // drawn between the last two steps of the world, half a step of the room, it went 3 mm in a frame and 11 in the next, and the legs posed to it dragged both feet
  it('goes evenly at more frames a second than the room has steps', () => {
    const root = new THREE.Group()
    const room = makeRoom({ avatar: { root, update: () => undefined }, cameraMode: 'third' })
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' }))
    for (let i = 0; i < 72; i++) room.update(1 / 144)
    const went: number[] = []
    let was = root.position.z
    for (let i = 0; i < 72; i++) {
      room.update(1 / 144)
      went.push(Math.abs(root.position.z - was))
      was = root.position.z
    }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' }))
    expect(Math.min(...went)).toBeGreaterThan(0.005)
    expect(Math.max(...went) - Math.min(...went)).toBeLessThan(1e-4)
    room.dispose()
  })
})
