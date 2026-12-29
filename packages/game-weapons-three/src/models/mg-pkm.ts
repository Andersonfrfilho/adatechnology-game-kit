import type * as THREE_NS from 'three'

import { bipodLeg } from './attachments/bipod'
import { recordFitting } from './capture'
import { rakeGrip } from './grip-rake'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { sharp } from './shotgun-parts'
import { piercedPlate, sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The PKM, traced from "PKM DD-ST-85-01257 (2).png", public domain, https://commons.wikimedia.org/wiki/File:PKM_DD-ST-85-01257_(2).png (its right side), turned 8.4 degrees; the box,
// the belt, the front sight and the bipod from in front after "PK machine gun.jpg", CC0, https://commons.wikimedia.org/wiki/File:PK_machine_gun.jpg. The left side, the widths and
// the size of the box are by eye: no photo shows them square.
// The outlines are in the units of the trace: x from the butt to the muzzle, y down. The bore rises a little to the muzzle in it, so a height is taken from the bore at its own x.
// Metres in the model: x from the butt, y up from the bore, z right.

type Point = readonly [number, number]
const PI = Math.PI
const BUTT = 5
const SCALE = 1.173 / 1806
const bore = (x: number): number => 260 - 0.0475 * (x - 1000)
const X = (x: number): number => (x - BUTT) * SCALE
const Y = (x: number, y: number): number => (bore(x) - y) * SCALE
const S = (units: number): number => units * SCALE
const gun = (points: Outline): Outline => points.map(([x, y]) => [X(x), Y(x, y)] as const)

/** Half the width of the receiver and of the cover, and the thickness of the receiver's walls, metres. */
const RECEIVER = 0.0215
const COVER = 0.0226
const WALL = 0.0024
const BARREL_RADIUS = 0.0079
/** How far the line of the sights runs over the bore, and the gas tube under it. */
const SIGHT = S(89)
const GAS = -S(44)
const HINGE: Point = [884, 226]
/** The port on the left the cases leave by: its rear, its front, its top and its bottom. */
const PORT = [786, 872, 286, 316] as const
const FEED = 812

interface Build {
  readonly kit: ModelKit
  readonly group: Parent
  readonly parts: ModelParts
  readonly caliber: string
}

/** The outline moved in by `by` metres (out, below zero), corner by corner. */
const inset = (points: Outline, by: number): Outline => {
  const area = points.reduce((sum, [x, y], i) => { const [nx, ny] = points[(i + 1) % points.length]!; return sum + x * ny - nx * y }, 0)
  const turn = Math.sign(area) * by
  return points.map(([x, y], i) => {
    const [px, py] = points[(i + points.length - 1) % points.length]!, [nx, ny] = points[(i + 1) % points.length]!
    const before = Math.hypot(x - px, y - py) || 1, after = Math.hypot(nx - x, ny - y) || 1
    const ax = -(y - py) / before - (ny - y) / after, ay = (x - px) / before + (nx - x) / after, long = Math.hypot(ax, ay) || 1
    return [x + (ax / long) * turn, y + (ay / long) * turn] as const
  })
}

/** The skeleton stock of laminated wood, its edges stepped round, with the steel plate of the butt. */
function buildStock({ kit, group }: Build): void {
  const { M, cylinderZ } = kit
  const outline = gun([
    [12, 284], [60, 283], [180, 281], [300, 276], [314, 278], [330, 288], [350, 291], [448, 287], [448, 356], [390, 359], [330, 364], [311, 372], [297, 392], [281, 430], [265, 452], [250, 457], [236, 452], [218, 437], [200, 430], [120, 431],
    [97, 437], [80, 450], [64, 464], [50, 469], [16, 469], [13, 420],
  ])
  const window = gun([[82, 360], [87, 344], [101, 325], [122, 312], [160, 307], [248, 306], [261, 313], [266, 332], [260, 352], [247, 369], [232, 378], [180, 381], [96, 382], [85, 374]])
  for (const [by, half] of [[0, 0.0118], [0.0016, 0.0152], [0.0042, 0.0174]] as const) piercedPlate(kit, group, inset(outline, by), [inset(window, -by)], -half, half, M.wood)
  sidePlate(kit, group, gun([[5, 290], [9, 270], [16, 266], [25, 268], [31, 279], [31, 288], [17, 288], [19, 380], [21, 471], [12, 471], [8, 420]]), -0.0136, 0.0136, M.metal)
  // the tang of the receiver in the neck, and the loop of the sling on the left
  sidePlate(kit, group, gun([[402, 300], [434, 299], [434, 346], [402, 348]]), -0.0192, 0.0192, M.metal)
  for (const x of [412, 428]) cylinderZ(group, S(5), 0.0402, M.steel, X(x), Y(x, 322), 0, 14)
}

/** The riveted receiver: open on the left under the feed, where the cases leave, and on the right over that, where the belt comes in. */
function buildReceiver({ kit, group }: Build): void {
  const { M, box, cylinderZ, sphere } = kit
  const outline: Outline = [[430, 289], [437, 262], [892, 250], [960, 246], [1010, 262], [1012, 322], [900, 329], [852, 338], [840, 346], [690, 346], [640, 352], [540, 355], [430, 356]]
  sidePlate(kit, group, gun(outline), RECEIVER - WALL, RECEIVER, M.metal)
  sidePlate(kit, group, gun(outline), -RECEIVER, -RECEIVER + WALL, M.metal, [X(PORT[0]), X(PORT[1]), Y(829, PORT[3]), Y(829, PORT[2])])
  const inside = RECEIVER - WALL + 0.0006
  sidePlate(kit, group, gun([[434, 291], [441, 266], [770, 257], [770, 342], [690, 342], [640, 348], [434, 352]]), -inside, inside, M.dark)
  sidePlate(kit, group, gun([[886, 254], [958, 250], [1006, 265], [1008, 318], [900, 325], [886, 328]]), -inside, inside, M.dark)
  sidePlate(kit, group, gun([[766, 330], [890, 325], [850, 334], [838, 342], [766, 342]]), -inside, inside, M.dark)
  sidePlate(kit, group, gun([[766, 256], [890, 252], [890, 268], [766, 272]]), -inside, inside, M.dark)
  // the pressed rails the charging handle runs between, on the right, and the same line on the left
  for (const [from, to] of [[294, 303], [316, 323]] as const) sidePlate(kit, group, gun([[470, from + 2], [724, from - 2], [724, to - 2], [470, to + 2]]), RECEIVER - 0.0004, RECEIVER + 0.0044, M.steelL)
  sidePlate(kit, group, gun([[470, 305], [760, 299], [760, 311], [470, 317]]), -RECEIVER - 0.0018, -RECEIVER + 0.0004, M.metal)
  // the frame of the port and the plate the belt is lifted by, over the opening on the right
  sidePlate(kit, group, gun([[776, 278], [882, 273], [882, 323], [776, 326]]), -RECEIVER - 0.002, -RECEIVER + 0.0004, M.dark, [X(PORT[0] + 3), X(PORT[1] - 3), Y(829, PORT[3] - 3), Y(829, PORT[2] + 3)])
  sidePlate(kit, group, gun([[742, 262], [886, 256], [886, 326], [846, 330], [742, 334]]), RECEIVER - 0.0004, RECEIVER + 0.0026, M.metal)
  for (const [from, to] of [[748, 780], [808, 880]] as const) sidePlate(kit, group, gun([[from, 272], [to, 270], [to, 318], [from, 322]]), RECEIVER + 0.002, RECEIVER + 0.0042, M.dark)
  // the rivets
  for (const [x, y] of [[468, 340], [490, 341], [566, 338], [648, 334], [470, 282], [566, 278], [648, 274], [908, 312], [924, 268], [960, 304], [992, 300]] as const) for (const side of [-1, 1]) sphere(group, S(6), M.steel, X(x), Y(x, y), side * (RECEIVER - 0.0008), 2)
  cylinderZ(group, S(9), (RECEIVER + 0.0016) * 2, M.dark, X(990), Y(990, 268), 0, 18)
  // the rail the box hangs from, under the feed
  sidePlate(kit, group, gun([[742, 340], [846, 334], [838, 356], [860, 360], [860, 367], [756, 372], [756, 365], [772, 360]]), -0.0145, 0.0145, M.metal)
  box(group, S(70), S(10), 0.016, M.dark, X(870), Y(870, 334), 0)
}

/** The feed cover the length of the receiver, hinged at its front, with the tangent sight on it; hung on a pivot that looks back, so the clip lifts it by the rear. */
function buildCover({ kit, group, parts }: Build): void {
  const { M, box, cylinderZ } = kit
  const origin: Point = [X(HINGE[0]), Y(HINGE[0], HINGE[1])]
  const back = kit.pivot(group, origin[0], origin[1], 0)
  back.rotation.y = PI
  const cover = kit.pivot(back)
  parts.cover = cover
  const face = kit.pivot(cover)
  face.rotation.y = PI
  const at = (x: number, y: number): Point => [X(x) - origin[0], Y(x, y) - origin[1]]
  const inner = (points: Outline): Outline => points.map(([x, y]) => at(x, y))
  const plate = (points: Outline, half: number, material: THREE_NS.Material): void => void sidePlate(kit, face, inner(points), -half, half, material)
  // three steps up make its round shoulders
  plate([[436, 270], [441, 252], [458, 242], [640, 236], [700, 226], [892, 222], [892, 256], [700, 262]], COVER, M.metal)
  plate([[442, 256], [452, 240], [466, 235], [540, 231], [700, 217], [884, 211], [890, 226], [442, 258]], COVER - 0.0024, M.metal)
  plate([[536, 236], [539, 215], [622, 206], [700, 204], [871, 195], [876, 206], [884, 212], [884, 226]], COVER - 0.0064, M.metal)
  // its pressed ribs
  for (const [y, out] of [[247, 0.0012], [259, 0.0012]] as const) plate([[470, y - 3], [640, y - 8], [700, y - 17 + (y > 250 ? 4 : 0)], [700, y - 12 + (y > 250 ? 4 : 0)], [640, y - 3], [470, y + 2]], COVER + out, M.dark)
  plate([[738, 236], [880, 230], [880, 237], [738, 243]], COVER + 0.0016, M.steel)
  { const [px, py] = at(HINGE[0], HINGE[1] + 8); cylinderZ(face, S(8), COVER * 2 + 0.006, M.dark, px, py, 0, 18) }
  { const [px, py] = at(446, 256); box(face, S(12), S(12), 0.018, M.dark, px, py, 0) }
  // the tangent sight: its bed, the leaf with the slide, and the notch
  plate([[544, 216], [548, 206], [600, 201], [664, 199], [664, 210]], 0.0088, M.dark)
  plate([[560, 207], [566, 200], [648, 194], [652, 202]], 0.0058, M.metal)
  { const [px, py] = at(622, 197); box(face, S(15), S(10), 0.0212, M.dark, px, py, 0) }
  const [nx] = at(652, 0), line = SIGHT - origin[1]
  box(face, S(10), 0.006, 0.0176, M.dark, nx, line - 0.0066, 0)
  for (const side of [-1, 1]) box(face, S(10), 0.0044, 0.0068, M.dark, nx, line - 0.0022, side * 0.0054)
}

/** The box of a hundred under the feed, and the belt out of it on the right and up into the gun. */
function buildBelt({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const belt = kit.pivot(group, X(800), Y(800, 366), 0.004)
  parts.belt = belt
  const can: Outline = [[-0.066, -0.002], [0.062, -0.002], [0.069, -0.01], [0.069, -0.094], [0.058, -0.106], [-0.056, -0.106], [-0.07, -0.092], [-0.07, -0.012]]
  for (const [by, half] of [[0, 0.0265], [0.0022, 0.0292], [0.0055, 0.0308]] as const) sidePlate(kit, belt, inset(can, by), -half, half, M.green)
  // the pressed ribs of its sides
  for (const y of [-0.026, -0.053, -0.08]) sidePlate(kit, belt, [[-0.052, y + 0.0045], [0.046, y + 0.0045], [0.05, y], [0.046, y - 0.0045], [-0.052, y - 0.0045], [-0.056, y]], -0.0321, 0.0321, M.olive)
  box(belt, 0.1, 0.005, 0.04, M.dark, 0, 0.0022, 0)
  for (const x of [-0.05, 0.05]) cylinderZ(belt, 0.0035, 0.05, M.steel, x, 0.001, 0, 12)
  // the lip the belt comes out of, and nine rounds of 7.62 by 54 up the right to the tray
  box(belt, 0.074, 0.007, 0.019, M.dark, X(FEED) - X(800) + 0.002, -0.001, 0.0335)
  const high = Y(FEED, 262) - Y(800, 366)
  for (let i = 0; i < 9; i++) {
    const t = i / 8, y = 0.002 + t * high, z = 0.0335 + Math.sin(t * PI) * 0.005 - Math.max(0, t - 0.8) * 0.045, x = X(FEED) - X(800)
    cylinderX(belt, 0.0072, 0.0016, M.brass, x - 0.0285, y, z, 14)
    cylinderX(belt, 0.0061, 0.0385, M.brass, x - 0.0085, y, z, 12)
    cylinderX(belt, 0.0061, 0.0065, M.brass, x + 0.0139, y, z, 12, 0.0042)
    cylinderX(belt, 0.004, 0.0275, M.copper, x + 0.0308, y, z, 10, 0.0007)
    for (const at of [-0.018, 0.002]) cylinderX(belt, 0.0073, 0.008, M.dark, x + at, y, z, 12)
  }
}

/** The bolt behind the port, and the handle on the right between its rails: it goes back to the front and stays there. */
function buildCharging({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = 0.09
  box(bolt, S(116), S(44), (RECEIVER - WALL) * 2 - 0.0036, M.steelL, X(828), Y(828, 301), 0)
  cylinderX(bolt, S(12), S(60), M.steel, X(900), Y(900, 300), 0, 18)
  const handle = kit.pivot(group)
  parts.boltHandle = handle
  sidePlate(kit, handle, gun([[688, 300], [728, 299], [728, 315], [688, 316]]), RECEIVER - 0.0002, RECEIVER + 0.0064, M.steel)
  cylinderZ(handle, S(7.5), 0.026, M.steel, X(712), Y(712, 306), RECEIVER + 0.0165, 16)
  cylinderZ(handle, S(10.5), 0.0082, M.dark, X(712), Y(712, 306), RECEIVER + 0.0262, 18)
}

/** The grip, the thin guard and the lever of the safety on the left, forward as it is to fire. */
function buildGrip({ kit, group, parts }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[452, 350], [652, 346], [650, 360], [638, 372], [566, 378], [548, 386], [470, 386], [462, 372]]), -0.0112, 0.0112, M.metal)
  const outer = gun([[551, 378], [557, 402], [565, 416], [586, 421], [610, 420], [630, 411], [642, 392], [644, 366], [640, 366], [638, 390], [627, 407], [609, 416], [587, 417], [568, 412], [561, 400], [556, 378]])
  sidePlate(kit, group, outer, -0.0062, 0.0062, M.metal)
  const centre: Point = [X(486), Y(486, 430)]
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  parts.grip = grip
  const local = ([x, y]: Point): Point => [X(x) - centre[0], Y(x, y) - centre[1]]
  const rear = ([[456, 510], [448, 494], [451, 466], [462, 434], [472, 402], [474, 384], [466, 362]] as const).map(local)
  const front = ([[501, 513], [502, 492], [505, 468], [516, 436], [529, 402], [542, 386], [552, 362]] as const).map(local)
  const widths = ([[511, 0.024], [502, 0.0275], [470, 0.03], [420, 0.029], [385, 0.0265], [362, 0.0255]] as const).map(([y, width]): Point => [Y(486, y) - centre[1], width])
  standing(kit, grip, rear, front, widths, M.rubber, 'pkm-grip')
  sharp(kit, () => {
    for (let i = 0; i < 9; i++) {
      const y = 410 + i * 9.4, [px, py] = local([499 - i * 2.6, y])
      for (const side of [-1, 1]) box(grip, S(32), 0.0012, 0.0011, M.dark, px, py, side * (0.0141 + Math.min(1, i / 6) * 0.0007))
    }
  })
  const [sx, sy] = local([482, 480])
  cylinderZ(grip, S(6), 0.0312, M.steel, sx, sy, 0, 16)
  cylinderZ(group, S(8), 0.008, M.steel, X(540), Y(540, 344), -RECEIVER - 0.0012, 18)
  sidePlate(kit, group, gun([[536, 338], [580, 334], [586, 339], [582, 344], [538, 350]]), -RECEIVER - 0.0046, -RECEIVER - 0.0016, M.steel)
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, X(602), Y(602, 380))
}

