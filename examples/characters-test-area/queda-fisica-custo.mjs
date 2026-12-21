// Cost of the active ragdoll of the physical-fall prototype (poc/queda-fisica), in node, no GPU: ms per fixed step and per 60 Hz frame with 1, 4, 8 and 16 bodies falling
// at once (motors on, conscious; and motors off, limp), the cost of taking a body over (the ragdoll made), memory per body and the bodies and joints of one.
// Reads the built packages (pnpm build first). The machine's load is written with every sample: a loaded machine reads slower (CLAUDE.md §15), the numbers are for the order of size.
// Run: node examples/characters-test-area/queda-fisica-custo.mjs [samples=2]  (or through queda-fisica.mjs with QUEDA_FISICA_CUSTO=1). Writes .omc/queda-fisica/custo-*.json.
import { mkdirSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'

import { createActiveFall, createClipFall, getUpStartsOf, skeleton as pure } from '../../packages/game-characters/dist/index.js'
import { KIT_WORLD } from '../../packages/game-physics/dist/index.js'
import { createJoltEngine } from '../../packages/game-physics-jolt/dist/index.js'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(here, '../../.omc/queda-fisica')
mkdirSync(out, { recursive: true })
const samples = Number(process.argv[2] ?? 2)
const STEP = KIT_WORLD.fixedStep ?? 1 / 120
const FRAME = 1 / 60
const STEPS_PER_FRAME = Math.round(FRAME / STEP)
/** Frames measured from the hit: the first 1.5 s, the fall and the landing, when every body is awake and moving. */
const FRAMES = 90
const COUNTS = [1, 4, 8, 16]

const adult = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
let t0 = performance.now()
const starts = getUpStartsOf(adult)
const startsMs = performance.now() - t0
// the same starts for a body whose clips were solved elsewhere (a worker: `groundKeysKind`) and seeded: what the page pays on the frame now
const seeded = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
for (const start of starts) pure.ground.seedGroundKeys(seeded, start.id, start.animation.keys)
t0 = performance.now()
getUpStartsOf(seeded)
const seededStartsMs = performance.now() - t0
// the fall clips of the bodies left out of the physics (solved here, as the worker would)
for (const id of pure.fallClipIdsOf('shove')) void pure.ground.groundAnimationsOf(adult).find((a) => a.id === id)?.keys
/** The page's policy after the fix: the 8 nearest bodies are dolls (light passes above 4), the rest fall by clip. */
const PHYSICS_N = 8

/** @param {number[]} values */
const stats = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return { mean: +mean.toFixed(3), p95: +(sorted[Math.floor(sorted.length * 0.95)] ?? 0).toFixed(3), max: +(sorted[sorted.length - 1] ?? 0).toFixed(3) }
}

/** The kit's ragdoll solver passes and a light set (what a body far from the camera could take). */
const SOLVERS = { kit: { velocity: 20, position: 8 }, light: { velocity: 6, position: 2 } }

/**
 * @param {number} count
 * @param {boolean} conscious
 * @param {keyof typeof SOLVERS} solver
 */
const measure = async (count, conscious, solver, policy = 'all') => {
  const engine = await createJoltEngine()
  const world = engine.createWorld(KIT_WORLD)
  world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
  const posed = pure.createPosedSkeleton(adult)
  const side = Math.ceil(Math.sqrt(count))
  const dolls = policy === 'all' ? count : Math.min(count, PHYSICS_N)
  const solverOf = policy === 'all' ? SOLVERS[solver] : dolls > 4 ? SOLVERS.light : SOLVERS.kit
  const falls = Array.from({ length: dolls }, (_, i) => createActiveFall({ world, skeleton: adult, at: [(i % side) * 3, Math.floor(i / side) * 3], starts, solverSteps: solverOf }))
  /** @type {any[]} */
  const clips = []
  for (let i = dolls; i < count; i++) {
    const plan = pure.fallOf(adult, { direction: [0, i % 2 ? 1 : -1], cause: 'shove', energy: 1 })
    if (plan) clips.push(createClipFall({ skeleton: adult, at: [(i % side) * 3, Math.floor(i / side) * 3], heading: 0, plan }))
  }
  t0 = performance.now()
  falls.forEach((fall, i) => fall.push(i % 2 ? [0, 0, 160] : [0, 0, -160], conscious))
  const takeoverMs = (performance.now() - t0) / count
  /** @type {number[]} */ const step = []
  /** @type {number[]} */ const control = []
  /** @type {number[]} */ const read = []
  for (let f = 0; f < FRAMES; f++) {
    let c = 0
    let s = 0
    for (let k = 0; k < STEPS_PER_FRAME; k++) {
      t0 = performance.now()
      for (const fall of falls) fall.beforeStep(STEP)
      for (const clip of clips) clip.beforeStep(STEP)
      c += performance.now() - t0
      t0 = performance.now()
      world.step(STEP)
      s += performance.now() - t0
    }
    t0 = performance.now()
    for (const fall of falls) fall.pose(posed)
    for (const clip of clips) clip.pose(posed)
    read.push(performance.now() - t0)
    step.push(s / STEPS_PER_FRAME)
    control.push(c)
  }
  for (const fall of falls) fall.dispose()
  world.dispose()
  const frame = step.map((s, i) => s * STEPS_PER_FRAME + (control[i] ?? 0) + (read[i] ?? 0))
  return { count, conscious, solver, policy, dolls, clips: clips.length, takeoverMs: +takeoverMs.toFixed(3), stepMs: stats(step), controlMsPerFrame: stats(control), readMsPerFrame: stats(read), frameMs: stats(frame) }
}

