// The one-assembly rule (CLAUDE.md §17, specs/regras/17-mesma-montagem-em-todas-as-salas.md): the same object is assembled by the same path of the SDK in
// every room, so a fix made in that path reaches every room the object is shown in. Two checks, both against assembly.json:
//   raw builder: a file that calls the raw builder of a catalogue (the drawing of one object by type) and is not the declared assembly of that catalogue
//                is a path of its own (a room or a builder that assembles the object by itself);
//   same object: a furniture type of the house plans that the house turns into an object of the household catalogue (TYPE_MAP of game-floorplan-interactables)
//                and that `furnitureSpec` still draws with the plan's own builder (the residential catalogue) has two builders.
// The paths that existed when the rule came are `pending` (each with its cause): the list only shrinks, so a new path fails and a pending one that no
// longer matches (it was unified) fails until it leaves the list.
//   node tools/kit-audit/assembly.mjs            report
//   node tools/kit-audit/assembly.mjs --check    exit 1 on a new path or a stale entry (audit.mjs --check runs it, and the CI runs that)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')

/** @typedef {{ owner: string, raw: string[], assembly: string[], use: string }} Catalogue */
/** @typedef {{ catalogues: Record<string, Catalogue>, pending: { catalogue: string, file: string, cause: string }[], sameObject: { tables: string, catalog: string, routed: string, use: string, cause: string, pending: string[] } }} AssemblyConfig */
/** @typedef {{ catalogue: string, file: string, line: number, code: string }} RawHit */

const SCANNED = ['packages', 'examples', 'apps']
const EXTENSIONS = /\.(ts|tsx|js|mjs)$/
const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'tests', 'test', '__tests__', 'shots', 'bench'])

/** The source files the rule reads: `src` of every package, example and app (no tests, builds or declarations). @returns {string[]} */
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
/** A line that declares a function (the builder's own `export function createHousehold(`) is not a call of it. */
const isDefinition = (/** @type {string} */ line) => /^\s*(export\s+)?(async\s+)?function\s/.test(line)

/**
 * Every call of a raw builder outside its declared assembly, by catalogue. Pure: the files are given.
 * @param {{ path: string, text: string }[]} files paths relative to the root
 * @param {Record<string, Catalogue>} catalogues
 * @returns {RawHit[]}
 */
export function rawBuilderHits(files, catalogues) {
  /** @type {RawHit[]} */
  const hits = []
  for (const [catalogue, def] of Object.entries(catalogues)) {
    const patterns = def.raw.map((source) => new RegExp(source))
    for (const { path, text } of files) {
      if (def.assembly.includes(path)) continue
      text.split('\n').forEach((line, index) => {
        if (isComment(line) || isDefinition(line) || !patterns.some((pattern) => pattern.test(line))) return
        hits.push({ catalogue, file: path, line: index + 1, code: line.trim().slice(0, 160) })
      })
    }
  }
  return hits
}

/**
 * The plan furniture types the house turns into household objects (the keys of `TYPE_MAP`) that the residential catalogue also lists, so `furnitureSpec` draws
 * them with the plan's own builder: the same object with two builders. Pure.
 * @param {string} tablesText the source of game-floorplan-interactables/src/tables.ts
 * @param {string} catalogText the source of the residential catalogue
 * @returns {string[]}
 */
export function sameObjectTypes(tablesText, catalogText, routedText = '') {
  const start = tablesText.indexOf('export const TYPE_MAP')
  if (start < 0) throw new Error('assembly: TYPE_MAP not found in the adapter tables')
  const end = tablesText.indexOf('})', start)
  const body = tablesText.slice(start, end)
  /** @type {string[]} */
  const mapped = []
  for (const match of body.matchAll(/^\s+(\w+):\s*(\{[^}]*\}|null)/gm)) if (match[2] !== 'null') mapped.push(match[1])
  const planTypes = new Set([...catalogText.matchAll(/\btype:\s*'(\w+)'/g)].map((match) => match[1]))
  const routed = new Set((/INTERACTIVE_FURNITURE_TYPES\s*=\s*\[([^\]]*)\]/.exec(routedText)?.[1] ?? '').match(/\w+/g) ?? [])
  return [...new Set(mapped.filter((type) => planTypes.has(type) && !routed.has(type)))].sort()
}

