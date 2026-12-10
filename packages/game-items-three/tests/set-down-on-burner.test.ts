// A pot put on a burner from the menu sits flat on the grate (docs/checklist-ajustes.md §10.1). The hand let the pot go in the pose it held it (the pan
// held by its handle hangs from the wrist), with its base at the burner: it landed on its rim and stayed leaning on the grate. The class is every goods
// item a burner takes (the `cookware` tool) put on every ring of every household type with a cooking top (the gas stove and the camp stove), as the
// items area of the room draws and holds them.
import { MATERIALS } from '@adatechnology/game-destruction'
import { castWithMember, createFixtureEmitters, createObjectControls, polylineLength, wireRuns } from '@adatechnology/game-interactables'
import * as GameInteractablesHousehold from '@adatechnology/game-interactables-household'
import * as GameInteractablesThree from '@adatechnology/game-interactables-three'
import { createGoodsItems, goodsText } from '@adatechnology/game-items-goods'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createItemsTestModule, ITEM_PREFIX } from '../src'
import { roomPhysics } from './support/room-physics'

/** The furniture area of the interactables page, the module every room of the kit loads the household pieces from. */
const AREA_PATH = '../../../examples/interactables-test-area/src/area.js'
/** The pot stands flat within this, degrees. */
const FLAT_DEGREES = 2
/** How far the base may be from the top of the grate (the solver's contact slop), metres. */
const ON_GRATE = 0.0015
/** The pot stands over the ring within this, metres. */
const OVER_RING = 0.01

const catalog = createGoodsItems()
/**
 * The goods a burner takes (`put_on` asks the hand for the `cookware` tool) that the hand holds as an item: the pot and the pan. The cast-iron skillet is
 * cookware too, but the room takes it up as a weapon of the arsenal, and a weapon in the hand is not offered to the burner (checklist §10.1, open).
 */
const COOKWARE = catalog.list().filter((item) => item.tools?.includes('cookware') && !item.weapon).map((item) => item.id)
const household = GameInteractablesHousehold.createHousehold({ region: 'br', locale: 'en' })
/** The cooking tops: the stove's four rings and the camp stove's ring, with the height of the grate over each (the top of its highest bar). */
const TOPS = [
  { type: 'stove', grate: 0.012 },
  { type: 'camp_stove', grate: 0.017 },
].flatMap(({ type, grate }) => (household.build(type, {}, GameInteractablesHousehold.createRecorder().api).burners ?? []).filter((burner) => burner.id.startsWith('burner')).map((burner) => ({ type, burner: burner.id, at: burner.pos, grate })))

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}
const runFor = (room: TestRoom, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * 60); i++) room.update(1 / 60)
}
const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  window.dispatchEvent(new KeyboardEvent('keyup', { code }))
}
const menu = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('[data-action-menu]')].at(-1)

type FurnitureArea = (options: Record<string, unknown>) => Parameters<TestRoom['loadModule']>[0]
const householdArea = async (): Promise<Parameters<TestRoom['loadModule']>[0]> => {
  const { createFurnitureArea } = (await import(/* @vite-ignore */ AREA_PATH)) as { createFurnitureArea: FurnitureArea }
  return createFurnitureArea({ GameInteractablesHousehold, GameInteractablesThree, createFixtureEmitters, createObjectControls, polylineLength, wireRuns, castWithMember, materials: MATERIALS })
}

type Sat = { readonly tilt: number; readonly height: number; readonly offset: number }

/** Takes `pot` from the floor, puts it on `burner` of a `type` from the object's menu, lets it settle and measures how it sits. */
const putOnBurner = async (top: (typeof TOPS)[number], pot: string, tilted: boolean): Promise<Sat> => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, scenery: { table: null, shelf: null } })
  room.loadModule(createItemsTestModule({ catalog, locale: 'en', translate: goodsText }))
  room.loadModule(await householdArea())
  const stove = room.spawn(top.type, [0, 0, -1.2], 0)
  const thing = room.spawn(`${ITEM_PREFIX}${pot}`, [0.8, 0, -0.4], 0)
  runFor(room, 0.5)
  room.look([0.8, 1.2, 0.4], [0.8, 0.03, -0.4])
  expect(room.grab(), `${pot} is not taken`).toBe(true)
  runFor(room, 1.5)
  // Z tilts the thing in the hand (to pour), held down while the menu is used: the hand holds it tilted as it lets it go
  if (tilted) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' }))
  runFor(room, 0.5)
  stove.root.updateMatrixWorld(true)
  const burner = stove.root.localToWorld(new THREE.Vector3(top.at[0], top.at[1], top.at[2]))
  let chosen = false
  for (const up of [0.6, 0.9, 0.3]) {
    room.look([burner.x, burner.y + up, burner.z + 0.9], [burner.x, burner.y, burner.z])
    press('KeyU')
    const button = menu()?.querySelector<HTMLButtonElement>(`[data-action$="put_on_${top.burner}"]`)
    if (button && !button.disabled) {
      button.click()
      chosen = true
      break
    }
    if (menu()?.classList.contains('open')) press('KeyU')
  }
  expect(chosen, `${top.type}: the menu does not offer to put ${pot} on ${top.burner}`).toBe(true)
  if (tilted) window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ' }))
  runFor(room, 3)
  thing.root.updateMatrixWorld(true)
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(thing.root.getWorldQuaternion(new THREE.Quaternion()))
  const box = new THREE.Box3().setFromObject(thing.root)
  const pivot = thing.root.getWorldPosition(new THREE.Vector3())
  const sat = { tilt: THREE.MathUtils.radToDeg(Math.acos(Math.min(1, up.y))), height: box.min.y - burner.y, offset: Math.hypot(pivot.x - burner.x, pivot.z - burner.z) }
  room.dispose()
  return sat
}

describe('a pot put on a burner sits flat on its grate', () => {
  it('the goods have cookware and the household has cooking tops', () => {
    expect(COOKWARE).toEqual(expect.arrayContaining(['pot', 'pan']))
    expect(TOPS.map(({ type, burner }) => `${type}:${burner}`)).toEqual(['stove:burner_1', 'stove:burner_2', 'stove:burner_3', 'stove:burner_4', 'camp_stove:burner'])
  })

  for (const top of TOPS) {
    for (const pot of COOKWARE) for (const tilted of [false, true]) {
      it(`${pot} on the ${top.type} (${top.burner}), held ${tilted ? 'tilted' : 'level'}`, async () => {
        const sat = await putOnBurner(top, pot, tilted)
        console.log(`POT ${top.type} ${top.burner} ${pot} ${tilted ? 'tilted' : 'level'}: ${sat.tilt.toFixed(1)}°, base ${(sat.height * 1000).toFixed(1)} mm over the burner (grate ${top.grate * 1000} mm), ${(sat.offset * 100).toFixed(1)} cm off it`)
        expect(sat.tilt, 'tilted on the grate').toBeLessThan(FLAT_DEGREES)
        expect(Math.abs(sat.height - top.grate), 'the base is not on the grate').toBeLessThan(ON_GRATE)
        expect(sat.offset, 'off the burner').toBeLessThan(OVER_RING)
      }, 30_000)
    }
  }
})
