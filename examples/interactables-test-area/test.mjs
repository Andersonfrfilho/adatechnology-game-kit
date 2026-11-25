// End-to-end test of dist/sala-moveis.html (the shared test room with the furniture area loaded) with Playwright (Chromium, software GL),
// file:// with the network blocked. Checks the load, the contract checks the room writes to its log, every scenario, and saves screenshots.
// Run: node build.mjs && node test.mjs   (Chromium is expected at $PLAYWRIGHT_BROWSERS_PATH, e.g. /opt/pw-browsers)
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const { chromium } = /** @type {typeof import('playwright') | undefined} */ (['playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright'].map((id) => { try { return require(id) } catch { return null } }).find(Boolean)) ?? {}
if (!chromium) throw new Error('playwright not found')
const dist = join(here, 'dist/sala-moveis.html')
if (!existsSync(dist)) execFileSync(process.execPath, [join(here, 'build.mjs')], { stdio: 'inherit' })
if (!existsSync(dist)) throw new Error('dist/sala-moveis.html missing: build examples/test-room (or set ROOM_HTML), then run build.mjs')
const shots = join(here, 'shots')
mkdirSync(shots, { recursive: true })

/** @type {(boolean | undefined)[]} */
const results = []
/** @typedef {ReturnType<import('@adatechnology/game-test-room').TestRoom['vfx']['wind']>} Wind */
/** @typedef {{ curtain: boolean; drawn: number | undefined; near: number | undefined; layers: string[]; skyOn: boolean | undefined; rig: boolean }} WeatherPicture */
/** @typedef {{ weather: boolean | undefined; sound: boolean | undefined; rain: number; visibility: number; peak: number; fog: boolean; wind: Wind; loops: number; thunder: boolean; picture: WeatherPicture; windAfter: Wind }} SkyResult */
const check = (/** @type {string} */ name, /** @type {boolean | undefined} */ ok, /** @type {unknown} */ detail) => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`)
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] })
/** @type {string[]} */
const external = []
/**
 * @type {string[]}
 */
const errors = []
async function open(query = '') {
  const context = await browser.newContext({ viewport: { width: 1100, height: 650 } })
  await context.route('**/*', (/** @type {import('playwright').Route} */ route) => {
    const url = route.request().url()
    if (/^(file|data|blob|about):/.test(url)) return route.continue()
    external.push(url)
    return route.abort()
  })
  const page = await context.newPage()
  // the weapon thumbnails (../weapon-svg/) exist only in the built site: on file:// each one is a CORS error plus a bare "Failed to load resource"
  page.on('console', (/** @type {{ type: () => string; text: () => string; }} */ m) => m.type() === 'error' && !/weapon-svg|^Failed to load resource: net::ERR_FAILED$/.test(m.text()) && errors.push(m.text()))
  page.on('pageerror', (/** @type {Error} */ e) => errors.push(`pageerror: ${e.message}`))
  // the page builds the whole room before "load" (about 30 s on a CI runner with software GL): the default 30 s of goto is not enough
  await page.goto(pathToFileURL(dist).href + query, { timeout: 180000 })
  await page.waitForFunction(() => window.__furnitureReport, null, { timeout: 90000 })
  return page
}

// EXAMPLE_PART runs one part of the check in its own CI job: `pt-BR` or `en` (every check in that language), `shots` (the screenshots); unset runs all
const PART = process.env.EXAMPLE_PART || 'all'
const languages = ['pt-BR', 'en'].filter((lang) => PART === 'all' || PART === lang)
for (const lang of languages) {
  const page = await open(`?lang=${lang}`)
  const rep = await page.evaluate(() => {
    const r = window.__furnitureReport
    const room = window.__testRoom
    const checks = room.log.entries({ channel: 'check' }).filter((e) => e.data?.module === r.module)
    return { module: r.module, ok: r.ok, items: r.items.length, scenarios: r.scenarios.length, problems: r.problems, checks: checks.length, failed: checks.filter((e) => e.type !== 'pass').map((e) => e.text), clips: checks.filter((e) => e.data?.check === 'animation').length }
  })
  check(`[${lang}] module loaded, 53 items, contract report ok`, rep.ok && rep.items === 53 && rep.problems.length === 0, rep)
  check(`[${lang}] every checkAnimation line in the room log passed`, rep.clips > 100 && rep.failed.length === 0, { clips: rep.clips, failed: rep.failed.slice(0, 3) })

  const spawned = await page.evaluate(() => {
    const room = window.__testRoom
    const bad = []
    for (const id of window.__furnitureReport.items) {
      try {
        const so = room.spawn(id, [0, 0, -5], 0)
        const st = room.world.state(so.objectId)
        if (id !== 'conduit_run' && (!st || st.parts.length === 0)) bad.push(`${id}: no parts`)
        room.clear()
      } catch (e) {
        bad.push(`${id}: ${/** @type {Error} */ (e).message}`)
      }
    }
    return bad
  })
  check(`[${lang}] every item spawns with destructible parts`, spawned.length === 0, spawned)

  const report = await page.evaluate(async () => {
    const room = window.__testRoom
    const rep = await room.runScenarios(room.scenarios.filter((s) => s.id.startsWith('furniture_')))
    return { passed: rep.passed, failed: rep.failed, bad: rep.results.filter((r) => !r.ok).map((r) => `${r.id}: ${r.checks.filter((c) => !c.ok).map((c) => c.label).join('; ')}`) }
  })
  check(`[${lang}] every furniture scenario is green`, report.failed === 0 && report.passed >= 14, report)

  // the characters and animals modules ride along too (owner rule): loaded, and one shot crosses a fridge door and then the zombie behind it
  const people = await page.evaluate(async () => {
    const room = window.__testRoom
    const r = window.__furnitureReport
    const run = await room.runScenarios(room.scenarios.filter((s) => s.id.includes('zombie_behind_door')))
    room.clear()
    return { characters: r.characters?.ok && r.characters.problems.length === 0 && r.characters.items.length, animals: r.animals?.ok && r.animals.problems.length === 0 && r.animals.items.length, scenario: { passed: run.passed, failed: run.failed, bad: run.results.filter((x) => !x.ok).map((x) => `${x.id}: ${x.checks.filter((c) => !c.ok).map((c) => c.label).join('; ')}`) } }
  })
  check(`[${lang}] the characters and animals modules are loaded, and zombie_behind_door is green`, /** @type {number} */ (people.characters) >= 25 && people.animals === 13 && people.scenario.passed === 1 && people.scenario.failed === 0, people)

  // the vehicles module rides along too (owner rule): loaded with its 8 vehicles and 2 burnt wrecks, and the 7.62 shot at the light-mode sedan leaves the fridge beside it alone
  const cars = await page.evaluate(async () => {
    const room = window.__testRoom
    const r = window.__furnitureReport.vehicles
    const run = await room.runScenarios(room.scenarios.filter((s) => s.id.includes('car_in_the_yard')))
    room.clear()
    return { ok: r?.ok && r.problems.length === 0, items: r?.items?.length ?? 0, scenario: { passed: run.passed, failed: run.failed, bad: run.results.filter((x) => !x.ok).map((x) => `${x.id}: ${x.checks.filter((c) => !c.ok).map((c) => c.label).join('; ')}`) } }
  })
  check(`[${lang}] the vehicles module is loaded (8 vehicles and 2 burnt wrecks), and car_in_the_yard is green`, cars.ok && cars.items === 10 && cars.scenario.passed === 1 && cars.scenario.failed === 0, cars)

  // the vegetation module rides along too (owner rule): loaded with its 18 plants, and an axe fells the 15 cm trunk here as well
  const plants = await page.evaluate(async () => {
    const room = window.__testRoom
    const r = window.__furnitureReport.vegetation
    const run = await room.runScenarios(room.scenarios.filter((s) => s.id === 'veg_axe_fells_crown' || s.id === 'veg_walk_on_grass'))
    room.clear()
    return { ok: r?.ok && r.problems.length === 0, items: r?.items?.length ?? 0, scenarios: r?.scenarios?.length ?? 0, run: { passed: run.passed, failed: run.failed, bad: run.results.filter((x) => !x.ok).map((x) => `${x.id}: ${x.checks.filter((c) => !c.ok).map((c) => c.label).join('; ')}`) } }
  })
  check(`[${lang}] the vegetation module is loaded (18 plants, 13 scenarios), and the axe and the grass walk are green`, plants.ok && plants.items === 18 && plants.scenarios === 13 && plants.run.passed === 2 && plants.run.failed === 0, plants)

  // the urban module rides along too (owner rule): loaded with its 17 items and 8 scenarios, and the light budget and the dashes of a road are green here as well
  const city = await page.evaluate(async () => {
    const room = window.__testRoom
    const r = window.__furnitureReport.urban
    const run = await room.runScenarios(room.scenarios.filter((s) => s.id === 'urban_light_budget' || s.id === 'urban_road_dashes'))
    room.clear()
    return { ok: r?.ok && r.problems.length === 0, items: r?.items?.length ?? 0, scenarios: r?.scenarios?.length ?? 0, run: { passed: run.passed, failed: run.failed, bad: run.results.filter((x) => !x.ok).map((x) => `${x.id}: ${x.checks.filter((c) => !c.ok).map((c) => c.label).join('; ')}`) } }
  })
  check(`[${lang}] the urban module is loaded (18 items, 8 scenarios), and the light budget and the road dashes are green`, city.ok && city.items === 18 && city.scenarios === 8 && city.run.passed === 2 && city.run.failed === 0, city)
  // the house and the yard on tables: the kitchen alone (it fits the plain room) lays every piece, and a grenade under its table throws what lies on it, leaving nothing in the air
  const kitchen = await page.evaluate(async () => {
    const room = window.__testRoom
    const run = await room.runScenarios(room.scenarios.filter((s) => s.id.startsWith('house_tables_')))
    room.clear()
    return { passed: run.passed, failed: run.failed, bad: run.results.filter((x) => !x.ok).map((x) => `${x.id}: ${x.checks.filter((c) => !c.ok).map((c) => c.label).join('; ')}`) }
  })
  check(`[${lang}] the kitchen on tables lays every piece and the grenade under its table leaves nothing in the air`, kitchen.passed === 2 && kitchen.failed === 0, kitchen)
  // a wound on a zombie throws drops of blood into the running film, in the colours of its infection age (the body event reaches the film bridge the room lends)
  const gore = await page.evaluate(() => {
    const room = window.__testRoom
    const so = room.spawn('zombie_walker', [0, 0, -3], 0)
    /** @type {{ fluid: unknown; count: number; tint: { fresh: number } | undefined }[]} */
    const calls = []
    const splat = room.film.splat
    room.film.splat = (call) => (calls.push({ fluid: call.fluid, count: /** @type {number} */ (call.count), tint: call.tint }), splat.call(room.film, call))
    room.world.hit(so.objectId, /** @type {Parameters<typeof room.world.hit>[1]} */ ({ type: 'slash', point: [0.2, 1.4, -3], direction: [-1, 0, 0], part: 'upperArmL', points: 100, cut: 1 }))
    for (let i = 0; i < 60; i++) room.update(1 / 30)
    room.film.splat = splat
    const grids = room.scene.getObjectByName('film_grid') !== undefined
    room.clear()
    return { calls: calls.length, tinted: calls.every((call) => call.tint && call.tint.fresh > 0 && call.count > 0), fluid: calls[0]?.fluid, grids }
  })
  check(`[${lang}] a wound on a zombie throws tinted blood into the film (the body event reaches the film bridge)`, gore.calls > 0 && gore.tinted && gore.grids, gore)

  // the voices of the bodies and the calls of the animals play on the room's engine (T6.1g): a zombie groans, a cow moos
  // (the room plays in real time, so earlier voices may end meanwhile: the count only has to show voices playing, not more than before)
  // a zombie and a cow stand in the room first: the voices come from bodies in it, and the room was just cleared
  const voices = await page.evaluate(() => {
    const room = /** @type {AudioRoom} */ (window.__testRoom)
    room.spawn('zombie_walker', [0, 0, -3], 0)
    room.spawn('animal_cow', [3, 0, -3], 0)
    room.update(1 / 30)
    const before = room.audio.stats()
    const groan = /** @type {RoomBench} */ (room.bench('characters_area')).act('voice')
    const moo = /** @type {RoomBench} */ (room.bench('animals_area')).act('call')
    const after = room.audio.stats()
    room.clear()
    return { groan, moo, peak: after.peak, voices: after.voices, registered: ['groan_walker', 'scream', 'cow_moo', 'hen_cluck'].every((id) => room.audio.registry.sound(id) !== undefined), before: before.voices }
  })
  check(`[${lang}] the voices of the bodies and the calls of the animals play on the room engine`, voices.groan && voices.moo && voices.registered && voices.voices > 0, voices)

  // the weapons module rides along (owner rule: this area shows what every phase adds): loaded, with its accessory bench, and a suppressor goes on an M4 here too
  const weapons = await page.evaluate(() => {
    const room = window.__testRoom
    const loaded = window.__furnitureReport.weapons
    room.setTool('colt_m4a1')
    for (let i = 0; i < 40; i++) room.update(0.02)
    const bench = /** @type {RoomBench} */ (room.bench('weapons_area'))
    const accepted = bench ? bench.set('fit_muzzle', 'suppressor') : false
    for (let i = 0; i < 800; i++) room.update(0.02)
    const result = { module: loaded?.module, ok: loaded?.ok, problems: loaded?.problems ?? [], items: loaded?.items?.length ?? 0, controls: bench ? bench.controls().map((c) => c.id).filter((/** @type {string} */ id) => id.startsWith('fit_')).length : 0, accepted, suppressed: room.tool.suppressed }
    room.setTool('hand')
    return result
  })
  check(`[${lang}] the weapons module is loaded too, its accessory bench works (suppressor on an M4)`, weapons.module === 'weapons_area' && weapons.ok && weapons.problems.length === 0 && weapons.items > 100 && weapons.controls === 10 && weapons.accepted && weapons.suppressed, weapons)

  // the items module rides along too, and the containers of the furniture hold real items (a fridge shows the cans and bottles of the goods catalog at their real size)
  const items = await page.evaluate(() => {
    const room = window.__testRoom
    const loaded = window.__furnitureReport.itemsArea
    const so = room.spawn('fridge', [0, 0, -5], 0)
    const found = []
    so.root.traverse((o) => o.userData?.contents && found.push(o.userData.contents.item))
    room.clear()
    return { module: loaded?.module, ok: loaded?.ok, problems: loaded?.problems ?? [], items: loaded?.items?.length ?? 0, inFridge: found.length }
  })
  check(`[${lang}] the items module is loaded too and the fridge holds real items`, items.module === 'items_area' && items.ok && items.problems.length === 0 && items.items > 300 && items.inFridge > 0, items)
  // a can holds what its label says, welded as one shell, and a bullet hole in it makes it leak (the items module draws cans by family and gives the shell its contents)
  const can = await page.evaluate(() => {
    const room = window.__testRoom
    const THREE = window.__THREE
    room.clear()
    const so = room.spawn('item_soda_can', [0, 0, -1.5], 0)
    for (let i = 0; i < 60; i++) room.update(1 / 60)
    const before = room.world.part(so.objectId, 'shell')?.liters ?? 0
    const centre = new THREE.Box3().setFromObject(so.root).getCenter(new THREE.Vector3())
    room.setTool('pistol_9mm')
    room.waitUntilReady(5)
    room.look([0, centre.y, 0], [centre.x, centre.y, centre.z])
    room.use()
    for (let i = 0; i < 240; i++) room.update(1 / 60)
    const after = room.world.part(so.objectId, 'shell')?.liters ?? 0
    const leaked = room.log.entries({ type: 'leak' }).length
    const wet = room.fluids.stains().length + room.fluids.streams().length
    // in one piece: no part broken and no part come off (a part that comes off is a group of its own; 'detached' is not a part status)
    const state = /** @type {WorldObjectState} */ (room.world.state(so.objectId))
    const parts = state.parts.filter((p) => p.status === 'broken').length + Math.max(0, state.groups.length - 1)
    room.setTool('hand')
    room.clear()
    return { before, after, leaked, wet, parts }
  })
  check(`[${lang}] a soda can holds soda, a shot makes it leak and it stays in one piece`, can.before > 0.2 && can.after < can.before && can.leaked > 0 && can.wet > 0 && can.parts === 0, can)
  // the floorplan module rides along too, on the room's world and renderer (houses are built on demand, not on load)
  const floorplan = await page.evaluate(() => {
    const loaded = window.__furnitureReport.floorplan
    return { module: loaded?.module, ok: loaded?.ok, problems: loaded?.problems ?? [], items: loaded?.items?.length ?? 0, scenarios: loaded?.scenarios?.length ?? 0 }
  })
  check(`[${lang}] the floorplan module is loaded too (127 items, 8 scenarios)`, floorplan.module === 'floorplan_area' && floorplan.ok && floorplan.problems.length === 0 && floorplan.items === 127 && floorplan.scenarios === 8, floorplan)
  const effects = await page.evaluate(() => {
    const loaded = window.__furnitureReport.vfx
    const bench = /** @type {RoomBench} */ (window.__testRoom.bench('vfx'))
    return { module: loaded?.module, ok: loaded?.ok, problems: loaded?.problems ?? [], controls: bench ? bench.controls().length : 0, layers: bench ? bench.layers().length : 0 }
  })
  check(`[${lang}] the effects bench is loaded too (7 controls, 6 layers)`, effects.module === 'vfx' && effects.ok && effects.problems.length === 0 && effects.controls === 7 && effects.layers === 6, effects)

  // the sound and weather modules ride along: both on what the room lends (host.audio, host.environment); a storm writes the room's environment and a sound plays on the room's engine
  // with the light budget the fog never goes back to null, so the lit programs keep their key: the off state is the neutral fog of game-render-three, which fogs nothing
  const sky = await page.evaluate((/** @type {number} */ NEUTRAL_FOG_NEAR) => {
    const room = /** @type {AudioRoom} */ (window.__testRoom)
    const report = window.__furnitureReport
    const weather = /** @type {RoomBench} */ (room.bench('weather_area'))
    const audio = /** @type {RoomBench} */ (room.bench('audio_area'))
    weather.set('state', 'storm')
    audio.set('sound', 'bench_ping')
    audio.act('play')
    for (let i = 0; i < 400; i++) room.update(0.1)
    const environment = room.environment.get()
    const stats = room.audio.stats()
    // the weather bridges: the storm's wind reaches the room's effects world, and its rain and wind loops open on the room's engine
    const result = /** @type {SkyResult} */ ({ weather: report.weather?.ok && report.weather.problems.length === 0, sound: report.audio?.ok && report.audio.problems.length === 0, rain: environment.rain, visibility: environment.visibility, peak: stats.peak, fog: room.scene.fog === null || /** @type {import('three').Fog} */ (room.scene.fog).near >= NEUTRAL_FOG_NEAR, wind: room.vfx.wind(), loops: stats.loops, thunder: room.audio.registry.sound('thunder') !== undefined })
    // the weather picture rides along: the storm draws the rain curtain and the near rain over the furniture; the room's sky and fog stay as they were
    const curtain = /** @type {import('three').Mesh | undefined} */ (room.scene.getObjectByName('weather-rain-curtain'))
    result.picture = { curtain: curtain?.visible === true, drawn: curtain?.geometry.drawRange.count, near: room.vfx.peekWorkshop()?.rain.count, layers: weather.layers().map((layer) => layer.id).filter((/** @type {string} */ id) => id.endsWith('_rain') || ['mist', 'sky', 'lightning', 'headlights', 'haze'].includes(id)), skyOn: weather.layer('sky'), rig: room.scene.getObjectByName('weather-lamp-rig') !== undefined }
    weather.set('state', 'clear')
    for (let i = 0; i < 20; i++) room.update(0.1)
    result.windAfter = room.vfx.wind()
    return result
  }, 6e4)
  check(`[${lang}] the sound and weather modules are loaded too: a storm writes host.environment, a sound plays on the room engine, the furniture scene keeps its fog off`, sky.weather && sky.sound && sky.rain > 10 && sky.visibility < 120 && sky.peak >= 1 && sky.fog, sky)
  check(`[${lang}] the weather picture is loaded too: the storm draws the 14 000-point curtain and 4 000 near streaks over the furniture, seven picture layers, the sky dome drawn`, sky.picture.curtain && sky.picture.drawn === 14000 && sky.picture.near === 4000 && sky.picture.layers.length === 7 && sky.picture.skyOn === true && sky.picture.rig, sky.picture)
  check(`[${lang}] the weather bridges: the storm's wind (4.5, 0) goes to the effects world and back to the breeze, the rain and wind loops are open, the thunder is in the room engine`, Math.abs(sky.wind[0] - 4.5) < 1e-9 && sky.wind[2] === 0 && Math.abs(sky.windAfter[0] - 3.5) < 1e-9 && Math.abs(sky.windAfter[2] - 1.5) < 1e-9 && sky.loops >= 1 && sky.thunder, sky)

  // the player area rides along: its report is clean and its six scenarios pass in this room too
  const body = await page.evaluate(async () => {
    const room = window.__testRoom
    const loaded = window.__furnitureReport.player
    const scenarios = room.scenarios.filter((s) => s.id.startsWith('player_'))
    const result = await room.runScenarios(scenarios)
    return { module: loaded?.module, ok: loaded?.ok, problems: loaded?.problems ?? [], scenarios: scenarios.length, failed: result.failed }
  })
  check(`[${lang}] the player module is loaded too (6 scenarios pass)`, body.module === 'player_area' && body.ok && body.problems.length === 0 && body.scenarios === 6 && body.failed === 0, body)

  // the crowd area rides along: its report is clean, its nine scenarios pass here too, and it starts empty
  const horde = await page.evaluate(async () => {
    const room = window.__testRoom
    const loaded = window.__furnitureReport.crowd
    const scenarios = room.scenarios.filter((s) => s.id.startsWith('crowd_'))
    const result = await room.runScenarios(scenarios)
    return { module: loaded?.module, ok: loaded?.ok, problems: loaded?.problems ?? [], scenarios: scenarios.length, failed: result.failed, bad: result.results.filter((r) => !r.ok).map((r) => r.id) }
  })
  check(`[${lang}] the crowd module is loaded too (9 scenarios pass)`, horde.module === 'crowd_area' && horde.ok && horde.problems.length === 0 && horde.scenarios === 9 && horde.failed === 0, horde)

  // the stories area rides along: its report is clean and its six scenarios pass here too
  const tales = await page.evaluate(async () => {
    const room = window.__testRoom
    const loaded = window.__furnitureReport.stories
    const scenarios = room.scenarios.filter((s) => s.id.startsWith('stories_'))
    const result = await room.runScenarios(scenarios)
    return { module: loaded?.module, ok: loaded?.ok, problems: loaded?.problems ?? [], scenarios: scenarios.length, failed: result.failed, bad: result.results.filter((r) => !r.ok).map((r) => r.id) }
  })
  check(`[${lang}] the stories module is loaded too (6 scenarios pass)`, tales.module === 'stories_area' && tales.ok && tales.problems.length === 0 && tales.scenarios === 6 && tales.failed === 0, tales)

  await page.close()
}

