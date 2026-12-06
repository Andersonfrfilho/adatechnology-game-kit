import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createVfx } from '@adatechnology/game-vfx'
import { createDestructionRenderer } from '../src/renderer'
import type { Piece, RendererOptions } from '../src/types'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

function setup(opts: Partial<RendererOptions> = {}) {
  const scene = new THREE.Scene()
  const hostMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())
  scene.add(hostMesh)
  const world = new FakeWorld()
  const sounds: string[] = []
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), onSound: (k) => sounds.push(k), eventBudgetMs: Infinity, ...opts })
  return { scene, world, renderer, hostMesh, sounds }
}

function positions(mesh: THREE.Mesh): Float32Array {
  return new Float32Array((mesh.geometry.getAttribute('position') as THREE.BufferAttribute).array as ArrayLike<number>)
}

const frag = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  part: 'top',
  material: 'glass',
  shape: 'shard' as const,
  center: [0, 1.5, 0] as [number, number, number],
  size: [0.2, 0.15, 0.01] as [number, number, number],
  rotation: [0.3, 0.2, 0.1, 0.92] as [number, number, number, number],
  velocity: [1, 2, 0.5] as [number, number, number],
  angularVelocity: [4, 3, 2] as [number, number, number],
  mass: 0.2,
  ...over,
})

/** Whether any light in the scene (the effects world's blast lights are nested in its group) is on. */
function blastLit(scene: THREE.Scene): boolean {
  let lit = false
  scene.traverse((object) => {
    if (object instanceof THREE.PointLight && object.intensity > 0) lit = true
  })
  return lit
}

describe('dents', () => {
  it('displaces only vertices within the radius and restore() puts them back', () => {
    const { world, renderer } = setup()
    world.addObject('o1', [partState('plate', 'steel')])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 10, 10, 10), new THREE.MeshStandardMaterial({ color: 0x888888 }))
    const root = new THREE.Group()
    root.add(mesh)
    root.updateMatrixWorld(true)
    renderer.bind('o1', root, { parts: { plate: mesh } })
    const original = mesh.geometry
    const before = positions(mesh)
    world.emit({
      type: 'dent',
      object: 'o1',
      part: 'plate',
      worldPoint: [0, 0.5, 0],
      dent: { point: [0, 0.5, 0], normal: [0, 1, 0], radius: 0.25, depth: 0.05 },
    })
    renderer.update(0.016)
    expect(mesh.geometry).not.toBe(original)
    const after = positions(mesh)
    let changed = 0
    for (let i = 0; i < before.length; i += 3) {
      const d = Math.hypot(before[i], before[i + 1] - 0.5, before[i + 2])
      const moved = Math.abs(after[i + 1] - before[i + 1]) + Math.abs(after[i] - before[i]) + Math.abs(after[i + 2] - before[i + 2])
      if (d >= 0.25) expect(moved).toBe(0)
      else if (moved > 0) changed++
    }
    expect(changed).toBeGreaterThan(5)
    // the host's original geometry was not touched
    expect(positions(new THREE.Mesh(original))).toEqual(before)
    renderer.restore('o1')
    expect(mesh.geometry).toBe(original)
    expect(positions(mesh)).toEqual(before)
  })

  it('skips heavy meshes on low quality', () => {
    const { world, renderer } = setup({ quality: 'low' })
    world.addObject('o1', [partState('plate', 'steel')])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 60, 60, 60))
    const root = new THREE.Group()
    root.add(mesh)
    renderer.bind('o1', root, { parts: { plate: mesh } })
    const g = mesh.geometry
    world.emit({ type: 'dent', object: 'o1', part: 'plate', worldPoint: [0, 0.5, 0], dent: { point: [0, 0.5, 0], normal: [0, 1, 0], radius: 0.25, depth: 0.05 } })
    renderer.update(0.016)
    expect(mesh.geometry).toBe(g)
  })
})

describe('holes and cracks', () => {
  it('adds decals as children of the mesh and removes them on restore', () => {
    const { world, renderer, sounds } = setup()
    world.addObject('o1', [partState('plate', 'steel'), partState('top', 'glass')])
    const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    const b = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1))
    b.position.y = 2
    const root = new THREE.Group()
    root.add(a, b)
    root.updateMatrixWorld(true)
    renderer.bind('o1', root, { parts: { plate: a, top: b } })
    world.emit({ type: 'hole', object: 'o1', part: 'plate', worldPoint: [0, 0.5, 0], exitPoint: [0, -0.5, 0], hole: { point: [0, 0.5, 0], normal: [0, 1, 0], diameter: 0.02, through: true } })
    world.emit({ type: 'hole', object: 'o1', part: 'top', worldPoint: [0, 2.025, 0], hole: { point: [0, 0.025, 0], normal: [0, 1, 0], diameter: 0.02, through: false } })
    world.emit({ type: 'crack', object: 'o1', part: 'top', worldPoint: [0.2, 2.025, 0], crack: { point: [0.2, 0, 0], normal: [0, 1, 0], length: 0.3, rays: 6 } })
    renderer.update(0.016)
    // steel: entry and exit, each a dark disc over a ring of bare bright steel where the paint came off the bent edge (wider than the hole)
    expect(a.children.length).toBe(4)
    expect(a.children.every((c) => c instanceof THREE.Mesh)).toBe(true)
    const [rim, disc] = [a.children[0] as THREE.Mesh, a.children[1] as THREE.Mesh]
    expect(rim.scale.x).toBeGreaterThan(disc.scale.x)
    expect(((rim.material as THREE.MeshBasicMaterial).color.getHex() >> 16) & 0xff).toBeGreaterThan(0xa0)
    expect(b.children.length).toBe(2) // glass: crack stars instead of discs
    expect(b.children.every((c) => c instanceof THREE.LineSegments)).toBe(true)
    expect(renderer.stats().decals).toBe(6)
    expect(sounds.filter((k) => k.startsWith('shot_'))).toEqual(['shot_metal', 'shot_glass'])
    renderer.restore('o1')
    expect(a.children.length + b.children.length).toBe(0)
    expect(renderer.stats().decals).toBe(0)
  })
})

