// The fire-and-smoke inventory (docs/checklist-ajustes.md, "Fogo e fumaça: inventário"): every place in the sources of the packages and examples that emits fire,
// smoke, steam, sparks or a trail, by file and kind of emitter, checked against fire-smoke-emitters.json. Each entry says what the emitter is, and whether it is the
// SDK's 3D fire or smoke (`3d`), a sprite on purpose (`sprite`, with the reason: the exhaust, the dust of a fall, a spark), not fire or smoke at all (`other`), or a
// sprite standing in for fire or smoke (`defect`, which the list only loses). A new emitter fails until it is listed; an entry whose count no longer matches the code
// fails until the list follows the code. A new emitter is added to `sites` (one entry per file and kind); one known to be on its way is listed in `missing` by
// the path it will live in, so its arrival fails until it moves into `sites`. The Workshop recipes of game-vfx (`src/effects/`) are swept at run time instead, by
// packages/game-vfx/tests/sweep/fire-smoke-recipes.test.ts against the `recipes` section of the same file.
//   node tools/kit-audit/fire-smoke.mjs            report
//   node tools/kit-audit/fire-smoke.mjs --check    exit 1 on an emitter not listed or a stale count (audit.mjs --check runs it, and the CI runs that)
//   node tools/kit-audit/fire-smoke.mjs --table    the inventory as a markdown table (for docs/checklist-ajustes.md)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')

/** @typedef {'3d' | 'sprite' | 'other' | 'defect'} EmitterClass */
/** @typedef {{ file: string, emitter: string, count: number, class: EmitterClass, what: string, reason?: string }} SiteEntry */
/** @typedef {{ class: EmitterClass, what: string, reason?: string, played?: string }} RecipeEntry */
/** @typedef {{ path: string, what: string, why: string }} MissingEntry */
/** @typedef {{ sites: SiteEntry[], recipes: Record<string, RecipeEntry>, missing?: MissingEntry[] }} FireSmokeConfig */
/** @typedef {{ file: string, line: number, emitter: string, code: string }} EmitterHit */

const SCANNED = ['packages', 'examples', 'apps']
const EXTENSIONS = /\.(ts|tsx|js|mjs)$/
const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'tests', 'test', '__tests__', 'shots'])
/** The Workshop recipes: their sprites are swept at run time, recipe by recipe (fire-smoke-recipes.test.ts of game-vfx). */
const RECIPES_DIR = 'packages/game-vfx/src/effects/'
export const CLASSES = /** @type {const} */ (['3d', 'sprite', 'other', 'defect'])

/**
 * The patterns of an emitter of fire, smoke, steam, sparks or a trail, and the name each hit is listed by.
 * @type {{ re: RegExp, emitter: (match: RegExpMatchArray) => string, skip?: string }[]}
 */
