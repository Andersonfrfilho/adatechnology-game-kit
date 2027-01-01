import { MANNEQUIN_RANGE_ID, createMannequinRangeModule, registerBodyMaterial } from '@adatechnology/game-characters-three/testing'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import { createArsenal, LONG_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createWeaponsTestModule } from '../src'
import { createBodyGuns } from '../src/fx/body-guns'
import { roomPhysics } from './support/room-physics'

// Owner, 2026-12-27: racking the 12 gauge (F) threw a shell only the first time, not after a reload. The sequence through the room, the rule and the mannequin's hands.

/** Frames looked at after an F: the stroke by hand (1.25 s) and a little more. Every one is a whole frame of the room, some 15 ms: the test is 30 s of play. */
const STROKE = 80

describe('the pump of the 12 gauge worked by hand in the range room', () => {
  it.each(Object.keys(LONG_GUNS))('%s: throws one round at every F, empties, and throws again after a reload', { timeout: 240_000 }, (weapon) => {
    const dom = document.createElement('canvas')
    const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
    const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
    const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false, arsenal })
    registerBodyMaterial(room.world as unknown as Parameters<typeof registerBodyMaterial>[0])
    const guns = createBodyGuns()
    expect(room.loadModule(createWeaponsTestModule({ locale: 'pt-BR', arsenal, bodyGuns: guns })).problems).toEqual([])
    const roomBody = room.avatar
    const range = createMannequinRangeModule({
      THREE,
      locale: 'pt-BR',
      register: (body: Parameters<typeof room.world.register>[0]) => {
        room.world.register(body)
        return () => room.world.remove(body.id)
      },
      player: {
        guns,
        wear: (avatar: unknown) => room.setAvatar((avatar ?? roomBody) as RoomAvatar | null),
        take: (id: string, keepOff = false) => room.setTool(id, { keepOff }),
      },
    } as unknown as Parameters<typeof createMannequinRangeModule>[0])
    expect(room.loadModule(range).problems).toEqual([])
    room.openArea(MANNEQUIN_RANGE_ID)
    room.setTool(weapon)
    const run = (seconds: number): void => {
      for (let elapsed = 0; elapsed < seconds; elapsed += 1 / 60) room.update(1 / 60)
    }
    const press = (code: string): void => {
      for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }))
    }
    /** The whole round the port throws (`createThrownRound`: added to the gun right after the one seen in the chamber). */
    const thrownRound = (): THREE.Object3D => {
      const chambered = room.scene.getObjectByName('player-mannequin')!.getObjectByName('chambered-round')!
      return chambered.parent!.children[chambered.parent!.children.indexOf(chambered) + 1]!
    }
    /** One F: the rounds left by the rule, and whether a round was seen to fall out of the gun. */
    const rack = (): { ammo: number; thrown: boolean } => {
      press('KeyF')
      let low = Infinity, high = -Infinity
      for (let frame = 0; frame < STROKE; frame++) {
        room.update(1 / 60)
        const { y } = thrownRound().getWorldPosition(new THREE.Vector3())
        low = Math.min(low, y)
        high = Math.max(high, y)
      }
      return { ammo: room.tool.ammo, thrown: high - low > 0.5 }
    }
    run(1.5)
    const full = room.tool.ammo
    for (let left = full - 1; left >= 0; left--) expect(rack()).toEqual({ ammo: left, thrown: true })
    expect(rack()).toEqual({ ammo: 0, thrown: false })
    press('KeyR')
    run(0.5)
    // to the end of the reload and the hands back, not a fixed 9 s
    for (let left = 9 * 60; room.tool.reloading && left > 0; left--) room.update(1 / 60)
    run(1)
    expect(room.tool.reloading).toBe(false)
    const again = room.tool.ammo
    expect(again).toBeGreaterThan(0)
    expect(rack()).toEqual({ ammo: again - 1, thrown: true })
    expect(rack()).toEqual({ ammo: again - 2, thrown: true })
    // a tube loaded with its stroke still owed (a gun taken back from a snapshot mid reload): the first F only chambers
    ;(room.tool as unknown as { _unchambered: boolean })._unchambered = true
    const owed = room.tool.ammo
    expect(rack()).toEqual({ ammo: owed, thrown: false })
    expect(rack()).toEqual({ ammo: owed - 1, thrown: true })
    room.dispose()
  })
})
