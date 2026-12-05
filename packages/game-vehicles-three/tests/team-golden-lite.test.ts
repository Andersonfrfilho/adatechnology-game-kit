import { defaultVehicleFleet } from './default-fleet'
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createVehicleKit, legacyZoneId } from '@adatechnology/game-vehicles'
import { installFleet, legacyVehicleSeeds } from '@adatechnology/game-vehicles-fleet'
import { createVehiclesThree } from '../src'
import { fakeDocument } from './fake-dom'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import golden from './fixtures/team-golden/lite.json'
import doorGlass from './fixtures/team-golden/lite-door-glass.json'

/* the builds are long synchronous loops: let the worker report between tests */
afterEach(() => new Promise((resolve) => setImmediate(resolve)))

/** Where `tools/vehicles-catalog/src/record-lite.ts` ran the team's Frota Leve (three r160, seed 7); the same names in English here. */
const CLASS_NAMES: Record<string, string> = { pintura: 'paint', acabamento: 'trim', metal: 'metal', vidro: 'glass', luz: 'light', placa: 'plate' }
const MATERIALS: Record<string, string> = { metal: 'metal', vidro: 'glass', borracha: 'rubber', combustivel: 'fuel' }
const PARTS: Record<string, string> = { porta: 'door', capo: 'hood', tampa: 'lid', parachoque: 'bumper', parabrisa: 'windshield', janela: 'window', lanterna: 'taillight', farol: 'headlight', roda: 'wheel', tanque: 'fuel_tank' }
const SIDES: Record<string, string> = { centro: 'center', esquerdo: 'left', direito: 'right' }

const round = (x: number): number => Math.round(x * 1e4) / 1e4

