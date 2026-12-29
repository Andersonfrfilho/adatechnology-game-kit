import type * as THREE_NS from 'three'

import { bipodLeg } from './attachments/bipod'
import { captured, recordFitting } from './capture'
import { rakeGrip } from './grip-rake'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { solid } from './loft'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { control, sharp } from './shotgun-parts'
import { piercedPlate, sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The RPK, traced from "Soviet RPK.JPEG", public domain, https://commons.wikimedia.org/wiki/File:Soviet_RPK.JPEG (its left side), turned 11.9 degrees. The right side (the port, the
// handle, the lever of the selector), the widths and the rear sight laid down are by eye: that photo does not show them.
// The outlines are in the units of the trace: x from the muzzle to the butt, y down. The bore falls a little to the muzzle in it, so a height is taken from the bore at its own x.
// Metres in the model: x from the butt, y up from the bore, z right.

type Point = readonly [number, number]
const BUTT = 1473
const SCALE = 1.04 / (BUTT - 140)
const S = (units: number): number => units * SCALE
const bore = (x: number): number => (x < 880 ? 477 - 0.0385 * (x - 140) : 448.5 - 0.012 * (x - 880))
const X = (x: number): number => S(BUTT - x)
const Y = (x: number, y: number): number => S(bore(x) - y)
const gun = (points: Outline): Outline => points.map(([x, y]) => [X(x), Y(x, y)] as const)

/** Half the width of the receiver and of the cover, the thickness of the walls, and the receiver's belly under the bore, metres. */
const RECEIVER = 0.0165
const COVER = 0.0157
const WALL = 0.0018
const BELLY = -0.0262
/** Where the cover meets the receiver. */
const SEAM = 0.0105
const BARREL_RADIUS = 0.0081
/** How far the line of the sights and the gas tube run over the bore, and the cleaning rod under it. */
const SIGHT = S(64)
const GAS = S(32)
const ROD = -S(22)
/** The port on the right, in metres: rear, front, bottom and top. */
const PORT = [X(988), X(896), -0.005, 0.0205] as const
const STROKE = 0.095
const SELECTOR_STEP = -0.15

interface Build {
  readonly kit: ModelKit
  readonly group: Parent
  readonly parts: ModelParts
  readonly caliber: string
}

/** The club-footed stock of laminated wood, its edges stepped round, with the steel plate and the loop of the sling on the left. */
function buildStock({ kit, group }: Build): void {
  const { M, cylinderZ } = kit
  const steps = [
    [0, 0.0128, [[1192, 431], [1216, 430], [1262, 435], [1467.4, 449], [1467.4, 588], [1460, 590], [1342, 581], [1331, 573], [1327, 560], [1325, 537], [1316, 520], [1300, 508], [1275, 498], [1240, 491], [1192, 485]]],
    [1, 0.0162, [[1200, 433.4], [1216, 432.6], [1262, 437.6], [1469.2, 451.6], [1469.2, 585.4], [1460, 587.4], [1343, 578.4], [1333.4, 571], [1329.6, 560], [1327.6, 536], [1318, 518], [1301, 505.6], [1276, 495.4], [1240, 488.4], [1200, 482.8]]],
    [2, 0.0182, [[1204, 438], [1262, 442], [1471, 456], [1471, 581], [1460, 583], [1345, 574], [1337, 568], [1334, 559], [1332, 534], [1321, 514], [1303, 501], [1277, 491], [1240, 484], [1204, 479]]],
  ] as const
  for (const [, half, outline] of steps) sidePlate(kit, group, gun(outline), -half, half, M.woodL)
  sidePlate(kit, group, gun([[1466, 446], [1473, 447], [1473, 592], [1466, 591]]), -0.0172, 0.0172, M.metal)
  sidePlate(kit, group, gun([[1358, 550], [1392, 552], [1392, 566], [1358, 564]]), -0.0196, -0.0176, M.metal)
  piercedPlate(kit, group, gun([[1374, 534], [1396, 535], [1397, 584], [1373, 583]]), [gun([[1378, 539], [1392, 540], [1393, 579], [1377, 578]])], -0.0214, -0.0192, M.dark)
  for (const x of [1363, 1386]) cylinderZ(group, S(4), 0.0014, M.steel, ...gun([[x, 558]])[0]!, -0.0199, 14)
}

/** The stamped receiver, open on the right with the cover over it, its rivets and the hollow pressed over the magazine. */
function buildReceiver({ kit, group }: Build): void {
  const { M, box, cylinderZ, sphere } = kit
  const rear = X(1198), front = X(857)
  const wall: Outline = [[rear, BELLY], [front, BELLY], [front, SEAM], [rear, SEAM]]
  sidePlate(kit, group, wall, -RECEIVER, -RECEIVER + WALL, M.metal)
  // the port is cut out of the edge both walls meet at
  sidePlate(kit, group, [[rear, BELLY], [front, BELLY], [front, SEAM], [PORT[1], SEAM], [PORT[1], PORT[2]], [PORT[0], PORT[2]], [PORT[0], SEAM], [rear, SEAM]], RECEIVER - WALL, RECEIVER, M.metal)
  const inside = 0.0134
  const core = (from: number, to: number, low: number, high: number): void => void sidePlate(kit, group, [[from, low], [to, low], [to, high], [from, high]], -inside, inside, M.dark)
  core(rear + 0.0052, PORT[0] - 0.0012, BELLY + 0.0026, SEAM + 0.012)
  core(PORT[1] + 0.0012, front - 0.0016, BELLY + 0.0026, SEAM + 0.008)
  core(PORT[0] - 0.004, PORT[1] + 0.004, BELLY + 0.0026, -0.0122)
  // its floor, the walls' own colour
  box(group, front - rear - 0.004, 0.0034, (RECEIVER - WALL + 0.0004) * 2, M.metal, (rear + front) / 2, BELLY + 0.0022, 0)
  // the cover: walls to its shoulders, then three steps up make its round top
  const cover: Outline = [[X(1192), SEAM], [X(882), SEAM], [X(882), 0.0275], [X(1172), 0.0275]]
  sidePlate(kit, group, cover, -COVER, -COVER + WALL, M.metal)
  sidePlate(kit, group, [[X(1192), SEAM], [PORT[0], SEAM], [PORT[0], PORT[3]], [PORT[1], PORT[3]], [PORT[1], SEAM], [X(882), SEAM], [X(882), 0.0275], [X(1172), 0.0275]], COVER - WALL, COVER, M.metal)
  for (const [half, low, top, back] of [[0.0145, 0.0262, 0.0315, 1168], [0.0128, 0.0285, 0.0348, 1163], [0.0098, 0.031, 0.0372, 1158], [0.0058, 0.034, 0.0388, 1153]] as const) {
    sidePlate(kit, group, [[X(back + 9), low], [X(882), low], [X(882), top - 0.0012], [X(back), top]], -half, half, M.metal)
  }
  core(X(1186), X(900), 0.0222, 0.0268)
  // the line pressed along it, the button at its rear, and the slot the handle runs back in
  for (const side of [-1, 1]) sidePlate(kit, group, [[X(1150), 0.0232], [X(1000), 0.0232], [X(1000), 0.0252], [X(1150), 0.0252]], Math.min(side * (COVER - 0.0004), side * (COVER + 0.0012)), Math.max(side * (COVER - 0.0004), side * (COVER + 0.0012)), M.dark)
  box(group, 0.0062, 0.0074, 0.0092, M.dark, X(1192), 0.0165, 0)
  sidePlate(kit, group, [[X(1108), 0.0112], [X(986), 0.0112], [X(986), 0.0172], [X(1108), 0.0172]], COVER - 0.0006, COVER + 0.0013, M.hole)
  for (const [x, y] of [[870, 466], [893, 447], [935, 469], [1012, 459], [1016, 474], [1035, 469], [1086, 475], [1116, 456], [1180, 470]] as const) {
    const [px, py] = gun([[x, y]])[0]!
    for (const side of [-1, 1]) { if (side < 0 || px < PORT[0] - 0.004 || py < PORT[2] - 0.004) sphere(group, S(4.6), M.steel, px, py, side * (RECEIVER - 0.0008), 2) }
  }
  for (const side of [-1, 1]) {
    sidePlate(kit, group, gun([[950, 469], [955, 461], [975, 461], [980, 469], [975, 477], [955, 477]]), Math.min(side * (RECEIVER - 0.0004), side * (RECEIVER + 0.0013)), Math.max(side * (RECEIVER - 0.0004), side * (RECEIVER + 0.0013)), M.dark)
  }
  cylinderZ(group, S(5), RECEIVER + 0.0012, M.steel, X(1146), 0.0005 - S(6), -(RECEIVER + 0.0012) / 2, 16)
  // the bulged front trunnion of the RPK
  sidePlate(kit, group, gun([[858, 440], [940, 438], [952, 443], [952, 452], [942, 458], [858, 460]]), -RECEIVER - 0.0022, -RECEIVER + 0.0004, M.metal)
  sidePlate(kit, group, [[X(888), -0.009], [front, -0.009], [front, 0.0072], [X(888), 0.0072]], RECEIVER - 0.0004, RECEIVER + 0.0022, M.metal)
}

/** The block of the rear sight on the trunnion, its ramp laid on it and the notch at its rear end. */
function buildRearSight({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[794, 432], [796, 404], [800, 393], [816, 394], [882, 402], [884, 440], [856, 452], [796, 446]]), -0.0118, 0.0118, M.metal)
  sidePlate(kit, group, gun([[798, 402], [803, 390], [820, 391], [876, 398], [876, 408]]), -0.0098, 0.0098, M.dark)
  const front = X(806), rear = X(874), low = S(56)
  sidePlate(kit, group, [[rear, low - 0.0012], [front, low - 0.0042], [front, low + 0.0004], [rear, low + 0.0024]], -0.0062, 0.0062, M.metal)
  box(group, 0.0082, 0.0068, 0.0164, M.dark, (front + rear) / 2 - 0.004, low + 0.0002, 0)
  cylinderZ(group, 0.0026, 0.0222, M.steel, front - 0.002, low - 0.003, 0, 14)
  box(group, 0.0044, SIGHT - 0.0024 - low, 0.0136, M.dark, rear + 0.0036, (SIGHT - 0.0024 + low) / 2, 0)
  for (const side of [-1, 1]) box(group, 0.0044, 0.0036, 0.0054, M.dark, rear + 0.0036, SIGHT - 0.0018, side * 0.0041)
}

