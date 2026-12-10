import type { LathePoint } from '@adatechnology/game-props3d'
import type { Ctx } from '../ctx'
import { plugged } from '../parts'
import { round3, shade } from '../util'

const CONCRETE = 0xc8c4b8
const WATER = 0x6ab8d8
/** The wall of the lower basin: its rim over the floor, its thickness and the top of its floor (metres). */
const RIM_HEIGHT = 0.45
const RIM_THICKNESS = 0.12
const FLOOR_TOP = 0.12
/** The upper bowl: its radius, the height of its rim over its base and the top of its floor. */
const UPPER_RADIUS = 0.45
const UPPER_RIM = 0.1
const UPPER_FLOOR = 0.04
const UPPER_BASE = 0.67
const COLUMN_RADIUS = 0.07
const NOZZLE_RADIUS = 0.1
const NOZZLE_HEIGHT = 0.03
/** The pump's control box on the rim: its size and its distance from the rim's outer edge (metres). */
const BOX_HALF_WIDTH = 0.07
const BOX_HEIGHT = 0.08
const BOX_SETBACK = 0.02
const BOX_DEPTH = 0.08
/** Litres a minute the jet draws while the pump runs. */
const JET_FLOW = 6

/** A round dish of revolution: a floor and a wall `thickness` thick, `rim` over its base, the floor's top `floor` over its base. */
function dishProfile(radius: number, rim: number, thickness: number, floor: number): readonly LathePoint[] {
  return [[0, 0], [radius, 0], [radius, rim], [radius - thickness, rim], [radius - thickness, floor], [0, floor]]
}

/**
 * A garden fountain: a round basin, a pedestal and an upper bowl under a jet. The pump is a device on a socket with a rocker on a control box at the rim of the basin;
 * while it runs the jet falls from the nozzle onto the upper bowl.
 */
export function fountain(c: Ctx): void {
  const { hw, hd, h } = c
  const radius = Math.min(hw, hd)
  const stone = c.main(CONCRETE)
  c.lathe('plain', 0, 0, 0, dishProfile(radius, RIM_HEIGHT, RIM_THICKNESS, FLOOR_TOP), stone)
  c.cyl('water', 0, FLOOR_TOP + 0.18, 0, radius - RIM_THICKNESS - 0.02, 0.01, WATER, 'cyl')
  const pedestalHeight = UPPER_BASE - FLOOR_TOP
  c.cyl('plain', 0, FLOOR_TOP, 0, 0.18, pedestalHeight, shade(stone, 0.95), 'cyl')
  c.lathe('plain', 0, UPPER_BASE, 0, dishProfile(UPPER_RADIUS, UPPER_RIM, 0.07, UPPER_FLOOR), stone)
  const upperWater = UPPER_BASE + UPPER_FLOOR + 0.02
  c.cyl('water', 0, upperWater, 0, UPPER_RADIUS - 0.09, 0.01, WATER, 'cyl')
  const columnBase = UPPER_BASE + UPPER_FLOOR
  const nozzleBase = h - 0.02 - NOZZLE_HEIGHT
  c.cyl('plain', 0, columnBase, 0, COLUMN_RADIUS, nozzleBase - columnBase, stone, 'cyl')
  c.cyl('metal', 0, nozzleBase, 0, NOZZLE_RADIUS, NOZZLE_HEIGHT, 0x9a9ea2, 'cyl')
  pumpControl(c, radius)
  const outlet: [number, number, number] = [0, round3(nozzleBase + NOZZLE_HEIGHT), 0]
  c.add('fixtures', { id: 'jet', kind: 'hose', outlet, dir: [0, -1, 0], flow: JET_FLOW })
  c.add('emitters', {
    id: 'jet_water', kind: 'water', pos: outlet, dir: [0, -1, 0], source: 'jet', size: 0.08, reach: round3(outlet[1] - upperWater),
    bowl: { radius: round3(UPPER_RADIUS - 0.09), depth: round3(UPPER_RIM - UPPER_FLOOR) },
  })
  c.add('damage', { target: 'self', kind: 'masonry', hp: 500 })
}

/** The pump's control box on the rim at the front and its rocker; the pump (a device on the nearest socket) feeds the jet. */
function pumpControl(c: Ctx, radius: number): void {
  const faceZ = round3(radius - BOX_SETBACK)
  const boxZ0 = round3(faceZ - BOX_DEPTH)
  c.b('plain', -BOX_HALF_WIDTH, RIM_HEIGHT, boxZ0, BOX_HALF_WIDTH, RIM_HEIGHT + BOX_HEIGHT, faceZ, 0x3a3c40)
  const rockerY = RIM_HEIGHT + BOX_HEIGHT / 2
  c.part('pump_switch', [0, rockerY, faceZ], { kind: 'rocker', axis: [1, 0, 0], angle: 0.25 }, () => {
    c.b('plain', -0.025, rockerY - 0.02, faceZ + 0.003, 0.025, rockerY + 0.02, faceZ + 0.014, 0x8a8e92)
  }, { label: 'prompt.fountain', at: false, noSweep: true, radius: 1.4 })
  plugged(c, 'pump', 'pump', 150, [BOX_HALF_WIDTH * 0.5, RIM_HEIGHT + 0.02, round3(boxZ0 + BOX_DEPTH / 2)], { part: 'pump_switch', on: c.M.on, fixture: 'jet', hum: 'pump_hum' })
  c.interact('use_pump', [0, round3(rockerY), round3(faceZ + 0.03)], { do: 'toggle_device', device: 'pump' }, 'prompt.fountain', 1.4)
}
