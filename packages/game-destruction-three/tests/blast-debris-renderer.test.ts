import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createDestructionRenderer } from '../src/renderer'
import type { Piece, RendererOptions } from '../src/types'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

/** `count` crates of `size` metres in a row away from the blast at the origin, each bound and (with `piece`) already a piece. */
const crates = (count: number, size: number, options: Partial<RendererOptions>, piece = true) => {
  const scene = new THREE.Scene()
  const world = new FakeWorld()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), eventBudgetMs: Infinity, ...options })
  const pieces: Piece[] = []
  for (let i = 0; i < count; i++) {
    const id = `crate${i}`
    world.addObject(id, [partState('box', 'wood', { mass: 10 })])
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size))
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(1.5 + (i % 8) * 0.5, size / 2, Math.floor(i / 8) * 0.5)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(id, root, { parts: { box: mesh } })
    if (piece) pieces.push(renderer.makePiece(id))
  }
  return { renderer, pieces, scene, world }
}

// the wave presses on the area a body shows (the release's side-on impulse), so these small crates need more energy than before to be shoved at all
const moving = (pieces: readonly Piece[]): number => pieces.filter((p) => Math.hypot(...p.velocity) > 0.5).length

describe('the debris of a blast (spec 008 D4)', () => {
  it('without the option the whole blast shoves in its own frame, as before', () => {
    const { renderer, pieces } = crates(40, 0.3, {})
    renderer.explode([0, 0.2, 0], 1000000, 8, { visual: false })
    expect(moving(pieces)).toBe(40)
  })

  it('with the option the shoves wait their turn, from the numbers given, and all are in by the maximum delay', () => {
    const { renderer, pieces } = crates(40, 0.3, { blastDebris: { wakeCostTargetMs: 0, minWakesPerFrame: 4, maxWakeDelay: 0.1 } })
    renderer.explode([0, 0.2, 0], 1000000, 8, { visual: false })
    expect(moving(pieces)).toBe(4)
    for (let frame = 0; frame < 3; frame++) renderer.update(1 / 60)
    expect(moving(pieces)).toBeGreaterThan(4)
    expect(moving(pieces)).toBeLessThan(40)
    for (let frame = 0; frame < 8; frame++) renderer.update(1 / 60)
    expect(moving(pieces)).toBeGreaterThan(30)
  })

  it('a queued shove reaches only the body it was queued for, not one made again under the same id', () => {
    const { renderer, pieces, scene } = crates(40, 0.3, { blastDebris: { wakeCostTargetMs: 0, minWakesPerFrame: 4, maxWakeDelay: 0.1 } })
    renderer.explode([0, 0.2, 0], 1000000, 8, { visual: false })
    // the farthest crate still waits its shove; it leaves and comes back as a new piece of the same id
    const last = pieces[pieces.length - 1]!
    expect(Math.hypot(...last.velocity)).toBeLessThan(0.5)
    renderer.unbind(last.objectId)
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3))
    const root = new THREE.Group()
    root.add(mesh)
    root.position.set(-6, 0.15, -6)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind(last.objectId, root, { parts: { box: mesh } })
    const again = renderer.makePiece(last.objectId)
    for (let frame = 0; frame < 11; frame++) renderer.update(1 / 60)
    expect(moving(pieces.slice(0, -1))).toBeGreaterThan(30)
    expect(Math.hypot(...again.velocity)).toBeLessThan(0.5)
  })

  it('a blast can override the numbers of the renderer that are its own (how long its debris waits, how many pieces)', () => {
    const { renderer, pieces } = crates(40, 0.3, { blastDebris: { wakeCostTargetMs: 0, minWakesPerFrame: 4 } })
    renderer.explode([0, 0.2, 0], 1000000, 8, { visual: false, debris: { maxWakeDelay: 0 } })
    expect(moving(pieces)).toBe(40)
  })

  it('only the count the measured cost allows enters physics, the big ones first; the rest stay where they stand', () => {
    const loosened: string[] = []
    const { renderer } = crates(12, 0.3, { blastDebris: { minPhysicsPieces: 2, maxPhysicsPieces: 5 }, shoveable: () => true, onLoosened: (id) => loosened.push(id) }, false)
    renderer.explode([0, 0.2, 0], 1000000, 8, { visual: false })
    expect(loosened).toHaveLength(5)
    const small = crates(12, 0.05, { blastDebris: { minPhysicsPieces: 2, maxPhysicsPieces: 5, chipSize: 0.15 }, shoveable: () => true }, false)
    small.renderer.explode([0, 0.2, 0], 20000000, 8, { visual: false, debris: { maxPhysicsPieces: 3 } })
    const bodies = Array.from({ length: 12 }, (_, i) => small.renderer.piece(`crate${i}`)).filter((p) => p !== null)
    expect(bodies).toHaveLength(3)
  })

  it('far and old debris at rest fades: its body goes, its root shrinks away and the host disposes it', () => {
    const faded: string[] = []
    const { renderer, pieces } = crates(3, 0.3, { blastDebris: { far: { distance: 10, age: 0, action: 'fade', fadeSeconds: 0.2 } }, focus: () => [100, 0, 0], onDebrisFaded: (id) => faded.push(id) })
    for (let frame = 0; frame < 240; frame++) renderer.update(1 / 60)
    expect(faded.sort()).toEqual(['crate0', 'crate1', 'crate2'])
    expect(pieces.every((p) => renderer.piece(p.objectId) === null)).toBe(true)
  })

  it('far and old debris sleeps by default and stays in the world', () => {
    const { renderer, pieces } = crates(3, 0.3, { blastDebris: { far: { distance: 10, age: 0 } }, focus: () => [100, 0, 0] })
    for (let frame = 0; frame < 240; frame++) renderer.update(1 / 60)
    expect(pieces.every((p) => p.sleeping)).toBe(true)
    expect(renderer.pieces().length).toBe(3)
  })

  it('over the cap of pieces alive the oldest at rest fade, near or far', () => {
    const faded: string[] = []
    const { renderer } = crates(6, 0.3, { blastDebris: { maxLivePieces: 4 }, onDebrisFaded: (id) => faded.push(id) })
    for (let frame = 0; frame < 240; frame++) renderer.update(1 / 60)
    expect(faded).toHaveLength(2)
    expect(renderer.pieces().length).toBe(4)
  })
})

