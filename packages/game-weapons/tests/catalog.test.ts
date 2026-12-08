import { describe, expect, it } from 'vitest'

import { ARCHETYPE_IDS, CALIBERS, DEFAULT_LOADOUT, EXPLOSIVES, WEAPONS, bowLaunchSpeed, checkArsenal, createArsenal, nominalFuse } from '../src'
import type { WeaponDef } from '../src'

const arsenal = createArsenal()
const firearms = WEAPONS.filter((def): def is WeaponDef & { action: { kind: 'firearm'; caliber: string; muzzleSpeed?: number; barrel?: number } } => def.action.kind === 'firearm')
const SNAKE_CASE = /^[a-z0-9]+(_[a-z0-9]+)*$/

describe('shipped catalog', () => {
  it('is consistent: checkArsenal finds no problem', () => {
    expect(checkArsenal(arsenal)).toEqual([])
  })

  it('refuses a tracer that does not burn', () => {
    const at4 = arsenal.explosives.get('at4_84mm')
    const flight = at4?.flight
    if (!at4 || !flight) throw new Error('no at4 flight')
    expect(() => createArsenal({ explosives: [{ ...at4, flight: { ...flight, tracer: { burn: 0 } } }] })).toThrow('explosive "at4_84mm" has a tracer that burns 0 s')
  })

  it('has the calibres, explosives and weapons of the team deliveries', () => {
    expect(CALIBERS).toHaveLength(35)
    expect(EXPLOSIVES).toHaveLength(20)
    expect(WEAPONS.filter((def) => def.sources?.includes('gallery'))).toHaveLength(79)
    expect(ARCHETYPE_IDS).toHaveLength(43)
  })

  it('has unique snake_case ids everywhere', () => {
    for (const ids of [WEAPONS.map((def) => def.id), CALIBERS.map((c) => c.id), EXPLOSIVES.map((e) => e.id)]) {
      expect(new Set(ids).size).toBe(ids.length)
      for (const id of ids) expect(id).toMatch(SNAKE_CASE)
    }
  })

  it('points every real weapon to an archetype that exists', () => {
    const real = WEAPONS.filter((def) => def.sources?.includes('gallery'))
    expect(real.length).toBeGreaterThan(70)
    for (const def of real) expect(ARCHETYPE_IDS, def.id).toContain(def.archetype)
  })

  it('keeps the default loadout available', () => {
    for (const id of DEFAULT_LOADOUT) expect(arsenal.weapons.has(id), id).toBe(true)
  })

  it('takes firearm noise from the calibre, not from the weapon (the integral suppressor of the MP5SD3 is the one weapon that carries its own)', () => {
    const isSilenced = (def: (typeof firearms)[number]): boolean => def.fitted?.some((part) => part.id === 'integral_suppressor') ?? false
    for (const def of firearms.filter((entry) => !isSilenced(entry))) expect(def.action.noise, def.id).toBeUndefined()
    for (const def of firearms.filter(isSilenced)) expect(def.action.noise, def.id).toBeLessThan(arsenal.calibers.get(def.action.caliber)?.noise ?? 0)
    for (const caliber of CALIBERS) expect(caliber.noise, caliber.id).toBeGreaterThan(0)
  })

  it('gives every firearm modes, a rate, and positive handling times', () => {
    for (const def of firearms) {
      expect(def.action.modes.length, def.id).toBeGreaterThan(0)
      expect(def.action.rpm, def.id).toBeGreaterThan(0)
    }
    for (const def of WEAPONS.filter((entry) => entry.sources?.includes('gallery'))) {
      const timings = 'timings' in def.action ? def.action.timings : undefined
      expect(timings, def.id).toBeDefined()
      expect(timings?.draw, def.id).toBe(0.35)
      expect(timings?.clear, def.id).toBe(1.2)
    }
  })
})

describe('energy', () => {
  it('is half the bullet mass times the weapon speed squared, in physical ranges', () => {
    for (const def of firearms) {
      const caliber = arsenal.calibers.get(def.action.caliber)
      // a bow's arrow leaves with the energy its draw stored, not at the calibre's speed
      const speed = def.bowDraw && caliber ? bowLaunchSpeed(def.bowDraw, caliber.bulletGrams) : (def.action.muzzleSpeed ?? (caliber?.muzzleSpeed ?? 0) * (def.action.barrel ?? 1))
      expect(arsenal.energy(def.id), def.id).toBeCloseTo(0.5 * ((caliber?.bulletGrams ?? 0) / 1000) * speed * speed, 6)
    }
    for (const def of firearms.filter((entry) => entry.action.caliber === '9x19')) {
      expect(arsenal.energy(def.id), def.id).toBeGreaterThan(300)
      expect(arsenal.energy(def.id), def.id).toBeLessThan(700)
    }
    for (const def of firearms.filter((entry) => entry.action.caliber === '50bmg')) {
      expect(arsenal.energy(def.id), def.id).toBeGreaterThan(14000)
      expect(arsenal.energy(def.id), def.id).toBeLessThan(20000)
    }
  })

  it('is the blast of the projectile for a launcher and of the explosive for a throwable', () => {
    expect(arsenal.energy('rpg_7')).toBe(arsenal.explosives.get('pg7v')?.energy)
    expect(arsenal.energy('frag_grenade')).toBe(arsenal.explosives.get('m67')?.energy)
    expect(arsenal.energy('hand')).toBe(0)
  })
})

