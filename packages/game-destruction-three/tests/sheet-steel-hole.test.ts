import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import type { PunctureData } from '../src/sheet-puncture'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const STEEL = MATERIALS.find((m) => m.id === 'steel')!
const WHITE_PAINT = 0xeceeee
const DARK_PAINT = 0x2a3a4a
const DIAMETER = 0.009

/** Luminance on the sRGB channels as the eye compares two tones side by side (0..1). */
const luminance = (hex: number): number => (0.2126 * ((hex >> 16) & 0xff) + 0.7152 * ((hex >> 8) & 0xff) + 0.0722 * (hex & 0xff)) / 255
const spread = (radii: ArrayLike<number>): number => Math.max(...Array.from(radii)) / Math.min(...Array.from(radii))

/** A panel of sheet steel (an appliance's side) painted `paint`, bound to the part `side`, shot through at its middle. */
function shootPanel(paint: number): THREE.Mesh {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  world.materials.set('steel', STEEL)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
  world.addObject('washer', [partState('side', 'steel')])
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.0012), new THREE.MeshStandardMaterial({ color: paint }))
  panel.position.set(0, 0.4, 0)
  const root = new THREE.Group()
  root.add(panel)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('washer', root, { parts: { side: panel } })
  world.emit({ type: 'hole', object: 'washer', part: 'side', hole: { point: [0, 0.4, 0.0006], normal: [0, 0, 1], diameter: DIAMETER, through: true }, worldPoint: [0, 0.4, 0.0006], exitPoint: [0, 0.4, -0.0006], time: 1 })
  renderer.update(0.016)
  return panel
}

const punctureOf = (panel: THREE.Mesh): THREE.Mesh | undefined => (panel.children as THREE.Mesh[]).find((d) => d.position.z > 0 && d.userData.puncture !== undefined)

describe('a round through painted sheet steel looks like a bullet hole in sheet metal, not a flat disc with a dot', () => {
  it('one mark: the hole torn into petals bent in, the paint chipped off round it in a narrow ring that is not a perfect circle, nothing else drawn over it', () => {
    const panel = shootPanel(WHITE_PAINT)
    const mark = punctureOf(panel)
    expect(mark, 'a puncture mark on the face the round came in by').toBeDefined()
    const data = mark!.userData.puncture as PunctureData
    // petals: the lip reaches into the hole at their tips and back to the full radius between them (short ones: the hole stays the round's, `sheet-puncture.test.ts`)
    expect(spread(data.lip)).toBeGreaterThan(1.2)
    // the chipped paint is a ring past the wipe, true to within a jag (`sheet-puncture.test.ts` holds how round), never a compass-drawn circle
    expect(spread(data.chips)).toBeGreaterThan(1.02)
    expect(Math.min(...Array.from(data.chips))).toBeGreaterThan(1.2)
    // no flat round patch nor round disc on the entry face besides it
    const front = (panel.children as THREE.Mesh[]).filter((d) => d.position.z > 0)
    expect(front.filter((d) => d.geometry instanceof THREE.CircleGeometry)).toEqual([])
    expect(front).toHaveLength(1)
    // wider than the round, so it reads from a metre away
    expect(Math.max(...Array.from(data.chips)) * DIAMETER * 0.5).toBeGreaterThan(DIAMETER * 0.75)
  })

  it('on white paint the bare metal and the hole stand out from the paint', () => {
    const data = punctureOf(shootPanel(WHITE_PAINT))!.userData.puncture as PunctureData
    expect(data.paint).toBe(WHITE_PAINT)
    expect(luminance(data.paint) - luminance(data.bare)).toBeGreaterThan(0.2)
    expect(luminance(data.hole)).toBeLessThan(0.1)
  })

  it('on dark paint the bare metal is the bright steel the paint came off', () => {
    const data = punctureOf(shootPanel(DARK_PAINT))!.userData.puncture as PunctureData
    expect(data.bare).toBe(STEEL.visual?.innerColor ?? 0xc4c8cc)
    expect(luminance(data.bare) - luminance(DARK_PAINT)).toBeGreaterThan(0.2)
  })

  it('the mark carries the tones: the hole black in the middle, bent metal on the petals, the paint at its outer edge', () => {
    const mark = punctureOf(shootPanel(WHITE_PAINT))!
    const colors = mark.geometry.getAttribute('color')
    const middle = new THREE.Color(colors.getX(0), colors.getY(0), colors.getZ(0)).getHex()
    expect(luminance(middle)).toBeLessThan(0.1)
    const last = colors.count - 1
    expect(new THREE.Color(colors.getX(last), colors.getY(last), colors.getZ(last)).getHex()).toBe(WHITE_PAINT)
  })
})
