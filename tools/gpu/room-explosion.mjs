// @ts-check
// The `room-explosion` scenario of tools/gpu/perf-gate.mjs (spec 008, B6): does the house explosion fit the physics budget, on this machine and on a slower one?
//   flock ~/.cache/adatechnology-game-kit/perf-measure.lock node tools/gpu/perf-gate.mjs room-explosion
// Opens the built room (examples/test-room/dist/test-room.html) in a fresh page per round, builds the same house as specs/008-motor-fisico-jolt/decision/probes/room.js, fires
// a blast (C4 at the wall), a hammer (12 blunt hits, one per frame) or a crater (the same C4 on loose ground beside the house), and times, frame by frame, only the physics of the update: the Jolt loop step (`window.__roomPhysics`),
// the kit's piece system (`pieceSys.update`: the own solver, or the glue that reads Jolt's poses and applies the kit's rules) and the renderer's wake queue (`advanceWakes`,
// the D4 policy). Rendering is not in it: the page's own frame loop is stopped, so nothing draws. Frame 0 (the one that applies the explosion, the wake frame) is reported
// apart and left out of the gate, as spec 008 section 11 words B6 ("fora do quadro de despertar"); `maxWithWake` keeps it in view.
//
// THROTTLING IS A PROXY, NOT AMD HARDWARE. `Emulation.setCPUThrottlingRate` makes the page's main thread N times slower by stealing its time. It scales the whole thread
// evenly: it does not reproduce a Ryzen's IPC, cache sizes, memory latency or wasm tier-up, so "6x" is "a CPU six times slower than this Core Ultra 9 275HX", not "an AMD
// laptop". Treat a pass at 4x as strong evidence and a fail as a real warning, but only a run on an AMD machine closes the question (memory gpu-vendor-agnostic-perf).
//
// The kinds. `blast`: C4 on the lot's flat slab at the wall (the terrain does not dig: a slab is not loose ground). `hammer`: 12 blunt hits on the wall. `crater`: the same C4,
// fired on the loose ground (soil, turf: `reposeDegrees` set, the very test the room's `cratersAt` uses) nearest to that wall spot, 0.1 m over the ground, so the terrain digs
// its bowl (`terrain.strike('explosive')`), `terrain.onDeform` wakes the region, and the engine lays the changed ground again (`pieceSys.layGroundAt` -> `groundChanged`, the
// crater's solid tiles: `layGround` and `layTile` in the stage table). The terrain bowl has the volume the charge's energy digs out of that material; the slab and house pieces
// near it take the blast as in `blast`. Frame 0 applies the blast and the dig; the re-laying of the tiles falls in the frames after it.
//
// `water`: the same C4 on the bank of a pond (the lot's own water within 6 m of the spot, else a `pond` ground zone 1.2 m wide laid 1 m east of the spot, between it and the wall,
// through `terrain.setLayout`), so wreckage and the blast's wave meet water. The room's per-piece float step (`floatPiece`, buoyancy and wave push) is a closure of the room update
// that the probe cannot wrap: it is inside the whole-update column, not inside the physics one. Its terrain lookups are timed as the stages `waterAt` and `ripple`.
// Weather: the room's `weather_area` module (attached at load) is set through its bench (`transition` instant, `state` storm or fog) and run 180 frames before the blast.
// Rain and fog cost outside physics, and the page's loop is stopped, so with weather each frame also draws once (the room's render phase minus its pacer) and a second table gives update + render.
//
// Environment (all optional):
//   ROOM_EXPLOSION_THROTTLES=1,2,4,6       the CPU slow-down levels measured
//   ROOM_EXPLOSION_GATE_THROTTLES=1        the levels that block (exit 1); the others are reported with their verdict
//   ROOM_EXPLOSION_VARIANTS=jolt-d4-worker jolt-d4-worker (the default page: Jolt, owner's D4 blast policy, the engine's ground tiles through the room's worker coordinator, `groundWorker=1` marks it paced: the gated one), jolt-d4 (the same with the ground tiles on the main thread), jolt-d4-cold (the same with the JIT warm-up off: `wakeMed` and `1st 1s` show what it saves), jolt (Jolt, no D4), own (the kit's own solver); only jolt-d4-worker is gated
//   ROOM_EXPLOSION_URL=<url>               the served page of the pole kinds (`pole-rpg`: one RPG-7 round at the pole 03 of the houses room; `pole-mg`: six 1 s PKM bursts at it, one burst per frame (the frame is the cost of a game second)), with ROOM_EXPLOSION_VARIANTS=page (the page's own defaults) and ROOM_EXPLOSION_PAGE the same file: the run reads the URL back and stops on other bytes
//   ROOM_EXPLOSION_KINDS=blast,hammer      blast, hammer and crater are the kinds; `crater` is opt-in (a third kind is a third more nightly minutes, and main has no base cell for it yet), see below
//   ROOM_EXPLOSION_ROUNDS=5      ROOM_EXPLOSION_FRAMES=660 (frames of 1/60 s after the explosion, 11 s)
//   ROOM_EXPLOSION_WEATHER=none            none, storm (60 mm/h rain, wind) and/or fog (60 m): comma list; each kind then runs once per weather as `blast+storm`. Weather or ROOM_EXPLOSION_RENDER=1 also times one render per frame
//   ROOM_EXPLOSION_P99_MS=4  ROOM_EXPLOSION_MAX_MS=5   the B6 goal (a warning, not a block)
//   ROOM_EXPLOSION_BASE=<file.json>        the base report (the nightly keeps, per metric, the best of its passing ROOM_EXPLOSION_OUT reports: room-explosion-base.mjs): the gated cells block only when worse than it (REGRESSION), and so does the explosion frame (below).
//                                          A base measured in another frame budget mode (or without `budgetMode`) is not compared: the run says so, does not block, and becomes the new base
//   ROOM_EXPLOSION_EXPLOSIVE=c4            the explosive the blast, crater and water kinds detonate (`hammer` ignores it; an id of the arsenal, packages/game-weapons/src/data/explosives.json; an unknown id, or one that does not blast the house (no energy, smoke, cone), stops the run). Only c4 and m67
//                                          (GATED_EXPLOSIVES) are compared with a base of the same explosive: any other is for reading the typical case, prints SEM COMPARAÇÃO NESTA RODADA, never blocks, and is never saved as the base
//   ROOM_EXPLOSION_OUT=<file.json>         the full report
//   ROOM_EXPLOSION_PAGE=<test-room.html>   a saved page to open instead of the one this run builds (the run rebuilds examples/test-room/dist/test-room.html before opening it, so a page copied over it is lost)
//   ROOM_EXPLOSION_OTHER_PAGE=<file.html>  the other build of a before/after pair: the run stops when both pages are the same bytes. The report carries `pageSha256`
//   ROOM_EXPLOSION_STAGE_VARIANT=          the variant of the stage pass (default jolt-d4-worker when measured, else the first engine variant): jolt-d4-worker times the ground worker's stages
//   ROOM_EXPLOSION_PACE=                   frames paced at 1/60 s of wall time (the worker's answers are delivered between frames, as under requestAnimationFrame): on by default for
//                                          the variants with `groundWorker=1` (back to back, a worker could never answer and every tile would be made on the main thread), `1` for all, `0` for none
//
//   ROOM_EXPLOSION_BUDGET=deadline         deadline (default since spec 017: the mode the page's loop runs in, the queues get what is left of the frame) or quota (the old default: in quota the deadline queues get
//                                          8 ms in every frame, even one that already overran, so the f0 reads more than in the game). In deadline the frame starts at the `performance.now()` taken before the strike's action
//   ROOM_EXPLOSION_FRAME_SERIES=0         N > 0 writes the first N frames of every stage round (`frameSeries`) to the report, as they are; it measures nothing more
//   ROOM_EXPLOSION_F0_CLOCK=               late: the frame clock of frame 0 opens after the explosion call, as in the T0.2 ruler (default: before it)
//   ROOM_EXPLOSION_FRAME_PARTS=            1: the stage pass also times the rest of the frame (below); off by default, so the stage table stays comparable with older runs. It also arms the explosion-frame gate (below);
//                                          the nightly run sets it. Cost: the stage pass draws and waits for the GPU once per frame, about 5 s per page at 1x and 20 s at 4x (660 frames), a few minutes in all
//
// The explosion frame (spec 017, tools/gpu/room-explosion-frame.mjs). With FRAME_PARTS=1 the report carries `frameMetrics`, per variant, throttle and kind: `f0Ms` (mean of the 3 worst frame-0 times of update + renderCpu) and
// `afterMs` (mean of the worst of the 7 frames after the strike; with the world held, of every held frame, the frame it resumes in and the 7 after: a stage frame with `held: true`
// is one where the scheduler held the fixed steps, and `afterLastFrame` names the last frame read). At the blocking level (gated throttles, default variant) either one worse than the base by over 15% AND over 3 ms blocks, in the same mode only.
//
// With ROOM_EXPLOSION_FRAME_PARTS=1 the stage pass also draws each frame once (outside the update) and prints a second table, the same worst frames split by the rest of the frame (FRAME_LABELS): the update's
// modules timed exclusive of their callees with the physics subtracted (`rest` is what no label covers: the room's own closures), then the render call's CPU time, the wait for the
// GPU (`gl.finish`), the GPU time of the draw (EXT_disjoint_timer_query_webgl2, `n/a` without it), the draw calls and triangles of that render, and the live counts.
//
// Frame 0 whole (spec 010 T0.4). The frame clock of frame 0 opens BEFORE the explosion call (`room.blastAt`, or the first `room.world.hit` of a hammer), so the synchronous `world.explode`/`hit`
// (and its `solveStructure` calls) are inside the update of that frame, as they are in the game. The T0.2 ruler opened it after: `ROOM_EXPLOSION_F0_CLOCK=late` restores that, and with either clock
// the stage frames carry `actionMs` (the wall time of the explosion call), so the old column is `updateMs - actionMs`. The physics column and the percentiles (frame 0 apart) do not change.
// The `rest` of the frame has owners: the labels `action` (the explosion call without `explode`), `explode` (`world.explode`/`world.hit`, solveStructure inside), `vfxPresent`, and one label per scheduler
// system, its own time without the labels called under it: `sysInput`, `sysSimulate` (`room.simulate`: the room's closures before the modules), `sysSimulateEnd` (`room.simulate-end`: tracers and the
// end-of-frame `flush()` with the narrator and the event handlers), `sysPresent` (`room.present`: the DOM log and the HUD), `sysLights`, `sysOther` (any other system, the modules' dispatcher).
// They come from `scheduler.systemProbe` (game-runtime), a hook that times nothing unless this tool sets it. `queues` is the frame budget's deferred queues that no label above covers (the
// destruction events and the audio voices have theirs): the change of each queue's `spentMs` in `room.frameStats().budget`, per queue in the `queues` of a stage frame.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus, loadavg } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { assertGpuIsHardware, driverVerdictOf, gpuMismatchReasons, readDriverHealth, readGpuIdentity } from './gpu-info.mjs'
import { savedPagesOf } from './room-explosion-base.mjs'
import { assertStampIsHead, pageHashOf, parsePageStamp } from './page-stamp.mjs'
import { assertDistsAreFresh } from './stale-dist.mjs'
import { DEFAULT_EXPLOSIVE, GATED_EXPLOSIVES, frameGate, frameKey, frameMetricsOf, isBaseComparable, isGatedExplosive } from './room-explosion-frame.mjs'

