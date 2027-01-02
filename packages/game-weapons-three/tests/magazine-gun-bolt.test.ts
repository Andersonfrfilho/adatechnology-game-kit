import { AUTOMATIC_GUNS, SUBMACHINE_GUNS, hasHandleNotch, magazineGunOf } from '@adatechnology/game-weapons'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'

import { worksByMagazine } from '../src/fx/magazine-gun-actions'
import { CHECK_DRAWN, boltAt, boltMoments, boltSeconds } from '../src/fx/magazine-gun-bolt'
import type { BoltAction } from '../src/fx/magazine-gun-bolt'
import { buildWeaponModelById } from '../src/models'
import { gunInBody } from './support/gun-in-body'
import { handOnGun, roundGrip } from './support/hand-on-gun'
import { scene } from './support/long-gun-scene'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 })

// spec 033 (P6, P7, P10, S6): the bolt worked by its handle outside of a reload. Every closed-bolt gun the hands work falls in here, its notch by its contract.
const GUNS = [...Object.keys(SUBMACHINE_GUNS), ...Object.keys(AUTOMATIC_GUNS)].filter((id) => worksByMagazine(buildWeaponModelById(THREE, id, { worn: 'separate' })!) && magazineGunOf(id)!.bolt !== 'open')
const cases = GUNS.flatMap((weapon) => (['R', 'L'] as const).flatMap((side) => ([['third', 'male'], ['third', 'female'], ['first', 'male']] as const).map(([view, sex]) => ({ weapon, side, view, sex }))))
/** From the skin of the hand to the handle it works, and a hand off its place, metres. */
const ON_HANDLE = 0.012
const OFF_MOST = 0.012
/** The palm of a slap to the handle, metres. */
const SLAPS = 0.03

type Tool = { act(action: string, thrown?: string): boolean; readonly action: string | null; readonly racked: boolean; readonly held: boolean | null; readonly model: THREE.Object3D; parts: Record<string, THREE.Object3D>; offers(key: string): boolean }