/**
 * The verdict of the rule against the config: new paths, known ones and stale entries.
 * @param {RawHit[]} hits
 * @param {string[]} twoBuilders
 * @param {AssemblyConfig} config
 */
export function checkAssembly(hits, twoBuilders, config) {
  const pendingKey = (/** @type {{ catalogue: string, file: string }} */ entry) => `${entry.catalogue}::${entry.file}`
  const pending = new Map(config.pending.map((entry) => [pendingKey(entry), entry]))
  /** @type {Map<string, RawHit[]>} */
  const byPath = new Map()
  for (const hit of hits) byPath.set(pendingKey(hit), [...(byPath.get(pendingKey(hit)) ?? []), hit])
  const paths = [...byPath.entries()].map(([key, list]) => ({ catalogue: list[0].catalogue, file: list[0].file, lines: list.map((hit) => hit.line), code: list[0].code, cause: pending.get(key)?.cause }))
  const open = paths.filter((path) => path.cause === undefined)
  const known = paths.filter((path) => path.cause !== undefined)
  const stale = config.pending.filter((entry) => !byPath.has(pendingKey(entry)))
  const listed = new Set(config.sameObject.pending)
  const found = new Set(twoBuilders)
  return {
    open,
    known,
    stale,
    sameObject: { open: twoBuilders.filter((type) => !listed.has(type)), known: twoBuilders.filter((type) => listed.has(type)), stale: config.sameObject.pending.filter((type) => !found.has(type)) },
  }
}

/** Reads the repository and runs the rule. */
export function assemblyAudit() {
  /** @type {AssemblyConfig} */
  const config = JSON.parse(readFileSync(join(here, 'assembly.json'), 'utf8'))
  const files = sourceFiles().map((file) => ({ path: relative(root, file), text: readFileSync(file, 'utf8') }))
  const hits = rawBuilderHits(files, config.catalogues)
  const twoBuilders = sameObjectTypes(readFileSync(join(root, config.sameObject.tables), 'utf8'), readFileSync(join(root, config.sameObject.catalog), 'utf8'), readFileSync(join(root, config.sameObject.routed), 'utf8'))
  return { config, ...checkAssembly(hits, twoBuilders, config) }
}

/** Prints the report; the exit code under --check. @param {boolean} isCheck @returns {number} */
export function runAssembly(isCheck) {
  const result = assemblyAudit()
  for (const path of result.open) {
    const def = result.config.catalogues[path.catalogue]
    console.log(`FORA  one-assembly ${path.catalogue} ${path.file}:${path.lines.join(',')}  ${path.code}`)
    console.log(`      monte pelo SDK: ${def.use}`)
  }
  for (const path of result.known) console.log(`PEND  one-assembly ${path.catalogue} ${path.file}:${path.lines.join(',')}  (${path.cause})`)
  for (const entry of result.stale) console.log(`VELHA one-assembly ${entry.catalogue} ${entry.file} nao chama mais o construtor cru: tire de pending em assembly.json`)
  const same = result.sameObject
  if (same.open.length) console.log(`FORA  one-assembly mesmo objeto com dois construtores (casa: interativos; furnitureSpec: planta): ${same.open.join(', ')}\n      ${result.config.sameObject.use}`)
  if (same.known.length) console.log(`PEND  one-assembly mesmo objeto com dois construtores: ${same.known.length} tipos (${result.config.sameObject.cause})`)
  if (same.stale.length) console.log(`VELHA one-assembly ${same.stale.join(', ')} nao tem mais dois construtores: tire de sameObject.pending em assembly.json`)
  console.log(`one-assembly: ${result.open.length + same.open.length} caminhos novos, ${result.known.length} caminhos pendentes e ${same.known.length} objetos com dois construtores na lista, ${result.stale.length + same.stale.length} entradas velhas (CLAUDE.md §17)`)
  return isCheck && result.open.length + result.stale.length + same.open.length + same.stale.length > 0 ? 1 : 0
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exit(runAssembly(process.argv.includes('--check')))
