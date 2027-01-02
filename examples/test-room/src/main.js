// Example host: the test room with the teams' content (the weapons, items, household furniture, characters, animals, effects, sound, weather,
// houses, vehicles, vegetation, urban, player, crowd and stories modules; build.mjs appends the loader after this script).
//   ?lang=en            English (default pt-BR)
//   ?scenario=all       run every scenario on load; the report lands in window.__testRoomReport
//   ?scenario=<id>      run one scenario
//   &shard=i/n          with ?scenario=all, run only the i-th of n shares of the scenarios (every n-th one, starting at the i-th)
//   ?items=a,b          spawn these catalogue ids (e.g. fridge,wardrobe) in a row on start
//   ?scene=push        pushing furniture: a light piece, one too heavy and one against the wall
//   ?scene=doors       opening by hand (E): fridge, wardrobe, microwave, a car, a locked wardrobe and a door that hits a barbecue
//   ?pushForce=2000     the force of the player's legs when pushing furniture, newtons
//   ?area=furniture     open on one catalogue group (the groups the loaded modules add); ?area=house_tables: the house and the yard on tables;
//                       ?area=house_complete: every house item of the SDK, labelled one by one;
//                       ?area=house_connections: every piece a house puts on its utility connection, and one lot connected to its street
//   ?quality=low|medium|high   the effects' budgets (particles, debris) the room is made with
//   ?graphics=0|1       the player's graphics settings (the Gráficos button: presets, options, automatic mode, the 3 s calibration of the first load, kept in the
//                       browser). On by default; off by default under automation (navigator.webdriver), so the checks keep the fixed look; ?graphics=1 turns it on there
//   ?ui=0               hide the panels
//   ?combo=0            start with the punch combo off (on by default, owner 2026-12-21: clicks in a row chain jab, cross, hook, uppercut; N toggles it)
//   ?cam=third          start in third person (V toggles 1st/3rd person at any time; the player's body is in the room)
//   ?third=1.2,0.45,1.7 the over-the-shoulder view of third person: distance behind, shoulder, height (the room's `thirdPerson`; default the team game's)
//   ?bodySlots=hip,back where the body puts a weapon away to free the hands (default hip and the long gun's own sling, which every list but the empty one
//                       gets: a rifle hangs on it and H brings it back; back takes the axes and long tools; ?bodySlots= none: the weapon drops)
//   ?arena=40           half size of the arena in metres (default 14): the houses area needs room for a whole lot
//   ?bench.<moduleId>=size=2;smoke=0   bench state of that module (the page keeps it up to date as the controls change)
//   ?table=<group>      lay that catalogue group (its tab name, e.g. Itens, Armas) on the test table (default: the goods, Itens; ?table=0 leaves it empty)
import * as THREE from 'three'
import { createTestRoom, explainingBootErrors } from '@adatechnology/game-test-room'
import { blastFireSampleBank, createCoordinatorGroundPort } from '@adatechnology/game-destruction-three'
import { sourceSpawn } from '@adatechnology/game-workers'
import { createShapePool, generate as generateShape } from '@adatechnology/game-shapes'
import { toObject3D } from '@adatechnology/game-shapes-three'
import { applyLocalSoundPack, parseLocalSoundPack } from '@adatechnology/game-audio'
import { furnitureSpec, wallPiece } from '@adatechnology/game-floorplan-three'
import { projectileModel, splitArrowModel } from '@adatechnology/game-weapons-three'
import { terrainLotsGround } from '@adatechnology/game-terrain-three'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { createKitWorkers, defaultCharacterClips, defaultFurnitureCatalog } from '@adatechnology/game-kit-defaults'
import { PUNCH_COMBO, phasesOfClip } from '@adatechnology/game-characters-people'

