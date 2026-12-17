import * as THREE from 'three'
import { kitOriginOf } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'
import { createVfx } from '@adatechnology/game-vfx'
import { MATERIALS } from '@adatechnology/game-destruction'
import { CRATER_SIZE } from '../src/crater-look'
import { createDestructionRenderer } from '../src/renderer'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/** A wall of concrete 2.4 x 2.1 x 0.2 m facing +z, bound to the part `wall`. */
function setup() {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const sounds: string[] = []
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), onSound: (key) => sounds.push(key) })
  world.addObject('o1', [partState('wall', 'concrete')])
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 0.2), new THREE.MeshStandardMaterial({ color: 0xcfc8b8 }))
  wall.position.set(0, 1.05, 0)
  const root = new THREE.Group()
  root.add(wall)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('o1', root, { parts: { wall } })
  return { scene, world, renderer, wall, sounds }
}

const fragment = (id: string, over: Record<string, unknown> = {}) => ({
  id, part: 'wall', material: 'concrete', shape: 'chunk' as const, center: [0, 1, 0.1] as [number, number, number], size: [0.23, 0.075, 0.2] as [number, number, number],
  rotation: [0, 0, 0, 1] as [number, number, number, number], velocity: [0, 1, 2] as [number, number, number], angularVelocity: [1, 1, 1] as [number, number, number], mass: 1, ...over,
})

describe('spall', () => {
  it('draws a patch of the core colour on the wall face, under the holes, and restore removes it', () => {
    const { world, renderer, wall } = setup()
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [0.3, 1.2, 0.1], area: 0.0113 })
    renderer.update(0.016)
    expect(wall.children).toHaveLength(1)
    const patch = wall.children[0] as THREE.Mesh
    expect(patch.renderOrder).toBe(1)
    expect((patch.material as THREE.MeshBasicMaterial).transparent).toBe(false)
    expect(patch.position.z).toBeGreaterThan(0.1)
    // as large as the world says, a little larger by the shot (crater-look.ts)
    expect(patch.scale.x).toBeGreaterThanOrEqual(Math.sqrt(0.0113 / Math.PI) * CRATER_SIZE[0] - 1e-9)
    expect(patch.scale.x).toBeLessThanOrEqual(Math.sqrt(0.0113 / Math.PI) * CRATER_SIZE[1] + 1e-9)
    expect(renderer.stats().decals).toBe(1)
    renderer.restore('o1')
    expect(wall.children).toHaveLength(0)
  })

  it('puts the patch on the face the point is nearest to, not always the front one', () => {
    const { world, renderer, wall } = setup()
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [0, 1, -0.1], area: 0.01 })
    renderer.update(0.016)
    expect((wall.children[0] as THREE.Mesh).position.z).toBeLessThan(-0.1)
  })

  it('puts the patch on the face the world names, across a thick axis too (the front of a cushion covered all round), not on the thin face', () => {
    const { world, renderer, wall } = setup()
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [1.2, 1, 0.02], area: 0.01, normal: [1, 0, 0] })
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [0.3, 2.1, -0.03], area: 0.01, normal: [0, 1, 0] })
    renderer.update(0.016)
    const [side, top] = wall.children as THREE.Mesh[]
    expect(side!.position.x).toBeGreaterThan(1.2)
    expect(Math.abs(side!.position.z - 0.02)).toBeLessThan(1e-3)
    expect(top!.position.y).toBeGreaterThan(1.05)
    expect(Math.abs(top!.position.z + 0.03)).toBeLessThan(1e-3)
  })
})

describe('a mark on the face as drawn', () => {
  it('goes on the face the renderer drew when the world point is a few millimetres behind it (a coat of plaster thicker than the part)', () => {
    const { world, renderer, wall } = setup()
    // the drawn face is at z 0.1; the world's part ends 4 mm short of it
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [0.3, 1.2, 0.096], area: 0.0113 })
    world.emit({ type: 'hole', object: 'o1', part: 'wall', hole: { point: [0.3, 1.2, 0.096], normal: [0, 0, 1], diameter: 0.009, through: false }, worldPoint: [0.3, 1.2, 0.096] })
    renderer.update(0.016)
    expect(wall.children).toHaveLength(2)
    for (const mark of wall.children) expect(mark.position.z).toBeGreaterThan(0.1)
  })
})