/** The barrel, the gas block with the tube back to the receiver, the front sight and the slotted flash hider. */
function buildBarrel({ kit, group, parts, caliber }: Build, length: number): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const hollow = boreIn(caliber, BARREL_RADIUS)
  for (const [from, to, radius, end] of [[900, 1012, 0.0142, 0.0142], [1012, 1040, 0.0118, 0.0112], [1040, 1386, 0.0112, 0.0102], [1386, 1424, 0.0126, 0.0126], [1424, 1632, 0.0082, 0.0079], [1632, 1704, 0.0094, 0.0094]] as const) {
    heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hollow, length: X(to) - X(from), material: M.metal, x: (X(from) + X(to)) / 2, segments: 24 }))
  }
  sidePlate(kit, group, gun([[1284, 279], [1300, 277], [1380, 270], [1392, 252], [1424, 250], [1424, 262], [1412, 284], [1406, 298], [1384, 301], [1290, 304], [1284, 300]]), -0.0092, 0.0092, M.metal)
  cylinderZ(group, S(7), 0.0212, M.steel, X(1390), Y(1390, 288), 0, 16)
  cylinderX(group, S(4), S(14), M.dark, X(1386), Y(1386, 303), 0, 10)
  cylinderX(group, S(10.5), S(182), M.metal, X(1204), GAS, 0, 20)
  // the housing of the tube, out of the receiver
  cylinderX(group, S(17.5), S(114), M.metal, X(1062), GAS, 0, 24)
  cylinderX(group, S(17.5), S(12), M.metal, X(1125), GAS, 0, 24, S(11))
  cylinderZ(group, S(6), 0.0252, M.dark, X(1020), Y(1020, 300), 0, 16)
  // the front sight: a base, two ears open below, and the post between them
  sidePlate(kit, group, gun([[1626, 228], [1634, 206], [1670, 205], [1677, 214], [1700, 212], [1700, 226]]), -0.0074, 0.0074, M.metal)
  for (const side of [-1, 1]) {
    piercedPlate(kit, group, gun([[1633, 210], [1640, 176], [1645, 142], [1651, 133], [1660, 133], [1664, 142], [1667, 176], [1670, 210]]), [gun([[1640, 201], [1643, 180], [1662, 178], [1666, 200]])], side * 0.0062 - 0.0012, side * 0.0062 + 0.0012, M.dark)
  }
  parts.sights = [box(group, 0.0024, SIGHT - S(14), 0.002, M.dark, X(1654), (SIGHT + S(14)) / 2, 0)]
  recordFitting(parts, 'muzzle_default', group, () => {
    const hider = hollow + BORE_CLEARANCE
    for (const [from, to, radius, end] of [[1702, 1716, 0.0088, 0.0088], [1716, 1800, 0.0077, 0.0077], [1800, 1811, 0.0077, 0.0085]] as const) {
      heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hider, length: X(to) - X(from), material: M.dark, x: (X(from) + X(to)) / 2, segments: 24 }))
    }
    for (let i = 0; i < 4; i++) {
      const turn = (i / 4) * PI * 2 + PI / 4
      box(group, S(68), 0.0014, 0.003, M.hole, X(1762), Math.cos(turn) * 0.0071, Math.sin(turn) * 0.0071).rotation.x = turn
    }
  })
  boreBottom(kit, group, { muzzle: length, bore: hollow })
}

