import type { BasinSpec, ItemStack, SlotSpec, Vec3 } from '@adatechnology/game-interactables'
import { handUseOf } from '@adatechnology/game-items'
import { GOODS_ITEMS } from '@adatechnology/game-items-goods'
import type { LathePoint } from '@adatechnology/game-props3d'
import type { Ctx } from '../ctx'
import { HANDLE, dropDoor, hingedDoor, shell } from '../parts'
import { mix, round3, shade } from '../util'

/** The gap a stove leaves to the wall behind it, metres: its gas hose runs in it, never through the wall. */
export const STOVE_WALL_GAP = 0.04

const STEEL = 0xb4b8bc

/**
 * Grams of soap a hand wash rubs off a bar: about a third of a gram to half a gram, a quarter of what lathering the whole body takes (the bar's usual dose in the
 * catalogue, 1.5 g, is that of the shower).
 */
export const HAND_WASH_SOAP_GRAMS = 0.4

/** The seconds a washing use plays for (its scrub, its rinse): the length of the body's hand use that plays it, so the foam and the rinse follow the clip. */
export function scrubSecondsOf(clip: string): number {
  const use = handUseOf(clip)
  if (!use) throw new Error(`No hand use for the washing clip ${clip}`)
  return use.duration
}
export const CHROME = 0xd2d6da

/** What a sink washes as dishes: the tableware and cookware of the goods catalogue (game-items-goods ids). */
export const DISHES: readonly string[] = ['plate', 'bowl', 'cup', 'wine_glass', 'cutlery', 'knife', 'pot', 'pan']
/** Washing dishes needs detergent (a dose each wash) and a sponge at hand. */
const DISH_NEEDS: readonly string[] = ['detergent', 'sponge']

/** How dirty the dishes a sink starts with are, 0 clean to 1 caked: the plate of a meal, the cup of a coffee, the cutlery used with them. */
const DIRTY_PLATE = 0.8
const DIRTY_CUP = 0.5
const DIRTY_CUTLERY = 0.6

/** A thing a sink starts with and its footprint [w, h, d]. */
export type Laid = { readonly stack: ItemStack; readonly size: Vec3 }

/** The size of a goods catalogue item, [w, h, d] metres: the catalogue's own, never a copy (an id the catalogue lacks fails here, when the pack is made). */
function goodsSize(id: string): Vec3 {
  const item = GOODS_ITEMS.find((candidate) => candidate.id === id)
  if (!item) throw new Error(`game-interactables-household: the sinks lay "${id}", which the goods catalogue does not have`)
  return [item.size[0], item.size[1], item.size[2]]
}

/** A stack of the goods catalogue laid in its own size. */
const laid = (type: string, data?: Record<string, unknown>): Laid => ({ stack: { type, qty: 1, ...(data ? { data } : {}) }, size: goodsSize(type) })
/** Gap kept round each thing laid on a floor, metres. */
const LAY_GAP = 0.005

/**
 * Lays `things` on the flat floor from (x0, z0) to (x1, z1) at height `y`, in rows along x from the back: each in turn where it fits, the ones that do not fit
 * answered in `left` (a small sink holds fewer things). Pure: answers the slots and the stacks, in the same order.
 */
export function layOnFloor(area: { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number; readonly y: number }, things: readonly Laid[]): { slots: SlotSpec[]; contents: ItemStack[]; left: Laid[] } {
  const slots: SlotSpec[] = []
  const contents: ItemStack[] = []
  const left: Laid[] = []
  let x = area.x0
  let z = area.z0
  let row = 0
  const fits = (w: number, d: number, atX: number, atZ: number): boolean => atX + w + 2 * LAY_GAP <= area.x1 + 1e-9 && atZ + d + 2 * LAY_GAP <= area.z1 + 1e-9
  for (const thing of things) {
    const [w, h, d] = thing.size
    if (!fits(w, d, x, z) && fits(w, d, area.x0, z + row)) [x, z, row] = [area.x0, z + row, 0]
    if (!fits(w, d, x, z)) {
      left.push(thing)
      continue
    }
    const { stack } = thing
    slots.push({ pos: [round3(x + LAY_GAP + w / 2), round3(area.y), round3(z + LAY_GAP + d / 2)], max: [w, h, d] })
    contents.push(stack)
    x += w + 2 * LAY_GAP
    row = Math.max(row, d + 2 * LAY_GAP)
  }
  return { slots, contents, left }
}

/** The dishes of a meal left in a sink's bowl, dirty. */
export const DIRTY_DISHES: readonly Laid[] = [
  laid('plate', { dirt: DIRTY_PLATE }),
  laid('cup', { dirt: DIRTY_CUP }),
  laid('cutlery', { dirt: DIRTY_CUTLERY }),
]
/** What washing up takes, and a clean glass to drink from. */
export const WASHING_THINGS: readonly Laid[] = [
  laid('detergent'),
  laid('sponge'),
  laid('cup'),
]

type FloorArea = { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number }

/**
 * An open container over the floor of a sink's bowl (`basin`) holding what lies in it, the same things in every room that builds the sink: each group of `things`
 * laid on its own part of the floor (the whole floor when left out).
 */
export function basinContents(c: Ctx, basin: BasinSpec, groups: ReadonlyArray<{ readonly things: readonly Laid[]; readonly area?: FloorArea }>): Laid[] {
  const laid = groups.map(({ things, area }) => layOnFloor({ ...(area ?? { x0: basin.from[0], x1: basin.to[0], z0: basin.from[2], z1: basin.to[2] }), y: basin.from[1] }, things))
  c.container({ id: 'in_basin', from: [...basin.from], to: [...basin.to], slots: laid.flatMap((l) => l.slots), contents: laid.flatMap((l) => l.contents) })
  return laid.flatMap((l) => l.left)
}

/** Washing up at the sink's tap: the dirty dishes in `basin` go clean onto the `rack` spots, one after the other. */
export function washDishes(c: Ctx, basin: BasinSpec, rack: Vec3[]): void {
  c.add('uses', {
    id: 'wash_dishes', do: 'wash', fixture: 'tap', surface: 'dishes', clip: 'wash_dishes', label: 'use.wash_dishes',
    needs: [...DISH_NEEDS], dose: { need: 0 }, dishes: { ids: [...DISHES], basin: basin.id, rack }, rinse: { clip: 'rinse_dish', seconds: scrubSecondsOf('rinse_dish') },
  })
}

/**
 * Kitchen / bathroom tap: base, stem, curved spout toward +z and a lever part. Returns the outlet position.
 * `y` is the counter top the tap stands on; `basin` the bowl under it, where its stream lands.
 */
