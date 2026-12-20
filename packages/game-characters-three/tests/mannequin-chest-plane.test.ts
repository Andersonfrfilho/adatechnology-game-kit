import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The arms of the player's own blows with the other body beside or behind it (owner, 2026-12-20: running and shoving with an NPC at its side, the hand chased it and crossed back over the player's own
 * chest): the other body at 60, 90, 135 and 180 degrees of where the player faces, the shove and the jab thrown, the wrist and the knuckles of both hands stay `STRIKE_AHEAD` ahead of the plane of
 * the shoulders every frame, and from 60 degrees on the trunk turns toward the body a little before the blow.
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
      struck: (hit) => room.strikePlayer(hit),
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
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const standAt = (id: string, at: number, height = 1.2): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, height, body.z])
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const forwardY = (): number => new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion).y
  const guard = (on: boolean): void => {
    if (on) dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    else window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  }
  const shownAngle = (id: string, joint: string, axis: string): number => {
    const state = play.npcOf(id)!
    return play.shownPoseOf(id)![pure.poseSlot(state.skeleton, joint, axis)]!
  }
  /** The height of body `id`'s pelvis as drawn (metres). */
  const pelvisOf = (id: string): number => {
    const mannequin = room.scene.getObjectByName(`play-${id}`)
    const pelvis = mannequin?.getObjectByName('pelvis')
    return pelvis ? pelvis.getWorldPosition(new THREE.Vector3()).y : NaN
  }
  return { room, dom, play, frames, settle, bodyOf, standAt, avatar, guard, shownAngle, pelvisOf, forwardY }
}

const BEARINGS = [60, 90, 135, 180, -90] as const
const DEG = 180 / Math.PI

describe('the arms of the player\'s blows with the other body at its side or behind', () => {
  it.each(['shove', 'jab'] as const)('a %s aimed at a point 60, 90, 135, 180 and -90 degrees off the front: the hand of the blow stays ahead of the chest, within the cone, and the chest turns toward it (the thoracic twist)', async (blow) => {
    const { play, frames, settle, avatar } = open()
    play.enter()
    await settle()
    frames(30)
    const me = avatar()
    const skeleton = me.skeleton
    const posed = me.drawn
    const lEnd = skeleton.index.get('shoulderL')! * 3
    const rEnd = skeleton.index.get('shoulderR')! * 3
    // the blow is aimed at a point `aimAt` degrees to the player's left of where its body faces (the player's own targets are picked within 35 degrees of the view, so this is how a body running one way
    // and looking another has one at its side): 0.7 m out at the chest's height, every frame of the blow
    let aimAt = 0
    let aimed = true
    me.aimStrikes(() => {
      if (!aimed) return null
      return (out) => {
        const yaw = me.root.rotation.y
        const lx = 0.7 * Math.sin(aimAt / DEG)
        const lz = 0.7 * Math.cos(aimAt / DEG)
        out[0] = me.root.position.x + lx * Math.cos(yaw) + lz * Math.sin(yaw)
        out[1] = me.root.position.y + 1.3
        out[2] = me.root.position.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)
        return true
      }
    })
    type Run = { worst: number; reached: number; fist: number; fronts: number[]; hands: string }
    /** One blow thrown, 90 frames read: the hand of the blow only (the other stays in the guard and would hide a hand that crossed back; the shove's palms both), the thoracic twist of every frame. */
    const throwBlow = (): Run => {
      frames(150)
      const hands = new Set<'L' | 'R'>(blow === 'shove' ? ['L', 'R'] : [])
      const run: Run = { worst: Infinity, reached: 0, fist: 0, fronts: [], hands: '' }
      const read = (): void => {
        const p = posed.position
        const lx = p[lEnd]! - p[rEnd]!
        const lz = p[lEnd + 2]! - p[rEnd + 2]!
        const length = Math.hypot(lx, lz)
        // the chest's front bearing (degrees, left positive): the shoulders' line turned a quarter
        const front = Math.atan2(-lz, lx) * DEG
        const thrown = me.fight.state === 'strike' && me.fight.strike !== null ? me.fight.fistOf(me.fight.strike) : null
        if (thrown) hands.add(thrown.hand)
        run.fronts.push(front)
        for (const side of hands) {
          const shoulder = skeleton.index.get(`shoulder${side}`)! * 3
          for (const joint of [`wrist${side}`, `middleMCP${side}`]) {
            const k = skeleton.index.get(joint)! * 3
            run.worst = Math.min(run.worst, (p[k]! - p[shoulder]!) * (-lz / length) + (p[k + 2]! - p[shoulder + 2]!) * (lx / length))
          }
          const k = skeleton.index.get(`middleMCP${side}`)! * 3
          const rel = (Math.atan2(p[k]! - p[shoulder]!, p[k + 2]! - p[shoulder + 2]!) * DEG - front) * Math.sign(aimAt)
          if (rel > run.reached) {
            run.reached = rel
            run.fist = Math.atan2(p[k]!, p[k + 2]!) * DEG
          }
        }
      }
      if (blow === 'shove') expect(play.shove({ impulse: 1 })).toBe(true)
      else expect(play.act('jab')).toBe(true)
      frames(90, read)
      run.hands = [...hands].join('')
      return run
    }
    aimed = false
    throwBlow()
    for (const bearing of BEARINGS) {
      aimAt = bearing
      aimed = false
      const clip = throwBlow()
      aimed = true
      const run = throwBlow()
      // how far the chest (the shoulders' line) turned toward the aim beyond what the clip turns it (degrees, signed by the aim's side), at its most
      // (an aim straight behind has no side: the turn is counted either way)
      const turned = Math.max(...run.fronts.map((value, frame) => (value - (clip.fronts[frame] ?? value)) * (Math.abs(bearing) === 180 ? Math.sign(value - (clip.fronts[frame] ?? value)) : Math.sign(bearing))))
      console.log(`chest: ${blow} aimed ${bearing} degrees: hands ${run.hands} ${(run.worst * 100).toFixed(1)} cm ahead at the least, knuckles ${run.fist.toFixed(1)} degrees off the body's front (${run.reached.toFixed(1)} round the chest), the chest ${turned.toFixed(1)} past the clip's`)
      expect(run.worst).toBeGreaterThan(pure.STRIKE_AHEAD - 0.01)
      // follows the aim up to 90 degrees: on its side, no farther than 10 degrees past it
      if (Math.abs(bearing) <= 90) {
        expect(Math.sign(run.fist)).toBe(Math.sign(bearing))
        expect(Math.abs(run.fist)).toBeGreaterThan(Math.min(Math.abs(bearing), 55))
        expect(Math.abs(run.fist)).toBeLessThan(Math.abs(bearing) + 10)
      }
      // past the cone round the chest's front the trunk turns toward the aim a little before the arm goes
      if (Math.abs(bearing) > pure.STRIKE_AIM_CONE) expect(turned).toBeGreaterThan(1)
    }
  }, 600000)
})
