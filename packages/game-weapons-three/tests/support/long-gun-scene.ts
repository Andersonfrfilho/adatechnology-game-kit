import { createMannequinGunner, sharedSolve } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'

import { createBodyGuns } from '../../src/fx/body-guns'

const FRAME = 1 / 60
/**
 * Solved in the frame: left to a worker that is not there, the body told to lie down never does. Once for the bodies of the same measures, as in the range: the crawl of a body takes some 10 s to solve,
 * and each scene solved it anew.
 */
const solve = sharedSolve((_kind, _input, here, _wanted, apply, settled) => {
  apply(here())
  settled()
})

/** A long gun in the hands of the mannequin, shouldered, stepped frame by frame. `vest`: over a plate carrier, loaded: what stands off the chest the most. */
export const scene = (weapon: string, side: 'R' | 'L', cameraMode: 'first' | 'third', sex: 'male' | 'female' = 'male', loose?: unknown, vest = false, pouch: 'waist' | 'front' | 'thigh' | 'chest' | 'side' = vest ? 'chest' : 'waist') => {
  const guns = createBodyGuns()
  if (loose) guns.lend({ loose, audio: () => null, aim: () => 0, surface: () => undefined } as never)
  const camera = new THREE.PerspectiveCamera()
  let pitch = 0
  const goes = { speed: 0, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, forendOf: guns.forendOf, aim: () => 0 },
    player: () => ({ pitch, yaw: 0, cameraMode, running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: vest ? 'chest' : 'waist', pouch, vest, supportGrip: 'wrap', finishes: {} },
    solve,
  })
  gunner.hold(weapon)
  const { root } = gunner.avatar
  root.rotation.y = Math.PI
  const step = (frames = 1): void => {
    for (let i = 0; i < frames; i++) {
      gunner.update(FRAME, false)
      // the room gives the body the aim's yaw every frame: the gun's blade is taken from it
      root.rotation.y = Math.PI
      gunner.avatar.update(FRAME, { ...goes, running: false, down: false, pitch })
      root.updateMatrixWorld(true)
      gunner.avatar.eye(camera.position)
      camera.updateMatrixWorld(true)
    }
  }
  const joint = (id: string): THREE.Vector3 => root.getObjectByName(id)!.getWorldPosition(new THREE.Vector3())
  const model = (): THREE.Object3D => gunner.gun!.tool.model
  const part = (name: string): THREE.Object3D => (gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }).parts[name]!
  const support = side === 'R' ? 'L' : 'R'
  step(90)
  return { gunner, step, joint, model, part, support, aim: (to: number) => { pitch = to }, goes, side }
}

/** How far the deepest point of a drawn hand is inside a drawn part of the gun, metres: along six rays, the nearest way out. */
export const deepestInGun = (hand: THREE.Object3D, gun: THREE.Object3D): number => {
  const solids: THREE.Mesh[] = []
  gun.traverseVisible((node) => void ((node as THREE.Mesh).isMesh && solids.push(node as THREE.Mesh)))
  const boxes = solids.map((mesh) => new THREE.Box3().setFromObject(mesh))
  const sides = solids.map((mesh) => { const material = mesh.material as THREE.Material, side = material.side; return () => { material.side = side } })
  for (const mesh of solids) (mesh.material as THREE.Material).side = THREE.DoubleSide
  const ways = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((way) => new THREE.Vector3(...(way as [number, number, number])))
  const ray = new THREE.Raycaster()
  const at = new THREE.Vector3()
  let deepest = 0
  hand.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible) return
    const points = mesh.geometry.getAttribute('position')
    for (let i = 0; i < points.count; i += 3) {
      mesh.localToWorld(at.fromBufferAttribute(points, i))
      solids.forEach((solid, n) => {
        if (!boxes[n]!.containsPoint(at)) return
        // inside a closed part a ray meets the surface an odd number of times
        let odd = 0, nearest = Infinity
        for (const way of ways) {
          ray.set(at, way)
          const hits = ray.intersectObject(solid, false).filter((hit, k, all) => k === 0 || hit.distance - all[k - 1]!.distance > 1e-6)
          if (hits.length % 2 === 1) odd++
          if (hits[0]) nearest = Math.min(nearest, hits[0].distance)
        }
        if (odd >= 4) deepest = Math.max(deepest, nearest)
      })
    }
  })
  for (const restore of sides) restore()
  return deepest
}
