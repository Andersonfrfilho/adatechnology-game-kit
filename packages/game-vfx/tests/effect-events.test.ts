import { describe, expect, it } from 'vitest'

import { createVfx, DEBRIS_EFFECT_FAMILIES, effectForEvent, EVENT_EFFECTS, GAME_EFFECTS, locales, PIECES_DRAWN_VARIABLE, VIEWMODEL_EFFECTS, WORKSHOP_EFFECTS } from '../src'

describe('event effects', () => {
  it('picks the effect of each Phase 2 event', () => {
    expect(effectForEvent({ kind: 'spall', material: 'concrete' })).toBe('impact_concrete')
    expect(effectForEvent({ kind: 'spall' })).toBeUndefined()
    expect(effectForEvent({ kind: 'stage', stage: 1, material: 'masonry' })).toBe('stage_crack_masonry')
    expect(effectForEvent({ kind: 'stage', stage: 1, material: 'wood' })).toBe('stage_crack_wood')
    expect(effectForEvent({ kind: 'stage', stage: 2, material: 'glass' })).toBe('breach_dust_glass')
    expect(effectForEvent({ kind: 'stage', stage: 3, material: 'metal' })).toBe('collapse_dust_metal')
    // a stage with no family plays nothing (the renderer raises its own dust): never the wood splinters of a door
    expect(effectForEvent({ kind: 'stage', stage: 1 })).toBeUndefined()
    expect(effectForEvent({ kind: 'expose' })).toBe('rebar_expose')
    expect(effectForEvent({ kind: 'collapse', material: 'soil' })).toBe('collapse_dust_soil')
    expect(effectForEvent({ kind: 'explode' })).toBe('explosion')
    expect(effectForEvent({ kind: 'fracture', material: 'glass' })).toBe('glass_burst')
    expect(effectForEvent({ kind: 'fracture', material: 'wood' })).toBeUndefined()
    // a round into metal (its hole, or the dish of a round that stops in it): the strike of a round into painted sheet, sparks off the reflected path and a flash
    expect(effectForEvent({ kind: 'hole', material: 'metal' })).toBe('impact_bodywork')
    expect(effectForEvent({ kind: 'dent', material: 'metal' })).toBe('impact_bodywork')
    expect(effectForEvent({ kind: 'hole', material: 'masonry' })).toBeUndefined()
    expect(effectForEvent({ kind: 'nothing' })).toBeUndefined()
  })

  it('has a recipe, or an explosion of the catalogue, for every effect the map names', () => {
    const world = createVfx()
    const names = [...Object.keys(GAME_EFFECTS), 'explosion']
    const families = DEBRIS_EFFECT_FAMILIES.flatMap((family) => [`stage_crack_${family}`, `breach_dust_${family}`, `collapse_dust_${family}`])
    for (const id of ['impact_concrete', 'impact_metal', 'impact_wood', 'impact_glass', 'impact_flesh', 'impact_water', ...families, 'rebar_expose', 'glass_burst', 'impact_bodywork']) {
      expect(names).toContain(id)
      expect(world.effectIds()).toContain(id)
    }
  })

  it('plays each one without throwing and leaves something alive', () => {
    for (const effect of EVENT_EFFECTS) {
      const world = createVfx({ seed: 3 })
      expect(world.play(effect.id, [1, 0, 2], { direction: [0, 0, 1] })).not.toBeNull()
      for (let frame = 0; frame < 30; frame++) world.update(1 / 60)
      const engine = world.workshop()
      expect(engine.add.count + engine.normal.count + engine.debris.count + engine.decals.count + engine.streaks.count, effect.id).toBeGreaterThan(0)
    }
  })

  // the slabs of a collapse are half a metre to a metre across: beside the real pieces a host draws they are blocks no wall breaks into
  it('throws no stand-in blocks from a breach or a collapse when the host draws the real pieces, only its dust', () => {
    const big = (pieces: readonly { on: boolean; sx: number; sy: number; sz: number }[]) => pieces.filter((p) => p.on && Math.max(p.sx, p.sy, p.sz) > 0.05).length
    for (const id of ['breach_dust_masonry', 'collapse_dust_masonry', 'collapse_dust_wood']) {
      for (const drawn of [false, true]) {
        const world = createVfx({ seed: 3 })
        world.play(id, [1, 0, 2], { direction: [0, 0, 1], ...(drawn ? { values: { [PIECES_DRAWN_VARIABLE]: 1 } } : {}) })
        for (let frame = 0; frame < 6; frame++) world.update(1 / 60)
        const engine = world.workshop()
        if (drawn) expect(engine.debris.count, id).toBe(0)
        else expect(big(engine.debris.pieces), id).toBeGreaterThan(0)
        expect(engine.normal.count, `${id}: its dust`).toBeGreaterThan(0)
      }
    }
  })

  it('bleeds from the point of the hit, the way the round goes, less from an older body', () => {
    const bleed = (param: string) => {
      const world = createVfx({ seed: 3 })
      // the round goes to +z: the flesh faces -z
      world.play('impact_flesh', [1, 1.4, 2], { normal: [0, 0, -1], param })
      for (let frame = 0; frame < 6; frame++) world.update(1 / 60)
      const drops = world.workshop().normal
      let on = 0
      let up = 0
      for (let k = 0; k < drops.count; k++) {
        on += drops.position[k * 3 + 2]! - 2
        up += drops.position[k * 3 + 1]! - 1.4
      }
      return { count: drops.count, on: on / drops.count, up: up / drops.count }
    }
    const recent = bleed('recent')
    expect(recent.on).toBeGreaterThan(0.15)
    expect(Math.abs(recent.up)).toBeLessThan(0.1)
    expect(bleed('old').count).toBeLessThan(recent.count)
    expect(recent.count).toBeLessThanOrEqual(EVENT_EFFECTS.find((effect) => effect.id === 'impact_flesh')!.budget.particles!)
  })

  it('keeps the Workshop recipes apart from the event ones', () => {
    expect(Object.keys(WORKSHOP_EFFECTS)).toHaveLength(39)
    // the vehicle ones (impact_bodywork, vehicle_glass_chip, vehicle_glass_shatter, vehicle_fire, vehicle_exhaust, vehicle_leak, vehicle_leak_ignited) and the three
    // single particles the adapters hand over
    expect(Object.keys(GAME_EFFECTS).length).toBe(39 + EVENT_EFFECTS.length + Object.keys(VIEWMODEL_EFFECTS).length + 7 + 3)
  })
})

describe('locale', () => {
  it('has the sheet of every Workshop effect, in both languages', () => {
    for (const [name, strings] of Object.entries(locales)) {
      for (const id of Object.keys(WORKSHOP_EFFECTS)) {
        const texts = strings.effects[id]
        expect(texts, `${name}/${id}`).toBeDefined()
        for (const field of ['name', 'short', 'cost', 'costNote', 'when', 'look', 'budget', 'network'] as const) expect(texts![field], `${name}/${id}/${field}`).toBeTruthy()
        expect(Boolean(texts!.paramLabel), `${name}/${id}/paramLabel`).toBe(Boolean(WORKSHOP_EFFECTS[id]!.params))
      }
      expect(Object.keys(strings.effects).sort()).toEqual(Object.keys(WORKSHOP_EFFECTS).sort())
    }
  })
})
