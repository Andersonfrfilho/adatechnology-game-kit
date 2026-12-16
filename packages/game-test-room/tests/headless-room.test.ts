import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { PoseHost } from '@adatechnology/game-contracts'

import { createHeadlessRoom } from '../src'
import { roomPhysics } from './support/room-physics'

describe('createHeadlessRoom', () => {
  it('builds a room with no screen that steps, poses its camera and is the host a pose sampler drives', () => {
    const before = document.body.childElementCount
    const room = createHeadlessRoom({ physics: roomPhysics(), THREE, catalog: [] })
    try {
      expect(document.body.childElementCount).toBe(before + 1)
      // the timeline sampler of game-characters-three drives the room through the contract's restated subset
      const host: PoseHost<THREE.Scene, THREE.PerspectiveCamera> = room
      host.look([0, 1.7, 5], [0, 1.2, -11])
      for (let frame = 0; frame < 10; frame++) host.update(1 / 60)
      host.camera.updateMatrixWorld()
      expect(host.camera.position.toArray()).toEqual([0, 1.7, 5])
      expect(host.scene).toBe(room.scene)
      // the host's keys reach the room's window: the player walks while W is down and stops when it is let go
      const start = room.camera.position.z
      host.key('KeyW', true)
      for (let frame = 0; frame < 30; frame++) host.update(1 / 60)
      host.key('KeyW', false)
      const walked = room.camera.position.z
      for (let frame = 0; frame < 30; frame++) host.update(1 / 60)
      expect(walked).toBeLessThan(start - 0.1)
    } finally {
      room.dispose()
      document.body.replaceChildren()
    }
  })
})
