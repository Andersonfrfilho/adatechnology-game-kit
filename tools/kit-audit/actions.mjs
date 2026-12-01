// The every-action-is-animated rule (CLAUDE.md §18, specs/regras/18-toda-acao-tem-animacao.md): every action the kit declares has an animation of the body.
// It reads the actions from their sources and checks them against action-animations.json:
//   interaction  the `do` of the `Action` union of game-interactables (what an object offers: open a part, turn a device on, sit, take...)
//   use          the `do` of the `UseSpec` union of game-interactables (what an object does with the hand: put in, fill, relieve, run a program...)
//   menu         the actions of the room's menu (`listActions` of game-test-room: sit, open, grab, push, store, equip...)
//   house        what the house of game-floorplan-three lets the hand work (its doors, gates, lids, curtains, drawers, switches: the `type` of each interactable it registers)
// Each is in `animated` (with the file and the name of the code that moves the body, which must be in that file) or in `pending` (with what is missing).
//   item use     every `use.clip` of the goods catalogue (kinds.json, use-effects.json) must be a hand use (game-items hand-uses.json) or a liquid use
//                (game-fluids item-uses.json), or be pending.
// A new action in neither list fails; a pending one that is not found any more, or that got a body animation (it is in `animated` too), fails until it leaves the list.
//   node tools/kit-audit/actions.mjs            report
//   node tools/kit-audit/actions.mjs --check    exit 1 on a new action without animation or a stale entry (audit.mjs --check runs it)
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')

/** @typedef {{ animation: string, file: string, symbol: string }} Animated */
/** @typedef {{ sources: { interactions: string, handUses: string, liquidUses: string, kinds: string, useEffects: string, menu: string, house: string[] }, animated: Record<string, Animated>, pending: Record<string, string> }} ActionConfig */

/**
 * The `do` values of a union type `name` in a TypeScript source: the members up to the next declaration. Pure.
 * @param {string} text
 * @param {string} name
 * @returns {string[]}
 */
export function unionActions(text, name) {
  const start = text.indexOf(`export type ${name} =`)
  if (start < 0) throw new Error(`actions: type ${name} not found`)
  const rest = text.slice(start + 1)
  const next = rest.search(/\n(export |interface |type |const |function )/)
  const body = next < 0 ? rest : rest.slice(0, next)
  return [...new Set([...body.matchAll(/\bdo:\s*'(\w+)'/g)].map((match) => match[1]))]
}