// the whole house and yard on tables (`?area=house_tables`: the page opens a wider floor with only the target wall): every piece is laid, what lies on a table
// stays on its top, what stands on the floor stays on it, what hangs on a wall stays hung (its model is drawn at its height, its origin on the floor)
if (PART === 'all' || PART === 'shots') {
  const page = await open('?lang=pt-BR&ui=0&area=house_tables')
  // this page loads the modules after the room is made: the area is opened once they are in (?area= gives it the wider floor with only the target wall)
  await page.evaluate(() => window.__testRoom.openAreaAsync('house_tables'))
  const house = await page.evaluate(() => {
    const room = window.__testRoom
    for (let i = 0; i < 100; i++) room.update(0.02)
    const spawned = room.spawned()
    const top = room.measure('finds_table')?.h ?? 0
    const onTables = spawned.filter((so) => so.itemId.startsWith('item_'))
    const off = onTables.filter((so) => Math.abs(so.root.position.y - top) > 0.06).map((so) => so.itemId)
    const hung = ['kitchen_cabinet_wall', 'electrical_panel', 'wall_switch']
    const wall = spawned.filter((so) => hung.includes(so.itemId)).map((so) => ({ item: so.itemId, y: Math.round(so.root.position.y * 100) / 100 }))
    return { spawned: spawned.length, skipped: room.log.entries({ type: 'area_skip' }).length + room.log.entries({ type: 'house_tables_missing' }).length, tables: spawned.filter((so) => so.itemId === 'finds_table').length, onTables: onTables.length, off, wall }
  })
  check(
    'the house and yard on tables lays every piece (more than 150, none skipped), keeps what is on the tables on their tops and hangs the wall pieces',
    house.spawned > 150 && house.skipped === 0 && house.tables >= 6 && house.onTables >= 80 && house.off.length === 0 && house.wall.length === 3 && house.wall.every((w) => Math.abs(w.y) < 0.05),
    house,
  )
  await page.screenshot({ path: join(shots, '05-house-and-yard-on-tables.png'), timeout: 180000 })
  await page.close()
}

