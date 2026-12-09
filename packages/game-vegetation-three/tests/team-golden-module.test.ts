// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import * as GameVegetationMain from '@adatechnology/game-vegetation'
import * as GameVegetationAdapter from '@adatechnology/game-vegetation/three'
import * as GameVegetationSpecies from '@adatechnology/game-vegetation-species'

import { VEGETATION_ITEM_IDS, VEGETATION_SCENARIO_IDS, createVegetationTestModule } from '../src'
import { suiteRoomPhysics } from './support/room-physics'

/**
 * G-veg-module: the Viveiro artifact's own module (`vegetation-module.js`, the global `VegetationTestModule`) runs against the SDK in a test room, and so does the TypeScript port. The 18 specs
 * (parts, joints, shapes, tags) and the 18 sway clips must be equal, and each of the 13 scenarios must give the same checks (pass or fail and the sentence) and the same count of every log line.
 */
vi.setConfig({ testTimeout: 900_000 })
afterEach(() => new Promise((resolve) => setImmediate(resolve)))

const here = dirname(fileURLToPath(import.meta.url))
const html = readFileSync(resolve(here, '../../../specs/001-migracao-entregas-dos-times/artefatos/Bs3p84TFhG1A9YfdXSGZaQ.html'), 'utf8')
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] as string)
const pageCode = scripts.find((s) => s.startsWith('/* vegetacao/sala/vegetation-module.js')) as string
const sdk = { ...GameVegetationMain, ...GameVegetationAdapter }

const stubRenderer = (): never => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as never
}
const makeRoom = (physics: ReturnType<typeof suiteRoomPhysics>): TestRoom => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  return createTestRoom({ physics, THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, debris: { eventBudgetMs: Infinity } })
}

/** The artifact's module, evaluated as the page does: a classic script that sets a global. */
const pageModule = (): ReturnType<typeof createVegetationTestModule> => {
  const fakeWindow: { VegetationTestModule?: { create(options: object): ReturnType<typeof createVegetationTestModule> } } = {}
  new Function('window', pageCode)(fakeWindow)
  return fakeWindow.VegetationTestModule!.create({ GameVegetation: sdk, GameVegetationSpecies }) // the page's classic script sets it
}
const myModule = () => createVegetationTestModule({ locale: 'en', GameVegetation: sdk as never, GameVegetationSpecies: GameVegetationSpecies as never })

