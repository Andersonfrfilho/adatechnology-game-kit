import assert from 'node:assert/strict'
import { test } from 'node:test'

import { bodyActions, checkActions, clipsOf, codeProblemOf, houseActions, menuActions, unionActions } from '../actions.mjs'
import { assemblyAudit, checkAssembly, rawBuilderHits, sameObjectTypes } from '../assembly.mjs'
import { actionsAudit } from '../actions.mjs'

const CATALOGUES = {
  household: { owner: 'game-interactables-household', raw: ['\\bcreateHousehold\\s*\\(', '\\bhh\\.build\\s*\\('], assembly: ['packages/game-interactables-household/src/assemble.ts'], use: 'the assembly' },
}

test('one-assembly: a room that calls the raw builder is a path of its own; the declared assembly, a definition and a comment are not', () => {
  const files = [
    { path: 'examples/some-room/src/area.js', text: 'const hh = HHP.createHousehold({})\nconst spec = hh.build(type, {}, api)' },
    { path: 'packages/game-interactables-household/src/assemble.ts', text: 'const spec = hh.build(type, item, api)' },
    { path: 'packages/game-interactables-household/src/create.ts', text: 'export function createHousehold(options = {}) {\n  // createHousehold() makes one\n}' },
    { path: 'examples/other-room/src/main.js', text: "const piece = assembleHousehold(THREE, 'fridge')" },
  ]
  const hits = rawBuilderHits(files, CATALOGUES)
  assert.deepEqual(hits.map((hit) => `${hit.file}:${hit.line}`), ['examples/some-room/src/area.js:1', 'examples/some-room/src/area.js:2'])
})

test('one-assembly: a new path fails, a listed one is pending, a listed one that no longer calls the builder is stale', () => {
  const hits = [
    { catalogue: 'household', file: 'a.js', line: 1, code: 'x' },
    { catalogue: 'household', file: 'b.js', line: 3, code: 'y' },
  ]
  const config = { catalogues: CATALOGUES, pending: [{ catalogue: 'household', file: 'a.js', cause: 'c' }, { catalogue: 'household', file: 'gone.js', cause: 'c' }], sameObject: { tables: '', catalog: '', routed: '', use: '', cause: '', pending: ['fridge', 'sofa'] } }
  const result = checkAssembly(hits, ['fridge', 'stove'], config)
  assert.deepEqual(result.open.map((path) => path.file), ['b.js'])
  assert.deepEqual(result.known.map((path) => path.file), ['a.js'])
  assert.deepEqual(result.stale.map((entry) => entry.file), ['gone.js'])
  assert.deepEqual(result.sameObject, { open: ['stove'], known: ['fridge'], stale: ['sofa'] })
})

test('one-assembly: a plan type the house maps to a household object and the plan catalogue also draws has two builders', () => {
  const tables = "export const TYPE_MAP: X = Object.freeze({\n  fridge: { type: 'fridge' }, // was\n  kitchen_cabinet: { compound: 'sink' },\n  lamp_only: { type: 'lamp' },\n  dropped: null,\n})\nexport const OTHER = {\n  stove: { type: 'stove' },\n}"
  const catalog = "export const residentialItems = [\n  { type: 'fridge', w: 1 },\n  { type: 'kitchen_cabinet', w: 1 },\n  { type: 'dropped', w: 1 },\n  { type: 'stove', w: 1 },\n]"
  assert.deepEqual(sameObjectTypes(tables, catalog), ['fridge', 'kitchen_cabinet'])
})

test('every-action-animated: a member the union names (`| WashUseSpec`) brings the `do` of its own interface, and an unrelated interface does not', () => {
  const types = "export type UseSpec =\n  | { id: string; do: 'fill' }\n  | WashUseSpec\n  | DrinkUseSpec\n\nexport interface WashUseSpec {\n  readonly id: string\n  readonly do: 'wash'\n  readonly dishes?: { readonly ids: string[] }\n}\n\nexport interface DrinkUseSpec {\n  readonly do: 'drink'\n}\n\nexport interface Other {\n  do: 'not_a_member'\n}"
  assert.deepEqual(unionActions(types, 'UseSpec'), ['fill', 'wash', 'drink'])
})

