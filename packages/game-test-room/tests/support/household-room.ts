import * as THREE from 'three'
import { castWithMember, createFixtureEmitters, createObjectControls, polylineLength, wireRuns } from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { MATERIALS } from '@adatechnology/game-destruction'
import type { TestableItem } from '@adatechnology/game-contracts'
import type { TestRoom, TestRoomItem } from '../../src'
import { demoItems } from '../fixtures/demo-items'
import { makeRoom } from '../helpers'

/** The furniture area of the interactables page (`examples/interactables-test-area/src/area.js`), the module every room of the kit loads the household pieces from. */
const AREA_PATH = '../../../../examples/interactables-test-area/src/area.js'

type TestModule = Parameters<TestRoom['loadModule']>[0]
type AreaFactory = (options: Record<string, unknown>) => TestModule

/** What every free slot of a piece holds in these rooms, and what a letter does in the hand. */
const STOCK = 'milk_carton'
/** The pieces that come stocked from a pool of the goods catalogue (`CONTENT_KEYS` of examples/interactables-test-area/src/entry.js); the rest hold only what the piece itself puts in. */
const STOCKED = new Set(['fridge', 'fridge_compact', 'kitchen_cabinet_base', 'kitchen_cabinet_wall', 'pantry', 'wardrobe', 'dresser', 'nightstand', 'bathroom_cabinet', 'trash_bin', 'wheelie_bin', 'mailbox', 'cooler'])
const READ_USE = { clip: 'read', consumes: false, effect: { id: 'read' } } as const

const drawn = (type: string, THREE_LIB: typeof THREE): THREE.Object3D => {
  const group = new THREE_LIB.Group()
  const mesh = new THREE_LIB.Mesh(new THREE_LIB.BoxGeometry(0.06, 0.1, 0.06), new THREE_LIB.MeshStandardMaterial())
  mesh.position.y = 0.05
  mesh.name = type
  group.add(mesh)
  return group
}

/** A catalogue item of the room that is read in the hand (a letter, a bill). */
const readable = (id: string): TestRoomItem => {
  const { fluid: _fluid, seal: _seal, ...dry } = demoItems('en').find((item) => item.id === 'glass_bottle') as TestRoomItem
  return { ...dry, id, name: id, use: { ...READ_USE } }
}

export async function householdArea(): Promise<TestModule> {
  const { createFurnitureArea } = (await import(/* @vite-ignore */ AREA_PATH)) as { createFurnitureArea: AreaFactory }
  const { drawSlotContents } = GameInteractablesThree
  const fillContainers = (THREE_LIB: typeof THREE, group: THREE.Object3D, spec: Parameters<typeof drawSlotContents>[2], type: string): void => {
    drawSlotContents(THREE_LIB, group, spec, { buildItem: (stack) => drawn(stack.type, THREE_LIB), ...(STOCKED.has(type) ? { roll: (_container: unknown, free: readonly unknown[]) => free.map(() => ({ type: STOCK, qty: 1 })) } : {}) })
  }
  return createFurnitureArea({ GameInteractablesHousehold, GameInteractablesThree, fillContainers, createFixtureEmitters, createObjectControls, polylineLength, wireRuns, castWithMember, materials: MATERIALS })
}

/** The pieces of the household area, built nowhere: to know what there is before a room is made. */
export const householdItems = async (): Promise<readonly TestableItem[]> => (await householdArea()).items('en')

/** A room with the household area loaded, the readable things a letter needs in the hand, the pieces it offers and a way to put one on the next free place of its floor. */
export async function householdRoom(): Promise<{ readonly room: TestRoom; readonly items: readonly TestableItem[]; readonly spawn: (item: { readonly id: string }) => ReturnType<TestRoom['spawn']> }> {
  const room = makeRoom({ scenery: { table: null, shelf: null }, catalog: demoItems('en', [readable('letter'), readable('bill'), readable('flyer'), readable('postcard')]) })
  const area = await householdArea()
  room.loadModule(area)
  const slot = slots()
  const spawn = (item: { readonly id: string }): ReturnType<TestRoom['spawn']> => {
    const piece = room.spawn(item.id, slot(), 0)
    runFor(room, 0.1)
    return piece
  }
  return { room, items: area.items('en'), spawn }
}

