#!/usr/bin/env node
// @ts-check
// The nightly soak of the broken catalogue (no GPU, no browser): every piece of a sample of the furniture catalogue is broken part by part to the end,
// then the world runs for the given seconds; it exits 1 when anything loose still moves at the end, rose above where it was first seen, or fell
// through the floor. Out of the push's CI and the pre-push (it takes minutes); the nightly run (tools/gpu/nightly-gpu.mjs) runs it.
//   node tools/ci/soak-broken.mjs [--seconds 60] [--every 1] [--offset 0]
// --every N soaks one piece in N of the catalogue (1: all of it), from the --offset'th. Needs the packages built (`pnpm build`).
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** @param {string} name @param {string} fallback @returns {string} */
const option = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`)
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1] : fallback
}

const seconds = Number(option('seconds', '60'))
if (!Number.isFinite(seconds) || seconds <= 1) {
  console.error('usage: node tools/ci/soak-broken.mjs [--seconds <more than 1>] [--every <n>] [--offset <n>]')
  process.exit(2)
}
const cwd = fileURLToPath(new URL('../../packages/game-floorplan-three', import.meta.url))
const env = { ...process.env, SOAK_SECONDS: String(seconds), SOAK_EVERY: option('every', '1'), SOAK_OFFSET: option('offset', '0') }
const result = spawnSync('npx', ['vitest', 'run', 'tests/soak-broken.test.ts'], { cwd, env, stdio: 'inherit' })
process.exit(result.status ?? 1)