test('every-action-animated: the actions come from the unions, the menu and the item clips', () => {
  const types = "export type UseSpec =\n  | { id: string; do: 'fill'; bowl: string }\n  | { id: string; do: 'relieve' }\n\nexport type Action =\n  | { do: 'toggle_part'; part: string }\n  | { do: 'sit'; seat: string }\n\nexport interface InteractionSpec {\n  action: { do: 'not_a_member' }\n}"
  assert.deepEqual(unionActions(types, 'Action'), ['toggle_part', 'sit'])
  assert.deepEqual(unionActions(types, 'UseSpec'), ['fill', 'relieve'])
  assert.deepEqual(menuActions("add('sit', k, a)\nadd('open', 'E', b)\nentries.push({ id: `control:${c.id}` })"), ['sit', 'open', 'control'])
  assert.deepEqual(bodyActions("export const BODY_MOVES = ['about_face', 'roll'] as const"), ['about_face', 'roll'])
  assert.throws(() => bodyActions('export const OTHER = []'))
  assert.deepEqual(clipsOf({ a: { use: { clip: 'drink' } }, b: [{ clip: 'eat_food' }, { clip: 'drink' }] }), ['drink', 'eat_food'])
})

test('every-action-animated: the house is read too: the doors, gates, lids, curtains, drawers and switches it registers (they escaped the rule before)', () => {
  const doors = "const e: HouseInteractable = { id: 'door:' + fo.id, type: fo.type === 'steel' ? 'garage_door' : 'door', floor: fo.floor }"
  const items = "I().items.push({ type: 'gate', id: g.id })\nI().items.push({ type: drawer ? 'drawer' : 'cabinet', id: m.id })\ncolliders.push({ type: 'kit', id })"
  assert.deepEqual(houseActions([doors, items]), ['cabinet', 'door', 'drawer', 'garage_door', 'gate'])
  const found = actionsAudit()
  const houseKeys = [...found.animated, ...found.pending, ...found.open].filter((key) => key.startsWith('house:')).sort()
  assert.deepEqual(houseKeys, ['house:cabinet', 'house:curtain', 'house:door', 'house:drawer', 'house:garage_door', 'house:gate', 'house:lid', 'house:light_switch', 'house:mailbox', 'house:seat', 'house:walk_in_door'])
})

test('every-action-animated: an action in neither list fails, a pending one that got its animation or is gone is stale, a missing symbol fails', () => {
  const config = {
    sources: {},
    animated: { 'menu:sit': { animation: 'sits', file: 'seat.ts', symbol: 'createSeating', test: 'seat.test.ts' }, 'menu:open': { animation: 'opens', file: 'door.ts', symbol: 'createRoomDoors', test: 'door.test.ts' } },
    pending: { 'menu:store': 'no hand', 'menu:sit': 'old', 'menu:gone': 'old' },
  }
  const result = checkActions(['menu:sit', 'menu:open', 'menu:store', 'menu:new'], config, (entry) => (entry.file === 'seat.ts' ? null : 'missing'))
  assert.deepEqual(result.open, ['menu:new'])
  assert.deepEqual(result.missingCode.map((entry) => entry.key), ['menu:open'])
  assert.deepEqual(result.stale.map((entry) => entry.key).sort(), ['menu:gone', 'menu:sit'])
  assert.deepEqual(result.pending, ['menu:store'])
})

test('every-action-animated: the entry names a function that moves the body and a test that calls it, never a data table or a type', () => {
  const entry = { animation: 'presses', file: 'gestures.ts', symbol: 'GESTURE_OF_ACTION', test: 'gestures.test.ts' }
  assert.equal(codeProblemOf(entry, "export const GESTURE_OF_ACTION: Readonly<Record<string, string>> = { toggle_device: 'press' }", 'GESTURE_OF_ACTION'), 'not_code')
  assert.equal(codeProblemOf({ ...entry, symbol: 'Phase' }, "export type Phase = 'idle' | 'push'", 'Phase'), 'not_code')
  const hands = { animation: 'presses', file: 'gesture-hands.ts', symbol: 'createGestureHands', test: 'gesture-hands.test.ts' }
  assert.equal(codeProblemOf(hands, 'export function createGestureHands(deps) {}', 'createGestureHands({ shoulder })'), null)
  assert.equal(codeProblemOf(hands, 'export function createGestureHands(deps) {}', 'nothing here'), 'untested')
  assert.equal(codeProblemOf(hands, 'export function other() {}', 'createGestureHands'), 'missing')
  assert.equal(codeProblemOf({ ...hands, symbol: 'runControl', calls: 'host.gesture' }, 'const runControl = (objectId, id) => {}', 'host.gesture?.({})'), null)
  assert.equal(codeProblemOf({ ...hands, symbol: 'stowAimed' }, 'const stowAimed = (objectId: string): void => {}', 'stowAimed of the room'), null)
  assert.equal(codeProblemOf({ ...hands, symbol: 'runControl' }, '  return {\n    runControl(objectId, id) {\n    },\n  }', 'runControl of the room'), null)
  assert.equal(codeProblemOf({ ...hands, symbol: 'runControl' }, 'const x = { label: "runControl" }', 'runControl'), 'not_code')
})