describe('the mark of a round by material', () => {
  /** A board or a tub facing +z, 1 x 1 x 0.05 m, of `material`. */
  const piece = (material: string, color = 0x8a5a2b) => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    world.addObject('o1', [partState('p', material)])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.05), new THREE.MeshStandardMaterial({ color }))
    const root = new THREE.Group()
    root.add(mesh)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('o1', root, { parts: { p: mesh } })
    return { world, renderer, mesh }
  }

  it('wood: the hole has a rim of torn fresh wood under it', () => {
    const { world, renderer, mesh } = piece('wood')
    world.emit({ type: 'hole', object: 'o1', part: 'p', hole: { point: [0, 0, 0.025], normal: [0, 0, 1], diameter: 0.009, through: false }, worldPoint: [0, 0, 0.025] })
    renderer.update(0.016)
    const rim = mesh.children.find((c) => c.renderOrder === 1) as THREE.Mesh
    expect(rim).toBeDefined()
    expect((rim.material as THREE.MeshBasicMaterial).color.getHex()).toBe(0xc99e6a)
    expect(rim.scale.x).toBeGreaterThanOrEqual(0.009 * 1.5 * CRATER_SIZE[0] - 1e-9)
    expect(rim.scale.x).toBeLessThanOrEqual(0.009 * 1.5 * CRATER_SIZE[1] + 1e-9)
    expect(mesh.children.some((c) => c.renderOrder === 2)).toBe(true)
  })

  it('masonry and concrete: the round knocks a crater of fresh broken material out of the face around its hole, about five calibres across', () => {
    const { world, renderer, mesh } = piece('brick', 0xb04a30)
    world.emit({ type: 'hole', object: 'o1', part: 'p', hole: { point: [0, 0, 0.025], normal: [0, 0, 1], diameter: 0.00762, through: false }, worldPoint: [0, 0, 0.025] })
    renderer.update(0.016)
    const crater = mesh.children.find((c) => c.renderOrder === 1) as THREE.Mesh
    expect(crater).toBeDefined()
    // a shade lighter than the brick's core (0xb8693f)
    const color = (crater.material as THREE.MeshBasicMaterial).color
    const core = new THREE.Color(0xb8693f)
    expect(color.r).toBeGreaterThan(core.r)
    expect(color.g).toBeGreaterThan(core.g)
    expect(2 * crater.scale.x).toBeGreaterThan(0.03)
    expect(2 * crater.scale.x).toBeLessThan(0.05)
    expect(mesh.children.some((c) => c.renderOrder === 2)).toBe(true)
    // a pistol round leaves a smaller one, never under 2.4 cm across
    const small = piece('brick', 0xb04a30)
    small.world.emit({ type: 'hole', object: 'o1', part: 'p', hole: { point: [0, 0, 0.025], normal: [0, 0, 1], diameter: 0.004, through: false }, worldPoint: [0, 0, 0.025] })
    small.renderer.update(0.016)
    const least = 2 * (small.mesh.children.find((c) => c.renderOrder === 1) as THREE.Mesh).scale.x
    expect(least).toBeGreaterThanOrEqual(0.024 - 1e-9)
    expect(least).toBeLessThanOrEqual(0.024 * CRATER_SIZE[1] + 1e-9)
    // a wall of units whose drawing breaks its own coat and units (the house's breach, `drawnSpalls`) shows the bricks itself: no coloured crater laid on them
    const drawn = piece('brick', 0xb04a30)
    drawn.mesh.userData.drawnSpalls = ['p']
    drawn.world.emit({ type: 'hole', object: 'o1', part: 'p', hole: { point: [0, 0, 0.025], normal: [0, 0, 1], diameter: 0.00762, through: false }, worldPoint: [0, 0, 0.025] })
    drawn.renderer.update(0.016)
    expect(drawn.mesh.children.some((c) => c.renderOrder === 1 || c.renderOrder === 1.5)).toBe(false)
  })

  it('a plastered pillar shows the crater the round knocked out of the concrete under its plaster, ragged (bugs-rua R34)', () => {
    const { world, renderer, mesh } = piece('concrete', 0xcfc6b8)
    // the kit's concrete: it craters (`hits.ballistic.crater`) where it is bare, and its inside is grey
    world.materials.set('concrete', MATERIALS.find((m) => m.id === 'concrete')!)
    // the part is coated, so the world breaks no crater of its own in the concrete (only the coat's spall); no drawing claims its units (`drawnSpalls`: a
    // pillar of one material has none)
    world.coats.set('o1/p', [{ material: 'plaster', thickness: 0.02, faces: 'both' } as never])
    world.emit({ type: 'hole', object: 'o1', part: 'p', hole: { point: [0, 0, 0.025], normal: [0, 0, 1], diameter: 0.0079, through: false }, worldPoint: [0, 0, 0.025] })
    renderer.update(0.016)
    const crater = mesh.children.find((c) => c.renderOrder === 1) as THREE.Mesh | undefined
    expect(crater, 'a crater of broken concrete under the hole').toBeDefined()
    expect(crater!.geometry).not.toBeInstanceOf(THREE.CircleGeometry)
    // the concrete's own grey, a shade lighter, never the brick's orange
    const color = (crater!.material as THREE.MeshBasicMaterial).color
    expect(Math.abs(color.r - color.b)).toBeLessThan(0.1)
  })

  it('an opaque body draws no crack lines (its damage is chips, holes and dents); glass cracks as far as the event says, in white', () => {
    for (const material of ['ceramic', 'wood', 'concrete']) {
      const body = piece(material, 0xe0ddd6)
      body.world.emit({ type: 'crack', object: 'o1', part: 'p', crack: { point: [0, 0, 0.025], normal: [0, 0, 1], length: 0.4, rays: 7 }, worldPoint: [0, 0, 0.025] })
      body.renderer.update(0.016)
      expect(body.mesh.children.some((c) => (c as THREE.LineSegments).isLineSegments)).toBe(false)
    }
    const pane = piece('glass', 0xffffff)
    pane.world.emit({ type: 'crack', object: 'o1', part: 'p', crack: { point: [0, 0, 0.025], normal: [0, 0, 1], length: 0.4, rays: 7 }, worldPoint: [0, 0, 0.025] })
    pane.renderer.update(0.016)
    const glass = pane.mesh.children.find((c) => (c as THREE.LineSegments).isLineSegments) as THREE.LineSegments
    glass.geometry.computeBoundingSphere()
    expect(glass.geometry.boundingSphere!.radius).toBeGreaterThan(0.2)
    expect((glass.material as THREE.LineBasicMaterial).color.getHex()).toBe(0xe8f4ff)
  })
})

