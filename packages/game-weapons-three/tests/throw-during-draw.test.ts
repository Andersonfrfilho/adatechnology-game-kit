import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import type { Vec3 } from '@adatechnology/game-weapons'
import type { EffectSink, HostTool } from '@adatechnology/game-contracts'

import { createBoxFx } from '../src/box-fx'

// Owner, 2026-12-12: the hand shows nothing while the next throwable of the stack is drawn, so nothing may leave the hand then. The weapons core and the hand model must agree at every
// frame, for every throwable of the catalogue: a throw that the core accepts always finds the model in the hand.

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const DT = 1 / 60
const ORIGIN: Vec3 = [0, 1.5, 0]
const AIM: Vec3 = [0, 0, -1]
const sink: EffectSink = { play: () => 1, stop: () => undefined }

const throwables = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'throwable').map((def) => def.id)

describe('a throw needs the draw to be finished: the core and the hand model agree at every frame', () => {
  it('the catalogue has throwables to test', () => {
    expect(throwables.length).toBeGreaterThan(5)
  })

  it.each(throwables)('%s: every throw the core accepts finds the model in the hand', (id) => {
    const def = arsenal.weapons.get(id)!
    const weapon = arsenal.create(id, { seed: 1 })
    weapon.draw()
    const held = (): HostTool => ({ weapon: id, ammo: weapon.ammo, capacity: weapon.capacity, reloading: false }) as HostTool
    const box = createBoxFx({ THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), arsenal, groundAt: () => 0, tool: held, effects: sink })
    box.handle({ type: 'tool', weapon: id } as never, held())
    const shown = (): boolean => box.heldObject()!.children.find((child) => child.visible !== undefined)!.visible
    const explosive = def.action.kind === 'throwable' && def.action.explosive !== undefined ? arsenal.explosives.get(def.action.explosive) : undefined
    const holdFor = (explosive?.ignition?.seconds ?? 0) + 0.2
    let pulledFor: number | null = null
    let thrown = 0
    const frame = (): void => {
      weapon.update(DT)
      box.update(DT)
    }
    const threw = (uses: number | undefined, what: string, at: number): void => {
      if (!uses) return
      thrown += 1
      expect(shown(), `${id}: ${what} at frame ${at} with the hand empty`).toBe(true)
    }
    for (let at = 0; at < 60 * 12; at++) {
      frame()
      if (pulledFor === null) {
        const pulled = weapon.trigger(ORIGIN, AIM, 0, false)
        if (pulled.status === 'ok') {
          expect(shown(), `${id}: pulled at frame ${at} with the hand empty`).toBe(true)
          threw(pulled.uses.length, 'thrown on the pull', at)
          if (!pulled.uses.length) pulledFor = 0
        }
      } else {
        pulledFor += DT
        if (pulledFor >= holdFor) {
          threw(weapon.release(ORIGIN, AIM)?.uses.length, 'thrown on the release', at)
          pulledFor = null
        }
      }
    }
    expect(thrown, `${id}: the whole stack goes, one at a time`).toBe(Math.min(weapon.capacity, thrown))
    expect(thrown).toBeGreaterThan(0)
    expect(weapon.ammo).toBe(weapon.capacity - thrown)
  })

  it('the trigger answers drawing in the gap after a throw, and the throw works again once the draw is done', () => {
    const weapon = arsenal.create('frag_grenade', { seed: 1 })
    weapon.draw()
    weapon.update(arsenal.rules.draw + 0.01)
    const pulled = weapon.trigger(ORIGIN, AIM, 0, false)
    expect(pulled.status).toBe('ok')
    expect(weapon.release(ORIGIN, AIM)?.uses.length).toBe(1)
    expect(weapon.trigger(ORIGIN, AIM, 0, false).status).toBe('drawing')
    weapon.update(arsenal.rules.draw + 0.01)
    expect(weapon.trigger(ORIGIN, AIM, 0, false).status).toBe('ok')
  })
})
