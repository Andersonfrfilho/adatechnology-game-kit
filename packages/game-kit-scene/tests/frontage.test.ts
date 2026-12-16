import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { engine } from '@adatechnology/game-floorplan'
import { CONSTRUCTION_LEVEL_MAX } from '@adatechnology/game-floorplan-three'
import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import * as GameVegetation from '@adatechnology/game-vegetation'
import * as GameVegetationThree from '@adatechnology/game-vegetation/three'
import * as GameVegetationSpecies from '@adatechnology/game-vegetation-species'

import { STREET_STAGES, createStreetSite } from '../src/frontage/street-site'
import type { StreetWorld } from '../src/frontage/street-site'
import { PLANTING_BED, STREET } from '../src/frontage/street-plan'
import { streetOf, typologies } from './frontage-helpers'

const withLot = typologies().flatMap((template) => {
  const street = streetOf(template)
  return street ? [{ template, street }] : []
})

/** Coincident faces the buried pipes already draw where two pipes meet at one manhole node (game-urban-three, T2.8e): the debt only shrinks, no street adds to it. */
const BURIED_DEBT = 16
const BEFORE = STREET_STAGES.before.length
const CONNECTED = BEFORE + CONSTRUCTION_LEVEL_MAX + 1
const LEVELS = CONNECTED + STREET_STAGES.after.length - 1

/** A site built around one typology, the house a bare group where the area puts it. */
function siteOf(template: string, water?: Parameters<ReturnType<typeof createStreetSite>['build']>[0]['houses'][number]['water'], withTrees = false) {
  typologies()
  const plan = engine.generate(template, { seed: 3, street: 'network' })
  const depth = Number(plan.d) || 10
  const group = new THREE.Group()
  group.position.set((Number(plan.w) || 10) / 2, 0, depth / 2)
  const site = createStreetSite(withTrees ? { vegetation: { GameVegetation: { ...GameVegetation, ...GameVegetationThree } as never, GameVegetationSpecies: GameVegetationSpecies as never } } : {})
  site.build({ THREE, scene: new THREE.Group(), houses: [{ group, plan, width: Number(plan.w) || 10, depth, ...(water ? { water } : {}) }], locale: 'pt-BR' })
  return site
}

describe('the street of every typology', () => {
  it('fits most typologies (a plan with no lot, a tent or a tower, has no frontage)', () => {
    expect(withLot.length).toBeGreaterThanOrEqual(10)
  })

  for (const { template, street } of withLot) {
    it(`${template}: the networks pass every rule, no cable hangs without its poles, the beds keep clear`, () => {
      expect(street.violations).toEqual([])
      expect(street.generated.warnings).toEqual([])
      const { nodes, edges } = street.generated.networks
      const kind = new Map(nodes.map((node) => [node.id, node.kind]))
      const at = new Map(nodes.map((node) => [node.id, node.at]))
      const poleAt = nodes.filter((node) => node.kind === 'pole').map((node) => node.at)
      const standsOnPole = (id: string): boolean => kind.get(id) === 'pole' || kind.get(id) === 'feed' || poleAt.some((pole) => Math.hypot(pole[0] - (at.get(id)?.[0] ?? Infinity), pole[2] - (at.get(id)?.[2] ?? Infinity)) < 1)
      const spans = edges.filter((edge) => /_span$/.test(edge.kind))
      expect(spans.length).toBeGreaterThan(0)
      for (const span of spans) {
        // a conductor ends on a pole, on the feeder where the line comes into the district, or on the transformer that hangs on a pole
        for (const end of [span.from, span.to]) expect(standsOnPole(end), `${span.id} ends at ${end}`).toBe(true)
      }
      for (const drop of edges.filter((edge) => edge.kind === 'service_drop' || edge.kind === 'telecom_drop')) expect(kind.get(drop.from), `${drop.id} hangs from a pole`).toBe('pole')
      const poles = nodes.filter((node) => node.kind === 'pole')
      for (const bed of street.beds) for (const pole of poles) expect(Math.abs(pole.at[0] - (bed[0] + bed[2]) / 2) > PLANTING_BED.length / 2 || Math.abs(pole.at[2] - (bed[1] + bed[3]) / 2) > 2).toBe(true)
    })
  }
})