describe('stage 2', () => {
  it('throws the unit fragments, keeps the part drawn and keeps the holes on the units', () => {
    const { scene, world, renderer, wall, sounds } = setup()
    const fragments = [
      fragment('wall#b0', { marks: [{ point: [0.02, 0.01, 0.1], normal: [0, 0, 1], diameter: 0.009 }] }),
      fragment('wall#b1', { center: [0.23, 1, 0.1] }),
      fragment('wall#b2', { center: [-0.23, 1, 0.1] }),
    ]
    world.emit({ type: 'stage', object: 'o1', part: 'wall', stage: 2, opening: { center: [0, 1, 0], radius: 0.28 }, fragments })
    renderer.update(0.016)
    expect(wall.visible).toBe(true)
    expect(renderer.stats().fragments).toBe(3)
    const spawned = scene.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh && c !== wall && c.scale.x < 0.3)
    expect(spawned).toHaveLength(3)
    expect(spawned.map((m) => m.children.length).sort()).toEqual([0, 0, 1])
    const marked = spawned.find((m) => m.children.length === 1)!
    const hole = marked.children[0] as THREE.Mesh
    expect(hole.position.z).toBeGreaterThan(0.1 / marked.scale.z)
    expect(sounds.length).toBeGreaterThan(0)
  })

  it('stage events without fragments change nothing on screen', () => {
    const { world, renderer, wall } = setup()
    world.emit({ type: 'stage', object: 'o1', part: 'wall', stage: 1 })
    renderer.update(0.016)
    expect(renderer.stats().fragments).toBe(0)
    expect(wall.visible).toBe(true)
  })
})