/** Wasm memory taken by more dolls (Jolt's own count of its heap: total minus free; the slope over two counts is the size of one) and the JS heap they keep. */
const memory = async () => {
  const engine = await createJoltEngine()
  const world = engine.createWorld({ ...KIT_WORLD, maxBodies: 65536 })
  const heap = () => engine.jolt.JoltInterface.prototype.sGetTotalMemory() - engine.jolt.JoltInterface.prototype.sGetFreeMemory()
  const posed = pure.createPosedSkeleton(adult)
  /** @type {{ dolls: number, wasmBytes: number, jsBytes: number }[]} */
  const rows = []
  const gc = /** @type {{ gc?: () => void }} */ (globalThis).gc
  gc?.()
  const wasm0 = heap()
  const js0 = process.memoryUsage().heapUsed
  /** @type {ReturnType<typeof createActiveFall>[]} */
  const falls = []
  for (const target of [250, 500, 1000]) {
    while (falls.length < target) {
      const fall = createActiveFall({ world, skeleton: adult, at: [(falls.length % 40) * 3, Math.floor(falls.length / 40) * 3], starts })
      fall.push([0, 0, 0], false)
      fall.pose(posed)
      falls.push(fall)
    }
    gc?.()
    rows.push({ dolls: target, wasmBytes: heap() - wasm0, jsBytes: process.memoryUsage().heapUsed - js0 })
  }
  const a = rows[1]
  const b = rows[2]
  const doll = falls[0]?.doll
  const perDoll = a && b ? { wasmBytes: Math.round((b.wasmBytes - a.wasmBytes) / (b.dolls - a.dolls)), jsBytes: Math.round((b.jsBytes - a.jsBytes) / (b.dolls - a.dolls)) } : null
  const parts = { rigidBodies: doll?.rigidBodies ?? 0, joints: doll?.joints3d ?? 0 }
  for (const fall of falls) fall.dispose()
  world.dispose()
  return { rows, perDoll, parts, gcExposed: Boolean(gc) }
}

const results = []
for (let s = 0; s < samples; s++) {
  for (const count of COUNTS) {
    for (const [conscious, solver, policy] of /** @type {const} */ ([[true, 'kit', 'all'], [false, 'kit', 'all'], [true, 'light', 'all'], [true, 'kit', 'nearest'], [false, 'kit', 'nearest']])) {
      const load = loadavg()[0] ?? 0
      const row = await measure(count, conscious, solver, policy)
      results.push({ sample: s, load1: +load.toFixed(2), ...row })
      console.log(`sample ${s} load ${load.toFixed(1)}  ${String(count).padStart(2)} bodies ${conscious ? 'motors' : 'limp  '} ${solver.padEnd(5)} ${policy.padEnd(7)}  step ${row.stepMs.mean.toFixed(2)} ms (p95 ${row.stepMs.p95.toFixed(2)})  frame ${row.frameMs.mean.toFixed(2)} ms (p95 ${row.frameMs.p95.toFixed(2)})  control ${row.controlMsPerFrame.mean.toFixed(2)}  read ${row.readMsPerFrame.mean.toFixed(2)}  takeover ${row.takeoverMs.toFixed(2)} ms/body`)
    }
  }
}
const mem = await memory()
console.log(`memory per doll: wasm ${mem.perDoll?.wasmBytes} B, js ${mem.perDoll?.jsBytes} B (gc ${mem.gcExposed ? 'on' : 'off: run with --expose-gc'}); ${mem.parts.rigidBodies} bodies, ${mem.parts.joints} joints; get-up starts solved in ${startsMs.toFixed(0)} ms, from seeded keys ${seededStartsMs.toFixed(1)} ms`)
const file = join(out, `custo-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
writeFileSync(file, JSON.stringify({ world: KIT_WORLD, stepsPerFrame: STEPS_PER_FRAME, frames: FRAMES, startsMs: +startsMs.toFixed(1), seededStartsMs: +seededStartsMs.toFixed(1), results, memory: mem, node: process.version }, null, 2))
console.log(file)
