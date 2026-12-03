import { createHash } from 'node:crypto'

import type { DeferredQueue } from '@adatechnology/game-contracts'
import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, DestructionWorld } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import type { DestructionRenderer } from '@adatechnology/game-destruction-three'
import { describe, expect, it } from 'vitest'

import { wallPiece } from '../src'
import type { BreachHolePaint } from '../src'
import { fakeDocument } from './helpers/fake-document'
import { THREE, houseOf, planOf } from './helpers/houses'

/**
 * A blast that knocks hundreds of units out of a wall used to repaint the wall once per event (each `chip`, `stage` and `fracture` of it), inside the
 * world's `explode`: 100 ms and more of the first blast's frame. With `holePaint: 'flush'` (the default) the wall is painted once, before the next frame
 * is drawn. These tests hold it to the old drawing: the same masks, the same bricks, the same collision, at every frame that is drawn.
 */

const FRAME = 1 / 60
/** Seconds of frames run after the blast: the pieces and fragments fall and settle, the walls stay as the blast left them. */
const SECONDS = 2
/** A house runs a whole building's world each frame: one second of it. */
const HOUSE_SECONDS = 1
const WALL_Z = -11
/** The room's launchers at its target wall: the PG-7V of the RPG-7 (200 kJ, out to 16 m) and the 40 mm grenade of the M79 (102.4 kJ, out to 12 m). */
const BLASTS = [
  { name: 'RPG-7 (PG-7V)', energy: 200_000, reach: 16 },
  { name: 'M79 (40 mm)', energy: 102_400, reach: 12 },
] as const

/** What a frame shows of the walls: the cut of each shell (its mask), the bricks laid bare (matrices, colours, the core mask) and the lumps on the bars. */
function drawn(root: THREE.Object3D): string {
  const hash = createHash('sha1')
  root.traverse((object) => {
    const mask = object.name === 'breach-shell' ? (object.userData.breachMask as { data: Uint8Array } | undefined) : undefined
    if (mask) hash.update(`shell:${object.parent?.name}`).update(mask.data)
    if (!(object instanceof THREE.InstancedMesh) || !(object.name.startsWith('breach') || object.parent?.name.startsWith('breach'))) return
    hash.update(`${object.name}:${object.count}:${object.visible}`)
    hash.update(new Uint8Array(object.instanceMatrix.array.buffer, 0, object.count * 16 * 4))
    if (object.instanceColor) hash.update(new Uint8Array(object.instanceColor.array.buffer, 0, object.count * 3 * 4))
    const core = (object.material as THREE.Material).userData?.breachCore as { data: Uint8Array } | undefined
    if (core) hash.update(core.data)
  })
  return hash.digest('hex')
}

interface Scene {
  readonly world: DestructionWorld
  readonly renderer: DestructionRenderer
  readonly root: THREE.Object3D
  /** The walls' own update, as the room calls the follower's (`lateSimulate`) and the house its `animate`. */
  readonly simulate: () => void
  /** The flush right before the frame is drawn (`present`). */
  readonly present: () => void
  /** Where a body bumps into the walls, sampled on a grid: the collision the room measures the player against. */
  readonly collision: () => string
  readonly blast: (energy: number, reach: number) => void
  readonly waiting: () => number
  /** The house's breach paint as a frame-budget queue. */
  readonly queue?: DeferredQueue
}

