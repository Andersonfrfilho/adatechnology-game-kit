import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructibleSpec, DestructionEvent, JointSpec, PartSpec, Vec3 } from '@adatechnology/game-destruction'

import { KIT_RULE } from '../src/kit-energy'
import type { KitEnergyOver } from '../src/kit-energy'
import { createDestructionRenderer } from '../src/renderer'
import type { Piece } from '../src/types'
import { physicsOption } from './setup-physics'

const STRETCH = 0.105
const STRETCHES = 30

/** A galvanised mast as the furniture room lays it: a 4.2 cm pipe (2.6 mm wall) in stretches welded to each other, the lowest set in the ground. */
const mast = (): DestructibleSpec => {
  const parts: PartSpec[] = []
  const joints: JointSpec[] = []
  for (let i = 0; i < STRETCHES; i++) {
    parts.push({ id: `pipe_${i}`, material: 'steel', shape: { kind: 'box', size: [0.042, STRETCH, 0.042] }, position: [0, STRETCH * (i + 0.5), 0], fill: 0.24, thickness: 0.0026, mass: 0.27, ...(i === 0 ? { anchored: true } : {}) })
    if (i > 0) joints.push({ a: `pipe_${i - 1}`, b: `pipe_${i}`, kind: 'weld' })
  }
  return { name: 'mast', fixed: true, parts, joints }
}

const setup = () => {
  const world = createDestruction({ seed: 2 })
  const scene = new THREE.Scene()
  const overs: KitEnergyOver[] = []
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity, onKitEnergy: (over) => overs.push(over) })
  const spec = mast()
  world.add(spec, { id: 'mast', position: [0, 0, 0] })
  const root = new THREE.Group()
  const meshes: Record<string, THREE.Mesh> = {}
  for (const part of spec.parts) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, STRETCH, 12))
    mesh.position.set(...(part.position as Vec3))
    root.add(mesh)
    meshes[part.id] = mesh
  }
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('mast', root, { parts: meshes })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      world.update(1 / 60)
      renderer.update(1 / 60)
    }
  }
  return { world, renderer, events, run, overs }
}

/** N·m the plastic hinge a piece leans on still holds (0 with none). */
const heldBy = (piece: Piece): number => (piece as Piece & { hinge?: { plastic?: { moment: number } } }).hinge?.plastic?.moment ?? 0

/** Degrees between a piece's up and the world's. */
const tilt = (piece: Piece): number => {
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(piece.root.getWorldQuaternion(new THREE.Quaternion()))
  return (Math.acos(Math.min(1, up.y)) * 180) / Math.PI
}