describe('the bolt of a gun fed by magazines worked by its handle', () => {
  it('has guns to look at, one of them with a notch', () => {
    expect(GUNS.length).toBeGreaterThan(0)
    expect(GUNS.some(hasHandleNotch)).toBe(true)
  })

  it('a gun with a notch in its contract has a handle that turns into it, and no other does', () => {
    for (const id of GUNS) expect(buildWeaponModelById(THREE, id)!.parts.boltHandlePull!.turn > 0, id).toBe(hasHandleNotch(id))
  })

  it.each(['rack', 'check', 'hold_open', 'let_go', 'clear'] as const)('%s: the handle goes without a jump but where it is let go, and ends where it is to be', (action) => {
    const end = boltAt(action, boltSeconds(action)), { home } = boltMoments(action)
    expect([end.drawn, end.turned]).toEqual(action === 'hold_open' ? [1, 1] : [0, 0])
    let was = boltAt(action, 0)
    for (let time = 0; time <= boltSeconds(action); time += 1 / 240) {
      const now = boltAt(action, time)
      if (time < home - 0.05 || time > home + 0.01) expect(Math.abs(now.drawn - was.drawn), `${time}`).toBeLessThan(0.06)
      was = now
    }
  })

  it.each(cases)('$weapon $side $view $sex: the support hand has the handle all its way, the other stays round its grip', ({ weapon, side, view, sex }) => {
    const { gunner, step, joint, model, part } = scene(weapon, side, view, sex), support = side === 'R' ? 'L' as const : 'R' as const
    step(30)
    const tool = gunner.gun!.tool as unknown as Tool, body = gunner.avatar.root
    const handle = part('boltHandle'), bolt = part('bolt'), grip = part('grip')
    const { travel, turn } = buildWeaponModelById(THREE, weapon)!.parts.boltHandlePull!
    const home = { x: handle.position.x, turned: handle.rotation.x, bolt: bolt?.position.x }
    const rest = gunInBody(body, model()).depth, wrong: string[] = []
    let worst = 0, worstAt = '', raised = -Infinity, raisedAt = '', inBody = 0, where = ''
    const drawnNow = (): number => (home.x - handle.position.x) / travel
    const run = (action: BoltAction, thrown?: string): { most: number; racked: number; held: (boolean | null)[] } => {
      const asked = action === 'let_go' ? 'rack' : action
      expect(tool.act(asked, thrown), action).toBe(true)
      let most = 0, racked = 0
      const held: (boolean | null)[] = []
      for (let i = 1; tool.action && i < 400; i++) {
        step(1)
        const time = i / 60, now = boltAt(action, time)
        most = Math.max(most, drawnNow())
        if (tool.racked) racked++
        if (tool.held !== null) held.push(tool.held)
        const off = Math.max(gunner.reach![support].positionError, gunner.reach![side].positionError), up = Math.max(...(view === 'third' ? [support, side] : [support]).map((hand) => joint(`elbow${hand}`).y - joint(`shoulder${hand}`).y)), said = `${action} ${time.toFixed(2)}s`
        if (off > worst) [worst, worstAt] = [off, said]
        if (up > raised) [raised, raisedAt] = [up, said]
        if (i % 4) continue
        const fist = roundGrip(body, side, grip)
        if (!fist.holds) wrong.push(`${said} trigger hand ${fist.said}`)
        const met = gunInBody(body, model())
        if (met.depth > inBody) [inBody, where] = [met.depth, `${met.part} ${action} ${time.toFixed(2)}s`]
        // on it from where it closes to where it lets go
        const isOn = now.from === 'handle' && now.to === 'handle' && Math.abs(now.held - now.drawn) < 1e-6
        const isSlap = action === 'let_go' && now.to === 'slap' && now.off < 1e-3
        if (!isOn && !isSlap) continue
        const on = handOnGun(body, support, handle), gap = Math.min(on.palm.gap, ...Object.values(on.digits).map((digit) => digit.gap))
        if (gap > (isSlap ? SLAPS : ON_HANDLE)) wrong.push(`${action} ${time.toFixed(2)}s ${(gap * 1000).toFixed(0)} mm off the handle`)
      }
      expect(tool.action, action).toBeNull()
      step(20)
      return { most, racked, held }
    }
    const isHome = (when: string): void => {
      expect(handle.position.x, when).toBeCloseTo(home.x, 6)
      expect(handle.rotation.x, when).toBeCloseTo(home.turned, 6)
      if (bolt) expect(bolt.position.x, when).toBeCloseTo(home.bolt!, 6)
    }
    const racked = run('rack')
    expect(racked.most).toBeGreaterThan(0.95)
    expect(racked.racked, 'the rule is told once').toBe(1)
    isHome('racked')
    const checked = run('check')
    expect(checked.most).toBeCloseTo(CHECK_DRAWN, 2)
    expect(checked.racked, 'a chamber looked into throws nothing').toBe(0)
    isHome('checked')
    run('clear')
    isHome('cleared')
    if (hasHandleNotch(weapon)) {
      expect(run('hold_open').held).toEqual([true])
      step(30)
      expect(drawnNow(), 'it hangs in its notch with nobody on it').toBeCloseTo(1, 6)
      expect(handle.rotation.x - home.turned).toBeCloseTo(turn, 6)
      if (bolt) expect(home.bolt! - bolt.position.x, 'the bolt is behind with it').toBeGreaterThan(0.03)
      expect(tool.act('hold_open'), 'it is there already').toBe(false)
      expect(run('let_go').held).toEqual([false])
      isHome('let go')
    } else expect(tool.offers('hold_open')).toBe(false)
    if (process.env.SAY) console.log('BOLT', weapon, side, view, sex, 'off', (worst * 1000).toFixed(0), worstAt, '| body', (inBody * 1000).toFixed(0), where, 'rest', (rest * 1000).toFixed(0), '| elbow', (raised * 100).toFixed(0), raisedAt, '|', wrong.length)
    expect(wrong).toEqual([])
    expect(worst, `metres a hand is off its place at ${worstAt}`).toBeLessThan(OFF_MOST)
    expect(inBody, `metres in the ${where}, ${rest.toFixed(3)} at rest`).toBeLessThan(Math.max(rest, 0) + 0.004)
    expect(raised, `an elbow over its shoulder at ${raisedAt}, metres`).toBeLessThan(0.07)
    gunner.dispose()
  })
})