describe('exposed rebar', () => {
  const bars: Array<[[number, number, number], [number, number, number]]> = [
    [[-0.5, 1, 0], [0.5, 1, 0]],
    [[0, 0.5, 0], [0, 1.5, 0]],
    [[0.2, 0.5, 0], [0.2, 1.5, 0]],
  ]

  it('draws every bar as an instance of one cylinder mesh per part, along its segment', () => {
    const { scene, world, renderer } = setup()
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars })
    renderer.update(0.016)
    expect(renderer.rebarCount()).toBe(3)
    const cages: THREE.InstancedMesh[] = []
    scene.traverse((c) => { if (c instanceof THREE.InstancedMesh && c.name === 'rebar-cage') cages.push(c) })
    const cage = cages[0]!
    expect(cage.count).toBe(3)
    const m = new THREE.Matrix4()
    cage.getMatrixAt(0, m)
    const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3()
    m.decompose(position, quaternion, scale)
    expect(position.toArray()).toEqual([0, 1, 0])
    expect(scale.y).toBeCloseTo(1, 6)
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion).x).toBeCloseTo(1, 6)
  })

  const cagesIn = (scene: THREE.Scene): THREE.InstancedMesh[] => {
    const cages: THREE.InstancedMesh[] = []
    scene.traverse((c) => { if (c instanceof THREE.InstancedMesh && c.name === 'rebar-cage') cages.push(c) })
    return cages
  }

  it('a second expose replaces the first, and restore clears it', () => {
    const { scene, world, renderer } = setup()
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars: bars.slice(0, 1) })
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars })
    renderer.update(0.016)
    expect(renderer.rebarCount()).toBe(3)
    expect(cagesIn(scene)).toHaveLength(1)
    renderer.restore('o1')
    expect(renderer.rebarCount()).toBe(0)
    expect(cagesIn(scene)).toHaveLength(0)
  })

  it('a cage that gives way comes down: its bars fall to the ground and stay there as steel debris with a body', () => {
    const { scene, world, renderer } = setup()
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars })
    renderer.update(0.016)
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars: [] })
    for (let t = 0; t < 30; t += 1 / 60) renderer.update(1 / 60)
    expect(renderer.rebarCount()).toBe(0)
    expect(cagesIn(scene)).toHaveLength(0)
    const fallen: THREE.Mesh[] = []
    scene.traverse((c) => { if (c instanceof THREE.Mesh && c.name === 'fragment' && kitOriginOf(c)?.id === 'steel') fallen.push(c) })
    expect(fallen).toHaveLength(3)
    for (const bar of fallen) {
      // lying on the ground, not where it hung (the bars were 0.5 to 1.5 m up)
      expect(bar.position.y).toBeLessThan(0.05)
      const along = new THREE.Vector3(0, 1, 0).applyQuaternion(bar.quaternion)
      expect(Math.abs(along.y)).toBeLessThan(0.2)
    }
    // still there long after the fragments' life, and solid
    const solids = renderer.solidsNear(0, 1, 2).filter((box) => box.loose)
    expect(new Set(solids.map((box) => box.objectId))).toEqual(new Set(['o1']))
    expect(solids.length).toBeGreaterThanOrEqual(3)
    for (const box of solids) expect(box.max[1]).toBeLessThan(0.05)
  })

  // the blocks a cut left gripped by a bar (`PartRuntime.clinging`) hang on it: drawn where the world says, in the part's concrete, gone with the cage and down with it (§12)
  it('the lumps of concrete on the bars are drawn with the cage, and come down to the ground with it', () => {
    const { scene, world, renderer } = setup()
    const lumps = [{ center: [0, 0.7, 0] as [number, number, number], size: [0.046, 0.096, 0.046] as [number, number, number], rotation: [0, 0, 0, 1] as [number, number, number, number] }]
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars, lumps })
    renderer.update(0.016)
    const drawn: THREE.Mesh[] = []
    scene.traverse((c) => { if (c instanceof THREE.Mesh && c.name === 'rebar-lumps') drawn.push(c) })
    expect(drawn).toHaveLength(1)
    // a broken piece within the box of its blocks, round its middle (`lumpFaces`)
    drawn[0]!.updateWorldMatrix(true, false)
    const box = new THREE.Box3().setFromObject(drawn[0]!)
    for (const [k, mid, size] of [[0, 0, 0.046], [1, 0.7, 0.096], [2, 0, 0.046]] as const) {
      expect(box.min.getComponent(k)).toBeGreaterThanOrEqual(mid - size / 2 - 1e-6)
      expect(box.max.getComponent(k)).toBeLessThanOrEqual(mid + size / 2 + 1e-6)
      expect(box.min.getComponent(k)).toBeLessThan(mid)
      expect(box.max.getComponent(k)).toBeGreaterThan(mid)
    }
    // in the colour of the wall's concrete, not the steel's
    expect((drawn[0]!.material as THREE.MeshLambertMaterial).color.getHex()).not.toBe(0x74665c)
    // the broken solid on the bar, in the lump's own frame (it is not turned): what comes down must be this piece, not another shape (CLAUDE.md §17)
    const vertices = (g: THREE.BufferGeometry, m: THREE.Matrix4): string[] => {
      const pos = g.getAttribute('position')
      return Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m).toArray().map((x) => (Math.abs(x) < 5e-5 ? 0 : x).toFixed(4)).join(',')).sort()
    }
    const held = vertices(drawn[0]!.geometry, drawn[0]!.matrixWorld.clone().premultiply(new THREE.Matrix4().makeTranslation(-lumps[0]!.center[0], -lumps[0]!.center[1], -lumps[0]!.center[2])))
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars: [] })
    for (let t = 0; t < 30; t += 1 / 60) renderer.update(1 / 60)
    const left: THREE.Object3D[] = []
    scene.traverse((c) => { if (c.name === 'rebar-lumps') left.push(c) })
    expect(left).toHaveLength(0)
    const fallen: THREE.Mesh[] = []
    scene.traverse((c) => { if (c instanceof THREE.Mesh && c.name === 'fragment' && kitOriginOf(c)?.id === 'concrete') fallen.push(c) })
    expect(fallen).toHaveLength(1)
    expect(fallen[0]!.position.y).toBeLessThan(0.1)
    // the same faces it had on the bar, in its own frame (scaled as the fragment is): one solid, built once (`lumpFaces`), on the bar and on the ground
    expect(vertices(fallen[0]!.geometry, new THREE.Matrix4().makeScale(...fallen[0]!.scale.toArray()))).toEqual(held)
  })

  it('the bars of a part that comes down with its piece go with it', () => {
    const { scene, world, renderer, wall } = setup()
    world.emit({ type: 'expose', object: 'o1', part: 'wall', bars })
    renderer.update(0.016)
    const cage = cagesIn(scene)[0]!
    expect(cage.parent).toBe(wall.parent)
    wall.parent!.position.y -= 1
    wall.parent!.updateMatrixWorld(true)
    const m = new THREE.Matrix4()
    cage.getMatrixAt(0, m)
    m.premultiply(cage.matrixWorld)
    expect(new THREE.Vector3().setFromMatrixPosition(m).y).toBeCloseTo(0, 6)
  })
})

