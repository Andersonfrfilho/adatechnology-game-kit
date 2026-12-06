/**
 * Fire and smoke of the effects world (docs/checklist-ajustes.md, "Fogo e fumaça: testes"), one sweep per criterion:
 *   1. no sprite for fire or smoke: every Workshop recipe is played and what it spawns is sorted; a warm additive sprite (a flame's glow) or a grey growing puff
 *      (smoke, steam, dust) is listed in the `recipes` section of tools/kit-audit/fire-smoke-emitters.json, with its class and reason. A new recipe that spawns one
 *      fails until it is listed; a listed one that no longer does fails until it leaves the list;
 *   2. the smoke is the colour asked for: every puff of a 3D smoke or fire is born in the colour the request gave;
 *   3. a fire that rides on a thing follows it: moved 20 m, the fire and the flames born after the move stay on it;
 *   4. stop, `clearSource` and `clear` leave no fire, flame, smoke, ember or fire light behind;
 *   5. thirty fires at once stay within a frame budget, and stepping them makes nothing per frame.
 */
import { readFileSync } from 'node:fs'
import { Session } from 'node:inspector/promises'

import { describe, expect, it } from 'vitest'

import { createVfx, GAME_EFFECTS, hexToLinearRgb } from '../../src'
import type { VfxWorld } from '../../src'

type RecipeClass = '3d' | 'sprite' | 'other' | 'defect'
interface RecipeEntry {
  readonly class: RecipeClass
  readonly what: string
  readonly reason?: string
}

const registry = JSON.parse(readFileSync(new URL('../../../../tools/kit-audit/fire-smoke-emitters.json', import.meta.url), 'utf8')) as { recipes: Record<string, RecipeEntry> }
const FRAME = 1 / 30

/** Hue (degrees), saturation and value of `0xRRGGBB`. */
function hsv(color: number): { hue: number; saturation: number; value: number } {
  const red = ((color >> 16) & 255) / 255
  const green = ((color >> 8) & 255) / 255
  const blue = (color & 255) / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  let hue = 0
  if (delta > 0) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6)
    else if (max === green) hue = 60 * ((blue - red) / delta + 2)
    else hue = 60 * ((red - green) / delta + 4)
  }
  return { hue: (hue + 360) % 360, saturation: max === 0 ? 0 : delta / max, value: max }
}

/** An additive sprite in the warm hues of a flame (orange to yellow). */
const isFlameGlow = (system: string, color: number): boolean => {
  const { hue, saturation } = hsv(color)
  return system === 'add' && hue >= 10 && hue <= 65 && saturation >= 0.3
}
/** A grey puff that grows as it lives: smoke, steam or dust. */
const isGreyPuff = (system: string, color: number, grow: number): boolean => system === 'normal' && hsv(color).saturation <= 0.25 && grow >= 2

/** What a recipe spawns as fire-like and smoke-like sprites in three seconds. */
function spritesOf(id: string): { glows: number; puffs: number } {
  const vfx = createVfx({ seed: 3, effects: GAME_EFFECTS })
  const engine = vfx.workshop()
  const spawn = engine.spawn.bind(engine)
  const found = { glows: 0, puffs: 0 }
  engine.spawn = (system, recipe) => {
    const color = recipe.c0 ?? 0xffffff
    if (isFlameGlow(system, color)) found.glows++
    if (isGreyPuff(system, color, recipe.grow ?? 0)) found.puffs++
    spawn(system, recipe)
  }
  vfx.play(id, [0, 0, 0], { direction: [0, 0, 1], values: { vx: 0, vy: 1, vz: 0, life: 1, size: 0.3, grow: 2, color: 0x888888, alpha: 0.5, gravity: 0, drag: 0, dt: FRAME, scale: 1 } })
  for (let frame = 0; frame < 90; frame++) vfx.update(FRAME)
  return found
}

