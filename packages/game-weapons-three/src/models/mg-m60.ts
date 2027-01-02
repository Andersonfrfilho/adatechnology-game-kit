import { sharedTube } from './geometry-cache'
import type * as THREE_NS from 'three'

import { bipodLeg } from './attachments/bipod'
import { recordFitting } from './capture'
import { rakeGrip } from './grip-rake'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { solid } from './loft'
import { buildLooseBelt } from './loose-belt'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { sharp } from './shotgun-parts'
import { piercedPlate, sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The M60, traced from "M60 Medium Machine Gun (7414626098).jpg", public domain, https://commons.wikimedia.org/wiki/File:M60_Medium_Machine_Gun_(7414626098).jpg (its left side); the
// guard, the raised rear sight and the right side after "M60 machine gun.jpg", https://commons.wikimedia.org/wiki/File:M60_machine_gun.jpg, and "Machine Gun, M60.jpg",
// https://commons.wikimedia.org/wiki/File:Machine_Gun,_M60.jpg, both public domain. The widths are by eye: no photo shows the gun from over it.
// The outlines are in the units of the trace, x from the muzzle to the butt and y down, where the bore still falls to the rear: `at` turns a point level about the muzzle.
// Metres in the model: x from the butt, y up from the bore, z right.

type Point = readonly [number, number]
const PI = Math.PI
const MUZZLE: Point = [3, 136]
const TILT = Math.atan(0.07)
const LONG = 1994.4
const SCALE = 1.105 / LONG
const S = (units: number): number => units * SCALE
const at = (x: number, y: number): Point => {
  const along = x - MUZZLE[0], down = y - MUZZLE[1]
  return [S(LONG - along * Math.cos(TILT) - down * Math.sin(TILT)), S(along * Math.sin(TILT) - down * Math.cos(TILT))]
}
/** Where on the bore the trace's x falls. */
const A = (x: number): number => at(x, MUZZLE[1] + (x - MUZZLE[0]) * 0.07)[0]
const gun = (points: Outline): Outline => points.map(([x, y]) => at(x, y))

/** Half the width of the receiver and of the cover, and the thickness of the receiver's walls, metres. */
const RECEIVER = 0.0225
const COVER = 0.0212
const WALL = 0.0024
const BARREL_RADIUS = 0.0102
/** How far the line of the sights runs over the bore, and the gas cylinder under it. */
const SIGHT = S(146)
const GAS = -S(57)
const HINGE: Point = [1262, 184]
/** The port on the right the cases leave by, in metres: rear, front, bottom and top. */
const PORT = [A(1392), A(1296), -S(78), -S(38)] as const
const FEED = 1330

interface Build {
  readonly kit: ModelKit
  readonly group: Parent
  readonly parts: ModelParts
  readonly caliber: string
}

/** The butt, that holds the buffer, with its ribs and the hinged shoulder rest. */
function buildStock({ kit, group }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const outline = gun([[1737, 252], [1800, 256], [1848, 262], [1860, 218], [1905, 210], [1986, 200], [1992, 214], [1972, 330], [1940, 452], [1930, 460], [1905, 466], [1872, 458], [1842, 436], [1764, 376], [1737, 367]])
  sidePlate(kit, group, outline, -0.0152, 0.0152, M.rubber)
  const inner = gun([[1741, 256], [1800, 260], [1852, 266], [1864, 222], [1906, 215], [1982, 206], [1986, 216], [1966, 328], [1935, 448], [1926, 455], [1905, 460], [1875, 453], [1846, 431], [1767, 372], [1741, 363]])
  sidePlate(kit, group, inner, -0.0182, 0.0182, M.rubber)
  sharp(kit, () => {
    for (let i = 0; i < 12; i++) {
      const y = 302 + i * 12.4, from = y < 366 ? 1748 : 1748 + (y - 366) * 1.32, to = 1962 - (y - 302) * 0.26
      const [x1, y1] = at(from, y), [x2] = at(to, y)
      for (const side of [-1, 1]) box(group, x1 - x2, 0.0021, 0.0022, M.dark, (x1 + x2) / 2, y1, side * 0.0183)
    }
  })
  for (const [x, y] of [[1754, 286], [1790, 286], [1828, 287], [1903, 290], [1862, 309]] as const) cylinderZ(group, S(7), 0.0386, M.steel, ...at(x, y), 0, 16)
  sidePlate(kit, group, gun([[1984, 200], [1996, 206], [1978, 330], [1950, 456], [1938, 456], [1968, 330]]), -0.0164, 0.0164, M.metal)
  sidePlate(kit, group, gun([[1902, 212], [1934, 196], [1950, 190], [1990, 200], [1986, 210], [1950, 204]]), -0.0112, 0.0112, M.metal)
  // the tube of the buffer from the receiver to the butt
  const [x1, y1] = at(1590, 224), [x2, y2] = at(1856, 238)
  cylinderX(group, S(30), x1 - x2, M.rubber, (x1 + x2) / 2, (y1 + y2) / 2, 0, 30)
  cylinderX(group, S(32), S(16), M.dark, at(1838, 237)[0], (y1 + y2) / 2, 0, 30)
}

/** The receiver of pressed steel: open on the right where the cases leave, with the block of the barrel before it and the plate the bandolier hangs from on the left. */
function buildReceiver({ kit, group }: Build): void {
  const { M, box, cylinderZ, sphere } = kit
  const outline = gun([[1196, 212], [1400, 226], [1470, 240], [1737, 260], [1737, 346], [1700, 346], [1390, 325], [1196, 312]])
  sidePlate(kit, group, outline, -RECEIVER, -RECEIVER + WALL, M.metal)
  sidePlate(kit, group, outline, RECEIVER - WALL, RECEIVER, M.metal, PORT)
  const inside = RECEIVER - WALL + 0.0006
  const core = (points: Outline): void => void sidePlate(kit, group, gun(points), -inside, inside, M.dark)
  core([[1404, 231], [1470, 244], [1733, 264], [1733, 342], [1700, 342], [1404, 322]])
  core([[1200, 216], [1286, 222], [1286, 314], [1200, 308]])
  core([[1282, 222], [1408, 231], [1408, 246], [1282, 238]])
  core([[1282, 302], [1408, 311], [1408, 322], [1282, 313]])
  // the trunnion before it, with its bolts, and the step under the feed
  sidePlate(kit, group, gun([[1186, 212], [1256, 214], [1256, 352], [1228, 350], [1206, 338], [1186, 334]]), -RECEIVER - 0.002, RECEIVER + 0.002, M.dark)
  for (const [x, y, radius] of [[1210, 236, 9], [1206, 331, 7], [1212, 267, 6], [1230, 268, 6]] as const) cylinderZ(group, S(radius), (RECEIVER + 0.0036) * 2, M.metal, ...at(x, y), 0, 18)
  // the ribs of the side, the rail of the charging handle on the right, and the rivets
  for (const side of [-1, 1]) sidePlate(kit, group, gun([[1412, 246], [1730, 267], [1730, 277], [1412, 256]]), Math.min(side * (RECEIVER - 0.0004), side * (RECEIVER + 0.0017)), Math.max(side * (RECEIVER - 0.0004), side * (RECEIVER + 0.0017)), M.metal)
  for (const [x, y] of [[1476, 275], [1619, 286], [1440, 273], [1437, 299], [1700, 300]] as const) for (const side of [-1, 1]) { const [px, py] = at(x, y); sphere(group, S(6), M.steel, px, py, side * (RECEIVER - 0.0006), 2) }
  sidePlate(kit, group, gun([[1580, 336], [1660, 341], [1652, 350], [1600, 347]]), -0.009, 0.009, M.metal)
  sidePlate(kit, group, gun([[1698, 340], [1742, 342], [1742, 366], [1724, 362]]), -0.0162, 0.0162, M.metal)
  // the tray out on the left, and the plate the bandolier hangs from
  const [fx, fy] = at(FEED, 240)
  box(group, S(136), 0.003, 0.02, M.steelL, fx, fy, -RECEIVER - 0.0085)
  sidePlate(kit, group, gun([[1258, 252], [1264, 238], [1396, 245], [1414, 262], [1400, 310], [1384, 330], [1396, 350], [1388, 431], [1252, 426], [1256, 332], [1264, 302]]), -RECEIVER - 0.0186, -RECEIVER - 0.0168, M.steelL)
  box(group, S(60), S(12), 0.0186, M.metal, ...at(1322, 312), -RECEIVER - 0.0085)
}

/** The feed cover, hinged at its front; hung on a pivot that looks back, so the clip lifts it by the rear. */
function buildCover({ kit, group, parts }: Build): void {
  const { M, box, cylinderZ } = kit
  const origin = at(HINGE[0], HINGE[1])
  const back = kit.pivot(group, origin[0], origin[1], 0)
  back.rotation.y = PI
  const cover = kit.pivot(back)
  parts.cover = cover
  const face = kit.pivot(cover)
  face.rotation.y = PI
  const from = (x: number, y: number): Point => { const [px, py] = at(x, y); return [px - origin[0], py - origin[1]] }
  const plate = (points: Outline, half: number, material: THREE_NS.Material): void => void sidePlate(kit, face, points.map(([x, y]) => from(x, y)), -half, half, material)
  plate([[1254, 194], [1284, 188], [1466, 192], [1500, 194], [1592, 206], [1598, 252], [1470, 244], [1400, 230], [1254, 218]], COVER, M.dark)
  plate([[1266, 190], [1286, 176], [1430, 177], [1476, 183], [1502, 188], [1586, 202], [1586, 212], [1266, 200]], COVER - 0.0034, M.rubber)
  // the ribs pressed in its top, the guide of the belt and the catch at the rear
  for (const side of [-1, 1]) { const [px, py] = from(1360, 172); box(face, S(150), S(9), 0.0036, M.dark, px, py, side * 0.0092).rotation.z = -0.07 }
  plate([[1285, 199], [1452, 204], [1452, 214], [1285, 208]], COVER + 0.0018, M.steel)
  for (const [x, y] of [[1483, 238], [1510, 239], [1544, 236]] as const) { const [px, py] = from(x, y); cylinderZ(face, S(4), COVER * 2 + 0.0022, M.steel, px, py, 0, 12) }
  plate([[1584, 194], [1600, 198], [1606, 248], [1590, 250]], COVER + 0.0016, M.metal)
  { const [px, py] = from(HINGE[0], HINGE[1] + 10); cylinderZ(face, S(12), COVER * 2 + 0.0052, M.metal, px, py, 0, 20) }
}

/** The rear sight up on its ladder, ahead of the cover. */
function buildRearSight({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[1186, 184], [1226, 186], [1228, 218], [1184, 216]]), -0.0118, 0.0118, M.metal)
  const [x, y] = at(1206, 178)
  cylinderZ(group, S(11), 0.0276, M.dark, x, y, 0, 18)
  const tall = SIGHT - y
  for (const side of [-1, 1]) box(group, S(10), tall + 0.004, 0.0034, M.metal, x, y + tall / 2 + 0.002, side * 0.0086)
  box(group, S(10), 0.004, 0.0206, M.metal, x, SIGHT + 0.0058, 0)
  // the slide with its notch
  box(group, S(13), 0.0075, 0.0216, M.dark, x, SIGHT - 0.0066, 0)
  for (const side of [-1, 1]) box(group, S(13), 0.0046, 0.0066, M.dark, x, SIGHT - 0.0023, side * 0.0052)
  cylinderZ(group, S(8), 0.0072, M.dark, x, SIGHT - 0.0066, 0.0132, 14)
}

