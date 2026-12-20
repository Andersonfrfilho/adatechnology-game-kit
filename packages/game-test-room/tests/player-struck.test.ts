import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { RoomAvatar, RoomBodyHit } from '../src'
import { BLOW_JOLT, blowJoltOf } from '../src/player'
import { makeRoom, stubRenderer } from './helpers'

/**
 * A blow on the player (owner, 2026-12-19: "eu não vi o NPC me dando murro também"): a module's body that strikes the player tells the room (`strikePlayer`), and the player feels it: the view
 * jolts in the first person and comes back, the body plays its hit reaction (`RoomAvatar.hitBy`), it is counted and logged. The right button with bare hands raises the body's guard
 * (`RoomAvatar.guard`) while held; with something in the hands it still throws.
 */

type Fake = RoomAvatar & { readonly hits: RoomBodyHit[]; readonly guards: boolean[] }
const fakeAvatar = (): Fake => {
  const hits: RoomBodyHit[] = []
  const guards: boolean[] = []
  return {
    root: new THREE.Group(),
    hits,
    guards,
    update: () => undefined,
    hitBy: (hit) => void hits.push(hit),
    guard: (on) => (guards.push(on), true),
  }
}
const frames = (room: ReturnType<typeof makeRoom>, seconds: number, each?: () => void): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    room.update(1 / 60)
    each?.()
  }
}

describe('a blow on the player', () => {
  it('jolts the view by 3 to 6 degrees along the blow and brings it back in about a quarter of a second; the body is told and the blow counted', () => {
    const room = makeRoom()
    const avatar = fakeAvatar()
    room.setAvatar(avatar)
    room.look([0, 1.6, 0], [0, 1.6, -3])
    frames(room, 0.2)
    const view = (): THREE.Quaternion => room.camera.quaternion.clone()
    const before = view()
    expect(room.playerHits.count).toBe(0)
    // a jab straight into the face (the blow goes the way the player looks back: +z), then a full hook across the view to its right
    for (const hit of [{ direction: [0, 0, 1], strength: 0, place: 'face' }, { direction: [1, 0, 0], strength: 1, place: 'jaw' }] as const) {
      room.strikePlayer(hit)
      let most = 0
      let turned = 0
      frames(room, 0.1, () => {
        most = Math.max(most, room.playerHits.jolt)
        turned = Math.max(turned, (view().angleTo(before) * 180) / Math.PI)
      })
      const want = hit.strength === 0 ? BLOW_JOLT.minDeg : BLOW_JOLT.maxDeg
      console.log(`struck: strength ${hit.strength}: the view jolted ${most.toFixed(2)} degrees (the camera turned ${turned.toFixed(2)}), wanted ${want}`)
      expect(most).toBeGreaterThan(want - 0.3)
      expect(most).toBeLessThan(want + 0.01)
      expect(turned).toBeGreaterThan(want - 0.3)
      frames(room, 0.25)
      expect(room.playerHits.jolt).toBeLessThan(0.01)
      expect((view().angleTo(before) * 180) / Math.PI).toBeLessThan(0.01)
    }
    expect(avatar.hits.map((hit) => hit.place)).toEqual(['face', 'jaw'])
    expect(room.playerHits.count).toBe(2)
    expect(room.playerHits.last?.place).toBe('jaw')
    expect(room.log.entries({ type: 'player_struck' })).toHaveLength(2)
  })

  it('a jab into the face throws the head back (the view up); a blow going to the view\'s right turns it right', () => {
    const room = makeRoom()
    room.setAvatar(fakeAvatar())
    room.look([0, 1.6, 0], [0, 1.6, -3])
    frames(room, 0.2)
    const forward = (): THREE.Vector3 => new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion)
    room.strikePlayer({ direction: [0, 0, 1], strength: 1 })
    frames(room, 0.05)
    expect(forward().y).toBeGreaterThan(0.05)
    frames(room, 0.5)
    room.strikePlayer({ direction: [1, 0, 0], strength: 1 })
    frames(room, 0.05)
    expect(forward().x).toBeGreaterThan(0.05)
  })

  it('a blow to the stomach folds the body: the view jolts down (not back up), as far as a blow of its strength snaps it, and comes back', () => {
    // the pure jolt: a straight blow into the face throws the view up; the same blow folding the body takes it down, with no turn or roll
    const straight = blowJoltOf({ direction: [0, 0, 1], strength: 1 }, 0)
    const folded = blowJoltOf({ direction: [0, 0, 1], strength: 1, fold: true }, 0)
    expect(straight.pitch).toBeGreaterThan(0)
    expect(folded.pitch).toBeCloseTo(-(BLOW_JOLT.maxDeg * Math.PI) / 180, 9)
    expect(folded.yaw).toBe(0)
    expect(folded.roll).toBe(0)
    expect(blowJoltOf({ direction: [1, 0, 0], strength: 0, fold: true }, 1.2).pitch).toBeCloseTo(-(BLOW_JOLT.minDeg * Math.PI) / 180, 9)
    // in the room: the view's forward dips below the level, then comes back
    const room = makeRoom()
    const avatar = fakeAvatar()
    room.setAvatar(avatar)
    room.look([0, 1.6, 0], [0, 1.6, -3])
    frames(room, 0.2)
    const forward = (): THREE.Vector3 => new THREE.Vector3(0, 0, -1).applyQuaternion(room.camera.quaternion)
    room.strikePlayer({ direction: [0, -0.2, 0.98], strength: 0.8, place: 'stomach', fold: true })
    let lowest = 0
    frames(room, 0.1, () => void (lowest = Math.min(lowest, forward().y)))
    console.log(`struck: a blow to the stomach dipped the view to ${((Math.asin(lowest) * 180) / Math.PI).toFixed(2)} degrees`)
    expect(lowest).toBeLessThan(-0.05)
    frames(room, 0.3)
    expect(Math.abs(forward().y)).toBeLessThan(0.002)
    expect(avatar.hits[0]).toMatchObject({ place: 'stomach', fold: true })
    expect(room.log.entries({ type: 'player_struck' })[0]?.data).toMatchObject({ place: 'stomach', fold: true })
  })

  it('the right button with bare hands holds the body\'s guard up while held; with a thing in the hand it throws', () => {
    const renderer = stubRenderer()
    const room = makeRoom({ renderer })
    const avatar = fakeAvatar()
    room.setAvatar(avatar)
    room.look([0, 1.6, 0], [0, 1.6, -3])
    frames(room, 0.2)
    expect(room.tool.def.id).toBe('hand')
    const dom = renderer.domElement
    dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    frames(room, 0.2)
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
    expect(avatar.guards).toEqual([true, false])
    expect(room.log.entries({ type: 'grab' })).toHaveLength(0)
    // a cup in the hand: the right button throws it, the guard stays down
    room.spawn('coffee_cup', [0, 0, -1.2], 0)
    room.look([0, 1.0, 0], [0, 0.05, -1.2])
    frames(room, 0.2)
    expect(room.grab()).toBe(true)
    dom.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    frames(room, 0.2)
    window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
    frames(room, 0.2)
    expect(avatar.guards).toEqual([true, false])
    expect(room.log.entries({ type: 'throw' }).length).toBeGreaterThan(0)
  })

  it('a page adds its keys to the help and takes them off', () => {
    const room = makeRoom()
    const off = room.addKeyHelp('1-5: strikes')
    expect(typeof off).toBe('function')
    off()
  })
})
