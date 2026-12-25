import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerShields } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyShields } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'

// The sling ended on the skin before one shoulder (print of 2026-12-23): it is one loop, ring to ring, behind the neck.
const FRAME = 1 / 60
// each test makes a whole body with its gun and shield and walks it through seconds of frames: 31 s on the CI
vi.setConfig({ testTimeout: 120_000 })
/** How far into the skin a strap laid on it may be, metres. */
const INTO_SKIN = 0.004

describe('the sling of a shield', () => {
  it.each([
    ['R', 'male', false],
    ['L', 'female', false],
    ['R', 'female', true],
  ] as const)('gun in the %s hand, %s, vest %s: a loop behind the neck, never through the body', (side, sex, vest) => {
    const guns = createBodyGuns()
    const camera = new THREE.PerspectiveCamera()
    const eye = new THREE.Vector3()
    let pitch = 0
    const shields = createBodyShields(() => ({ root: new THREE.Group(), remove: () => undefined }) as never)
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
      shields: shields as unknown as GunnerShields,
      player: () => ({ yaw: 0, position: [0, 0, 0], pitch, cameraMode: 'first' }) as never,
      camera,
      side,
      settings: { sex, holster: 'waist', pouch: 'waist', vest, supportGrip: 'wrap', finishes: {}, shield: 'ballistic_shield' },
      solve: (_kind, _input, here, _wanted, apply, settled) => {
        apply(here())
        settled()
      },
    })
    gunner.hold('glock_17')
    const { root, nodes, shot } = gunner.avatar.mannequin
    const play = (frames: number, crouch = false): void => {
      for (let i = 0; i < frames; i++) {
        gunner.update(FRAME, false)
        gunner.avatar.update(FRAME, { speed: 0, running: false, crouch, down: false, pitch })
        gunner.avatar.root.updateMatrixWorld(true)
        camera.position.copy(gunner.avatar.eye(eye))
      }
    }
    const pointsOf = (mesh: THREE.Mesh): THREE.Vector3[] => {
      const spots = mesh.geometry.getAttribute('position')
      return Array.from({ length: spots.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(spots as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld))
    }
    const onBody = nodes.get('thoracic')!.getObjectByName('carry:sling')!.children[0] as THREE.Mesh
    const straps = gunner.shield!.model.children.filter(({ name }) => name === 'sling') as THREE.Mesh[]
    /** How deep under the skin of the trunk and the neck a point is, seen from ahead or from behind, whichever it is nearer to. */
    const depth = (point: THREE.Vector3): number => {
      let least = Infinity
      for (const way of [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)]) {
        const hit = shot.ray({ origin: point.clone().addScaledVector(way, 0.8).toArray(), direction: way.clone().negate().toArray(), maxDistance: 0.8, ignored: (part) => !/thoracic|clavicle|neck|lumbar|pelvis/.test(part) })
        least = Math.min(least, hit ? 0.8 - hit.distance : 0)
      }
      return least
    }
    const deepest: Record<string, number> = {}
    const look = (state: string): void => {
      root.updateMatrixWorld(true)
      const body = pointsOf(onBody)
      for (const strap of straps) {
        expect(strap.visible, state).toBe(true)
        for (const corner of pointsOf(strap).slice(0, 2)) expect.soft(Math.min(...body.map((point) => point.distanceTo(corner))), `${state}: joined to what lies on the shoulders`).toBeLessThan(0.004)
      }
      deepest[`${state} body`] = Math.max(...body.map(depth))
      deepest[`${state} straps`] = Math.max(...straps.flatMap(pointsOf).map(depth))
    }
    play(40)
    look('held')
    const neck = nodes.get('neck')!.getWorldPosition(new THREE.Vector3())
    const ahead = new THREE.Vector3(...gunner.shield!.placed!.offset.toArray()).applyMatrix4(gunner.avatar.root.matrixWorld).sub(neck).setY(0).normalize()
    expect(Math.min(...pointsOf(onBody).map((point) => point.sub(neck).dot(ahead))), 'behind the neck').toBeLessThan(-0.035)
    for (const next of [0.6, -0.6, 0]) {
      pitch = next
      play(30)
      look(`pitch ${next}`)
    }
    for (let i = 0; i < 90; i++) {
      gunner.freeHand()
      play(1)
      if (i % 15 === 14) look(`hung ${i}`)
    }
    for (let i = 0; i < 100; i++) {
      gunner.freeHand()
      play(1, true)
    }
    look('kneeling, hung')
    play(120, true)
    look('kneeling, held')
    const bad = Object.entries(deepest).filter(([, deep]) => deep > INTO_SKIN).map(([state, deep]) => `${state} ${(deep * 1000).toFixed(0)} mm`)
    expect(bad).toEqual([])
    gunner.dispose()
  })
})