// Owner decision (2026-12-07): each crown hangs on the wood it grows on, the trunk keeps its own crown and a fruit hangs from the piece its stalk is in (the plants' destruction spec is
// the SDK's). The artifact hangs a fruit from the first crown it lists and the crowns it lists are not the same, so when a mango is felled or its branch joint cut, the fruit
// and the crowns come off in another order: the same swings and the same checks, a landing, a dent or a detach more or less. The log keeps the same kinds of line and the same swings.
// A room runs every scenario in turn, so what the mango scenarios leave falling lands in the next one that counts (veg_machete_arm: 13 dents against 15 in the room, 13 against 13 alone).
// MACHETE_CASCADE: in the artifact, veg_machete_arm ends in 2 swings by accident: the first swings strike arm5 (in front of the aimed joint), and when it falls (a 15 kg arm, 189 J) it hits
// the stem and opens its 7 joints at once, so the whole crown comes apart. Since a leaning root stands from the soil (the stem moved 6 cm, 10 cm and 2 cm) the arm falls clear of the stem
// and the arm0 joint takes 5 swings (and the player, aiming from high, lands once: action:landing_player). The root of that cascade (a light arm opening every joint of a stem) is left for another PR.
// REAL_MASSES (2026-12-09, PR #786): a plant piece weighs what it is made of (wood and fruit their own volume of their material, leaves 0.4 kg per m3 of crown), where the
// artifact gave every part its box times a guessed fill (wood 0.8 or 0.1, leaves 0.1 of 150 kg/m3, a fruit 15 kg). Measured in this room: the 15 cm trunk 72 to 84 hp (9 to 10
// swings), the 30 cm trunk 208 to 244 hp (25 to 29 swings), the shot mango crown 5879 to 172 hp (294 kg of leaves to 8.6 kg), the dead trunk chars 4% in place of 5%. So a spec keeps
// the artifact's parts but its fill and mass, and a check keeps its pass or fail but those numbers. The falls change with the weights: when the axe opens trunk~branch1, the artifact's
// second swing opened 6 more joints at once (crowns of 424 kg on their branches: 8487 hp of foliage), and their fall gave the impact and fracture lines; now only branch1 and its
// 8 kg crown come off (one landing, 1643 J). The sawn ipe branch lands at 589 J in place of 1600 J, brushes the trunk (a 7 mm dent) and its 1.4 kg crown comes off its flowers.
// The heavier trunks take more swings (each swing is a melee line) and fall otherwise (veg_axe_fells_crown: a landing less, a loosened and a fracture more). These scenarios keep
// the same spawns and tools, and every check must pass. The dead tree's branches carry 8 times the wood they had (fill 0.1 to about 0.8), so none burns out in the 120 s of
// veg_dead_burns_faster (the artifact had 5 burnout lines); the dead trunk still burns and the living one does not.
// FINE_FUEL (2026-12-09, PR #786): leaves burn through their crown at the reaction velocity of a bed of 0.3 mm blades (game-destruction `fineFuelBurnFraction`, Rothermel
// 1972 and Anderson 1969), not by the crown's outer box times a rate fitted to 294 kg of leaves. The shot mango's 8.6 kg crown burns 15 s, and the green wood it hangs on peaks at
// 248 C where the artifact's peaked at 159 C: veg_lighter_ignites_foliage keeps its pass but that peak.
// PLACED_IN_WOOD (2026-12-09, PR #786): the artifact's player lands (action:landing_player) in veg_dead_burns_faster and veg_machete_arm and ours does not, and neither fall is the
// plants' doing. Since the wood stands as solids, `room.look` can put the player's feet where its capsule (0.3 m) is in the wood. Measured frame by frame, alone in a room:
// dead_burns: the artifact aims the lighter from (-4.151, 0.8, -5.849), 8 cm from the dead trunk's bark; the engine pushes the capsule 0.33 m out and 7.8 cm up, then 7.0 cm down
// in one 1/120 s step with nothing under it, and the room reads that step as a fall at 8.42 m/s (logged at t = 16.4 s, when the player is let go); ours aims from (-3.753, 0.8, -6),
// is pushed 15 cm up and stays on its feet. No branch burns out before t = 80 s on either side. machete: the artifact takes 7 swings and from the third aims from above (eye at
// 3.89 m), which stands the feet on the top of the stem at 2.24 m; at t = 7.77 s they slide off it and fall 2.2 m. Ours cuts the arm in 4 swings, all from an eye at 3.34 m, and
// stays on the ground. So the landing is where each module's aim put the player, not the burn or the cut: these two scenarios keep every other line but that one.
const unplaced = (lines: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(lines).filter(([key]) => key !== 'action:landing_player'))
const unweighed = (checks: readonly { label: string; ok: boolean }[]): unknown =>
  checks.map((check) => ({
    ...check,
    label: check.label
      .replace(/\(hp \d+\)/, '(hp _)')
      .replace(/after \d+ swings/, 'after _ swings')
      .replace(/\d+ joint detach\(es\) \(joints open when the trunk/, '_ joint detach(es) (joints open when the trunk')
      .replace(/hp \d+\/\d+/, 'hp _/_')
      .replace(/hp \d+ to \d+/, 'hp _ to _')
      .replace(/dead burning yes, (\d+) C, char \d+%/, 'dead burning yes, $1 C, char _%')
      .replace(/green wood \(trunk and branches\): peak \d+ C/, 'green wood (trunk and branches): peak _ C'),
  }))
const WEIGHED_FALLS: ReadonlySet<string> = new Set(['veg_axe_fells_crown', 'veg_axe_fells_30cm', 'veg_axe_cuts_branch_joint', 'veg_saw_cuts_branch'])
const unburnt = (lines: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(lines).filter(([key]) => key !== 'event:burnout'))
const unswung = (checks: readonly { label: string; ok: boolean }[]): unknown => checks.map((check) => ({ ...check, label: check.label.replace(/after \d+ swing\(s\)/, 'after _ swing(s)') }))
const MANGO_FALL_ORDER: ReadonlySet<string> = new Set(['veg_axe_fells_30cm', 'veg_axe_cuts_branch_joint', 'veg_machete_arm'])
const swingsOnly = (lines: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(lines).filter(([key]) => key === 'action:melee' || key === 'action:tool' || key === 'action:spawn'))
const plain = (value: unknown): unknown => (value === undefined ? null : JSON.parse(JSON.stringify(value)))

const summary = async (room: TestRoom, id: string): Promise<{ checks: { label: string; ok: boolean }[]; lines: Record<string, number> }> => {
  const before = room.log.entries().length
  const scenario = room.scenarios.find((s) => s.id === id)
  if (!scenario) throw new Error(`no scenario ${id}`)
  const report = await room.runScenarios([scenario])
  const lines: Record<string, number> = {}
  for (const entry of room.log.entries().slice(before)) {
    if (entry.channel === 'check') continue
    const key = `${entry.channel}:${entry.type}`
    lines[key] = (lines[key] ?? 0) + 1
  }
  return { checks: report.results[0]!.checks, lines }
}

describe('team golden: the module of the Viveiro artifact against the TypeScript module', () => {
  const roomPair = (): { page: TestRoom; mine: TestRoom } => {
    const page = makeRoom(suiteRoomPhysics())
    const mine = makeRoom(suiteRoomPhysics())
    // the artifact was written for a room whose weapons fire the moment they are taken; the room of the kit has a draw time, so the page's `setTool` waits for it
    const pageSetTool = page.setTool.bind(page)
    page.setTool = (id: string): void => {
      pageSetTool(id)
      page.waitUntilReady()
    }
    page.loadModule(pageModule())
    mine.loadModule(myModule() as never)
    return { page, mine }
  }
  const { page, mine } = roomPair()

  it('has the same 18 items, with the same names, in both languages', () => {
    expect(VEGETATION_ITEM_IDS).toHaveLength(18)
    for (const locale of ['en', 'pt-BR']) {
      const want = pageModule().items(locale).map((item) => [item.id, item.name, item.movable])
      const got = myModule().items(locale).map((item) => [item.id, item.name, item.movable])
      expect(got).toEqual(want)
    }
  })

  it.each([...VEGETATION_ITEM_IDS])('%s has the same pieces, joints, shapes and sway clip', (id) => {
    const want = pageModule().items('en').find((item) => item.id === id)!
    const got = myModule().items('en').find((item) => item.id === id)!
    const wantRoot = want.build(THREE) as { children: { name: string; position: unknown }[] }
    const gotRoot = got.build(THREE) as { children: { name: string; position: unknown }[] }
    // the same meshes, in the same order, at the same places
    expect(gotRoot.children.map((c) => c.name)).toEqual(wantRoot.children.map((c) => c.name))
    expect(plain(gotRoot.children.map((c) => c.position))).toEqual(plain(wantRoot.children.map((c) => c.position)))
    const wantSpec = (want.spec as (root: unknown) => unknown)(wantRoot)
    const gotSpec = (got.spec as (root: unknown) => unknown)(gotRoot)
    // spec of the plants' destruction (2026-12-07, CLAUDE.md §12): a mango hangs from its stalk, and the stalk reaches into the fruit (it ended 3 to 4 cm over it); the
    // rest of the tree stays the artifact's
    const unhung = (spec: unknown): unknown => {
      const s = unweighedSpec(spec) as { parts: { id: string }[]; joints: { a: string; b: string }[] }
      return { ...s, parts: s.parts.filter((part) => !/^fruit/.test(part.id)), joints: s.joints.filter((joint) => !/^fruit/.test(joint.a) && !/^fruit/.test(joint.b)) }
    }
    // the parts' fill and mass are their real weights (see REAL_MASSES above)
    const unweighedSpec = (spec: unknown): unknown => {
      const s = plain(spec) as { parts: Record<string, unknown>[] }
      return { ...s, parts: s.parts.map(({ fill: _fill, mass: _mass, ...part }) => part) }
    }
    // a leaning root (2026-12-09, CLAUDE.md §12: nothing broken floats): the root piece a plant grows from, when it leans, is the box turned about the middle of its centreline, which
    // starts at the soil (the artifact turned it about the middle of the box round it, which left its foot over the soil). Only that part's position moves; its size, turn and every
    // other part, joint and clip stay the artifact's
    const unleaned = (spec: unknown): unknown => {
      const s = spec as { parts: { id: string; rotation?: unknown; position?: unknown }[]; joints: { a: string; b: string }[] }
      const root = s.parts.find((part) => !s.joints.some((joint) => joint.b === part.id))
      return { ...s, parts: s.parts.map((part) => (part === root && part.rotation ? { ...part, position: null } : part)) }
    }
    if (/^mango/.test(id)) expect(unleaned(unhung(gotSpec))).toEqual(unleaned(unhung(wantSpec)))
    else expect(unleaned(unweighedSpec(gotSpec))).toEqual(unleaned(unweighedSpec(wantSpec)))
    expect(plain(got.animations)).toEqual(plain(want.animations))
    expect((wantSpec as { parts: unknown[] }).parts.length).toBeGreaterThan(0)
  })

  it.each(VEGETATION_SCENARIO_IDS.map((id) => [id]))('%s gives the same checks and the same log lines', async (id) => {
    const want = await summary(page, id)
    const got = await summary(mine, id)
    expect(want.checks.length).toBeGreaterThan(0)
    expect(want.checks.filter((check) => !check.ok), 'the artifact fails its own check on this room').toEqual([])
    expect(Object.keys(want.lines).length).toBeGreaterThan(id === 'veg_walk_on_grass' ? 0 : 2)
    // the living mango of the fire scenario hangs its fruit by the stalk now (see above): it warms a degree less, and still does not burn
    const unwarmed = (checks: readonly { label: string; ok: boolean }[]): unknown => checks.map((check) => ({ ...check, label: check.label.replace(/living burning no, \d+ C/, 'living burning no, _ C') }))
    const gotChecks = unweighed(got.checks) as { label: string; ok: boolean }[]
    const wantChecks = unweighed(want.checks) as { label: string; ok: boolean }[]
    if (id === 'veg_dead_burns_faster') expect(unwarmed(gotChecks)).toEqual(unwarmed(wantChecks))
    else if (id === 'veg_machete_arm') expect(unswung(gotChecks)).toEqual(unswung(wantChecks))
    else expect(gotChecks).toEqual(wantChecks)
    if (id === 'veg_machete_arm') {
      // the artifact's 2 swings were an accidental cascade (see MACHETE_CASCADE above): the arm must come off, in as many swings as it takes
      expect(got.checks.every((check) => check.ok)).toBe(true)
      expect(got.lines['action:melee']).toBeGreaterThanOrEqual(1)
      expect({ spawn: got.lines['action:spawn'], tool: got.lines['action:tool'] }).toEqual({ spawn: want.lines['action:spawn'], tool: want.lines['action:tool'] })
      for (const key of Object.keys(unplaced(want.lines))) expect(Object.keys(got.lines), key).toContain(key)
    } else if (WEIGHED_FALLS.has(id)) {
      expect(got.checks.every((check) => check.ok)).toBe(true)
      expect({ spawn: got.lines['action:spawn'], tool: got.lines['action:tool'] }).toEqual({ spawn: want.lines['action:spawn'], tool: want.lines['action:tool'] })
    } else if (id === 'veg_dead_burns_faster') expect(unplaced(unburnt(got.lines))).toEqual(unplaced(unburnt(want.lines)))
    else if (MANGO_FALL_ORDER.has(id)) {
      expect(swingsOnly(got.lines)).toEqual(swingsOnly(want.lines))
      expect(Object.keys(got.lines).sort()).toEqual(Object.keys(want.lines).sort())
    } else expect(got.lines).toEqual(want.lines)
  })
})