/** The carrying handle: a steel arm from the head of the barrel and a wooden grip, leaning to the left, away from the belt and out of the sights. */
function buildHandle({ kit, group }: Build): void {
  const { M, cylinderX, cylinderZ } = kit
  const pivot: Point = [X(986), Y(986, 250)]
  const handle = kit.pivot(group, pivot[0], pivot[1], 0)
  handle.rotation.x = -0.72
  const local = (points: Outline): Outline => points.map(([x, y]) => [X(x) - pivot[0], Y(x, y) - pivot[1]] as const)
  sidePlate(kit, handle, local([[918, 150], [940, 149], [952, 166], [966, 196], [998, 222], [1010, 246], [1006, 262], [972, 262], [960, 242], [946, 220], [942, 180], [918, 176]]), -0.0042, 0.0042, M.metal)
  const [from] = local([[817, 0]])[0]!, [to] = local([[938, 0]])[0]!
  const hold = kit.pivot(handle, (from + to) / 2, local([[878, 154]])[0]![1], 0)
  hold.rotation.z = -0.06
  cylinderX(hold, S(16.5), to - from, M.wood, 0, 0, 0, 12)
  for (const [x, radius] of [[-0.036, 13], [0.036, 13]] as const) cylinderX(hold, S(radius), 0.0068, M.wood, x + Math.sign(x) * 0.006, 0, 0, 12, S(radius))
  for (const x of [-0.018, 0.026]) cylinderZ(hold, S(6), S(35), M.steel, x, 0, 0, 14)
}

