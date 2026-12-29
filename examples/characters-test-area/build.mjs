// Bundles the characters area (@adatechnology/game-characters-three with its anatomical mannequin area) into dist/characters-area.js (IIFE, global `CharactersArea`) and,
// when the shared test room page is found (ROOM_HTML, default the kit's own examples/test-room build), writes dist/sala-personagens.html: the room
// page with the area loaded and opened, one file, no network.
import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { withArea } from '../test-room/area-page.mjs'
import { hordeFalls } from './horde-falls.mjs'
import { rangeClips } from './range-falls.mjs'
import { rangeGrips } from './range-grips.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const pkg = (/** @type {string} */ name) => join(root, 'packages', name)

function findEsbuild() {
  const store = join(root, 'node_modules/.pnpm')
  const dirs = readdirSync(store).filter((d) => d.startsWith('esbuild@')).sort().reverse()
  for (const d of dirs) {
    const p = join(store, d, 'node_modules/esbuild')
    if (existsSync(join(p, 'lib/main.js'))) return p
  }
  throw new Error('esbuild not found in node_modules/.pnpm (run pnpm install)')
}
const esbuild = createRequire(import.meta.url)(findEsbuild())

const packages = ['game-audio', 'game-characters', 'game-characters-three', 'game-crowd', 'game-player', 'game-characters-people', 'game-characters-undead', 'game-weapons', 'game-weapons-three', 'game-items-three', 'game-interactables', 'game-props3d', 'game-shapes-three', 'game-interactables-three', 'game-destruction', 'game-floorplan', 'game-floorplan-commercial', 'game-floorplan-interactables', 'game-floorplan-post-apocalyptic', 'game-floorplan-residential', 'game-floorplan-rural', 'game-floorplan-structure', 'game-floorplan-three', 'game-interactables-household', 'game-items', 'game-items-goods', 'game-terrain-three', 'game-kit-defaults', 'game-kit-scene', 'game-urban', 'game-urban-three', 'game-vegetation', 'game-vegetation-species', 'game-vehicles', 'game-vehicles-fleet', 'game-vehicles-three', 'game-weather', 'game-weather-three']
for (const p of [...packages, 'game-contracts']) {
  if (!existsSync(join(pkg(p), 'dist/index.js'))) throw new Error(`${p} is not built: run pnpm -r build first`)
}
if (!existsSync(join(pkg('game-kit-scene'), 'dist/stretch.js'))) throw new Error('game-kit-scene is not built: run pnpm -r build first')

const bundleOf = async (/** @type {string} */ entry, /** @type {string} */ globalName) =>
  (await esbuild.build({
  entryPoints: [join(here, entry)],
  bundle: true,
  write: false,
  format: 'iife',
  globalName,
  platform: 'browser',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  alias: {
    ...Object.fromEntries([...packages, 'game-contracts'].map((p) => [`@adatechnology/${p}`, join(pkg(p), 'dist/index.js')])),
    '@adatechnology/game-characters-three/testing': join(pkg('game-characters-three'), 'dist/testing.js'),
    '@adatechnology/game-weapons-three/testing': join(pkg('game-weapons-three'), 'dist/testing.js'),
    '@adatechnology/game-floorplan-three/testing': join(pkg('game-floorplan-three'), 'dist/testing.js'),
    '@adatechnology/game-weather/testing': join(pkg('game-weather'), 'dist/testing.js'),
    '@adatechnology/game-weather-three/testing': join(pkg('game-weather-three'), 'dist/testing.js'),
    '@adatechnology/game-characters/worker-kinds': join(pkg('game-characters'), 'dist/worker-kinds.js'),
    '@adatechnology/game-urban/networks': join(pkg('game-urban'), 'dist/networks/index.js'),
    '@adatechnology/game-vehicles/worker-kinds': join(pkg('game-vehicles'), 'dist/worker-kinds.js'),
    '@adatechnology/game-vegetation/three': join(pkg('game-vegetation'), 'dist/three.js'),
    // the street the walkers cross, as the kit lays it (game-kit-scene's own entry: no fleet, no vegetation)
    '@adatechnology/game-kit-scene/stretch': join(pkg('game-kit-scene'), 'dist/stretch.js'),
  },
})).outputFiles[0].text
mkdirSync(join(here, 'dist'), { recursive: true })
const bundle = await bundleOf('src/entry.js', 'CharactersArea')
writeFileSync(join(here, 'dist/characters-area.js'), bundle)
console.log(`dist/characters-area.js ${(bundle.length / 1024).toFixed(0)} KB`)

