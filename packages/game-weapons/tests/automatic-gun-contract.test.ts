import { describe, expect, it } from 'vitest'

import { ATTACHMENTS, AUTOMATIC_GUNS, AUTOMATIC_GUN_CLASSES, WEAPONS, createArsenal, weaponMenu } from '../src'
import type { AutomaticGunContract, WeaponDef } from '../src'

const arsenal = createArsenal({ rules: { faults: false } })
/** Guns of the arsenal that are no maker's. */
const GENERIC = /^rifle_/
const isAutomatic = ({ id, category, action }: WeaponDef): boolean =>
  action.kind === 'firearm' && ['rifle', 'carbine', 'dmr', 'machine_gun'].includes(category) && action.modes.some((mode) => mode === 'auto' || mode === 'burst') && !GENERIC.test(id)
const guns = Object.entries(AUTOMATIC_GUNS)
const magazineFed = guns.flatMap(([id, gun]) => (gun.feed === 'magazine' ? [[id, gun] as const] : []))
const beltFed = guns.flatMap(([id, gun]) => (gun.feed === 'belt' ? [[id, gun] as const] : []))
const defOf = (id: string): WeaponDef => WEAPONS.find((def) => def.id === id)!
const actionOf = (id: string) => {
  const { action } = defOf(id)
  if (action.kind !== 'firearm') throw new Error(`${id} is no firearm`)
  return action
}
const pendingOf = (gun: AutomaticGunContract): string[] => Object.entries(gun.sources).flatMap(([fact, source]) => (source === null ? [fact] : [])).sort()

/** An automatic rifle that is another thing: the VSS, a silenced sniper's rifle. */
const OTHER_KIND = ['vss_vintorez']
/** Facts still to be read in a manual or a maker's page: a value that stands meanwhile is from memory. Only shrinks. */
const PENDING_FACTS: Readonly<Record<string, readonly string[]>> = {
  colt_m4a1: ['release'], colt_m16a2: ['release'], hk416: ['bolt', 'closes', 'seating'], taurus_t4: ['bolt', 'charging', 'closes', 'release', 'seating'], imbel_ia2: ['closes'],
  hk_g36: ['seating'], hk_g36k: ['seating'], hk_g36c: ['seating'], steyr_aug_a1: ['seating'], famas: ['release'], l85a2: ['bolt', 'seating'],
  ak_47: ['release'], akm: ['release'], ak_74: ['release'], aks_74u: ['release'], rpk: ['release'], ak_12: ['bolt', 'ejects', 'release', 'seating'], fn_scar_h: ['bolt'], fn_scar_l: ['bolt'],
  fn_minimi: ['charging', 'cover', 'links', 'safety'], fn_minimi_para: ['charging', 'cover', 'links', 'safety'], fn_m249: ['cover', 'links'], pkm: ['links'], m60: ['ejects', 'links'],
  fn_mag: ['barrel', 'charging', 'cover', 'safety'], mg42: ['links'], browning_m2: ['charging', 'links'], m134: ['barrel', 'bolt', 'charging', 'ejects', 'links'],
}
/** Modes of the contract the arsenal still lacks: the AK-12's burst of two waits for its rule golden. Only shrinks. */
const PENDING_MODES: Readonly<Record<string, readonly string[]>> = { ak_12: ['burst'] }