// build.mjs defines __ROOM_FULL__: true on the default page (the teams' content is loaded after this script), false on the bare room the other areas build over
/* global __ROOM_FULL__ */
const params = new URLSearchParams(location.search)
/**
 * The page's one worker coordinator (CLAUDE.md §14), on by default (owner, 2026-11-18): the automatic count by the machine's cores, the kit's
 * kinds in workers made from the kit worker inlined by build.mjs. `?workers=0` runs every job on the main thread, `?workers=N` takes N. Every
 * module of the page (the destruction's ground tiles, the crowd area's horde) takes this one (`window.__kitWorkers`).
 */
const kitWorkers = (() => {
  const source = /** @type {{ __KIT_WORKER_SOURCE__?: unknown }} */ (globalThis).__KIT_WORKER_SOURCE__
  const raw = params.get('workers')
  const workers = raw === null || raw === 'auto' ? 'auto' : Math.max(0, Number(raw) || 0)
  // ?inFlight=N: jobs a worker holds at once (the coordinator's `inFlightPerWorker`)
  const inFlight = Number(params.get('inFlight')) || 0
  const made = createKitWorkers({ spawn: typeof source === 'string' && typeof Worker !== 'undefined' ? sourceSpawn(source, { type: 'classic', name: 'kit-worker' }) : null, workers, ...(inFlight > 0 ? { inFlightPerWorker: inFlight } : {}) })
  ;/** @type {{ __kitWorkers?: unknown }} */ (window).__kitWorkers = made
  return made
})()
// the page's shape pool through the same coordinator (`shapes.generate`, lane build): `window.__kitShapes` for the checks, with the
// synchronous `generate` to compare bytes and `toObject3D` to draw what came back
;/** @type {{ __kitShapes?: unknown }} */ (window).__kitShapes = { pool: createShapePool({ workers: kitWorkers }), generate: generateShape, toObject3D: (/** @type {import('@adatechnology/game-shapes').ShapeBuffers} */ buffers) => toObject3D(THREE, buffers).object }
// the room itself has no items: the default page loads the SDK modules into it (see build.mjs); the bare room (__ROOM_FULL__ false) is the page the other test areas build over
const deferred = __ROOM_FULL__
const BENCH_PARAM_PREFIX = 'bench.'
const locale = params.get('lang') === 'en' ? 'en' : 'pt-BR'
/** The player's working hand (`?hand=left` plays every hand animation left-handed). */
const dominantHand = params.get('hand') === 'left' ? 'L' : 'R'
document.documentElement.lang = locale
document.title = locale === 'en' ? 'Test room' : 'Sala de testes'

const isFloorplan = params.get('area') === 'floorplan_area' || location.pathname.includes('sala-casas')
// the house and the yard on tables lays every room of a house in rows: it needs a wider floor and only the target wall (what hangs on a wall hangs on it)
// the whole house (house_complete) lays every house item of the SDK in labelled lines: a floor 40 m each way, with only the target wall as well
const isWholeHouse = params.get('area') === 'house_complete'
const isConnections = params.get('area') === 'house_connections'
const isHouseTables = params.get('area') === 'house_tables' || isWholeHouse
// the mannequin area (characters) shows bodies against a height scale: the room's own scenery (the wall, the tables, the shelf, the tub) would be in every print, and `clear` keeps it on purpose
// `?scenery=none` is the same bare floor, for a page that lays its own set
const isMannequin = params.get('area') === 'mannequin_area' || params.get('scenery') === 'none'
const arena = Number(params.get('arena')) || (isFloorplan || isWholeHouse || isConnections ? 40 : isHouseTables ? 24 : 0)
const quality = /** @type {import('@adatechnology/game-test-room').TestRoomOptions['quality']} */ (['low', 'medium', 'high'].includes(/** @type {string} */ (params.get('quality'))) ? params.get('quality') : 'medium')
const items = params.get('items')

