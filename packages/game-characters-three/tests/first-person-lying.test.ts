import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { bodyMeshes, eyeCamera, insideSeen, planesOf, seenAlong, settle } from './support/first-person-sight'
import type { Avatar } from './support/first-person-sight'

// Lying face up in first person, the view looks along the body (the room lets it from just over the body's line, 0.12 rad, up to the ceiling). A person who looks toward
// their feet lifts the head on the neck, chin to chest, and sees over the chest down to the feet; a head kept flat on the bed left the eye below the crest of the
// chest, a bulk of shirt filling the view a hand's width from the eye. The eye must see the body as eyes would: no part from inside, the feet past the chest.

/** The room's look while lying (`SEAT_LOOK.lie`), radians above the level: from just over the body's line up to the ceiling. */
const LIE_LOOKS = [0.12, 0.3, 0.45, 0.8, 1.2, 1.5]
const lying = (look: number): Avatar => settle({ seat: { pose: 'lie', surface: 0.5, progress: 1 }, pitch: -look })

/** The first mesh a ray from the eye toward `target` meets, drawn as the first-person camera draws it. */
const firstSeen = (avatar: Avatar, camera: THREE.PerspectiveCamera, target: THREE.Vector3): THREE.Mesh | null => {
  avatar.setView('first', camera)
  const meshes = bodyMeshes(avatar)
  const planes = new Map(meshes.map((mesh) => [mesh, planesOf(mesh, camera)] as const))
  return seenAlong(new THREE.Ray(camera.position.clone(), target.clone().sub(camera.position).normalize()), meshes, planes)?.mesh ?? null
}
/** The lowest mesh of each leg (the shoe): lying, its top is the toe cap that points at the ceiling. */
const shoesOf = (avatar: Avatar): THREE.Mesh[] =>
  (avatar.rig.legs as unknown as Array<{ kn: THREE.Object3D }>).map((leg) => {
    let shoe: THREE.Mesh | null = null
    let furthest = -Infinity
    leg.kn.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return
      const z = new THREE.Box3().setFromObject(o).max.z
      if (z > furthest) {
        furthest = z
        shoe = o as THREE.Mesh
      }
    })
    return shoe!
  })

describe('lying face up in first person, the eye sees the body as eyes would', () => {
  it.each(LIE_LOOKS)('looking %s rad over the level: nothing of the body is seen from inside', (look) => {
    const avatar = lying(look)
    expect(insideSeen(avatar, eyeCamera(avatar, -look)).slice(0, 3)).toEqual([])
  })

  it.each(LIE_LOOKS.filter((look) => look <= 0.45))('looking %s rad over the level, toward the feet: the eye sees over the chest to both feet', (look) => {
    const avatar = lying(look)
    const camera = eyeCamera(avatar, -look)
    for (const shoe of shoesOf(avatar)) {
      const box = new THREE.Box3().setFromObject(shoe)
      const top = box.getCenter(new THREE.Vector3()).setY(box.max.y - 0.01)
      expect(firstSeen(avatar, camera, top), 'the toe of the shoe, not the chest in its place').toBe(shoe)
    }
  })
})