// what a house puts on its utility connection (`?area=house_connections`): every piece of the SDK is laid in the labelled row, the lot connected to its street is built
// (the house, the poles, the power and telecom drops), and the scenarios (looked at, shot, broken; no coincident faces) pass
if (PART === 'all' || PART === 'connections') {
  const page = await open('?lang=pt-BR&ui=0&area=house_connections')
  await page.evaluate(() => window.__testRoom.openAreaAsync('house_connections'))
  const connections = await page.evaluate(async () => {
    const room = window.__testRoom
    for (let i = 0; i < 100; i++) room.update(0.02)
    const spawned = room.spawned().map((so) => so.itemId)
    const missing = room.log.entries({ type: 'house_connections_missing' }).length
    const run = await room.runScenarios(room.scenarios.filter((s) => s.id.startsWith('house_connections_')))
    return { spawned, missing, passed: run.passed, failed: run.failed, bad: run.results.filter((x) => !x.ok).map((x) => `${x.id}: ${x.checks.filter((c) => !c.ok).map((c) => JSON.stringify(c)).join('; ')}`) }
  })
  check('the house connection lays every piece in its row, builds the connected lot and its three scenarios pass', connections.spawned.length >= 6 && connections.missing === 0 && connections.passed === 3 && connections.failed === 0, connections)
  await page.evaluate(async () => {
    await window.__testRoom.openAreaAsync('house_connections')
    for (let i = 0; i < 100; i++) window.__testRoom.update(0.02)
  })
  await page.screenshot({ path: join(shots, '06-house-connections.png'), timeout: 180000 })
  await page.close()
}