const FRAME_SECONDS = 1 / 60
const QUIET_LOAD = 4
/** The stages of the worst-frames table (ROOM_EXPLOSION_STAGE_*): each is the time spent in the method itself, without the stages it calls (`other` is the rest of the update). */
export const STAGE_LABELS = ['splitLoose', 'adoptSplit', 'fitBoxes', 'rebuildHost', 'groundBody', 'pieceBodies', 'layGround', 'layTile', 'groundAsk', 'groundApply', 'groundFallback', 'groundShape', 'groundRelease', 'waterAt', 'ripple', 'joltStep', 'bridgeReads', 'readBack']
/**
 * The non-physics stages of the second worst-frames table, exclusive of callees (the physics roots subtracted): the kit world, the fluids, the fuse clock, the destruction
 * renderer's own work (events applied under its budget, fragments, settled batches, transform sync, part effects such as fire and leaks, the rest of its update), the effects
 * (particle simulation, then the layers and marks synced from it), the terrain mesh (rebuilt after a crater), water, footprints, the fluid view, the film, the audio voices,
 * the modules' frame callbacks, the lights, three's matrix updates (outermost call), and the physics table's stages called outside the physics (`stagesOut`: a blast's lay, waterAt).
 */
export const FRAME_LABELS = ['world', 'fluids', 'explosives', 'destrEvents', 'fragments', 'settled', 'syncXform', 'partFx', 'destrOwn', 'vfxSim', 'vfxLayers', 'terrainMesh', 'water', 'footprints', 'fluidView', 'film', 'audio', 'modules', 'lights', 'matrices', 'stagesOut', 'action', 'explode', 'vfxPresent', 'sysInput', 'sysSimulate', 'sysSimulateEnd', 'sysPresent', 'sysLights', 'sysOther', 'queues']
/** The scheduler systems of the room that get a label of their own; any other system id reads `sysOther`. */
/** The deferred queues whose time a frame label already holds (`destrEvents`, `audio`): `queues` leaves them out. */
export const LABELLED_QUEUES = ['destruction.events', 'audio.voices']
export const SYSTEM_LABELS = /** @type {const} */ ({ 'room.input': 'sysInput', 'room.simulate': 'sysSimulate', 'room.simulate-end': 'sysSimulateEnd', 'room.present': 'sysPresent', 'room.lights': 'sysLights' })
/** @param {string} id the scheduler system id @returns {string} its frame label */
export const systemLabelOf = (id) => (/** @type {Record<string, string>} */ (SYSTEM_LABELS))[id] ?? 'sysOther'
/** Whether frame 0's clock opens after the explosion call (`late`, the T0.2 ruler) instead of before it (the default). @param {string | undefined} text */
export const isF0Late = (text) => text === 'late'
/**
 * The page a run opens, by its bytes. A before × after pair names the other build too: the same bytes on both sides would compare a build with itself.
 * @param {{ page: string, otherPage?: string | undefined }} files
 * @returns {{ pageSha256: string }}
 */
export const pagePairOf = ({ page, otherPage }) => {
  if (!existsSync(page)) throw new Error(`room-explosion: the page does not exist: ${page}`)
  const pageSha256 = sha256Of(page)
  if (otherPage === undefined) return { pageSha256 }
  if (!existsSync(otherPage)) throw new Error(`room-explosion: ROOM_EXPLOSION_OTHER_PAGE does not exist: ${otherPage}`)
  if (sha256Of(otherPage) === pageSha256) throw new Error(`room-explosion: the page and ROOM_EXPLOSION_OTHER_PAGE are the same bytes (sha256 ${pageSha256.slice(0, 12)}): this pair would compare a build with itself`)
  return { pageSha256 }
}

/**
 * Why this run may not write ROOM_EXPLOSION_OUT over the base file, or undefined when it may.
 * @param {{ explosive: string, savedPage: string | undefined, reportOut: string | undefined, baseFile: string | undefined }} run
 * @returns {string | undefined}
 */
export const baseOverwriteError = ({ explosive, savedPage, reportOut, baseFile }) => {
  if (!reportOut || !baseFile || resolve(reportOut) !== resolve(baseFile)) return undefined
  if (!isGatedExplosive(explosive)) return `room-explosion: ROOM_EXPLOSION_OUT is the base file (${baseFile}): a run with ${explosive} would overwrite a base (only ${GATED_EXPLOSIVES.join(' and ')} have one)`
  if (savedPage !== undefined) return `room-explosion: ROOM_EXPLOSION_OUT is the base file (${baseFile}): a run with a saved page (ROOM_EXPLOSION_PAGE) would overwrite the base with another build's numbers`
  return undefined
}

/**
 * Which page file a run opens and whether it builds that page first (only the worktree's own page is rebuilt, never a saved one).
 * @param {{ savedPage: string | undefined, root: string }} run
 * @returns {{ pageFile: string, shouldBuild: boolean }}
 */
export const pageSelectionOf = ({ savedPage, root }) =>
  savedPage === undefined
    ? { pageFile: resolve(join(root, 'examples/test-room/dist/test-room.html')), shouldBuild: true }
    : { pageFile: resolve(savedPage), shouldBuild: false }

/** The build stamp of a page file, or null when it has none. @param {string} file */
const pageBuildOf = (file) => parsePageStamp(readFileSync(file, 'utf8'))

/** The page's sha256 without its build stamp (the stamp changes on every build). @param {string} file */
const sha256Of = (file) => pageHashOf(readFileSync(file, 'utf8'))

/** The frame budget's mode the ruler runs `room.update` in: `deadline` (the page's mode) unless `quota` is asked for. @param {string | undefined} text @returns {'quota' | 'deadline'} */
export const budgetModeOf = (text) => (text === 'quota' ? 'quota' : 'deadline')
/** The explosive the blast and crater kinds detonate: `c4` unless the variable names another. @param {string | undefined} text */
export const explosiveOf = (text) => (text === undefined || text === '' ? DEFAULT_EXPLOSIVE : text)
/** Whether an explosive's blast reaches the house through `blastAt`: the room (explosives.ts, `detonate`) applies `world.explode` at the point only with energy, no smoke and no cone (a claymore blasts the objects in front of it). @param {{ energy: number, smoke?: unknown, cone?: unknown }} def */
export const isBlastingExplosive = (def) => def.energy > 0 && !def.smoke && !def.cone

/**
 * What the run does with its saved base: whether it is comparable (same mode and explosive, a c4 run) and the explosion-frame verdict; the explosive must reach both.
 * @param {{ measure: ReturnType<typeof frameMetricsOf>, savedBase: import('./room-explosion-frame.mjs').SavedReport | undefined, mode: string, explosive: string, gated: Set<number>, gpu?: { renderer?: string, driver?: { module?: string | null } } }} params
 */
export const explosionGateOf = ({ measure, savedBase, mode, explosive, gated, gpu }) => {
  const isBaseInMode = isBaseComparable(savedBase, mode, explosive)
  const gpuReason = (isBaseInMode ? gpuMismatchReasons(savedBase?.machine?.gpu, gpu) : []).join('; ') || undefined
  const frameVerdict = frameGate({ measure, base: gpuReason ? undefined : savedBase, mode, variant: DEFAULT_VARIANT, gated, explosive })
  const verdict = gpuReason && frameVerdict.status === 'no-base' ? { ...frameVerdict, status: /** @type {const} */ ('other-gpu'), reason: gpuReason } : frameVerdict
  return { isBaseInMode: isBaseInMode && !gpuReason, gpuReason, frameVerdict: verdict }
}
/** The render columns appended to every frame row: render call CPU ms, GPU wait ms, GPU ms (-1: no timer), draw calls, triangles, live particles, fragments, pieces. */
export const FRAME_EXTRAS = ['renderCpu', 'gpuWait', 'gpu', 'calls', 'triangles', 'particles', 'frags', 'pieces']
// the room's ground tiles go through its worker coordinator by default (2026-11-18): the other jolt-d4 variants keep them on the main thread
// (`groundWorker=0`, unpaced back to back a worker never answers in time), `jolt-d4-worker` is the default page, paced: it is the default and the gated variant, so the gate measures the page
export const DEFAULT_VARIANT = 'jolt-d4-worker'
export const VARIANTS = /** @type {const} */ ({ 'jolt-d4': '&solver=jolt&blastDebris=1&groundWorker=0', 'jolt-d4-cold': '&solver=jolt&blastDebris=1&warmup=0&groundWorker=0', 'jolt-d4-worker': '&solver=jolt&blastDebris=1&groundWorker=1', jolt: '&solver=jolt', page: '', 'page-tw0': '&tubeWorker=0' })
export const PROXY_NOTE = 'CPU throttling (CDP Emulation.setCPUThrottlingRate) is a proxy for a weaker or AMD machine, not real AMD hardware: it slows the main thread evenly and reproduces no AMD IPC, cache or memory behaviour.'

/** The kinds of explosion one round fires. */
export const ROOM_EXPLOSION_KINDS = /** @type {const} */ (['blast', 'hammer', 'crater', 'water', 'pole-rpg', 'pole-mg'])
/** The weather the room can be in while a kind fires (ROOM_EXPLOSION_WEATHER): the `weather_area` module's `storm` (60 mm/h rain, wind) and `fog` (60 m) states. */
export const WEATHERS = /** @type {const} */ (['none', 'storm', 'fog'])

