import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { markKitOrigin } from '@adatechnology/game-contracts'
import { createDestructionRenderer } from '../src/renderer'
import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'
import { FakeWorld, partState } from './fake-world'
import { physicsOption } from './setup-physics'

const run = (renderer: { update(dt: number): void }, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) renderer.update(1 / 60)
}

const bottom = (o: THREE.Object3D): number => {
  o.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(o).min.y
}

/** A table of the furniture catalogue: a top on four legs, each a part of its own, standing on the floor; `depth` m deep, the legs 5 cm in from its long sides. */
const table = (world: FakeWorld, scene: THREE.Scene, renderer: ReturnType<typeof createDestructionRenderer>, depth = 0.8) => {
  const legIds = ['leg_0', 'leg_1', 'leg_2', 'leg_3']
  world.addObject('table', [partState('top', 'wood', { mass: 12 }), ...legIds.map((id) => partState(id, 'wood', { mass: 1.5 }))])
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, depth))
  top.position.y = 0.76
  const legs = legIds.map((_, i) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.74, 0.05))
    leg.position.set(i & 1 ? 0.75 : -0.75, 0.37, (i & 2 ? 1 : -1) * (depth / 2 - 0.05))
    return leg
  })
  const root = new THREE.Group()
  root.add(top, ...legs)
  markKitOrigin(root, { owner: 'test', kind: 'furniture', id: 'table' })
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind('table', root, { parts: { top, ...Object.fromEntries(legIds.map((id, i) => [id, legs[i]!])) } })
  const breakLeg = (i: number): void => {
    const part = world.part('table', legIds[i]!)
    if (part) part.status = 'broken'
    world.emit({ type: 'fracture', object: 'table', part: legIds[i]!, point: [legs[i]!.position.x, 0.3, legs[i]!.position.z], style: 'splinter', fragments: [] })
  }
  return { top, breakLeg }
}

const can = (world: FakeWorld, scene: THREE.Scene, renderer: ReturnType<typeof createDestructionRenderer>, id: string, at: [number, number, number]) => {
  world.addObject(id, [partState('body', 'steel', { mass: 0.45 })])
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.11))
  mesh.position.y = 0.055
  const root = new THREE.Group()
  root.add(mesh)
  root.position.set(...at)
  scene.add(root)
  root.updateMatrixWorld(true)
  renderer.bind(id, root, { parts: { body: mesh } })
  return { root, piece: renderer.makePiece(id) }
}

