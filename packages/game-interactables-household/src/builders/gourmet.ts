import type { Vec3 } from '@adatechnology/game-interactables'
import type { Ctx } from '../ctx'
import { HANDLE, hingedDoor, shell } from '../parts'
import { mix, round3 } from '../util'
import { DIRTY_DISHES, KITCHEN_BASIN_DEPTH, WASHING_THINGS, basinContents, counterWithBasin, drainboardSpots, layOnFloor, pipes, tap, washDishes } from './kitchen'
import { BRICK_SIZE } from '../destruction'
import { bricks } from './outdoor'

/** Height of the counter top, metres (the kitchen's), and of the charcoal bed's tray over the floor of the grill section. */
const TOP = 0.9
/** The base is ten courses of the standard brick, the chamber's walls three over the slab. */
const BASE_HEIGHT = 10 * BRICK_SIZE[1]
const SLAB = 0.02
const WALL = 0.1
const CHAMBER_TOP = round3(BASE_HEIGHT + SLAB + 3 * BRICK_SIZE[1])
/** The grate stands this far over the bed's tray, metres. */
const GRATE_RISE = 0.12
/** The basin section is this share of the width, within these bounds (metres): the small counter keeps a bowl and a drainboard, the large one a bigger cabinet. */
const BASIN_SECTION_SHARE = 0.45
const BASIN_SECTION_MIN = 0.9
const BASIN_SECTION_MAX = 1.2

/**
 * The gourmet counter of a garden or a leisure area: a masonry counter with a steel sink bowl and its tap on the left, over a cabinet with its door, and a built-in
 * charcoal grill on the right (the barbecue's burner, fuel, grate and fire), both under one stone top. The sink washes and gives water to drink like the kitchen's; the
 * grill is lit and put out like the barbecue's.
 */
export function gourmetCounter(c: Ctx): void {
  const { hw, hd } = c
  const brick = c.main(0xa5533a)
  const zf = hd - HANDLE
  const basinWidth = round3(Math.min(BASIN_SECTION_MAX, Math.max(BASIN_SECTION_MIN, c.w * BASIN_SECTION_SHARE)))
  const sx = round3(-hw + basinWidth)
  sinkSection(c, { x0: -hw, x1: round3(sx - 0.0015), zf })
  grillSection(c, { x0: sx, x1: hw, zf, brick })
  c.add('damage', { target: 'self', kind: 'masonry', hp: 400 })
}

type SectionParams = { readonly x0: number; readonly x1: number; readonly zf: number }

/** The cabinet with the bowl, the tap, the drainboard and the dishes, from `x0` to `x1`. */
function sinkSection(c: Ctx, { x0, x1, zf }: SectionParams): void {
  const { hd } = c
  const body = c.wood(0xcdb690)
  const front = c.accent(0xd8d0c0)
  const lining = mix(body, 0xffffff, 0.55)
  const t = 0.02
  const zr = zf - t - 0.003
  const sh = shell(c, { x0, x1, y0: 0.1, y1: TOP - 0.04, z0: -hd, z1: zr, color: body, inner: lining, t: 0.018, noTop: true })
  c.b('wood', x0 + 0.01, 0, -hd + 0.03, x1 - 0.01, 0.1, zr - 0.04, 0x3a3836)
  const bx0 = round3(x0 + 0.08)
  const bx1 = round3(bx0 + Math.min(0.5, (x1 - x0) * 0.5))
  const bz0 = round3(-hd * 0.65)
  const bz1 = round3(hd * 0.45)
  const basin = counterWithBasin(c, { top: TOP, bx0, bx1, bz0, bz1, depth: KITCHEN_BASIN_DEPTH, counter: 0x8a8a88, steel: true, x0, x1 })
  const tapX = (bx0 + bx1) / 2
  tap(c, tapX, TOP, -hd + 0.07, 'tap', 'tap_handle', basin)
  const rackZ0 = bz0 + 0.04
  washDishes(c, basin, drainboardSpots(bx1 + 0.06, x1 - 0.05, rackZ0, rackZ0 + 6 * 0.07 + 0.012, TOP + 0.005))
  // the detergent, the sponge and a clean glass on the counter behind the dishes' rack; what does not fit stays in the bowl, after the dishes
  const behind = { x0: round3(bx1 + 0.02), x1: round3(x1 - 0.02), z0: -hd, z1: round3(bz0) }
  const onCounter = layOnFloor({ ...behind, y: TOP }, WASHING_THINGS)
  c.container({ id: 'counter', from: [behind.x0, TOP, behind.z0], to: [behind.x1, round3(TOP + 0.3), behind.z1], slots: onCounter.slots, contents: onCounter.contents })
  basinContents(c, basin, [{ things: [...DIRTY_DISHES, ...onCounter.left] }])
  pipes(c, tapX, TOP - KITCHEN_BASIN_DEPTH, (bz0 + bz1) / 2)
  hingedDoor(c, { id: 'door', x0: x0 + 0.003, x1: x1 - 0.003, y0: 0.103, y1: TOP - 0.043, zf, t, side: 'left', color: front, inner: lining, handle: 'bar_v', handleLen: 0.22, label: 'prompt.door' })
  c.container({
    id: 'under_sink', access: 'door', from: [sh.ix0, sh.iy0, sh.iz0], to: [sh.ix1, sh.iy1, sh.iz1],
    slots: c.row(sh.ix0 + 0.02, sh.ix1 - 0.02, sh.iy0, (sh.iz0 + sh.iz1) / 2, 1, [0.5, 0.45, 0.45]), loot: 'under_sink',
  })
}