describe('fracture', () => {
  it('hides the part mesh, spawns fragments that fall and rest above the ground', () => {
    const { scene, world, renderer, sounds } = setup()
    world.addObject('o1', [partState('top', 'glass')])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), new THREE.MeshStandardMaterial({ color: 0x99ccee, transparent: true, opacity: 0.4 }))
    mesh.position.y = 1.5
    const root = new THREE.Group()
    root.add(mesh)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('o1', root, { parts: { top: mesh } })
    const before = scene.children.length
    const fragments = Array.from({ length: 6 }, (_, i) => frag(`f${i}`, { center: [i * 0.1 - 0.3, 1.5, 0] }))
    world.emit({ type: 'fracture', object: 'o1', part: 'top', style: 'shatter', fragments, point: [0, 1.5, 0] })
    renderer.update(0.016)
    expect(mesh.visible).toBe(false)
    expect(renderer.stats().fragments).toBe(6)
    expect(scene.children.length).toBeGreaterThan(before + 5)
    expect(sounds).toContain('shatter_glass')
    for (let i = 0; i < 400; i++) renderer.update(1 / 60)
    const frags = scene.children.filter((c) => c instanceof THREE.Mesh && c !== mesh && c.scale.z < 0.02) as THREE.Mesh[]
    expect(frags.length).toBe(6)
    for (const f of frags) {
      expect(f.position.y).toBeGreaterThanOrEqual(0)
      expect(f.position.y).toBeLessThan(0.2)
    }
    // at rest: nothing moves any more
    const snap = frags.map((f) => f.position.clone())
    for (let i = 0; i < 30; i++) renderer.update(1 / 60)
    frags.forEach((f, i) => expect(f.position.distanceTo(snap[i])).toBeLessThan(1e-6))
    renderer.restore('o1')
    expect(mesh.visible).toBe(true)
    expect(renderer.stats().fragments).toBe(0)
  })

  it('lands rubble on what is still built under it (a slab), not only on the terrain', () => {
    const { scene, world, renderer } = setup()
    // a slab whose top is at 2.8 m over x in [-2, 2], standing in the world
    world.addObject('house', [partState('slab', 'concrete')])
    const slab = new THREE.Mesh(new THREE.BoxGeometry(4, 0.2, 4))
    slab.position.set(0, 2.7, 0)
    const house = new THREE.Group()
    house.add(slab)
    scene.add(house)
    house.updateMatrixWorld(true)
    renderer.bind('house', house, { parts: { slab } })
    world.addObject('o1', [partState('top', 'ceramic')])
    world.emit({ type: 'fracture', object: 'o1', part: 'top', style: 'crumble', fragments: [frag('tile', { center: [0, 4, 0], velocity: [0, 0, 0], size: [0.3, 0.25, 0.018] }), frag('out', { center: [3, 4, 0], velocity: [0, 0, 0], size: [0.3, 0.25, 0.018] })], point: [0, 4, 0] })
    for (let i = 0; i < 240; i++) renderer.update(1 / 60)
    const ys: number[] = []
    scene.traverse((o) => { if (o.name === 'fragment') ys.push(o.position.y) })
    ys.sort((a, b) => a - b)
    // the tile over the slab rests on it; the one past its edge falls to the ground
    expect(ys[0]).toBeLessThan(0.3)
    expect(ys[1]).toBeGreaterThan(2.79)
    expect(ys[1]).toBeLessThan(3)
  })

  it('respects maxFragments and fades fragments after fragmentLife', () => {
    const { world, renderer } = setup({ maxFragments: 5, fragmentLife: 1 })
    world.addObject('o1', [partState('top', 'glass')])
    // small shards: a big piece is debris that stays whatever the rule (it has a body), so the fading is measured on chips
    const fragments = Array.from({ length: 12 }, (_, i) => frag(`f${i}`, { velocity: [0, 0, 0], size: [0.06, 0.04, 0.004] }))
    world.emit({ type: 'fracture', object: 'o1', part: 'top', style: 'shatter', fragments, point: [0, 1, 0] })
    renderer.update(0.016)
    for (let i = 0; i < 60; i++) renderer.update(1 / 60) // shrink-away of the 7 over budget
    expect(renderer.stats().fragments).toBeLessThanOrEqual(5)
    for (let i = 0; i < 400; i++) renderer.update(1 / 60)
    expect(renderer.stats().fragments).toBe(0)
  })

  it('keeps a big shard (a slab of roof tile, a pane of glass) as debris with a body, past the fragment life', () => {
    const { world, renderer } = setup({ fragmentLife: 1 })
    world.addObject('o1', [partState('top', 'glass')])
    world.emit({ type: 'fracture', object: 'o1', part: 'top', style: 'shatter', fragments: [frag('slab', { velocity: [0, 0, 0], size: [0.3, 0.25, 0.012] })], point: [0, 1, 0] })
    for (let i = 0; i < 600; i++) renderer.update(1 / 60)
    expect(renderer.stats().fragments).toBe(1)
  })

  it('gives each fragment its own resting time by a rule: big chunks stay as rubble, chips go', () => {
    const seen: string[] = []
    const { world, renderer } = setup({ fragmentLife: (f, objectId) => (seen.push(`${objectId}:${f.material}`), Math.max(...f.size) > 0.1 ? 0 : 1) })
    world.addObject('o1', [partState('top', 'glass')])
    const fragments = [frag('chunk', { velocity: [0, 0, 0], size: [0.3, 0.2, 0.2] }), frag('chip', { velocity: [0, 0, 0], size: [0.02, 0.02, 0.01] })]
    world.emit({ type: 'fracture', object: 'o1', part: 'top', style: 'shatter', fragments, point: [0, 1, 0] })
    renderer.update(0.016)
    expect(renderer.stats().fragments).toBe(2)
    expect(seen).toEqual(['o1:glass', 'o1:glass'])
    for (let i = 0; i < 600; i++) renderer.update(1 / 60)
    // the chip faded after a second at rest, the chunk (0 = forever) is still there
    expect(renderer.stats().fragments).toBe(1)
  })
})

