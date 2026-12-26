// The every-action-is-animated rule (CLAUDE.md §18, specs/regras/18-toda-acao-tem-animacao.md): every action the kit declares has an animation of the body.
// It reads the actions from their sources and checks them against action-animations.json:
//   interaction  the `do` of the `Action` union of game-interactables (what an object offers: open a part, turn a device on, sit, take...)
//   use          the `do` of the `UseSpec` union of game-interactables (what an object does with the hand: put in, fill, relieve, run a program...)
//   menu         the actions of the room's menu (`listActions` of game-test-room: sit, open, grab, push, store, equip...)
//   body         the moves of the player's own body that a key starts (`BODY_MOVES` of game-characters-three: the about-face)
//   house        what the house of game-floorplan-three lets the hand work (its doors, gates, lids, curtains, drawers, switches: the `type` of each interactable it registers)
// Each is in `animated` or in `pending` (with what is missing). An `animated` entry names the code that moves the body: `symbol`, a function declared in `file` (a
// data table or a type is not code that moves anything), and `test`, a test file that calls it (it names `calls`, the symbol by default, or the host's door it is
// reached through, such as `host.gesture`).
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

/** @typedef {{ animation: string, file: string, symbol: string, test: string, calls?: string }} Animated */
/** @typedef {'missing' | 'not_code' | 'untested'} CodeProblem */
/** @typedef {{ sources: { interactions: string, handUses: string, liquidUses: string, kinds: string, useEffects: string, menu: string, house: string[], bodyMoves: string }, animated: Record<string, Animated>, pending: Record<string, string> }} ActionConfig */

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
  // a member named in the union (`| WashUseSpec`) declares its `do` in its own interface
  const named = [...body.matchAll(/\|\s*([A-Z]\w*)\s*(?=\||$)/gm)].map((match) => memberBody(text, match[1]))
  return [...new Set([body, ...named].flatMap((part) => [...part.matchAll(/\bdo:\s*'(\w+)'/g)].map((match) => match[1])))]
}

/** The body of `interface <name> { ... }` (or `type <name> = { ... }`) in `text`, empty when there is none. Pure. @param {string} text @param {string} name @returns {string} */
function memberBody(text, name) {
  const start = text.search(new RegExp(`(interface\\s+${name}\\b|type\\s+${name}\\s*=)`))
  if (start < 0) return ''
  const open = text.indexOf('{', start)
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return text.slice(open, i + 1)
  }
  return ''
}

/** The ids the room's menu lists (`add('<id>'` in `listActions`, and `control:` for what the piece does itself). Pure. @param {string} text @returns {string[]} */
export function menuActions(text) {
  const ids = [...text.matchAll(/\badd\('(\w+)'/g)].map((match) => match[1])
  if (/id:\s*`control:/.test(text)) ids.push('control')
  return [...new Set(ids)]
}

/** The moves of the body a key starts: the names of `export const BODY_MOVES = [...]`. Pure. @param {string} text @returns {string[]} */
export function bodyActions(text) {
  const list = text.match(/export const BODY_MOVES = \[([^\]]*)\]/)
  if (!list) throw new Error('actions: BODY_MOVES not found')
  return [...list[1].matchAll(/'(\w+)'/g)].map((match) => match[1])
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
 * What is wrong with the code an `animated` entry names, from the texts of its file and its test (null when one is missing): the symbol is not there, it is there
 * but is not a function (a data table, a type), or the test does not call it. Pure.
 * @param {Animated} entry
 * @param {string | null} fileText
 * @param {string | null} testText
 * @returns {CodeProblem | null}
 */
export function codeProblemOf(entry, fileText, testText) {
  const name = entry.symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (fileText === null || !new RegExp(`\\b${name}\\b`).test(fileText)) return 'missing'
  // a function, an arrow function bound to a name, or a method of the object a factory returns (`runControl(objectId, id) {`)
  const declared = new RegExp(`(?:function\\s+${name}\\b|(?:const|let)\\s+${name}\\s*(?::[^=]+)?=\\s*(?:async\\s*)?(?:\\(|function\\b|[A-Za-z_$][\\w$]*\\s*=>)|^\\s*${name}\\s*\\([^)]*\\)\\s*(?::[^{]+)?\\{)`, 'm')
  if (!declared.test(fileText)) return 'not_code'
  const calls = entry.calls ?? entry.symbol
  return testText !== null && testText.includes(calls) ? null : 'untested'
}

/**
 * The verdict against the config. `found` maps each action key (`interaction:sit`, `menu:store`, `item:open_can_eat`) to true; `problemOf(entry)` says what is wrong
 * with the code an `animated` entry names (`codeProblemOf`), null when nothing is.
 * @param {string[]} found
 * @param {Pick<ActionConfig, 'animated' | 'pending'>} config
 * @param {(entry: Animated) => CodeProblem | null} problemOf
 */
export function checkActions(found, config, problemOf) {
  const set = new Set(found)
  const open = found.filter((key) => !config.animated[key] && config.pending[key] === undefined)
  const missingCode = Object.entries(config.animated)
    .filter(([key]) => set.has(key))
    .map(([key, entry]) => ({ key, ...entry, problem: problemOf(entry) }))
    .filter((entry) => entry.problem !== null)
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
    ...bodyActions(read(config.sources.bodyMoves)).map((id) => `body:${id}`),
    // an item use whose clip is a hand use or a liquid use has its animation by construction; the others are actions without one
    ...itemClips.filter((clip) => !handUses.has(clip) && !liquidUses.has(clip)).map((clip) => `item:${clip}`),
  ]
  const textOf = (/** @type {string | undefined} */ path) => {
    if (!path) return null
    try {
      return read(path)
    } catch {
      return null
    }
  }
  const problemOf = (/** @type {Animated} */ entry) => codeProblemOf(entry, textOf(entry.file), textOf(entry.test))
  return { config, itemClips, ...checkActions(found, config, problemOf) }
}

/** Prints the report; the exit code under --check. @param {boolean} isCheck @returns {number} */
export function runActions(isCheck) {
  const result = actionsAudit()
  for (const key of result.open) console.log(`FORA  every-action-animated ${key}: ação sem animação do corpo (ponha a animação em animated de action-animations.json, CLAUDE.md §18)`)
  const why = { missing: 'não está em', not_code: 'não é uma função (tabela de dados ou tipo não move o corpo) em', untested: 'não é chamado pelo teste' }
  for (const entry of result.missingCode) console.log(`FORA  every-action-animated ${entry.key}: ${entry.symbol} ${why[entry.problem ?? 'missing']} ${entry.problem === 'untested' ? (entry.test ?? '(sem teste)') : entry.file}`)
  for (const key of result.pending) console.log(`PEND  every-action-animated ${key}: ${result.config.pending[key]}`)
  for (const entry of result.stale) console.log(`VELHA every-action-animated ${entry.key}: ${entry.why}, tire da lista`)
  console.log(`every-action-animated: ${result.animated.length} ações com animação, ${result.open.length + result.missingCode.length} novas sem animação, ${result.pending.length} pendentes na lista, ${result.stale.length} entradas velhas (CLAUDE.md §18)`)
  return isCheck && result.open.length + result.missingCode.length + result.stale.length > 0 ? 1 : 0
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exit(runActions(process.argv.includes('--check')))