describe('chip', () => {
  it('takes away the holes and spalls on the unit that came out and keeps those elsewhere on the wall', () => {
    const { world, renderer, wall } = setup()
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [0.02, 1.01, 0.1], area: 0.01 })
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [0.8, 1.6, 0.1], area: 0.01 })
    renderer.update(0.016)
    expect(renderer.stats().decals).toBe(2)
    world.emit({ type: 'chip', object: 'o1', part: 'wall', center: [0, 1, 0], size: [0.23, 0.075, 0.2], rotation: [0, 0, 0, 1], fragments: [fragment('wall#c0')] })
    renderer.update(0.016)
    // the spall on the unit went with it; what is on the unit's box now is the gap it left (`drawChipGap`), on the faces of the wall it went through
    const marks = (wall.children as THREE.Mesh[]).map((m) => m.getWorldPosition(new THREE.Vector3()))
    expect(marks.filter((p) => Math.abs(p.x - 0.8) < 1e-3)).toHaveLength(1)
    expect(marks.filter((p) => Math.abs(p.x - 0.8) >= 1e-3).every((p) => Math.abs(p.x) <= 0.115 + 1e-3 && Math.abs(p.y - 1) <= 0.0375 + 1e-3 && Math.abs(p.z) >= 0.099)).toBe(true)
    expect(renderer.stats().decals).toBe(marks.length)
  })
})

describe('chip of a wall of laid units', () => {
  it('throws the bricks that came out whole in the brick colour, and a broken piece of brick in the colour of its inside', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    world.addObject('o1', [partState('wall', 'brick')])
    const colours = (): number[] => (scene.children.filter((c) => c.name === 'fragment') as THREE.Mesh[]).map((m) => (m.material as THREE.MeshLambertMaterial).color.getHex())
    world.emit({ type: 'chip', object: 'o1', part: 'wall', center: [0, 1, 0], size: [0.23, 0.075, 0.2], rotation: [0, 0, 0, 1], fragments: [fragment('wall#c0', { material: 'brick', unit: true })] })
    renderer.update(0.016)
    expect(colours()).toEqual([0xa8553a])
    world.emit({ type: 'chip', object: 'o1', part: 'wall', center: [0, 1, 0], size: [0.23, 0.075, 0.2], rotation: [0, 0, 0, 1], fragments: [fragment('wall#c1', { material: 'brick', inner: true })] })
    renderer.update(0.016)
    expect(colours()).toContain(0xb8693f)
  })
})