describe('a pipe holed at one height bends there and comes down, leaning on what is left of its steel', () => {
  it('the part above the holes leans on a plastic hinge: held while the steel takes its weight, it bends over little by little once it no longer does, and lies down', () => {
    const { world, renderer, events, run, overs } = setup()
    run(0.5)
    const height = 1.0
    const shoot = (i: number) => world.shoot([0.006 * ((i % 3) - 1), height + 0.008 * (i % 4), 5], [0, 0, -1], 2000, 7.62, 'test')
    let i = 0
    for (; i < 40 && !events.some((e) => e.type === 'yield'); i++) {
      shoot(i)
      run(0.05)
    }
    const first = events.find((e): e is Extract<DestructionEvent, { type: 'yield' }> => e.type === 'yield')!
    expect(first, 'the section yields').toBeDefined()
    run(0.5)
    const leaning = renderer.pieces().find((p) => p.objectId !== 'mast')!
    expect(leaning, 'what stood above came loose as a piece of its own').toBeDefined()
    // half the section left holds the 3 kg above it: it stands on the hinge
    run(1.5)
    expect(tilt(leaning), 'held by the steel left').toBeLessThan(5)
    // more holes in the same place: the steel left can no longer hold it
    const angles: number[] = []
    for (let k = 0; k < 40 && tilt(leaning) < 60; k++) {
      // the shooter goes on until the steel left can no longer hold it, then watches it go over
      if (heldBy(leaning) > 0.5) shoot(i++)
      run(0.1)
      angles.push(tilt(leaning))
    }
    const started = angles.findIndex((a) => a > 3)
    expect(started, 'it leans').toBeGreaterThanOrEqual(0)
    expect(angles.at(-1)!, 'and comes down').toBeGreaterThan(60)
    // bending over, not dropping: it passes through the angles in between, a frame at a time
    const passed = angles.slice(started).filter((a) => a > 5 && a < 55)
    expect(passed.length, 'seen leaning on the way down').toBeGreaterThan(1)
    // it bent at the holes and lies on the ground beside its stub
    run(3)
    expect(tilt(leaning)).toBeGreaterThan(75)
    // the kit only started the lean: its weight did the rest (CLAUDE.md §12)
    expect(renderer.kitEnergy().find((tally) => tally.rule === KIT_RULE.PLASTIC_LEAN)?.pushes ?? 0).toBeGreaterThan(0)
    expect(overs).toEqual([])
    renderer.dispose()
  })

  it('a concrete pole cut at 1 m: what stood above stands on the bars; once the rounds cut them it goes over about the cut and lies down', () => {
    const world = createDestruction({ seed: 3 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
    const cage = { reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [0.1, 0.1, 0.26] as Vec3, bond: 'stack' as const, mortar: 'concrete' }, structure: { role: 'column' as const } }
    const parts: PartSpec[] = [{ id: 'foot', material: 'concrete', shape: { kind: 'box', size: [0.32, 0.3, 0.32] }, position: [0, 0.15, 0], mass: 18, anchored: true, ...cage }]
    const joints: JointSpec[] = []
    let below = 'foot'
    for (let k = 0; k < 8; k++) {
      const id = `shaft_${k}`
      parts.push({ id, material: 'concrete', shape: { kind: 'box', size: [0.26, 0.7, 0.26] }, position: [0, 0.3 + 0.7 * (k + 0.5), 0], mass: 26, ...cage })
      joints.push({ a: below, b: id, kind: 'rebar' })
      below = id
    }
    world.add({ name: 'pole', fixed: true, parts, joints }, { id: 'pole', position: [0, 0, 0] })
    const root = new THREE.Group()
    const meshes: Record<string, THREE.Mesh> = {}
    for (const part of parts) {
      const size = part.shape.kind === 'box' ? part.shape.size : [0.3, 0.3, 0.3]
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]))
      mesh.position.set(...(part.position as Vec3))
      root.add(mesh)
      meshes[part.id] = mesh
    }
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('pole', root, { parts: meshes })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        world.update(1 / 60)
        renderer.update(1 / 60)
      }
    }
    run(0.5)
    // a rifle round takes only its crater (two calibres deep) and its tunnel out of the concrete: the 26 cm section is cut after some 350 of them
    for (let k = 0; k < 600 && !events.some((e) => e.type === 'yield'); k++) {
      world.shoot([0.04 * ((k % 5) - 2), 1.0 + 0.01 * (k % 3), 6], [0, 0, -1], 2000, 7.62, 'test')
      run(0.05)
    }
    run(1)
    const leaning = renderer.pieces().find((p) => p.objectId !== 'pole')!
    expect(leaning, 'what stood above the cut came loose').toBeDefined()
    expect(tilt(leaning), 'the bars hold it up').toBeLessThan(5)
    for (let k = 0; k < 30 && heldBy(leaning) > 0; k++) {
      world.shoot([-0.1 + 0.1 * (k % 3), 1.0, 6], [0, 0, -1], 2000, 7.62, 'test')
      run(0.05)
    }
    expect(heldBy(leaning), 'every bar cut').toBe(0)
    run(4)
    expect(tilt(leaning), 'it went over about the cut').toBeGreaterThan(60)
    renderer.dispose()
  })

  it('a pole cut low in a tall foot (the padrão: its foot is cast with the lowest stretch, 90 cm): once the rounds cut its bars it goes over about the cut, through the foot above the cut, and lies down', () => {
    const world = createDestruction({ seed: 3 })
    const scene = new THREE.Scene()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world, eventBudgetMs: Infinity })
    const cage = { reinforcement: { material: 'steel', spacing: 0.1, diameter: 0.01 }, units: { size: [0.1, 0.1, 0.3] as Vec3, bond: 'stack' as const, mortar: 'concrete' }, structure: { role: 'column' as const } }
    const parts: PartSpec[] = [{ id: 'foot', material: 'concrete', shape: { kind: 'box', size: [0.3, 0.9, 0.3] }, position: [0, 0.45, 0], mass: 190, anchored: true, ...cage }]
    const joints: JointSpec[] = []
    let below = 'foot'
    for (let k = 0; k < 8; k++) {
      const id = `shaft_${k}`
      parts.push({ id, material: 'concrete', shape: { kind: 'box', size: [0.26, 0.7, 0.26] }, position: [0, 0.9 + 0.7 * (k + 0.5), 0], mass: 26, ...cage })
      joints.push({ a: below, b: id, kind: 'rebar' })
      below = id
    }
    world.add({ name: 'pole', fixed: true, parts, joints }, { id: 'pole', position: [0, 0, 0] })
    const root = new THREE.Group()
    const meshes: Record<string, THREE.Mesh | THREE.Mesh[]> = {}
    for (const part of parts) {
      const size = part.shape.kind === 'box' ? part.shape.size : [0.3, 0.3, 0.3]
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]))
      mesh.position.set(...(part.position as Vec3))
      root.add(mesh)
      meshes[part.id] = mesh
    }
    // the foot is drawn as the padrão's is: its block, and the collar at the seam the stretch above stands on (each a fixed body of its own, 55 cm over the cut)
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.32))
    collar.position.set(0, 0.87, 0)
    root.add(collar)
    meshes.foot = [meshes.foot as THREE.Mesh, collar]
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('pole', root, { parts: meshes })
    const events: DestructionEvent[] = []
    world.on('*', (e) => events.push(e))
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        world.update(1 / 60)
        renderer.update(1 / 60)
      }
    }
    run(0.5)
    // a rifle round takes only its crater (two calibres deep) and its tunnel out of the concrete: hundreds of them before the 30 cm foot is cut
    for (let k = 0; k < 1000 && !events.some((e) => e.type === 'yield'); k++) {
      world.shoot([0.1 * ((k % 3) - 1), 0.3 + 0.006 * (k % 4), 3], [0, 0, -1], 2000, 7.62, 'test')
      run(0.05)
    }
    run(1)
    const leaning = renderer.pieces().find((p) => p.objectId !== 'pole')!
    expect(leaning, 'what stood above the cut came loose').toBeDefined()
    // more of the foot above the cut is shot away while the pole leans on its bars: its fixed bodies are made again
    const chips = events.filter((e) => e.type === 'chip').length
    for (let k = 0; k < 60 && events.filter((e) => e.type === 'chip').length < chips + 2; k++) {
      world.shoot([0, 0.55 + 0.1 * (k % 3), 3], [0, 0, -1], 2000, 7.62, 'test')
      run(0.05)
    }
    expect(events.filter((e) => e.type === 'chip').length, 'the foot above the cut was chipped again').toBeGreaterThan(chips)
    for (let k = 0; k < 120 && heldBy(leaning) > 0; k++) {
      world.shoot([0.1 * ((k % 3) - 1), 0.3 + 0.006 * (k % 4), 3], [0, 0, -1], 2000, 7.62, 'test')
      run(0.05)
    }
    expect(heldBy(leaning), 'every bar cut').toBe(0)
    run(5)
    expect(tilt(leaning), 'it went over about the cut, not propped on the foot above it').toBeGreaterThan(60)
    // once it let go of the hinge and lies down it meets the stub again (CLAUDE.md §12: nothing goes through what is solid): it passes through none of it any more
    const engine = (renderer as unknown as { pieceSys: { engine: { links: Map<Piece, { through?: readonly number[] }> } } }).pieceSys.engine
    expect(engine.links.get(leaning)?.through ?? [], 'it passes through nothing once it lies down').toEqual([])
    // the foot is drawn as the world left it (CLAUDE.md §12: nothing invisible collides, nothing drawn is not there): the stub, cut where the concrete over it came down,
    // its section closed; the collar 55 cm over the cut is gone with the rest
    // (cut by a chip through its section, or parted at the cut into the stub and a piece that goes with what it carried: `sever`, game-destruction `partAtCut`)
    const severed = events.flatMap((e) => (e.type === 'chip' && e.part === 'foot' && e.severed ? [e.severed] : e.type === 'sever' && e.part === 'foot' ? [{ point: e.point }] : []))
    expect(severed.length, 'the world said the foot was cut through').toBeGreaterThan(0)
    const plane = severed[severed.length - 1]!.point[1]
    expect(plane, 'cut low, where the rounds went').toBeLessThan(0.5)
    const [block] = meshes.foot as THREE.Mesh[]
    const drawn = new THREE.Box3().setFromObject(block!)
    expect(drawn.max.y, 'the block of the foot is drawn up to the cut, no higher').toBeLessThanOrEqual(plane + 1e-4)
    expect(drawn.min.y, 'and still from the ground').toBeLessThan(0.01)
    expect(collar.visible, 'the collar over the cut is not drawn').toBe(false)
    // and its cage too: the bars over the cut went with what stood on them, none stands bare in the air over the stub
    const bared = events.filter((e) => e.type === 'expose' && e.part === 'foot').pop()
    expect(bared?.type === 'expose' && bared.bars.length > 0, 'the stub shows its bars').toBe(true)
    const top = bared?.type === 'expose' ? Math.max(...bared.bars.flatMap(([a, b]) => [a[1], b[1]])) : Infinity
    expect(top, 'no bar of the foot is drawn above the cut').toBeLessThanOrEqual(plane + 1e-6)
    renderer.dispose()
  })
})