/** The bolt behind the port, and the handle on the right in its slot: it goes back to the front by itself. */
function buildCharging({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = 0.09
  box(bolt, S(116), S(46), (RECEIVER - WALL) * 2 - 0.0036, M.steelL, A(1346), -S(58), 0)
  cylinderX(bolt, S(14), S(60), M.steel, A(1270), 0, 0, 18)
  const handle = kit.pivot(group)
  parts.boltHandle = handle
  sidePlate(kit, handle, gun([[1428, 262], [1520, 268], [1520, 284], [1428, 278]]), RECEIVER + 0.0008, RECEIVER + 0.0044, M.steel)
  const [x, y] = at(1504, 275)
  cylinderZ(handle, S(9), 0.026, M.metal, x, y, RECEIVER + 0.0164, 18)
  cylinderZ(handle, S(12), 0.007, M.dark, x, y, RECEIVER + 0.027, 18)
}

/** The grip with its ribs, the guard before it and the lever of the safety on the left, up as it is to fire. */
function buildGrip({ kit, group, parts }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[1300, 316], [1390, 322], [1490, 330], [1494, 344], [1480, 366], [1396, 364], [1386, 344], [1300, 332]]), -0.0118, 0.0118, M.rubber)
  sidePlate(kit, group, gun([[1300, 326], [1308, 326], [1308, 374], [1316, 392], [1334, 401], [1372, 401], [1392, 390], [1394, 398], [1374, 408], [1332, 408], [1311, 398], [1301, 378]]), -0.0056, 0.0056, M.metal)
  const centre = at(1424, 420)
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  parts.grip = grip
  const local = ([x, y]: Point): Point => { const [px, py] = at(x, y); return [px - centre[0], py - centre[1]] }
  const rear = ([[1444, 497], [1463, 484], [1466, 462], [1455, 438], [1441, 408], [1440, 382], [1452, 356], [1462, 340]] as const).map(local)
  const front = ([[1392, 500], [1381, 488], [1385, 466], [1391, 440], [1394, 408], [1393, 382], [1393, 356], [1393, 340]] as const).map(local)
  const widths = ([[498, 0.025], [488, 0.0295], [462, 0.0325], [430, 0.031], [395, 0.028], [356, 0.0265], [340, 0.0262]] as const).map(([y, width]): Point => [local([1424, y])[1], width])
  standing(kit, grip, rear, front, widths, M.rubber, 'm60-grip')
  sharp(kit, () => {
    for (let i = 0; i < 10; i++) {
      const y = 404 + i * 8, [px, py] = local([1418 + Math.max(0, i - 3) * 1.4, y])
      for (const side of [-1, 1]) box(grip, S(34), 0.0014, 0.0012, M.dark, px, py, side * (0.0138 + Math.min(1, i / 7) * 0.0021))
    }
  })
  cylinderZ(group, S(8), 0.004, M.steel, ...at(1420, 350), -0.0128, 16)
  sidePlate(kit, group, gun([[1416, 344], [1448, 332], [1451, 338], [1430, 362], [1418, 358]]), -0.016, -0.0136, M.steelL)
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, ...at(1364, 342))
}

