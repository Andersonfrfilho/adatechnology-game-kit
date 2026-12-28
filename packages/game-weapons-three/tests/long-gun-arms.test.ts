import { createMannequinGunner } from '@adatechnology/game-characters-three/testing'
import type { GunnerGun } from '@adatechnology/game-characters-three/testing'
import { LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { createBodyGuns } from '../src/fx/body-guns'

vi.setConfig({ testTimeout: 240_000 })

// Onda 14, item D2: racking with a loaded vest on, the support arm had no way to the fore-end but through the row of shells. It went over to another posture in one frame (122 to 176 mm at the elbow) or left the hand behind.
const FRAME = 1 / 60
const GUNS = Object.keys(LONG_GUNS)
/** The farthest an elbow goes in a frame, metres from its shoulder: the quickest of the moves goes half that a frame on the way, with nothing worn too. */
const ELBOW_STEP = 0.065
/** How far the support wrist gets from where it closed on the fore-end for the stroke, metres. */
const OFF_FOREND = 0.009

const WORN = [['male', false, 'R'], ['male', true, 'R'], ['male', true, 'L'], ['female', false, 'L'], ['female', true, 'R']] as const
const CASES = GUNS.flatMap((weapon) => WORN.map(([sex, vest, side]) => ({ weapon, sex, vest, side })))

describe('the arms of a person who works a long gun', () => {
  it.each(CASES)('$weapon, $sex, vest $vest, gun on the $side: the elbows go on from frame to frame and the hand stays on the fore-end', ({ weapon, sex, vest, side }) => {
    const guns = createBodyGuns()
    const gunner = createMannequinGunner({
      THREE,
      guns: { create: (request) => guns.create(request as Parameters<typeof guns.create>[0]) as unknown as GunnerGun, show: () => undefined, finishesOf: guns.finishesOf, aim: () => 0, handguns: guns.handguns },
      player: () => ({ pitch: 0, yaw: 0, cameraMode: 'third', running: false, speed: 0, position: [0, 0, 0] }) as never,
      camera: new THREE.PerspectiveCamera(),
      side,
      settings: { sex, holster: vest ? 'chest' : 'waist', thirdHolster: 'thigh', pouch: vest ? 'chest' : 'waist', vest, supportGrip: 'wrap', finishes: {} },
      solve: (_kind, _input, here, _wanted, apply, settled) => {
        apply(here())
        settled()
      },
    })
    gunner.carry({ main: { weapon, inHand: true } })
    const { root } = gunner.avatar
    const at = (name: string): THREE.Vector3 => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
    const elbow = (arm: string): THREE.Vector3 => at(`elbow${arm}`).sub(at(`shoulder${arm}`))
    const support = side === 'R' ? 'L' : 'R'
    /** The support wrist in the frame of the fore-end. */
    const held = (): THREE.Vector3 => (gunner.gun!.tool as unknown as { parts: Record<string, THREE.Object3D> }).parts.pump!.worldToLocal(at(`wrist${support}`))
    const jumps: string[] = [], left: string[] = []
    const play = (frames: number, what: string, stroke?: readonly [from: number, to: number]): void => {
      let grip: THREE.Vector3 | null = null
      const last = { R: elbow('R'), L: elbow('L') }
      for (let i = 0; i < frames; i++) {
        gunner.update(FRAME, false)
        root.rotation.y = Math.PI
        gunner.avatar.update(FRAME, { speed: 0, running: false, crouch: false, down: false, pitch: 0 })
        root.updateMatrixWorld(true)
        for (const arm of ['R', 'L'] as const) {
          const now = elbow(arm), step = now.distanceTo(last[arm])
          if (what && step > ELBOW_STEP) jumps.push(`${what}, frame ${i}: elbow ${arm} ${(step * 1000).toFixed(0)} mm`)
          last[arm] = now
        }
        if (!stroke || i < stroke[0] || i > stroke[1]) continue
        grip ??= held()
        const off = held().distanceTo(grip)
        if (off > OFF_FOREND) left.push(`${what}, frame ${i}: ${(off * 1000).toFixed(1)} mm`)
      }
    }
    play(130, '')
    gunner.act('rack')
    play(100, 'racking', [15, 50])
    gunner.act('check')
    play(170, 'looking into the chamber', [30, 128])
    gunner.act('reload')
    play(90, 'loading')
    gunner.loaded('round')
    play(40, 'loading')
    gunner.loaded('done')
    play(60, 'back from loading')
    // looked over and racked at once: the support arm is back as it held the fore-end before, not in the posture the turned gun left it in (85 to 96 mm at the elbow, the hand 26 mm off in the stroke)
    if (vest) {
      gunner.act('inspect')
      play(220, 'looking it over')
      gunner.act('rack')
      play(100, 'racking after looking it over', [15, 50])
    }
    gunner.dispose()
    expect(jumps).toEqual([])
    expect(left).toEqual([])
  })
})