function buildBipod({ kit, group }: Build): void {
  const { M, box, cylinderZ, cylinderX } = kit
  cylinderX(group, S(14.5), S(40), M.metal, X(1312), GAS, 0, 20)
  sidePlate(kit, group, gun([[1298, 296], [1327, 295], [1325, 322], [1314, 330], [1302, 324]]), -0.0142, 0.0142, M.metal)
  cylinderZ(group, S(6), 0.035, M.steel, X(1313), Y(1313, 316), 0, 14)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(group, X(1313), Y(1313, 316), side * 0.0138)
    bipodLeg(leg, [side * -0.36, 0, 0.03], -1)
    // a pressed channel in two lengths, the band between them and the foot
    box(leg, 0.0135, 0.094, 0.0088, M.metal, 0, -0.043, 0)
    box(leg, 0.0112, 0.162, 0.0066, M.metal, 0, -0.165, 0)
    box(leg, 0.0042, 0.13, 0.0092, M.hole, 0, -0.166, 0)
    box(leg, 0.0168, 0.0075, 0.0118, M.dark, 0, -0.091, 0)
    sidePlate(kit, leg, [[-0.02, -0.243], [0.017, -0.243], [0.024, -0.249], [0.019, -0.2505], [-0.018, -0.2505], [-0.026, -0.256], [-0.027, -0.25]], -0.0128, 0.0128, M.metal)
  }
}