/** The slotted cover over the barrel and the ribbed handguard under it. */
function buildHandguard({ kit, group }: Build): void {
  const { M, box, cylinderZ, cylinderX } = kit
  const half = 0.0212, low = -S(16), high = S(40)
  const slot = (x: number): Outline => { const mid = A(x), r = S(6.5); return [[mid - r, S(2)], [mid + r, S(2)], [mid + r, S(30)], [mid - r, S(30)]] }
  const slots = Array.from({ length: 9 }, (_, i) => slot(744 + i * 38))
  for (const side of [-1, 1]) piercedPlate(kit, group, [[A(1190), low], [A(712), low], [A(712), high - S(6)], [A(1190), high - S(6)]], slots, Math.min(side * half, side * (half - 0.0018)), Math.max(side * half, side * (half - 0.0018)), M.metal)
  // the top of it: bars between the slots, whole at the rear
  sharp(kit, () => { for (let i = 0; i < 8; i++) box(group, S(25), S(7), half * 2 - 0.0008, M.metal, A(744 + i * 38 + 19), high - S(5), 0) })
  box(group, S(20), S(7), half * 2 - 0.0008, M.metal, A(722), high - S(5), 0)
  box(group, S(118), S(7), half * 2 - 0.0008, M.metal, A(1130), high - S(5), 0)
  solid(kit, group, [
    [A(1192), -S(127), -S(14), 0.044], [A(1182), -S(127), -S(14), 0.0482], [A(724), -S(122), -S(14), 0.0482], [A(714), -S(116), -S(14), 0.046],
  ], M.rubber, 0.55, 'm60-handguard')
  sidePlate(kit, group, [[A(720), -S(118)], [A(703), -S(114)], [A(703), -S(12)], [A(720), -S(12)]], -0.0208, 0.0208, M.metal)
  sidePlate(kit, group, [[A(1194), -S(130)], [A(1176), -S(130)], [A(1176), -S(40)], [A(1194), -S(40)]], -0.0252, 0.0252, M.metal)
  sharp(kit, () => {
    for (let i = 0; i < 30; i++) for (const side of [-1, 1]) box(group, S(6), S(56), 0.0024, M.dark, A(738 + i * 14.6), -S(66), side * 0.0239)
    for (let i = 0; i < 30; i++) box(group, S(6), 0.0024, 0.026, M.dark, A(738 + i * 14.6), -S(122.5 + i * 0.16), 0)
  })
  // the swivel of the sling on the left
  sidePlate(kit, group, gun([[732, 280], [784, 240], [800, 262], [748, 300]]), -0.0268, -0.0246, M.metal)
  for (const [x, y] of [[746, 285], [772, 264]] as const) cylinderZ(group, S(7), 0.004, M.steel, ...at(x, y), -0.0268, 14)
  cylinderX(group, S(17), S(40), M.dark, A(700), GAS, 0, 20)
}