// the whole house (`?area=house_complete`): every house item of the SDK (household types, the furniture of the house plans, the goods a house keeps) is laid with
// its name on the floor, and each piece is looked at, opened, picked up, shot and broken. A piece added to the SDK that does not reach the room fails here.
if (PART === 'all' || PART === 'house') {
  const page = await open('?lang=pt-BR&ui=0&area=house_complete')
  // the page boots behind the room's loading indicator: it is still up once the modules are in, and goes down only after the area is laid and has come to rest
  const loading = await page.evaluate(() => window.__testRoom.loading.state() ?? null)
  await page.waitForFunction(() => window.__furnitureReady === true, null, { timeout: 600000, polling: 1000 })
  const ready = await page.evaluate(() => ({ active: window.__testRoom.loading.active, spawned: window.__testRoom.spawned().length }))
  check('house_complete: the loading indicator covers the page until the area is laid and at rest', loading !== null && loading.total === 100 && !ready.active && ready.spawned > 50, { loading, ready })
  const report = await page.evaluate(async () => {
    const room = window.__testRoom
    return room.runScenarios(room.scenarios.filter((s) => s.id.startsWith('house_complete_')))
  })
  // which pieces failed each trial: the label says how many, the room log says which
  const houseFailedData = await page.evaluate(() =>
    window.__testRoom.log
      .entries({ channel: 'check' })
      .filter((entry) => entry.type === 'fail')
      .map((entry) => {
        try {
          return JSON.stringify(entry.data).slice(0, 1200)
        } catch {
          return '(data not serialisable)'
        }
      }),
  )
  for (const result of report.results) check(`house_complete: ${result.name}`, result.ok, { failed: result.checks.filter((c) => !c.ok).map((c) => c.label), data: houseFailedData })
  await page.screenshot({ path: join(shots, '06-whole-house-after-trials.png'), timeout: 300000 })
  await page.close()
}