describe('what lay on a support that is gone falls', () => {
  it('a can asleep on a table falls to the floor when every leg breaks and the top comes down', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    const { top, breakLeg } = table(world, scene, renderer)
    const { root, piece } = can(world, scene, renderer, 'can', [0.2, 0.79, 0])
    run(renderer, 3)
    expect(piece.sleeping).toBe(true)
    expect(bottom(root)).toBeGreaterThan(0.77)
    for (let i = 0; i < 4; i++) breakLeg(i)
    run(renderer, 4)
    expect(renderer.piece('table')).not.toBeNull()
    expect(bottom(top)).toBeLessThan(0.02)
    // the can ends on the top that lies on the floor (4 cm), not where the top was
    expect(bottom(root)).toBeLessThan(0.06)
  })

  // The bare table does not go over: the top's middle is on the line between the two legs beside the gap, and the three legs left pull the weight of the whole
  // inside that line (12 kg top, 1.5 kg legs: 5.8 cm on the 0.8 m table), so a real table missing one leg stands. What sends it over is weight on the side of the
  // gap: a load of 8 kg (books, a box) near the corner over the missing leg puts the weight of table and load outside the line. Past a few degrees the table's own
  // weight, high in its top, is outside too, so it goes on down to the corner and stays there even when the load slides off. The table is 1.2 m deep: a 0.8 m one
  // lands on the corner with its weight only 7 cm inside its long side and the turn it carries takes it on over that side onto its top, as a real one would.
  it('a table missing one leg with a load near the gap goes over toward the gap: the weight of the two is outside the line between the two legs beside it', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    const { top, breakLeg } = table(world, scene, renderer, 1.2)
    world.addObject('books', [partState('body', 'wood', { mass: 8 })])
    const books = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.25))
    books.position.y = 0.05
    const load = new THREE.Group()
    load.add(books)
    load.position.set(-0.6, 0.78, -0.45)
    scene.add(load)
    load.updateMatrixWorld(true)
    renderer.bind('books', load, { parts: { body: books } })
    renderer.makePiece('books')
    run(renderer, 3)
    breakLeg(0)
    run(renderer, 4)
    expect(renderer.piece('table')).not.toBeNull()
    // the corner over the gap (leg 0 at -x, -z) comes down to the floor; the one across stays up
    top.updateMatrixWorld(true)
    const gap = new THREE.Vector3(-0.75, 0, -0.55).applyMatrix4(top.matrixWorld)
    const across = new THREE.Vector3(0.75, 0, 0.55).applyMatrix4(top.matrixWorld)
    expect(gap.y).toBeLessThan(0.15)
    expect(across.y).toBeGreaterThan(gap.y + 0.3)
  })

  it('a cupboard-wide table that lost a leg in the middle of a long side, with its centre well inside the other feet, still stands', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    world.addObject('bench', ['top', 'leg_0', 'leg_1', 'leg_2', 'leg_3', 'leg_4', 'leg_5'].map((id) => partState(id, 'wood', { mass: id === 'top' ? 12 : 1.5 })))
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.8))
    top.position.y = 0.76
    const legs = [0, 1, 2, 3, 4, 5].map((i) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.74, 0.05))
      leg.position.set([-0.75, 0, 0.75][i % 3]!, 0.37, i < 3 ? -0.35 : 0.35)
      return leg
    })
    const root = new THREE.Group()
    root.add(top, ...legs)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('bench', root, { parts: { top, ...Object.fromEntries(legs.map((leg, i) => [`leg_${i}`, leg])) } })
    run(renderer, 1)
    const part = world.part('bench', 'leg_1')
    if (part) part.status = 'broken'
    world.emit({ type: 'fracture', object: 'bench', part: 'leg_1', point: [0, 0.3, -0.35], style: 'splinter', fragments: [] })
    run(renderer, 3)
    expect(renderer.piece('bench')).toBeNull()
    expect(bottom(top)).toBeGreaterThan(0.73)
  })

  it('with both legs of one end broken the table goes over', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    const { top, breakLeg } = table(world, scene, renderer)
    breakLeg(0)
    breakLeg(2)
    run(renderer, 4)
    expect(renderer.piece('table')).not.toBeNull()
    expect(bottom(top)).toBeLessThan(0.3)
  })

  it('a top left on one leg goes over and comes to rest on the floor', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    const { top, breakLeg } = table(world, scene, renderer)
    for (const i of [0, 1, 2]) breakLeg(i)
    run(renderer, 6)
    const piece = renderer.piece('table')
    expect(piece).not.toBeNull()
    expect(bottom(top)).toBeLessThan(0.05)
    expect(piece!.sleeping).toBe(true)
  })

  it('a top left on the two legs of one long side turns over that side until it lies on the floor', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    const { top, breakLeg } = table(world, scene, renderer)
    breakLeg(0)
    breakLeg(1)
    run(renderer, 6)
    const piece = renderer.piece('table')
    expect(piece).not.toBeNull()
    expect(bottom(top)).toBeLessThan(0.05)
    expect(piece!.sleeping).toBe(true)
  })

  it('a piece asleep on another falls when the one under it is knocked away', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    world.addObject('crate', [partState('body', 'wood', { mass: 3 })])
    const crateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4))
    crateMesh.position.y = 0.2
    const crate = new THREE.Group()
    crate.add(crateMesh)
    scene.add(crate)
    crate.updateMatrixWorld(true)
    renderer.bind('crate', crate, { parts: { body: crateMesh } })
    renderer.makePiece('crate')
    run(renderer, 2)
    const { root, piece } = can(world, scene, renderer, 'can', [0, 0.41, 0])
    run(renderer, 3)
    expect(piece.sleeping).toBe(true)
    expect(bottom(root)).toBeGreaterThan(0.38)
    renderer.impulse('crate', [30, 0, 0])
    run(renderer, 3)
    expect(bottom(root)).toBeLessThan(0.02)
  })
})