/** The effects world as a host's sink would drive it: an explosion by id, else a recipe or the 3D fire (`createVfxRenderer(...).play` of game-vfx-three). */
const fireAt = (vfx: VfxWorld, point: [number, number, number], values: Record<string, number>, track?: () => { point: [number, number, number] } | null): number =>
  vfx.play('volumetric_fire', point, { values, ...(track ? { track } : {}) })!

describe('criterion 1: no recipe of the Workshop draws fire or smoke with sprites unless the inventory says why', () => {
  it('every recipe that spawns a flame glow or a grey puff is in the inventory, and every one listed still does', () => {
    const flagged: string[] = []
    const unlisted: string[] = []
    for (const id of Object.keys(GAME_EFFECTS)) {
      const { glows, puffs } = spritesOf(id)
      if (glows + puffs === 0) continue
      flagged.push(id)
      if (!registry.recipes[id]) unlisted.push(`${id}: ${glows} flame glow(s), ${puffs} grey puff(s)`)
    }
    const stale = Object.keys(registry.recipes).filter((id) => !flagged.includes(id))
    expect(flagged.length, 'the sweep sees the sprites').toBeGreaterThan(10)
    expect(unlisted, `recipes not in tools/kit-audit/fire-smoke-emitters.json (recipes):\n${unlisted.join('\n')}`).toEqual([])
    expect(stale, 'listed recipes that no longer spawn a flame glow or a grey puff: take them out of the list').toEqual([])
    for (const [id, entry] of Object.entries(registry.recipes)) {
      expect(['3d', 'sprite', 'other', 'defect'], id).toContain(entry.class)
      if (entry.class === 'sprite' || entry.class === 'defect') expect(entry.reason, `${id} needs a reason`).toBeTruthy()
    }
  })

  it('the 3D fire and smoke spawn no Workshop sprite at all: their flames, smoke and embers are the faceted puffs and the sparks of the core', () => {
    for (const id of ['volumetric_fire', 'volumetric_smoke']) {
      const vfx = createVfx({ seed: 3 })
      const engine = vfx.workshop()
      let sprites = 0
      const spawn = engine.spawn.bind(engine)
      engine.spawn = (system, recipe) => {
        sprites++
        spawn(system, recipe)
      }
      vfx.play(id, [0, 0, 0], { values: { radius: 0.4, life: 10, smoke: 2 } })
      for (let frame = 0; frame < 90; frame++) vfx.update(FRAME)
      expect(sprites, id).toBe(0)
      expect(vfx.stats().puffs, id).toBeGreaterThan(0)
    }
  })
})

describe('criterion 2: the smoke is the colour its cause asked for', () => {
  const COLORS = { steam: 0xe2e6e8, oil: 0x1b1b1c, fire: 0x55595c }
  for (const [cause, color] of Object.entries(COLORS)) {
    it(`${cause} (0x${color.toString(16)}): every puff of the smoke and of the fire is born in that colour`, () => {
      const vfx = createVfx({ seed: 4 })
      vfx.play('volumetric_smoke', [0, 1, 0], { values: { radius: 0.3, life: 10, smoke: 3, smokeColor: color } })
      fireAt(vfx, [4, 0, 0], { radius: 0.3, life: 10, smoke: 3, smokeColor: color })
      for (let frame = 0; frame < 60; frame++) vfx.update(FRAME)
      const wanted = hexToLinearRgb(color)
      const puffs = vfx.pools().puffs.items
      expect(puffs.length).toBeGreaterThan(5)
      for (const puff of puffs) for (let channel = 0; channel < 3; channel++) expect(puff.color[channel]).toBeCloseTo(wanted[channel]!, 6)
    })
  }
})