export const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
export const runFor = (room: TestRoom, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) room.update(1 / 60)
}
const menu = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('[data-action-menu]')].at(-1)
/** The ids of the actions the open menu lists. */
export const listed = (): string[] => [...(menu()?.querySelectorAll<HTMLElement>('button') ?? [])].map((button) => button.dataset.action ?? '')
export const menuIsOpen = (): boolean => menu()?.classList.contains('open') === true
/** Clicks an entry of the open menu; false when it is not listed. */
export const choose = (id: string): boolean => {
  const button = menu()?.querySelector<HTMLButtonElement>(`[data-action="${id}"]`)
  button?.click()
  return button !== undefined && button !== null
}

/** The drawn stacks of a piece (`userData.contents`). */
export const stacksOf = (root: THREE.Object3D): THREE.Object3D[] => {
  const found: THREE.Object3D[] = []
  root.traverse((node) => {
    if (node.userData.contents) found.push(node)
  })
  return found
}

/** The leaf parts a piece opens (the parts its `open_*` clips move). */
export const leafPartsOf = (item: TestableItem): string[] => [...new Set((item.animations ?? []).filter((clip) => /^open/.test(clip.id)).flatMap((clip) => Object.keys(clip.keys[clip.keys.length - 1]?.parts ?? {})))]

/** Where a person stands to look at a stack: straight in front of it, or looking down from the front (a lid, a flap, the top of a box). */
export const EYES: ReadonlyArray<readonly [number, number, number]> = [[0, 0.1, 1.3], [0, 0.9, 0.9], [0, 1.2, 0.35]]

/** The eye at `eye` from the stack, looking at it. */
export const lookAt = (room: TestRoom, node: THREE.Object3D, eye: readonly [number, number, number] = EYES[0]!): void => {
  const centre = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3())
  room.look([centre.x + eye[0], centre.y + eye[1], centre.z + eye[2]], [centre.x, centre.y, centre.z])
}

/** Opens every leaf of a piece and lets them swing. */
export const openAll = (room: TestRoom, item: TestableItem, objectId: string): void => {
  for (const part of leafPartsOf(item)) if (room.useLeaf(objectId, part)) runFor(room, 3)
}

/** Looks at each stack of the piece in turn, front first, from each eye, and returns the first one the menu offers to take, with the eye and what the menu listed; closes the menu again. */
export const offeredStack = (room: TestRoom, root: THREE.Object3D): { readonly node: THREE.Object3D; readonly eye: readonly [number, number, number]; readonly entries: string[] } | null => {
  root.updateMatrixWorld(true)
  const front = (node: THREE.Object3D): number => new THREE.Box3().setFromObject(node).max.z
  for (const node of stacksOf(root).sort((a, b) => front(b) - front(a))) {
    for (const eye of EYES) {
      lookAt(room, node, eye)
      press('KeyU')
      const entries = listed()
      if (menuIsOpen()) press('KeyU')
      if (entries.includes('take')) return { node, eye, entries }
    }
  }
  return null
}

const COLUMNS = 10
const SPACING = 2.8
/** The places of the floor in a 10 by 4 grid (the arena is 28 m across), one after the other: no piece stands where another did and the room is never cleared. */
const slots = (): (() => [number, number, number]) => {
  let used = 0
  return () => {
    if (used >= COLUMNS * 4) throw new Error('the room is full')
    const at = used++
    return [-12.6 + (at % COLUMNS) * SPACING, 0, -10 + Math.floor(at / COLUMNS) * 5]
  }
}
/** The piece, built on its own (no room): what it draws, to know whether it holds anything. */
export const builtOf = (item: TestableItem): THREE.Object3D => item.build(THREE) as THREE.Object3D