/** The carrier behind the port with its handle on the right, that runs with it. */
function buildBolt({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const bolt = kit.pivot(group)
  bolt.name = 'bolt'
  parts.bolt = bolt
  parts.stroke = STROKE
  const middle = (PORT[0] + PORT[1]) / 2, half = RECEIVER - WALL - 0.0022
  box(bolt, S(116), 0.0155, half * 2, M.steelL, middle, 0.0098, 0)
  cylinderX(bolt, 0.0092, S(108), M.steel, middle, 0.0004, 0, 20)
  const x = X(912), y = 0.0138
  const handle = control(kit, group, 'bolt-handle', x, y, 0)
  parts.boltHandle = handle
  parts.boltHandleRest = x
  parts.boltHandlePull = { travel: STROKE, turn: 0 }
  // its root in the carrier, then the arm out and a little up to the round end
  box(handle, 0.0125, 0.0068, 0.0092, M.steel, 0, 0, RECEIVER - 0.0012)
  cylinderZ(handle, 0.0036, 0.0212, M.steel, 0, 0.0006, RECEIVER + 0.0112, 18)
  cylinderZ(handle, 0.0049, 0.0052, M.steel, 0, 0.0006, RECEIVER + 0.0208, 18)
}

/** The long lever of the selector on the right, down as it is for single shots, and the paddle of the magazine behind it. */
function buildControls({ kit, group, parts }: Build): void {
  const { M, box, cylinderZ, cylinderX } = kit
  const lever = control(kit, group, 'selector', X(1146), 0.0005 - S(6), RECEIVER)
  parts.selector = lever
  parts.safety = lever
  parts.selectorStep = SELECTOR_STEP
  const arm = kit.pivot(lever)
  arm.rotation.z = SELECTOR_STEP * 1.45
  cylinderZ(arm, 0.0068, 0.0032, M.dark, 0, 0, 0.0018, 24)
  sidePlate(kit, arm, [[-0.006, -0.0042], [0.004, -0.0068], [0.05, -0.0062], [0.098, -0.0048], [0.104, -0.001], [0.098, 0.0036], [0.05, 0.0058], [0.004, 0.0068], [-0.006, 0.0042]], 0.0008, 0.0024, M.steel)
  sidePlate(kit, arm, [[0.012, -0.0012], [0.082, -0.001], [0.082, 0.0012], [0.012, 0.0014]], 0.002, 0.0036, M.steel)
  // the tab the finger pushes
  sidePlate(kit, arm, [[0.084, -0.0098], [0.095, -0.0098], [0.098, -0.0042], [0.084, -0.0046]], 0.0008, 0.0072, M.steel)
  const x = X(1012)
  const paddle = control(kit, group, 'mag-release', x, BELLY - 0.0012, 0)
  parts.magRelease = paddle
  sidePlate(kit, paddle, [[-S(20), -S(32)], [-S(6), -S(35)], [S(4), -S(31)], [S(3), -S(12)], [-S(2), 0.001], [-S(16), 0.001]], -0.0066, 0.0066, M.metal)
  cylinderX(paddle, 0.0022, S(24), M.steel, -S(8), -0.0006, 0, 12)
  box(group, S(40), 0.0052, 0.0112, M.dark, X(1022), BELLY - 0.0014, 0)
}

/** The forty round magazine, curved ahead, with its ribs pressed along both sides and the floor plate. */
function buildMagazine({ kit, group, parts }: Build): void {
  const { M, box } = kit
  const x = X(963), y = BELLY + 0.004
  const magazine = kit.pivot(group, x, y, 0)
  magazine.name = 'mag'
  parts.mag = magazine
  parts.magDrop = 0.21
  const front: readonly Point[] = [[923, 478], [921, 510], [913, 545], [900, 577], [882, 603], [862, 625], [843, 641], [825, 653]]
  const rear: readonly Point[] = [[1003, 478], [1000, 520], [991, 560], [976, 596], [955, 628], [929, 658], [902, 685], [872, 711]]
  const between = (t: number, from = 0, to = 7): Outline => front.slice(from, to + 1).map(([fx, fy], i) => {
    const [rx, ry] = rear[i + from]!, px = fx + (rx - fx) * t, py = fy + (ry - fy) * t
    return [X(px) - x, S(bore(963) - py) - y] as const
  })
  const band = (t0: number, t1: number, half: number, material: THREE_NS.Material, from = 0, to = 7): void => void sidePlate(kit, magazine, [...between(t0, from, to), ...[...between(t1, from, to)].reverse()], -half, half, material)
  sharp(kit, () => {
    band(0, 1, 0.0112, M.metal)
    // short of both ends, so its faces do not lie on the ones of the body in it
    const short = (line: Outline): Outline => line.map(([px, py], i) => {
      const next = i === 0 ? line[1]! : i === line.length - 1 ? line[i - 1]! : undefined
      return next ? [px + (next[0] - px) * 0.1, py + (next[1] - py) * 0.1] as const : [px, py] as const
    })
    sidePlate(kit, magazine, [...short(between(0.045)), ...[...short(between(0.955))].reverse()], -0.0126, 0.0126, M.metal)
    band(0.1, 0.2, 0.0138, M.steel, 1, 6)
    for (const t of [0.34, 0.52, 0.7]) band(t, t + 0.085, 0.0138, M.steel, 1, 6)
  })
  // the floor plate over its end, and the lug at the front of its top
  const [fx, fy] = between(0)[7]!, [bx, by] = between(1)[7]!
  const plate = kit.pivot(magazine, (fx + bx) / 2, (fy + by) / 2, 0)
  plate.rotation.z = Math.atan2(fy - by, fx - bx)
  box(plate, Math.hypot(fx - bx, fy - by) + 0.0042, 0.0052, 0.0282, M.metal, 0, 0.0004, 0)
  box(plate, 0.018, 0.0022, 0.0152, M.dark, 0, -0.0028, 0)
}

/** The wooden grip under its collar, the thin guard and the trigger. */
function buildGrip({ kit, group, parts }: Build): void {
  const { M, cylinderZ } = kit
  sidePlate(kit, group, gun([[1102, 478], [1178, 478], [1176, 498], [1104, 502]]), -0.0118, 0.0118, M.metal)
  // the guard in three bars: a finger goes through it, and the middle one closes under it
  for (const bar of [
    [[1034, 480], [1039, 480], [1039, 516], [1046, 523], [1044, 527], [1034, 518]],
    [[1045, 523.4], [1093, 523.4], [1094, 527], [1044, 527]],
    [[1101, 482], [1106, 482], [1106, 517], [1094, 527], [1092, 523], [1101, 514]],
  ] as const) sidePlate(kit, group, gun(bar), -0.0052, 0.0052, M.metal)
  const centre: Point = gun([[1158, 566]])[0]!
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  parts.grip = grip
  const local = (point: Point): Point => { const [px, py] = gun([point])[0]!; return [px - centre[0], py - centre[1]] }
  const rear = ([[1192, 608], [1197, 598], [1188, 570], [1179, 540], [1173, 516], [1177, 502], [1177, 494]] as const).map(local)
  const front = ([[1152, 618], [1148, 605], [1142, 576], [1133, 546], [1123, 525], [1106, 511], [1104, 494]] as const).map(local)
  const widths = ([[613, 0.0265], [602, 0.031], [572, 0.0315], [542, 0.0285], [518, 0.0262], [504, 0.0256], [494, 0.025]] as const).map(([y, width]): Point => [local([1156, y])[1], width])
  standing(kit, grip, rear, front, widths, M.woodL, 'rpk-grip')
  cylinderZ(group, S(4), 0.0252, M.steel, ...gun([[1166, 490]])[0]!, 0, 14)
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, ...gun([[1080, 484]])[0]!)
}