describe('detach and pieces', () => {
  it('creates a piece from a loose group, keeps world transforms and calls onPiece', () => {
    const onPiece = vi.fn()
    const ctx = setup({ onPiece })
    ctx.world.addObject('chair', [partState('seat', 'wood', { mass: 3 }), partState('leg', 'wood', { mass: 1 })], [['seat'], ['leg']])
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.5))
    seat.position.y = 2
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05))
    legMesh.position.set(0.2, 1.75, 0.2)
    const group = new THREE.Group()
    group.position.set(1, 0, 0)
    group.add(seat, legMesh)
    ctx.scene.add(group)
    group.updateMatrixWorld(true)
    ctx.renderer.bind('chair', group, { parts: { seat, leg: legMesh } })
    const worldBefore = legMesh.getWorldPosition(new THREE.Vector3())

    ctx.world.emit({ type: 'detach', object: 'chair', joint: 'j', parts: ['seat', 'leg'], by: 'break', groups: [['seat'], ['leg']] })
    ctx.renderer.update(0)
    expect(ctx.world.splits).toHaveLength(1)
    expect(ctx.world.splits[0]).toMatchObject({ id: 'chair', group: 1 })
    expect(onPiece).toHaveBeenCalledTimes(1)
    const piece = onPiece.mock.calls[0][0] as Piece
    expect(piece.objectId).toBe(ctx.world.splits[0].newId)
    expect(ctx.renderer.pieces()).toHaveLength(1)
    expect(ctx.renderer.piece(piece.objectId)).toBe(piece)
    expect(legMesh.parent).toBe(piece.root)
    expect(piece.root).not.toBe(group)
    expect(piece.root.parent).toBe(ctx.scene)
    expect(seat.parent).toBe(group)
    expect(legMesh.getWorldPosition(new THREE.Vector3()).distanceTo(worldBefore)).toBeLessThan(1e-5)
    expect(piece.halfExtents[1]).toBeCloseTo(0.2, 2)
    expect(piece.mass).toBeCloseTo(1, 5)

    // it falls and comes to rest on the ground, and the world follows
    for (let i = 0; i < 300; i++) ctx.renderer.update(1 / 60)
    expect(piece.sleeping).toBe(true)
    const y = legMesh.getWorldPosition(new THREE.Vector3()).y
    // a thin leg ends up lying on its side, resting on the ground
    expect(y).toBeGreaterThan(0.015)
    expect(y).toBeLessThan(0.06)
    const last = ctx.world.transforms.filter((t) => t.id === piece.objectId).at(-1)
    expect(last).toBeDefined()
    expect(last?.position[1]).toBeLessThan(0.5) // the group origin, not the centre of mass

    // a hard landing was reported as a blunt hit on the piece
    expect(ctx.world.hits.some((h) => h.id === piece.objectId && h.hit.type === 'blunt' && (h.hit.energy ?? 0) > 0)).toBe(true)

    // restore brings the leg back to the original root
    ctx.renderer.restore('chair')
    expect(legMesh.parent).toBe(group)
    expect(legMesh.position.toArray()).toEqual([0.2, 1.75, 0.2])
    expect(ctx.renderer.pieces()).toHaveLength(0)
  })

  it('does not split when autoSplit is false', () => {
    const ctx = setup({ autoSplit: false })
    ctx.world.addObject('c', [partState('a', 'wood'), partState('b', 'wood')], [['a'], ['b']])
    ctx.world.emit({ type: 'detach', object: 'c', joint: 'j', parts: ['a', 'b'], by: 'break', groups: [['a'], ['b']] })
    ctx.renderer.bind('c', new THREE.Group())
    ctx.renderer.update(0)
    expect(ctx.world.splits).toHaveLength(0)
  })

  it('makePiece settles a box and impulse wakes it', () => {
    const { world, renderer, scene } = setup()
    world.addObject('crate', [partState('box', 'wood', { mass: 10 })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6))
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(0, 1, 0)
    root.rotation.set(0.4, 0.3, 0.2)
    scene.add(root)
    renderer.bind('crate', root, { parts: { box: mesh } })
    const piece = renderer.makePiece('crate')
    expect(piece.mass).toBe(10)
    for (let i = 0; i < 400; i++) renderer.update(1 / 60)
    expect(piece.sleeping).toBe(true)
    // lowest corner is on the ground (no sinking, no hovering)
    const box = new THREE.Box3().setFromObject(root)
    expect(box.min.y).toBeGreaterThan(-0.03)
    expect(box.min.y).toBeLessThan(0.03)
    renderer.impulse('crate', [30, 20, 0], [0, 0.2, 0.2])
    expect(piece.sleeping).toBe(false)
    expect(piece.velocity[0]).toBeCloseTo(3, 5)
    renderer.update(1 / 60)
    expect(root.position.x).toBeGreaterThan(0)
    // held pieces are not integrated
    piece.held = true
    const p = root.position.clone()
    for (let i = 0; i < 30; i++) renderer.update(1 / 60)
    expect(root.position.distanceTo(p)).toBe(0)
  })
})