describe('a fragment asleep over a ground that dropped', () => {
  it('falls to the new ground by itself', () => {
    let floor = 0.5
    const scene = new THREE.Scene()
    const options = { scene, gravity: 9.8, groundAt: () => floor, life: 0 } as unknown as FragmentSystemOptions
    const system = new FragmentSystem(THREE, options)
    const fragment = { id: 'f1', shape: 'chunk', center: [0, 0.55, 0], rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angularVelocity: [0, 0, 0], size: [0.1, 0.1, 0.1], material: 'wood', mass: 1 }
    const mesh = system.spawn(fragment as never, system.materialFor('wood', 0x808080, false), 'home', 10)!
    for (let frame = 0; frame < 120; frame++) system.update(1 / 60)
    expect(mesh.matrixAutoUpdate).toBe(false)
    floor = 0
    for (let frame = 0; frame < 120; frame++) system.update(1 / 60)
    expect(mesh.position.y).toBeLessThan(0.1)
  })
})

describe('after a break nothing is left over air, and nothing collides where nothing is drawn', () => {
  /** A stand of any kind (no furniture mark): a board on four posts, each a part. */
  const stand = (world: FakeWorld, scene: THREE.Scene, renderer: ReturnType<typeof createDestructionRenderer>, lift = 0) => {
    const ids = ['post_0', 'post_1', 'post_2', 'post_3']
    world.addObject('stand', [partState('board', 'wood', { mass: 6 }), ...ids.map((id) => partState(id, 'wood', { mass: 1 }))])
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 0.5))
    board.position.y = lift + 0.615
    const posts = ids.map((_, i) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.04))
      post.position.set(i & 1 ? 0.36 : -0.36, lift + 0.3, i & 2 ? 0.21 : -0.21)
      return post
    })
    const root = new THREE.Group()
    root.add(board, ...posts)
    scene.add(root)
    root.updateMatrixWorld(true)
    renderer.bind('stand', root, { parts: { board, ...Object.fromEntries(ids.map((id, i) => [id, posts[i]!])) } })
    const breakPost = (i: number): void => {
      world.part('stand', ids[i]!)!.status = 'broken'
      world.emit({ type: 'fracture', object: 'stand', part: ids[i]!, point: [0, lift + 0.3, 0], style: 'splinter', fragments: [] })
    }
    return { board, breakPost }
  }

  it('what is left of any object that stood on the floor and lost its footing falls, and the check after the break finds nothing left to fix', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const checked: Array<[string, boolean]> = []
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), onBrokenChecked: (id, released) => checked.push([id, released]) })
    const { board, breakPost } = stand(world, scene, renderer)
    for (let i = 0; i < 4; i++) breakPost(i)
    run(renderer, 4)
    expect(checked.length).toBeGreaterThan(0)
    expect(checked.every(([id, released]) => id === 'stand' && !released)).toBe(true)
    expect(renderer.piece('stand')).not.toBeNull()
    expect(bottom(board)).toBeLessThan(0.02)
  })

  it('one that hangs (nothing under it before the break either) is left to what holds it', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const checked: Array<[string, boolean]> = []
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld(), onBrokenChecked: (id, released) => checked.push([id, released]) })
    const { breakPost } = stand(world, scene, renderer, 1.2)
    breakPost(0)
    run(renderer, 1)
    expect(checked).toEqual([['stand', false]])
    expect(renderer.piece('stand')).toBeNull()
  })

  it('the drawn boxes of an object leave out what broke', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    const { breakPost } = stand(world, scene, renderer)
    expect(renderer.shownBoxes('stand')).toHaveLength(5)
    breakPost(0)
    breakPost(1)
    run(renderer, 0.1)
    const boxes = renderer.shownBoxes('stand')
    expect(boxes).toHaveLength(3)
    // no box is left low where the two front posts were
    expect(boxes.filter((box) => box[1] < 0.1 && box[2] < -0.1)).toEqual([])
  })

  it('a can asleep on a crate wakes in the same update the crate is shoved', () => {
    const scene = new THREE.Scene()
    const world = new FakeWorld()
    const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world: world.asWorld() })
    world.addObject('crate', [partState('body', 'wood', { mass: 3 })])
    const crateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4))
    crateMesh.position.y = 0.2
    const crate = new THREE.Group()
    crate.add(crateMesh)
    scene.add(crate)
    crate.updateMatrixWorld(true)
    renderer.bind('crate', crate, { parts: { body: crateMesh } })
    renderer.makePiece('crate')
    run(renderer, 2)
    const { piece } = can(world, scene, renderer, 'can', [0, 0.41, 0])
    run(renderer, 3)
    expect(piece.sleeping).toBe(true)
    renderer.impulse('crate', [8, 0, 0], [0, 0.35, 0])
    renderer.update(1 / 60)
    expect(piece.sleeping).toBe(false)
  })
})
