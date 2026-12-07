import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createVfx } from '@adatechnology/game-vfx'
import { createDestructionRenderer } from '../src/renderer'
import { isFlatLayer } from '../src/flat-layer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/**
 * An oven door: a steel slab with a window pane drawn as a plane 2.5 mm in front of it, both meshes of the one part `door` (docs/checklist-ajustes.md §5, "tiro na
 * porta do forno deixa a porta toda branca"). The dent of a round widens to reach the pane's four corners; the old renderer dented the pane as a shell of its own,
 * by its four corners, and it sank behind the slab away from the hit. A mesh with no thickness is a layer laid on the body: it follows the body's surface.
 */
function door() {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), onSound: () => {}, vfx: createVfx() })
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.04), new THREE.MeshStandardMaterial())
  slab.position.set(0, 0.36, -0.02)
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.36), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.35 }))
  pane.position.set(0, 0.355, 0.0025)
  const root = new THREE.Group()
  root.add(slab, pane)
  scene.add(root)
  root.updateMatrixWorld(true)
  world.addObject('stove', [partState('door', 'steel')], [['door']])
  renderer.bind('stove', root, { parts: { door: [slab, pane] } })
  return { world, renderer, slab, pane }
}

/** The z of the first face a ray straight down -z meets at (x, y), and on which mesh. */
const firstAt = (meshes: THREE.Mesh[], x: number, y: number): THREE.Mesh | undefined =>
  new THREE.Raycaster(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1)).intersectObjects(meshes, false)[0]?.object as THREE.Mesh | undefined

describe('a flat layer on a part follows the body under a dent', () => {
  it('a plane is a flat layer, a box is not', () => {
    expect(isFlatLayer(new THREE.PlaneGeometry(1, 1))).toBe(true)
    expect(isFlatLayer(new THREE.CircleGeometry(1, 12).rotateX(0.7).rotateY(0.3))).toBe(true)
    expect(isFlatLayer(new THREE.BoxGeometry(1, 1, 0.001))).toBe(false)
  })

  it('the window pane of a door stays in front of the slab everywhere a round did not land', () => {
    const { world, renderer, slab, pane } = door()
    const shots: Array<[number, number]> = [[0.027, 0.401], [0.08, 0.43], [-0.08, 0.28], [0.08, 0.28], [-0.08, 0.43]]
    for (const [x, y] of shots) {
      world.emit({ type: 'dent', object: 'stove', part: 'door', worldPoint: [x, y, 0.0025], dent: { point: [x, y, 0.0025], normal: [0, 0, 1], radius: 0.027, depth: 0.0105 } })
      renderer.update(0.016)
    }
    const lost: string[] = []
    for (let x = -0.198; x <= 0.198; x += 0.033) {
      for (let y = 0.177; y <= 0.533; y += 0.0297) {
        if (shots.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < 0.05)) continue
        if (firstAt([slab, pane], x, y) !== pane) lost.push(`${x.toFixed(3)},${y.toFixed(3)}`)
      }
    }
    expect(lost).toEqual([])
  })
})
