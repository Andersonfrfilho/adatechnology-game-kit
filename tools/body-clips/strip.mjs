#!/usr/bin/env node
// A strip of stick figures of any body clip, and its numbers, in seconds and without a build or a browser (rule 21, specs/regras/21-movimento-em-tiras.md).
//   node tools/body-clips/strip.mjs --clips walk,undead_walk [--view side,front] [--cells 12] [--out /tmp/strip]
//   node tools/body-clips/strip.mjs --limp walk,run          the gaits of a living body on a leg that hurts, each side
//   node tools/body-clips/strip.mjs --undead            the dead's stances, idle and rises (made by code); a word after it: only those with it in their name
//   node tools/body-clips/strip.mjs --fear              a frightened person's movements (made by code); words after it as with --undead
//   node tools/body-clips/strip.mjs ... --before /tmp/strip.json    against another version: each run keeps its own beside its drawing (<out>.json)
//   node tools/body-clips/strip.mjs --list [text]       the ids of the clips
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    clips: { type: 'string' }, limp: { type: 'string' }, undead: { type: 'boolean' }, fear: { type: 'boolean' }, list: { type: 'boolean' }, view: { type: 'string', default: 'side,front' }, cells: { type: 'string', default: '12' },
    out: { type: 'string', default: join(tmpdir(), 'body-strip') }, stature: { type: 'string', default: '1.76' }, sex: { type: 'string', default: 'male' }, age: { type: 'string', default: '30' }, before: { type: 'string' },
  },
})
if (!values.clips && !values.limp && !values.undead && !values.fear && !values.list) {
  console.error('say what to draw: --clips <ids>, --undead, --fear or --list')
  process.exit(2)
}

// esbuild comes with tsup, which every package builds with; the packages are read from their source, never from a stale dist
const fromPackage = createRequire(join(root, 'packages/game-characters/package.json'))
const { build } = createRequire(fromPackage.resolve('tsup'))('esbuild')
const work = mkdtempSync(join(tmpdir(), 'body-strip-'))
const load = async () => {
  try {
    const outfile = join(work, 'strip.mjs')
    await build({
      entryPoints: [join(here, 'strip-entry.ts')], outfile, bundle: true, format: 'esm', platform: 'node', target: 'node22', logLevel: 'error',
      alias: { '@adatechnology/game-characters': join(root, 'packages/game-characters/src/index.ts') },
    })
    return /** @type {typeof import('./strip-entry.ts')} */ (await import(pathToFileURL(outfile).href))
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
const { bodyOf, changesOf, clipIds, keep, limbsOf, limpingClip, clipOf, undeadClips, fearClips, measure, strip } = await load()
const body = bodyOf(Number(values.stature), /** @type {'male' | 'female'} */ (values.sex), Number(values.age))
if (values.list) {
  console.log(clipIds(body).filter((id) => positionals.every((text) => id.includes(text))).join('\n'))
  process.exit(0)
}
const clips = [...(values.clips?.split(',').map((id) => clipOf(body, id)) ?? []), ...(values.limp?.split(',').flatMap((id) => /** @type {const} */ (['L', 'R']).map((side) => limpingClip(body, id, side))) ?? []), ...(values.undead ? undeadClips(body).filter(({ name }) => positionals.length === 0 || positionals.some((text) => name.includes(text))) : []), ...(values.fear ? fearClips(body).filter(({ name }) => positionals.length === 0 || positionals.some((text) => name.includes(text))) : [])]
console.table(clips.map((clip) => measure(body, clip)))
console.log('each limb against the frame before: its fastest, m/s@s; WALL where it goes through one')
console.table(clips.filter(({ seconds }) => seconds > 0).map((clip) => limbsOf(body, clip)))
const before = values.before ? JSON.parse(readFileSync(resolve(values.before), 'utf8')) : []
if (values.before) {
  const known = clips.flatMap((clip) => before.filter((/** @type {import('./strip-entry.ts').Kept} */ { name }) => name === clip.name).map((/** @type {import('./strip-entry.ts').Kept} */ was) => changesOf(body, clip, was)))
  console.log(`each limb against the version before (${values.before}): the farthest from where it was; ${known.filter((row) => row === null).length} clips the same`)
  console.table(known.filter(Boolean))
}
const out = resolve(values.out)
mkdirSync(dirname(out), { recursive: true })
writeFileSync(`${out}.svg`, strip(body, clips, /** @type {('side' | 'front' | 'quarter')[]} */ (values.view.split(',')), Number(values.cells), before))
writeFileSync(`${out}.json`, JSON.stringify(clips.map(keep)))
/** @type {[string, string[]][]} */
const converters = [['rsvg-convert', [`${out}.svg`, '-o', `${out}.png`]], ['magick', [`${out}.svg`, `${out}.png`]]]
const drew = converters.some(([command, args]) => {
  try {
    execFileSync(command, args, { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})
console.log(`${out}.${drew ? 'png' : 'svg'}`)