/** The PKM: belt fed from the right out of the box under it, the cases out on the left, the cover hinged at its front. */
export function buildPkm(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  const length = 1.173
  const parts: ModelParts = { family: 'belt', glow: [] }
  const build: Build = { kit, group, parts, caliber: options.cal ?? '7,62×54R' }
  buildStock(build)
  buildReceiver(build)
  buildCover(build)
  buildBelt(build)
  buildCharging(build)
  buildGrip(build)
  buildBarrel(build, length)
  buildHandle(build)
  recordFitting(parts, 'bipod', group, () => buildBipod(build))
  parts.mag = null
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, X(829), Y(829, 301), -RECEIVER - 0.006)
  parts.ejectSide = 'left'
  parts.loadPort = kit.mark(group, X(FEED), Y(FEED, 262), 0)
  parts.topLoad = kit.mark(group, X(FEED), Y(FEED, 190), 0)
  parts.places = { sling: { position: [X(1412), Y(1412, 290), 0], secondary: [X(420), Y(420, 340), 0] } }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: X(432),
    receiverEnd: X(1010),
    receiverHeight: S(100),
    receiverWidth: RECEIVER * 2,
    handguardEnd: X(1125),
    handguardUnder: -0.04,
    magazineX: X(FEED),
    gripX: X(486),
    hasRail: false,
  }
  rakeGrip({ THREE: kit.THREE, parts })
  return { group, parts }
}