type GrillParams = SectionParams & { readonly brick: number }

/** The brick base, the fire chamber with its tray of charcoal and its grate, from `x0` to `x1`: the barbecue's grill without its hood and counter. */
function grillSection(c: Ctx, { x0, x1, zf, brick }: GrillParams): void {
  const { hd, h } = c
  const slabTop = BASE_HEIGHT + SLAB
  bricks(c, x0, 0, -hd, x1, BASE_HEIGHT, zf, brick)
  c.b('metal', x0 + 0.15, 0.12, zf - 0.002, x0 + 0.45, 0.3, zf + 0.006, 0x2a2a2c) // ash door recess
  c.b('metal', x0 + 0.18, 0.15, zf + 0.006, x0 + 0.42, 0.27, zf + 0.009, 0x3a3a3e)
  c.b('metal', x0 + 0.27, 0.2, zf + 0.009, x0 + 0.33, 0.22, zf + 0.02, 0xb4b8bc)
  c.b('plain', x0, BASE_HEIGHT, -hd, x1, slabTop, zf + 0.01, 0xd8d2c4)
  bricks(c, x0, slabTop, -hd, x1, CHAMBER_TOP, -hd + WALL, brick)
  bricks(c, x0, slabTop, -hd + WALL, x0 + WALL, CHAMBER_TOP, zf - 0.04, brick)
  bricks(c, x1 - WALL, slabTop, -hd + WALL, x1, CHAMBER_TOP, zf - 0.04, brick)
  const ix0 = x0 + WALL
  const ix1 = x1 - WALL
  const iz0 = -hd + WALL
  const iz1 = zf - 0.06
  c.b('metal', ix0, slabTop, iz0, ix1, slabTop + 0.03, iz1, 0x3a3c40)
  c.b('metal', ix0, slabTop + 0.03, iz0, ix1, slabTop + 0.05, iz0 + 0.015, 0x4a4c50)
  for (let i = 0; i < 10; i++) {
    const px = ix0 + 0.05 + c.rnd() * (ix1 - ix0 - 0.14)
    const pz = iz0 + 0.05 + c.rnd() * (iz1 - iz0 - 0.14)
    const size = 0.04 + c.rnd() * 0.04
    // each lump sinks 1.4 mm more and stands 1.7 mm taller than the one before: no two bottoms or tops share a plane (CLAUDE.md §13)
    const sink = 0.001 + i * 0.0014
    c.b('plain', px, slabTop + 0.03 - sink, pz, px + size, slabTop + 0.062 + i * 0.0017, pz + size, c.rnd() < 0.3 ? 0x555555 : 0x1c1c1e, c.rnd() * 3, 0, 0)
  }
  const grateY = slabTop + GRATE_RISE
  for (const side of [-1, 1]) c.b('metal', side < 0 ? ix0 : ix1 - 0.015, grateY - 0.02, iz0, side < 0 ? ix0 + 0.015 : ix1, grateY, iz1, 0x2a2c30)
  const bars = Math.round((iz1 - iz0) / 0.035)
  for (let i = 0; i <= bars; i++) {
    const z = iz0 + (i * (iz1 - iz0 - 0.006)) / bars
    c.b('metal', ix0 + 0.015, grateY, z, ix1 - 0.015, grateY + 0.008, z + 0.006, 0x3a3c40)
  }
  for (const x of [ix0 + 0.03, ix1 - 0.045, (ix0 + ix1) / 2]) c.b('metal', x, grateY - 0.008, iz0, x + 0.015, grateY, iz1, 0x2a2c30)
  // over the grate: what the hand holds goes on it to grill (meat, corn, bread)
  const grateZ = (iz0 + iz1) / 2
  c.container({ id: 'grate', from: [ix0 + 0.02, grateY + 0.008, iz0 + 0.02], to: [ix1 - 0.02, grateY + 0.1, iz1 - 0.02], slots: c.row(ix0 + 0.06, ix1 - 0.06, grateY + 0.008, grateZ, 3, [0.18, 0.1, round3(iz1 - iz0 - 0.06)]) })
  c.add('uses', { id: 'grill', do: 'put_in', container: 'grate', label: 'use.grill' })
  c.add('fuels', { id: 'charcoal', kind: 'charcoal', capacity: 4, level: 4 })
  const bed: Vec3 = [round3((ix0 + ix1) / 2), round3(slabTop + 0.05), round3((iz0 + iz1) / 2)]
  c.add('burners', { id: 'coal', pos: bed, fuel: 'charcoal', rate: 0.0004, needsIgnition: true })
  c.add('emitters', { id: 'coal_fire', kind: 'fire', pos: bed, dir: [0, 1, 0], source: 'coal', size: 0.35 })
  c.add('emitters', { id: 'coal_smoke', kind: 'smoke', pos: [bed[0], round3(h + 0.02), round3(-hd + 0.2)], dir: [0, 1, 0], source: 'coal', size: 0.3 })
  c.interact('ignite_coal', [bed[0], bed[1] + 0.2, zf], { do: 'ignite', burner: 'coal' }, 'prompt.bbq_ignite', 1.6)
  c.interact('toggle_coal', [round3(bed[0] + 0.25), bed[1] + 0.2, zf], { do: 'toggle_burner', burner: 'coal' }, 'prompt.bbq', 1.6)
}
