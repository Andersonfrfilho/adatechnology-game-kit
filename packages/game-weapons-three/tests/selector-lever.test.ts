import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildToolClips } from '../src/animation/clip-set'
import { selectorAngle } from '../src/animation/selector'
import { createModelRig } from '../src/fx/rig'
import { createToolClipPlayer } from '@adatechnology/game-contracts'
import { magazineGunOf } from '@adatechnology/game-weapons'
import { buildWeaponModelById } from '../src/models'

const GUNS = ['colt_m4a1', 'hk_mp5a3']

describe.each(GUNS)('the selector of the %s', (id) => {
  const model = buildWeaponModelById(THREE, id)!
  const player = createToolClipPlayer({ clips: buildToolClips({ parts: model.parts, family: model.parts.family, caseType: 'rifle', reloadFamily: undefined }), rig: createModelRig(model) })
  const drawn = model.parts.safety!.rotation.z
  const after = (clip: 'mode' | 'safety_on' | 'safety_off', variant: string): number => {
    player.apply({ type: 'play', clip, variant })
    for (let i = 0; i < 90; i++) player.update(1 / 60)
    return model.parts.safety!.rotation.z - drawn
  }

  it('stays where the mode is, and comes back to it from safe', () => {
    const at = (mode: string, safe = false): number => selectorAngle(model.parts, mode, safe)!
    expect(new Set([at('semi'), at('auto'), at('auto', true)]).size).toBe(3)
    expect(after('mode', 'auto')).toBeCloseTo(at('auto'), 6)
    expect(after('safety_on', 'auto')).toBeCloseTo(at('auto', true), 6)
    expect(after('safety_off', 'auto')).toBeCloseTo(at('auto'), 6)
    expect(after('mode', 'semi')).toBeCloseTo(at('semi'), 6)
  })
})

it('the arm of the M4A1 points ahead at SAFE and behind at AUTO, as its words are', () => {
  const { parts } = buildWeaponModelById(THREE, 'colt_m4a1')!
  const ahead = (angle: number): number => new THREE.Vector3(0, -1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), angle).x
  expect(ahead(selectorAngle(parts, 'auto', true)!)).toBeCloseTo(1, 6)
  expect(ahead(selectorAngle(parts, 'auto')!)).toBeCloseTo(-1, 6)
})

it('stops at its positions in the order the contract of the gun has them', () => {
  const { parts } = buildWeaponModelById(THREE, 'colt_m4a1')!
  const at = (positions: readonly ('safe' | 'semi' | 'burst' | 'auto')[], mode: string, safe = false): number | null =>
    selectorAngle({ ...parts, selectorStep: 1, selectorPositions: positions }, mode, safe)
  // the AK: down from safe comes automatic first, and semi last
  const ak = ['safe', 'auto', 'semi'] as const
  expect([at(ak, 'semi', true), at(ak, 'auto'), at(ak, 'semi')]).toEqual([-2, -1, 0])
  const four = ['safe', 'auto', 'burst', 'semi'] as const
  expect([at(four, 'semi', true), at(four, 'auto'), at(four, 'burst'), at(four, 'semi')]).toEqual([-3, -2, -1, 0])
  // an M16A2 has bursts where the M4A1 has automatic, and safe between the two is still one step off semi
  expect([at(['safe', 'semi', 'burst'], 'auto'), at(['semi', 'safe', 'auto'], 'semi', true), at(['auto'], 'auto')]).toEqual([1, 1, null])
  for (const id of GUNS) expect(buildWeaponModelById(THREE, id)!.parts.selectorPositions, id).toEqual(magazineGunOf(id)!.selector!.positions)
})
