import { hashText, snapshotScene } from '@adatechnology/golden-tool'
import type { GoldenRecord } from '@adatechnology/golden-tool'
import { createUrban } from '@adatechnology/game-urban'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { createUrbanThree } from '../src'
import { fakeDocument } from './fake-dom'
import goldenFile from './fixtures/team-golden/urban-patterns.json'

const golden = goldenFile as unknown as GoldenRecord
type Event = { type: string; data: Record<string, unknown> }
const events = golden.events as unknown as Event[]
const eventOf = (type: string): Event['data'] => {
  const found = events.find((event) => event.type === type)
  if (!found) throw new Error(`The golden has no ${type} event`)
  return found.data
}

const round = (list: readonly (readonly unknown[])[]): unknown[][] => list.map((entry) => entry.map((value) => (typeof value === 'number' ? Math.round(value * 1e4) / 1e4 : value)))
const itemRows = (items: readonly { x: number; y: number; z: number; width: number; height: number; depth: number; color: number; rx: number; ry: number; rz: number }[]) =>
  items.map((i) => [i.x, i.y, i.z, i.width, i.height, i.depth, i.color, i.rx, i.ry, i.rz])
const windowRows = (windows: readonly { x: number; y: number; z: number; ry: number; width: number; height: number }[]) => windows.map((w) => [w.x, w.y, w.z, w.ry, w.width, w.height])

/** The fields of a node, material and light the surface reads (each is absent on the nodes that do not have it). */
type SurfaceNode = THREE.Object3D & {
  material?: THREE.Material & { roughness?: number; metalness?: number; flatShading?: boolean }
  isLight?: boolean
  color: THREE.Color
  intensity?: number
  distance?: number
  decay?: number
  angle?: number
  penumbra?: number
  count?: number
}

function surfaceOf(root: THREE.Object3D): { nodes: number; hash: string } {
  const extra: unknown[][] = []
  root.traverse((object) => {
    const node = object as SurfaceNode
    const material = node.material
    extra.push([
      node.type,
      node.castShadow ? 1 : 0,
      node.receiveShadow ? 1 : 0,
      material ? [material.type, material.roughness, material.metalness, material.flatShading ? 1 : 0, material.transparent ? 1 : 0, material.side, material.depthWrite ? 1 : 0].join(':') : '',
      node.isLight ? [node.color.getHex(), node.intensity, node.distance, node.decay, node.angle, node.penumbra].join(':') : '',
      node.count ?? '',
    ])
  })
  return { nodes: extra.length, hash: hashText(JSON.stringify(extra)) }
}

/** The page's tree colours: its trunk, the greens of its pines (cones) and of its ball trees (dodecahedra). */
const TREE_TRUNK = ':3a2a1c:'
const TREE_GREENS = ['1f3324', '24382a', '1b2d20', '34452a', '3d4a2c', '2f3d26']
const isTreeTop = (line: string | undefined): boolean =>
  line !== undefined && (line.includes('geo:ConeGeometry') || line.includes('geo:DodecahedronGeometry')) && TREE_GREENS.some((green) => line.includes(`:${green}:`))
/** The page's lines less its trees: a trunk (a cylinder of the trunk's brown) under its cones or its ball. The kit plants species of the vegetation SDK and draws no tree of its own (owner, 2026-12-07). */
const withoutTrees = (lines: readonly string[]): string[] =>
  lines.filter((line, index) => !isTreeTop(line) && !(line.includes('geo:CylinderGeometry') && line.includes(TREE_TRUNK) && isTreeTop(lines[index + 1])))
/** How many lines the page's 10 pines (a trunk and two cones) and 8 ball trees (a trunk and a ball) take. */
const TREE_LINES = 10 * 3 + 8 * 2
/**
 * The surface of the sheet less the page's trees (re-recorded 2026-12-07, when the kit stopped drawing trees): the page's surface is one hash over every node, so
 * the trees cannot be taken out of it. The node count still comes from the page.
 */
const SURFACE_WITHOUT_TREES = '76265579'

describe('the sample sheet of neighbourhood patterns against the Galeria do Vale Cinzento', () => {
  const kit = createUrban()
  const b = kit.builder({ seed: 7 })
  // the page's tree took one draw from the random to pick its green; this stand-in plants nothing and takes that draw, so the rest of the sheet is the page's
  const sheet = kit.neighbourhoods.composeSampleSheet(b, { ground: { color: 0x1e2124, size: 500 }, providers: { plant: (_request, builder) => void builder.random() } })
  const scene = b.scene()
  const drawn = createUrbanThree(THREE, { document: fakeDocument, standOut: false }).draw(scene)

  it('draws the same scene less the trees: every object, geometry, material and transform', () => {
    const expected = withoutTrees(golden.scenes.sample_sheet?.lines ?? [])
    expect(expected.length).toBe((golden.scenes.sample_sheet?.lines.length ?? 0) - TREE_LINES)
    const got = snapshotScene(drawn.root)
    expect(got.lines.length).toBe(expected.length)
    expect(got.lines).toEqual(expected)
  })

  it('keeps the same lists of instances and windows and the same light budget left', () => {
    const lists = eventOf('lists')
    expect(scene.items.length).toBe(lists.items)
    expect(hashText(JSON.stringify(round(itemRows(scene.items))))).toBe(lists.itemsHash)
    expect(scene.windows.lit.length).toBe(lists.lit)
    expect(hashText(JSON.stringify(round(windowRows(scene.windows.lit))))).toBe(lists.litHash)
    expect(scene.windows.dark.length).toBe(lists.dark)
    expect(hashText(JSON.stringify(round(windowRows(scene.windows.dark))))).toBe(lists.darkHash)
    expect(b.lights.left).toBe(lists.lightBudgetLeft)
  })

  it('draws the same number of times from the random: the next number is the page\'s', () => {
    expect(b.random()).toBeCloseTo(eventOf('after').next as number, 2)
  })

  it('has the shadows, material surface and light settings of the page', () => {
    const surface = eventOf('surface')
    expect(surfaceOf(drawn.root)).toEqual({ nodes: (surface.nodes as number) - TREE_LINES, hash: SURFACE_WITHOUT_TREES })
  })

  it('gives the markers of the page: place, height and the texts of the pins', () => {
    const pins = events.filter((event) => event.type === 'pin').map((event) => event.data)
    const mine = sheet.markers.map((marker) => ({ x: marker.x, y: marker.y, z: marker.z, kind: 'local', label: marker.label, detail: marker.detail }))
    const byLabel = (list: { label: unknown }[]) => [...list].sort((a, c) => String(a.label).localeCompare(String(c.label)))
    expect(byLabel(mine)).toEqual(byLabel(pins as { label: unknown }[]))
  })

  it('tells what it put in each cell', () => {
    expect(sheet.plans.map((plan) => plan.id)).toEqual(['downtown', 'suburb', 'working_class', 'historic_street', 'industrial_port', 'railway_village', 'mountain_resort', 'stilt_village', 'military', 'rural'])
    const by = Object.fromEntries(sheet.plans.map((plan) => [plan.id, plan]))
    expect(by.downtown?.buildings).toHaveLength(8)
    expect(by.downtown?.vehicles).toHaveLength(1)
    expect(by.suburb?.houses).toHaveLength(10)
    expect(by.working_class?.houses).toHaveLength(20)
    expect(by.historic_street?.houses.every((house) => house.typology === 'colonial')).toBe(true)
    expect(by.mountain_resort?.plants.every((plant) => plant.kind === 'pine')).toBe(true)
    expect(by.rural?.plants).toHaveLength(8)
  })
})