describe('piece centre of mass', () => {
  it('exposes localCenter: the centre of the meshes relative to the root origin', () => {
    const { world, renderer, scene } = setup()
    world.addObject('plank', [partState('box', 'wood', { mass: 4 })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.2, 0.2))
    mesh.position.set(0.5, 0.1, 0)
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(3, 1, 0)
    scene.add(root)
    renderer.bind('plank', root, { parts: { box: mesh } })
    const piece = renderer.makePiece('plank')
    expect(piece.localCenter[0]).toBeCloseTo(0.5, 5)
    expect(piece.localCenter[1]).toBeCloseTo(0.1, 5)
    expect(piece.localCenter[2]).toBeCloseTo(0, 5)
    // it is a plain copy: the renderer keeps working from its own state
    piece.localCenter[0] = 99
    for (let i = 0; i < 60; i++) renderer.update(1 / 60)
    expect(Number.isFinite(root.position.x)).toBe(true)
  })
})

describe('hard landing', () => {
  it('syncs the world transform before it reports the landing hit', () => {
    const { world, renderer, scene } = setup()
    world.addObject('crate', [partState('box', 'wood', { mass: 10 })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6))
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(0, 2, 0)
    scene.add(root)
    renderer.bind('crate', root, { parts: { box: mesh } })
    renderer.makePiece('crate')
    let seen: { synced: number | null; actual: number } | null = null
    const origHit = world.hit.bind(world)
    world.hit = (id, hit) => {
      const t = world.transforms[world.transforms.length - 1]
      seen ??= { synced: t ? t.position[1] : null, actual: root.position.y }
      return origHit(id, hit)
    }
    for (let i = 0; i < 120 && !seen; i++) renderer.update(1 / 60)
    expect(seen).not.toBeNull()
    // at the moment of the hit the world already knows where the crate landed
    expect(seen!.synced).not.toBeNull()
    expect(Math.abs(seen!.synced! - seen!.actual)).toBeLessThan(1e-6)
  })
})