/** The barrel with its two collars, the gas cylinder hung from them, the tall front sight and the flash hider. */
function buildBarrel({ kit, group, parts, caliber }: Build, length: number): void {
  const { M, box, cylinderX, cylinderY } = kit
  const hollow = boreIn(caliber, BARREL_RADIUS)
  for (const [from, to, radius, end] of [[1200, 700, 0.0126, 0.0118], [700, 530, 0.0116, 0.0113], [530, 498, 0.0136, 0.0136], [498, 440, 0.0112, 0.0111], [440, 408, 0.0142, 0.0142], [408, 268, 0.0105, 0.0102], [268, 200, 0.0112, 0.0112]] as const) {
    heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hollow, length: A(to) - A(from), material: M.metal, x: (A(from) + A(to)) / 2, segments: 24 }))
  }
  boredX(kit, group, { radius: 0.0148, bore: 0.0088, length: A(158) - A(202), material: M.metal, x: (A(158) + A(202)) / 2, segments: 24 })
  // the gas cylinder: the stem before it, its body between two knurled rings, and the drain below
  cylinderX(group, S(19), S(110), M.metal, A(326), GAS, 0, 22)
  cylinderX(group, S(27), S(300), M.metal, A(530), GAS, 0, 26)
  for (const x of [387, 668]) {
    cylinderX(group, S(29.5), S(16), M.dark, A(x), GAS, 0, 26)
    sharp(kit, () => { for (let i = 0; i < 16; i++) { const turn = (i / 16) * PI * 2; box(group, S(14), S(3.5), S(5), M.metal, A(x), GAS + Math.cos(turn) * S(29.6), Math.sin(turn) * S(29.6)).rotation.x = turn } })
  }
  cylinderY(group, S(13), S(34), M.metal, A(513), GAS - S(40), 0, 18)
  cylinderY(group, S(15), S(8), M.dark, A(513), GAS - S(54), 0, 18)
  for (const x of [424, 514]) box(group, S(26), S(24), 0.011, M.metal, A(x), -S(30), 0)
  // the front sight: a tall pierced blade, narrow at its top
  piercedPlate(kit, group, gun([[208, 140], [205, 60], [208, 14], [216, 6], [228, 7], [240, 27], [272, 146]]), [gun([[223, 42], [231, 46], [256, 130], [217, 128], [219, 60]])], -0.0036, 0.0036, M.metal)
  box(group, S(66), S(12), 0.0122, M.metal, ...at(238, 140), 0)
  const tip = at(217, 8)
  parts.sights = [box(group, 0.0026, SIGHT - tip[1] + 0.006, 0.0021, M.dark, tip[0], (SIGHT + tip[1] - 0.006) / 2, 0)]
  recordFitting(parts, 'muzzle_default', group, () => {
    const hider = hollow + BORE_CLEARANCE
    for (const [from, to, radius, end] of [[162, 144, 0.0118, 0.0128], [144, 42, 0.0128, 0.0126], [42, 3, 0.0126, 0.0094]] as const) {
      heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hider, length: A(to) - A(from), material: M.dark, x: (A(from) + A(to)) / 2, segments: 24 }))
    }
    sharp(kit, () => { for (let i = 0; i < 6; i++) { const turn = (i / 6) * PI * 2 + PI / 6; box(group, S(92), 0.0028, 0.0044, M.hole, A(88), Math.cos(turn) * 0.0121, Math.sin(turn) * 0.0121).rotation.x = turn } })
  })
  boreBottom(kit, group, { muzzle: length, bore: hollow })
}

