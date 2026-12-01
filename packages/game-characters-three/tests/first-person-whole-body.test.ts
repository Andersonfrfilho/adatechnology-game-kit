import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createPlayerAvatar } from '../src'
import type { AvatarUpdate } from '../src'

type Avatar = ReturnType<typeof createPlayerAvatar>
type Hook = (renderer: unknown, scene: unknown, camera: unknown, geometry: unknown, material: unknown, group: unknown) => void

const settle = (state: AvatarUpdate = {}): Avatar => {
  const avatar = createPlayerAvatar(THREE, {})
  for (let i = 0; i < 60; i++) avatar.update(1 / 60, state)
  avatar.root.updateMatrixWorld(true)
  return avatar
}
const materialsOf = (mesh: THREE.Mesh): THREE.Material[] => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])
const renderer = { localClippingEnabled: false }
/** The planes `camera` draws a mesh with (none: drawn whole), read between the mesh's own render hooks. */
const planesOf = (mesh: THREE.Mesh, camera: THREE.Camera): THREE.Plane[] => {
  ;(mesh.onBeforeRender as unknown as Hook)(renderer, null, camera, null, materialsOf(mesh)[0], null)
  const planes = (materialsOf(mesh)[0]!.clippingPlanes ?? []).map((plane) => plane.clone())
  ;(mesh.onAfterRender as unknown as Hook)(renderer, null, camera, null, materialsOf(mesh)[0], null)
  return planes
}
/** The body's meshes the first-person camera may draw: all but the head and the neck, which it hides. */
const bodyMeshes = (avatar: Avatar): THREE.Mesh[] => {
  const hidden = new Set<THREE.Object3D>()
  for (const root of [avatar.rig.headG, ...(avatar.rig.neck ? [avatar.rig.neck] : [])] as unknown as THREE.Object3D[]) root.traverse((o) => hidden.add(o))
  const out: THREE.Mesh[] = []
  avatar.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible && !hidden.has(o)) out.push(o as THREE.Mesh) })
  return out
}
/** A part with no opening: a whole ball or a capped cylinder. A point inside one is inside the body. */
const isClosed = (mesh: THREE.Mesh): boolean => {
  const geometry = mesh.geometry as THREE.BufferGeometry & { parameters?: { openEnded?: boolean; phiLength?: number; thetaLength?: number } }
  if (geometry.type === 'CylinderGeometry') return !geometry.parameters?.openEnded && (geometry.parameters?.thetaLength ?? Math.PI * 2) >= Math.PI * 2 - 1e-6
  if (geometry.type === 'SphereGeometry') return (geometry.parameters?.phiLength ?? Math.PI * 2) >= Math.PI * 2 - 1e-6 && (geometry.parameters?.thetaLength ?? Math.PI) >= Math.PI - 1e-6
  return false
}
const PROBE = new THREE.Vector3(1, 0.31, 0.17).normalize()
const isInside = (point: THREE.Vector3, mesh: THREE.Mesh): boolean => new THREE.Raycaster(point, PROBE).intersectObject(mesh, false).length % 2 === 1

type Seen = { readonly mesh: THREE.Mesh; readonly point: THREE.Vector3; readonly isBackFace: boolean }

/** What the first-person camera sees of the body along a ray: the nearest point of a mesh not cut away by the planes it is drawn with (null: none). */
const seenAlong = (ray: THREE.Ray, meshes: readonly THREE.Mesh[], planes: ReadonlyMap<THREE.Mesh, THREE.Plane[]>): Seen | null => {
  const caster = new THREE.Raycaster(ray.origin, ray.direction, 0, 5)
  const normal = new THREE.Vector3()
  const normalMatrix = new THREE.Matrix3()
  for (const hit of caster.intersectObjects([...meshes], false)) {
    const mesh = hit.object as THREE.Mesh
    if ((planes.get(mesh) ?? []).some((plane) => plane.distanceToPoint(hit.point) < 0)) continue
    normal.copy(hit.face!.normal).applyNormalMatrix(normalMatrix.getNormalMatrix(mesh.matrixWorld))
    return { mesh, point: hit.point, isBackFace: normal.dot(ray.direction) > 0 }
  }
  return null
}

/** The camera at the body's eye (or `back` metres behind it), looking `pitch` radians down, as the first-person view puts it. */
const eyeCamera = (avatar: Avatar, pitch: number, back = 0): THREE.PerspectiveCamera => {
  const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 500)
  const eye = avatar.eye()
  const ahead = new THREE.Vector3(0, -Math.sin(pitch), Math.cos(pitch)).transformDirection(avatar.root.matrixWorld)
  camera.position.copy(eye).addScaledVector(ahead, -back)
  camera.lookAt(camera.position.clone().add(ahead))
  camera.updateMatrixWorld(true)
  return camera
}

/** Every point of the body the camera sees across a grid of its view that is not on the body's outer surface: the inside of a part, or a part inside another. */
const insideSeen = (avatar: Avatar, camera: THREE.PerspectiveCamera): string[] => {
  avatar.setView('first', camera)
  const meshes = bodyMeshes(avatar)
  const planes = new Map(meshes.map((mesh) => [mesh, planesOf(mesh, camera)] as const))
  const closed = meshes.filter(isClosed)
  // the rays must meet the back of a face too, to tell an inside seen through a cut
  for (const mesh of meshes) for (const material of materialsOf(mesh)) material.side = THREE.DoubleSide
  const problems: string[] = []
  const ndc = new THREE.Vector3()
  for (let row = 0; row < 36; row++) {
    for (let column = 0; column < 64; column++) {
      ndc.set(((column + 0.5) / 64) * 2 - 1, ((row + 0.5) / 36) * 2 - 1, 0.5).unproject(camera)
      const seen = seenAlong(new THREE.Ray(camera.position.clone(), ndc.clone().sub(camera.position).normalize()), meshes, planes)
      if (!seen) continue
      const label = `${seen.mesh.geometry.type} at ${seen.point.toArray().map((value) => value.toFixed(2)).join(', ')}`
      if (seen.isBackFace) problems.push(`the inside of ${label}`)
      else {
        const holder = closed.find((other) => other !== seen.mesh && isInside(seen.point, other))
        if (holder) problems.push(`${label}, inside a ${holder.geometry.type} that is not drawn there`)
      }
    }
  }
  return problems
}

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