test('the repository passes both rules with its lists (the CI runs the same through audit.mjs --check)', () => {
  const assembly = assemblyAudit()
  assert.deepEqual([assembly.open, assembly.stale, assembly.sameObject.open, assembly.sameObject.stale], [[], [], [], []])
  const actions = actionsAudit()
  assert.deepEqual([actions.open, actions.missingCode, actions.stale], [[], [], []])
})

// The repository's own assembly.json against files that do not exist yet: each is a second path of wall, street or lot the guard must refuse (CLAUDE.md §17).
const SECOND_PATHS = [
  ['wall', 'examples/some-room/src/wall.js', "cursor.pc = pieceRecord('lot_wall:' + id, 'brick', null, {})"],
  ['wall', 'packages/game-kit-scene/src/yard.ts', "const spec = { tags: ['wall'], parts }"],
  ['wall_top', 'examples/some-room/src/top.js', 'props.builders.razor_wire(M, api)'],
  ['entry_post', 'examples/some-room/src/post.js', 'servicePost(u, v, h)'],
  ['loose_post', 'examples/some-room/src/lamp.js', 'const lampPost = new THREE.Mesh(shaft, concrete)'],
  ['street_networks', 'examples/some-room/src/street.js', 'const net = urban.drawNetworks(networks, { isNight })'],
  ['pole_promotion', 'examples/some-room/src/poles.js', 'const promotion = createPolePromotionManager(THREE, options)'],
  ['catalogue_pole', 'examples/some-room/src/row.js', 'kit.poles.get(key.slice(5)).build(b, { x: 0, z: 0 })'],
  ['street_furniture', 'examples/some-room/src/kerb.js', 'const drawn = drawKerbs(THREE, { kerbs, beds })'],
  ['street_furniture', 'examples/some-room/src/trees.js', 'createStreetTrees({ THREE, scene, beds })'],
  ['street_furniture', 'packages/game-kit-scene/src/frontage/other-site.ts', 'createStreetParking({ THREE: T, scene })'],
  ['street_pavement', 'examples/some-room/src/road.js', 'urban.streets.road(b, 0, 0, 7, 60)'],
  ['ground_zones', 'examples/some-room/src/ground.js', "zones.push({ rect, surface: 'concrete_slab' })"],
  ['house_paving', 'packages/game-floorplan-three/src/lot/other.ts', "bx('sidewalk', 0, 0, 0, 1, 0.05, 1, color)"],
  ['plants', 'examples/some-room/src/plants.js', 'scene.add(V.createLotObject(THREE, lot))'],
  ['parked_vehicle', 'examples/some-room/src/car.js', "const car = vehicles.build('sedan', { quality: 'lite' })"],
]

test('one-assembly: a second path of wall, street (poles included) or lot fails the repository config', () => {
  const { config } = assemblyAudit()
  for (const [catalogue, path, text] of SECOND_PATHS) {
    const hits = rawBuilderHits([{ path, text }], config.catalogues)
    const result = checkAssembly(hits, [], { ...config, pending: [], sameObject: { ...config.sameObject, pending: [] } })
    assert.deepEqual(result.open.map((entry) => `${entry.catalogue} ${entry.file}`), [`${catalogue} ${path}`], text)
  }
})

test('one-assembly: the repository has no unlisted path and no stale entry, and every entry carries its cause', () => {
  const result = assemblyAudit()
  assert.deepEqual(result.open, [])
  assert.deepEqual(result.stale, [])
  for (const entry of result.config.pending) assert.ok(entry.cause?.trim(), `${entry.catalogue} ${entry.file}`)
})