/** The carrying handle of bent wire, laid over to the right, off the feed and out of the sights. */
function buildHandle({ kit, group }: Build): void {
  const { M, cylinderX, cylinderZ, THREE } = kit
  sidePlate(kit, group, gun([[1084, 164], [1126, 166], [1128, 214], [1084, 212]]), -0.0108, 0.0108, M.metal)
  cylinderZ(group, S(14), 0.0452, M.steel, ...at(1108, 198), 0, 22)
  const pivot = at(1104, 172)
  const handle = kit.pivot(group, pivot[0], pivot[1], 0)
  handle.rotation.x = 0.95
  const local = (x: number, y: number): Point => { const [px, py] = at(x, y); return [px - pivot[0], py - pivot[1]] }
  cylinderX(handle, S(12), S(48), M.metal, 0, 0, 0, 18)
  const path = new THREE.CatmullRomCurve3(([[1100, 172], [1072, 168], [1040, 156], [1004, 152], [988, 144], [982, 126], [987, 62], [992, 44], [1004, 38], [1030, 42]] as const).map(([x, y]) => new THREE.Vector3(...local(x, y), 0)), false, 'centripetal')
  const wire = new THREE.Mesh(sharedTube(kit, path, 48, 0.0036, 10), M.metal)
  wire.castShadow = true
  wire.receiveShadow = true
  handle.add(wire)
  const [x1, y1] = local(1018, 43), [x2, y2] = local(1184, 58)
  const hold = kit.pivot(handle, (x1 + x2) / 2, (y1 + y2) / 2, 0)
  hold.rotation.z = Math.atan2(y1 - y2, x1 - x2)
  const swell = (x1 - x2) / 10
  for (let i = 0; i < 10; i++) cylinderX(hold, i % 2 === 0 ? 0.0086 : 0.0074, swell, M.rubber, (i - 4.5) * swell, 0, 0, 20, i % 2 === 0 ? 0.0074 : 0.0086)
}

