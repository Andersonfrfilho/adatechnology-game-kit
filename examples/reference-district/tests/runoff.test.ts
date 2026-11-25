import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { surfacePiecesOf } from '@adatechnology/game-urban/networks'

import { planLots } from '../src/game/assemble/houses'
import { buildNetworks } from '../src/game/assemble/networks'
import { createDistrictRunoff } from '../src/game/assemble/runoff'
import { POLE_MIN_GAP } from '../src/game/roads'
import { keepOutOf } from '../src/game/service'
import { plan, site } from './helpers'

const lots = planLots(site)
const generated = buildNetworks({ plan, site, lots, avoid: keepOutOf(lots, POLE_MIN_GAP) })
const sewers = { surface: { pieces: surfacePiecesOf(generated.networks) } } as never
const runoff = createDistrictRunoff({ THREE, plan, generated, sewers, scene: new THREE.Group() })

describe('the rain on the streets of the district', () => {
  it('runs along the streets that have inlets', () => {
    expect(runoff.streets.length).toBeGreaterThan(0)
  })

  it('leads every downspout and every sidewalk cell to an inlet, and runs nothing while it is dry', () => {
    for (const { state } of runoff.streets) {
      for (const spout of state.downspouts) expect(state.pathOfDownspout(spout.id).inlet, spout.id).toBeGreaterThanOrEqual(0)
      for (const side of [0, 1] as const) for (let cell = 0; cell < state.count; cell++) expect(state.pathOfSidewalk(side, cell).inlet).toBeGreaterThanOrEqual(0)
    }
    for (let t = 0; t < 30; t += 0.25) runoff.step(0.25, 0)
    for (const { state } of runoff.streets) expect(state.balance()).toEqual({ fallen: 0, taken: 0, stored: 0, evaporated: 0 })
  })

  it('takes the rain to the inlets, litre for litre, and stops them when the gallery is broken', () => {
    for (let t = 0; t < 200; t += 0.25) runoff.step(0.25, 40)
    for (const { state } of runoff.streets) {
      const { fallen, taken, stored, evaporated } = state.balance()
      expect(taken).toBeGreaterThan(0)
      expect(taken + stored + evaporated).toBeCloseTo(fallen, 0)
    }
    runoff.reset()
    runoff.setGalleryBroken(true)
    for (let t = 0; t < 100; t += 0.25) runoff.step(0.25, 40)
    for (const { state } of runoff.streets) expect(state.balance().taken).toBe(0)
  })
})