/** The wooden handguard, thick under the hand, and the one round the gas tube, each between its steel ferrules. */
function buildHandguard({ kit, group }: Build): void {
  const { M, cylinderX } = kit
  const wood = ([[852, 482, 0.036], [838, 486, 0.041], [812, 492, 0.0468], [782, 491, 0.0474], [740, 487, 0.0452], [690, 489, 0.0444], [668, 494, 0.0438], [655, 490, 0.041], [650, 486, 0.0372]] as const)
  solid(kit, group, wood.map(([x, low, width]) => [X(x), Y(x, low), Y(x, x > 795 ? 431 : 441), width] as const), M.wood, 0.62, 'rpk-forend')
  solid(kit, group, ([[789, 0.0285], [782, 0.0332], [720, 0.0342], [656, 0.0332], [650, 0.03]] as const).map(([x, width]) => [X(x), GAS - S(12), Y(x, 405 - (x - 650) * 0.045), width] as const), M.wood, 0.7, 'rpk-upper')
  for (const [from, to, half] of [[640, 652, 0.0192], [850, 859, 0.0184]] as const) sidePlate(kit, group, gun([[from, 443], [to, 443], [to, 487], [from, 487]]), -half, half, M.metal)
  for (const [from, to] of [[640, 652], [787, 797]] as const) cylinderX(group, S(17), X(from) - X(to), M.metal, (X(from) + X(to)) / 2, GAS, 0, 24)
}