describe('criterion 3: a fire on a thing that moves follows it', () => {
  for (const distance of [10, 25]) {
    it(`moved ${distance} m in a second, the fire stays within 1 cm of the thing and its new flames within the fire's radius`, () => {
      const vfx = createVfx({ seed: 5 })
      const pose = { point: [0, 0.5, 0] as [number, number, number] }
      const radius = 0.3
      fireAt(vfx, [0, 0.5, 0], { radius, life: 30, smoke: 1 }, () => pose)
      for (let frame = 0; frame < 30; frame++) vfx.update(FRAME)
      for (let frame = 1; frame <= 30; frame++) {
        pose.point = [(distance * frame) / 30, 0.5, (distance * frame) / 60]
        vfx.update(FRAME)
      }
      const fire = vfx.fires()[0]!
      expect(Math.hypot(fire.x - pose.point[0], fire.y - pose.point[1], fire.z - pose.point[2])).toBeLessThan(0.01)
      // the flames born in the last frames: young and hot (the smoke is born above, the flames at the fire)
      for (let frame = 0; frame < 6; frame++) vfx.update(FRAME)
      const young = vfx.pools().puffs.items.filter((puff) => puff.age < 0.12 && puff.h0 >= 1)
      expect(young.length).toBeGreaterThan(0)
      // a young flame has moved by itself at most its speed times its age (0.2 m/s sideways)
      for (const flame of young) expect(Math.hypot(flame.x - pose.point[0], flame.z - pose.point[2])).toBeLessThan(radius + 0.05)
    })
  }
})

describe('criterion 4: nothing is left burning', () => {
  const light = (vfx: VfxWorld): void => {
    for (let index = 0; index < 6; index++) fireAt(vfx, [index * 2, 0, 0], { radius: 0.4, life: 60, smoke: 2 })
    vfx.play('volumetric_smoke', [0, 0, 4], { values: { radius: 0.3, life: 60, smoke: 3, smokeColor: 0xe2e6e8 } })
    vfx.fire({ point: [0, 0, -4], radius: 0.5, life: 60, source: 'crate' })
    for (let frame = 0; frame < 60; frame++) vfx.update(FRAME)
  }

  it('stopping every handle puts every fire out and the flames and smoke die out on their own', () => {
    const vfx = createVfx({ seed: 6 })
    const handles = Array.from({ length: 5 }, (_, index) => fireAt(vfx, [index, 0, 0], { radius: 0.4, life: 60, smoke: 2 }))
    for (let frame = 0; frame < 60; frame++) vfx.update(FRAME)
    expect(vfx.stats().fires).toBe(5)
    for (const handle of handles) vfx.stop(handle)
    expect(vfx.stats().fires).toBe(0)
    for (let frame = 0; frame < 30 * 10; frame++) vfx.update(FRAME)
    const stats = vfx.stats()
    expect({ fires: stats.fires, puffs: stats.puffs, sparks: stats.sparks, fireLights: stats.fireLights }).toEqual({ fires: 0, puffs: 0, sparks: 0, fireLights: 0 })
  })

  it('`clearSource` takes the thing\'s fire and everything it gave off at once, and leaves the others burning', () => {
    const vfx = createVfx({ seed: 7 })
    light(vfx)
    const own = vfx.pools().puffs.items.filter((puff) => puff.source === 'crate').length
    expect(own).toBeGreaterThan(0)
    vfx.clearSource('crate')
    expect(vfx.fires().filter((fire) => fire.source === 'crate')).toEqual([])
    expect(vfx.pools().puffs.items.filter((puff) => puff.source === 'crate')).toEqual([])
    expect(vfx.stats().fires).toBe(7)
  })

  it('`clear` (the room cleared) leaves no fire, flame, smoke, ember or fire light', () => {
    const vfx = createVfx({ seed: 8 })
    light(vfx)
    expect(vfx.stats().fireLights).toBeGreaterThan(0)
    vfx.clear()
    vfx.update(FRAME)
    const stats = vfx.stats()
    expect({ fires: stats.fires, puffs: stats.puffs, sparks: stats.sparks, glows: stats.glows, fireLights: stats.fireLights }).toEqual({ fires: 0, puffs: 0, sparks: 0, glows: 0, fireLights: 0 })
  })
})