/**
 * @typedef {{ frames: number, p50: number, p99: number, max: number, over4: number, over5: number, wakeFrame: number, firstSecond: number, maxWithWake: number, loopMs: number, pieceMs: number, wakeMs: number, updateMs: number, renderMs: number, framep50: number, framep99: number, framemax: number, load: number }} Round
 * @typedef {{ variant: string, throttle: number, kind: string, rounds: Round[], p50: number, p99: number, max: number, over4: number, over5: number, wakeFrame: number, wakeMedian: number, firstSecond: number, framep50: number, framep99: number, framemax: number }} Cell
 * @typedef {{ variant: string, throttle: number, kind: string, round: number, frame: number, updateMs: number, physicsMs: number, stages: Record<string, number>, parts?: Record<string, number>, extras?: Record<string, number>, modules?: Record<string, number>, actionMs?: number, held?: boolean, budget?: { mode: string, allowanceMs: number, mustDrainSpentMs: number }, queues?: Record<string, number> }} StageFrame
 */

/**
 * Runs inside the page. Stage `prepare` builds the house and settles it (at full speed: the build is not the measurement); stage `run` fires the explosion and times the physics of each frame.
 * @param {{ stage: 'prepare', weather: string, kind?: string } | { stage: 'run', kind: string, frames: number, frameSeconds: number, stageLabels?: string[], frameLabels?: string[], isRendered?: boolean, paceMs?: number, isF0Late?: boolean, budgetMode?: 'quota' | 'deadline', explosive?: string, systemLabels?: Record<string, string>, labelledQueues?: string[] }} job
 * @returns {Promise<number[][] | undefined>} per frame: [physics ms, loop step, piece update, wake queue, whole update, render, ...one column per `stageLabels`, ...per `frameLabels` and then FRAME_EXTRAS (only with `frameLabels`)]
 */
