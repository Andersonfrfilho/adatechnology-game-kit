// Bundles the characters area (@adatechnology/game-characters-three with its anatomical mannequin area) into dist/characters-area.js (IIFE, global `CharactersArea`) and,
// when the shared test room page is found (ROOM_HTML, default the kit's own examples/test-room build), writes dist/sala-personagens.html: the room
// page with the area loaded and opened, one file, no network.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { withArea } from '../test-room/area-page.mjs'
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

const packages = ['game-audio', 'game-characters', 'game-characters-three', 'game-crowd', 'game-characters-people', 'game-characters-undead', 'game-weapons', 'game-weapons-three', 'game-items-three', 'game-interactables', 'game-props3d', 'game-interactables-three', 'game-destruction', 'game-floorplan', 'game-floorplan-commercial', 'game-floorplan-interactables', 'game-floorplan-post-apocalyptic', 'game-floorplan-residential', 'game-floorplan-rural', 'game-floorplan-structure', 'game-floorplan-three']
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
  console.log(`dist/sala-tiro.html ${(range.length / 1024).toFixed(0)} KB`)
} else {
  console.log(`room page not found at ${roomHtml}: build examples/test-room first or set ROOM_HTML to build dist/sala-personagens.html`)
}