describe('chip and the impact marks of the effects', () => {
  it('takes away the bullet marks the impact effect left on the unit that came out', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const vfx = createVfx()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), vfx })
    world.addObject('o1', [partState('wall', 'concrete')])
    const decals = vfx.workshop().decals
    decals.add(0.02, 1, 0.1, 0.06, 0x0e0d0c, { n: [0, 0, 1] })
    decals.add(0.8, 1.6, 0.1, 0.06, 0x0e0d0c, { n: [0, 0, 1] })
    world.emit({ type: 'chip', object: 'o1', part: 'wall', center: [0, 1, 0], size: [0.23, 0.075, 0.2], rotation: [0, 0, 0, 1], fragments: [fragment('wall#c0')] })
    renderer.update(0.016)
    expect(decals.decals.filter((d) => d.on).map((d) => d.x)).toEqual([0.8])
  })

  it('keeps the bullet hole where a shot only tore lumps off the face of a board', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const vfx = createVfx()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), vfx })
    world.addObject('o1', [partState('board', 'mdf')])
    const decals = vfx.workshop().decals
    decals.add(0.02, 1, 0.1, 0.06, 0x0e0d0c, { n: [0, 0, 1] })
    world.emit({ type: 'chip', object: 'o1', part: 'board', center: [0, 1, 0], size: [0.04, 0.04, 0.04], rotation: [0, 0, 0, 1], fragments: [fragment('board#t0-0')], torn: true })
    renderer.update(0.016)
    expect(decals.decals.filter((d) => d.on).map((d) => d.x)).toEqual([0.02])
  })

  it('marks the fragments it throws as pieces drawn by the kit', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    world.addObject('o1', [partState('board', 'mdf')])
    world.emit({ type: 'chip', object: 'o1', part: 'board', center: [0, 1, 0], size: [0.04, 0.04, 0.04], rotation: [0, 0, 0, 1], fragments: [fragment('board#t0-0')], torn: true })
    renderer.update(0.016)
    const fragments = scene.children.filter((child) => child.name === 'fragment')
    expect(fragments.length).toBe(1)
    expect(kitOriginOf(fragments[0])).toMatchObject({ owner: 'game-destruction-three', kind: 'fragment' })
  })
})

describe('the colour of crushed masonry', () => {
  /** A brick wall facing +z with the bursts the renderer asks of the effects recorded. */
  function brickWall() {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const vfx = createVfx()
    const bursts: { kind: string; color?: number }[] = []
    const burst = vfx.burst.bind(vfx)
    vfx.burst = (kind, point, normal, count, speed, options) => { bursts.push({ kind: String(kind), color: options?.color }); burst(kind, point, normal, count, speed, options) }
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), vfx })
    world.addObject('o1', [partState('wall', 'brick')])
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 0.2), new THREE.MeshStandardMaterial({ color: 0xffffff }))
    wall.position.set(0, 1.05, 0)
    const root = new THREE.Group()
    root.add(wall)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('o1', root, { parts: { wall } })
    return { world, renderer, bursts }
  }

  it('throws brick chips orange, not the white of the paint over them', () => {
    const { world, renderer, bursts } = brickWall()
    world.emit({ type: 'debris', object: 'o1', part: 'wall', kind: 'chips', point: [0, 1, 0.1], normal: [0, 0, 1], count: 4, speed: 2 })
    renderer.update(0.016)
    expect(bursts).toContainEqual({ kind: 'chips', color: 0xb8693f })
  })

  it('throws the dust of the plaster coat light', () => {
    const { world, renderer, bursts } = brickWall()
    world.emit({ type: 'debris', object: 'o1', part: 'wall', kind: 'dust', point: [0, 1, 0.1], normal: [0, 0, 1], count: 4, speed: 2, material: 'plaster' })
    renderer.update(0.016)
    expect(bursts).toContainEqual({ kind: 'dust', color: 0xe4dfd3 })
  })

  it('draws the spall in the brick colour and crumbles it orange instead of the grey concrete impact', () => {
    const { world, renderer, bursts } = brickWall()
    world.emit({ type: 'spall', object: 'o1', part: 'wall', layer: 0, point: [0.3, 1.2, 0.1], area: 0.0113 })
    renderer.update(0.016)
    expect(bursts).toContainEqual({ kind: 'chips', color: 0xb8693f })
  })
})