export async function inPage(job) {
  /** @typedef {{ objectId: string }} Piece */
  /** @typedef {{ openArea(id: string): void, bench(id: string): { set(key: string, value: unknown): void, act(name: string): void }, camera: { position: object }, world: { serialize(): { objects: { id: string, state: { position: number[] } }[] }, hit(id: string, hit: Record<string, unknown>): void }, renderer: { pieces(): Piece[], pieceSys: { update(dt: number): void, list?: unknown[] }, advanceWakes?: (dt: number) => void, fragments?: { count: number } }, fluids?: object, fluidRenderer?: object, film?: object, lights?: object, audio?: { deferredQueue?: () => object } | null, vfx?: { stats?: () => { puffs: number, sparks: number, glows: number, chunks: number } }, effects?: object, frameParts?: { scheduler?: { systemProbe: { enter(id: string): void, leave(id: string): void } | undefined }, terrainView: object, water: object, waterView: object, explosives: object, footprints: object, moduleFrames: Map<string, { update(dt: number): void }> }, blastAt(explosive: string, point: number[]): boolean, setTool(id: string): void, waitUntilReady(maxSeconds?: number): number, look(position: number[], target: number[]): void, use(seconds: number): unknown, terrain: { bounds: number[], columnAt(x: number, z: number): { material: string }, material(id: string): { reposeDegrees?: number }, heightAt(x: number, z: number): number, waterAt(x: number, z: number): object | null, layout(): { zones?: object[] }, setLayout(layout: object): void }, webgl: { render(scene: object, camera: object): void, getContext(): WebGL2RenderingContext, info?: { render?: { calls: number, triangles: number }, reset?: () => void } }, scene: object, applyCamera?: () => () => void, frameStats?: () => { heldSeconds?: number, budget: { mode: string, allowanceMs: number, mustDrainSpentMs: number, queues: { id: string, spentMs: number }[] } }, update(dt: number, options?: { frameStartMs?: number }): void }} Room */
  const host = /** @type {{ __testRoom: Room, __roomPhysics?: { step(dt: number): void }, __roomExplosion?: { spot: number[] } }} */ (/** @type {unknown} */ (window))
  const room = host.__testRoom
  // inside the function: it is sent to the page as source, and a constant of the module is not there
  /** The pole the pole kinds shoot (spec 031), and the points of the PKM bursts: metres from the pole's foot (x, height, z). */
  const POLE_ID = 'net:pole:main_street:03'
  const PKM_AIMS = [[-0.1, 1.0, 0.1], [0.1, 1.4, 0.1], [-0.1, 0.6, 0.1], [0.12, 1.8, 0.1], [-0.12, 1.2, 0.1], [0, 0.8, 0.1]]
  const wait = (/** @type {number} */ ms) => new Promise((done) => setTimeout(done, ms))
  if (job.stage === 'prepare' && job.kind?.startsWith('pole-')) {
    // the houses room opens its area by itself (`sala-casas.html`): wait for the pole, stop the page's loop, take the tool and let the draw time pass
    for (let tries = 0; tries < 600 && !room.world.serialize().objects.some((object) => object.id === POLE_ID); tries++) await wait(500)
    const pole = room.world.serialize().objects.find((object) => object.id === POLE_ID)
    if (!pole) throw new Error(`room-explosion: ${POLE_ID} is not in the world: is the page the houses room (street=1)?`)
    await wait(8000)
    window.requestAnimationFrame = () => 0
    await wait(300)
    const [x = 0, , z = 0] = pole.state.position
    host.__roomExplosion = { spot: [x, 0, z] }
    room.setTool(job.kind === 'pole-rpg' ? 'rpg_7' : 'pkm')
    room.waitUntilReady(5)
    return undefined
  }
  if (job.stage === 'prepare') {
    room.openArea('floorplan_area')
    const bench = room.bench('floorplan_area')
    bench.set('package', 'residential')
    bench.set('template', 'single_storey_a')
    bench.set('seed', 1)
    bench.act('build')
    await wait(8000)
    // the page's own loop would call update again between ours: stopped, the probe is the only caller
    window.requestAnimationFrame = () => 0
    await wait(300)
    const house = room.world.serialize().objects.find((object) => object.id === 'house3d:1')
    if (!house) throw new Error('room-explosion: house3d:1 is not in the world after the build')
    const [x = 0, , z = 0] = house.state.position
    host.__roomExplosion = { spot: [x - 2.5, 0.6, z] }
    if (job.weather !== 'none') {
      // the weather module is attached at load: its bench takes the state at once, and its frame callback runs inside room.update
      const weather = room.bench('weather_area')
      weather.set('transition', 'instant')
      weather.set('state', job.weather === 'storm' ? 'storm' : 'fog')
      for (let frame = 0; frame < 180; frame++) room.update(1 / 60)
    }
    return undefined
  }
  const spot = host.__roomExplosion?.spot
  if (!spot) throw new Error('room-explosion: run before prepare')
  /** The nearest point to the blast spot where the ground is loose over a metre around it, at the height of the ground: where a crater can open. */
  const craterSpot = () => {
    const [minX = 0, minZ = 0, maxX = 0, maxZ = 0] = room.terrain.bounds
    const isLoose = (/** @type {number} */ x, /** @type {number} */ z) => x > minX && x < maxX && z > minZ && z < maxZ && room.terrain.material(room.terrain.columnAt(x, z).material).reposeDegrees !== undefined
    const roomy = (/** @type {number} */ x, /** @type {number} */ z) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx = 0, dz = 0]) => isLoose(x + dx, z + dz))
    /** @type {{ point: number[], distance: number } | undefined} */
    let best
    for (let dx = -16; dx <= 16; dx += 0.5) for (let dz = -16; dz <= 16; dz += 0.5) {
      const x = (spot[0] ?? 0) + dx, z = (spot[2] ?? 0) + dz
      const distance = Math.hypot(dx, dz)
      if ((!best || distance < best.distance) && roomy(x, z)) best = { point: [x, room.terrain.heightAt(x, z) + 0.1, z], distance }
    }
    if (!best) throw new Error('room-explosion: no loose ground within 16 m of the blast spot, so no crater can open')
    return best.point
  }
  const [kindName = 'blast'] = job.kind.split('+')
  /** The charge on the dry bank of water: where the lot already has water within 6 m of the blast spot, else a pond (the `pond` ground, 1.4 m deep) laid 1 m east of the spot, between the charge and the wall. */
  const waterSpot = () => {
    const [x = 0, , z = 0] = spot
    let hasWater = false
    for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) hasWater ||= room.terrain.waterAt(x + dx, z + dz) !== null
    if (!hasWater) {
      const layout = room.terrain.layout()
      room.terrain.setLayout({ ...layout, zones: [...(layout.zones ?? []), { rect: [x + 1, z - 3.5, x + 2.2, z + 3.5], surface: 'pond' }] })
      for (let frame = 0; frame < 60; frame++) room.update(job.frameSeconds)
    }
    return [x, room.terrain.heightAt(x, z) + 0.1, z]
  }
  const chargeAt = kindName === 'crater' ? craterSpot() : kindName === 'water' ? waterSpot() : spot
  const acc = { loop: 0, piece: 0, wake: 0 }
  /** @param {'loop' | 'piece' | 'wake'} key @param {object} owner @param {string} name */
  const timed = (key, owner, name) => {
    const target = /** @type {Record<string, (...args: number[]) => void>} */ (owner)
    const original = target[name]
    if (typeof original !== 'function') return
    target[name] = (...args) => {
      const started = performance.now()
      original.apply(owner, args)
      acc[key] += performance.now() - started
    }
  }
  // the room steps by `stepFixed` on its fixed tick (spec 010 fase 3) and by `step` otherwise; `step` calls its own `stepFixed` closure, so the two never count twice
  if (host.__roomPhysics) for (const name of ['step', 'stepFixed']) timed('loop', host.__roomPhysics, name)
  timed('piece', room.renderer.pieceSys, 'update')
  timed('wake', room.renderer, 'advanceWakes')
  // stage timing (a separate pass: a timer around a call made hundreds of times per frame is not free): exclusive times, a stage's callees subtracted
  const labels = job.stageLabels ?? []
  const frameLabels = job.frameLabels ?? []
  const physicsStages = new Set(labels)
  /** @type {Record<string, number>} */
  const stageMs = {}
  /** @type {{ child: number, isPhysicsStage: boolean }[]} */
  const open = []
  // off while the frame draws: the render is timed whole, apart from the update
  let isTiming = true
  let physicsDepth = 0
  /** @type {Set<string>} */
  const inside = new Set()
  /** @type {string[]} */
  const moduleIds = []
  ;/** @type {{ __roomExplosionModules?: string[] }} */ (/** @type {unknown} */ (window)).__roomExplosionModules = moduleIds
  /**
   * `physics`: a root of the physics column (timed so its parents subtract it, and a physics stage under it is not `stagesOut`); `outermost`: only the outer call of a recursive method.
   * @param {string} label @param {object | undefined | null} owner @param {string} name @param {'' | 'physics' | 'outermost'} [mode]
   */
  const stage = (label, owner, name, mode = '') => {
    const target = /** @type {Record<string, (...args: unknown[]) => unknown> | undefined} */ (owner ?? undefined)
    const original = target?.[name]
    if (!target || typeof original !== 'function') return
    target[name] = function (...args) {
      const isPhysicsStage = physicsStages.has(label)
      // a frame part inside a physics stage is left in that stage's own time, never taken out of it
      const isUnderPhysicsStage = !isPhysicsStage && mode !== 'physics' && open[open.length - 1]?.isPhysicsStage === true
      if (!isTiming || isUnderPhysicsStage || (mode === 'outermost' && inside.has(label))) return original.apply(this, args)
      if (mode === 'outermost') inside.add(label)
      if (mode === 'physics') physicsDepth++
      const entry = { child: 0, isPhysicsStage }
      open.push(entry)
      const started = performance.now()
      try {
        return original.apply(this, args)
      } finally {
        const spent = performance.now() - started
        open.pop()
        if (mode === 'physics') physicsDepth--
        if (mode === 'outermost') inside.delete(label)
        stageMs[label] = (stageMs[label] ?? 0) + spent - entry.child
        if (physicsDepth === 0 && mode !== 'physics' && isPhysicsStage) stageMs.stagesOut = (stageMs.stagesOut ?? 0) + spent - entry.child
        const parent = open[open.length - 1]
        if (parent) parent.child += spent
      }
    }
  }
  if (labels.length > 0) {
    const renderer = /** @type {Record<string, object | undefined>} */ (/** @type {unknown} */ (room.renderer))
    const glue = /** @type {{ engine?: object }} */ (room.renderer.pieceSys).engine
    const world = /** @type {{ world?: object } | undefined} */ (glue)?.world
    stage('splitLoose', renderer, 'splitLoose')
    stage('adoptSplit', renderer, 'adoptSplit')
    stage('fitBoxes', renderer, 'partBoxesOf')
    stage('rebuildHost', renderer.visuals, 'rebuildHost')
    // one body at a time: in the room only the ground tiles under the pieces call it (height field or slab, step boxes, the solid net under the field); never a piece
    stage('groundBody', world, 'createBody')
    // a batch: the new pieces of a frame (`EnginePieces.makeBodies`), and the house's fixed colliders when they are laid again
    stage('pieceBodies', world, 'createBodies')
    stage('layGround', glue, 'layGround')
    stage('layTile', glue, 'layTile')
    // the ground worker (`?groundWorker=1`): the samples and band read at the ask, the due tiles applied (their new bodies are groundBody, their fields groundShape), the tile made here when
    // the worker had not answered by its update, and the held pieces let go
    const schedule = /** @type {{ schedule?: object | null } | undefined} */ (glue)?.schedule ?? undefined
    stage('groundAsk', glue, 'askTile')
    stage('groundApply', glue, 'applyDueGround')
    stage('groundFallback', schedule, 'computeHere')
    // the tile's own ground body brought up to date (a field written in place or a new shape; a new body is groundBody), not a piece's shape
    stage('groundShape', glue, 'updateGround')
    stage('groundShape', glue, 'replaceGround')
    stage('groundRelease', glue, 'hold')
    stage('waterAt', room.terrain, 'waterAt')
    stage('ripple', room.terrain, 'ripple')
    stage('joltStep', world, 'stepFixed')
    stage('bridgeReads', world, 'readPose')
    stage('bridgeReads', world, 'readVelocity')
    stage('readBack', glue, 'readBack')
  }
  if (frameLabels.length > 0) {
    // the physics column's roots, so the modules that call them (the destruction renderer's update) read without them
    stage('physicsRoot', host.__roomPhysics, 'step', 'physics')
    stage('physicsRoot', host.__roomPhysics, 'stepFixed', 'physics')
    stage('physicsRoot', room.renderer.pieceSys, 'update', 'physics')
    stage('physicsRoot', room.renderer, 'advanceWakes', 'physics')
    const destruction = /** @type {Record<string, object | undefined>} */ (/** @type {unknown} */ (room.renderer))
    const parts = room.frameParts
    stage('world', room.world, 'update')
    stage('fluids', room.fluids, 'update')
    stage('explosives', parts?.explosives, 'update')
    stage('destrEvents', destruction, 'runBudgeted')
    // since the structural events are applied in the fixed tick (spec 017 T2.2), most of an explosion's events run here, not in the frame queue
    stage('destrEvents', destruction, 'applyStructuralEvents')
    stage('fragments', destruction.fragments, 'update')
    stage('settled', destruction.settledBatches, 'update')
    stage('syncXform', destruction, 'syncTransforms')
    for (const name of ['checkBroken', 'updateFading', 'updateActive', 'updateLeaks', 'updateTrickles']) stage('partFx', destruction, name)
    stage('partFx', destruction.settlement, 'update')
    stage('partFx', destruction.ground, 'update')
    stage('destrOwn', destruction, 'update')
    stage('vfxSim', room.vfx, 'update')
    stage('vfxPresent', room.vfx, 'present')
    stage('explode', room.world, 'explode')
    stage('explode', room.world, 'hit')
    stage('vfxLayers', room.effects, 'update')
    stage('vfxLayers', room.effects, 'present')
    stage('terrainMesh', parts?.terrainView, 'sync')
    stage('water', parts?.water, 'update')
    stage('water', parts?.waterView, 'sync')
    stage('footprints', parts?.footprints, 'update')
    stage('fluidView', room.fluidRenderer, 'update')
    stage('film', room.film, 'update')
    stage('audio', room.audio?.deferredQueue?.(), 'run')
    // one label per module, so a worst frame names the module (`modules` is their sum)
    for (const [id, entry] of parts?.moduleFrames ?? []) {
      moduleIds.push(id)
      stage(`module:${id}`, entry, 'update')
    }
    stage('lights', room.lights, 'present')
    // three's Object3D, up the scene's prototype chain: matrices are updated over the tree, so only the outer call is timed
    /** @type {object | null} */
    let object3d = room.scene
    while (object3d && !Object.prototype.hasOwnProperty.call(object3d, 'updateMatrixWorld')) object3d = Object.getPrototypeOf(object3d)
    stage('matrices', object3d, 'updateMatrixWorld', 'outermost')
    stage('matrices', object3d, 'updateWorldMatrix', 'outermost')
    // every scheduler system, its own time (the labels called under it subtracted): what the room's closures spend that no label above names
    /** @type {({ entry: { child: number, isPhysicsStage: boolean }, started: number } | undefined)[]} */
    const systemOpen = []
    if (parts?.scheduler) parts.scheduler.systemProbe = {
      enter() {
        if (!isTiming) return void systemOpen.push(undefined)
        const entry = { child: 0, isPhysicsStage: false }
        open.push(entry)
        systemOpen.push({ entry, started: performance.now() })
      },
      leave(/** @type {string} */ id) {
        const item = systemOpen.pop()
        if (!item) return
        const spent = performance.now() - item.started
        open.pop()
        const label = job.systemLabels?.[id] ?? 'sysOther'
        stageMs[label] = (stageMs[label] ?? 0) + spent - item.entry.child
        const parent = open[open.length - 1]
        if (parent) parent.child += spent
      },
    }
  }
  const context = room.webgl.getContext()
  const timer = job.isRendered && frameLabels.length > 0 ? context.getExtension('EXT_disjoint_timer_query_webgl2') : null
  /** @type {{ query: WebGLQuery, row: number[] }[]} */
  let queries = []
  const gpuColumn = 6 + labels.length + frameLabels.length + 2
  // a query's answer comes after the page went back to its event loop; a disjoint GPU (clock change) throws the waiting ones away
  const readQueries = () => {
    if (!timer) return
    const isDisjoint = Boolean(context.getParameter(timer.GPU_DISJOINT_EXT))
    queries = queries.filter(({ query, row }) => {
      if (!isDisjoint && !context.getQueryParameter(query, context.QUERY_RESULT_AVAILABLE)) return true
      if (!isDisjoint) row[gpuColumn] = Number(context.getQueryParameter(query, context.QUERY_RESULT)) / 1e6
      context.deleteQuery(query)
      return false
    })
  }
  /** @returns {number[]} */
  /** The wall time of the explosion call of each frame that fires one (frame index = array index), for the T0.2 comparison. */
  /** @type {number[]} */
  const actionMs = []
  /** @type {{ mode: string, allowanceMs: number, mustDrainSpentMs: number }[]} */
  const budgetFrames = []
  const actionHost = /** @type {{ __roomExplosionActions?: number[] }} */ (/** @type {unknown} */ (window))
  actionHost.__roomExplosionActions = actionMs
  ;/** @type {{ __roomExplosionBudgets?: unknown }} */ (/** @type {unknown} */ (window)).__roomExplosionBudgets = budgetFrames
  /** Per frame, whether the scheduler held fixed steps in it (`heldSeconds` grew: a blast spread over frames, spec 018 D2), so `afterMs` reaches the frame the world resumes in. @type {boolean[]} */
  const heldFrames = []
  ;/** @type {{ __roomExplosionHeld?: boolean[] }} */ (/** @type {unknown} */ (window)).__roomExplosionHeld = heldFrames
  /** The explosion call, timed as the `action` label: its own time, `explode` and the labels under it subtracted. @param {() => void} fire */
  const timedAction = (fire) => {
    const entry = { child: 0, isPhysicsStage: false }
    open.push(entry)
    const started = performance.now()
    try {
      fire()
    } finally {
      const spent = performance.now() - started
      open.pop()
      stageMs.action = (stageMs.action ?? 0) + spent - entry.child
      actionMs.push(spent)
    }
  }
  // the frame budget's queues: the time each spent in a frame is the change of its running `spentMs`
  const queueIds = (room.frameStats?.().budget.queues ?? []).map((queue) => queue.id)
  ;/** @type {{ __roomExplosionQueues?: string[] }} */ (/** @type {unknown} */ (window)).__roomExplosionQueues = queueIds
  const queueSpent = () => {
    const spent = new Map((room.frameStats?.().budget.queues ?? []).map((queue) => [queue.id, queue.spentMs]))
    return queueIds.map((id) => spent.get(id) ?? 0)
  }
  /** @param {(() => void) | undefined} [fire] the explosion call this frame fires, inside the frame clock unless `job.isF0Late` @returns {number[]} */
  const frame = (fire) => {
    readQueries()
    acc.loop = acc.piece = acc.wake = 0
    for (const label of Object.keys(stageMs)) stageMs[label] = 0
    let frameStartMs = 0
    if (fire && job.isF0Late) {
      const lateStart = performance.now()
      frameStartMs = lateStart
      fire()
      actionMs.push(performance.now() - lateStart)
    }
    const queuesBefore = frameLabels.length > 0 ? queueSpent() : []
    const heldBefore = room.frameStats?.().heldSeconds ?? 0
    const started = performance.now()
    if (!(fire && job.isF0Late)) frameStartMs = started
    if (fire && !job.isF0Late) timedAction(fire)
    room.update(job.frameSeconds, job.budgetMode === 'deadline' ? { frameStartMs } : undefined)
    heldFrames.push((room.frameStats?.().heldSeconds ?? 0) > heldBefore)
    const budgetNow = room.frameStats?.().budget
    if (budgetNow) budgetFrames.push({ mode: budgetNow.mode, allowanceMs: Math.round(budgetNow.allowanceMs * 100) / 100, mustDrainSpentMs: Math.round(budgetNow.mustDrainSpentMs * 100) / 100 })
    const whole = performance.now() - started
    const queuesAfter = frameLabels.length > 0 ? queueSpent() : []
    const queueMs = queuesAfter.map((spent, column) => Math.max(0, spent - (queuesBefore[column] ?? 0)))
    const labelled = new Set(job.labelledQueues ?? [])
    stageMs.queues = queueIds.reduce((total, id, column) => total + (labelled.has(id) ? 0 : (queueMs[column] ?? 0)), 0)
    let render = 0
    let renderCpu = 0
    const query = timer ? context.createQuery() : null
    if (job.isRendered) {
      // the page's own loop is stopped, so nothing draws: draw once per frame as the room's render phase does (camera shake applied), and wait for the GPU to finish it
      isTiming = false
      room.webgl.info?.reset?.()
      const renderStarted = performance.now()
      const restoreCamera = room.applyCamera?.()
      try {
        if (timer && query) context.beginQuery(timer.TIME_ELAPSED_EXT, query)
        try {
          room.webgl.render(room.scene, room.camera)
        } finally {
          if (timer && query) context.endQuery(timer.TIME_ELAPSED_EXT)
        }
        renderCpu = performance.now() - renderStarted
      } finally {
        restoreCamera?.()
        isTiming = true
      }
      context.finish?.()
      render = performance.now() - renderStarted
    }
    const effects = room.vfx?.stats?.()
    const particles = effects ? effects.puffs + effects.sparks + effects.glows + effects.chunks : 0
    const drawn = room.webgl.info?.render
    const row = [acc.loop + acc.piece + acc.wake, acc.loop, acc.piece, acc.wake, whole, render, ...labels.map((label) => stageMs[label] ?? 0)]
    if (frameLabels.length === 0) return row
    stageMs.modules = moduleIds.reduce((total, id) => total + (stageMs[`module:${id}`] ?? 0), 0)
    row.push(...frameLabels.map((label) => stageMs[label] ?? 0),
      renderCpu, render - renderCpu, -1, job.isRendered ? drawn?.calls ?? 0 : 0, job.isRendered ? drawn?.triangles ?? 0 : 0, particles, room.renderer.fragments?.count ?? 0, room.renderer.pieceSys.list?.length ?? 0)
    row.push(...moduleIds.map((id) => stageMs[`module:${id}`] ?? 0), ...queueMs)
    if (query && job.isRendered) queries.push({ query, row })
    else if (query) context.deleteQuery(query)
    return row
  }
  /** @type {number[][]} */
  const frames = []
  const paceMs = job.paceMs ?? 0
  // one frame, then (paced) the rest of its 1/60 s idle, so the worker's answers reach the page between frames as they would under requestAnimationFrame
  const step = async (/** @type {(() => void) | undefined} */ fire = undefined) => {
    const started = performance.now()
    frames.push(frame(fire))
    if (paceMs > 0) await wait(Math.max(0, paceMs - (performance.now() - started)))
  }
  if (kindName === 'pole-rpg') {
    const [x = 0, , z = 0] = spot
    await step(() => { room.look([x - 5, 1.6, z + 7.5], [x - 0.08, 1.33, z + 0.15]); room.use(0) })
  } else if (kindName === 'pole-mg') {
    const [x = 0, , z = 0] = spot
    /** @type {Record<string, number>} what the first press of each burst answered, read back by the run (the rounds fired are the proof the burst shot) */
    const shots = {}
    ;/** @type {{ __roomExplosionShots?: Record<string, number> }} */ (/** @type {unknown} */ (window)).__roomExplosionShots = shots
    // NOT the deadline mode: `use(1)` runs 60 fixed steps inside this one frame (room.ts, `use`), so the number is the CPU cost of a 1 s burst, relative between two builds, not a frame the player sees
    // as the lag was reported: `use(1)` holds the trigger for one second of game, run at once inside this frame, so the frame is the cost of a burst; then 20 frames of the page's own loop
    for (const [dx = 0, height = 0, dz = 0] of PKM_AIMS) {
      room.look([x - 4, 1.6, z + 6], [x + dx, height, z + dz])
      await step(() => { const status = String(room.use(1)); shots[status] = (shots[status] ?? 0) + 1 })
      for (let idle = 0; idle < 20; idle++) await step()
    }
  } else if (kindName !== 'hammer') {
    let isBlasted = false
    await step(() => { isBlasted = room.blastAt(job.explosive ?? 'c4', chargeAt) })
    if (!isBlasted) throw new Error(`room.blastAt did not detonate ${job.explosive ?? 'c4'}: nothing was measured`)
  } else {
    for (let hit = 0; hit < 12; hit++) {
      const point = [spot[0] ?? 0, 0.5 + 0.5 * (hit % 4), (spot[2] ?? 0) + ((hit % 3) - 1) * 0.6]
      await step(() => room.world.hit('house3d:1', { type: 'blunt', point, direction: [1, 0, 0], energy: 8000, radius: 0.5, source: 'player' }))
    }
  }
  while (frames.length < job.frames) await step()
  for (let tries = 0; tries < 10 && queries.length > 0; tries++) {
    await wait(20)
    readQueries()
  }
  // the answers that never came: their frames keep -1 (n/a)
  for (const { query } of queries) context.deleteQuery(query)
  // what the ground worker did (`GroundSchedule.stats`): tiles answered in time, made here at their update, answers that came too late
  // the tubes' path (`visual.ts` `tubeStats`): handed to the workers, overdue, units of `destruction.tubes`, settles; read back by the run
  ;/** @type {{ __roomExplosionTubes?: object }} */ (/** @type {unknown} */ (window)).__roomExplosionTubes = { ...(/** @type {{ renderer: { visuals?: { tubeStats?: object } } }} */ (/** @type {unknown} */ (room)).renderer.visuals?.tubeStats ?? {}) }
  const groundSchedule = /** @type {{ schedule?: { stats: object } | null } | undefined} */ (/** @type {{ engine?: object }} */ (room.renderer.pieceSys).engine)?.schedule
  const statsHost = /** @type {{ __groundWorkerStats?: object }} */ (/** @type {unknown} */ (window))
  statsHost.__groundWorkerStats = groundSchedule ? { ...groundSchedule.stats } : undefined
  return frames
}

