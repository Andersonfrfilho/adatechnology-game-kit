import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { MATERIALS, TEAR_CALIBERS } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '../src/renderer'
import { TEAR_SIDES } from '../src/cloth-tear'
import { CRATER_SIZE } from '../src/crater-look'
import { FakeWorld, mat, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const FOAM = MATERIALS.find((m) => m.id === 'foam')!
const FABRIC = MATERIALS.find((m) => m.id === 'fabric')!
const CLOTH = 0x4a6b8a

/** A cushion of foam 0.6 x 0.15 x 0.6 m drawn in the blue of its cloth cover, bound to the part `seat`; and a plastered wall bound to `wall`. */
function setup() {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  world.materials.set('foam', FOAM)
  world.materials.set('fabric', FABRIC)
  world.materials.set('plaster_coat', mat('plaster_coat', { fracture: 'crumble' }))
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
  world.addObject('sofa', [partState('seat', 'foam')])
  world.addObject('w', [partState('wall', 'brick')])
  world.coats.set('sofa/seat', [{ material: 'fabric', thickness: 0.002, faces: 'all' }])
  world.coats.set('w/wall', [{ material: 'plaster_coat', thickness: 0.015, faces: 'both' }])
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.15, 0.6), new THREE.MeshStandardMaterial({ color: CLOTH }))
  seat.position.set(0, 0.075, 0)
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 0.2), new THREE.MeshStandardMaterial({ color: 0xcfc8b8 }))
  wall.position.set(5, 1.05, 0)
  for (const [id, mesh, part] of [['sofa', seat, 'seat'], ['w', wall, 'wall']] as const) {
    const root = new THREE.Group()
    root.add(mesh)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(id, root, { parts: { [part]: mesh } })
  }
  return { world, renderer, seat, wall }
}

type TearData = { radii: Float32Array; cloth: number; rim: number; core: number }
const tearOf = (mesh: THREE.Mesh): THREE.Mesh => mesh.children.find((c) => c.userData.tear !== undefined) as THREE.Mesh
const luminance = (hex: number): number => {
  const c = new THREE.Color(hex)
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
}
/** A spall of the fabric cover on the top of the seat, as the world sends it (the coat's material with it). */
const spall = (area: number, time: number) => ({ type: 'spall' as const, object: 'sofa', part: 'seat', layer: 0, point: [0.1, 0.15, 0.05] as [number, number, number], area, normal: [0, 1, 0] as [number, number, number], time })

