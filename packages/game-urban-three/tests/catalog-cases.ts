import { defaultPlantSpec } from '@adatechnology/game-kit-defaults'
import { createUrban, drivewayOf, flickerPhaseOf } from '@adatechnology/game-urban'
import type { TerrainOptions, UrbanBuilder } from '@adatechnology/game-urban'
import * as THREE_NS from 'three'
import { KERB_WIDTH, createPrism, createRoundedBox, createStreetParking, createStreetRunoff, createUrbanTestModule, createUrbanThree, drawKerbs, flickerGroupOf, flickerGroupPhase, flickerLevel, kerbRunsOf } from '../src'
import { fakeDocument } from './fake-dom'
import { networkCases } from './network-cases'
import valley from './fixtures/valley-terrain.json'

/** The pieces of the catalog every catalog test walks (exact golden, z-fighting): built from the package's own lists, so a new piece is in them. */
const kit = createUrban()
const pole = (id: string, b: UrbanBuilder, o: Parameters<ReturnType<typeof kit.poles.get>['build']>[1]): void => kit.poles.get(id).build(b, o)
const PARTS: Record<string, (b: UrbanBuilder) => void> = {
  led_on: (b) => pole('led_double', b, { x: 0, z: 0, on: true }),
  led_rotated: (b) => pole('led_double', b, { x: 4, z: -3, on: true, ry: 0.7 }),
  led_flicker: (b) => pole('led_double', b, { x: 0, z: 0, on: true, ry: 0, flicker: true }),
  concrete_on: (b) => pole('concrete_arm', b, { x: 0, z: 0, dir: 1, on: true }),
  concrete_off: (b) => pole('concrete_arm', b, { x: 0, z: 0, dir: 1, on: false }),
  concrete_transformer: (b) => pole('concrete_arm', b, { x: 0, z: 0, dir: 1, on: true, transformer: true }),
  iron_on: (b) => pole('cast_iron', b, { x: 0, z: 0, on: true }),
  wood_on: (b) => pole('wood_crossarm', b, { x: 0, z: 0, on: true }),
  flood_on: (b) => pole('flood_tower', b, { x: 0, z: 0, on: true }),
  road_x: (b) => kit.streets.road(b, 0, 0, 7, 60, 'x'),
  road_z: (b) => kit.streets.road(b, 10, 5, 6, 42, 'z'),
  walk: (b) => kit.streets.walk(b, 3, 4, 60, 2),
  ground: (b) => kit.streets.ground(b, 0x15181a, 500),
  street_grid: (b) => kit.streets.grid(b, { block: 36, count: 2, width: 10 }),
  block_default: (b) => void kit.block.fill(b, { cx: 0, cz: 0, size: 26, minHeight: 12, maxHeight: 36, lit: 0.05, shop: 0.5 }),
  block_three_by_three: (b) => void kit.block.fill(b, { cx: 30, cz: -20, size: 40, minHeight: 8, maxHeight: 20, k: 3, gap: 0.3, lit: 0.1 }),
  building_alone: (b) => void kit.block.building(b, 0, 0, 12, 14, 20, 0x8a8a86, { lit: 0.2, shop: 1 }),
  fence: (b) => kit.props.fence(b, 0, 0, 9, 4, 1.2, 0x5a4630),
  tent: (b) => kit.props.tent(b, 2, 3, 0.4, 6, 8),
  container: (b) => kit.props.container(b, 3, 0, 4, 0.2, 0x8a3a2a),
  watchtower_plain: (b) => kit.props.watchtower(b, 0, 0, false),
  watchtower_searchlight: (b) => kit.props.watchtower(b, 2, -3, true),
  sandbags: (b) => kit.props.sandbags(b, 0, 0, 10, 'x', 3),
  sandbags_z: (b) => kit.props.sandbags(b, 2, 1, 6, 'z', 2),
  label: (b) => kit.props.label(b, 0, 20, 'CENTRO', 'avenida 2 × 7 m · LED branco a cada 25 m'),
  wires: (b) => kit.props.wires(b, [[0, 0], [10, 2], [28, -1]], 6.9),
}