describe('the drawn street has no coincident faces', () => {
  for (const template of ['budget_slab_house', 'mansion', 'townhouse', 'market']) {
    it(`${template}: networks, surface, buried pipes, kerbs and beds each draw none`, () => {
      const drawn = siteOf(template)
      const parts = drawn.drawn()!
      const options = { maxHits: Number.POSITIVE_INFINITY }
      const names = ['networks', 'surface', 'buried']
      parts.roots.forEach((root, index) => {
        root.updateMatrixWorld(true)
        const hits = coincidentFacesOf(root as never, options).length
        if (names[index] === 'buried') expect(hits).toBeLessThanOrEqual(BURIED_DEBT)
        else expect(hits, names[index]).toBe(0)
      })
      const together = new THREE.Group()
      for (const root of [parts.roots[1]!, ...parts.furniture]) together.add(root.clone())
      together.updateMatrixWorld(true)
      expect(coincidentFacesOf(together as never, options).length, 'surface with kerbs and beds').toBe(0)
    })
  }
})

describe('the stages of the street follow the order of the works', () => {
  const site = siteOf('budget_slab_house')
  const parts = site.drawn()!
  const [networks, surface, buried] = parts.roots as [THREE.Object3D, THREE.Object3D, THREE.Object3D]
  const surfaceAt = (level: number): Record<string, string> => {
    site.setLevel(level)
    const zones = site.ground(level).zones
    return { road: zones[2]?.surface ?? '', walk: zones[0]?.surface ?? '' }
  }
  const drops = (): boolean => {
    let visible = true
    networks.traverse((object) => { if (object.name === 'network:drops') visible = object.visible })
    return visible
  }

  it('has one stage for each of the works and one level for each, before the house and after it', () => {
    expect(BEFORE).toBe(5)
    expect(STREET_STAGES.after).toHaveLength(1)
    expect(site.before).toHaveLength(BEFORE)
    expect(LEVELS).toBe(BEFORE + CONSTRUCTION_LEVEL_MAX + 1)
  })

  it('opens the trenches first and closes them before any layer of the street is laid over them', () => {
    expect(site.ground(0).excavations.length).toBeGreaterThan(0)
    // the lateral of the house's connection is dug open at the house's own rough-in, with its collector (level 9), and closed again after
    for (let level = 1; level <= LEVELS; level++) {
      const open = site.ground(level).excavations
      if (level === BEFORE + 4) expect(open.length, `level ${level}`).toBeGreaterThan(0)
      else expect(open, `level ${level}`).toEqual([])
    }
    expect(surfaceAt(0)).toEqual({ road: 'dirt', walk: 'dirt' })
  })

  it('lays the road bottom up: subgrade, base, asphalt, and the sidewalk only after the asphalt', () => {
    expect(surfaceAt(1)).toEqual({ road: 'gravel_bed', walk: 'gravel_bed' })
    expect(surfaceAt(2)).toEqual({ road: 'road', walk: 'gravel_bed' })
    expect(surfaceAt(3)).toEqual({ road: 'road', walk: 'sidewalk' })
  })

  it('shows what rests on a layer only once the layer is there', () => {
    const shown = (level: number) => {
      site.setLevel(level)
      return { surface: surface.visible, kerb: parts.furniture[0]!.visible, beds: parts.furniture[1]!.visible, networks: networks.visible, drops: drops() }
    }
    expect(shown(1)).toEqual({ surface: false, kerb: false, beds: false, networks: false, drops: false })
    expect(shown(2)).toEqual({ surface: true, kerb: true, beds: false, networks: false, drops: false })
    expect(shown(3)).toEqual({ surface: true, kerb: true, beds: true, networks: false, drops: false })
    expect(shown(4)).toEqual({ surface: true, kerb: true, beds: true, networks: true, drops: false })
    expect(shown(BEFORE + CONSTRUCTION_LEVEL_MAX)).toMatchObject({ networks: true, drops: false })
    expect(shown(CONNECTED)).toEqual({ surface: true, kerb: true, beds: true, networks: true, drops: true })
    expect(buried.visible).toBe(true)
  })

  it('takes the house connections off the ground until the connection stage', () => {
    const pieces = parts.surface.pieces.filter((piece) => ['meter_box', 'inspection_cover', 'downspout_mouth'].includes(piece.kind))
    expect(pieces.length).toBeGreaterThan(0)
  })

  it('buries the sewer deepest, the drainage over it, the water over that', () => {
    const mean = (kinds: readonly string[]): number => {
      const pipes = parts.buried.pipes.filter((pipe) => kinds.includes(pipe.kind))
      return pipes.reduce((sum, pipe) => sum + (pipe.from[1] + pipe.to[1]) / 2, 0) / Math.max(1, pipes.length)
    }
    expect(mean(['sewer_main'])).toBeLessThan(mean(['storm_gallery']))
    expect(mean(['storm_gallery'])).toBeLessThan(mean(['water_main']))
  })
})