// The room's scenery is the kit's own pieces: the target wall is a wall of the houses (`wallPiece` of game-floorplan-three: the structure the houses have, the wall on
// the strip footing with the bond beam on it, drawn by the house renderer with its plaster, baseboard and sidewalk), and the team's table and bookcase.
const wall = wallPiece(THREE, { w: 10, h: 3 })
const table = furnitureSpec(THREE, 'dining_table', { w: 1.6, d: 0.8, h: 0.78, options: { chairs: false } })
const shelf = furnitureSpec(THREE, 'bookcase', { catalog: defaultFurnitureCatalog() })
// the water tap is the team's laundry tub with its wall tap, beside the table: the spout is over the basin, high enough for a cup or a bucket under it
const sink = furnitureSpec(THREE, 'laundry_tub', { catalog: defaultFurnitureCatalog(), options: { materials: { plain: 'ceramic' } } })
// the test table is a long wooden table of the furniture catalogue (the gourmet table, without the dining table's cloth: a shot at the cloth moved it as a loose white sheet
// over the items): the room lays the catalogue on it a page at a time (its panel: Mesa de testes) to try each item with a shot, a punch,
// a knife, a flame or a blast. It stands on the left of the start, away from the middle of the room where the areas lay their things.
const testTable = furnitureSpec(THREE, 'gourmet_table_small', { w: 4.4, d: 0.9, h: 0.78, options: { chairs: false } })
/** @type {Record<string, import('@adatechnology/game-test-room').SceneryObject | null>} */
const scenery = isFloorplan || isConnections || isMannequin
  ? { target_wall: null, table: null, shelf: null }
  : isHouseTables
    ? { target_wall: { spec: wall.spec, position: [0, 0, -11], build: wall.build, follow: wall.follow, warmUpProbes: wall.warmUpProbes, top: wall.top ?? undefined }, table: null, shelf: null }
  : {
      // follow: the house renderer draws on the wall the bricks that shots and blows knock out (and the opening of a breach)
      target_wall: { spec: wall.spec, position: [0, 0, -11], build: wall.build, follow: wall.follow, warmUpProbes: wall.warmUpProbes, top: wall.top ?? undefined },
      // the table stands free on the floor like the shelf: leaning on it pushes it, with what rests on its top
      table: { spec: table.spec, position: [3.5, 0, 0], build: table.build, top: table.top ?? undefined, free: true, pushable: true },
      shelf: { spec: shelf.spec, position: [-3.5, 0, 0], build: shelf.build, free: true, pushable: true },
      test_table: { spec: testTable.spec, position: [-8, 0, 3], build: testTable.build, top: testTable.top ?? undefined, label: locale === 'en' ? 'Test table' : 'Mesa de testes' },
      sink: { spec: sink.spec, position: [6, 0, 0], build: sink.build, top: sink.top ?? undefined, spout: sink.spouts[0], label: locale === 'en' ? 'Laundry tub' : 'Tanque' },
    }