/** The room's target wall: a `wallPiece` in a world of its own, drawn by the destruction renderer and followed by the house renderer (its breach). */
function roomWall(holePaint: BreachHolePaint): Scene {
  const world = createDestruction({ seed: 1 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { scene, world })
  const piece = wallPiece(THREE, { w: 10, h: 3, house: { document: fakeDocument, breachHolePaint: holePaint } })
  const root = piece.build(THREE)
  root.position.set(0, 0, WALL_Z)
  scene.add(root)
  root.updateMatrixWorld(true)
  world.add(piece.spec, { id: 'target_wall', position: [0, 0, WALL_Z] })
  renderer.bind('target_wall', root)
  const follower = piece.follow(root, world, 'target_wall')!
  const collision = (): string => {
    const out: number[] = []
    for (let x = -5; x <= 5; x += 0.25) for (let y = 0; y < 3; y += 0.3) out.push(follower.blocks!(x, WALL_Z, 0.2, y, y + 0.3) ? 1 : 0)
    return out.join('')
  }
  return {
    world, renderer, root, collision,
    simulate: () => follower.update?.(),
    present: () => follower.update?.(),
    blast: (energy, reach) => void world.explode([0, 1.4, WALL_Z + 0.12], energy, reach, 'player'),
    waiting: () => 0,
  }
}

/** A wall of a house (the sobrado's `wall_0_0`), the house bound to the destruction renderer. */
function houseWall(holePaint: BreachHolePaint): Scene {
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { scene, world })
  const { house } = houseOf(planOf('sobrado', 3), { destruction: world, destructionRenderer: renderer, breachHolePaint: holePaint })
  scene.add(house.group)
  const d = house.destruction
  d.activate()
  const wall = house.structure.byId.get('wall_0_0')!
  const point: [number, number, number] = [(wall.aabb[0] + wall.aabb[2]) / 2, 1.4, (wall.aabb[1] + wall.aabb[3]) / 2 + 0.4]
  const ids = [...house.structure.byId.keys()]
  return {
    world, renderer, root: house.group,
    simulate: () => d.animate(FRAME),
    present: () => void d.breach.flush(),
    collision: () => JSON.stringify(ids.map((id) => d.breach.standing(id)?.spans ?? null)),
    blast: (energy, reach) => void world.explode(point, energy, reach, 'player'),
    waiting: () => d.breach.deferredQueue().pending(),
    queue: d.breach.deferredQueue(),
  }
}

/** One frame as the room runs it: the world, the renderer (its events drained in full), the walls; the blast (if any) goes off after the walls' update, from a module's frame. */
function frame(s: Scene, blast?: () => void): void {
  s.world.update(FRAME)
  s.renderer.update(FRAME)
  s.simulate()
  blast?.()
  s.present()
  s.renderer.deferredQueue?.().run(Infinity, () => 0)
}

/** The pieces the renderer moves, each with its drawing: every body has a group in the scene, every piece group in the scene has a body. */
function piecesMatchDrawings(renderer: DestructionRenderer, root: THREE.Object3D): void {
  const scene = root.parent!
  const bodies = new Set(renderer.pieces().map((piece) => piece.root))
  for (const body of bodies) expect(body.parent, 'a piece body with no drawing in the scene').not.toBeNull()
  const shows = (group: THREE.Object3D): boolean => {
    let shown = false
    group.traverseVisible((object) => { if ((object as THREE.Mesh).isMesh) shown = true })
    return shown
  }
  // a split that took no mesh along leaves an empty group: nothing is drawn there
  for (const child of scene.children) if (child.name.startsWith('destruction-piece-') && shows(child)) expect(bodies.has(child), `${child.name} is drawn with no body`).toBe(true)
}

const SCENES = [
  { name: "the room's target wall", make: roomWall, seconds: SECONDS },
  { name: 'a house wall', make: houseWall, seconds: HOUSE_SECONDS },
] as const