describe('fire, heat and melt', () => {
  it('sends burn_loop when a part starts to burn and burn_end when it burns out or is put out', () => {
    const { world, renderer, sounds } = setup()
    world.addObject('o1', [partState('plank', 'wood'), partState('beam', 'wood')])
    const root = new THREE.Group()
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshStandardMaterial())
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshStandardMaterial())
    root.add(plank, beam)
    renderer.bind('o1', root, { parts: { plank, beam } })
    world.emit({ type: 'ignite', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    world.emit({ type: 'primed', object: 'o1', part: 'beam', point: [0, 0.05, 0], trigger: 'shot', delay: 1 })
    world.emit({ type: 'burnout', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    world.emit({ type: 'extinguish', object: 'o1', part: 'beam' })
    // a part that is not burning (any more) is put out without a second burn_end
    world.emit({ type: 'extinguish', object: 'o1', part: 'beam' })
    renderer.update(1 / 60)
    expect(sounds.filter((key) => key.startsWith('burn_'))).toEqual(['burn_loop', 'burn_loop', 'burn_end', 'burn_end'])
  })

  /** Burn loops asked of the host and not ended, by the keys the host sees: what the audio layer counts as fires still burning. */
  const burningNow = (sounds: string[]): number => sounds.filter((key) => key === 'burn_loop').length - sounds.filter((key) => key === 'burn_end').length

  it('ends the fire loop of a part that is lost while it burns, with no burnout or extinguish event of its own', () => {
    const { world, renderer, sounds } = setup()
    const st = world.addObject('o1', [partState('plank', 'wood'), partState('beam', 'wood'), partState('leg', 'wood')])
    const root = new THREE.Group()
    const meshes = ['plank', 'beam', 'leg'].map(() => new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshStandardMaterial()))
    root.add(...meshes)
    renderer.bind('o1', root, { parts: { plank: meshes[0] as THREE.Mesh, beam: meshes[1] as THREE.Mesh, leg: meshes[2] as THREE.Mesh } })
    for (const part of st.parts) {
      part.burning = true
      world.emit({ type: 'ignite', object: 'o1', part: part.id, point: [0, 0.05, 0] })
    }
    renderer.update(1 / 60)
    expect(burningNow(sounds)).toBe(3)
    // a blow breaks one while it burns, the heat melts another: the world only clears their `burning`
    st.parts[0]!.burning = false
    st.parts[0]!.status = 'broken'
    st.parts[1]!.burning = false
    st.parts[1]!.status = 'melted'
    for (let i = 0; i < 40; i++) renderer.update(1 / 60)
    expect(burningNow(sounds)).toBe(1)
    // and a part put out by the cold with nothing sent
    st.parts[2]!.burning = false
    for (let i = 0; i < 40; i++) renderer.update(1 / 60)
    expect(burningNow(sounds)).toBe(0)
  })

  it('counts a part that catches again as one fire, not two', () => {
    const { world, renderer, sounds } = setup()
    const st = world.addObject('o1', [partState('plank', 'wood')])
    const root = new THREE.Group()
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshStandardMaterial())
    root.add(plank)
    renderer.bind('o1', root, { parts: { plank } })
    st.parts[0]!.burning = true
    world.emit({ type: 'ignite', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    world.emit({ type: 'ignite', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    // a vessel venting (primed) and then burning is also one
    world.emit({ type: 'primed', object: 'o1', part: 'plank', point: [0, 0.05, 0], trigger: 'shot', delay: 1 })
    renderer.update(1 / 60)
    expect(burningNow(sounds)).toBe(1)
    world.emit({ type: 'burnout', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    renderer.update(1 / 60)
    expect(burningNow(sounds)).toBe(0)
  })

  it('ends the fire loops of an object that is restored and of everything on clear', () => {
    const { world, renderer, sounds } = setup()
    for (const id of ['a', 'b']) {
      const st = world.addObject(id, [partState('plank', 'wood')])
      const root = new THREE.Group()
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshStandardMaterial())
      root.add(plank)
      renderer.bind(id, root, { parts: { plank } })
      st.parts[0]!.burning = true
      world.emit({ type: 'ignite', object: id, part: 'plank', point: [0, 0.05, 0] })
    }
    // a primed part of a: its fire is the effects world's, with no `fires` entry to follow
    world.emit({ type: 'primed', object: 'a', part: 'plank', point: [0, 0.05, 0], trigger: 'shot', delay: 5 })
    renderer.update(1 / 60)
    expect(burningNow(sounds)).toBe(2)
    renderer.restore('a')
    expect(burningNow(sounds)).toBe(1)
    renderer.clear()
    expect(burningNow(sounds)).toBe(0)
  })

  it('chars a cloned material and emits fire and smoke while burning', () => {
    const { world, renderer } = setup()
    const st = world.addObject('o1', [partState('plank', 'wood')])
    const orig = new THREE.MeshStandardMaterial({ color: 0xaa7744 })
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), orig)
    const root = new THREE.Group()
    root.add(mesh)
    renderer.bind('o1', root, { parts: { plank: mesh } })
    const ps = st.parts[0]
    ps.burning = true
    ps.char = 0.5
    ps.temperature = 600
    world.emit({ type: 'ignite', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    for (let i = 0; i < 30; i++) renderer.update(1 / 60)
    // the flames and smoke now come from the effects world's fire, at the Lab's rate for a 0.5 m part
    expect(renderer.stats().particles).toBeGreaterThan(3)
    expect(mesh.material).not.toBe(orig)
    expect(orig.color.getHex()).toBe(0xaa7744)
    const c = (mesh.material as THREE.MeshStandardMaterial).color
    expect(c.r).toBeLessThan(orig.color.r)
    ps.burning = false
    ps.char = 1
    world.emit({ type: 'burnout', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    renderer.update(1 / 60)
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0x111111)
    renderer.restore('o1')
    expect(mesh.material).toBe(orig)
  })

  it('shows fire on a part primed by a shot or fire, and nothing for one primed by a nearby blast', () => {
    const { world, renderer } = setup()
    world.addObject('o1', [partState('drum', 'steel')])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x9b1c18 }))
    const root = new THREE.Group()
    root.add(mesh)
    renderer.bind('o1', root, { parts: { drum: mesh } })
    world.emit({ type: 'primed', object: 'o1', part: 'drum', point: [0, 0.3, 0], trigger: 'explosion', delay: 0.3 })
    for (let i = 0; i < 30; i++) renderer.update(1 / 60)
    const quiet = renderer.stats().particles
    world.emit({ type: 'primed', object: 'o1', part: 'drum', point: [0, 0.3, 0], trigger: 'shot', delay: 1.2 })
    for (let i = 0; i < 30; i++) renderer.update(1 / 60)
    expect(quiet).toBe(0)
    expect(renderer.stats().particles).toBeGreaterThan(0)
  })

  it('keeps one effects-world fire on a burning part, moves it with the part and puts it out with the part', () => {
    const vfx = createVfx({ areaCap: false })
    const { world, renderer } = setup({ vfx })
    const st = world.addObject('o1', [partState('plank', 'wood')])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshStandardMaterial({ color: 0xaa7744 }))
    const root = new THREE.Group()
    root.add(mesh)
    renderer.bind('o1', root, { parts: { plank: mesh } })
    st.parts[0].burning = true
    world.emit({ type: 'ignite', object: 'o1', part: 'plank', point: [0, 0.05, 0] })
    for (let i = 0; i < 5; i++) renderer.update(1 / 60)
    expect(vfx.fires()).toHaveLength(1)
    root.position.set(2, 0, 0)
    root.updateMatrixWorld(true)
    for (let i = 0; i < 5; i++) renderer.update(1 / 60)
    expect(vfx.fires()[0]?.follow).toMatchObject({ x: 2 })
    world.emit({ type: 'extinguish', object: 'o1', part: 'plank' })
    expect(vfx.fires()).toHaveLength(1)
    renderer.update(1 / 60)
    vfx.update(1 / 60)
    expect(vfx.fires()).toHaveLength(0)
  })

  it('glows when a metal part is hot, and cools back', () => {
    const { world, renderer } = setup()
    const st = world.addObject('o1', [partState('bar', 'steel')])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x777777 }))
    const root = new THREE.Group()
    root.add(mesh)
    renderer.bind('o1', root, { parts: { bar: mesh } })
    st.parts[0].temperature = 900
    world.emit({ type: 'damage', object: 'o1', part: 'bar', amount: 1, hp: 99, damageType: 'heat' })
    renderer.update(1 / 60)
    const m = mesh.material as THREE.MeshStandardMaterial
    expect(m.emissive.getHex()).not.toBe(0)
    st.parts[0].temperature = 100
    renderer.update(1 / 60)
    expect(m.emissive.getHex()).toBe(0)
  })

  it('sags a melting part, keeps its bottom, then leaves a puddle when melted', () => {
    const { world, renderer, scene } = setup()
    const st = world.addObject('o1', [partState('bar', 'steel')])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 0.4, 2, 4, 2))
    mesh.position.y = 0.5
    const root = new THREE.Group()
    root.add(mesh)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('o1', root, { parts: { bar: mesh } })
    st.parts[0].melt = 0.6
    st.parts[0].temperature = 1500
    world.emit({ type: 'melt', object: 'o1', part: 'bar', melt: 0.6 })
    renderer.update(1 / 60)
    const box = new THREE.Box3().setFromObject(mesh)
    expect(box.max.y - box.min.y).toBeLessThan(0.6)
    expect(box.min.y).toBeCloseTo(0, 3)
    st.parts[0].melt = 1
    st.parts[0].status = 'melted'
    world.emit({ type: 'melt', object: 'o1', part: 'bar', melt: 1 })
    renderer.update(1 / 60)
    expect(mesh.visible).toBe(false)
    expect(renderer.stats().decals).toBe(1)
    renderer.restore('o1')
    expect(mesh.visible).toBe(true)
    expect(mesh.scale.y).toBe(1)
    expect(mesh.position.y).toBe(0.5)
    expect(renderer.stats().decals).toBe(0)
  })

  it('a part that burns away leaves its ash as flakes that fall, never a flat black disc laid on the floor under it', () => {
    const vfx = createVfx({ areaCap: false })
    const burst = vi.spyOn(vfx, 'burst')
    const { world, renderer, scene } = setup({ vfx })
    const st = world.addObject('o1', [partState('shelf', 'wood')])
    // a shelf board 1.2 m up, as in a bookcase: what it leaves is what falls from it
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.02, 0.3))
    mesh.position.y = 1.2
    const root = new THREE.Group()
    root.add(mesh)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('o1', root, { parts: { shelf: mesh } })
    world.emit({ type: 'ignite', object: 'o1', part: 'shelf', point: [0, 1.2, 0] })
    renderer.update(1 / 60)
    st.parts[0].char = 1
    st.parts[0].status = 'ashes'
    world.emit({ type: 'burnout', object: 'o1', part: 'shelf', point: [0, 1.2, 0] })
    for (let i = 0; i < 30; i++) renderer.update(1 / 60)
    expect(mesh.visible).toBe(false)
    expect(renderer.stats().decals).toBe(0)
    expect(burst.mock.calls.some(([kind]) => kind === 'ash')).toBe(true)
  })

  it('drips land and leave a puddle', () => {
    const { world, renderer } = setup()
    world.addObject('o1', [partState('bar', 'steel')])
    renderer.bind('o1', new THREE.Group())
    world.emit({ type: 'drip', object: 'o1', part: 'bar', point: [0, 0.5, 0], material: 'steel' })
    for (let i = 0; i < 60; i++) renderer.update(1 / 60)
    expect(renderer.stats().decals).toBe(1)
  })
})