// a room that cannot start (no WebGL context on this GPU) says why on the loading screen, not the error of what came after it
const room = explainingBootErrors(locale, () => createTestRoom({
  dominantHand,
  THREE,
  // the page's boot made the world and its loop (build.mjs)
  physics: /** @type {any} */ (window).__roomPhysics,
  // the modules' heavy work through the page's coordinator (the vehicles' hull plans and doors' skins); ?workers=0 keeps it on the main thread
  ...(kitWorkers.plan.total > 0 ? { workers: kitWorkers } : {}),
  container: /** @type {HTMLElement} */ (document.getElementById('app')),
  locale,
  catalog: [],
  scenery,
  // one chain link per update (design-chain-horde §8): a row of gas cylinders and a car go off one step after the other instead of in one frame
  worldOptions: { chainLinksPerUpdate: 1 },
  // the rocket in flight is the weapons package's own round; the throwables it has no model for stay the room's primitives
  projectileModel: (query) => projectileModel(THREE, query),
  arrowPieces: (model, breakAt, pointOff) => splitArrowModel(THREE, model, breakAt, pointOff),
  // the punch combo of the people package is an ability: N (or its button) turns it on, and each punch then follows jab, cross, hook, uppercut
  // ?pushForce=2000: the legs that move the loaded bookcase (242 kg), which the default force of the kit does not
  ...(params.get('pushForce') ? { push: { forceN: Number(params.get('pushForce')) } } : {}),
  // ?lights=8,2: point and spot slots of the room's light budget
  ...(params.get('lights') ? { lightSizes: { point: Number(/** @type {string} */ (params.get('lights')).split(',')[0]), spot: Number(/** @type {string} */ (params.get('lights')).split(',')[1]) } } : {}),
    // the hotbar, by arsenal id (`?tools=hand,beretta_92fs`), for a page that offers only some of the weapons
    ...(params.get('tools') ? { loadout: String(params.get('tools')).split(',') } : {}),
  ...(params.get('framesInFlight') ? { framesInFlight: Number(params.get('framesInFlight')) } : {}),
  // ?blastDebris=1: the blast debris policy of the owner's D4 (wake queue by step cost); off by default
  // ?tilesUnderParts=1: the engine's ground under each part of a loose piece, not under the box of the whole piece (T3.8v); off by default
  // ?warmup=0: the JIT warm-up of the destruction renderer off (default on, heating the engine)
  // ?workBudget=4: the explosion's deferred work in a frame budget of 4 ms of work units, nearest the camera first (T3.8aa); off by default
  // the engine's ground tiles through the page's coordinator (`destruction.ground-tiles`), applied 2 updates after they are asked for (owner, 2026-11-17), the same tile
  // whether a worker answered or not; on with the coordinator (owner, 2026-11-18), ?groundWorker=0 makes every tile on the main thread as before
  debris: {
    ...(params.get('groundWorker') !== '0' && kitWorkers.plan.total > 0 ? { groundWorker: createCoordinatorGroundPort(kitWorkers) } : {}),
    // ?staticWorker=1: the fixed colliders measured from what is drawn through the same coordinator (`destruction.static-colliders`, lane build). Off by default:
    // measured in the room (spec 009, T10) it costs the main thread more than measuring here (the job's copy weighs what the measuring does), same boxes either way
    ...(params.get('staticWorker') === '1' && kitWorkers.plan.total > 0 ? { workers: kitWorkers } : {}),
    // a broken tube's drawing (a spun pole's craters, blocks and cuts) through the same coordinator (`shapes.tube`, lane build), the pole drawing what it drew until it comes;
    // on with the coordinator, ?tubeWorker=0 builds it at the end of the batch on the main thread as before
    ...(params.get('tubeWorker') !== '0' && kitWorkers.plan.total > 0 ? { tubeWorkers: kitWorkers } : {}),
    ...(params.get('blastDebris') === '1' ? { blast: {} } : {}),
    ...(params.get('tilesUnderParts') === '1' ? { tilesUnderParts: true } : {}),
    ...(params.get('workBudget') ? { workBudget: { budgetMs: Number(params.get('workBudget')) } } : {}),
    jitWarmUp: params.get('warmup') === '0' ? false : { engine: /** @type {any} */ (window).__joltEngine },
  },
  // a fragmentation grenade spread over frames with the world held (spec 018 D2): flash at once, 64 rays a frame, the wave, then its damage by fixed weights;
  // ?blastPacing=0 sets every blast off in its frame as before
  ...(params.get('blastPacing') !== '0' ? { blastPacing: {} } : {}),
  strikeCombo: PUNCH_COMBO,
  // the first-person view draws arms of its own with the tool in the hands (the viewmodel), over the world with the lens of the tool; the body keeps its arms in third person
  firstPersonArms: createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, hideWhenIdle: true, clips: defaultCharacterClips().firstPersonClips }),
  strikeComboOn: params.get('combo') !== '0',
  ...(params.has('third') ? { thirdPerson: (([back, side, up]) => ({ back, side, up }))((params.get('third') ?? '').split(',').map(Number)) } : {}),
  ...(params.has('bodySlots') ? { bodySlots: (params.get('bodySlots') ?? '').split(',').filter(Boolean) } : {}),
  // the default page has every ground to try, in lots before the wall; a page that asked for something in particular has the plain floor its tests expect
  ...(deferred && !params.get('area') && !items && !params.get('scenario') && !params.get('scene') ? { ground: terrainLotsGround(locale) } : {}),
  quality,
  // the default page calibrates once the teams' content is in (start() below), so the 3 s measure the room and not the loading
  graphics: params.get('graphics') === '1' || (params.get('graphics') !== '0' && !navigator.webdriver) ? { calibrate: deferred ? 'manual' : 'idle' } : false,
  arenaSize: arena >= 14 && arena <= 200 ? arena : undefined,
  ui: params.get('ui') !== '0',
  // ?perf=work: the perf lines also count the rays and queries each system asks for a frame (off, nothing is counted)
  perfWork: params.get('perf') === 'work',
  // with the SDK modules, the ids and the area exist only after the loader ran: __roomStart handles them
  initial: !deferred && items ? items.split(',').filter(Boolean) : undefined,
  area: !deferred ? (params.get('area') ?? undefined) : undefined,
  bench: {
    state: Object.fromEntries([...params].filter(([key]) => key.startsWith(BENCH_PARAM_PREFIX)).map(([key, value]) => [key.slice(BENCH_PARAM_PREFIX.length), value])),
    onChange: (/** @type {string} */ moduleId, /** @type {string} */ encoded) => {
      const url = new URL(location.href)
      url.searchParams.set(BENCH_PARAM_PREFIX + moduleId, encoded)
      if (url.href !== location.href) history.replaceState(null, '', url)
    },
  },
}))

