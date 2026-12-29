import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'
import { REVOLVER_ENDS } from './support/revolvers'

// The empty pistol reloaded at a run was not racked: the run sent the support hand back to swinging in the middle of the work.
const FRAME = 1 / 60
/** Metres a second, over the speed a pistol leaves the aim from. */
const RUN = 4
/** The support hand is where it is on the gun standing still, metres. */
const OFF = 0.035
/** Nearer than this to the gun the wrist has it, metres. */
const NEAR = 0.2
/**
 * The most the support wrist goes in a frame round the body, metres, pressed at one phase of the run (at another it went 0.138). The elbow is not held to it: coming from the swing to the pouch it still snaps
 * (0.21 in the first person, 0.05 at the same reload standing), the arm's swivel search having no limit of speed. Both are open.
 */
const JUMP = 0.12

const scene = (weapon: string, mode: 'first' | 'third', emptied: boolean) => {
  const guns = createBodyGuns()
  const camera = new THREE.PerspectiveCamera(72, 4 / 3, 0.01, 50)
  const eyes = new THREE.Vector3()
  const view = { speed: 0 }
  const gunner = createMannequinGunner({
    THREE,
    guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, handguns: guns.handguns, aim: () => 0 },
    player: () => ({ yaw: 0, pitch: 0, cameraMode: mode, running: view.speed > 0, speed: view.speed, position: gunner.avatar.root.position.toArray() }) as never,
    camera,
    side: 'R',
    settings: { sex: 'male', holster: 'waist', pouch: 'waist', vest: false, supportGrip: 'wrap', finishes: {}, oneHanded: false },
    solve: (_kind, _input, here, _wanted, apply, settled) => {
      apply(here())
      settled()
    },
  })
  gunner.hold(weapon, emptied)
  // a slide on safe is not racked
  if (!emptied) gunner.levers({ safe: false, burst: false }, false, true)
  const { root } = gunner.avatar
  const step = (): void => {
    root.rotation.y = Math.PI
    root.position.z -= view.speed * FRAME
    gunner.avatar.update(FRAME, { speed: view.speed, running: view.speed > 0, crouch: false, down: false, pitch: 0 })
    root.updateMatrixWorld(true)
    camera.position.copy(gunner.avatar.eye(eyes))
    gunner.update(FRAME, false)
    camera.updateMatrixWorld(true)
  }
  const play = (frames: number): void => {
    for (let i = 0; i < frames; i++) step()
  }
  const at = (id: string): THREE.Vector3 => gunner.avatar.mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3())
  /** The work to its end: the support wrist on the gun and round the body, frame by frame. */
  const work = (action: 'reload_empty' | 'rack' | 'check') => {
    expect(gunner.act(action)).toBe(true)
    const onGun: THREE.Vector3[] = []
    let jump = 0, last: THREE.Vector3 | null = null
    for (let i = 0; i < 400 && gunner.gun!.tool.action !== null; i++) {
      step()
      expect(gunner.gun!.tool.action === null || !gunner.gun!.tool.alone).toBe(true)
      onGun.push(gunner.gun!.tool.model.worldToLocal(at('wristL')))
      const now = root.worldToLocal(at('wristL'))
      if (last) jump = Math.max(jump, now.distanceTo(last))
      last = now
    }
    expect(gunner.gun!.tool.action).toBeNull()
    return { onGun, jump }
  }
  return { gunner, view, play, work }
}

vi.setConfig({ testTimeout: 240_000 })
afterEach(() => new Promise<void>((done) => setTimeout(done)))

describe('a pistol worked with both hands at a run', () => {
  // the revolvers by their two ends (all six take 13 minutes: run once, all passed)
  // every pistol takes the same path: two empty reloads, the other two works on one of them (each case builds six bodies)
  const CASES = [['glock_17', 'reload_empty'], ['colt_m1911', 'reload_empty'], ['colt_m1911', 'rack'], ['glock_17', 'check'], ...REVOLVER_ENDS.map((id) => [id, 'reload_empty'] as const)] as const
  it.each(CASES)('%s, %s: the support hand stays on the gun to the end', async (weapon, action) => {
    for (const [mode, asked] of [['third', 'started standing'], ['third', 'running'], ['first', 'running']] as const) {
      // six bodies of synchronous frames starve the runner of its worker's messages: it breathes between them
      await new Promise<void>((done) => setTimeout(done))
      const still = scene(weapon, mode, action === 'reload_empty')
      still.play(60)
      const want = still.work(action)
      const run = scene(weapon, mode, action === 'reload_empty')
      run.play(60)
      if (asked === 'running') {
        run.view.speed = RUN
        run.play(60)
        expect(run.gunner.gun!.tool.alone).toBe(true)
      }
      if (asked === 'started standing') run.view.speed = RUN
      const got = run.work(action)
      expect(got.onGun.length).toBe(want.onGun.length)
      // the hand on its way from the swing has the first third of the work; then wherever it is on the gun standing, it is there at a run
      const onIt = want.onGun.flatMap((point, i) => (i >= want.onGun.length / 3 && point.length() < NEAR ? [i] : []))
      expect(onIt.length).toBeGreaterThan(10)
      expect(Math.max(...onIt.map((i) => got.onGun[i]!.distanceTo(want.onGun[i]!)))).toBeLessThan(OFF)
      expect(got.jump).toBeLessThan(JUMP)
      // back to swinging once it is done
      run.play(60)
      expect(run.gunner.gun!.tool.alone).toBe(true)
      run.gunner.dispose()
      still.gunner.dispose()
    }
  })
})