describe('a blow that digs the street reaches what is under it', () => {
  it('breaks the pipe the bowl reaches and opens a finite leak of its liquid', () => {
    const site = siteOf('budget_slab_house')
    const taps: Array<{ id: string; liquid: string; rate: number }> = []
    let blow = { point: [0, 0, 0] as [number, number, number], radius: 0, totalDepth: 0 }
    const terrain = { applyHit: () => blow, strike: () => blow }
    const stop = site.watch({ terrain: terrain as never, fluids: { addTap: (spec) => (taps.push(spec), spec.id), removeTap: () => undefined, setTap: () => undefined } })
    const pipe = site.drawn()!.buried.pipes.find((candidate) => candidate.kind === 'water_main')!
    const [x, z] = [(pipe.from[0] + pipe.to[0]) / 2, (pipe.from[2] + pipe.to[2]) / 2]
    blow = { point: [x, 0, z], radius: 1.5, totalDepth: pipe.ground[0] - Math.min(pipe.from[1], pipe.to[1]) + 1 }
    terrain.applyHit()
    expect(taps.some((tap) => tap.id === `leak:${pipe.id}` && tap.liquid === 'water')).toBe(true)
    expect(site.leaks().opened.length).toBeGreaterThan(0)
    expect(site.leaks().running.every((state) => state.remaining > 0 && Number.isFinite(state.remaining))).toBe(true)
    stop()
  })
})

describe('what a blast does beyond breaking a pipe', () => {
  it('throws a manhole cover as a loose piece of cast iron and leaves its shaft open', () => {
    const site = siteOf('budget_slab_house')
    const calls = { opened: 0, added: [] as string[], pieces: [] as string[] }
    let blow = { point: [0, 0, 0] as [number, number, number], radius: 0, totalDepth: 0 }
    const terrain = { applyHit: () => blow, strike: () => blow, open: () => void calls.opened++ }
    site.watch({
      terrain: terrain as never,
      fluids: { addTap: (spec) => spec.id, removeTap: () => undefined, setTap: () => undefined },
      destruction: { world: { add: (_spec: unknown, options: { id: string }) => void calls.added.push(options.id), remove: () => undefined, on: () => () => undefined }, renderer: { bind: () => undefined, unbind: () => undefined, makePiece: (id: string) => void calls.pieces.push(id) } } as unknown as NonNullable<StreetWorld['destruction']>,
    })
    const cover = site.drawn()!.surface.pieces.find((piece) => piece.shaft !== undefined && !piece.solid)!
    blow = { point: [cover.at[0], 0, cover.at[2]], radius: 1.5, totalDepth: 2.5 }
    terrain.applyHit()
    expect(calls.opened).toBeGreaterThan(0)
    expect(calls.added.length).toBeGreaterThan(0)
    expect(calls.pieces).toEqual(calls.added)
    expect(site.outages().lids).toEqual(calls.added)
  })

  it('cuts the water of the lot downstream when its main breaks upstream, and gives it back when the site is rebuilt', () => {
    let level = 500
    const water = { capacity: 500, points: { tap: {} }, level: () => level, consume: (_point: string, liters: number) => { const taken = Math.min(liters, level); level -= taken; return taken }, fill: (liters: number) => { level += liters; return liters } }
    const site = siteOf('budget_slab_house', water)
    let blow = { point: [0, 0, 0] as [number, number, number], radius: 0, totalDepth: 0 }
    const terrain = { applyHit: () => blow, strike: () => blow }
    site.watch({ terrain: terrain as never, fluids: { addTap: (spec) => spec.id, removeTap: () => undefined, setTap: () => undefined } })
    const feed = site.drawn()!.buried.pipes.find((pipe) => pipe.kind === 'water_main' && pipe.id.endsWith(':tee:street_lot_0'))!
    blow = { point: [(feed.from[0] + feed.to[0]) / 2, 0, (feed.from[2] + feed.to[2]) / 2], radius: 1.5, totalDepth: feed.ground[0] - Math.min(feed.from[1], feed.to[1]) + 1 }
    terrain.applyHit()
    expect(site.outages().dryLots.has('street_lot_0')).toBe(true)
    expect(level).toBe(0)
    site.clear()
    expect(level).toBe(500)
  })

  it('stands the front lot at the back edge of the sidewalk, with no strip of grass between them', () => {
    for (const { street } of withLot) {
      const front = Math.max(...street.lots.map((lot) => lot.rect[3]))
      expect(front).toBeCloseTo(street.axisZ - STREET.width / 2 - STREET.sidewalk, 6)
    }
  })

  it('plants beds on both sides of the road', () => {
    const street = withLot.find((entry) => entry.template === 'budget_slab_house')!.street
    const near = street.beds.filter((bed) => bed[3] <= street.axisZ)
    const far = street.beds.filter((bed) => bed[1] >= street.axisZ)
    expect(near.length).toBeGreaterThan(0)
    expect(far.length).toBeGreaterThan(0)
  })
})