// the recorded blasts and fire: served next to the page in sfx/ (build.mjs copies them); each id plays its synthesized recipe until its files load,
// and keeps it if they never do (the page opened as a file, or ?sfx=0)
if (room.audio && params.get('sfx') !== '0' && location.protocol.startsWith('http')) {
  fetch('sfx/manifest.json')
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`sfx/manifest.json ${response.status}`))))
    .then((manifest) => {
      const bank = blastFireSampleBank(manifest, { baseUrl: 'sfx/' })
      ;/** @type {NonNullable<typeof room.audio>} the block runs only with the engine */ (room.audio).register(bank)
      return /** @type {NonNullable<typeof room.audio>} */ (room.audio).loadSamples(/** @type {NonNullable<typeof bank.samples>} */ (bank.samples).map((sample) => sample.id))
    })
    .then((report) => {
      window.__sfxReport = report
    })
    .catch((error) => {
      window.__sfxReport = { loaded: [], failed: [{ url: 'sfx/manifest.json', error: String(error) }] }
    })
}

// a local sound pack of this machine (tools/local-audio/local-audio.mjs link dist): `local-audio/pack.json` maps SDK ids to files kept outside the
// repo; each id keeps the SDK's sound until its files decode in idle time. Absent (404) on every other machine and in every deploy; ?localaudio=0 skips it.
if (room.audio && params.get('localaudio') !== '0' && location.protocol.startsWith('http')) {
  const engine = room.audio
  fetch('local-audio/pack.json')
    .then((response) => (response.ok ? response.json() : null))
    .then((json) => {
      if (!json) return
      const pack = applyLocalSoundPack(engine, parseLocalSoundPack(json))
      window.__localSoundPack = pack
      return pack.done.then((report) => {
        window.__localSoundReport = report
        const unlicensed = pack.unlicensed()
        room.log.add({ channel: 'action', type: 'local_sound_pack', text: `local-audio: ${report.file.length} ids from files, ${report.sdk.length} on the SDK recording by preference, ${report.fallback.length} failed (SDK sound), ${unlicensed.length} without licence`, data: { file: report.file.length, sdk: report.sdk.length, fallback: report.fallback.length, unlicensed } })
      })
    })
    .catch((error) => {
      window.__localSoundReport = { file: [], sdk: [], fallback: [{ id: 'pack.json', error: String(error) }] }
    })
}

