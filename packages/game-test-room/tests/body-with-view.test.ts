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
})