const roomHtml = process.env.ROOM_HTML || join(here, '../test-room/base/test-room.html')
if (existsSync(roomHtml)) {
  const page = readFileSync(roomHtml, 'utf8')
  // the room page runs our script once its room exists (window.__testRoom, after Jolt loads: withArea of examples/test-room/area-page.mjs); it loads the module into that room and opens its area
  const boot = `window.__charactersReport = CharactersArea.loadInto(window.__testRoom)`
  const html = withArea(page, bundle, boot)
  writeFileSync(join(here, 'dist/sala-personagens.html'), html)
  console.log(`dist/sala-personagens.html ${(html.length / 1024).toFixed(0)} KB`)
  // the shooting range: mannequin targets and pistols (src/range.js)
  const { falls, clips } = await rangeClips()
  const range = withArea(page, `globalThis.__rangeFalls = ${JSON.stringify(falls)}\nglobalThis.__rangeClips = ${JSON.stringify(clips)}\nglobalThis.__rangeGrips = ${JSON.stringify(await rangeGrips())}\n${await bundleOf('src/range.js', 'ShootingRange')}`, `window.__rangeReport = ShootingRange.loadInto(window.__testRoom)`)
  writeFileSync(join(here, 'dist/sala-tiro.html'), range)
  // the playable bench: the range's player against the dead (src/zombie-room.js)
  const solved = `globalThis.__rangeFalls = ${JSON.stringify(falls)}\nglobalThis.__rangeClips = ${JSON.stringify(clips)}\nglobalThis.__rangeGrips = ${JSON.stringify(await rangeGrips())}\n`
  const game = withArea(page, `${solved}globalThis.__hordeFalls = ${JSON.stringify(await hordeFalls())}\n${await bundleOf('src/zombie-room.js', 'ZombieRoom')}`, `window.__zombieReport = ZombieRoom.loadInto(window.__testRoom)`)
  // the hotbar holds only the released weapons; the room reads `tools` as it is created, so it is set before the room's own script
  const tools = 'hand,kick,shove,tactical_knife,beretta_92fs'
  writeFileSync(join(here, 'dist/sala-jogo.html'), game.replace('<head>', () => `<head><script>if (!new URLSearchParams(location.search).has('tools')) history.replaceState(null, '', location.pathname + '?ui=0&cam=third&scenery=none&arena=40&tools=${tools}' + location.search.replace('?', '&'))</script>`))
  console.log('dist/sala-jogo.html')
  // the impact room: one kind of dead at a time against rounds, walls and blasts (src/impact-room.js)
  const impact = withArea(page, `${solved}globalThis.__hordeFalls = ${JSON.stringify(await hordeFalls())}\n${await bundleOf('src/impact-room.js', 'ImpactRoom')}`, `window.__impactReport = ImpactRoom.loadInto(window.__testRoom)`)
  writeFileSync(join(here, 'dist/sala-impacto.html'), impact.replace('<head>', () => `<head><script>if (!new URLSearchParams(location.search).has('tools')) history.replaceState(null, '', location.pathname + '?ui=0&cam=third&scenery=none&arena=40&tools=hand,kick,shove,tactical_knife,beretta_92fs,remington_870' + location.search.replace('?', '&'))</script>`))
  console.log('dist/sala-impacto.html')
  console.log(`dist/sala-tiro.html ${(range.length / 1024).toFixed(0)} KB`)
} else {
  console.log(`room page not found at ${roomHtml}: build examples/test-room first or set ROOM_HTML to build dist/sala-personagens.html`)
}

// the recordings next to the pages, where the room's engine asks for them: the kit's (./sfx/, as the test room's build left them) and the owner's own (./sfx-local/, only on the machine that has
// them). Linked, never copied; without them the recipes play.
for (const [name, source] of [['sfx', join(root, 'examples/test-room/dist/sfx')], ['sfx-local', join(root, '.sfx-local')]]) {
  const into = join(here, 'dist', name)
  rmSync(into, { recursive: true, force: true })
  if (!existsSync(join(source, 'manifest.json'))) continue
  mkdirSync(into, { recursive: true })
  for (const entry of readdirSync(source)) {
    if (entry === 'manifest.json') cpSync(join(source, entry), join(into, entry))
    else symlinkSync(join(source, entry), join(into, entry))
  }
  console.log(`dist/${name}: ${JSON.parse(readFileSync(join(into, 'manifest.json'), 'utf8')).sounds.length} recorded sounds`)
}
