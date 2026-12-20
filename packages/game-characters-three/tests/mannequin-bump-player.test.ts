import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { wayInFrame } from '../src/test-area/mannequin-shove'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The player bumped (owner, 2026-12-20: "em terceira o boneco não mexe o ombro quando esbarra e girando o boneco [...] e quando correndo pior ainda, que aí pode cair; e quando tromba de costas ele
 * abre o braço"): the player's body plays the walkers' own jolt (`pure.staggerOf` of the cause `bump`: the chest turned, the shoulder of the contact back), the camera over the shoulder does not move
 * with it (the first-person view still snaps), running past the threshold it falls (the shove's fall), and a bump from behind stumbles it forward with the hands by the body.
 */

const open = () => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      shoved: (shove) => room.shovePlayer(shove),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number, each?: (frame: number) => boolean | void): number => {
    for (let i = 0; i < count; i++) {
      room.update(1 / 60)
      if (each?.(i)) return i + 1
    }
    return count
  }
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const joint = (id: string): readonly [number, number, number] => {
    const me = avatar()
    const i = me.skeleton.index.get(id)!
    const p = me.drawn.position
    return [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!]
  }
  /** The turn of the shoulder line about the vertical in the body's frame (degrees). */
  const shoulderYaw = (): number => {
    const l = joint('shoulderL')
    const r = joint('shoulderR')
    return (Math.atan2(l[2] - r[2], l[0] - r[0]) * 180) / Math.PI
  }
  /** A world way (x, z) that is `frame` in the player's body frame (x its left, z its front: `wayInFrame` turned back). */
  const worldOf = (frame: readonly [number, number]): readonly [number, number] => {
    const yaw = avatar().root.rotation.y
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const way: readonly [number, number] = [frame[0] * c + frame[1] * s, -frame[0] * s + frame[1] * c]
    const back = wayInFrame(way, yaw)
    expect(Math.hypot(back[0] - frame[0], back[1] - frame[1])).toBeLessThan(1e-9)
    return way
  }
  return { room, play, frames, settle, avatar, joint, shoulderYaw, worldOf }
}

const entered = async (mode: 'first' | 'third') => {
  const opened = open()
  opened.play.enter()
  await opened.settle()
  opened.room.setCameraMode(mode)
  opened.room.look([0, 1.6, 6], [0, 1.6, 0])
  opened.frames(30)
  return opened
}

describe('the player bumped', () => {
  for (const mode of ['third', 'first'] as const) {
    it(`turns the player's chest over 20 degrees in a side bump (${mode} person); the camera ${mode === 'third' ? 'does not move' : 'snaps'}`, async () => {
      const { room, play, frames, shoulderYaw, worldOf } = await entered(mode)
      const rest = shoulderYaw()
      const view = room.camera.quaternion.clone()
      // a walker brushing the player's right shoulder: thrown to its left and a little back, the trunk turned
      const kind = play.pushPlayer({ away: worldOf([0.9, -0.4]), energy: 0.12, cause: 'bump', spin: -0.45, balance: { base: 'standing', tiredness: 0 }, give: 1 })
      expect(kind).toBe('twist')
      expect(play.playerJolt).not.toBeNull()
      let most = 0
      let viewTurn = 0
      frames(60, () => {
        most = Math.max(most, Math.abs(shoulderYaw() - rest))
        viewTurn = Math.max(viewTurn, (room.camera.quaternion.angleTo(view) * 180) / Math.PI)
      })
      console.log(`bump-player: ${mode} person, the shoulders turned up to ${most.toFixed(1)} degrees, the camera ${viewTurn.toFixed(3)} degrees`)
      expect(most).toBeGreaterThan(20)
      if (mode === 'third') expect(viewTurn).toBeLessThan(0.01)
      else expect(viewTurn).toBeGreaterThan(3)
      frames(60)
      expect(play.playerJolt).toBeNull()
      expect(Math.abs(shoulderYaw() - rest)).toBeLessThan(3)
    }, 300000)
  }

  it('running into a walker past the threshold puts the player down (the shove\'s fall); walking into the same one does not', async () => {
    const { play, frames, avatar } = await entered('third')
    const yaw = Math.PI
    const towards = (speed: number): pure.Bump =>
      pure.bumpOf(
        { place: [0, 0], velocity: [Math.sin(yaw) * speed, Math.cos(yaw) * speed], yaw, mass: avatar().skeleton.measures.mass },
        { place: [0.1, -0.5], velocity: [0, 1.4], yaw: 0, mass: 75 },
      )
    const pushOf = (bump: pure.Bump) => {
      const r = bump.a
      const length = Math.hypot(r.kick[0], r.kick[1])
      return { away: [r.kick[0] / length, r.kick[1] / length] as const, energy: r.request.energy, cause: 'bump' as const, spin: r.request.spin, balance: r.request.balance, give: r.request.give }
    }
    const walking = pushOf(towards(1.4))
    expect(play.pushPlayer(walking)).not.toBe('fall')
    frames(150)
    const running = towards(4.5)
    expect(running.a.request.balance.base).toBe('one-leg')
    expect(play.pushPlayer(pushOf(running))).toBe('fall')
    let down = false
    frames(240, () => (down = play.playerDown !== null))
    console.log(`bump-player: running at 4.5 m/s into a walker: ${running.a.outcome.kind} (ratio ${running.a.outcome.ratio.toFixed(2)}), the walker ${running.b.outcome.kind}; the player down: ${down}`)
    expect(down).toBe(true)
  }, 300000)

  it('a bump from behind stumbles the player forward with the hands under the shoulders, by the body and not behind it: the arms never open', async () => {
    const { play, frames, joint, worldOf } = await entered('third')
    const kind = play.pushPlayer({ away: worldOf([0.1, 1]), energy: 0.15, cause: 'bump', spin: 0.3, balance: { base: 'turned', tiredness: 0 }, give: 1 })
    expect(kind).toBe('stagger')
    let worstOut = 0
    let worstUp = -Infinity
    let worstBack = -Infinity
    let stumbled = 0
    frames(150, () => {
      if (!play.playerStumble) return
      stumbled++
      for (const side of ['L', 'R']) {
        const wrist = joint(`wrist${side}`)
        const shoulder = joint(`shoulder${side}`)
        worstOut = Math.max(worstOut, Math.abs(wrist[0] - joint(`hip${side}`)[0]))
        worstUp = Math.max(worstUp, wrist[1] - shoulder[1])
        worstBack = Math.max(worstBack, shoulder[2] - wrist[2])
      }
    })
    console.log(`bump-player: from behind, ${stumbled} frames stumbling: the wrists at most ${(worstOut * 100).toFixed(1)} cm out from the hip, ${(worstUp * 100).toFixed(1)} cm from the shoulder's height, ${(worstBack * 100).toFixed(1)} cm behind the shoulder`)
    expect(stumbled).toBeGreaterThan(20)
    expect(worstOut).toBeLessThanOrEqual(0.25)
    expect(worstUp).toBeLessThan(-0.2)
    expect(worstBack).toBeLessThan(0.05)
  }, 300000)
})