describe('leaks', () => {
  it('streams while the part has liters and stops at zero', () => {
    const { world, renderer } = setup()
    const st = world.addObject('o1', [partState('tank', 'steel', { liters: 5 })])
    void st
    renderer.bind('o1', new THREE.Group())
    world.emit({ type: 'leak', object: 'o1', part: 'tank', fluid: 'water', point: [0, 1, 0], direction: [1, 0, 0], rate: 0.1, pressurized: true })
    for (let i = 0; i < 20; i++) renderer.update(1 / 60)
    expect(renderer.stats().particles).toBeGreaterThan(5)
    world.part('o1', 'tank')!.liters = 0
    for (let i = 0; i < 400; i++) renderer.update(1 / 60) // every particle expires
    expect(renderer.stats().particles).toBe(0)
  })

  it('stops when the opening is closed (a valve shut with seal), the container still holding its liters', () => {
    const { world, renderer } = setup()
    world.addObject('o1', [partState('tank', 'steel', { liters: 5, holes: [{ point: [0, 1, 0], normal: [1, 0, 0], diameter: 0.008, through: true, vent: true }] })])
    renderer.bind('o1', new THREE.Group())
    world.emit({ type: 'leak', object: 'o1', part: 'tank', fluid: 'gas', point: [0, 1, 0], direction: [1, 0, 0], rate: 0.4, pressurized: true })
    for (let i = 0; i < 20; i++) renderer.update(1 / 60)
    expect(renderer.stats().particles).toBeGreaterThan(5)
    world.part('o1', 'tank')!.holes = []
    for (let i = 0; i < 400; i++) renderer.update(1 / 60)
    expect(renderer.stats().particles).toBe(0)
  })
})

describe('particles and explosions', () => {
  it('never exceeds maxParticles', () => {
    const { renderer } = setup({ maxParticles: 120 })
    for (let k = 0; k < 40; k++) {
      renderer.emit('sparks', [0, 1, 0], [0, 1, 0], 30, 3)
      renderer.emit('smoke', [0, 1, 0], [0, 1, 0], 30, 1)
      renderer.emit('foam', [0, 1, 0], [0, 1, 0], 30, 1)
      renderer.update(1 / 60)
      expect(renderer.stats().particles).toBeLessThanOrEqual(120)
    }
    expect(renderer.stats().particles).toBeGreaterThan(30)
  })

  it('halves the budget on low quality', () => {
    const { renderer } = setup({ maxParticles: 200, quality: 'low' })
    for (let k = 0; k < 50; k++) renderer.emit('smoke', [0, 1, 0], [0, 1, 0], 40, 1)
    renderer.update(0.001)
    expect(renderer.stats().particles).toBeLessThanOrEqual(100)
  })

  it('explodes: flash light, particles, sound and impulses on pieces in range', () => {
    const { scene, world, renderer, sounds } = setup()
    world.addObject('crate', [partState('box', 'wood', { mass: 5 })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4))
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(1, 0.2, 0)
    scene.add(root)
    renderer.bind('crate', root, { parts: { box: mesh } })
    const piece = renderer.makePiece('crate')
    for (let i = 0; i < 90; i++) renderer.update(1 / 60)
    expect(piece.sleeping).toBe(true)
    world.emit({ type: 'explode', object: 'bomb', part: 'tank', point: [0, 0.3, 0], energy: 200000, radius: 4 })
    renderer.update(1 / 60)
    expect(sounds).toContain('explode')
    expect(blastLit(scene)).toBe(true)
    expect(piece.sleeping).toBe(false)
    expect(piece.velocity[0]).toBeGreaterThan(1)
    expect(renderer.stats().particles).toBeGreaterThan(30)
  })

  it('plays the effect the explode event names, and the generic one when the catalogue does not know it', () => {
    const vfx = createVfx({ areaCap: false })
    const { world, renderer } = setup({ vfx })
    world.emit({ type: 'explode', object: 'b', part: 't', point: [0, 0.3, 0], energy: 1000, radius: 4, effect: 'fuel_barrel' })
    renderer.update(1 / 60)
    const named = vfx.stats().lastBlast.puffs
    expect(named).toBeGreaterThan(0)
    vfx.clear()
    world.emit({ type: 'explode', object: 'b', part: 't', point: [0, 0.3, 0], energy: 1000, radius: 4, effect: 'not_in_the_catalogue' })
    renderer.update(1 / 60)
    expect(vfx.stats().lastBlast.puffs).toBeGreaterThan(0)
  })

  it('leaves the stepping of a shared effects world to the host', () => {
    const vfx = createVfx({ areaCap: false })
    const { world, renderer } = setup({ vfx })
    world.emit({ type: 'explode', object: 'b', part: 't', point: [0, 0.3, 0], energy: 1000, radius: 4 })
    renderer.update(0.05)
    expect(vfx.time()).toBe(0)
    expect(vfx.stats().puffs).toBeGreaterThan(0)
    expect(renderer.stats().particles).toBe(0)
  })
})

