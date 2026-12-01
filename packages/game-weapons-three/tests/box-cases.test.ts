import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import type { WeaponDef } from '@adatechnology/game-weapons'
import type { HostTool } from '@adatechnology/game-contracts'

import { createBoxFx } from '../src/box-fx'

// A weapon drawn by the generic prop (a game's own archetype with no model of the gallery) throws its spent cases as its action does, read from the rule's fire modes and category,
// never from a list of ids: a revolver and a break action keep them in the chambers until the reload opens them, and then they fall; the rest throw one on every shot.

const arsenal = createArsenal({ seed: 1, rules: { faults: false } })

/** An archetype of the rule under a new id, so no gallery model draws it. */
const unmodelled = (id: string): WeaponDef => {
  const def = arsenal.weapons.get(id)
  if (!def) throw new Error(id)
  return { ...def, id: `${id}_custom` }
}

const run = (def: WeaponDef): { afterShot: number; afterOpen: number } => {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const custom = { ...arsenal, weapons: new Map([...arsenal.weapons, [def.id, def]]) }
  const capacity = def.action.kind === 'firearm' ? def.action.magazine : 1
  let ammo = capacity
  const tool = (): HostTool => ({ weapon: def.id, ammo, capacity, reloading: false } as HostTool)
  const box = createBoxFx({ THREE, scene, camera, arsenal: custom as typeof arsenal, groundAt: () => 0, tool })
  box.handle({ type: 'tool', weapon: def.id } as never, tool())
  ammo -= 1
  box.handle({ type: 'shot', weapon: def.id } as never, tool())
  const afterShot = box.casings
  box.handle({ type: 'reload', weapon: def.id, phase: 'start' } as never, tool())
  return { afterShot, afterOpen: box.casings }
}

describe('a generic prop throws its spent cases as its action does', () => {
  it.each(['revolver_357', 'shotgun_double_12'])('%s: none on the shot, the spent ones when the reload opens it', (id) => {
    const { afterShot, afterOpen } = run(unmodelled(id))
    expect(afterShot).toBe(0)
    expect(afterOpen).toBeGreaterThan(0)
  })
  it.each(['pistol_9mm', 'shotgun_pump_12'])('%s: one on the shot, none more when reloaded', (id) => {
    const { afterShot, afterOpen } = run(unmodelled(id))
    expect(afterShot).toBe(1)
    expect(afterOpen).toBe(1)
  })
})