/** The functions that step the fires and what they give off. */
const FIRE_STEP = new Set(['updateFires', 'emitFlames', 'emitSmoke', 'emitEmber', 'addPuff', 'addSpark', 'spawnPuff', 'spawnSpark', 'updatePuffs', 'updateSparks', 'updateLights'])
interface ProfileNode {
  readonly callFrame: { readonly functionName: string }
  readonly selfSize: number
  readonly children?: readonly ProfileNode[]
}
const stepBytes = (node: ProfileNode): number => (FIRE_STEP.has(node.callFrame.functionName) ? node.selfSize : 0) + (node.children ?? []).reduce((sum, child) => sum + stepBytes(child), 0)

/** Thirty fires of a burning street (furniture, cars, a pool of fuel), half of them riding on things that move. */
function thirtyFires(): { vfx: VfxWorld; frame: (at: number) => void } {
  const vfx = createVfx({ seed: 9, profile: 'high' })
  vfx.setCamera([0, 2, 10])
  const poses = Array.from({ length: 15 }, (_, index) => ({ point: [index, 0.3, 3] as [number, number, number] }))
  for (let index = 0; index < 15; index++) fireAt(vfx, [index * 1.5 - 10, 0, 0], { radius: 0.3 + (index % 4) * 0.15, life: 3600, smoke: 1.2 })
  for (const pose of poses) fireAt(vfx, pose.point, { radius: 0.4, life: 3600, smoke: 0.6 }, () => pose)
  return {
    vfx,
    frame: (at) => {
      for (let index = 0; index < poses.length; index++) poses[index]!.point[0] = index + Math.sin(at * 0.02 + index)
      vfx.update(1 / 60)
    },
  }
}

/** Most a frame of thirty fires may take here (ms): measured 0.3 to 0.6 ms on the reference machine under load; four times that is a regression, not noise. */
const THIRTY_FIRES_MS = 2.5
/**
 * Most stepping thirty fires may make per frame (bytes). 6.3 kB a frame when every flame and puff of smoke built a record of its numbers (`emitFlames`, `emitSmoke`);
 * about 2 kB measured since they fill one in place: what is left is V8's boxing of the numbers a fire steps with (`updateFires`, `spawnPuff`), not a record a frame.
 */
const THIRTY_FIRES_BYTES = 2600

describe('criterion 5: thirty fires at once', () => {
  it(`a frame of thirty fires (half on moving things) and their smoke steps in under ${THIRTY_FIRES_MS} ms`, () => {
    const { vfx, frame } = thirtyFires()
    for (let at = 0; at < 1200; at++) frame(at)
    expect(vfx.stats().fires).toBe(30)
    expect(vfx.stats().puffs).toBeGreaterThan(300)
    const times: number[] = []
    for (let at = 0; at < 600; at++) {
      const start = performance.now()
      frame(1200 + at)
      times.push(performance.now() - start)
    }
    times.sort((a, b) => a - b)
    const median = times[times.length >> 1]!
    console.log(JSON.stringify({ name: 'thirty-fires', medianMs: Number(median.toFixed(3)), puffs: vfx.stats().puffs }))
    expect(median).toBeLessThan(THIRTY_FIRES_MS)
  })

  it(`stepping thirty fires makes under ${THIRTY_FIRES_BYTES} bytes a frame, garbage included`, { timeout: 60000 }, async () => {
    const { vfx, frame } = thirtyFires()
    for (let at = 0; at < 3000; at++) frame(at)
    const session = new Session()
    session.connect()
    await session.post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
    for (let at = 0; at < 600; at++) frame(3000 + at)
    const { profile } = await session.post('HeapProfiler.stopSampling')
    session.disconnect()
    const perFrame = stepBytes(profile.head as unknown as ProfileNode) / 600
    expect(vfx.stats().fires).toBe(30)
    console.log(JSON.stringify({ name: 'thirty-fires-allocations', bytesPerFrame: Math.round(perFrame) }))
    expect(perFrame).toBeLessThan(THIRTY_FIRES_BYTES)
  })
})