export type Root = { traverse(f: (o: unknown) => void): void }
export const cases: Array<[string, () => Root]> = []
{
  const THREE = THREE_NS
  const urban = createUrbanThree(THREE, { document: fakeDocument })
  const draw = (run: (b: UrbanBuilder) => void, seed = 7): Root => {
    const b = kit.builder({ seed, budget: 99 })
    run(b)
    return urban.draw(b.scene()).root as Root
  }
  for (const [label, run] of Object.entries(PARTS)) cases.push([`part/${label}`, () => draw(run)])
  // a failing lamp with its own lens (flickerLenses), drawn at a moment its group is dim: the snapshot reads the blinking lens's colour
  const flickering = createUrbanThree(THREE, { document: fakeDocument, flickerLenses: true })
  cases.push([
    'part/led_flicker_lens_dim',
    () => {
      const b = kit.builder({ seed: 7, budget: 99 })
      PARTS.led_flicker!(b)
      const drawn = flickering.draw(b.scene())
      const phase = flickerGroupPhase(flickerGroupOf(flickerPhaseOf(0, 0)))
      let t = 0
      while (flickerLevel(t, phase) === 1) t += 0.01
      drawn.animate(t)
      return drawn.root as Root
    },
  ])
  cases.push([`patterns`, () => draw((b) => void kit.neighbourhoods.composeSampleSheet(b, { ground: { color: 0x1e2124, size: 500 } }))])
  cases.push([`terrain`, () => draw((b) => kit.drawTerrain(b, kit.terrain(valley as unknown as TerrainOptions)))])
  const module = createUrbanTestModule({ locale: 'en', document: fakeDocument, plantSpec: defaultPlantSpec })
  for (const item of module.items('en')) cases.push([`item/${item.id}`, () => item.build(THREE) as Root])
  cases.push([
    `helpers`,
    () => {
      const group = new THREE.Group()
      // side by side: the helpers are shapes to draw, not a piece, and stacked at one point they would overlap each other
      let shelf = 0
      const place = (mesh: InstanceType<typeof THREE.Mesh>, width: number): void => {
        shelf += width / 2 + 1
        mesh.position.x = shelf
        shelf += width / 2
        group.add(mesh)
      }
      for (const [w, h, d, r] of [[1, 1, 1, 0], [2, 0.5, 1, 0.1], [0.4, 1.2, 0.3, 0.05]]) place(new THREE.Mesh(createRoundedBox(THREE, w, h, d, r)), w)
      for (const [w, h, d] of [[1, 1, 1], [6, 2.5, 8], [0.3, 0.2, 2]]) place(new THREE.Mesh(createPrism(THREE, w, h, d)), w)
      return group
    },
  ])
}

// the street's own pieces: kerbs and bed stones, the parking bays with their cars, the water running along the gutters in the rain
const STREET_FRAME = { x0: 0, x1: 80, axisZ: 0, halfRoad: 5, sidewalk: 1.8 } as const
cases.push([
  `street/kerbs`,
  () => {
    const { kerb, beds } = drawKerbs(THREE_NS, { kerbs: [[0, 0, 30, KERB_WIDTH]], beds: [[4, -2, 7, -1], [14, -2, 17, -1]] })
    const group = new THREE_NS.Group()
    group.add(kerb, beds)
    return group as unknown as Root
  },
])
cases.push([
  `street/kerbs-gutter-lowered`,
  () => {
    // both sides of a road: the gutter along each kerb, a vehicle gate's lowered kerb on the first (the full stones leave the gap the tapers fill)
    const way = drivewayOf({ x0: 10, x1: 13.4 })
    const kerbs = kerbRunsOf({ x0: 0, x1: 30, z0: -KERB_WIDTH, z1: 0, gaps: [{ x0: way.x0 - way.kerb.flare, x1: way.x1 + way.kerb.flare }] })
    const { kerb, gutter } = drawKerbs(THREE_NS, {
      kerbs: [...kerbs, [0, 10, 30, 10 + KERB_WIDTH]],
      beds: [],
      lowered: [{ rect: [way.x0, -KERB_WIDTH, way.x1, 0] }],
      gutters: [{ rect: [0, 0, 30, 0.5], kerbAt: 'z0' }, { rect: [0, 9.5, 30, 10], kerbAt: 'z1' }],
    })
    const group = new THREE_NS.Group()
    group.add(kerb, gutter)
    return group as unknown as Root
  },
])
cases.push([
  `street/parking`,
  () => {
    const scene = new THREE_NS.Group()
    createStreetParking({ THREE: THREE_NS, scene, frame: STREET_FRAME, inlets: [[20.5, -5.2]], driveways: [{ x0: 40, x1: 43.6, side: 0 }], seed: 4 })
    return scene as unknown as Root
  },
])
cases.push([
  `street/runoff`,
  () => {
    const scene = new THREE_NS.Group()
    const run = createStreetRunoff({ THREE: THREE_NS, scene, frame: STREET_FRAME, inlets: [[20.5, -5.2], [60.5, 5.2]], downspouts: [{ at: [30, -6], area: 70 }], wet: { value: 0 }, sky: { value: 1 } })
    for (let t = 0; t < 60; t += 0.25) run.step(0.25, 40, 0.8, 0.3)
    return scene as unknown as Root
  },
])

// the networks by day and at night with failing lamps (spec 011, T2.8d)
cases.push(...networkCases(THREE_NS))
