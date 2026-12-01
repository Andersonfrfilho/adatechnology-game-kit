// What the checks of this tool share: every testing module of the SDK, found by itself, and a room to load one into (Jolt physics, stub renderer: no GPU).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import * as THREE from 'three'

import { createPhysicsLoop } from '@adatechnology/game-physics'
import type { PhysicsWorld } from '@adatechnology/game-physics'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import type { TestableModule } from '@adatechnology/game-contracts'

/** The factories that need options the tests cannot guess (they are checked where they are built with them): a list that only shrinks. */
export const NEEDS_OPTIONS = ['game-crowd-three createCrowdTestModule', 'game-items-three createItemsTestModule', 'game-characters-three createAvatarTestModule']
export const ROOT = resolve(import.meta.dirname, '../../../..')
export const FRAME = 1 / 60

export type Factory = { readonly pkg: string; readonly name: string; readonly create: (options: object) => TestableModule }

/** Every `create…TestModule` of every package that exports `./testing` (its built `dist`: run `pnpm build` first). */
export async function factories(): Promise<Factory[]> {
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

/** A room on `world`, drawn by a renderer that draws nothing. */
export function roomOn(world: PhysicsWorld): TestRoom {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const renderer = { domElement: document.createElement('canvas'), shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  return createTestRoom({ THREE, container, locale: 'en', catalog: [], renderer, ui: false, physics: createPhysicsLoop(world) })
}