function fnv(values: ArrayLike<number>): string {
  let h = 2166136261
  for (let i = 0; i < values.length; i++) {
    const v = Math.round(values[i] * 1e4)
    h ^= v & 0xffff
    h = Math.imul(h, 16777619)
    h ^= (v >> 16) & 0xffff
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

const kit = createVehicleKit({ THREE, document: fakeDocument, locale: 'pt-BR' })
installFleet(kit)
const vehicles = createVehiclesThree(THREE, { kit, fleet: defaultVehicleFleet() })
const idOf = (pageKey: string): string => Object.keys(legacyVehicleSeeds).find((id) => legacyVehicleSeeds[id] === pageKey) as string
/** One vehicle of the team's page as it was recorded: colour, triangles, draw calls, size, pruned pieces, the fused classes and the damageable boxes. */
interface GoldenVehicle {
  color: unknown
  tris: number
  drawCalls: number
  L: number
  W: number
  H: number
  pruned: number
  classes: Record<string, unknown>
  damageables: { material: string; zone: string; part: string; side: string; min: number[]; max: number[] }[]
}
const entries = Object.entries(golden.vehicles as unknown as Record<string, GoldenVehicle>)

// Owner decision (2026-11-12, CLAUDE.md §13): a part drawn flush with another z-fights, so it now sits 1-3 mm off it or stops where the other begins (the spokes of a wheel, one behind the other).
// The triangles, draw calls, size, damageable boxes and the vertex and index count of every class stay the page's; only the positions of the flush parts moved, so the vertex hash differs.
const Z_FIGHTING_FIXES: ReadonlySet<string> = new Set(['hatch', 'seda', 'picape', 'suv', 'van', 'leopardo', 'moto', 'trator', 'lancha', 'heli', 'onibus'])
// Owner decision (2026-11-28): the window over a door ends with the door (doorGlassSplits in game-vehicles), so on these models the door's window is
// divided at its edge and the part of it behind the door is a fixed pane or the body. Their triangles, fused classes and damageable boxes are the ones recorded
// after that change (fixtures/team-golden/lite-door-glass.json, written by `UPDATE_DOOR_GLASS=1`); the size and colour stay the page's.
// Same review, second round: the hatch's headliner follows its roof, which slopes down to the rear glass (it stood through it), in one bent piece.
// Owner request (2026-11-29): the gaps round the doors, hood, lid and fuel door are thin threads a little darker than the paint, and the hood has its gap
// on the body, so their draw calls are the ones recorded after that change too (the hatch's high quality draws one more: the hood's gap).
// Owner's review of the sedan (2026-12-03): the wheel well's lining follows the arch's wall and its rounded edge (it was a cylinder 4 cm behind the
// wall, and the well showed the body's paint): 480 triangles more on every model with arches cut in its shell, so the pickup's, the bus's and the
// van's triangles and fused classes are recorded the same way.
// Owner's review of the sedan (2026-12-04): a hood's opening has a dark flange round it under the gap (`makeHood`), so a look down the gap ends on it,
// not in the engine bay: the tank's engine deck is such a hood, 168 triangles more in its fused trim, recorded the same way.
const DOOR_GLASS_FIXES: ReadonlySet<string> = new Set(['hatch', 'seda', 'suv', 'picape', 'onibus', 'van', 'leopardo'])
const AFTER_DOOR_GLASS = doorGlass as unknown as Record<string, { classes?: Record<string, unknown>; damageables?: unknown[]; triangles?: number; drawCalls?: number }>
const RECORD_DOOR_GLASS = process.env.UPDATE_DOOR_GLASS === '1'
const recorded: Record<string, { classes?: Record<string, unknown>; damageables?: unknown[]; triangles?: number; drawCalls?: number }> = {}
const record = (name: string, key: 'classes' | 'damageables' | 'triangles' | 'drawCalls', value: Record<string, unknown> | unknown[] | number): void => {
  recorded[name] = { ...recorded[name], [key]: value }
  writeFileSync(join(process.cwd(), 'tests/fixtures/team-golden/lite-door-glass.json'), `${JSON.stringify(recorded, null, 1)}\n`)
}
const withoutHash = (classes: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(classes).map(([cls, value]) => [cls, { ...(value as object), hash: undefined }]))

describe('team golden: Frota Leve, light and high quality', () => {
  it.each(entries)('%s has the same triangles, draw calls, size and colour as the page', (name, want) => {
    const [pageKey, quality] = name.split(':') as [string, 'lite' | 'high']
    const built = vehicles.build(idOf(pageKey), { quality, seed: golden.seed })
    expect(built.color).toBe(want.color)
    const doorGlass = DOOR_GLASS_FIXES.has(pageKey)
    if (doorGlass && RECORD_DOOR_GLASS) record(name, 'triangles', built.triangles)
    else expect(built.triangles, 'triangles').toBe(doorGlass && AFTER_DOOR_GLASS[name]?.triangles !== undefined ? AFTER_DOOR_GLASS[name].triangles : want.tris)
    if (doorGlass && RECORD_DOOR_GLASS) record(name, 'drawCalls', built.drawCalls)
    else expect(built.drawCalls, 'draw calls').toBe(doorGlass && AFTER_DOOR_GLASS[name]?.drawCalls !== undefined ? AFTER_DOOR_GLASS[name].drawCalls : want.drawCalls)
    expect([built.length, built.width, built.height]).toEqual([want.L, want.W, want.H])
    expect(built.pruned, 'pruned pieces').toBe(want.pruned)
    built.dispose()
  })

  it.each(entries.filter(([name]) => name.endsWith(':lite')))('%s fuses into the same six classes with the same vertices', (name, want) => {
    const built = vehicles.build(idOf(name.split(':')[0] as string), { quality: 'lite', seed: golden.seed })
    const got: Record<string, unknown> = {}
    built.group.traverse((obj) => {
      const m = obj as THREE.Mesh
      if (m.isMesh) got[m.name] = { vertices: m.geometry.attributes.position.count, indices: m.geometry.index!.count, hash: fnv(m.geometry.attributes.position.array) }
    })
    const expected = Object.fromEntries(Object.entries(want.classes).map(([cls, value]) => [CLASS_NAMES[cls], value]))
    const pageKey = name.split(':')[0] as string
    if (DOOR_GLASS_FIXES.has(pageKey) && RECORD_DOOR_GLASS) record(name, 'classes', got)
    else if (DOOR_GLASS_FIXES.has(pageKey)) expect(got).toEqual(AFTER_DOOR_GLASS[name]?.classes)
    else if (Z_FIGHTING_FIXES.has(pageKey)) expect(withoutHash(got)).toEqual(withoutHash(expected))
    else expect(got).toEqual(expected)
    built.dispose()
  })

  it.each(entries)('%s lists the same damageable boxes as the page', (name, want) => {
    const [pageKey, quality] = name.split(':') as [string, 'lite' | 'high']
    const built = vehicles.build(idOf(pageKey), { quality, seed: golden.seed })
    const vehicle = built.context ?? kit.build(idOf(pageKey), 'intact')
    const zones = new Map<string, string>(vehicle.zones.map((z) => [z.id, legacyZoneId(z)]))
    const got = built.damageables.map((d) => ({
      material: d.material,
      zone: zones.get(d.zone),
      part: d.part,
      side: d.side,
      min: [d.box.min.x, d.box.min.y, d.box.min.z].map(round),
      max: [d.box.max.x, d.box.max.y, d.box.max.z].map(round),
    }))
    const expected = want.damageables.map((d) => ({ material: MATERIALS[d.material], zone: d.zone, part: PARTS[d.part], side: SIDES[d.side], min: d.min, max: d.max }))
    if (DOOR_GLASS_FIXES.has(pageKey) && RECORD_DOOR_GLASS) record(name, 'damageables', got)
    else if (DOOR_GLASS_FIXES.has(pageKey) && AFTER_DOOR_GLASS[name]) expect(got).toEqual(AFTER_DOOR_GLASS[name].damageables)
    else expect(got).toEqual(expected)
    built.dispose()
  })
})