describe('a round tears the cloth cover of a cushion: a ragged tear with the foam inside, not a flat disc', () => {
  it('draws a non-circular outline, a rim darker than the cloth and the foam inside it', () => {
    const { world, renderer, seat } = setup()
    world.emit(spall(Math.PI * 0.006 ** 2, 1))
    renderer.update(0.016)
    const tear = tearOf(seat)
    expect(tear).toBeDefined()
    const data = tear.userData.tear as TearData
    expect(data.radii).toHaveLength(TEAR_SIDES)
    const min = Math.min(...data.radii)
    const max = Math.max(...data.radii)
    expect(max / min).toBeGreaterThan(1.25)
    expect(luminance(data.rim)).toBeLessThan(0.6 * luminance(CLOTH))
    expect(data.cloth).toBe(CLOTH)
    expect(data.core).toBe(FOAM.visual!.innerColor)
    // the vertex colours are the core's (lit and shaded, porous) and the rim's: never a flat colour
    const colors = tear.geometry.getAttribute('color')
    const tones = new Set<string>()
    for (let i = 0; i < colors.count; i++) tones.add(`${colors.getX(i).toFixed(3)},${colors.getY(i).toFixed(3)},${colors.getZ(i).toFixed(3)}`)
    expect(tones.size).toBeGreaterThan(20)
    // drawn under the holes, over the face, with polygon offset (CLAUDE.md §13)
    expect(tear.renderOrder).toBe(1)
    expect((tear.material as THREE.MeshBasicMaterial).polygonOffset).toBe(true)
    expect(tear.position.y).toBeGreaterThan(0.075)
  })

  it('a second, bigger tear at the same place replaces the first and grows from its outline, not as a scaled copy', () => {
    const { world, renderer, seat } = setup()
    world.emit(spall(Math.PI * 0.006 ** 2, 1))
    renderer.update(0.016)
    const first = (tearOf(seat).userData.tear as TearData).radii.slice()
    world.emit(spall(Math.PI * 0.0085 ** 2, 2))
    renderer.update(0.016)
    const tears = seat.children.filter((c) => c.userData.tear !== undefined)
    expect(tears).toHaveLength(1)
    const second = (tears[0]!.userData.tear as TearData).radii
    for (let i = 0; i < TEAR_SIDES; i++) expect(second[i]!).toBeGreaterThanOrEqual(first[i]! - 1e-9)
    const ratios = Array.from(second, (r, i) => r / first[i]!)
    expect(Math.max(...ratios) - Math.min(...ratios)).toBeGreaterThan(0.1)
    expect(renderer.stats().decals).toBe(1)
  })

  it('a round through the foam leaves a small ragged hole of its size, not a round dot', () => {
    const { world, renderer, seat } = setup()
    world.emit({ type: 'hole', object: 'sofa', part: 'seat', hole: { point: [0.1, 0.15, 0.05], normal: [0, 1, 0], diameter: 0.0056, through: true }, worldPoint: [0.1, 0.15, 0.05] })
    renderer.update(0.016)
    const hole = seat.children[0] as THREE.Mesh
    expect(hole.geometry).not.toBeInstanceOf(THREE.CircleGeometry)
    const p = hole.geometry.getAttribute('position')
    const radii = Array.from({ length: p.count - 1 }, (_, i) => Math.hypot(p.getX(i + 1), p.getY(i + 1)))
    expect(Math.max(...radii) / Math.min(...radii)).toBeGreaterThan(1.2)
    expect(hole.scale.x).toBeCloseTo(0.0056 * 0.5 * 1.25, 6)
  })

  it('a plaster coat that comes off flakes off as a ragged patch of the core, never a tear, as large as the world says give or take the shot', () => {
    const { world, renderer, wall } = setup()
    world.emit({ type: 'spall', object: 'w', part: 'wall', layer: 0, point: [5.3, 1.2, 0.1], area: 0.0113 })
    world.emit({ type: 'spall', object: 'w', part: 'wall', layer: 0, point: [4.7, 1.2, 0.1], area: 0.0113 })
    renderer.update(0.016)
    expect(wall.children).toHaveLength(2)
    const radius = Math.sqrt(0.0113 / Math.PI)
    for (const patch of wall.children as THREE.Mesh[]) {
      // plaster flakes off ragged (bugs-rua R34), with no frayed rim of a tear
      expect(patch.geometry).not.toBeInstanceOf(THREE.CircleGeometry)
      expect(patch.userData.tear).toBeUndefined()
      expect((patch.material as THREE.MeshBasicMaterial).color.getHex()).toBe(0xb8693f)
      expect(patch.scale.x).toBeGreaterThanOrEqual(radius * CRATER_SIZE[0] - 1e-9)
      expect(patch.scale.x).toBeLessThanOrEqual(radius * CRATER_SIZE[1] + 1e-9)
    }
  })
})

describe('a round tears a cover drawn as a part of its own as it tears a cover coat', () => {
  it('a hole in a fabric part with no coat draws the ragged tear of its own cloth, as wide as the round tears, with the round\'s hole in it', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    world.materials.set('fabric', FABRIC)
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    world.addObject('chair', [partState('cover', 'fabric')])
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.01), new THREE.MeshStandardMaterial({ color: CLOTH }))
    const root = new THREE.Group()
    root.add(cover)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('chair', root, { parts: { cover } })
    world.emit({ type: 'hole', object: 'chair', part: 'cover', hole: { point: [0.05, 0.02, 0.005], normal: [0, 0, 1], diameter: 0.009, through: true }, worldPoint: [0.05, 0.02, 0.005], exitPoint: [0.05, 0.02, -0.005] })
    renderer.update(0.016)
    const tears = cover.children.filter((c) => c.userData.tear !== undefined)
    // entry and exit
    expect(tears).toHaveLength(2)
    for (const tear of tears) {
      const data = tear.userData.tear as TearData
      expect(Math.max(...data.radii)).toBeGreaterThanOrEqual(0.009 * TEAR_CALIBERS * 0.9)
      expect(data.cloth).toBe(CLOTH)
      expect(luminance(data.rim)).toBeLessThan(0.6 * luminance(CLOTH))
    }
    // and the round's own ragged hole over each
    expect(cover.children.filter((c) => c.userData.tear === undefined)).toHaveLength(2)
  })

  it('a foam part with a cloth coat tears once, by the coat\'s spall, not again by the hole', () => {
    const { world, renderer, seat } = setup()
    world.emit({ type: 'hole', object: 'sofa', part: 'seat', hole: { point: [0.1, 0.15, 0.05], normal: [0, 1, 0], diameter: 0.009, through: false }, worldPoint: [0.1, 0.15, 0.05] })
    renderer.update(0.016)
    expect(seat.children.filter((c) => c.userData.tear !== undefined)).toHaveLength(0)
  })
})
