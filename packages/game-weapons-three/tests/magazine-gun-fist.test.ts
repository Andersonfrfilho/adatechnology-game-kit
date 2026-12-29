import { AUTOMATIC_GUNS, SUBMACHINE_GUNS } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { buildWeaponModelById } from '../src/models'
import { roundGrip } from './support/hand-on-gun'
import { scene } from './support/long-gun-scene'

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 })

// spec 033: the hand of the trigger goes round its grip and stays round it, whatever it does there. That a finger is near the gun does not say it: one straight along the magazine is. Every gun the hands work falls in here.
const GUNS = [...Object.keys(SUBMACHINE_GUNS), ...Object.keys(AUTOMATIC_GUNS)].filter((id) => worksByMagazine(buildWeaponModelById(THREE, id, { worn: 'separate' })!))
const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => ([['third', 'male'], ['third', 'female'], ['first', 'male']] as const).map(([view, sex]) => ({ weapon, side, view, sex }))))
/** Looked at every this many frames; `rest` is no action. */
const EVERY = { rest: 1, reload: 20, safety_on: 3, burst: 3, inspect: 15 } as const

describe('the hand of the trigger of a gun fed by magazines', () => {
  it('has guns to look at', () => expect(GUNS.length).toBeGreaterThan(0))

  it.each(cases)('$weapon $side $view $sex: the palm behind the grip and three fingers closed round it, at rest and in each action', ({ weapon, side, view, sex }) => {
    const { gunner, step, part } = scene(weapon, side, view, sex)
    const tool = gunner.gun!.tool as unknown as { act(action: string): boolean; readonly action: string | null }, grip = part('grip')
    expect(grip).toBeDefined()
    const open: Record<string, string[]> = {}
    const look = (when: string, at: number): void => {
      const { holds, said } = roundGrip(gunner.avatar.root, side, grip)
      if (process.env.SAY) console.log('FIST', weapon, side, view, sex, when, at, said)
      if (!holds) (open[when] ??= []).push(`${at}: ${said}`)
    }
    step(40)
    look('rest', 0)
    for (const action of ['reload', 'safety_on', 'burst', 'inspect'] as const) {
      expect(tool.act(action), action).toBe(true)
      for (let i = 1; i < 600 && tool.action; i++) {
        step(1)
        if (i % EVERY[action] === 0) look(action, i)
      }
      expect(tool.action).toBeNull()
      step(20)
      look(`after ${action}`, 0)
    }
    expect(open).toEqual({})
    gunner.dispose()
  })
})
