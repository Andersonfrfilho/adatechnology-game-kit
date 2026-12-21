import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

// Owner's print (2026-12-21, mannequin area, the body as the player): looking down the trunk bows forward (good) but the arms, hung from the trunk, went back with it,
// straight along its axis and behind the shoulders (a trunk bowed 30 degrees carried the wrist 0.28 m behind the shoulder). The arms must go on hanging.
const DT = 1 / 60
const DEG = Math.PI / 180
/** How much more a shoulder may turn from one frame to the next (degrees) on the way in or out of a flight looking down than looking level. */
const STEP_EXTRA = 3
const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const open = async () => {
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
    },
  })
  room.loadModule(module as never)
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  play.enter()
  for (let i = 0; i < 40; i++) room.update(DT)
  const ready = play.ready()
  room.update(DT)
  await ready
  return play.avatar!
}

describe('the arms keep hanging while the view looks down', () => {
  it('does not carry the wrists back of the shoulders, standing or walking, nor forward looking up', async () => {
    const avatar = await open()
    const node = (id: string): THREE.Object3D => avatar.mannequin.nodes.get(id)!
    const inRoot = new THREE.Matrix4()
    const at = (id: string): THREE.Vector3 => node(id).getWorldPosition(new THREE.Vector3()).applyMatrix4(inRoot)
    let thigh = Infinity // the nearest the wrist came to the thigh bone in the last sampling, metres
    /** Forward (+z of the body) of each wrist over its shoulder, metres, the most backward and the most forward of the frames sampled. */
    const wristsOverShoulders = (state: { speed: number; crouch?: boolean }, pitch: number, frames: number): { back: number; front: number } => {
      let back = Infinity
      let front = -Infinity
      thigh = Infinity
      for (let i = 0; i < frames; i++) {
        avatar.update(DT, { ...state, running: false, crouch: false, down: false, ...state, pitch })
        avatar.root.updateWorldMatrix(true, true)
        inRoot.copy(avatar.root.matrixWorld).invert()
        for (const side of ['L', 'R']) {
          const z = at(`wrist${side}`).z - at(`shoulder${side}`).z
          back = Math.min(back, z)
          front = Math.max(front, z)
          // a hand on the thigh is not hanging: the wrist stays off the bone from the hip to the knee
          const hip = at(`hip${side}`)
          const along = at(`knee${side}`).sub(hip)
          const wrist = at(`wrist${side}`).sub(hip)
          const near = hip.add(along.clone().multiplyScalar(Math.max(0, Math.min(1, wrist.dot(along) / along.lengthSq()))))
          thigh = Math.min(thigh, near.distanceTo(at(`wrist${side}`)))
        }
      }
      return { back, front }
    }
    const limits = avatar.pitchRange()
    for (const state of [{ speed: 0 }, { speed: 1.6 }, { speed: 0, crouch: true }]) {
      wristsOverShoulders(state, 0, 90)
      const level = wristsOverShoulders(state, 0, 70)
      const rows: string[] = [`level back ${level.back.toFixed(3)} front ${level.front.toFixed(3)}`]
      for (const pitch of [-0.8, -1.2, -limits.down]) {
        wristsOverShoulders(state, pitch, 90)
        const low = wristsOverShoulders(state, pitch, 70)
        rows.push(`pitch ${pitch.toFixed(2)} back ${low.back.toFixed(3)} front ${low.front.toFixed(3)}`)
        // no further back than level (the gait's own swing aside), nor stiff along the bowed trunk: the 30 degree bow put the wrist 0.28 m back
        expect(low.back).toBeGreaterThan(level.back - 0.06)
        if (state.crouch) expect(thigh).toBeGreaterThan(0.04)
      }
      wristsOverShoulders(state, limits.up, 90)
      const up = wristsOverShoulders(state, limits.up, 70)
      rows.push(`up ${limits.up.toFixed(2)} back ${up.back.toFixed(3)} front ${up.front.toFixed(3)}`)
      expect(up.front).toBeLessThan(level.front + 0.06)
      expect(up.back).toBeGreaterThan(level.back - 0.06)
      console.log(`speed ${state.speed}${state.crouch ? ' crouched' : ''}: ${rows.join(' | ')}`)
    }
  }, 600000)

  it('does not snap the shoulders when the body lands from a jump looking down', async () => {
    const avatar = await open()
    const shoulder = avatar.mannequin.nodes.get('shoulderR')!
    const quarter = new THREE.Quaternion()
    const before = new THREE.Quaternion()
    /** The shoulder's turn from one frame to the next across a flight and its landing at `pitch`, the most of it, degrees. */
    const stepAt = (pitch: number): number => {
      const state = { speed: 0, running: false, crouch: false, down: false, pitch }
      for (let i = 0; i < 90; i++) avatar.update(DT, state)
      let step = 0
      for (let i = 0; i < 330; i++) {
        before.copy(shoulder.quaternion)
        avatar.update(DT, { ...state, airborne: i >= 10 && i < 60, down: i >= 150 && i < 200 })
        quarter.copy(shoulder.quaternion)
        if (i > 0) step = Math.max(step, before.angleTo(quarter) / DEG)
      }
      return step
    }
    // the flight's and the fall's own clips turn the shoulder too: looking down adds no more than a few degrees to their step (measured before the weight was eased: 11.27 against 11.09 level, the cross-fade already softens it; the easing keeps it so)
    const level = stepAt(0)
    const down = stepAt(-1.3)
    console.log(`jump: the shoulder turns ${level.toFixed(2)} degrees a frame at the most looking level, ${down.toFixed(2)} looking down`)
    expect(down).toBeLessThan(level + STEP_EXTRA)
  }, 600000)
})