function buildBipod({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[158, 158], [204, 160], [206, 232], [196, 262], [182, 284], [160, 284], [152, 264], [156, 232]]), -0.0112, 0.0112, M.metal)
  const [x, y] = at(170, 246)
  cylinderZ(group, S(15), 0.0338, M.steel, x, y, 0, 22)
  box(group, S(24), S(4), 0.0346, M.hole, x, y, 0)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(group, x, y, side * 0.0152)
    bipodLeg(leg, [side * -0.4, 0, 0.05], -1)
    box(leg, 0.0105, 0.255, 0.0082, M.metal, 0.004, -0.1255, 0)
    // the pierced flange along it, and the foot
    const holes = Array.from({ length: 11 }, (_, i): Outline => Array.from({ length: 12 }, (__, k) => [-0.0105 + Math.cos((k / 12) * PI * 2) * 0.0042, -0.044 - i * 0.0162 + Math.sin((k / 12) * PI * 2) * 0.0058] as const))
    piercedPlate(kit, leg, [[0.001, -0.022], [-0.012, -0.024], [-0.0185, -0.036], [-0.0185, -0.212], [-0.012, -0.226], [0.001, -0.228]], holes, -0.0012, 0.0012, M.dark)
    sidePlate(kit, leg, [[-0.014, -0.25], [0.02, -0.25], [0.026, -0.256], [0.022, -0.2595], [-0.016, -0.2595], [-0.021, -0.254]], -0.0135, 0.0135, M.metal)
  }
}

/** The M60: belt fed from the left over the plate of the bandolier, the cover hinged at its front, the charging handle on the right. */
export function buildM60(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  const length = 1.105
  const parts: ModelParts = { family: 'belt', glow: [] }
  const build: Build = { kit, group, parts, caliber: options.cal ?? '7,62×51' }
  buildStock(build)
  buildReceiver(build)
  buildCover(build)
  buildRearSight(build)
  buildLooseBelt(build, A(FEED), at(FEED, 233)[1], -RECEIVER - 0.002)
  buildCharging(build)
  buildGrip(build)
  buildHandguard(build)
  buildBarrel(build, length)
  buildHandle(build)
  recordFitting(parts, 'bipod', group, () => buildBipod(build))
  parts.mag = null
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, (PORT[0] + PORT[1]) / 2, -S(58), RECEIVER + 0.006)
  parts.loadPort = kit.mark(group, A(FEED), at(FEED, 236)[1], 0)
  parts.topLoad = kit.mark(group, A(FEED), at(FEED, 160)[1], 0)
  parts.places = { sling: { position: [at(772, 264)[0], at(772, 264)[1], -0.026], secondary: [...at(1950, 196), 0] } }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: A(1737),
    receiverEnd: A(1196),
    receiverHeight: S(100),
    receiverWidth: RECEIVER * 2,
    handguardEnd: A(703),
    handguardUnder: -0.07,
    magazineX: A(FEED),
    gripX: at(1424, 420)[0],
    hasRail: false,
  }
  rakeGrip({ THREE: kit.THREE, parts })
  return { group, parts }
}