export function tap(c: Ctx, x: number, y: number, z: number, id: string, partId: string, basin: BasinSpec): Vec3 {
  c.cyl('metal', x, y - 0.002, z, 0.03, 0.022, STEEL, 'cyl') // sunk 2 mm, so its foot never lies on a rim or counter face
  c.cyl('metal', x, y + 0.02, z, 0.017, 0.19, CHROME, 'cyl') // ends inside the head, not on its top
  c.cyl('metal', x, y + 0.2, z, 0.021, 0.02, STEEL, 'cyl')
  c.b('metal', x - 0.015, y + 0.205, z, x + 0.015, y + 0.235, z + 0.015, CHROME)
  c.b('metal', x - 0.014, y + 0.205, z + 0.015, x + 0.014, y + 0.235, z + 0.19, CHROME)
  c.cyl('metal', x, y + 0.185, z + 0.18, 0.016, 0.03, STEEL, 'cyl')
  // lever on the side of the stem
  c.part(
    partId,
    [x, y + 0.12, z],
    { kind: 'knob', axis: [0, 1, 0], angle: 0.9 },
    () => {
      c.b('metal', x - 0.015, y + 0.115, z - 0.015, x + 0.015, y + 0.125, z + 0.015, STEEL)
      c.b('metal', x + 0.01, y + 0.118, z - 0.008, x + 0.08, y + 0.134, z + 0.008, CHROME)
    },
    { label: 'prompt.tap', at: false, noSweep: true },
  )
  const outlet: Vec3 = [round3(x), round3(y + 0.185), round3(z + 0.18)]
  c.add('fixtures', { id, kind: 'tap', outlet, dir: [0, -1, 0], flow: 7, part: partId, tank: 'auto' })
  c.add('emitters', { id: `${id}_water`, kind: 'water', pos: outlet, dir: [0, -1, 0], source: id, size: 0.02, ...streamInto(basin, outlet) })
  c.interact(`use_${id}`, [round3(x + 0.05), round3(y + 0.126), round3(z)], { do: 'toggle_fixture', fixture: id }, 'prompt.tap', 1.3)
  // every tap gives water to drink: in the vessel the hand holds, or from the cupped hands with both hands free
  c.add('uses', { id: `drink_${id}`, do: 'drink', from: 'vessel', fixture: id, clip: 'drink', fillClip: 'fill_cup', label: 'use.drink_water' })
  c.add('uses', { id: `drink_hands_${id}`, do: 'drink', from: 'hands', fixture: id, clip: 'drink_cupped_hands', label: 'use.drink_from_hands' })
  return outlet
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Stove
// ---------------------------------------------------------------------------------------------------------------------------------

export function stove(c: Ctx): void {
  const { hw, hd, h } = c
  const body = c.main(0xe6e8ea)
  const zf = hd - HANDLE
  const dt = 0.04
  const zb = zf - dt - 0.003
  const top = h - 0.05
  // body: side panels, back, plinth, cooktop plate
  c.b('plain', -hw, 0.04, -hd, -hw + 0.02, top, zf, body)
  c.b('plain', hw - 0.02, 0.04, -hd, hw, top, zf, body)
  c.b('plain', -hw + 0.02, 0.04, -hd, hw - 0.02, top, -hd + 0.015, shade(body, 0.85))
  c.b('plain', -hw + 0.01, 0, -hd + 0.02, hw - 0.01, 0.04, zf - 0.03, 0x2c2e30)
  c.b('metal', -hw, top, -hd, hw, h - 0.025, zf + 0.004, 0x9ea3a8) // stainless cooktop plate
  c.b('metal', -hw + 0.006, h - 0.025, -hd + 0.006, hw - 0.006, h - 0.02, zf - 0.002, 0xb4b8bc)
  // oven cavity (dark liner so the open door shows depth)
  const ox0 = -hw + 0.04
  const ox1 = hw - 0.04
  const oy0 = 0.1
  const oy1 = 0.7
  c.b('plain', ox0, oy0, -hd + 0.03, ox1, oy0 + 0.01, zb, 0x55575a)
  c.b('plain', ox0, oy1 - 0.01, -hd + 0.03, ox1, oy1, zb, 0x55575a)
  c.b('plain', ox0, oy0 + 0.01, -hd + 0.03, ox0 + 0.01, oy1 - 0.01, zb, 0x68696c)
  c.b('plain', ox1 - 0.01, oy0 + 0.01, -hd + 0.03, ox1, oy1 - 0.01, zb, 0x68696c)
  c.b('plain', ox0 + 0.01, oy0 + 0.01, -hd + 0.03, ox1 - 0.01, oy1 - 0.01, -hd + 0.04, 0x6e6f72)
  for (const y of [0.28, 0.46]) c.b('metal', ox0 + 0.01, y, -hd + 0.04, ox1 - 0.01, y + 0.006, zb - 0.03, 0x9a9ea2) // racks
  // front panel strip above the oven door
  c.b('plain', -hw + 0.02, oy1 + 0.003, zb, hw - 0.02, top, zf, body)
  c.b('plain', -hw + 0.02, oy1 + 0.005, zf - 0.004, hw - 0.02, oy1 + 0.012, zf + 0.002, shade(body, 0.8)) // 2 mm proud of the strip (CLAUDE.md §13)
  // oven door hinged at the bottom
  dropDoor(c, {
    id: 'oven_door', x0: -hw + 0.012, x1: hw - 0.012, y0: 0.045, y1: oy1 - 0.004, zf, t: dt, color: shade(body, 0.95), inner: 0x8a8c90, angle: 1.5, handle: 'bar_h', handleLen: 0.4, label: 'prompt.oven_door',
    extra: () => {
      // window: dark glass framed by a raised bezel
      c.b('plain', -hw + 0.07, 0.15, zf - 0.002, hw - 0.07, 0.56, zf + 0.002, shade(body, 0.8))
      c.plane('glass', 0, 0.355, zf + 0.0045, c.w - 0.2, 0.36, 0x1c1e22) // 2.5 mm in front of the bezel
    },
  })
  // burners + knobs
  const bx = [-0.14, 0.14]
  const bz = [-hd * 0.35, hd * 0.25]
  const topY = h - 0.02
  let n = 0
  const knobXs = [-0.2, -0.1, 0.0, 0.1, 0.2].map((v) => v * (c.w / 0.6))
  const rate = 0.00006
  for (const z of bz) {
    for (const x of bx) {
      n++
      const bid = `burner_${n}`
      const big = n === 1 || n === 4
      const r = big ? 0.062 : 0.048
      c.cyl('metal', x, topY, z, r + 0.012, 0.006, 0x1c1c1e, 'cyl')
      c.cyl('metal', x, topY + 0.006, z, r * 0.62, 0.012, 0x2e2e32, 'cyl')
      c.cyl('metal', x, topY + 0.015, z, r * 0.4, 0.006, 0x8a8c90, 'cyl')
      // grate over every burner: two crossing bars and a rim
      for (const s of [-1, 1]) {
        c.b('metal', x - r - 0.03, topY + 0.02, z + s * r - 0.006, x + r + 0.03, topY + 0.032, z + s * r + 0.006, 0x222224)
        c.b('metal', x + s * r - 0.006, topY + 0.018, z - r - 0.03, x + s * r + 0.006, topY + 0.03, z + r + 0.03, 0x222224) // 2 mm lower where the bars cross
      }
      const knobId = `knob_${n}`
      const kx = knobXs[n - 1]
      c.part(knobId, [kx, 0.81, zf], { kind: 'knob', axis: [0, 0, 1], angle: -2.0 }, () => knob(c, kx, 0.81, zf), { label: 'prompt.stove_knob', at: false, noSweep: true, radius: 0.9 })
      c.add('burners', { id: bid, pos: [x, round3(topY + 0.02), z], part: knobId, fuel: 'auto', rate })
      c.add('emitters', { id: `${bid}_flame`, kind: 'flame', pos: [x, round3(topY + 0.02), z], dir: [0, 1, 0], source: bid, size: r })
      c.interact(`use_${bid}`, [kx, 0.81, zf + HANDLE], { do: 'toggle_burner', burner: bid }, 'prompt.stove_burner', 0.9)
    }
  }
  // oven knob (fifth)
  const ok = knobXs[4]
  c.part('knob_oven', [ok, 0.81, zf], { kind: 'knob', axis: [0, 0, 1], angle: -2.0 }, () => knob(c, ok, 0.81, zf), { label: 'prompt.stove_knob', at: false, noSweep: true, radius: 0.9 })
  c.add('burners', { id: 'oven', pos: [0, 0.13, -0.05], part: 'knob_oven', fuel: 'auto', rate: rate * 2 })
  c.add('emitters', { id: 'oven_flame', kind: 'flame', pos: [0, 0.13, -0.05], dir: [0, 1, 0], source: 'oven', size: 0.1 })
  c.interact('use_oven', [ok, 0.81, zf + HANDLE], { do: 'toggle_burner', burner: 'oven' }, 'prompt.stove_oven', 0.9)
  // gas hose from the inlet at the back down to the valve on the wall behind the stove, inside the gap the stove leaves to the wall (the house that
  // places the stove runs it on to its cylinder: `connections.cylinderAt`)
  c.add('wires', {
    id: 'gas_hose', kind: 'cable', radius: 0.008,
    points: [[round3(hw - 0.08), 0.18, -hd], [round3(hw - 0.08), 0.1, round3(-hd - STOVE_WALL_GAP)], [round3(hw - 0.14), 0.04, round3(-hd - STOVE_WALL_GAP)]],
  })
  c.add('damage', { target: 'oven_door', kind: 'glass', hp: 30 })
}

/** Stove knob drawn at (x, y) on the front face z = zf; part frame handled by the caller. */
function knob(c: Ctx, x: number, y: number, zf: number): void {
  c.rod('plain', 'z', x, y, zf + 0.008, 0.009, 0.016, 0x2a2a2c, 'cyl6')
  c.rod('plain', 'z', x, y, zf + 0.0205, 0.0195, 0.013, 0x1e1e20)
  c.rod('plain', 'z', x, y, zf + 0.0275, 0.0145, 0.003, 0x3c3c40)
  c.b('plain', x - 0.0025, y + 0.002, zf + 0.027, x + 0.0025, y + 0.0185, zf + 0.029, 0xe8e8e8) // pointer
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Gas bottle
// ---------------------------------------------------------------------------------------------------------------------------------

export function gasBottle(c: Ctx): void {
  const g = c.region.gas
  const R = Math.min(g.diameter, c.w, c.d) / 2
  const H = Math.min(g.height, c.h)
  const col = Number.parseInt(g.color.replace('#', ''), 16)
  c.cyl('metal', 0, 0, 0, R * 0.9, 0.03, 0x4a4c50, 'cyl') // foot ring
  c.cyl('metal', 0, 0.025, 0, R * 0.98, 0.02, shade(col, 0.8), 'sphere')
  c.cyl('metal', 0, 0.035, 0, R, H - 0.035 - 0.17, col, 'cyl')
  c.cyl('metal', 0, 0.035 + (H - 0.205) * 0.55, 0, R + 0.002, 0.05, 0xf0ece0, 'cyl') // label band
  c.cyl('metal', 0, H - 0.29, 0, R, 0.24, col, 'sphere') // shoulder
  // protective guard: four posts and a top ring
  const gr = 0.085
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.b('metal', sx * gr - 0.008, H - 0.16, sz * gr - 0.008, sx * gr + 0.008, H - 0.03, sz * gr + 0.008, shade(col, 0.7))
  c.b('metal', -gr - 0.008, H - 0.034, -gr - 0.008, gr + 0.008, H - 0.022, -gr + 0.008, shade(col, 0.7))
  c.b('metal', -gr - 0.008, H - 0.034, gr - 0.008, gr + 0.008, H - 0.022, gr + 0.008, shade(col, 0.7))
  c.b('metal', -gr - 0.008, H - 0.034, -gr + 0.008, -gr + 0.008, H - 0.022, gr - 0.008, shade(col, 0.7))
  c.b('metal', gr - 0.008, H - 0.034, -gr + 0.008, gr + 0.008, H - 0.022, gr - 0.008, shade(col, 0.7))
  // neck + valve
  c.cyl('metal', 0, H - 0.17, 0, 0.032, 0.1, 0xc8a24a, 'cyl')
  c.cyl('metal', 0, H - 0.075, 0, 0.022, 0.03, 0x9c7c32, 'cyl6')
  c.b('metal', 0.02, H - 0.1, -0.012, 0.075, H - 0.072, 0.012, 0xb08a34) // outlet spigot toward +x, its top 2 mm under the neck's
  c.part(
    'valve',
    [0, H - 0.045, 0],
    { kind: 'knob', axis: [0, 1, 0], angle: 1.6 },
    () => {
      c.cyl('metal', 0, H - 0.045, 0, 0.01, 0.025, 0x8a6a2a, 'cyl6')
      c.b('metal', -0.04, H - 0.022, -0.009, 0.04, H - 0.012, 0.009, 0xd8d8dc)
      c.b('metal', -0.009, H - 0.022, -0.04, 0.009, H - 0.012, 0.04, 0xd8d8dc)
    },
    { label: 'prompt.gas_valve', at: false, noSweep: true, radius: 1.0 },
  )
  c.add('fuels', { id: 'gas', kind: 'gas', capacity: g.capacityKg, level: g.capacityKg, valve: 'valve' })
  c.add('damage', { target: 'gas', kind: 'gas', hp: 40 })
  // Steel cylinder of liquefied gas: ~0.54 kg per litre of liquid. It ruptures in a fire (BLEVE) and leaks gas through punctures.
  c.spec.destruction = {
    material: 'steel',
    joint: 'weld',
    explodes: { energy: Math.round(g.capacityKg * 46000), radius: 8, atC: 250 },
    contains: { fluid: 'gas', liters: Math.round(g.capacityKg / 0.54), pressurized: true },
  }
  c.interact('use_gas', [0, H, 0], { do: 'toggle_fuel', fuel: 'gas' }, 'prompt.gas_valve', 1.0, c.M.requires)
  c.spec.colliders = []
  c.collider('body', -R, 0, -R, R, H, R)
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Sinks
// ---------------------------------------------------------------------------------------------------------------------------------

interface SinkOptions {
  /** Cabinet height (counter top). */
  top: number
  /** Basin x range and z range at the top. */
  bx0: number
  bx1: number
  bz0: number
  bz1: number
  depth: number
  counter: number
  steel: boolean
  /** The x range of the counter slab round the bowl: the whole width of the object when left out (a counter that shares the object with a grill is narrower). */
  x0?: number
  x1?: number
}

/**
 * Where a stream from `outlet` straight down lands in a basin: it falls to the basin's floor, no shorter (it would end in the air over the water) and no longer
 * (through the basin), and the basin's walls round that point catch what splashes.
 */
function streamInto(basin: BasinSpec, outlet: Vec3): { reach: number; bowl: { radius: number; depth: number } } {
  const [x, , z] = outlet
  const radius = Math.max(0.01, Math.min(x - basin.from[0], basin.to[0] - x, z - basin.from[2], basin.to[2] - z))
  return { reach: round3(outlet[1] - basin.from[1]), bowl: { radius: round3(radius), depth: round3(basin.to[1] - basin.from[1]) } }
}

/** Draws the counter and its basin, says the basin (`basins`) and answers it. */
export function counterWithBasin(c: Ctx, o: SinkOptions): BasinSpec {
  const { hw, hd } = c
  const y0 = o.top - 0.04
  const zf = hd - HANDLE + 0.02
  const col = o.counter
  // the hole is cut to the basin's outer walls (1 cm), so the basin walls' inner faces never lie on the counter's cut faces
  const g = 0.01
  c.b('wood', o.x0 ?? -hw, y0, -hd, o.bx0 - g, o.top, zf, col)
  c.b('wood', o.bx1 + g, y0, -hd, o.x1 ?? hw, o.top, zf, col)
  c.b('wood', o.bx0 - g, y0, -hd, o.bx1 + g, o.top, o.bz0 - g, col)
  c.b('wood', o.bx0 - g, y0, o.bz1 + g, o.bx1 + g, o.top, zf, col)
  const wall = o.steel ? 0xc4c8cc : 0xf4f6f6
  const floor = o.steel ? 0xaeb2b6 : 0xe6e9ea
  const mat = o.steel ? 'metal' : 'plain'
  const yb = o.top - o.depth
  c.b(mat, o.bx0 - 0.01, yb, o.bz0 - 0.01, o.bx1 + 0.01, yb + 0.01, o.bz1 + 0.01, floor)
  c.b(mat, o.bx0 - 0.01, yb + 0.01, o.bz0 - 0.01, o.bx0, o.top - 0.001, o.bz1 + 0.01, wall)
  c.b(mat, o.bx1, yb + 0.01, o.bz0 - 0.01, o.bx1 + 0.01, o.top - 0.001, o.bz1 + 0.01, wall)
  c.b(mat, o.bx0, yb + 0.01, o.bz0 - 0.01, o.bx1, o.top - 0.001, o.bz0, shade(wall, 0.95))
  c.b(mat, o.bx0, yb + 0.01, o.bz1, o.bx1, o.top - 0.001, o.bz1 + 0.01, shade(wall, 1.03))
  c.cyl('metal', (o.bx0 + o.bx1) / 2, yb + 0.01, (o.bz0 + o.bz1) / 2, 0.035, 0.004, 0x6a6e72, 'cyl')
  // rim
  c.b(mat, o.bx0 - 0.02, o.top, o.bz0 - 0.02, o.bx1 + 0.02, o.top + 0.004, o.bz0, wall)
  c.b(mat, o.bx0 - 0.02, o.top, o.bz1, o.bx1 + 0.02, o.top + 0.004, o.bz1 + 0.02, wall)
  c.b(mat, o.bx0 - 0.02, o.top, o.bz0, o.bx0, o.top + 0.004, o.bz1, wall)
  c.b(mat, o.bx1, o.top, o.bz0, o.bx1 + 0.02, o.top + 0.004, o.bz1, wall)
  const basin: BasinSpec = { id: 'basin', from: [round3(o.bx0), round3(yb + 0.01), round3(o.bz0)], to: [round3(o.bx1), round3(o.top), round3(o.bz1)] }
  c.add('basins', basin)
  return basin
}

/** Spots on a flat drainboard from `x0` to `x1` and `z0` to `z1` at height `y`: two rows of three, front row first. */
export function drainboardSpots(x0: number, x1: number, z0: number, z1: number, y: number): Vec3[] {
  const spots: Vec3[] = []
  for (const k of [0.7, 0.3]) for (const j of [0.2, 0.5, 0.8]) spots.push([round3(x0 + (x1 - x0) * j), round3(y), round3(z0 + (z1 - z0) * k)])
  return spots
}

/** Drain pipe from the basin down to a trap and back to the wall. `z` is where the drain leaves the basin. */
/**
 * The drain under a basin: the tailpiece down from the drain at the middle of its bottom (`bottom`, the underside of the basin's floor), the trap and the arm back
 * to the wall. The tailpiece ends under the basin's floor: up to the counter's height it stood 2 to 8 cm out of the bowl behind the drain.
 */
/** Depth of the kitchen sink's and the bathroom basin's bowls, metres. */
export const KITCHEN_BASIN_DEPTH = 0.2
const BATHROOM_BASIN_DEPTH = 0.14
/** The tailpiece stops this far under the basin's floor, metres (its top never on the floor's underside). */
const TAILPIECE_GAP = 0.002

export function pipes(c: Ctx, x: number, bottom: number, z: number): void {
  const wall = -c.hd + 0.002 // into the back panel, past the plinth's back face
  // a drain hangs from the basin and the wall it is screwed to: it holds neither up
  c.fitting(() => {
    c.cyl('metal', x, 0.2, z, 0.02, bottom - 0.2 - TAILPIECE_GAP, 0xc8ccd0, 'cyl6')
    c.rod('plain', 'x', x + 0.06, 0.2, z, 0.02, 0.14, 0xe8e8e8, 'cyl6')
    c.cyl('plain', x + 0.13, 0.07, z, 0.022, 0.15, 0xe8e8e8, 'cyl6') // trap riser: fatter than the pipes it joins, so their flats never meet
    c.rod('plain', 'z', x + 0.13, 0.09, (z + wall) / 2, 0.02, z - wall, 0xe8e8e8, 'cyl6')
  })
}

export function sinkKitchen(c: Ctx): void {
  const { hw, hd } = c
  const body = c.wood(0xcdb690)
  const front = c.main(0xe4dccb)
  const lining = mix(body, 0xffffff, 0.55)
  const top = 0.9
  const zf = hd - HANDLE
  const t = 0.02
  const zr = zf - t - 0.003
  const sh = shell(c, { x0: -hw, x1: hw, y0: 0.1, y1: top - 0.04, z0: -hd, z1: zr, color: body, inner: lining, t: 0.018, noTop: true })
  c.b('wood', -hw + 0.01, 0, -hd + 0.03, hw - 0.01, 0.1, zr - 0.04, 0x3a3836)
  const bx0 = -hw * 0.62
  const bx1 = -hw * 0.05
  const bz0 = -hd * 0.65
  const bz1 = hd * 0.45
  const basin = counterWithBasin(c, { top, bx0, bx1, bz0, bz1, depth: KITCHEN_BASIN_DEPTH, counter: 0x7c7a78, steel: true })
  // drainboard grooves on the right; the washed dishes go on it, one spot after the other along it
  for (let i = 0; i < 7; i++) c.b('metal', bx1 + 0.06, top, bz0 + 0.04 + i * 0.07, hw - 0.06, top + 0.004, bz0 + 0.052 + i * 0.07, 0x9a9ea2)
  tap(c, (bx0 + bx1) / 2, top, -hd + 0.07, 'tap', 'tap_handle', basin)
  washDishes(c, basin, drainboardSpots(bx1 + 0.06, hw - 0.06, bz0 + 0.04, bz0 + 0.04 + 6 * 0.07 + 0.012, top + 0.005))
  // the dishes of a meal left in the bowl, and on the counter at the left the detergent, the sponge and a clean glass to drink from
  const counter = { x0: -hw, x1: round3(bx0 - 0.01), z0: -hd, z1: zf }
  const onCounter = layOnFloor({ ...counter, y: top }, WASHING_THINGS)
  c.container({ id: 'counter', from: [counter.x0, top, counter.z0], to: [counter.x1, round3(top + 0.3), counter.z1], slots: onCounter.slots, contents: onCounter.contents })
  // a counter too narrow for the sponge (a 60 cm sink) leaves it in the bowl, after the dishes
  basinContents(c, basin, [{ things: [...DIRTY_DISHES, ...onCounter.left] }])
  pipes(c, (bx0 + bx1) / 2, top - KITCHEN_BASIN_DEPTH, (bz0 + bz1) / 2)
  // doors
  const mid = 0.0015
  hingedDoor(c, { id: 'door_1', x0: -hw + 0.003, x1: -mid, y0: 0.103, y1: top - 0.043, zf, t, side: 'left', color: front, inner: lining, handle: 'bar_v', handleLen: 0.22, label: 'prompt.door' })
  hingedDoor(c, { id: 'door_2', x0: mid, x1: hw - 0.003, y0: 0.103, y1: top - 0.043, zf, t, side: 'right', color: front, inner: lining, handle: 'bar_v', handleLen: 0.22, label: 'prompt.door' })
  const sx0 = 0.05
  const sx1 = sh.ix1 - 0.01
  c.container({
    id: 'under_sink', access: 'door_2', from: [sx0, sh.iy0, sh.iz0], to: [sx1, sh.iy1, sh.iz1],
    slots: c.row(sx0, sx1, sh.iy0, (sh.iz0 + sh.iz1) / 2, 1, [0.5, 0.45, 0.45]), loot: 'under_sink',
  })
}

export function sinkBathroom(c: Ctx): void {
  const { hw, hd } = c
  const body = c.main(0xeceff0)
  const lining = 0xf6f8f8
  const top = 0.8
  const zf = hd - HANDLE
  const t = 0.02
  const zr = zf - t - 0.003
  const sh = shell(c, { x0: -hw, x1: hw, y0: 0.08, y1: top - 0.04, z0: -hd, z1: zr, color: body, inner: lining, t: 0.016, noTop: true, material: 'plain' })
  c.b('plain', -hw + 0.01, 0, -hd + 0.03, hw - 0.01, 0.08, zr - 0.04, 0x3a3836)
  const bz0 = -hd * 0.5
  const bz1 = hd * 0.55
  const basin = counterWithBasin(c, { top, bx0: -hw * 0.6, bx1: hw * 0.6, bz0, bz1, depth: BATHROOM_BASIN_DEPTH, counter: 0xe9e4da, steel: false })
  c.b('plain', -hw, top, -hd, hw, top + 0.08, -hd + 0.015, 0xe9e4da) // backsplash lip
  tap(c, 0, top, -hd + 0.07, 'tap', 'tap_handle', basin)
  pipes(c, 0, top - BATHROOM_BASIN_DEPTH, (bz0 + bz1) / 2)
  hingedDoor(c, { id: 'door', x0: -hw + 0.003, x1: hw - 0.003, y0: 0.083, y1: top - 0.043, zf, t, side: c.M.hinge ?? 'left', color: body, inner: lining, style: 'flat', handle: 'knob', label: 'prompt.door' })
  c.container({
    id: 'under_sink', access: 'door', from: [sh.ix0, sh.iy0, sh.iz0], to: [sh.ix1, sh.iy1, sh.iz1],
    slots: c.row(sh.ix0 + 0.15, sh.ix1 - 0.01, sh.iy0, (sh.iz0 + sh.iz1) / 2, 1, [0.3, 0.4, 0.3]), loot: 'under_sink',
  })
  washbasinCounter(c, top, hw * 0.6)
  // at the tap: the use opens it, washes and rinses, and closes it again
  c.add('uses', { id: 'wash_hands', do: 'wash', fixture: 'tap', surface: 'hands', clip: 'wash_hands', label: 'use.wash_hands', needs: ['soap'], dose: { need: 0, amount: HAND_WASH_SOAP_GRAMS }, scrubSeconds: scrubSecondsOf('wash_hands') })
  c.add('uses', { id: 'brush_teeth', do: 'wash', fixture: 'tap', surface: 'mouth', clip: 'brush_teeth', label: 'use.brush_teeth', needs: ['toothbrush', 'toothpaste'], dose: { need: 1 }, scrubSeconds: scrubSecondsOf('brush_teeth') })
}

/**
 * What a washbasin always has on its counter, around the bowl (`basinEdge`, its half width): the bar of soap at the front left, the toothbrush and the toothpaste
 * laid side by side at the front right, and a cup for water behind the bowl, left of the tap. An open container with explicit contents, so every room that builds
 * the washbasin shows the same items, drawn by its contents view and taken with the hand like anything on a shelf; each lies on the counter itself, so taking one
 * leaves nothing in the air.
 */
function washbasinCounter(c: Ctx, top: number, basinEdge: number): void {
  const { hw, hd } = c
  const side = round3((basinEdge + hw) / 2)
  c.container({
    id: 'counter', from: [-hw, top, -hd], to: [hw, top + 0.12, hd],
    slots: [
      { pos: [-side, top, 0], max: [0.1, 0.04, 0.1] },
      { pos: [round3(side - 0.025), top, 0.02], max: [0.03, 0.03, 0.19], lay: 'z' },
      { pos: [round3(side + 0.028), top, 0.02], max: [0.045, 0.04, 0.19], lay: 'z' },
      { pos: [round3(-basinEdge + 0.01), top, round3(-hd + 0.065)], max: [0.09, 0.1, 0.09] },
    ],
    contents: [{ type: 'soap', qty: 1 }, { type: 'toothbrush', qty: 1 }, { type: 'toothpaste', qty: 1 }, { type: 'cup', qty: 1 }],
  })
}

/**
 * The shower's corner shelf on the back wall, at the left, below the accent strip and between the grout rails: a tiled ledge with the bar of soap and the shampoo
 * on it, an open container with explicit contents (the same in every room that builds the shower).
 */
function showerShelf(c: Ctx): void {
  const { hw, hd } = c
  const y = 0.85
  const x0 = -hw + 0.033
  const x1 = round3(x0 + 0.3)
  const z0 = -hd + 0.033
  const z1 = round3(z0 + 0.13)
  c.b('plain', x0, y - 0.025, z0, x1, y, z1, 0xe6e9ea)
  c.container({
    id: 'shelf', from: [x0, y, z0], to: [x1, y + 0.25, z1],
    slots: [
      { pos: [round3(x0 + 0.07), y, round3((z0 + z1) / 2)], max: [0.1, 0.04, 0.06] },
      { pos: [round3(x0 + 0.2), y, round3((z0 + z1) / 2)], max: [0.07, 0.21, 0.05] },
    ],
    contents: [{ type: 'soap', qty: 1 }, { type: 'shampoo', qty: 1 }],
  })
}

export function utilitySink(c: Ctx): void {
  const { hw, hd } = c
  const tubTop = 0.88
  const wall = 0xcfd1d0
  const bw = c.w - 0.04
  // legs and a frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) c.b('metal', sx * (hw - 0.04) - 0.02, 0, sz * (hd - 0.04) - 0.02, sx * (hw - 0.04) + 0.02, tubTop - 0.32, sz * (hd - 0.04) + 0.02, 0x6a6e72) // legs end inside the frame
  c.b('metal', -hw, tubTop - 0.34, -hd, hw, tubTop - 0.3, hd, 0x6a6e72)
  // deep tub: bottom, four walls, lighter inside
  const x0 = -bw / 2
  const x1 = bw / 2
  const z0 = -hd + 0.02
  const z1 = hd - 0.02 - 0.0
  c.b('plain', x0, tubTop - 0.3, z0, x1, tubTop - 0.28, z1, wall)
  c.b('plain', x0, tubTop - 0.28, z0, x0 + 0.03, tubTop, z1, shade(wall, 0.92))
  c.b('plain', x1 - 0.03, tubTop - 0.28, z0, x1, tubTop, z1, shade(wall, 0.92))
  c.b('plain', x0 + 0.03, tubTop - 0.28, z0, x1 - 0.03, tubTop + 0.08, z0 + 0.03, shade(wall, 0.88))
  c.b('plain', x0 + 0.03, tubTop - 0.28, z1 - 0.03, x1 - 0.03, tubTop, z1, shade(wall, 0.95))
  c.b('plain', x0 + 0.03, tubTop - 0.278, z0 + 0.03, x1 - 0.03, tubTop - 0.276, z1 - 0.03, 0xeceeee) // inner floor
  c.cyl('metal', 0, tubTop - 0.276, 0, 0.035, 0.004, 0x6a6e72, 'cyl')
  // washboard at the front, slanted
  c.b('plain', x0 + 0.04, tubTop - 0.27, z1 - 0.2, x0 + 0.04 + (x1 - x0) * 0.4, tubTop - 0.1, z1 - 0.06, 0xdadddc, 0, 0.5)
  const tub: BasinSpec = { id: 'basin', from: [round3(x0 + 0.03), round3(tubTop - 0.276), round3(z0 + 0.03)], to: [round3(x1 - 0.03), tubTop, round3(z1 - 0.03)] }
  c.add('basins', tub)
  tap(c, 0, tubTop + 0.08, -hd + 0.08, 'tap', 'tap_handle', tub)
  // a laundry tub has no drainboard: the washed dishes drain standing on its floor, at the end away from the washboard
  washDishes(c, tub, drainboardSpots(round3(x1 - 0.03 - (x1 - x0) * 0.4) + 0.01, round3(x1 - 0.05), round3(z0 + 0.05), round3(z1 - 0.23), round3(tubTop - 0.276 + 0.005)))
  // no counter round a laundry tub: a plate and a cup left dirty in it at the back, the detergent, the sponge and a clean glass at its front, clear of the rack
  const rackX = round3(x1 - 0.03 - (x1 - x0) * 0.4)
  const washboardZ = round3(z1 - 0.2)
  basinContents(c, tub, [
    { things: DIRTY_DISHES.slice(0, 2), area: { x0: tub.from[0], x1: rackX, z0: tub.from[2], z1: washboardZ } },
    { things: WASHING_THINGS, area: { x0: round3(x0 + 0.04 + (x1 - x0) * 0.4), x1: tub.to[0], z0: washboardZ, z1: tub.to[2] } },
  ])
  c.add('fixtures', { id: 'basin', kind: 'utility_sink', outlet: [0, round3(tubTop - 0.1), 0], dir: [0, -1, 0], flow: 12, tank: 'auto' })
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Shower, toilet
// ---------------------------------------------------------------------------------------------------------------------------------

/** Width of the shower's door, metres: a person walks in through it (the test room's body is 0.6 m across, and the walker keeps 2 cm off each side). */
const SHOWER_DOOR = 0.72

export function shower(c: Ctx): void {
  const { hw, hd, h } = c
  const tile = c.main(0xe6e9ea)
  // tray with a raised rim and a slightly lower drain area
  c.b('plain', -hw, 0.001, -hd, hw, 0.07, hd, 0xf1f3f3)
  c.b('plain', -hw + 0.06, 0.07, -hd + 0.06, hw - 0.06, 0.072, hd - 0.06, 0xdfe3e4)
  c.cyl('metal', 0, 0.072, 0, 0.05, 0.004, STEEL, 'cyl')
  for (let i = 0; i < 4; i++) c.b('plain', -0.04, 0.076, -0.03 + i * 0.02, 0.04, 0.078, -0.022 + i * 0.02, 0x6a6e72)
  // tiled walls (back and left) with a darker grout line pattern
  c.b('plain', -hw, 0.07, -hd, hw, h, -hd + 0.03, tile)
  c.b('plain', -hw, 0.07, -hd + 0.03, -hw + 0.03, h, hd - 0.05, tile)
  // aluminum frame: top rails and the post; grout, strip and rails stop at the post (CLAUDE.md §13)
  const f = 0.02
  for (let y = 0.4; y < h - 0.2; y += 0.3) {
    c.b('plain', -hw + 0.03, y, -hd + 0.03, hw - f, y + 0.006, -hd + 0.033, 0xc2c6c8)
    c.b('plain', -hw + 0.03, y, -hd + 0.033, -hw + 0.033, y + 0.006, hd - 0.05, 0xc2c6c8)
  }
  c.b('plain', -hw + 0.03, 1.0, -hd + 0.033, hw - f, 1.12, -hd + 0.036, 0x8aa6b4) // accent strip
  c.b('metal', -hw + 0.03, h - f, hd - 0.05, hw - f, h, hd, 0xc4c8cc)
  c.b('metal', hw - f, 0.07, -hd + 0.03, hw, h, hd, 0xc4c8cc)
  c.b('metal', -hw + 0.03, h - f, -hd + 0.03, hw - f, h, -hd + 0.04, 0xc4c8cc)
  // shower head on an arm, valve on the back wall
  const hy = 1.95
  c.b('metal', -0.015, hy, -hd + 0.03, 0.015, hy + 0.02, -hd + 0.2, CHROME)
  c.cyl('metal', 0, hy - 0.02, -hd + 0.2, 0.075, 0.03, 0xe8eaec, 'cyl')
  c.cyl('metal', 0, hy - 0.026, -hd + 0.2, 0.06, 0.006, 0x9a9ea2, 'cyl')
  c.part('valve', [0.25, 1.1, -hd + 0.03], { kind: 'knob', axis: [0, 0, 1], angle: 1.7 }, () => {
    c.rod('metal', 'z', 0.25, 1.1, -hd + 0.04, 0.03, 0.02, STEEL)
    c.b('metal', 0.25 - 0.005, 1.1 - 0.035, -hd + 0.05, 0.25 + 0.005, 1.1 + 0.035, -hd + 0.06, CHROME)
  }, { label: 'prompt.shower', at: false, noSweep: true, radius: 1.3 })
  const outlet: Vec3 = [0, hy - 0.03, round3(-hd + 0.2)]
  c.add('fixtures', { id: 'shower', kind: 'shower', outlet, dir: [0, -1, 0.15], flow: 9, part: 'valve', tank: 'auto', heater: 'heater' })
  c.add('devices', { id: 'heater', kind: 'heater', watts: 5500, circuit: c.M.circuit ?? 'shower' })
  c.add('emitters', { id: 'shower_water', kind: 'water', pos: outlet, dir: [0, -1, 0.15], source: 'shower', size: 0.35 })
  c.add('emitters', { id: 'shower_steam', kind: 'steam', pos: [0, 1.4, 0], dir: [0, 1, 0], source: 'shower', size: 0.8 })
  c.interact('use_shower', [0.25, 1.1, -hd + 0.08], { do: 'toggle_fixture', fixture: 'shower' }, 'prompt.shower', 1.3)
  showerShelf(c)
  // washing under the running shower, with the soap and the shampoo of the shelf (or the hand); the shower stays as the player left it
  c.add('uses', { id: 'lather_body', do: 'wash', fixture: 'shower', surface: 'body', clip: 'lather_body', label: 'use.lather_body', needs: ['soap'], dose: { need: 0 }, opensFixture: false, requiresFlowing: true, scrubSeconds: scrubSecondsOf('lather_body') })
  c.add('uses', { id: 'shampoo_hair', do: 'wash', fixture: 'shower', surface: 'hair', clip: 'shampoo_hair', label: 'use.shampoo_hair', needs: ['shampoo'], dose: { need: 0 }, opensFixture: false, requiresFlowing: true, scrubSeconds: scrubSecondsOf('shampoo_hair') })
  // glass: a narrow fixed panel at the front-left, the side panel on the right and a door hinged on the fixed panel's edge that swings out a body's width
  // (SHOWER_DOOR) to walk in through (soft, never colliders)
  const gl = 0xbfdbe6
  const zFront = hd - 0.015
  const gh = h - 0.1
  const gy = 0.075
  const dx1 = hw - 0.034 // the door's free edge stops 2 mm short of the side panel
  const hingeX = round3(Math.max(-hw + 0.05, dx1 - SHOWER_DOOR))
  const dw = dx1 - hingeX
  if (hingeX - (-hw + 0.03) > 0.02) {
    c.b('glass', -hw + 0.03, gy, zFront - 0.004, hingeX - 0.004, gy + gh, zFront + 0.004, gl)
    c.add('soft', { id: 'glass_fixed', kind: 'panel', anchor: [round3((-hw + 0.03 + hingeX) / 2), round3(gy + gh), zFront], size: [round3(hingeX + hw - 0.03), round3(gh), 0.01], stiffness: 18, damping: 6, maxAngle: 0.2, wind: 0 })
  }
  c.b('glass', hw - 0.032, gy, -hd + 0.03, hw - 0.024, gy + gh, hd - 0.05, gl)
  c.part(
    'glass_door', [hingeX, gy, zFront], { kind: 'hinge', axis: [0, 1, 0], angle: -1.6 },
    () => {
      // the glass sits 2 mm inside its frame at the ends and the bottom/top (CLAUDE.md §13)
      c.b('glass', hingeX + 0.002, gy + 0.002, zFront - 0.004, dx1 - 0.002, gy + gh - 0.002, zFront + 0.004, gl)
      c.b('metal', hingeX, gy, zFront - 0.008, dx1, gy + 0.015, zFront + 0.008, 0xc4c8cc)
      c.b('metal', hingeX, gy + gh - 0.015, zFront - 0.008, dx1, gy + gh, zFront + 0.008, 0xc4c8cc)
      c.b('metal', dx1 - 0.04, gy + gh * 0.45, zFront + 0.008, dx1 - 0.02, gy + gh * 0.45 + 0.3, zFront + 0.028, 0xc4c8cc) // grip
    },
    { label: 'prompt.glass_door', at: [round3(dx1 - 0.03), 1.0, round3(zFront + 0.03)] },
  )
  c.add('soft', { id: 'glass_door', kind: 'panel', anchor: [round3((hingeX + dx1) / 2), round3(gy + gh), zFront], size: [round3(dw), round3(gh), 0.01], stiffness: 18, damping: 6, maxAngle: 0.35, wind: 0, part: 'glass_door' })
  c.add('damage', { target: 'glass_door', kind: 'glass', hp: 25 })
  // the tiled walls and the glass block a body; the door only while it is shut (open, a person walks in)
  c.spec.colliders = []
  c.collider('wall_back', -hw, 0, -hd, hw, h, -hd + 0.03)
  c.collider('wall_left', -hw, 0, -hd + 0.03, -hw + 0.03, h, hd - 0.05)
  c.collider('glass_side', hw - 0.032, 0, -hd + 0.03, hw, h, hd)
  if (hingeX - (-hw + 0.03) > 0.02) c.collider('glass_fixed', -hw + 0.03, 0, zFront - 0.004, hingeX - 0.004, h, zFront + 0.004)
  c.add('colliders', { id: 'glass_door', center: [round3((hingeX + dx1) / 2), round3(h / 2), round3(zFront)], half: [round3(dw / 2), round3(h / 2), 0.004], part: 'glass_door', offWhenOpen: true })
}

/** How far the flush button goes down when pressed, metres (of its 12 mm over the lid). */
const FLUSH_TRAVEL = 0.008

/** The toilet bowl's axis (z) and its profile (`[r, y]`): up outside from the floor to the rim, down inside to the bottom of the trap. */
const BOWL_Z = 0.12
const BOWL_PROFILE: readonly LathePoint[] = [
  [0, 0], [0.12, 0], [0.11, 0.16], [0.15, 0.24], [0.185, 0.31], [0.19, 0.36], [0.19, 0.4],
  [0.15, 0.4], [0.145, 0.37], [0.12, 0.32], [0.08, 0.28], [0.04, 0.255], [0, 0.25],
]
/** The seat: a ring 2.5 cm thick over the rim, open over the bowl. */
const SEAT_PROFILE: readonly LathePoint[] = [[0.135, 0.4], [0.2, 0.4], [0.2, 0.425], [0.135, 0.425], [0.135, 0.4]]

export function toilet(c: Ctx): void {
  const { hd } = c
  const w = c.main(0xf4f5f4)
  const sh = shade(w, 0.94)
  // pedestal and bowl: one hollow solid of revolution round the seat's axis (z 0.12), up outside from the floor and down inside to the bottom of the trap, so
  // the bowl is open and the water and the flush show inside it
  c.lathe('plain', 0, 0, BOWL_Z, BOWL_PROFILE, w)
  // the back block stays 2 mm inside the rim's top and ends inside the bowl's wall, short of its opening (CLAUDE.md §13)
  c.b('plain', -0.17, 0.362, -0.2, 0.17, 0.398, -0.04, sh)
  // cistern
  const ty = 0.42
  const th = 0.8 - ty - 0.025
  c.b('plain', -0.19, ty, -hd, 0.19, ty + th, -hd + 0.2, w)
  c.b('plain', -0.195, ty + th, -hd - 0.0, 0.195, ty + th + 0.025, -hd + 0.205, sh) // lid
  c.b('plain', -0.185, ty + 0.01, -hd + 0.2, 0.185, ty + 0.03, -hd + 0.215, sh)
  // seat ring: a hollow ring over the rim, open over the bowl, hinged at the back with the lid; raised (a man peeing standing) it stands just inside the raised lid
  const seatY = 0.4
  c.part(
    'seat_ring', [0, seatY, -0.05], { kind: 'hinge', axis: [1, 0, 0], angle: -1.55 },
    () => {
      c.lathe('plain', 0, 0, BOWL_Z, SEAT_PROFILE, 0xeef0f0)
      // its hinge block stops 5 mm inside the back block's ends: raised, its ends would turn through their planes (CLAUDE.md §13)
      c.b('plain', -0.165, seatY + 0.002, -0.07, 0.165, seatY + 0.023, -0.03, 0xeef0f0)
    },
    { label: 'prompt.toilet_seat', at: [0.16, seatY + 0.02, 0.2] },
  )
  // lid, hinged at the back of the seat
  c.part(
    'lid', [0, seatY + 0.025, -0.06], { kind: 'hinge', axis: [1, 0, 0], angle: -1.65 },
    () => {
      c.cyl('plain', 0, seatY + 0.027, 0.12, 0.2, 0.012, w, 'cyl')
      c.b('plain', -0.17, seatY + 0.029, -0.07, 0.17, seatY + 0.037, 0.0, w)
      c.cyl('plain', 0, seatY + 0.039, 0.12, 0.17, 0.003, shade(w, 1.02), 'cyl')
    },
    { label: 'prompt.toilet_lid', at: [0, seatY + 0.05, 0.14] },
  )
  // flush button on the cistern lid
  // pressed, the button goes down 8 mm of its 12: its top stays 4 mm over the lid (all the way in, its top would lie on the lid's, the two faces fighting)
  c.part(
    'flush_button', [0, ty + th + 0.025, -hd + 0.1], { kind: 'slide', axis: [0, -1, 0], distance: FLUSH_TRAVEL },
    () => {
      c.cyl('metal', 0, ty + th + 0.025, -hd + 0.1, 0.04, 0.012, 0xd2d6da, 'cyl')
      c.cyl('metal', 0, ty + th + 0.037, -hd + 0.1, 0.03, 0.002, 0xe6eaee, 'cyl')
    },
    { label: 'prompt.flush', at: false, noSweep: true },
  )
  c.add('fixtures', { id: 'flush', kind: 'flush', outlet: [0, 0.36, BOWL_Z], dir: [0, -1, 0], volume: 6, part: 'flush_button', tank: 'auto', cleans: 'bowl' })
  // the bowl's water: a disc in the trap, from the bottom of the bowl to below the rim, as wide as the bowl's inside at the water's level (0.12 at 0.32-0.37 m);
  // under the water's surface it runs into the porcelain, so only the water inside the bowl shows. The flush is water running down from under the rim into the
  // trap, inside the bowl
  // the trap is a Brazilian siphon toilet's: the still water stands 6 cm over the bottom of the trap, 2 cm more primes the siphon, a 5 cm passage, a 6-litre
  // cistern that fills again in 20 s
  const drain = { weir: 0.06, trap: 0.05, carries: 0.5, siphon: 3, prime: 0.02, refill: 20 }
  const bowl: BasinSpec = { id: 'bowl', from: [-0.12, 0.26, BOWL_Z - 0.12], to: [0.12, 0.36, BOWL_Z + 0.12], shape: 'round', soils: true, drain }
  c.add('basins', bowl)
  // sitting on it: the hips over the back of the ring, facing out; up in front of it
  c.add('seats', { id: 'seat', pose: 'sit', pos: [0, round3(seatY + 0.025), 0.06], ry: 0, exit: [0, 0, round3(hd + 0.3)] })
  // what a body leaves in the bowl, which the flush takes down the trap: a man pees standing a step in front of it, the rest sitting on the seat
  const parts = { cover: 'lid', ring: 'seat_ring', seat: 'seat' }
  c.add('uses', { id: 'pee', do: 'relieve', basin: 'bowl', kind: 'urine', label: 'use.relieve.urine', seconds: 8, ...parts, stand: [0, 0, round3(BOWL_Z + 0.5)] })
  c.add('uses', { id: 'poo', do: 'relieve', basin: 'bowl', kind: 'feces', label: 'use.relieve.feces', seconds: 12, ...parts })
  c.add('uses', { id: 'plunge', do: 'plunge', basin: 'bowl', label: 'use.plunge', tool: 'plunger', seconds: 4, stand: [0, 0, round3(BOWL_Z + 0.55)] })
  const rim: Vec3 = [0, 0.385, BOWL_Z]
  c.add('emitters', { id: 'flush_water', kind: 'water', pos: rim, dir: [0, -1, 0], source: 'flush', size: 0.08, ...streamInto(bowl, rim) })
  c.interact('use_flush', [0, ty + th + 0.05, -hd + 0.1], { do: 'toggle_fixture', fixture: 'flush' }, 'prompt.flush')
  c.add('damage', { target: 'self', kind: 'plastic', hp: 60 })
}