/** @param {number[]} sorted ascending @param {number} share */
const percentile = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0
/** @param {number[]} values */
const median = (values) => percentile([...values].sort((a, b) => a - b), 0.5)
/** @param {number} value */
const round2 = (value) => Math.round(value * 100) / 100

/** @param {number[][]} frames @param {number} load @returns {Round} */
function summarise(frames, load) {
  // frame 0 is the wake frame: reported apart, out of the percentiles (B6 of spec 008)
  const rest = frames.slice(1).map((frame) => frame[0] ?? 0).sort((a, b) => a - b)
  const sum = (/** @type {number} */ column) => round2(frames.reduce((total, frame) => total + (frame[column] ?? 0), 0))
  const wakeFrame = frames[0]?.[0] ?? 0
  // the whole frame: the room's update plus the render timed after it (zero when the render is not timed)
  const whole = frames.slice(1).map((frame) => (frame[4] ?? 0) + (frame[5] ?? 0)).sort((a, b) => a - b)
  return {
    frames: rest.length,
    p50: round2(percentile(rest, 0.5)),
    p99: round2(percentile(rest, 0.99)),
    max: round2(rest[rest.length - 1] ?? 0),
    over4: rest.filter((ms) => ms > 4).length,
    over5: rest.filter((ms) => ms > 5).length,
    wakeFrame: round2(wakeFrame),
    firstSecond: round2(frames.slice(0, 60).reduce((total, frame) => total + (frame[0] ?? 0), 0)),
    maxWithWake: round2(Math.max(wakeFrame, rest[rest.length - 1] ?? 0)),
    loopMs: sum(1),
    pieceMs: sum(2),
    wakeMs: sum(3),
    updateMs: sum(4),
    renderMs: sum(5),
    framep50: round2(percentile(whole, 0.5)),
    framep99: round2(percentile(whole, 0.99)),
    framemax: round2(whole[whole.length - 1] ?? 0),
    load: round2(load),
  }
}

/**
 * The gate: spec 008 B6 reads "median of the rounds <= 4 ms and no round over 5 ms", so the p99 of a cell is the median of its rounds' p99 and the max the worst round's.
 * @param {Cell} cell @param {{ p99: number, max: number }} budget
 */
export const cellFails = (cell, budget) => cell.p99 > budget.p99 || cell.max > budget.max

/** How much worse than main a cell may read before it blocks, and the floors under which a difference is the noise of two runs (ms; the frame varies 54 to 143 ms between rounds on a busy machine). */
export const REGRESSION = { tolerance: 0.25, p99Floor: 1, maxFloor: 5 }

/**
 * Whether a cell is worse than the same cell of the base report (the best of the passing nights) by more than the tolerance and the floor. The absolute budget (4/5 ms) is the goal and only a
 * warning: it blocked every night while main was still over it, which made the daily warning mean nothing; the block is the regression.
 * @param {Pick<Cell, 'p99' | 'max'>} cell @param {Pick<Cell, 'p99' | 'max'> | undefined} base
 */
export const cellRegressed = (cell, base) => {
  if (!base) return false
  const worse = (/** @type {number} */ now, /** @type {number} */ was, /** @type {number} */ floor) => now > was * (1 + REGRESSION.tolerance) && now - was > floor
  return worse(cell.p99, base.p99, REGRESSION.p99Floor) || worse(cell.max, base.max, REGRESSION.maxFloor)
}