/** The heavy barrel with its collar, the gas block and tube, the cleaning rod, the tower of the front sight and the nut on the thread. */
function buildBarrel({ kit, group, parts, caliber }: Build, length: number): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const hollow = boreIn(caliber, BARREL_RADIUS)
  for (const [from, to, radius, end] of [[890, 640, 0.0098, 0.0092], [640, 543, 0.0091, 0.0088], [543, 500, 0.0112, 0.0104], [500, 392, 0.0084, 0.0083], [392, 377, 0.0101, 0.0101], [377, 196, 0.0082, 0.0081], [196, 158, 0.0096, 0.0096]] as const) {
    heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hollow, length: X(to) - X(from), material: M.metal, x: (X(from) + X(to)) / 2, segments: 24 }))
  }
  // the gas block sweeps up to the tube
  sidePlate(kit, group, gun([[500, 462], [502, 452], [522, 444], [531, 436], [541, 420], [576, 419], [576, 437], [548, 438], [544, 446], [544, 462]]), -0.0076, 0.0076, M.metal)
  sidePlate(kit, group, gun([[524, 468], [544, 467], [542, 484], [538, 489], [532, 489], [526, 482]]), -0.0046, 0.0046, M.metal)
  sidePlate(kit, group, gun([[379, 474], [390, 474], [389, 489], [385, 492], [380, 489]]), -0.0046, 0.0046, M.metal)
  cylinderX(group, S(9.6), S(262), M.metal, X(668), GAS, 0, 22)
  cylinderX(group, S(11), S(30), M.metal, X(560), GAS, 0, 22)
  cylinderZ(group, S(3), 0.0168, M.steel, X(570), GAS - S(3), 0, 12)
  cylinderX(group, 0.0023, X(160) - X(655), M.steel, (X(160) + X(655)) / 2, ROD, 0, 12)
  // the front sight: the tower open under the ears, with the post between them
  // over the barrel and under it: a plate through the middle would close the bore
  piercedPlate(kit, group, gun([[158, 467], [159, 446], [161, 434], [179, 434], [183, 446], [193, 462], [196, 467]]), [gun([[163, 446], [180, 446], [187, 458], [186, 462], [163, 462]])], -0.0052, 0.0052, M.metal)
  sidePlate(kit, group, gun([[158, 485], [198, 485], [190, 498], [166, 498], [158, 492]]), -0.0052, 0.0052, M.metal)
  for (const side of [-1, 1]) sidePlate(kit, group, gun([[160, 440], [162, 416], [165, 409], [175, 409], [178, 416], [180, 440]]), Math.min(side * 0.0044, side * 0.0068), Math.max(side * 0.0044, side * 0.0068), M.dark)
  const foot = Y(170, 437)
  parts.sights = [box(group, 0.0024, SIGHT - foot, 0.002, M.dark, X(170), (SIGHT + foot) / 2, 0)]
  recordFitting(parts, 'muzzle_default', group, () => {
    heatify(parts.glow, boredX(kit, group, { radius: 0.0079, radiusEnd: 0.0073, bore: hollow + BORE_CLEARANCE, length: X(140) - X(159), material: M.dark, x: (X(140) + X(159)) / 2, segments: 24 }))
  })
  boreBottom(kit, group, { muzzle: length, bore: hollow })
}