describe('explode without an exploding part', () => {
  it('draws flash, fire, smoke, light and sound, and shoves pieces, like an `explode` event', () => {
    const { scene, renderer, sounds } = setup()
    renderer.explode([0, 0.3, 0], 200000, 4)
    renderer.update(1 / 60)
    expect(sounds).toContain('explode')
    expect(blastLit(scene)).toBe(true)
    // the effects layer (instanced puffs, sparks, glows) replaced the two `destruction-particles` layers
    expect(renderer.stats().particles).toBeGreaterThan(30)
  })

  it('keeps only the shove and the sound when the host drew the blast itself', () => {
    const vfx = createVfx({ areaCap: false })
    const { world, renderer, sounds } = setup({ vfx })
    void world
    renderer.explode([0, 0.3, 0], 200000, 4, { visual: false })
    renderer.update(1 / 60)
    expect(sounds).toContain('explode')
    expect(vfx.stats().puffs).toBe(0)
  })
})

describe('explode with a blast report', () => {
  const shoved = (report: Parameters<ReturnType<typeof setup>['renderer']['explode']>[3]) => {
    const { world, renderer, scene } = setup({ blastShove: {} })
    world.addObject('crate', [partState('box', 'wood', { mass: 10 })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6))
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(2, 0.2, 0)
    scene.add(root)
    renderer.bind('crate', root, { parts: { box: mesh } })
    const piece = renderer.makePiece('crate')
    renderer.explode([0, 0.2, 0], 50000, 6, { visual: false, ...report })
    return Math.hypot(...piece.velocity)
  }
  const result = (shelter: number, confinement = 1) => [{ object: 'crate', damage: 0, penetrated: false, exitEnergy: 0, events: [], blast: { shelter, confinement, fragmentHits: 0 } }]

  it('pushes a piece with the energy that reached it', () => {
    const open = shoved(undefined)
    const sheltered = shoved({ report: result(0.15) })
    expect(sheltered).toBeGreaterThan(0)
    expect(sheltered).toBeCloseTo(open * Math.sqrt(0.15), 3)
    expect(shoved({ report: result(1) })).toBeCloseTo(open, 6)
  })

  it('confinement makes the push stronger and a report of other objects changes nothing', () => {
    const open = shoved(undefined)
    expect(shoved({ report: result(1, 2) })).toBeGreaterThan(open)
    expect(shoved({ report: [{ ...result(0.1)[0]!, object: 'elsewhere' }] })).toBeCloseTo(open, 6)
  })
})

describe('clear and dispose', () => {
  it('leaves the scene with only what the host added', () => {
    // a shared effects world adds nothing to the scene; the own layer has its own test below
    const { scene, world, renderer, hostMesh } = setup({ vfx: createVfx() })
    world.addObject('o1', [partState('plate', 'steel'), partState('top', 'glass'), partState('leg', 'wood')], [['plate', 'top'], ['leg']])
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1, 6, 6, 6), new THREE.MeshStandardMaterial())
    const top = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1))
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1))
    const root = new THREE.Group()
    root.add(plate, top, leg)
    scene.add(root)
    renderer.bind('o1', root, { parts: { plate, top, leg } })
    const hostChildren = [...scene.children]
    const plateGeo = plate.geometry
    world.emit({ type: 'dent', object: 'o1', part: 'plate', worldPoint: [0, 0.5, 0], dent: { point: [0, 0.5, 0], normal: [0, 1, 0], radius: 0.2, depth: 0.03 } })
    world.emit({ type: 'hole', object: 'o1', part: 'plate', worldPoint: [0, 0.5, 0], hole: { point: [0, 0.5, 0], normal: [0, 1, 0], diameter: 0.02, through: false } })
    world.emit({ type: 'fracture', object: 'o1', part: 'top', style: 'shatter', fragments: [frag('f1'), frag('f2')], point: [0, 1, 0] })
    world.emit({ type: 'detach', object: 'o1', joint: 'j', parts: ['plate', 'leg'], by: 'break', groups: [['plate', 'top'], ['leg']] })
    world.emit({ type: 'explode', object: 'o1', part: 'plate', point: [0, 0, 0], energy: 1000, radius: 2 })
    world.emit({ type: 'drip', object: 'o1', part: 'plate', point: [0, 0.5, 0], material: 'steel' })
    renderer.update(1 / 60)
    for (let i = 0; i < 20; i++) renderer.update(1 / 60)
    expect(scene.children.length).toBeGreaterThan(hostChildren.length)
    renderer.clear()
    expect(scene.children).toEqual(hostChildren)
    expect(plate.geometry).toBe(plateGeo)
    expect(plate.children).toHaveLength(0)
    expect(top.visible).toBe(true)
    expect(leg.parent).toBe(root)
    expect(renderer.stats()).toEqual({ fragments: 0, particles: 0, pieces: 0, decals: 0 })
    renderer.dispose()
    expect(scene.children).toEqual(hostChildren)
    expect(hostMesh.parent).toBe(scene)
  })

  it('takes its own effects layer out of the scene on dispose', () => {
    const { scene, renderer } = setup()
    expect(scene.children.length).toBe(2)
    renderer.dispose()
    expect(scene.children.length).toBe(1)
  })

  it('stops listening after dispose', () => {
    const { world, renderer } = setup()
    renderer.dispose()
    expect(world.handlers).toHaveLength(0)
  })
})

