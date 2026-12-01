import { defaultCharacterClips } from '@adatechnology/game-kit-defaults'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'

import { createPlayerAvatar, toRoomAvatar } from '../src'
import { roomPhysics } from './support/room-physics'
import { bodyMeshes, insideSeen, planesOf } from './support/first-person-sight'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const setup = (): { room: TestRoom; avatar: ReturnType<typeof createPlayerAvatar> } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, scenery: { table: null, shelf: null } })
  const avatar = createPlayerAvatar(THREE)
  room.setAvatar(toRoomAvatar(avatar, defaultCharacterClips()))
  room.setCameraMode('first')
  return { room, avatar }
}
const frames = (room: TestRoom, n: number): void => {
  for (let i = 0; i < n; i++) room.update(1 / 60)
}

/** Every vertex of the drawn body nearer the camera's lens than its near plane and a hair: none may be drawn (a sliver, or the inside of a part). */
const atTheLens = (avatar: ReturnType<typeof createPlayerAvatar>, camera: THREE.PerspectiveCamera): string[] => {
  const forward = camera.getWorldDirection(new THREE.Vector3())
  const v = new THREE.Vector3()
  const out: string[] = []
  for (const mesh of bodyMeshes(avatar)) {
    const planes = planesOf(mesh, camera)
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      const along = v.clone().sub(camera.position).dot(forward)
      if (along > -0.02 && along < camera.near + 0.02 && planes.every((plane) => plane.distanceToPoint(v) >= 0)) out.push(`${mesh.geometry.type} ${along.toFixed(3)} m ahead`)
    }
  }
  return out
}

describe('first person: a view a script asks for (room.look) sees the body from its eyes', () => {
  // scenarios, the test table and the view an area opens on ask for a view at the player's place; the body must stand so that its eyes are there, not around it
  for (const [pose, crouch] of [['standing', false], ['crouched', true]] as const) {
    it(`${pose}: from level to straight down, the camera stands at the body's eyes and sees no part of it from inside, nor at the lens`, () => {
      const { room, avatar } = setup()
      room.setAvatarState({ crouch })
      frames(room, 40)
      for (const down of [0, 0.6, 1.1, 1.45]) {
        room.look([0, 1.6, 3], [0, 1.6 - Math.tan(down), 2])
        frames(room, 30)
        const camera = room.camera
        const eye = avatar.eye()
        const inside = insideSeen(avatar, camera)
        expect(inside.slice(0, 3), `${down} rad down: ${inside.length} rays see the body from inside`).toEqual([])
        const lens = atTheLens(avatar, camera)
        expect(lens.slice(0, 3), `${down} rad down: ${lens.length} vertices drawn at the lens`).toEqual([])
        // the view is where the script asked (the room keeps it); the body's eyes stand at it across the ground
        expect(Math.hypot(camera.position.x - 0, camera.position.z - 3), `${down} rad down: the view stays where it was asked`).toBeLessThan(1e-6)
        expect(Math.hypot(eye.x - camera.position.x, eye.z - camera.position.z), `${down} rad down: the body's eyes stand at the view`).toBeLessThan(0.02)
      }
    })
  }
})
