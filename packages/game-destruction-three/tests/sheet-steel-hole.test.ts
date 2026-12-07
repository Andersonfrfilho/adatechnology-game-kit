import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const STEEL = MATERIALS.find((m) => m.id === 'steel')!
const WHITE_PAINT = 0xeceeee
const DARK_PAINT = 0x2a3a4a
const DIAMETER = 0.009

/** Luminance on the sRGB channels as the eye compares two tones side by side (0..1). */
const luminance = (hex: number): number => (0.2126 * ((hex >> 16) & 0xff) + 0.7152 * ((hex >> 8) & 0xff) + 0.0722 * (hex & 0xff)) / 255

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

const front = (panel: THREE.Mesh): THREE.Mesh[] => (panel.children as THREE.Mesh[]).filter((d) => d.position.z > 0)
const holeOf = (panel: THREE.Mesh): THREE.Mesh => front(panel).find((d) => d.renderOrder === 2)!
const rimOf = (panel: THREE.Mesh): THREE.Mesh => front(panel).find((d) => d.renderOrder === 1)!
const colorOf = (mesh: THREE.Mesh): number => (mesh.material as THREE.MeshBasicMaterial).color.getHex()

describe('a round through painted sheet steel looks like a bullet hole, not a punched dot', () => {
  it('the hole has the petalled outline of torn sheet, not a perfect circle', () => {
    const hole = holeOf(shootPanel(WHITE_PAINT))
    expect(hole).toBeDefined()
    const p = hole.geometry.getAttribute('position')
    const radii = Array.from({ length: p.count - 1 }, (_, i) => Math.hypot(p.getX(i + 1), p.getY(i + 1)))
    expect(Math.max(...radii) / Math.min(...radii)).toBeGreaterThan(1.2)
  })

  it('on white paint the rim round the hole stands out from the paint (the dark wipe of the round)', () => {
    const rim = rimOf(shootPanel(WHITE_PAINT))
    expect(rim).toBeDefined()
    expect(Math.abs(luminance(colorOf(rim)) - luminance(WHITE_PAINT))).toBeGreaterThan(0.2)
  })

  it('on dark paint the rim is the bright bare steel the paint came off', () => {
    const rim = rimOf(shootPanel(DARK_PAINT))
    expect(colorOf(rim)).toBe(STEEL.visual?.innerColor ?? 0xc4c8cc)
    expect(luminance(colorOf(rim)) - luminance(DARK_PAINT)).toBeGreaterThan(0.2)
  })
})