function buildBipod({ kit, group }: Build): void {
  const { M, box, cylinderZ, cylinderX } = kit
  cylinderX(group, 0.0106, S(22), M.metal, X(212), 0, 0, 22)
  const hinge: Point = [X(214), -0.0238]
  sidePlate(kit, group, [[hinge[0] - 0.0085, -0.004], [hinge[0] + 0.0085, -0.004], [hinge[0] + 0.0075, -0.026], [hinge[0] + 0.003, -0.0292], [hinge[0] - 0.003, -0.0292], [hinge[0] - 0.0075, -0.026]], -0.0072, 0.0072, M.metal)
  cylinderZ(group, 0.0036, 0.0262, M.steel, hinge[0], hinge[1], 0, 14)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(group, hinge[0], hinge[1], side * 0.0104)
    bipodLeg(leg, [side * -0.34, 0, 0.03], -1)
    // a pressed channel, the clip across it and the foot like a sledge
    box(leg, 0.0112, 0.318, 0.0064, M.metal, 0, -0.155, 0)
    box(leg, 0.0042, 0.235, 0.0092, M.hole, 0, -0.178, 0)
    box(leg, 0.0142, 0.011, 0.012, M.dark, 0, -0.262, 0)
    sidePlate(kit, leg, [[-0.024, -0.309], [0.024, -0.309], [0.0295, -0.313], [0.0255, -0.3175], [-0.0255, -0.3175], [-0.0295, -0.313]], -0.0098, 0.0098, M.metal)
  }
}