/** The ids the room's menu lists (`add('<id>'` in `listActions`, and `control:` for what the piece does itself). Pure. @param {string} text @returns {string[]} */
export function menuActions(text) {
  const ids = [...text.matchAll(/\badd\('(\w+)'/g)].map((match) => match[1])
  if (/id:\s*`control:/.test(text)) ids.push('control')
  return [...new Set(ids)]
}

/**
 * The types of the things the house registers as interactable: every quoted name in the `type:` of an `items.push({ type: ... })` of its interaction files and of a
 * `HouseInteractable` it builds (the doors). Pure.
 * @param {string[]} texts
 * @returns {string[]}
 */
export function houseActions(texts) {
  const out = new Set()
  for (const text of texts) {
    for (const match of text.matchAll(/(?:items\.push\(\{\s*|HouseInteractable = \{[^}]*?)type:\s*([^,]+),/g)) {
      // a choice (`fo.type === 'steel' ? 'garage_door' : 'door'`) names what it gives after the `?`
      const given = match[1].includes('?') ? match[1].slice(match[1].indexOf('?')) : match[1]
      for (const name of given.matchAll(/'(\w+)'/g)) out.add(name[1])
    }
  }
  return [...out].sort()
}

/** Every `clip` named in a JSON value. Pure. @param {unknown} value @returns {string[]} */
export function clipsOf(value) {
  /** @type {Set<string>} */
  const out = new Set()
  const walk = (/** @type {unknown} */ node) => {
    if (Array.isArray(node)) for (const item of node) walk(item)
    else if (node && typeof node === 'object') {
      for (const [key, item] of Object.entries(node)) {
        if (key === 'clip' && typeof item === 'string') out.add(item)
        else walk(item)
      }
    }
  }
  walk(value)
  return [...out].sort()
}

/**
 * The verdict against the config. `found` maps each action key (`interaction:sit`, `menu:store`, `item:open_can_eat`) to true; `has(file, symbol)` says whether
 * the code named by an `animated` entry is there.
 * @param {string[]} found
 * @param {Pick<ActionConfig, 'animated' | 'pending'>} config
 * @param {(file: string, symbol: string) => boolean} has
 */
export function checkActions(found, config, has) {
  const set = new Set(found)
  const open = found.filter((key) => !config.animated[key] && config.pending[key] === undefined)
  const missingCode = Object.entries(config.animated).filter(([key, entry]) => set.has(key) && !has(entry.file, entry.symbol)).map(([key, entry]) => ({ key, ...entry }))
  const stale = [
    ...Object.keys(config.pending).filter((key) => !set.has(key)).map((key) => ({ key, why: 'a ação não existe mais' })),
    ...Object.keys(config.pending).filter((key) => config.animated[key]).map((key) => ({ key, why: 'está também em animated' })),
    ...Object.keys(config.animated).filter((key) => !set.has(key)).map((key) => ({ key, why: 'a ação não existe mais' })),
  ]
  const pending = found.filter((key) => config.pending[key] !== undefined && !config.animated[key])
  return { open, missingCode, stale, pending, animated: found.filter((key) => config.animated[key]) }
}

/** Reads the repository: every action key, and the verdict. */
export function actionsAudit() {
  /** @type {ActionConfig} */
  const config = JSON.parse(readFileSync(join(here, 'action-animations.json'), 'utf8'))
  const read = (/** @type {string} */ path) => readFileSync(join(root, path), 'utf8')
  const json = (/** @type {string} */ path) => JSON.parse(read(path))
  const types = read(config.sources.interactions)
  const handUses = new Set(json(config.sources.handUses).map((/** @type {{ id: string }} */ use) => use.id))
  const liquidUses = new Set(json(config.sources.liquidUses).map((/** @type {{ id: string }} */ use) => use.id))
  const itemClips = [...new Set([...clipsOf(json(config.sources.kinds)), ...clipsOf(json(config.sources.useEffects))])]
  const houseFiles = config.sources.house.flatMap((/** @type {string} */ dir) => readdirSync(join(root, dir)).filter((name) => name.endsWith('.ts')).map((name) => read(join(dir, name))))
  const found = [
    ...unionActions(types, 'Action').map((id) => `interaction:${id}`),
    ...houseActions(houseFiles).map((id) => `house:${id}`),
    ...unionActions(types, 'UseSpec').map((id) => `use:${id}`),
    ...menuActions(read(config.sources.menu)).map((id) => `menu:${id}`),
    // an item use whose clip is a hand use or a liquid use has its animation by construction; the others are actions without one
    ...itemClips.filter((clip) => !handUses.has(clip) && !liquidUses.has(clip)).map((clip) => `item:${clip}`),
  ]
  const has = (/** @type {string} */ file, /** @type {string} */ symbol) => {
    try {
      return new RegExp(`\\b${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(read(file))
    } catch {
      return false
    }
  }
  return { config, itemClips, ...checkActions(found, config, has) }
}

/** Prints the report; the exit code under --check. @param {boolean} isCheck @returns {number} */
export function runActions(isCheck) {
  const result = actionsAudit()
  for (const key of result.open) console.log(`FORA  every-action-animated ${key}: ação sem animação do corpo (ponha a animação em animated de action-animations.json, CLAUDE.md §18)`)
  for (const entry of result.missingCode) console.log(`FORA  every-action-animated ${entry.key}: ${entry.symbol} não está em ${entry.file}`)
  for (const key of result.pending) console.log(`PEND  every-action-animated ${key}: ${result.config.pending[key]}`)
  for (const entry of result.stale) console.log(`VELHA every-action-animated ${entry.key}: ${entry.why}, tire da lista`)
  console.log(`every-action-animated: ${result.animated.length} ações com animação, ${result.open.length + result.missingCode.length} novas sem animação, ${result.pending.length} pendentes na lista, ${result.stale.length} entradas velhas (CLAUDE.md §18)`)
  return isCheck && result.open.length + result.missingCode.length + result.stale.length > 0 ? 1 : 0
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exit(runActions(process.argv.includes('--check')))
