import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

// Owner, 2026-12-27: switching the light and the laser of the 12 gauge had no animation. The support hand leaves the forend, gets to the switch, pushes (the light changes then) and goes back.
const FRAME = 1 / 60
const GUNS = Object.keys(LONG_GUNS)

const scene = (weapon: string, side: 'R' | 'L', cameraMode: 'first' | 'third', sex: 'male' | 'female' = 'male', loose?: unknown) => {
  const guns = createBodyGuns()
  if (loose) guns.lend({ loose, audio: () => null, aim: () => 0, surface: () => undefined } as never)
  const camera = new THREE.PerspectiveCamera()
  let pitch = 0
  const goes = { speed: 0, crouch: false }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    player: () => ({ pitch, yaw: 0, cameraMode, running: false, speed: 0, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side,
    settings: { sex, holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {} },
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
  const part = (name: 'pump'): THREE.Object3D => (gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }).parts[name]!
  const support = side === 'R' ? 'L' : 'R'
  step(90)
  return { gunner, step, joint, model, part, support, aim: (to: number) => { pitch = to }, goes, side }
}

/** How far the deepest point of a drawn hand is inside a drawn part of the gun, metres: along six rays, the nearest way out. */
const deepestInGun = (hand: THREE.Object3D, gun: THREE.Object3D): number => {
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


const FAR = 120
/**
 * Metres from the switch to the digit that pushes it: under the barrel the last joint of the thumb and across it that of a finger (its pad is some 2 cm on); on the support hand's own side the skin of the thumb.
 * The left-hander's laser on the right was 76 to 81 mm from any digit.
 */
const REACHES = { bottom: 0.025, across: 0.03, own: 0.012 } as const

/** From a point to the nearest of a drawn digit's skin, metres. */
const skinTo = (digit: THREE.Object3D, point: THREE.Vector3): number => {
  const at = new THREE.Vector3()
  let near = Infinity
  digit.traverse((node) => {
    const mesh = node as THREE.Mesh
    if (!mesh.isMesh) return
    const points = mesh.geometry.getAttribute('position')
    for (let i = 0; i < points.count; i++) near = Math.min(near, mesh.localToWorld(at.fromBufferAttribute(points, i)).distanceTo(point))
  })
  return near
}

describe('the light and the laser of the 12 gauge switched by the support hand', () => {
  const bodies = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => (['male', 'female'] as const).flatMap((sex) => [false, true].map((crouch) => ({ weapon, side, sex, crouch })))))
  it.each(bodies)('$weapon $side $sex, crouched $crouch', ({ weapon, side, sex, crouch }) => {
    const { gunner, step, goes, support, part } = scene(weapon, side, 'third', sex)
    goes.crouch = crouch
    step(110)
    for (const [id, mount] of [['weapon_light', 'rail_bottom'], ['laser_sight', 'rail_right'], ['laser_sight', 'rail_left']] as const) {
      gunner.fitted([] as never)
      step(5)
      gunner.fitted([{ id, mount, on: false }] as never)
      step(20)
      const root = part('pump').parent!
      const wrist = gunner.avatar.root.getObjectByName(`wrist${support}`)!
      const palmInGun = (): THREE.Vector3 => root.worldToLocal(wrist.getWorldPosition(new THREE.Vector3()))
      const before = palmInGun()
      expect(gunner.accessory({ action: 'press', id, mount, on: true }), mount).toBe(true)
      gunner.fitted([{ id, mount, on: true }] as never)
      const lit = (): boolean => (gunner.gun!.tool.model.getObjectByName(`attachment:${id}`)!.children as THREE.Mesh[]).some((child) => (id === 'laser_sight' ? child.geometry?.type === 'BoxGeometry' && (child.material as THREE.Material).blending === THREE.AdditiveBlending && child.visible : ((child as unknown as THREE.SpotLight).intensity ?? 0) > 0))
      const [thumb, ...fingers] = ['thumbIP', 'indexDIP', 'middleDIP', 'ringDIP'].map((name) => gunner.avatar.root.getObjectByName(`${name}${support}`)!)
      const own = mount === (side === 'L' ? 'rail_right' : 'rail_left')
      let near = Infinity, deepest = 0, frames = 0, litAt = -1, tapped = 0
      let last: THREE.Vector3 | null = null
      while (gunner.gun!.tool.action === 'press' && frames < FAR) {
        step()
        frames++
        root.updateWorldMatrix(true, true)
        const piece = gunner.gun!.tool.model.getObjectByName(`attachment:${id}`)!
        // the rear end of the piece, on the face the switch is on
        const at = piece.localToWorld(mount === 'rail_bottom' ? new THREE.Vector3(-0.04, -0.03, 0) : new THREE.Vector3(-0.032, 0, own ? (side === 'L' ? 0.0165 : -0.0165) : side === 'L' ? -0.029 : 0.029))
        if (litAt < 0 && lit()) litAt = frames
        // at the push itself, not on the way: the forend grip starts near the light already
        if (Math.abs(frames / 60 - 0.72) < 0.02) for (const tip of own ? [] : [thumb!, ...fingers]) near = Math.min(near, tip.getWorldPosition(new THREE.Vector3()).distanceTo(at))
        if (own && frames === 43) near = skinTo(thumb!, at)
        const now = palmInGun()
        if (last && frames > 37 && frames < 49) tapped += now.distanceTo(last)
        last = now
        if (frames % 6 === 0) deepest = Math.max(deepest, deepestInGun(wrist, root))
      }
      expect(frames, `${mount}: the time of it`).toBeGreaterThan(60)
      expect(litAt / 60, `${mount}: it changes at the push, not before`).toBeGreaterThan(0.65)
      expect(litAt / 60, `${mount}: it changes at the push`).toBeLessThan(0.8)
      expect(near, `${mount}: the hand at the switch`).toBeLessThan(mount === 'rail_bottom' ? REACHES.bottom : own ? REACHES.own : REACHES.across)
      expect(deepest, `${mount}: the hand in the gun`).toBeLessThan(0.004)
      expect(tapped, `${mount}: the push is seen`).toBeGreaterThan(0.02)
      step(30)
      expect(palmInGun().distanceTo(before), `${mount}: back on the forend`).toBeLessThan(0.02)
    }
    gunner.dispose()
  })
})
