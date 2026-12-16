import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS } from '@adatechnology/game-destruction'
import { bulletHoleShape, EXIT_SPREAD, holeMarkGeometry, holeMarkMaterial, type HoleStyle } from '@adatechnology/game-vehicles'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const STEEL = MATERIALS.find((m) => m.id === 'steel')!
const DIAMETER = 0.009

/** A panel of sheet steel (a gate leaf, an appliance's side) bound to the part `side`, shot at its middle by a round going `direction` with `energyLeft`. */
function shootPanel(shot: { through?: boolean; direction?: [number, number, number]; energyLeft?: number } = {}): THREE.Mesh {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  world.materials.set('steel', STEEL)
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
  world.addObject('gate', [partState('side', 'steel')])
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.0012), new THREE.MeshStandardMaterial({ color: 0x2a3a4a }))
  panel.position.set(0, 0.4, 0)
  const root = new THREE.Group()
  root.add(panel)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('gate', root, { parts: { side: panel } })
  const through = shot.through ?? true
  world.emit({
    type: 'hole', object: 'gate', part: 'side', hole: { point: [0, 0.4, 0.0006], normal: [0, 0, 1], diameter: DIAMETER, through }, worldPoint: [0, 0.4, 0.0006],
    ...(through ? { exitPoint: [0, 0.4, -0.0006] as [number, number, number] } : {}), ...(shot.direction ? { direction: shot.direction } : {}), ...(shot.energyLeft === undefined ? {} : { energyLeft: shot.energyLeft }), time: 1,
  })
  renderer.update(0.016)
  return panel
}

const marksOf = (panel: THREE.Mesh): THREE.Mesh[] => (panel.children as THREE.Mesh[]).filter((d) => d.userData.bulletMark !== undefined)

describe('a round through sheet steel is the kit\'s bullet mark of a vehicle skin, not a mark of its own', () => {
  it('the entry is one mark on the face and the exit one on the back, nothing else drawn over them', () => {
    const panel = shootPanel()
    const marks = marksOf(panel)
    expect(marks).toHaveLength(2)
    expect(panel.children).toHaveLength(2)
    expect(marks.filter((m) => m.position.z > 0)).toHaveLength(1)
    expect(marks.filter((m) => m.position.z < 0)).toHaveLength(1)
  })

  it('draws with the disc and the material of the car\'s hole (same geometry object, same material object for the style), so the two cannot diverge', () => {
    const marks = marksOf(shootPanel())
    const entry = marks.find((m) => m.position.z > 0)!
    const exit = marks.find((m) => m.position.z < 0)!
    expect(entry.geometry).toBe(holeMarkGeometry(THREE))
    expect(entry.material).toBe(holeMarkMaterial({ THREE, document: globalThis.document }, 'steel', entry.userData.bulletMark as HoleStyle))
    expect(exit.userData.bulletMark).toBe('exit')
    expect(exit.material).toBe(holeMarkMaterial({ THREE, document: globalThis.document }, 'steel', 'exit'))
  })

  it('is the size and style the car\'s `bulletHoleShape` gives that round, and the exit the car\'s EXIT_SPREAD bores wide', () => {
    const marks = marksOf(shootPanel({ direction: [0, 0, -1], energyLeft: 100 }))
    const shape = bulletHoleShape({ caliberMm: DIAMETER * 1000, energy: 100, cosIncidence: 1, through: true, material: 'steel', boreDiameter: DIAMETER })
    const entry = marks.find((m) => m.position.z > 0)!
    const exit = marks.find((m) => m.position.z < 0)!
    expect(entry.userData.bulletMark).toBe(shape.style)
    expect(entry.scale.y * 2).toBeCloseTo(Math.max(0.004, shape.markDiameter), 6)
    expect(exit.scale.y * 2).toBeCloseTo(DIAMETER * EXIT_SPREAD, 6)
  })

  it('a round that stops in the sheet leaves a dimple, one at a slant a gouge, as on a car door', () => {
    expect(marksOf(shootPanel({ through: false }))[0]!.userData.bulletMark).toBe('dimple')
    const slant = marksOf(shootPanel({ direction: [0.95, 0, -0.3] }))
    expect(slant.find((m) => m.position.z > 0)!.userData.bulletMark).toBe('gouge')
  })
})
