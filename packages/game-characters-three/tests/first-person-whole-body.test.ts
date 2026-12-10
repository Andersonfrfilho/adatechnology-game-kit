import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import type { AvatarUpdate } from '../src'
import { bodyMeshes, eyeCamera, insideSeen, planesOf, seenAlong, settle } from './support/first-person-sight'
import type { Avatar } from './support/first-person-sight'

const POSES: ReadonlyArray<readonly [string, AvatarUpdate]> = [
  ['standing', {}],
  ['walking', { speed: 1.4 }],
  ['running', { speed: 4, running: true }],
  ['crouched', { crouch: true }],
  ['crouched, walking', { crouch: true, speed: 1 }],
  ['seated', { seat: { pose: 'sit', surface: 0.48 } }],
  ['armed, aiming down', { armed: true, pitch: 0.8 }],
  ['pushing', { push: { phase: 'push', progress: 1 } }],
  ['holding', { holding: true }],
]

describe('first person: the body seen from its own eyes is whole', () => {
  for (const [pose, state] of POSES) {
    it(`${pose}: a look down sees only the outside of the body (no thigh tops as discs, no open trunk, no crust)`, () => {
      for (const pitch of [0.6, 1.1, 1.45]) {
        const avatar = settle(state)
        const problems = insideSeen(avatar, eyeCamera(avatar, pitch))
        expect(problems.slice(0, 3), `${pitch} rad down: ${problems.length} rays see the body from inside`).toEqual([])
      }
    })
  }

  // the room pulls the eye back toward the player's middle out of what stands closer than it (a shelf at eye height); 15 cm back the camera stands over the neck
  // the first-person view hides, and the trunk's collar opening (closed by the neck) shows: that one is not the cut's
  it('a camera pulled back behind the eye still sees only the outside of the body', () => {
    for (const back of [0.04, 0.08]) {
      for (const pitch of [0.8, 1.3]) {
        const avatar = settle()
        const problems = insideSeen(avatar, eyeCamera(avatar, pitch, back))
        expect(problems.slice(0, 3), `${back} m back, ${pitch} rad down: ${problems.length} rays see the body from inside`).toEqual([])
      }
    }
  })

  it('a look down draws the front of the trunk, the hips and the thighs: nothing of them is cut away in front of the eye', () => {
    const avatar = settle({ crouch: true })
    const camera = eyeCamera(avatar, 1.1)
    avatar.setView('first', camera)
    const hips = (avatar.rig.fig as unknown as THREE.Object3D).children.find((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh
    const thigh = (avatar.rig.legs[0]!.g as unknown as THREE.Object3D).children.find((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh
    let trunk: THREE.Mesh | null = null
    ;(avatar.rig.upper as unknown as THREE.Object3D).traverse((o) => { if (!trunk && (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.type === 'LatheGeometry') trunk = o as THREE.Mesh })
    const forward = new THREE.Vector3(0, 0, 1).transformDirection(avatar.root.matrixWorld)
    for (const [name, mesh] of [['hips', hips], ['thigh', thigh], ['trunk', trunk!]] as const) {
      const center = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3())
      // the front of the part: where a look down meets it
      const front = center.addScaledVector(forward, 0.08)
      expect(planesOf(mesh, camera).every((plane) => plane.distanceToPoint(front) >= 0), `the front of the ${name} is drawn`).toBe(true)
    }
  })
})

describe('first person: looking down the neck bends and the eye sees the legs', () => {
  /** The first mesh a ray from the eye toward `target` meets, drawn as the first-person camera draws it. */
  const firstSeen = (avatar: Avatar, camera: THREE.PerspectiveCamera, target: THREE.Vector3): THREE.Mesh | null => {
    avatar.setView('first', camera)
    const meshes = bodyMeshes(avatar)
    const planes = new Map(meshes.map((mesh) => [mesh, planesOf(mesh, camera)] as const))
    return seenAlong(new THREE.Ray(camera.position.clone(), target.clone().sub(camera.position).normalize()), meshes, planes)?.mesh ?? null
  }
  /** The front of a leg part halfway along it, where a look down meets it. */
  const frontOf = (avatar: Avatar, mesh: THREE.Mesh): THREE.Vector3 => {
    const box = new THREE.Box3().setFromObject(mesh)
    const forward = new THREE.Vector3(0, 0, 1).transformDirection(avatar.root.matrixWorld)
    return box.getCenter(new THREE.Vector3()).addScaledVector(forward, Math.abs(box.getSize(new THREE.Vector3()).dot(forward)) / 2 - 0.01)
  }
  const legParts = (avatar: Avatar): { thigh: THREE.Mesh; shoe: THREE.Mesh }[] =>
    (avatar.rig.legs as unknown as Array<{ g: THREE.Object3D; kn: THREE.Object3D }>).map((leg) => {
      const thigh = leg.g.children.find((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh
      let shoe = thigh
      leg.kn.traverse((o) => { if ((o as THREE.Mesh).isMesh && new THREE.Box3().setFromObject(o).min.y < new THREE.Box3().setFromObject(shoe).min.y) shoe = o as THREE.Mesh })
      return { thigh, shoe }
    })

  it('standing and looking down, the eye sees a thigh and a foot past the chest, and from a steep look both feet', () => {
    for (const pitch of [1.1, 1.3, 1.5]) {
      const avatar = settle({ pitch })
      const camera = eyeCamera(avatar, pitch)
      const [front, back] = legParts(avatar).map(({ thigh, shoe }) => ({ thigh: firstSeen(avatar, camera, frontOf(avatar, thigh)) === thigh, shoe: firstSeen(avatar, camera, frontOf(avatar, shoe)) === shoe }))
      expect(front, `${pitch} rad down: the leg ahead shows a thigh and a foot, not the chest in their place`).toEqual({ thigh: true, shoe: true })
      // the leg behind the other hides its thigh behind the belly, as a person's does; its foot shows once the look is steep
      if (pitch >= 1.3) expect(back!.shoe, `${pitch} rad down: the foot of the leg behind shows`).toBe(true)
    }
  })

  it('looking level or up the eye stays exactly where it was: the aim and the reach start from the same place', () => {
    for (const state of [{}, { crouch: true }, { speed: 1.4 }, { armed: true }] as AvatarUpdate[]) {
      const level = settle({ ...state, pitch: 0 }).eye()
      for (const pitch of [-0.4, -1]) expect(settle({ ...state, pitch }).eye().distanceTo(level)).toBeLessThan(1e-9)
    }
  })

  it('looking down the back bows and the neck bends: the eye comes forward and down, past the belly, and keeps its distance from the neck', () => {
    const level = settle({ pitch: 0 })
    const down = settle({ pitch: 1.5 })
    const neckBase = (avatar: Avatar): THREE.Vector3 => {
      const neck = avatar.rig.neck as unknown as THREE.Mesh
      neck.geometry.computeBoundingBox()
      return neck.localToWorld(new THREE.Vector3(0, neck.geometry.boundingBox!.min.y, 0))
    }
    const toBody = (avatar: Avatar, point: THREE.Vector3): THREE.Vector3 => point.clone().applyMatrix4(new THREE.Matrix4().copy(avatar.root.matrixWorld).invert())
    const before = toBody(level, level.eye())
    const after = toBody(down, down.eye())
    expect(after.z, 'the eye comes forward past the belly').toBeGreaterThan(before.z + 0.15)
    expect(after.y, 'and down').toBeLessThan(before.y)
    // the base of the neck comes forward with the bowed back, and the eye keeps its distance from it
    expect(toBody(down, neckBase(down)).z, 'the neck base leans out with the back').toBeGreaterThan(toBody(level, neckBase(level)).z + 0.1)
    expect(Math.abs(after.distanceTo(toBody(down, neckBase(down))) - before.distanceTo(toBody(level, neckBase(level))))).toBeLessThan(0.02)
  })
})

describe('first person: the eye drawn back out of what stands in front of it', () => {
  // the room draws the eye back when something stands closer to the body's middle than the eye (`RoomAvatar.eyeWithin`), as far as the middle itself; the body
  // draws it back no further than over its hips
  for (const [pose, state] of [['standing', {}], ['walking', { speed: 1.4 }], ['crouched', { crouch: true }]] as const) {
    it(`${pose}: drawn back any amount, down to the most the body allows (over the hips), looking anywhere down, the body is seen only from outside`, () => {
      for (const pitch of [0, 0.6, 1.1, 1.5]) {
        const avatar = settle({ ...state, pitch })
        const toBody = new THREE.Matrix4().copy(avatar.root.matrixWorld).invert()
        const eye = avatar.eye().applyMatrix4(toBody)
        const ahead = Math.hypot(eye.x, eye.z)
        // as close as the body lets the eye come: over the hips
        const closest = avatar.eyeWithin(0).applyMatrix4(toBody)
        for (const share of [0.75, 0.5, 0.25, 0]) {
          const keep = ahead * share
          const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 500)
          avatar.eyeWithin(keep, camera.position)
          const drawnBack = camera.position.clone().applyMatrix4(toBody)
          expect(Math.hypot(drawnBack.x, drawnBack.z)).toBeLessThanOrEqual(Math.max(keep, Math.hypot(closest.x, closest.z)) + 1e-6)
          const look = new THREE.Vector3(0, -Math.sin(pitch), Math.cos(pitch)).transformDirection(avatar.root.matrixWorld)
          camera.lookAt(camera.position.clone().add(look))
          camera.updateMatrixWorld(true)
          const problems = insideSeen(avatar, camera)
          expect(problems.slice(0, 3), `${pitch} rad down, drawn back to ${keep.toFixed(3)} m ahead of the middle: ${problems.length} rays see the body from inside`).toEqual([])
        }
      }
    })
  }
})