/** The RPK: the long heavy barrel, the club-footed stock and the forty round magazine on the Kalashnikov's action. */
export function buildRpk(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  const length = 1.04
  const parts: ModelParts = { family: 'rifle', glow: [] }
  const build: Build = { kit, group, parts, caliber: options.cal ?? '7,62×39' }
  parts.stockMeshes = captured(group, () => buildStock(build))
  buildReceiver(build)
  buildRearSight(build)
  buildBolt(build)
  buildControls(build)
  buildMagazine(build)
  buildGrip(build)
  buildHandguard(build)
  buildBarrel(build, length)
  recordFitting(parts, 'bipod', group, () => buildBipod(build))
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, (PORT[0] + PORT[1]) / 2, 0.009, RECEIVER + 0.006)
  parts.loadPort = kit.mark(group, X(963), BELLY - 0.03, 0)
  parts.topLoad = kit.mark(group, X(963), 0.044, 0)
  parts.places = { sling: { position: [X(385), ROD, 0], secondary: [...gun([[1385, 558]])[0]!, -0.02] } }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: X(1198),
    receiverEnd: X(857),
    receiverHeight: S(82),
    receiverWidth: RECEIVER * 2,
    // past its ferrule (640): the hand under the middle of this lies in the waist of the wood, ahead of the swell
    handguardEnd: X(600),
    handguardUnder: -0.03,
    magazineX: X(963),
    gripX: X(1156),
    hasRail: false,
  }
  rakeGrip({ THREE: kit.THREE, parts })
  return { group, parts }
}