describe('explosives', () => {
  it('scale the energy with the cube of the lethal radius from the M67 (Hopkinson)', () => {
    const m67 = arsenal.explosives.get('m67')
    for (const explosive of EXPLOSIVES) {
      if (['molotov', 'claymore', 'flashbang', 'semtex'].includes(explosive.id)) continue
      const expected = (m67?.energy ?? 0) * Math.pow(explosive.lethalRadius / (m67?.lethalRadius ?? 1), 3)
      expect(explosive.energy, explosive.id).toBeCloseTo(expected, 1)
    }
  })

  it('give the throwables their energy, noise and radius', () => {
    const pipe = arsenal.explosives.get('pipe_bomb')
    const action = arsenal.weapons.get('pipe_bomb')?.action
    expect(action?.kind === 'throwable' && [action.explosive, action.energy, action.noise, action.radius]).toEqual(['pipe_bomb', pipe?.energy, pipe?.noise, pipe?.lethalRadius])
  })

  it('carry the chain reaction of the world explosives: the game exploDamage (jogo.js 68173-68190) and the Laboratório gas station (SC.posto)', () => {
    const chainOf = (id: string) => arsenal.explosives.get(id)?.chain
    expect(chainOf('propane_p13')).toEqual({ shot: 1.4, fire: 1.4, explosion: [0.25, 0.6] })
    expect(chainOf('fuel_barrel')).toEqual({ shot: 1.2, fire: 1.2, explosion: [0.2, 0.4] })
    expect(chainOf('car_fuel_tank')).toEqual({ shot: [3, 8], fire: [3, 8], explosion: 0.6, shotDamageFraction: 0.5 })
    expect(chainOf('fuel_pump')).toEqual({ shot: 1, fire: 1, explosion: 0.4 })
    expect(chainOf('fuel_station_tank')).toEqual({ fire: 2, explosion: 2 })
    for (const id of ['propane_p13', 'fuel_barrel', 'car_fuel_tank', 'fuel_pump', 'fuel_station_tank']) expect(arsenal.explosives.get(id)?.triggers, id).toContain('explosion')
    for (const explosive of EXPLOSIVES) if (!explosive.triggers?.includes('explosion')) expect(explosive.chain, explosive.id).toBeUndefined()
  })

  it('give the P13 cylinder the gas it holds, the delay of its torch and the flight of its shell (Laboratório de Explosões SC.p13 L894-911)', () => {
    const p13 = arsenal.explosives.get('propane_p13')
    expect(p13?.leak).toEqual({ fluid: 'gas', liters: 24, pressurized: true, igniteDelay: 0.8, hissSeconds: 0.8 })
    expect(p13?.shell).toEqual({ launchSpeed: 13, trailSeconds: 1.8 })
    // 13 kg of liquid propane at 0.54 kg/l, and the torch lights before the blast of the shot chain
    expect(Math.abs((p13?.leak?.liters ?? 0) - 13 / 0.54)).toBeLessThan(0.5)
    expect(p13?.leak?.igniteDelay ?? 99).toBeLessThan(p13?.chain && !Array.isArray(p13.chain.shot) ? (p13.chain.shot as number) : 99)
    expect(p13?.mass).toBe(28)
    expect(() => createArsenal({ patch: { explosives: { propane_p13: { leak: { fluid: 'gas', liters: 0, pressurized: true, igniteDelay: 0.8 } } } } })).toThrow(/leak of 0 l/)
  })

  it('give every launcher the backblast of the Arsenal §13 (5 m) except the M79, the M32 and the ones under a barrel, and every explosive with a timer a fuse', () => {
    for (const def of WEAPONS) {
      if (def.action.kind !== 'launcher') continue
      expect(def.action.backblast, def.id).toBe(def.id === 'm79' || def.id === 'm32_mgl' || def.tags?.includes('underbarrel') ? 0 : 5)
      expect(def.action.minArmDistance, def.id).toBe(10)
    }
    for (const explosive of EXPLOSIVES) if (explosive.triggers?.includes('timer')) expect(nominalFuse(explosive), explosive.id).toBeGreaterThan(0)
  })

  it('name every projectile of every launcher', () => {
    for (const def of WEAPONS) if (def.action.kind === 'launcher') expect(arsenal.explosives.has(def.action.projectile), def.id).toBe(true)
  })
})

describe('generic melee weapons for the goods items', () => {
  const ids = ['tactical_knife', 'meat_cleaver', 'hatchet', 'nail_bat', 'iron_pipe', 'pickaxe', 'sickle', 'police_baton', 'cast_iron_skillet', 'improvised_spear', 'chainsaw']

  it('are melee weapons with a positive reach, energy and mass, and a drawable recurve bow', () => {
    for (const id of ids) {
      const def = arsenal.weapons.get(id)
      expect(def?.action.kind, id).toBe('melee')
      expect(def?.mass, id).toBeGreaterThan(0)
      if (def?.action.kind === 'melee') {
        expect(def.action.reach, id).toBeGreaterThan(0)
        expect(def.action.energy, id).toBeGreaterThan(0)
      }
    }
    const bow = arsenal.weapons.get('recurve_bow')
    expect(bow?.action.kind === 'firearm' && bow.action.caliber).toBe('arrow')
  })
})
