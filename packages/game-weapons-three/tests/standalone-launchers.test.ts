import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createArsenal } from '@adatechnology/game-weapons'
import { buildWeaponModelById } from '../src'
import { buildToolClips } from '../src/animation/clip-set'

const arsenal = createArsenal({ rules: { faults: false } })
const LAUNCHERS = ['m203', 'gp_25', 'ag36'] as const

describe.each(LAUNCHERS)('%s as a weapon of its own', (id) => {
  const model = buildWeaponModelById(THREE, id)!
  const size = new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3())

  it('is as long as the real launcher, not a toy stick', () => {
    const length = arsenal.weapons.get(id)!.dimensions!.length
    expect(size.x).toBeGreaterThan(length * 0.9)
    expect(size.x).toBeLessThan(length * 1.1)
    expect(size.y).toBeGreaterThan(0.1)
  })

  it('has a pistol grip, a muzzle and a hinged tube with a breech', () => {
    expect(model.parts.grip).toBeDefined()
    expect(model.parts.muzzle).toBeDefined()
    expect(model.parts.barrels).toBeDefined()
    expect(model.parts.breech?.length).toBe(1)
  })

  it('reloads: the tube folds down, one grenade goes in, the tube closes', () => {
    const clips = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: 'rifle', reloadFamily: 'underbarrel' })
    const reload = clips['reload']
    expect(reload).toBeDefined()
    const folded = Math.min(...reload!.keys.map((key) => key.parts?.['barrels']?.rotation?.[2] ?? 0))
    expect(folded).toBeLessThan(-0.3)
    expect(reload!.events?.some((event) => event.type === 'move_in')).toBe(true)
  })
})

describe('pistol_22', () => {
  it('is drawn as a pistol (two hands like the other pistols), 19 cm long', () => {
    const model = buildWeaponModelById(THREE, 'pistol_22')!
    expect(model.parts.family).toBe('pistol')
    expect(new THREE.Box3().setFromObject(model.root).getSize(new THREE.Vector3()).x).toBeCloseTo(0.19, 2)
  })
})