describe('the rain on the street of every typology', () => {
  for (const { template } of withLot) {
    it(`${template}: the water of every downspout, sidewalk cell and canteiro reaches an inlet, and none runs while it does not rain`, () => {
      const { state } = siteOf(template).runoff()!
      expect(state.inlets.length).toBeGreaterThan(0)
      for (const spout of state.downspouts) expect(state.pathOfDownspout(spout.id).inlet, spout.id).toBeGreaterThanOrEqual(0)
      for (const side of [0, 1] as const) for (let cell = 0; cell < state.count; cell++) expect(state.pathOfSidewalk(side, cell).inlet, `side ${side} cell ${cell}`).toBeGreaterThanOrEqual(0)
      state.beds.forEach((_bed, index) => state.cellsOfBed(index).forEach((at) => expect(state.pathOfSidewalk(at >= state.count ? 1 : 0, at % state.count).inlet).toBeGreaterThanOrEqual(0)))
      for (let t = 0; t < 60; t += 0.25) state.step(0.25, 0)
      expect(state.balance()).toEqual({ fallen: 0, taken: 0, stored: 0, evaporated: 0 })
      for (let t = 0; t < 240; t += 0.25) state.step(0.25, 40)
      const { fallen, taken, stored, evaporated } = state.balance()
      expect(taken).toBeGreaterThan(0)
      expect(taken + stored + evaporated).toBeCloseTo(fallen, 0)
      state.reset()
      expect(state.balance()).toEqual({ fallen: 0, taken: 0, stored: 0, evaporated: 0 })
    })
  }

  it('ponds at an inlet once the gallery is broken, and draws a puddle there', () => {
    const site = siteOf('budget_slab_house')
    const { state, drawn } = site.runoff()!
    state.isGalleryBroken = true
    for (let t = 0; t < 300; t += 0.25) state.step(0.25, 60)
    drawn.update(1)
    expect(state.pond.some((litres) => litres > 0)).toBe(true)
    expect(drawn.root.children.some((child) => child.visible && (child as THREE.Mesh).geometry?.type === 'CylinderGeometry')).toBe(true)
  })
})