/** The 10 slowest frames (whole update) of each variant, throttle and kind, pooled over the rounds. @param {StageFrame[]} all @returns {StageFrame[]} */
const worstFrames = (all) => {
  /** @type {Map<string, StageFrame[]>} */
  const groups = new Map()
  for (const entry of all) groups.set(`${entry.variant}|${entry.throttle}|${entry.kind}`, [...(groups.get(`${entry.variant}|${entry.throttle}|${entry.kind}`) ?? []), entry])
  return [...groups.values()].flatMap((group) => group.sort((a, b) => b.updateMs - a.updateMs).slice(0, 10))
}

/** Prints the explosion-frame numbers and what the gate did with them; a round that compared nothing says so loudly. @param {ReturnType<typeof frameMetricsOf>} measure @param {ReturnType<typeof frameGate>} verdict @param {boolean} isPhysicsCompared */
const logFrameGate = (measure, verdict, isPhysicsCompared) => {
  if (measure.metrics.length > 0) console.log('room-explosion: explosion frame, ms (f0Ms: mean of the 3 worst f0 of update + renderCpu; afterMs: mean over those rounds of the worst of the 7 frames after, or with the world held of the held frames, the resume frame and the 7 after it)')
  for (const entry of measure.metrics) console.log(`  ${entry.variant.padEnd(12)} ${`${entry.throttle}x`.padEnd(4)} ${entry.kind.padEnd(13)} f0Ms ${String(entry.f0Ms).padStart(7)} afterMs ${String(entry.afterMs).padStart(7)}${entry.afterLastFrame === undefined ? '' : ` (f1..f${entry.afterLastFrame}, world held)`}`)
  for (const entry of verdict.problems) console.log(`room-explosion: explosion frame ${entry.key}: ${entry.status} (no number, nothing blocks from it)`)
  for (const entry of verdict.skipped) console.log(`room-explosion: explosion frame not compared: ${entry}`)
  if (!verdict.compared) console.log(`room-explosion: SEM COMPARAÇÃO NESTA RODADA: explosion frame (${verdict.status}): ${verdict.reason}${isPhysicsCompared ? '' : '; physics cells not compared either (no base in this mode)'}`)
  for (const entry of verdict.regressions) console.log(`  FAIL: explosion frame ${entry.key} ${entry.field} ${entry.now} against ${entry.was} in the base (blocks)`)
}

/**
 * The part of Playwright this tool uses (it is loaded by `require` from pnpm's store, so its own types are not in reach).
 * @typedef {{ send: (method: string, params?: object) => Promise<unknown> }} CdpSession
 * @typedef {{
 *   on: (event: 'pageerror', listener: (error: Error) => void) => void,
 *   goto: (url: string, options?: object) => Promise<unknown>,
 *   waitForFunction: (fn: () => unknown, arg: null, options?: object) => Promise<unknown>,
 *   evaluate: <R, A>(fn: (arg: A) => R | Promise<R>, arg: A) => Promise<R>,
 *   context: () => { newCDPSession: (page: Page) => Promise<CdpSession> },
 *   screenshot: (options: { path: string }) => Promise<unknown>,
 *   close: () => Promise<void>,
 * }} Page
 * @typedef {{ newPage: (options?: object) => Promise<Page>, version: () => string, close: () => Promise<void> }} Browser
 * @typedef {{ chromium: { launch: (options?: object) => Promise<Browser> } }} Playwright
 */

/** The cells of a saved report (`ROOM_EXPLOSION_OUT`) by variant, throttle and kind; undefined without one or when it cannot be read. @param {string | undefined} file @returns {Map<string, Pick<Cell, 'p99' | 'max'>> | undefined} */
const baseCellsOf = (file) => {
  const saved = baseReportOf(file)
  return saved ? new Map(saved.cells.map((/** @type {Cell} */ cell) => [frameKey(cell), cell])) : undefined
}