describe('the shove of a blast', () => {
  const crate = (opts: Partial<RendererOptions>, at = 2, mass = 10) => {
    const { world, renderer, scene } = setup(opts)
    world.addObject('crate', [partState('box', 'wood', { mass })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6))
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(at, 0.2, 0)
    scene.add(root)
    renderer.bind('crate', root, { parts: { box: mesh } })
    return { renderer, root }
  }

  it('falls off with (1 - d/r)^2 and takes its numbers from the options', () => {
    const speedAt = (opts: Partial<RendererOptions>, at: number): number => {
      const { renderer } = crate(opts, at)
      const piece = renderer.makePiece('crate')
      renderer.explode([0, 0.2, 0], 50000, 8, { visual: false })
      return Math.hypot(...piece.velocity)
    }
    const near = speedAt({ blastShove: {} }, 2)
    const far = speedAt({ blastShove: {} }, 5)
    expect(near).toBeGreaterThan(far)
    expect(far).toBeGreaterThan(0)
    expect(speedAt({ blastShove: { coupling: 0.04 } }, 2)).toBeGreaterThan(near)
    expect(speedAt({ blastShove: { maxSpeed: 0.5 } }, 2)).toBeLessThan(0.55)
    expect(speedAt({ blastShove: { minSpeed: 100 } }, 2)).toBe(0)
  })

  it('without numbers from the host the push is the blast wave: a 10 kg crate 0.9 m from a hand grenade leaves at single digits, a 60 kg one at about 1 m/s', () => {
    const speedOf = (mass: number): number => {
      const { renderer } = crate({}, 0.9, mass)
      const piece = renderer.makePiece('crate', { mass })
      renderer.explode([0, 0.2, 0], 200000, 8, { visual: false })
      return Math.hypot(...piece.velocity)
    }
    expect(speedOf(10)).toBeGreaterThan(3)
    expect(speedOf(10)).toBeLessThan(10)
    expect(speedOf(60)).toBeLessThan(1.5)
  })

  it('is cut by the cover the world finds between the centre and the piece (blastReach), the piece itself and the explosive left out', () => {
    const speedWith = (reach: number | undefined): { speed: number; calls: { at: number[]; ignore: readonly string[] }[] } => {
      const { world, renderer, scene } = setup({})
      const calls: { at: number[]; ignore: readonly string[] }[] = []
      if (reach !== undefined) (world as unknown as { blastReach: unknown }).blastReach = (_p: number[], at: number[], o: { ignore?: readonly string[] }) => (calls.push({ at, ignore: o.ignore ?? [] }), reach)
      world.addObject('crate', [partState('box', 'wood', { mass: 10 })])
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.6))
      const root = new THREE.Group()
      root.add(mesh)
      root.position.set(2, 0.2, 0)
      scene.add(root)
      renderer.bind('crate', root, { parts: { box: mesh } })
      const piece = renderer.makePiece('crate')
      renderer.explode([0, 0.2, 0], 50000, 8, { visual: false })
      return { speed: Math.hypot(...piece.velocity), calls }
    }
    const open = speedWith(undefined)
    const covered = speedWith(0.1)
    expect(covered.speed).toBeLessThan(open.speed * 0.5)
    expect(covered.calls[0]!.ignore).toContain('crate')
    expect(speedWith(1).speed).toBeCloseTo(open.speed, 5)
  })

  it('makes a bound object without a piece one when the host lets a blast move it, and only then', () => {
    const loosened: string[] = []
    const { renderer, root } = crate({ blastShove: {}, shoveable: (id) => id === 'crate', onLoosened: (id) => loosened.push(id) }, 3, 60)
    expect(renderer.piece('crate')).toBeNull()
    renderer.explode([0, 0.2, 0], 200000, 8, { visual: false })
    const piece = renderer.piece('crate')
    expect(piece).not.toBeNull()
    expect(loosened).toEqual(['crate'])
    expect(piece!.velocity[0]).toBeGreaterThan(1)
    for (let i = 0; i < 30; i++) renderer.update(1 / 60)
    expect(root.position.x).toBeGreaterThan(3.5)

    const fixed = crate({ blastShove: {}, shoveable: () => false }, 3, 60)
    fixed.renderer.explode([0, 0.2, 0], 200000, 8, { visual: false })
    expect(fixed.renderer.piece('crate')).toBeNull()

    const far = crate({ blastShove: {}, shoveable: () => true }, 7.9, 60)
    far.renderer.explode([0, 0.2, 0], 200000, 8, { visual: false })
    expect(far.renderer.piece('crate')).toBeNull()
  })
})