describe('every automatic rifle and machine gun comes in with its contract', () => {
  it('has one, and nothing else does', () => {
    expect(guns.map(([id]) => id).sort()).toEqual(WEAPONS.filter((def) => isAutomatic(def) && !OTHER_KIND.includes(def.id)).map(({ id }) => id).sort())
  })

  it('says where each fact was read, but for the pending ones', () => {
    expect(Object.fromEntries(guns.flatMap(([id, gun]) => (pendingOf(gun).length ? [[id, pendingOf(gun)]] : [])))).toEqual(PENDING_FACTS)
    for (const [id, gun] of guns) for (const source of Object.values(gun.sources)) if (source !== null) expect(source, id).toMatch(/^https?:\/\//)
  })

  it('a fact that was read has a value', () => {
    for (const [id, gun] of guns) for (const [fact, source] of Object.entries(gun.sources)) {
      // `closes` is null where nothing holds the bolt, and the source is what says so
      if (source !== null && !(fact === 'closes' && gun.feed === 'magazine' && gun.holdsOpen === false)) expect(gun[fact as keyof AutomaticGunContract], `${id}: ${fact}`).not.toBeNull()
    }
  })
})

describe('the contract agrees with the arsenal', () => {
  it.each(magazineFed)('%s: its lever has the modes it fires, and it is fed by a magazine', (id, gun) => {
    const { modes, family } = actionOf(id)
    expect(family).toBe('magazine')
    expect(gun.selector?.positions.filter((position) => position !== 'safe').sort()).toEqual([...modes, ...(PENDING_MODES[id] ?? [])].sort())
    expect(gun.selector?.positions).toContain('safe')
    if (gun.holdsOpen === false) expect(['handle', null], 'nothing holds the bolt: no catch lets it go').toContain(gun.closes)
  })

  it.each(beltFed)('%s: fed by a belt, automatic only, and takes one', (id, gun) => {
    const { modes, family, magazineOptions } = actionOf(id)
    expect(family).toBe('belt')
    expect(modes).toEqual(['auto'])
    expect(defOf(id).mounts?.some(({ kind, interfaces }) => kind === 'feed' && interfaces.includes('belt'))).toBe(true)
    if (magazineOptions) expect(gun.belt.takesMagazine).toBe(true)
    if (gun.belt.links === 'stay') expect(gun.belt.from).not.toBeNull()
    expect(gun.trigger === 'electric', 'only a motor needs no handle').toBe(gun.charging === null)
  })

  it('the class goes with the cartridge and with what holds the gun', () => {
    for (const [id, gun] of guns) {
      const { caliber } = actionOf(id)
      const full = ['7_62x51', '7_62x54r', '7_92x57', '50bmg'].includes(caliber)
      expect(full, `${id}: ${caliber}`).toBe(!['assault_rifle', 'light_machine_gun'].includes(gun.class))
      if (gun.feed === 'belt') expect(gun.support !== 'bipod', id).toBe(gun.class === 'heavy_machine_gun')
    }
  })
})

describe('the menu lists them by what they are', () => {
  it('has a section for each class, named in both languages, and no gun with a contract under a bare category', () => {
    for (const locale of ['en', 'pt-BR']) {
      const sections = weaponMenu(createArsenal({ locale }), { locale, offMenu: true }).flatMap((group) => group.sections)
      for (const kind of AUTOMATIC_GUN_CLASSES) {
        const section = sections.find(({ id }) => id === kind)
        expect(section?.weapons.map(({ id }) => id).sort(), kind).toEqual(guns.filter(([, gun]) => gun.class === kind).map(([id]) => id).sort())
        expect(section?.name).not.toMatch(/_/)
      }
    }
  })
})

describe('what goes on each of them', () => {
  const S = 'suppressor', D = 'muzzle device', O = 'optic', R = 'rail (light, laser)', G = 'grip', B = 'bipod', M = 'longer magazine', T = 'drum', C = 'coupler', L = 'sling', P = 'ammunition backpack', N = 'tripod'
  const KIND: Readonly<Record<string, string>> = {
    suppressor: S, oil_filter_suppressor: S, muzzle_brake: D, muzzle_brake_heavy: D, compensator: D, red_dot: O, holographic_sight: O, acog_4x: O, scope_3_9x: O, scope_6_24x: O, night_vision_scope: O, thermal_scope: O,
    vertical_grip: G, bipod: B, weapon_light: R, laser_sight: R, extended_magazine: M, drum_magazine: T, dual_coupler: C, sling: L, ammo_backpack: P, tripod: N,
  }
  const RAILED = [S, D, O, G, B, R, M, T, C, L]
  const BELT = [B, L, P]
  /** What each takes with everything off that comes off. A new gun has to be put here on purpose. */
  const TAKES: Readonly<Record<string, readonly string[]>> = {
    colt_m4a1: [...RAILED, 'm203'], colt_m16a2: [S, D, M, T, C, L, 'm203'], hk416: [...RAILED, 'ag36'], taurus_t4: RAILED, imbel_ia2: [S, D, O, M, T, C, L],
    hk_g36: [M, T, C, L, 'ag36'], hk_g36k: [M, T, C, L, 'ag36'], hk_g36c: [O, M, T, C, L], steyr_aug_a1: [M, C, L], famas: [C, L], iwi_tavor: [O, M, T, C, L], l85a2: [O, M, T, C, L, 'ag36'],
    ak_47: [S, D, O, M, T, C, L], akm: [S, D, O, M, T, C, L, 'gp_25'], ak_74: [S, D, M, C, L, 'gp_25'], aks_74u: [D, M, C, L], ak_12: [...RAILED, 'gp_25'],
    fn_fal: [D, M, T, C, L], fn_parafal: [D, M, T, C, L], hk_g3a3: [M, T, C, L], fn_scar_h: [S, D, O, G, B, R, M, C, L], fn_scar_l: [O, G, B, R, M, T, C, L],
    rpk: [S, D, B, T, C, L], fn_minimi: BELT, fn_m249: BELT, fn_minimi_para: BELT, pkm: BELT, m60: BELT, fn_mag: BELT, fn_m240b: [O, ...BELT], mg3: BELT, mg42: [L, P], browning_m2: [L, P, N], m134: [L, P, N],
  }

  it('every gun with a contract is in the list', () => {
    expect(Object.keys(TAKES).sort()).toEqual(guns.map(([id]) => id).sort())
  })

  it.each(Object.entries(TAKES))('%s takes its own and nothing else of the catalogue', (id, takes) => {
    const fixed = (defOf(id).fitted ?? []).filter((part) => ATTACHMENTS.find((entry) => entry.id === part.id)?.removable === false)
    const offered = ATTACHMENTS.filter((part) => arsenal.canFit(id, part.id, { fitted: fixed }).ok).map((part) => KIND[part.id] ?? part.id)
    expect([...new Set(offered)].sort()).toEqual([...takes].sort())
  })

  it('a magazine made for the gun holds what the real one does, and one nobody made does not go in', () => {
    const listed = WEAPONS.flatMap(({ id, mounts }) => (mounts ?? []).flatMap((place) => (place.capacities ? [[id, place] as const] : [])))
    expect(listed.length).toBeGreaterThan(10)
    for (const [id, { capacities, source }] of listed) {
      expect(source, id).toMatch(/^https:\/\//)
      for (const kind of ['extended_magazine', 'drum_magazine']) {
        const gun = arsenal.create(id)
        const done = gun.fit(kind, { install: 'bench' })
        expect(done.ok, `${id}: ${kind}`).toBe(kind in capacities!)
        gun.update(60)
        if (done.ok) expect(gun.capacity, `${id}: ${kind}`).toBe(capacities![kind])
      }
    }
  })
})
