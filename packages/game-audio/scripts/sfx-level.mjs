// The level of a recorded take by what the ear gets of it, not by its peak: two files at −1 dBFS can be 18 dB apart. The loudest 0.4 s of the take (all of it when shorter) is
// brought down to one level; a take under it is left as it is, since going up would pass the peak.
//   node packages/game-audio/scripts/sfx-level.mjs <folder with manifest.json>   writes the `gain` of the takes of `personagem` into a manifest that has none
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The level a voice plays at, in dBFS (RMS of its loudest window). */
export const VOICE_LEVEL_DB = -26
const WINDOW_SECONDS = 0.4
const RATE = 16000
/** The categories whose takes are levelled: what bodies say and do to each other. */
export const LEVELLED = new Set(['personagem'])

/** @param {string} file */
export function loudestDb(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 })
  const samples = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 4)))
  const size = Math.min(samples.length, Math.round(WINDOW_SECONDS * RATE))
  let sum = 0
  let top = 0
  for (let at = 0; at < samples.length; at++) {
    sum += samples[at] ** 2
    if (at >= size) sum -= samples[at - size] ** 2
    top = Math.max(top, sum)
  }
  return 10 * Math.log10(Math.max(1e-12, top / Math.max(1, size)))
}

/** The gain that brings a take down to the level. @param {string} file */
export const levelGainOf = (file) => Math.round(Math.min(1, 10 ** ((VOICE_LEVEL_DB - loudestDb(file)) / 20)) * 1000) / 1000

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2]
  if (!folder) throw new Error('sfx-level: which folder?')
  const path = join(resolve(folder), 'manifest.json')
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  for (const sound of manifest.sounds) {
    if (!LEVELLED.has(sound.category)) continue
    for (const take of sound.layers.close) take.gain = levelGainOf(join(resolve(folder), take.file))
    console.log(sound.id, sound.layers.close.map((/** @type {{ gain: number }} */ { gain }) => gain).join(' '))
  }
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`)
}