export const EMITTER_PATTERNS = [
  // a sprite of a fixed kind of the effects world (`VfxWorld.burst` / `spawn`)
  { re: /\.(?:burst|spawn)\(\s*['"](fire|smoke|steam|ash|flash|sparks|embers?)['"]/g, emitter: (match) => `sprite:${match[1]}` },
  // a sprite whose kind is a variable
  { re: /\.burst\(\s*kind\b/g, emitter: () => 'sprite:any-kind' },
  // a loose particle handed to the effects world as one sprite (single-particles.ts of game-vfx)
  { re: /['"](particle_(?:glow|puff|streak))['"]/g, emitter: (match) => `routed:${match[1]}` },
  // the SDK's 3D fire and smoke
  { re: /['"](volumetric_(?:fire|smoke))['"]/g, emitter: (match) => `3d:${match[1]}` },
  { re: /new\s+(SustainedFires|LastingFires)\s*\(/g, emitter: () => '3d:sustained-fires' },
  { re: /\b(?:vfx|world|effects)\.fire\(\s*\{/g, emitter: () => '3d:vfx.fire' },
  // the ring of little 3D flames of a burner or a lantern (game-interactables-three)
  { re: /\bwriteFlame\(/g, emitter: () => '3d:flame-cones' },
  // the core pools of the effects world: the faceted 3D puffs and fires, the blast's glow and its sparks
  { re: /\b(addPuff|addGlow|addSpark|addFire)\(/g, emitter: (match) => `core:${match[1]}` },
  // a Workshop sprite (additive glow, normal puff, streak) outside the recipes
  { re: /\b(?:burst|emit|spawn)\(\s*(?:['"`][^'"`]*['"`]\s*,\s*)?['"](add|normal|streak)['"]/g, emitter: (match) => `workshop:${match[1]}`, skip: RECIPES_DIR },
  // a three.js point cloud or sprite drawn by a package itself
  { re: /new\s+[\w$.()]*?\b(Points|Sprite)\s*\(/g, emitter: (match) => `three:${match[1]}` },
]

/** The source files the inventory reads: `src` of every package, example and app (no tests, builds or declarations). @returns {string[]} */
function sourceFiles() {
  /** @type {string[]} */
  const out = []
  const walk = (/** @type {string} */ dir) => {
    for (const name of readdirSync(dir)) {
      if (SKIPPED_DIRS.has(name) || name.startsWith('.')) continue
      const path = join(dir, name)
      if (statSync(path).isDirectory()) walk(path)
      else if (EXTENSIONS.test(name) && !name.endsWith('.d.ts') && !/\.test\.|\.spec\./.test(name)) out.push(path)
    }
  }
  for (const top of SCANNED) {
    const base = join(root, top)
    if (!existsSync(base)) continue
    for (const name of readdirSync(base)) {
      const src = join(base, name, 'src')
      if (existsSync(src)) walk(src)
    }
  }
  return out
}

const isComment = (/** @type {string} */ line) => /^\s*(\/\/|\*|\/\*)/.test(line)
/** A declaration of the pattern's function (`export function addPuff(`) is not an emitter. */
const isDefinition = (/** @type {string} */ line) => /^\s*(export\s+)?(async\s+)?function\s/.test(line)

/**
 * Every emitter in the files. Pure: the files are given, with paths relative to the root.
 * @param {{ path: string, text: string }[]} files
 * @returns {EmitterHit[]}
 */
export function emitterHits(files) {
  /** @type {EmitterHit[]} */
  const hits = []
  for (const { path, text } of files) {
    const lines = text.split('\n')
    lines.forEach((line, index) => {
      if (isComment(line) || isDefinition(line)) return
      for (const pattern of EMITTER_PATTERNS) {
        if (pattern.skip && path.startsWith(pattern.skip)) continue
        for (const match of line.matchAll(pattern.re)) hits.push({ file: path, line: index + 1, emitter: pattern.emitter(match), code: line.trim().slice(0, 160) })
      }
    })
  }
  return hits
}

/**
 * The verdict of the hits against the list: `open` the emitters found and not listed (or found more times than listed), `stale` the entries the code no longer
 * matches (fewer hits, or none), `bad` the entries without a known class or a reason where one is needed. Pure.
 * @param {EmitterHit[]} hits
 * @param {Pick<FireSmokeConfig, 'sites' | 'missing'>} config
 */
export function checkFireSmoke(hits, config) {
  /** @type {Map<string, EmitterHit[]>} */
  const found = new Map()
  for (const hit of hits) {
    const key = `${hit.file}|${hit.emitter}`
    found.set(key, [...(found.get(key) ?? []), hit])
  }
  const listed = new Map(config.sites.map((entry) => [`${entry.file}|${entry.emitter}`, entry]))
  const open = [...found.entries()].filter(([key, list]) => (listed.get(key)?.count ?? 0) < list.length).map(([key, list]) => ({ key, count: list.length, listed: listed.get(key)?.count ?? 0, hits: list }))
  const stale = [...listed.entries()].filter(([key, entry]) => (found.get(key)?.length ?? 0) < entry.count).map(([key, entry]) => ({ key, count: found.get(key)?.length ?? 0, listed: entry.count }))
  const bad = config.sites.filter((entry) => !CLASSES.includes(entry.class) || !entry.what || ((entry.class === 'sprite' || entry.class === 'defect') && !entry.reason))
  // an emitter known to be on its way (`missing`): its arrival is an open hit like any other, named so whoever adds it moves the entry into `sites`
  const arrived = (config.missing ?? []).filter((entry) => open.some((hit) => hit.key.startsWith(entry.path)))
  const defects = config.sites.filter((entry) => entry.class === 'defect').reduce((sum, entry) => sum + entry.count, 0)
  return { open, stale, bad, defects, arrived, sites: found.size }
}

/** @returns {FireSmokeConfig} */
export function readFireSmokeConfig() {
  return JSON.parse(readFileSync(join(here, 'fire-smoke-emitters.json'), 'utf8'))
}

/** Reads the repository: every emitter, and the verdict. */
export function fireSmokeAudit() {
  const files = sourceFiles().map((path) => ({ path: relative(root, path), text: readFileSync(path, 'utf8') }))
  const hits = emitterHits(files)
  const config = readFireSmokeConfig()
  return { hits, config, result: checkFireSmoke(hits, config) }
}

/** The inventory as a markdown table: the static sites, then the recipes. @param {FireSmokeConfig} config @returns {string} */
export function inventoryTable(config) {
  const cell = (/** @type {string | undefined} */ text) => (text ?? '').replace(/\|/g, '\\|')
  const rows = config.sites.map((entry) => `| ${cell(entry.what)} | \`${entry.file}\` | \`${entry.emitter}\` ×${entry.count} | ${entry.class} | ${cell(entry.reason)} |`)
  const recipes = Object.entries(config.recipes).map(([id, entry]) => `| ${cell(entry.what)} | \`packages/game-vfx/src/effects\` (\`${id}\`${entry.played ? `, ${cell(entry.played)}` : ''}) | recipe | ${entry.class} | ${cell(entry.reason)} |`)
  return ['| Emissor | Arquivo | Tipo | Classe | Por quê |', '|---|---|---|---|---|', ...rows, ...recipes].join('\n')
}

/** @param {boolean} check @returns {number} exit code */
export function runFireSmoke(check) {
  const { result, config } = fireSmokeAudit()
  if (process.argv.includes('--table')) {
    console.log(inventoryTable(config))
    return 0
  }
  console.log(`fire-smoke: ${result.sites} emitter sites, ${config.sites.length} listed, ${result.defects} sprite(s) standing in for fire or smoke still listed as defects`)
  for (const entry of result.open) {
    console.log(`  NOT LISTED ${entry.key}: ${entry.count} in the code, ${entry.listed} listed (tools/kit-audit/fire-smoke-emitters.json)`)
    for (const hit of entry.hits) console.log(`    ${hit.file}:${hit.line}  ${hit.code}`)
  }
  for (const entry of config.missing ?? []) console.log(`  KNOWN MISSING ${entry.path}: ${entry.what} (${entry.why})`)
  for (const entry of result.arrived) console.log(`  ARRIVED ${entry.path}: ${entry.what} is in the code now: list its emitter in sites and take it out of missing`)
  for (const entry of result.stale) console.log(`  STALE ${entry.key}: ${entry.listed} listed, ${entry.count} in the code: lower the count or take the entry out`)
  for (const entry of result.bad) console.log(`  BAD ENTRY ${entry.file}|${entry.emitter}: class must be one of ${CLASSES.join(', ')}, with what it is, and a reason for a sprite or a defect`)
  return check && result.open.length + result.stale.length + result.bad.length > 0 ? 1 : 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(runFireSmoke(process.argv.includes('--check')))