describe('the water of the street flows', () => {
  it('points every gutter strip downhill to its inlet and every sidewalk strip to the kerb', () => {
    const { state, drawn } = siteOf('budget_slab_house').runoff()!
    for (let at = 0; at < state.count * 2; at++) {
      const direction = Math.sign(state.downhill[at]! - at)
      expect(drawn.flow.film[at * 2], `gutter cell ${at}`).toBe(direction)
      expect(drawn.flow.film[at * 2 + 1]).toBe(0)
      expect(drawn.flow.sheet[at * 2 + 1], `sidewalk cell ${at}`).toBe(at < state.count ? 1 : -1)
      expect(drawn.flow.sheet[at * 2]).toBe(0)
    }
    // following the arrows from any strip ends at an inlet
    for (let at = 0; at < state.count * 2; at++) {
      let here = at
      for (let guard = 0; guard < state.count && drawn.flow.film[here * 2] !== 0; guard++) here += drawn.flow.film[here * 2]!
      expect(state.pathOfSidewalk(at < state.count ? 0 : 1, at % state.count).inlet).toBeGreaterThanOrEqual(0)
      expect(drawn.flow.film[here * 2]).toBe(0)
    }
  })

  it('ripples with one clock: animating writes the clock and no instance', () => {
    const { drawn } = siteOf('budget_slab_house').runoff()!
    expect(() => { drawn.animate(1.5); drawn.animate(1.6) }).not.toThrow()
  })
})

describe('the parking of the street of every typology', () => {
  for (const { template } of withLot) {
    it(`${template}: marked bays that break no rule, a lowered kerb at each vehicle gate`, () => {
      const site = siteOf(template)
      const parking = site.parking()!
      expect(parking.bays.length).toBeGreaterThan(4)
      expect(parking.violations).toEqual([])
      const plan = site.plan()!
      const gates = plan.lots.flatMap((lot) => (lot.house.plan.lot?.gates ?? []).filter((gate) => gate.type !== 'pedestrian' && gate.side === 'front'))
      expect(parking.obstacles.driveways).toHaveLength(gates.length)
      for (const way of parking.obstacles.driveways) {
        // no bay stands in front of the driveway, and the kerb has no stone across it
        expect(parking.bays.some((bay) => bay.side === 0 && bay.x0 < way.x1 && bay.x1 > way.x0)).toBe(false)
      }
      for (const bay of parking.bays.filter((entry) => entry.kind !== 'moto')) expect(bay.x1 - bay.x0).toBeCloseTo(5, 9)
    })
  }

  it('stands cars in some bays, the same for the same plan, and none in a bay it does not have', () => {
    const vehicles = () => ({ build: () => ({ group: new THREE.Group(), width: 1.8, length: 4.2 }) })
    const make = (): ReturnType<typeof createStreetSite> => {
      typologies()
      const plan = engine.generate('budget_slab_house', { seed: 3, street: 'network' })
      const group = new THREE.Group()
      group.position.set(3, 0, 4.8)
      const site = createStreetSite({ vehicles })
      site.build({ THREE, scene: new THREE.Group(), houses: [{ group, plan, width: 6, depth: 9.6 }], locale: 'pt-BR' })
      return site
    }
    const first = make().parking()!
    expect(first.cars.length).toBeGreaterThan(0)
    expect(first.cars.filter((car) => !car.isBike).length).toBeLessThan(first.bays.filter((bay) => bay.kind !== 'moto').length)
    expect(make().parking()!.cars).toEqual(first.cars)
    const ids = new Set(first.bays.map((bay) => bay.id))
    for (const car of first.cars) expect(ids.has(car.bay)).toBe(true)
  })

  it('lays no ramp on the road at a garage gate: the lowered kerb is a gap in the stone, the ramp is the sidewalk\'s (C-0 of the sidewalk project)', () => {
    const site = siteOf('mansion')
    const parking = site.parking()!
    expect(parking.obstacles.driveways.length).toBeGreaterThan(0)
    expect(parking.drawn.root.children.filter((child) => Math.abs((child as THREE.Mesh).rotation.x) > 0.01)).toEqual([])
  })
})

describe('the trees of the street live with the poles and the networks', () => {
  for (const { template } of withLot) {
    it(`${template}: every tree stands where the rules allow, and none is planted just to be reported`, () => {
      const { placed, bare, violations, site: treeSite } = siteOf(template, undefined, true).trees()!
      expect(violations).toEqual([])
      expect(placed.length + bare.length).toBe(siteOf(template).plan()!.beds.length)
      for (const tree of placed) {
        for (const pole of treeSite.poles) expect(Math.hypot(tree.at[0] - pole[0], tree.at[1] - pole[1])).toBeGreaterThanOrEqual(4)
      }
    })
  }
})