describe('the hole of a wall is painted once per blast, as it was drawn on every event', () => {
  for (const { name, make, seconds } of SCENES) {
    for (const blast of BLASTS) {
      it(`${blast.name} at ${name}: every drawn frame shows the same walls and the same collision, and ends with the same events and pieces`, () => {
        const reference = make('event')
        const once = make('flush')
        const events = { reference: [] as DestructionEvent[], once: [] as DestructionEvent[] }
        reference.world.on('*', (event) => events.reference.push(event))
        once.world.on('*', (event) => events.once.push(event))
        for (let f = 0; f < seconds / FRAME; f++) {
          const go = f === 1
          frame(reference, go ? () => reference.blast(blast.energy, blast.reach) : undefined)
          frame(once, go ? () => once.blast(blast.energy, blast.reach) : undefined)
          // what the player sees and bumps into is the same at every frame, and no wall is left with its hole unpainted when the frame is drawn
          expect(drawn(once.root), `frame ${f}`).toBe(drawn(reference.root))
          expect(once.collision(), `frame ${f}`).toBe(reference.collision())
          expect(once.waiting(), `frame ${f}`).toBe(0)
          piecesMatchDrawings(once.renderer, once.root)
        }
        expect(events.once.length).toBeGreaterThan(0)
        // the ids of torn bits count across every world of the process (a module counter of game-destruction): read without the count
        const plain = (list: DestructionEvent[]): string[] => list.map((event) => JSON.stringify(event).replace(/#t\d+-/g, '#t-'))
        expect(plain(events.once)).toEqual(plain(events.reference))
        expect(once.renderer.stats()).toEqual(reference.renderer.stats())
        const poses = (s: Scene) => s.renderer.pieces().map((piece) => [piece.objectId, piece.root.position.toArray(), piece.root.quaternion.toArray()])
        expect(poses(once)).toEqual(poses(reference))
      })
    }
  }
})

describe('painting a blast hole', () => {
  // sha1 of the drawing (`drawn`) and of the collision the blast leaves, recorded with the paint as it was before it was made cheaper (one paint per event):
  // the faster paint draws the same bricks, the same cut and the same lumps, byte for byte
  const RECORDED: Record<string, readonly [string, string]> = {
    "the room's target wall|RPG-7 (PG-7V)": ['4521f9c341579674465045e4ae3fc8db875b1d2d', '08d9597f1f4da429a0c03ad11b80df3045117af8'],
    "the room's target wall|M79 (40 mm)": ['94d55a5b0ae9768535e75379770837f13fb75557', '01b2dd1269a50e3c408ed28d23fddcf67a07e1c3'],
    'a house wall|RPG-7 (PG-7V)': ['0b73967452086ec1dbd6305d80eda9cc7e830f06', 'd20d26160a59edf203e9500cb5dc9db7e3f316af'],
    'a house wall|M79 (40 mm)': ['af4a55f4a5bfe9d07ffe37379c1ec89c94f17ac3', 'cd0ec8031313d5aff0cd65fa4c555b1e5aed7cf3'],
  }
  for (const { name, make } of SCENES) {
    for (const blast of BLASTS) {
      for (const holePaint of ['event', 'flush'] as const) {
        it(`draws the hole of ${blast.name} at ${name} as it always did (holePaint '${holePaint}')`, () => {
          const s = make(holePaint)
          s.blast(blast.energy, blast.reach)
          s.present()
          expect([drawn(s.root), createHash('sha1').update(s.collision()).digest('hex')]).toEqual(RECORDED[`${name}|${blast.name}`])
        })
      }
    }
  }

  it('paints each wall once for all the events of a blast, and only when the frame asks for it', () => {
    const s = roomWall('flush')
    let paints = 0
    const count = (root: THREE.Object3D): number => {
      let units = 0
      root.traverse((object) => { if (object.name.startsWith('breach:')) units++ })
      return units
    }
    const before = count(s.root)
    const units = new Set<THREE.Object3D>()
    s.blast(BLASTS[0].energy, BLASTS[0].reach)
    // nothing painted inside the blast: the wall is still drawn whole
    expect(count(s.root)).toBe(before)
    s.present()
    s.root.traverse((object) => { if (object.name.startsWith('breach:')) { units.add(object); paints++ } })
    expect(paints).toBe(1)
    s.present()
    s.root.traverse((object) => { if (object.name.startsWith('breach:')) expect(units.has(object), 'a second flush paints nothing new').toBe(true) })
    expect(s.collision()).toContain('0')
  })

  it("in a frame budget, the holes go first and each wall is one unit: no frame passes the budget by more than one wall's paint", () => {
    const BUDGET_MS = 4
    const PAINT_MS = 3
    const s = houseWall('flush')
    const queue = s.queue!
    queue.attach?.()
    s.blast(4_000_000, 6)
    const waiting = queue.pending()
    expect(waiting).toBeGreaterThan(1)
    let now = 0
    let frames = 0
    while (queue.pending() > 0) {
      const start = now
      let ran = 0
      // the fake clock: each read after a paint is one paint later
      const clock = (): number => (now = start + PAINT_MS * ++ran)
      queue.run(start + BUDGET_MS, clock)
      expect(now - start, `frame ${frames}`).toBeLessThanOrEqual(BUDGET_MS + PAINT_MS)
      frames++
    }
    expect(frames).toBeGreaterThan(1)
    expect(frames).toBeLessThanOrEqual(waiting)
  })
})