if (PART === 'all' || PART === 'shots') {
  const p = await open('?lang=pt-BR&ui=0')
  const shot = async (/** @type {string} */ name, /** @type {string} */ setup) => {
    await p.evaluate(setup)
    await p.waitForTimeout(500)
    // software GL: the first picture of a fresh page also compiles every material in view (the weather rig's fleet car among them), so the 30 s default is too tight; the test-room test uses the same 180 s
    await p.screenshot({ path: join(shots, name), timeout: 180000 })
  }
  const run = (/** @type {() => void} */ f) => `(${f.toString()})()`
  await shot('01-kitchen-doors-open.png', run(() => {
    const room = window.__testRoom
    room.clear()
    const ids = ['fridge', 'kitchen_cabinet_base', 'stove', 'microwave'].map((t, i) => room.spawn(t, [(i - 1.5) * 1.5, 0, -5], 0).objectId)
    room.playAnimation('open_all', ids[0]); room.playAnimation('open_all', ids[1]); room.playAnimation('open_all', ids[2]); room.playAnimation('open_all', ids[3])
    for (let i = 0; i < 80; i++) room.update(0.02)
    room.look([0, 1.8, -1.4], [0, 0.9, -5])
    room.update(0.02)
  }))
  await shot('02-fridge-door-shot-off.png', run(() => {
    const room = window.__testRoom
    room.clear()
    const id = room.spawn('fridge', [0, 0, -5], 0).objectId
    room.playAnimation('open_door_fridge', id)
    for (let i = 0; i < 80; i++) room.update(0.02)
    room.setTool('pistol_9mm')
    room.update(0.4)
    for (let n = 0; n < 6 && /** @type {WorldObjectState} */ (room.world.state(id)).parts.some((p) => p.id === 'door_fridge'); n++) {
      room.look([0, 1.1, -3.4], [0, 1.1, -4.7]); room.use()
      for (let i = 0; i < 25; i++) room.update(0.02)
    }
    for (let i = 0; i < 200; i++) room.update(0.02)
    room.look([1.2, 1.2, -2.6], [0, 0.5, -5])
    room.update(0.02)
  }))
  await shot('03-sofa-burning-tv-shattered.png', run(() => {
    const room = window.__testRoom
    room.clear()
    const sofa = room.spawn('sofa', [-1.5, 0, -5], 0).objectId
    const tv = room.spawn('tv', [1.5, 0, -5], 0).objectId
    room.world.hit(sofa, { type: 'fire', point: [-1.5, 0.4, -5], temperature: 900, radius: 0.9, duration: 6 })
    for (let i = 0; i < 160; i++) room.update(0.05)
    room.setTool('pistol_9mm')
    room.update(0.4)
    for (let n = 0; n < 6 && room.world.part(tv, 'screen')?.status !== 'broken'; n++) {
      room.look([1.5, 0.4, -3.4], [1.5, 0.4, -5]); room.use()
      for (let i = 0; i < 25; i++) room.update(0.02)
    }
    for (let i = 0; i < 20; i++) room.update(0.02)
    room.look([0, 1.6, -2], [0, 0.5, -5])
    room.update(0.02)
    void sofa
  }))
  await shot('04-gas-bottle-bbq-blast.png', run(() => {
    const room = window.__testRoom
    room.clear()
    const bbq = room.spawn('bbq', [2, 0, -6], 0).objectId
    const gas = room.spawn('gas_bottle', [-1.2, 0, -5], 0).objectId
    room.world.hit(bbq, { type: 'explosive', point: [2, 0.5, -5.1], energy: 400000, radius: 3, source: 'test' })
    for (let s = 0; s < 40 && room.log.entries({ type: 'explode', objectId: gas }).length === 0; s++) {
      room.world.hit(gas, { type: 'fire', point: [-1.2, 0.3, -5], temperature: 1000, radius: 0.5, duration: 1 })
      for (let i = 0; i < 50; i++) room.update(0.02)
    }
    for (let i = 0; i < 12; i++) room.update(0.02)
    room.look([0, 2.2, -0.5], [0.4, 0.5, -5.5])
    room.update(0.02)
  }))
  await p.close()
}

check('no console errors', errors.length === 0, errors.slice(0, 3))
check('no external requests', external.length === 0, external.slice(0, 3))
await browser.close()
const failed = results.filter((r) => !r).length
console.log(`\n${results.length - failed}/${results.length} checks passed`)
process.exit(failed ? 1 : 0)