describe('the shove of a piece resting on the ground reads the ground (blastDirection, one rule with the bodies)', () => {
  const lone = () => {
    const { renderer, pieces } = crates(1, 0.5, {})
    return { renderer, piece: pieces[0]! }
  }

  it('a charge on the floor beside it throws it up along the ray, a charge above it pushes it along the floor and never into it', () => {
    const floor = lone()
    floor.renderer.explode([0.5, 0, 0], 4_000_000, 10, { visual: false })
    const low = floor.piece.velocity
    expect(Math.hypot(...low)).toBeGreaterThan(0.5)
    expect(low[1]).toBeGreaterThan(0.1 * Math.hypot(low[0], low[2]))
    const above = lone()
    above.renderer.explode([0.5, 2, 0], 4_000_000, 10, { visual: false })
    const high = above.piece.velocity
    expect(Math.hypot(high[0], high[2])).toBeGreaterThan(0.5)
    expect(high[1]).toBeGreaterThanOrEqual(-1e-6)
  })

  it('a piece in the air keeps the direct ray: nothing under it takes the push', () => {
    const { renderer, pieces } = crates(1, 0.5, {})
    const piece = pieces[0]!
    piece.root.position.y = 3
    piece.root.updateMatrixWorld(true)
    renderer.explode([0.5, 4.5, 0], 4_000_000, 10, { visual: false })
    expect(piece.velocity[1]).toBeLessThan(-0.5)
  })
})