/** The saved report itself; undefined without one or when it cannot be read. @param {string | undefined} file @returns {(import('./room-explosion-frame.mjs').SavedReport & { cells: Cell[] }) | undefined} */
const baseReportOf = (file) => {
  if (!file) return undefined
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

/** @param {string | undefined} text @param {number[]} fallback */
const numbers = (text, fallback) => (text ? text.split(',').map(Number).filter((value) => Number.isFinite(value) && value >= 1) : fallback)

/**
 * @param {{ playwright: Playwright, chrome?: string, root: string }} context
 * @returns {Promise<number>} the exit code
 */
export async function runRoomExplosion({ playwright, chrome, root }) {
  const throttles = numbers(process.env.ROOM_EXPLOSION_THROTTLES, [1, 2, 4, 6])
  const gated = new Set(numbers(process.env.ROOM_EXPLOSION_GATE_THROTTLES, [1]))
  const variants = (process.env.ROOM_EXPLOSION_VARIANTS ?? DEFAULT_VARIANT).split(',').filter((name) => name in VARIANTS)
  const baseKinds = (process.env.ROOM_EXPLOSION_KINDS ?? 'blast,hammer').split(',').filter((kind) => /** @type {readonly string[]} */ (ROOM_EXPLOSION_KINDS).includes(kind))
  const weathers = (process.env.ROOM_EXPLOSION_WEATHER ?? 'none').split(',').filter((name) => /** @type {readonly string[]} */ (WEATHERS).includes(name))
  // a kind under weather reads `blast+storm`; without weather it keeps its plain name (and its key in an older report)
  if (baseKinds.some((kind) => kind.startsWith('pole-')) && weathers.some((weather) => weather !== 'none')) console.warn('room-explosion: the pole kinds ignore ROOM_EXPLOSION_WEATHER (the houses room keeps its own weather)')
  const kinds = baseKinds.flatMap((kind) => weathers.map((weather) => (weather === 'none' ? kind : `${kind}+${weather}`)))
  const hasFrameParts = process.env.ROOM_EXPLOSION_FRAME_PARTS === '1'
  const isRendered = process.env.ROOM_EXPLOSION_RENDER === '1' || kinds.some((kind) => kind.includes('+'))
  const explosive = explosiveOf(process.env.ROOM_EXPLOSION_EXPLOSIVE)
  const arsenal = /** @type {{ id: string, energy: number, smoke?: unknown, cone?: unknown }[]} */ (JSON.parse(readFileSync(join(root, 'packages/game-weapons/src/data/explosives.json'), 'utf8')))
  const known = arsenal.find((entry) => entry.id === explosive)
  if (!known) throw new Error(`room-explosion: ROOM_EXPLOSION_EXPLOSIVE=${explosive} is not an explosive of the arsenal (${arsenal.map((entry) => entry.id).join(', ')})`)
  if (!isBlastingExplosive(known)) throw new Error(`room-explosion: ROOM_EXPLOSION_EXPLOSIVE=${explosive} does not blast the house (no energy, a smoke or a cone): nothing would be measured`)
  const reportOut = process.env.ROOM_EXPLOSION_OUT
  const baseFile = process.env.ROOM_EXPLOSION_BASE
  const { page: savedPage, otherPage } = savedPagesOf(process.env)
  const overwriteError = baseOverwriteError({ explosive, savedPage, reportOut, baseFile })
  if (overwriteError) throw new Error(overwriteError)
  const rounds = Number(process.env.ROOM_EXPLOSION_ROUNDS ?? 5)
  const frames = Number(process.env.ROOM_EXPLOSION_FRAMES ?? 660)
  const budget = { p99: Number(process.env.ROOM_EXPLOSION_P99_MS ?? 4), max: Number(process.env.ROOM_EXPLOSION_MAX_MS ?? 5) }
  if (variants.length === 0 || kinds.length === 0 || throttles.length === 0) throw new Error('room-explosion: nothing to measure (check the ROOM_EXPLOSION_* variables)')

  const { pageFile, shouldBuild } = pageSelectionOf({ savedPage, root })
  if (shouldBuild) {
    assertDistsAreFresh(root)
    execFileSync(process.execPath, [join(root, 'examples/test-room/build.mjs')], { stdio: 'ignore' })
  }
  const pageSha256 = pagePairOf({ page: pageFile, otherPage }).pageSha256
  const pageBuild = pageBuildOf(pageFile)
  if (shouldBuild) assertStampIsHead({ stamp: pageBuild, head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim() })
  if (pageBuild === null) console.warn('room-explosion: WARNING the page has no build stamp: its commit is unknown')
  const pageUrl = pathToFileURL(pageFile).href
  // the pole kinds need the page served and cross-origin isolated (the Jolt build the page picks by default is the multithreaded one): the run reads the page back from the URL and stops unless it is the file it hashed
  const poleUrl = process.env.ROOM_EXPLOSION_URL ?? ''
  if (kinds.some((kind) => kind.startsWith('pole-'))) {
    if (!poleUrl) throw new Error('room-explosion: the pole kinds need ROOM_EXPLOSION_URL (the houses room page, served by `node tools/serve-room/dist/cli.js --isolate`)')
    const served = pageHashOf(await (await fetch(poleUrl)).text())
    if (served !== pageSha256) throw new Error(`room-explosion: ROOM_EXPLOSION_URL serves sha256 ${served.slice(0, 12)}, not the page ${pageSha256.slice(0, 12)}`)
  }
  const browser = await playwright.chromium.launch({ args: ['--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--no-sandbox'], ...(chrome ? { executablePath: chrome } : {}) })
  const probePage = await browser.newPage()
  const identity = await readGpuIdentity(probePage)
  await probePage.close()
  assertGpuIsHardware(identity)
  const gpu = { ...identity, driver: readDriverHealth({ renderer: `${identity.renderer} ${identity.vendor}` }) }
  const driverWarning = driverVerdictOf(gpu)
  const machine = { cpu: cpus()[0]?.model ?? 'unknown', cores: cpus().length, node: process.version, chrome: browser.version(), platform: process.platform, gpu }
  console.log(`room-explosion: page ${pageFile} (sha256 ${pageSha256.slice(0, 12)}${pageBuild ? `, built ${pageBuild.builtAt} at ${pageBuild.commit.slice(0, 12)}${pageBuild.dirty ? ' DIRTY' : ''}` : ''}); GPU ${gpu.renderer} (${gpu.vendor}, ${gpu.tier}), driver module ${gpu.driver.module ?? 'unknown'} userspace ${gpu.driver.userspace ?? 'unknown'} mismatch ${gpu.driver.mismatch}`)
  if (driverWarning) console.warn(driverWarning)
  console.log(`room-explosion: ${machine.cpu} (${machine.cores} threads), node ${machine.node}, chrome ${machine.chrome}`)
  console.log(`room-explosion: ${PROXY_NOTE}`)
  if (isRendered) console.log('room-explosion: render timed per frame (weather or ROOM_EXPLOSION_RENDER=1); the physics columns and the gate stay physics only')
  console.log(`room-explosion: frame budget mode ${budgetModeOf(process.env.ROOM_EXPLOSION_BUDGET)}, explosive ${explosive}`)
  console.log(`room-explosion: budget p99 <= ${budget.p99} ms (median of rounds), max <= ${budget.max} ms (worst round), wake frame apart; ${rounds} rounds x ${frames} frames of 1/60 s`)

  /** @type {Map<string, Round[]>} */
  const collected = new Map()
  const key = (/** @type {string} */ variant, /** @type {number} */ throttle, /** @type {string} */ kind) => `${variant}|${throttle}|${kind}`
  /** @type {string[]} */
  const errors = []
  /** One round in a fresh page: the house built at full speed, then the explosion timed at `throttle`; the stage pass passes the labels and draws every frame. @param {string} variant @param {number} throttle @param {string} kind @param {string[]} [stageLabels] */
  const measureOne = async (variant, throttle, kind, stageLabels) => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
    page.on('pageerror', (error) => errors.push(`${variant} ${throttle}x ${kind}: ${error.message}`))
    try {
      const isPole = kind.startsWith('pole-')
      await page.goto(`${isPole ? `${poleUrl}?street=1&ui=0` : `${pageUrl}?area=floorplan`}${VARIANTS[/** @type {keyof typeof VARIANTS} */ (variant)]}`, { timeout: 180000 })
      await page.waitForFunction(() => /** @type {{ __testRoom?: unknown }} */ (/** @type {unknown} */ (window)).__testRoom, null, { timeout: 600000 })
      await page.evaluate(inPage, { stage: /** @type {const} */ ('prepare'), weather: kind.split('+')[1] ?? 'none', kind })
      const load = loadavg()[0] ?? 0
      // ROOM_EXPLOSION_SHOT=<prefix>: a print of the pole before and after the shot (pole kinds), the camera where the shot is fired from
      const shotPrefix = isPole ? process.env.ROOM_EXPLOSION_SHOT : undefined
      if (shotPrefix) {
        await page.evaluate((poleKind) => {
          const host = /** @type {{ __testRoom: { look(position: number[], target: number[]): void, update(dt: number): void, scene: object, camera: object, webgl: { render(scene: object, camera: object): void } }, __roomExplosion: { spot: number[] } }} */ (/** @type {unknown} */ (window))
          const room = host.__testRoom
          const [x = 0, , z = 0] = host.__roomExplosion.spot
          if (poleKind === 'pole-rpg') room.look([x - 5, 1.6, z + 7.5], [x - 0.08, 1.33, z + 0.15])
          else room.look([x - 4, 1.6, z + 6], [x, 1.0, z + 0.1])
          room.update(1 / 60)
          room.webgl.render(room.scene, room.camera)
        }, kind)
        await page.screenshot({ path: `${shotPrefix}-${kind}-before.png` })
      }
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
      const paced = process.env.ROOM_EXPLOSION_PACE === '1' || (process.env.ROOM_EXPLOSION_PACE !== '0' && VARIANTS[/** @type {keyof typeof VARIANTS} */ (variant)].includes('groundWorker=1'))
      const timings = await page.evaluate(inPage, { stage: /** @type {const} */ ('run'), kind, frames, frameSeconds: FRAME_SECONDS, budgetMode: budgetModeOf(process.env.ROOM_EXPLOSION_BUDGET), explosive, isRendered: isRendered || (stageLabels !== undefined && hasFrameParts), ...(isF0Late(process.env.ROOM_EXPLOSION_F0_CLOCK) ? { isF0Late: true } : {}), systemLabels: { ...SYSTEM_LABELS }, labelledQueues: LABELLED_QUEUES, ...(stageLabels ? { stageLabels, ...(hasFrameParts ? { frameLabels: [...FRAME_LABELS] } : {}) } : {}), ...(paced ? { paceMs: 1000 / 60 } : {}) })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      if (shotPrefix) await page.screenshot({ path: `${shotPrefix}-${kind}-after.png` })
      const groundStats = await page.evaluate(() => /** @type {{ __groundWorkerStats?: object }} */ (/** @type {unknown} */ (window)).__groundWorkerStats, undefined)
      const tubes = await page.evaluate(() => /** @type {{ __roomExplosionTubes?: object }} */ (/** @type {unknown} */ (window)).__roomExplosionTubes, undefined)
      if (tubes && Object.keys(tubes).length > 0) console.log(`room-explosion: ${variant} ${throttle}x ${kind}: tube counters ${JSON.stringify(tubes)}`)
      const shots = await page.evaluate(() => /** @type {{ __roomExplosionShots?: object }} */ (/** @type {unknown} */ (window)).__roomExplosionShots, undefined)
      if (shots) console.log(`room-explosion: ${variant} ${throttle}x ${kind}: trigger presses ${JSON.stringify(shots)}`)
      if (groundStats) console.log(`room-explosion: ${variant} ${throttle}x ${kind}${stageLabels ? ' (stages)' : ''}${paced ? ' paced' : ''}: ground tiles ${JSON.stringify(groundStats)}`)
      if (!timings) throw new Error('no timings')
      const moduleIds = await page.evaluate(() => /** @type {{ __roomExplosionModules?: string[] }} */ (/** @type {unknown} */ (window)).__roomExplosionModules ?? [], undefined)
      const actions = await page.evaluate(() => /** @type {{ __roomExplosionActions?: number[] }} */ (/** @type {unknown} */ (window)).__roomExplosionActions ?? [], undefined)
      const queueIds = await page.evaluate(() => /** @type {{ __roomExplosionQueues?: string[] }} */ (/** @type {unknown} */ (window)).__roomExplosionQueues ?? [], undefined)
      const budgets = await page.evaluate(() => /** @type {{ __roomExplosionBudgets?: { mode: string, allowanceMs: number, mustDrainSpentMs: number }[] }} */ (/** @type {unknown} */ (window)).__roomExplosionBudgets ?? [], undefined)
      const held = await page.evaluate(() => /** @type {{ __roomExplosionHeld?: boolean[] }} */ (/** @type {unknown} */ (window)).__roomExplosionHeld ?? [], undefined)
      return { timings, load, moduleIds, queueIds, actions, budgets, held }
    } finally {
      await page.close()
    }
  }
  // rounds outermost: a drift of the machine over the run lands on every cell alike
  for (let round = 1; round <= rounds; round++) {
    for (const variant of variants) for (const throttle of throttles) for (const kind of kinds) {
      try {
        const { timings, load } = await measureOne(variant, throttle, kind)
        const summary = summarise(timings, load)
        collected.set(key(variant, throttle, kind), [...(collected.get(key(variant, throttle, kind)) ?? []), summary])
        console.log(`room-explosion: round ${round} ${variant} ${throttle}x ${kind}: p50 ${summary.p50} p99 ${summary.p99} max ${summary.max} (wake ${summary.wakeFrame}) over5 ${summary.over5} load ${summary.load}`)
        if (summary.load >= QUIET_LOAD) console.log(`room-explosion: load ${summary.load} is over ${QUIET_LOAD}: this round reads slower than a quiet machine`)
      } catch (error) {
        errors.push(`${variant} ${throttle}x ${kind}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  // the worst frames by stage: Jolt only, a pass of its own (the timers cost a little, so the percentiles above never come from it)
  /** @type {StageFrame[]} */
  const stageFrames = []
  const stageThrottles = numbers(process.env.ROOM_EXPLOSION_STAGE_THROTTLES, [1, 4])
  const stageRounds = Number(process.env.ROOM_EXPLOSION_STAGE_ROUNDS ?? 3)
  const stageVariant = process.env.ROOM_EXPLOSION_STAGE_VARIANT ?? (variants.includes(DEFAULT_VARIANT) ? DEFAULT_VARIANT : variants[0])
  if (stageVariant && stageRounds > 0) {
    for (let round = 1; round <= stageRounds; round++) for (const throttle of stageThrottles) for (const kind of kinds) {
      try {
        const { timings, moduleIds, queueIds, actions, budgets, held } = await measureOne(stageVariant, throttle, kind, [...STAGE_LABELS])
        const moduleColumn = 6 + STAGE_LABELS.length + FRAME_LABELS.length + FRAME_EXTRAS.length
        timings.forEach((frame, index) => stageFrames.push({ ...(hasFrameParts ? { modules: Object.fromEntries(moduleIds.map((id, column) => [id, round2(frame[moduleColumn + column] ?? 0)]).filter(([, ms]) => Number(ms) > 0)) } : {}), variant: stageVariant, throttle, kind, round, frame: index, ...(held[index] === true ? { held: true } : {}), ...(actions[index] === undefined ? {} : { actionMs: round2(actions[index] ?? 0) }), ...(budgets[index] === undefined ? {} : { budget: budgets[index] }), ...(hasFrameParts ? { queues: Object.fromEntries(queueIds.map((id, column) => [id, round2(frame[moduleColumn + moduleIds.length + column] ?? 0)]).filter(([, ms]) => Number(ms) > 0)) } : {}), updateMs: round2(frame[4] ?? 0), physicsMs: round2(frame[0] ?? 0), stages: Object.fromEntries(STAGE_LABELS.map((label, column) => [label, round2(frame[6 + column] ?? 0)])), ...(hasFrameParts ? { parts: Object.fromEntries(FRAME_LABELS.map((label, column) => [label, round2(frame[6 + STAGE_LABELS.length + column] ?? 0)])), extras: Object.fromEntries(FRAME_EXTRAS.map((label, column) => [label, round2(frame[6 + STAGE_LABELS.length + FRAME_LABELS.length + column] ?? 0)])) } : {}) }))
        console.log(`room-explosion: stage round ${round} ${stageVariant} ${throttle}x ${kind} done`)
      } catch (error) {
        errors.push(`stages ${throttle}x ${kind}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  await browser.close()
  const worst = worstFrames(stageFrames)
  // ROOM_EXPLOSION_FRAME_SERIES=N: the first N frames of every stage round, whole, in the report (output only: a blast spread over frames is read frame by frame, spec 018 D2)
  const frameSeries = Number(process.env.ROOM_EXPLOSION_FRAME_SERIES ?? 0)

  /** @type {Cell[]} */
  const cells = []
  for (const variant of variants) for (const throttle of throttles) for (const kind of kinds) {
    const list = collected.get(key(variant, throttle, kind)) ?? []
    cells.push({
      variant, throttle, kind, rounds: list,
      p50: round2(median(list.map((entry) => entry.p50))),
      p99: round2(median(list.map((entry) => entry.p99))),
      max: round2(Math.max(0, ...list.map((entry) => entry.max))),
      over4: list.reduce((total, entry) => total + entry.over4, 0),
      over5: list.reduce((total, entry) => total + entry.over5, 0),
      wakeFrame: round2(Math.max(0, ...list.map((entry) => entry.wakeFrame))),
      wakeMedian: round2(median(list.map((entry) => entry.wakeFrame))),
      firstSecond: round2(median(list.map((entry) => entry.firstSecond))),
      framep50: round2(median(list.map((entry) => entry.framep50))),
      framep99: round2(median(list.map((entry) => entry.framep99))),
      framemax: round2(Math.max(0, ...list.map((entry) => entry.framemax))),
    })
  }

  console.log('')
  console.log('room-explosion: physics ms per frame (p50 and p99: median of rounds; max and wake: worst round; over4/over5: frames summed over the rounds)')
  console.log(`  ${'variant'.padEnd(12)} ${'cpu'.padEnd(4)} ${'kind'.padEnd(13)} ${'p50'.padStart(6)} ${'p99'.padStart(6)} ${'max'.padStart(6)} ${'wake'.padStart(6)} ${'wakeMed'.padStart(7)} ${'1st 1s'.padStart(7)} ${'>4ms'.padStart(5)} ${'>5ms'.padStart(5)}  verdict`)
  let blocked = false
  const mode = budgetModeOf(process.env.ROOM_EXPLOSION_BUDGET)
  const savedBase = baseReportOf(process.env.ROOM_EXPLOSION_BASE)
  const frameMeasure = frameMetricsOf(stageFrames)
  const { isBaseInMode, gpuReason, frameVerdict } = explosionGateOf({ measure: frameMeasure, savedBase, mode, explosive, gated, gpu })
  if (!isGatedExplosive(explosive)) console.log(`room-explosion: SEM COMPARAÇÃO NESTA RODADA: explosivo ${explosive} (só ${GATED_EXPLOSIVES.join(' e ')} têm referência): nada é comparado, não bloqueia nem vira a referência`)
  else if (savedBase && (savedBase.explosive ?? DEFAULT_EXPLOSIVE) !== explosive) console.log(`room-explosion: base com outro explosivo (${savedBase.explosive}, esta rodada ${explosive}): nada é comparado nem bloqueia`)
  else if (gpuReason) console.log(`room-explosion: SEM COMPARAÇÃO NESTA RODADA: ${gpuReason}: nada é comparado nem bloqueia, e a referência fica como está (trocar a referência é procedimento manual, ver docs/desempenho-explosoes.md)`)
  else if (savedBase && !isBaseInMode) console.log(`room-explosion: base em outro modo (${savedBase.budgetMode ?? 'sem modo'}, esta rodada ${mode}): regravando a referência; nada é comparado nem bloqueia`)
  const baseCells = isBaseInMode ? baseCellsOf(process.env.ROOM_EXPLOSION_BASE) : undefined
  console.log(baseCells ? `room-explosion: blocks only on a regression over ${Math.round(REGRESSION.tolerance * 100)}% against ${process.env.ROOM_EXPLOSION_BASE}; the absolute budget is a warning` : 'room-explosion: no base report (ROOM_EXPLOSION_BASE): nothing blocks, the absolute budget is a warning')
  for (const cell of cells) {
    const fails = cellFails(cell, budget)
    const regressed = cellRegressed(cell, baseCells?.get(key(cell.variant, cell.throttle, cell.kind)))
    const blocks = regressed && cell.variant === DEFAULT_VARIANT && gated.has(cell.throttle)
    blocked ||= blocks
    const verdict = cell.variant !== DEFAULT_VARIANT && cell.variant !== 'jolt' ? 'reference' : blocks ? 'FAIL: regression (blocks)' : regressed ? 'regression (reported)' : fails ? 'over budget (warning)' : 'within budget'
    console.log(`  ${cell.variant.padEnd(12)} ${`${cell.throttle}x`.padEnd(4)} ${cell.kind.padEnd(13)} ${String(cell.p50).padStart(6)} ${String(cell.p99).padStart(6)} ${String(cell.max).padStart(6)} ${String(cell.wakeFrame).padStart(6)} ${String(cell.wakeMedian).padStart(7)} ${String(cell.firstSecond).padStart(7)} ${String(cell.over4).padStart(5)} ${String(cell.over5).padStart(5)}  ${verdict}`)
  }
  logFrameGate(frameMeasure, frameVerdict, isBaseInMode)
  blocked ||= frameVerdict.regressions.length > 0
  if (isRendered) {
    console.log('')
    console.log('room-explosion: whole frame = room.update + one render of the scene (webgl.render, then GL finish: the CPU wait for the GPU is in it), ms; p50/p99: median of rounds, max: worst round; wake frame left out')
    console.log(`  ${'variant'.padEnd(12)} ${'cpu'.padEnd(4)} ${'kind'.padEnd(13)} ${'p50'.padStart(6)} ${'p99'.padStart(6)} ${'max'.padStart(6)}`)
    for (const cell of cells) console.log(`  ${cell.variant.padEnd(12)} ${`${cell.throttle}x`.padEnd(4)} ${cell.kind.padEnd(13)} ${String(cell.framep50).padStart(6)} ${String(cell.framep99).padStart(6)} ${String(cell.framemax).padStart(6)}`)
  }
  if (worst.length > 0) {
    console.log('')
    console.log(`room-explosion: the 10 worst frames (whole update) by stage, ms, exclusive of callees; ${stageRounds} rounds pooled; frame 0 is the wake frame; other = update minus the stages`)
    console.log(`  ${'cpu'.padEnd(4)} ${'kind'.padEnd(13)} ${'rnd.fr'.padEnd(7)} ${'update'.padStart(7)} ${'physics'.padStart(7)} ${STAGE_LABELS.map((label) => label.padStart(11)).join(' ')} ${'other'.padStart(7)}`)
    for (const entry of worst) {
      const other = entry.updateMs - STAGE_LABELS.reduce((total, label) => total + (entry.stages[label] ?? 0), 0)
      console.log(`  ${`${entry.throttle}x`.padEnd(4)} ${entry.kind.padEnd(13)} ${`${entry.round}.${entry.frame}`.padEnd(7)} ${String(entry.updateMs).padStart(7)} ${String(entry.physicsMs).padStart(7)} ${STAGE_LABELS.map((label) => String(entry.stages[label] ?? 0).padStart(11)).join(' ')} ${other.toFixed(2).padStart(7)}`)
    }
  }
  if (hasFrameParts && worst.length > 0) {
    console.log('')
    console.log(`room-explosion: the 10 worst frames (whole update) by non-physics stage, ms, exclusive of callees, physics subtracted; rest = update - physics - these stages (the room's own closures); then the render drawn after the update: CPU of the render call, wait for the GPU (gl.finish), GPU time (timer query), draw calls, triangles, live particles, fragments, pieces`)
    console.log(`  ${'cpu'.padEnd(4)} ${'kind'.padEnd(13)} ${'rnd.fr'.padEnd(7)} ${'update'.padStart(7)} ${'physics'.padStart(7)} ${FRAME_LABELS.map((label) => label.padStart(Math.max(6, label.length))).join(' ')} ${'rest'.padStart(6)} ${'render'.padStart(6)} ${'gpuWait'.padStart(7)} ${'gpu'.padStart(6)} ${'calls'.padStart(5)} ${'tris'.padStart(8)} ${'partic'.padStart(6)} ${'frags'.padStart(5)} ${'pieces'.padStart(6)}`)
    for (const entry of worst) {
      const parts = entry.parts ?? {}
      const more = entry.extras ?? {}
      const rest = entry.updateMs - entry.physicsMs - FRAME_LABELS.reduce((total, label) => total + (parts[label] ?? 0), 0)
      const gpu = more.gpu ?? -1
      const extras = [String(more.renderCpu ?? 0).padStart(6), String(more.gpuWait ?? 0).padStart(7), (gpu < 0 ? 'n/a' : String(gpu)).padStart(6), String(more.calls ?? 0).padStart(5), String(more.triangles ?? 0).padStart(8), String(more.particles ?? 0).padStart(6), String(more.frags ?? 0).padStart(5), String(more.pieces ?? 0).padStart(6)]
      console.log(`  ${`${entry.throttle}x`.padEnd(4)} ${entry.kind.padEnd(13)} ${`${entry.round}.${entry.frame}`.padEnd(7)} ${String(entry.updateMs).padStart(7)} ${String(entry.physicsMs).padStart(7)} ${FRAME_LABELS.map((label) => String(parts[label] ?? 0).padStart(Math.max(6, label.length))).join(' ')} ${rest.toFixed(2).padStart(6)} ${extras.join(' ')}`)
      // the modules behind `modules`, slowest first: the ones over 0.5 ms
      const slowModules = Object.entries(entry.modules ?? {}).filter(([, ms]) => ms >= 0.5).sort((left, right) => right[1] - left[1])
      if (slowModules.length > 0) console.log(`       modules: ${slowModules.map(([id, ms]) => `${id} ${ms}`).join(', ')}`)
    }
  }
  for (const error of errors) console.log(`PAGE ERROR  ${error}`)
  console.log(`room-explosion: blocking levels: ${[...gated].map((level) => `${level}x`).join(', ')} on ${DEFAULT_VARIANT} only; ${PROXY_NOTE}`)

  const out = process.env.ROOM_EXPLOSION_OUT
  if (out) {
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, JSON.stringify({ date: new Date().toISOString(), note: PROXY_NOTE, pageSha256, pageBuild, machine, budget, rounds, frames, frameSeconds: FRAME_SECONDS, budgetMode: mode, explosive, gatedThrottles: [...gated], errors, cells, stageLabels: STAGE_LABELS, ...(hasFrameParts ? { frameLabels: FRAME_LABELS, frameExtras: FRAME_EXTRAS } : {}), frameMetrics: frameMeasure.metrics, ...(frameSeries > 0 ? { frameSeries: stageFrames.filter((entry) => entry.frame < frameSeries) } : {}), gate: { compared: frameVerdict.compared, status: frameVerdict.status, reason: frameVerdict.reason, physicsCompared: isBaseInMode, problems: frameVerdict.problems, skipped: frameVerdict.skipped }, worstFrames: worst }, null, 1))
    console.log(`room-explosion: report written to ${out}`)
  }
  const failed = blocked || errors.length > 0
  console.log(failed ? 'room-explosion: regression against main (or a page error): exit 1' : 'room-explosion: no regression against main at the blocking levels')
  return failed ? 1 : 0
}