// the player's body (the team game's player, @adatechnology/game-characters-three): seen in third person, hidden in first. V toggles.
// The first person stays the default; pages that load an area (`window.__THREE` is for them) may start in third.
// `?body=female` puts a woman's body in (how the body uses things that differ by sex, a toilet); `?hair=short|bun|long|buzz|bald|afro` picks the hair style, `?hairc=RRGGBB` its colour
const bodySpec = { ...(params.get('body') === 'female' ? { fem: true, hs: 'long' } : {}), ...(params.has('hair') ? { hs: params.get('hair') } : {}), ...(params.has('hairc') ? { hair: params.get('hairc') } : {}) }
room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, ...(Object.keys(bodySpec).length > 0 ? { spec: bodySpec } : {}), ...(params.get('body') === 'female' ? { shirtColor: 0xa8436e } : {}) }), defaultCharacterClips()))
if (params.get('cam') === 'third') room.setCameraMode('third')
// V is the camera; say it once, in the room's language
room.log.add({ channel: 'action', type: 'hint', text: locale === 'en' ? 'Press V for 1st/3rd person (your body shows in the 3rd).' : 'Aperte V para 1ª/3ª pessoa (seu corpo aparece na 3ª).' })

// agents read the behaviour log from here, e.g. __testRoom.log.toNDJSON()
// the default page publishes the room when its content is loaded (the boot script in build.mjs), so a test that waits for `__testRoom` never sees a half-loaded one
if (deferred) window.__bootRoom = room
else window.__testRoom = room
window.__THREE = THREE

async function start() {
  if (deferred) {
    if (items) for (const [i, id] of items.split(',').filter(Boolean).entries()) room.spawn(id, [(i - (items.split(',').filter(Boolean).length - 1) / 2) * 1.3, 0, 0.5])
    // an area with hundreds of items takes a second: the room's loading indicator says which one is opening
    if (params.get('area')) await room.openAreaAsync(/** @type {string} */ (params.get('area')))
  }
  // the test table starts with the goods catalogue on it (the first page; the panel pages through the rest), unless the page asked for an area, items or another group (?table=0: empty)
  const table = params.get('table') ?? (params.get('area') || items || params.get('scenario') ? '0' : '')
  if (table !== '0') {
    const groups = room.testTable.groups()
    const goods = room.testTable.items().find((/** @type {{ id: string; }} */ item) => item.id === 'item_canned_beans')?.group
    room.testTable.open(groups.includes(table) ? table : (goods ?? groups[0]))
  }
  // pushing furniture: a light piece, one too heavy for the player and one against the wall
  if (params.get('scene') === 'push') {
    room.spawn('nightstand', [-1.6, 0, 6], 0)
    room.spawn('bbq', [1.6, 0, 6], 0)
    room.spawn('wardrobe', [0, 0, -10.45], 0)
    room.look([-1.6, 1.7, 7.4], [-1.6, 0.5, 6])
  }
  // opening by hand (E): a fridge, a wardrobe, a microwave, a car, a locked wardrobe and one with a barbecue (too heavy to shove) in the way of its door
  if (params.get('scene') === 'doors') {
    room.spawn('fridge', [-4.5, 0, 6], 0)
    room.spawn('wardrobe', [-2, 0, 6], 0)
    room.spawn('microwave', [6.5, 0, 6], 0)
    const locked = room.spawn('wardrobe', [1, 0, 6], 0)
    room.lockLeaf(locked.objectId)
    room.spawn('wardrobe', [4, 0, 6], 0)
    room.spawn('bbq', [4, 0, 7.05], 0)
    room.spawn('sedan', [-5, 0, 10.5], Math.PI / 2)
    room.look([-4.5, 1.7, 7.6], [-4.5, 1.1, 6])
  }
  // the graphics calibration of a first run (Gráficos): the room is up and its content in
  room.graphics?.calibrateIfNeeded()
  const wanted = params.get('scenario')
  if (wanted) {
    const [share, shares] = (params.get('shard') ?? '1/1').split('/').map(Number)
    const list = wanted === 'all' ? room.scenarios.filter((_, i) => i % shares === share - 1) : room.scenarios.filter((/** @type {{ id: string; }} */ s) => s.id === wanted)
    room.runScenarios(list).then((report) => {
      window.__testRoomReport = report
    })
  }
}
// the default page runs this after the teams' content is loaded (see build.mjs); the bare room starts right away
if (!deferred) start()
else window.__roomStart = start
