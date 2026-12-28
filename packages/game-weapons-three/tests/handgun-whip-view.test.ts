import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun, GunnerShields } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { createBodyShields } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'

// The owner: the camera never shakes at the player's own blows. The blow with the butt and the one with the shield lean the trunk, and the view of the first person went with it in jolts.
const FRAME = 1 / 60

vi.setConfig({ testTimeout: 120_000 })

const scene = (shield: string) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera()
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld(true)
  const shields = createBodyShields(() => ({ root: new THREE.Group(), remove: () => undefined }) as never)
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0 },
    shields: shields as unknown as GunnerShields,
    player: () => ({ pitch: 0, yaw: Math.PI, cameraMode: 'first', running: false, speed: 0, position: [0, 0, 0] }) as never,
    camera: new THREE.PerspectiveCamera(),
    side: 'R',
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, shield },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold('glock_17')
  const { avatar } = gunner
  avatar.setView('first', camera)
  const step = (): void => {
    gunner.update(FRAME, false)
    avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
    avatar.root.updateMatrixWorld(true)
  }
  for (let i = 0; i < 90; i++) step()
  return { gunner, avatar, step }
}

/** The view and the head's eyes over `frames` frames: the farthest each went from where it started and the most it went in one frame, metres. */
const record = ({ avatar, step }: ReturnType<typeof scene>, frames: number) => {
  const read = () => [avatar.viewEye(), avatar.eye()] as const
  const from = read()
  let last = from
  const far = [0, 0], most = [0, 0]
  let off = 0
  for (let i = 0; i < frames; i++) {
    step()
    const now = read()
    for (const k of [0, 1]) {
      far[k] = Math.max(far[k]!, now[k]!.distanceTo(from[k]!))
      most[k] = Math.max(most[k]!, now[k]!.distanceTo(last[k]!))
    }
    off = Math.max(off, now[0].distanceTo(now[1]))
    last = now
  }
  return { view: far[0]!, head: far[1]!, viewStep: most[0]!, headStep: most[1]!, off }
}

it.each([['the butt', '', 0.008], ['the shield', 'ballistic_shield', 0.018]] as const)('a blow with %s: the view goes with the head, held just off it', (name, shield, held) => {
  const at = scene(shield)
  expect(shield ? at.gunner.bash() : at.gunner.whip(null)).toBe(true)
  const seen = record(at, 75)
  console.log(`view in a blow with ${name}: view ${(seen.view * 100).toFixed(1)} cm (${(seen.viewStep * 100).toFixed(1)} a frame), head ${(seen.head * 100).toFixed(1)} cm (${(seen.headStep * 100).toFixed(1)} a frame), off ${(seen.off * 100).toFixed(1)} cm`)
  // (held 2.5 cm from the head at most: without the hold the view is the head's, 0 off it)
  expect(seen.off).toBeGreaterThan(held)
  expect(seen.off).toBeLessThan(0.03)
  expect(seen.viewStep).toBeLessThanOrEqual(seen.headStep)
  at.gunner.dispose()
})
