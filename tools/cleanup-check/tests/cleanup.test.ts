// Every object a module of the SDK puts in the room leaves nothing behind (CLAUDE.md §8): found by itself, so a new item or a new module is in it with no one adding it.
// The test reads `packages/*/package.json`, takes every package that exports `./testing`, calls each `create…TestModule` it exports (with no options: a factory that
// needs some is listed, not skipped in silence), loads the module into a room and, for every catalogue item, spawns it, runs the frames, clears the room and checks:
// the geometries, materials and textures the item brought are disposed (none the scene still draws), the physics world holds the bodies it held before, and the scene
// the nodes it had. No GPU: the renderer is a stub (CLAUDE.md §9); what three.js holds on the GPU follows from `dispose`, which this checks.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { TestableModule } from '@adatechnology/game-contracts'

/** The factories that need options the test cannot guess (they are checked where they are built with them): a list that only shrinks. */
const NEEDS_OPTIONS = ['game-crowd-three createCrowdTestModule', 'game-items-three createItemsTestModule', 'game-characters-three createAvatarTestModule']
const ROOT = resolve(import.meta.dirname, '../../..')
const FRAMES = 30
const FRAME = 1 / 60

type Resource = THREE.BufferGeometry | THREE.Material | THREE.Texture
type Factory = { readonly pkg: string; readonly name: string; readonly create: (options: object) => TestableModule }

/** Every `create…TestModule` of every package that exports `./testing`. */
async function factories(): Promise<Factory[]> {
  const found: Factory[] = []
  for (const dir of readdirSync(join(ROOT, 'packages')).sort()) {
    const manifest = join(ROOT, 'packages', dir, 'package.json')
    if (!existsSync(manifest)) continue
    const exports = (JSON.parse(readFileSync(manifest, 'utf8')) as { exports?: Record<string, { import?: string }> }).exports
    const entry = exports?.['./testing']?.import
    if (!entry) continue
    const loaded = (await import(pathToFileURL(join(ROOT, 'packages', dir, entry)).href)) as Record<string, unknown>
    for (const [name, value] of Object.entries(loaded)) if (/^create\w*TestModule$/.test(name) && typeof value === 'function') found.push({ pkg: dir, name, create: value as Factory['create'] })
  }
  return found
}

const resourcesOf = (root: THREE.Object3D): Set<Resource> => {
  const found = new Set<Resource>()
  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (mesh.geometry) found.add(mesh.geometry)
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
    for (const material of materials) {
      found.add(material)
      for (const value of Object.values(material)) if ((value as THREE.Texture | undefined)?.isTexture) found.add(value as THREE.Texture)
    }
  })
  return found
}

const nodesOf = (root: THREE.Object3D): number => {
  let count = 0
  root.traverse(() => count++)
  return count
}

/** One spawn of the item, its frames and a clear: what it brought and what of that was disposed; undefined (and the item named in `spawnFailures`) when it cannot spawn. */
function cycle(room: TestRoom, itemId: string): { brought: Set<Resource>; disposed: Set<Resource> } | undefined {
  let root: THREE.Object3D
  try {
    root = room.spawn(itemId, [0, 0, -4], 0).root
  } catch (error) {
    spawnFailures.push(`${itemId}: ${error instanceof Error ? error.message : String(error)}`)
    return undefined
  }
  const brought = resourcesOf(root)
  const disposed = new Set<Resource>()
  for (const resource of brought) (resource as THREE.EventDispatcher<{ dispose: object }>).addEventListener('dispose', () => disposed.add(resource))
  for (let index = 0; index < FRAMES; index++) room.update(FRAME)
  room.clear()
  room.update(FRAME)
  return { brought, disposed }
}

const spawnFailures: string[] = []
const engine = await createJoltEngine()
const all = await factories()

describe('cleanup of every catalogue item of every testing module (the room leaves nothing behind)', () => {
  it('finds the modules of the SDK', () => {
    expect(all.length).toBeGreaterThan(5)
  })
  for (const factory of all) {
    it(`${factory.pkg} ${factory.name}: each item, spawned, run and cleared, frees what it brought`, () => {
      const key = `${factory.pkg} ${factory.name}`
      let module: TestableModule
      try {
        module = factory.create({})
      } catch (error) {
        console.info(`cleanup: ${key} needs options (${error instanceof Error ? error.message : String(error)})`)
        expect(NEEDS_OPTIONS, `${key} cannot be built with no options: give it defaults, or list it in NEEDS_OPTIONS (a list that only shrinks)`).toContain(key)
        return
      }
      const world = engine.createWorld({ ...KIT_WORLD })
      const container = document.createElement('div')
      document.body.appendChild(container)
      const renderer = { domElement: document.createElement('canvas'), shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
      const room = createTestRoom({ THREE, container, locale: 'en', catalog: [], renderer, ui: false, physics: createPhysicsLoop(world) })
      const failures: string[] = []
      const started = performance.now()
      const items = module.items('en')
      try {
        try {
          room.loadModule(module)
        } catch (error) {
          console.info(`cleanup: ${key} needs options to load (${error instanceof Error ? error.message : String(error)})`)
          expect(NEEDS_OPTIONS, `${key} cannot be loaded with no options: give it defaults, or list it in NEEDS_OPTIONS (a list that only shrinks)`).toContain(key)
          return
        }
        for (let index = 0; index < 10; index++) room.update(FRAME)
        for (const item of items) {
          // the first cycle may make what is made once and kept (a cache, a pool, the module's bench): only what the second cycle leaves on top of it leaks
          const first = cycle(room, item.id)
          if (!first) continue
          const bodies = world.bodyCount
          const nodes = nodesOf(room.scene)
          const second = cycle(room, item.id)
          if (!second) continue
          const used = resourcesOf(room.scene)
          const kept = [...second.brought].filter((resource) => !first.brought.has(resource) && !used.has(resource) && !second.disposed.has(resource))
          if (kept.length > 0) failures.push(`${item.id}: ${kept.length} not disposed (${[...new Set(kept.map((resource) => resource.type))].join(', ')})`)
          if (world.bodyCount !== bodies) failures.push(`${item.id}: ${world.bodyCount - bodies} bodies left`)
          if (nodesOf(room.scene) !== nodes) failures.push(`${item.id}: ${nodesOf(room.scene) - nodes} scene nodes left`)
        }
      } finally {
        room.dispose()
        world.dispose()
      }
      const unspawned = spawnFailures.splice(0)
      if (unspawned.length) console.info(`cleanup: ${key} could not spawn: ${unspawned.join('; ')}`)
      console.info(`cleanup: ${factory.pkg} ${factory.name}: ${items.length} items in ${Math.round(performance.now() - started)} ms, ${failures.length} failures${failures.length ? `: ${failures.slice(0, 4).join('; ')}` : ''}`)
      expect(failures).toEqual([])
      // an item that cannot spawn in the room is not left out in silence: it fails here by name
      expect(unspawned, `${key}: items that could not spawn`).toEqual([])
    }, 600000)
  }
})
