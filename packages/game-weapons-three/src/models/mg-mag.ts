import { bipodLeg } from './attachments/bipod'
import { recordFitting } from './capture'
import { rakeGrip } from './grip-rake'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { solid } from './loft'
import { buildLooseBelt } from './loose-belt'
import { pressed } from './mg-mg42'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { sharp } from './shotgun-parts'
import { piercedPlate, sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The FN MAG, traced from "FN MAG Machine Gun Left.jpg", CC BY-SA 2.0, https://commons.wikimedia.org/wiki/File:FN_MAG_Machine_Gun_Left.jpg, turned 8.2 degrees; the front of it and the
// bipod after "FN MAG white background.jpg", CC BY 2.0, https://commons.wikimedia.org/wiki/File:FN_MAG_white_background.jpg. The M240B is that gun with a handguard, a shield over the
// barrel, rails and a short flash hider: those, and the right side with the charging handle, after "PEO M240B Profile.jpg", public domain,
// https://commons.wikimedia.org/wiki/File:PEO_M240B_Profile.jpg. The widths are by eye: no photo shows either from over it.
// The outlines are in the units of the trace: x from the muzzle to the butt, y down. The bore still falls a little to the rear in it, so a height is taken from the bore at its own x.
// Metres in the model: x from the butt, y up from the bore, z right.

type Point = readonly [number, number]
const PI = Math.PI
const BUTT = 1999
const SCALE = 1.263 / 1996
const bore = (x: number): number => 89 + 0.018 * x
const X = (x: number): number => (BUTT - x) * SCALE
const Y = (x: number, y: number): number => (bore(x) - y) * SCALE
const S = (units: number): number => units * SCALE
const gun = (points: Outline): Outline => points.map(([x, y]) => [X(x), Y(x, y)] as const)
const hole = (x: number, y: number, radius: number): Outline => gun(Array.from({ length: 14 }, (_, i) => [x + Math.cos((i / 14) * PI * 2) * radius, y + Math.sin((i / 14) * PI * 2) * radius] as const))

/** Half the width of the receiver and of the cover, and the thickness of the receiver's walls, metres. */
const RECEIVER = 0.0235
const COVER = 0.0218
const WALL = 0.0024
const BARREL_RADIUS = 0.0117
/** How far the line of the sights runs over the bore, and the gas cylinder under it. */
const SIGHT = S(89)
const GAS = -S(60)
const HINGE: Point = [1076, 62]
/** The port the cases fall out of: its front and its rear. */
const PORT = [1104, 1252] as const
const FEED = 1165
/** What the M240B is shorter by, all of it in its flash hider. */
const SHORTER = 0.018

interface Build {
  readonly kit: ModelKit
  readonly group: Parent
  readonly parts: ModelParts
  readonly caliber: string
  readonly m240: boolean
}

function buildStock({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  const section = (x: number, high: number, low: number, width: number): [number, number, number, number] => [X(x), Y(x, low), Y(x, high), width]
  solid(kit, group, [
    section(1952, 111, 296, 0.034), section(1946, 110, 297, 0.0375), section(1915, 112, 296, 0.039), section(1890, 120, 292, 0.0395), section(1850, 133, 285, 0.0395), section(1800, 141, 278, 0.039), section(1762, 142, 272, 0.0385),
    section(1748, 141, 260, 0.038), section(1740, 140, 234, 0.038), section(1722, 139, 219, 0.038), section(1700, 135, 215, 0.0385), section(1662, 120, 212, 0.0405), section(1640, 104, 212, 0.043), section(1620, 87, 212, 0.045), section(1588, 77, 210, 0.0455),
  ], M.rubber, 0.62, 'mag-stock')
  // the flutes of the flank
  sharp(kit, () => {
    for (let i = 0; i < 5; i++) {
      const x = 1848 + i * 19.5, top = 186 - i * 5.5
      for (const side of [-1, 1]) box(group, S(8), S(268 - top), 0.0016, M.dark, X(x), Y(x, (top + 268) / 2), side * 0.0198)
    }
  })
  // the butt plate with its teeth, and the loop of the sling over it
  sidePlate(kit, group, gun([[1949, 124], [1970, 128], [1966, 190], [1956, 252], [1946, 299], [1938, 297]]), -0.0186, 0.0186, M.rubber)
  for (let i = 0; i < 12; i++) {
    const y = 140 + i * 13, x = 1969 - Math.max(0, y - 170) * 0.17
    cylinderZ(group, S(4.6), 0.034, M.rubber, X(x), Y(x, y), 0, 10)
  }
  piercedPlate(kit, group, gun([[1932, 116], [1950, 108], [1962, 92], [1972, 80], [1985, 77], [1996, 84], [1999, 96], [1993, 108], [1976, 124], [1960, 136], [1936, 136]]), [hole(1981, 95, 6.5)], -0.0056, 0.0056, M.metal)
}

/** The riveted receiver, open under the feed where the cases fall, with the block of the barrel before it. */
function buildReceiver({ kit, group }: Build): void {
  const { M, box, cylinderZ, sphere } = kit
  const wall = gun([[985, 84], [1458, 84], [1458, 60], [1562, 62], [1562, 73], [1604, 76], [1596, 208], [1560, 211], [1350, 199], [985, 190]])
  for (const side of [-1, 1]) sidePlate(kit, group, wall, side > 0 ? RECEIVER - WALL : -RECEIVER, side > 0 ? RECEIVER : -RECEIVER + WALL, M.metal)
  const inside = RECEIVER - WALL + 0.0006
  sidePlate(kit, group, gun([[PORT[1], 88], [1462, 88], [1462, 64], [1558, 66], [1558, 77], [1601, 80], [1593, 205], [1560, 208], [1350, 196], [PORT[1], 194]]), -inside, inside, M.dark)
  sidePlate(kit, group, gun([[990, 88], [PORT[0], 88], [PORT[0], 188], [990, 187]]), -inside, inside, M.dark)
  // the tray over the port
  box(group, S(PORT[1] - PORT[0] + 4), S(12), inside * 2, M.dark, X(1178), Y(1178, 104), 0)
  // the block the barrel locks in, and the front plates with the bushing of the tripod
  sidePlate(kit, group, gun([[978, 72], [1002, 44], [1062, 44], [1062, 187], [990, 187]]), -RECEIVER - 0.0021, RECEIVER + 0.0021, M.metal)
  sidePlate(kit, group, gun([[800, 131], [994, 131], [994, 187], [978, 201], [800, 199]]), -0.0212, 0.0212, M.metal)
  cylinderZ(group, S(20), 0.052, M.metal, X(960), Y(960, 201), 0, 26)
  cylinderZ(group, S(11), 0.0526, M.hole, X(960), Y(960, 201), 0, 20)
  cylinderZ(group, S(18), 0.036, M.dark, X(933), Y(933, 206), 0, 24)
  sidePlate(kit, group, gun([[822, 196], [952, 196], [952, 207], [838, 207]]), -0.009, 0.009, M.dark)
  for (const [x, y] of [[828, 142], [880, 142], [932, 142], [972, 146]] as const) for (const side of [-1, 1]) sphere(group, S(6), M.steel, X(x), Y(x, y), side * 0.0206, 2)
  cylinderZ(group, S(10), 0.0446, M.dark, X(962), Y(962, 163), 0, 20)
  // the rib along the bottom, the plate under the rear sight, and the rivets that hold them
  for (const side of [-1, 1]) sidePlate(kit, group, gun([[1064, 176], [1580, 178], [1580, 197], [1350, 196], [1064, 187]]), Math.min(side * (RECEIVER - 0.001), side * (RECEIVER + 0.0017)), Math.max(side * (RECEIVER - 0.001), side * (RECEIVER + 0.0017)), M.metal)
  sidePlate(kit, group, gun([[1456, 62], [1564, 64], [1564, 95], [1456, 95]]), -RECEIVER - 0.0017, RECEIVER + 0.0017, M.metal)
  const rivets: readonly (readonly [number, number, number, number])[] = [
    [1018, 67, 9, 0.0021], [1018, 138, 10, 0.0021], [1051, 104, 5, 0.0021], [1051, 121, 5, 0.0021], [1330, 146, 6, 0], [1380, 147, 6, 0], [1430, 148, 6, 0], [1478, 149, 6, 0], [1538, 150, 6, 0],
    [1468, 87, 5, 0.0017], [1500, 87, 7, 0.0017], [1522, 87, 5, 0.0017], [1566, 88, 6, 0], [1068, 181, 5, 0.0017], [1140, 182, 5, 0.0017], [1210, 183, 5, 0.0017], [1280, 185, 5, 0.0017], [1350, 186, 5, 0.0017], [1420, 187, 5, 0.0017], [1490, 188, 5, 0.0017], [1550, 189, 6, 0.0017],
  ]
  for (const [x, y, radius, out] of rivets) for (const side of [-1, 1]) sphere(group, S(radius), M.steel, X(x), Y(x, y), side * (RECEIVER + out - 0.0012), 2)
  cylinderZ(group, S(14), (RECEIVER + 0.0009) * 2, M.metal, X(1280), Y(1280, 145), 0, 24)
  cylinderZ(group, S(6), (RECEIVER + 0.0005) * 2, M.hole, X(1401), Y(1401, 147), 0, 16)
  // the doors of the port, hung open along its two edges
  for (const side of [-1, 1]) box(group, S(156), S(13), 0.0016, M.metal, X(1178), Y(1178, 199), side * 0.0192)
  // the lips of the tray where the belt comes in, bright from wear
  sidePlate(kit, group, gun([[1092, 76], [1105, 76], [1105, 98], [1225, 98], [1225, 76], [1238, 76], [1238, 110], [1227, 129], [1094, 129]]), -RECEIVER - 0.0135, -RECEIVER + 0.0006, M.steelL)
}

/** The feed cover, hinged at its front, with the guide of the belt out on the left; hung on a pivot that looks back, so the clip lifts it by the rear. */
function buildCover({ kit, group, parts, m240 }: Build): void {
  const { M, box, cylinderZ, sphere } = kit
  const origin: Point = [X(HINGE[0]), Y(HINGE[0], HINGE[1])]
  const back = kit.pivot(group, origin[0], origin[1], 0)
  back.rotation.y = PI
  const cover = kit.pivot(back)
  parts.cover = cover
  const face = kit.pivot(cover)
  face.rotation.y = PI
  const at = (x: number, y: number): Point => [X(x) - origin[0], Y(x, y) - origin[1]]
  const inner = (points: Outline): Outline => points.map(([x, y]) => at(x, y))
  sidePlate(kit, face, inner([[1066, 60], [1076, 47], [1120, 41], [1250, 41], [1279, 52], [1452, 49], [1455, 86], [1066, 86]]), -COVER, COVER, M.metal)
  sidePlate(kit, face, inner([[1120, 44], [1130, 35], [1196, 34], [1204, 44]]), -0.0125, 0.0125, M.dark)
  // the guide the belt goes under, and its spring
  sidePlate(kit, face, inner([[1104, 43], [1228, 43], [1228, 61], [1104, 64]]), -RECEIVER - 0.0128, -COVER + 0.0006, M.dark)
  // the two catches at the rear, one on each side, and the ridge between them
  for (const side of [-1, 1]) { const [px, py] = at(1444, 55); box(face, S(22), S(9), 0.0052, M.dark, px, py, side * (COVER + 0.0012)) }
  if (!m240) sidePlate(kit, face, inner([[1344, 54], [1354, 42], [1390, 42], [1398, 54]]), -0.0098, 0.0098, M.dark)
  for (const [x, y] of [[1090, 56], [1268, 66], [1420, 66]] as const) for (const side of [-1, 1]) { const [px, py] = at(x, y); sphere(face, S(5), M.steel, px, py, side * (COVER - 0.0008), 2) }
  { const [px, py] = at(HINGE[0], HINGE[1]); cylinderZ(face, S(9), COVER * 2 + 0.0054, M.dark, px, py, 0, 18) }
  if (!m240) return
  sharp(kit, () => {
    sidePlate(kit, face, inner([[1262, 41], [1440, 44], [1440, 56], [1262, 56]]), -0.0078, 0.0078, M.dark)
    sidePlate(kit, face, inner([[1262, 36], [1440, 39], [1440, 45], [1262, 42]]), -0.0106, 0.0106, M.dark)
    for (let i = 0; i < 11; i++) { const [px, py] = at(1268 + i * 15.8, 34.4 + i * 0.28); box(face, 0.0053, 0.0044, 0.0204, M.dark, px, py, 0) }
  })
}

/** The rear sight on its bed, folded up to the shortest range. */
function buildRearSight({ kit, group }: Build): void {
  const { M, box, cylinderZ, torus, THREE } = kit
  sidePlate(kit, group, gun([[1456, 66], [1458, 45], [1470, 41], [1500, 45], [1530, 45], [1560, 48], [1560, 66]]), -0.0088, 0.0088, M.dark)
  const ring = new THREE.TorusGeometry(0.0043, 0.0015, 8, 20)
  ring.rotateY(PI / 2)
  torus(group, ring, M.dark, X(1554), SIGHT, 0)
  box(group, 0.0032, S(18), 0.0066, M.dark, X(1554), SIGHT - 0.0105, 0)
  for (const side of [-1, 1]) sidePlate(kit, group, gun([[1540, 50], [1544, 34], [1550, 26], [1567, 26], [1570, 34], [1569, 60], [1540, 60]]), side * 0.0112 - 0.0014, side * 0.0112 + 0.0014, M.dark)
  cylinderZ(group, S(6), 0.0286, M.metal, X(1532), Y(1532, 52), 0, 16)
}

/** The bolt over the port, and the charging handle in its long slide on the right: it goes back to the front by itself, so it is not the bolt's. */
function buildCharging({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = 0.09
  box(bolt, S(170), S(44), (RECEIVER - WALL) * 2 - 0.004, M.steelL, X(1180), Y(1180, 140), 0)
  cylinderX(bolt, S(15), S(60), M.steel, X(1090), 0, 0, 18)
  for (const [from, to] of [[140, 147], [166, 172]] as const) sidePlate(kit, group, gun([[1068, from], [1500, from + 4], [1500, to + 4], [1068, to]]), RECEIVER - 0.0004, RECEIVER + 0.0042, M.metal)
  const handle = kit.pivot(group)
  parts.boltHandle = handle
  sidePlate(kit, handle, gun([[1086, 149], [1356, 153.5], [1356, 169], [1086, 164]]), RECEIVER - 0.0002, RECEIVER + 0.0034, M.steel)
  cylinderZ(handle, S(13), 0.03, M.metal, X(1340), Y(1340, 160), RECEIVER + 0.0165, 20)
  cylinderZ(handle, S(15.5), 0.005, M.dark, X(1340), Y(1340, 160), RECEIVER + 0.0305, 20)
}

/** The grip in its frame, the guard and the button of the safety over the trigger. */
function buildGrip({ kit, group, parts }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[1350, 194], [1562, 202], [1562, 214], [1548, 232], [1534, 238], [1440, 236], [1424, 226], [1408, 236], [1366, 236], [1362, 210], [1350, 202]]), -0.0105, 0.0105, M.metal)
  for (const [x, y, radius] of [[1403, 219, 9], [1541, 221, 10]] as const) cylinderZ(group, S(radius), 0.0236, M.dark, X(x), Y(x, y), 0, 20)
  const loop = gun([[1384, 262], [1386, 248], [1396, 239], [1416, 237], [1452, 238], [1462, 250], [1460, 280], [1448, 291], [1404, 291], [1390, 280]])
  piercedPlate(kit, group, gun([[1366, 224], [1478, 224], [1478, 284], [1466, 293], [1448, 300], [1396, 300], [1378, 290], [1368, 274]]), [loop], -0.0062, 0.0062, M.metal)
  const centre: Point = [X(1512), Y(1512, 300)]
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  parts.grip = grip
  const local = ([x, y]: Point): Point => [X(x) - centre[0], Y(x, y) - centre[1]]
  const rear = ([[1564, 392], [1567, 380], [1567, 338], [1552, 311], [1538, 284], [1532, 255], [1536, 212]] as const).map(local)
  const front = ([[1503, 392], [1499, 380], [1501, 352], [1489, 320], [1475, 290], [1468, 262], [1468, 212]] as const).map(local)
  const widths = ([[392, 0.0275], [384, 0.031], [340, 0.0325], [290, 0.0315], [240, 0.03], [212, 0.0285]] as const).map(([y, width]): Point => [Y(1512, y) - centre[1], width])
  standing(kit, grip, rear, front, widths, M.rubber, 'mag-grip')
  // the ribs across its flats, and the two screws of the plates
  sharp(kit, () => {
    for (let i = 0; i < 16; i++) {
      const y = 252 + i * 7.6, middle = Math.min(1532, 1500 + Math.max(0, y - 266) * 0.42)
      const [px, py] = local([middle, y])
      for (const side of [-1, 1]) box(grip, S(36), 0.0014, 0.0011, M.dark, px, py, side * (0.0153 + Math.min(1, i / 9) * 0.0008))
    }
  })
  for (const [x, y] of [[1502, 270], [1542, 346]] as const) {
    const [px, py] = local([x, y])
    cylinderZ(grip, S(7.5), 0.0342, M.steel, px, py, 0, 18)
    box(grip, S(11), S(2), 0.0346, M.hole, px, py, 0)
  }
  // the button of the safety, out on the left as it is to fire
  cylinderZ(group, S(9.5), 0.034, M.steel, X(1510), Y(1510, 226), -0.0022, 22)
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, X(1438), Y(1438, 242))
}

/** The barrel with its bright collar, the gas block under it with the regulator, the gas cylinder back to the receiver and the front sight. */
function buildBarrel({ kit, group, parts, caliber, m240 }: Build, muzzle: number): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const hollow = boreIn(caliber, BARREL_RADIUS)
  for (const [from, to, radius, end] of [[994, 940, 0.0175, 0.0175], [940, 892, 0.0166, 0.0166], [892, 505, 0.0146, 0.0141], [402, 215, 0.0117, 0.0113], [215, 138, 0.0113, 0.0108]] as const) {
    heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hollow, length: X(to) - X(from), material: M.metal, x: (X(from) + X(to)) / 2, segments: 26 }))
  }
  boredX(kit, group, { radius: 0.0155, bore: 0.0098, length: S(110), material: m240 ? M.metal : M.steelL, x: X(455), segments: 30 })
  // the gas block, the box round it that carries the bipod, and the lug behind that
  sidePlate(kit, group, gun([[440, 112], [476, 112], [476, 150], [440, 150]]), -0.0102, 0.0102, m240 ? M.metal : M.steelL)
  solid(kit, group, [[X(518), GAS - S(36), GAS + S(30), 0.036], [X(466), GAS - S(36), GAS + S(30), 0.036]], M.metal, 0.4, 'mag-gas-box')
  sidePlate(kit, group, gun([[510, 106], [516, 101], [542, 101], [548, 108], [544, 148], [510, 148]]), -0.0076, 0.0076, M.metal)
  cylinderZ(group, S(8.5), 0.0212, M.dark, X(529), Y(529, 133), 0, 18)
  cylinderX(group, S(17), S(56), M.dark, X(440), GAS, 0, 22)
  for (const x of [452, 438]) cylinderX(group, S(21), S(9), M.metal, X(x), GAS, 0, 22)
  cylinderX(group, S(14.5), S(48), M.metal, X(398), GAS, 0, 20)
  cylinderX(group, S(27), S(23), M.dark, X(369), GAS, 0, 26)
  cylinderX(group, S(29), S(7), M.metal, X(357), GAS, 0, 26)
  sharp(kit, () => {
    for (let i = 0; i < 14; i++) {
      const turn = (i / 14) * PI * 2
      box(group, S(22), S(4), S(7), M.dark, X(369), GAS + Math.cos(turn) * S(27), Math.sin(turn) * S(27)).rotation.x = turn
    }
  })
  cylinderX(group, S(20), S(236), M.metal, X(634), GAS, 0, 24)
  cylinderX(group, S(26), S(62), M.metal, X(777), GAS, 0, 26, S(23))
  // the front sight between its ears, on a ring round the barrel
  boredX(kit, group, { radius: 0.0135, bore: 0.0088, length: S(42), material: M.metal, x: X(196), segments: 26 })
  sidePlate(kit, group, gun([[174, 78], [174, 42], [217, 38], [217, 78]]), -0.0082, 0.0082, M.metal)
  for (const [x, y, radius] of [[193, 48, 6], [201, 63, 4]] as const) cylinderZ(group, S(radius), 0.0176, M.dark, X(x), Y(x, y), 0, 16)
  for (const side of [-1, 1]) sidePlate(kit, group, gun([[180, 44], [179, 10], [186, 1], [205, 2], [213, 18], [214, 44]]), side * 0.0066 - 0.0013, side * 0.0066 + 0.0013, M.dark)
  parts.sights = [box(group, 0.0024, S(38), 0.0021, M.dark, X(197), SIGHT - S(19), 0)]
  recordFitting(parts, 'muzzle_default', group, () => {
    const hider = hollow + BORE_CLEARANCE
    const shape = m240
      ? ([[180, 128, 0.0132, 0.0132], [128, 108, 0.0112, 0.0112], [108, 92, 0.0112, 0.0142], [92, 40, 0.0142, 0.0142], [40, 3, 0.0142, 0.0118]] as const)
      : ([[180, 140, 0.0133, 0.0133], [140, 124, 0.0124, 0.0106], [124, 14, 0.0106, 0.0104], [14, 3, 0.0104, 0.0088]] as const)
    // the short one ends where the muzzle of the M240B is
    const place = (x: number): number => (m240 && x < 128 ? X(128) + ((X(x) - X(128)) * (muzzle - X(128))) / (X(3) - X(128)) : X(x))
    for (const [from, to, radius, end] of shape) heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hider, length: place(to) - place(from), material: M.dark, x: (place(from) + place(to)) / 2, segments: 26 }))
    const [rear, front, out] = m240 ? [place(88), place(26), 0.0136] : [place(130), place(16), 0.0099]
    for (let i = 0; i < 5; i++) {
      const turn = (i / 5) * PI * 2
      box(group, front - rear, 0.0014, 0.0036, M.hole, (rear + front) / 2, Math.cos(turn) * out, Math.sin(turn) * out).rotation.x = turn
    }
  })
  boreBottom(kit, group, { muzzle, bore: hollow })
}

/** What the M240B wears over all that: the pierced shield over the barrel, and the handguard under it with a rail on each side and vents below. */
function buildHandguard(build: Build): void {
  const { kit, group } = build
  const { M, box, cylinderZ } = kit
  const [front, rear] = [534, 896], half = 0.0226, low = -S(4), shoulder = 0.0146, top = 0.0212, sheet = 0.0018
  // the sides, pierced, and the cap pressed over them
  const sides: Outline = [[X(rear), low], [X(front), low], [X(front), shoulder], [X(rear), shoulder]]
  const holes = Array.from({ length: 11 }, (_, i): Outline => Array.from({ length: 14 }, (__, k) => [X(562 + i * 30.6) + Math.cos((k / 14) * PI * 2) * 0.0046, 0.0062 + Math.sin((k / 14) * PI * 2) * 0.0046] as const))
  for (const side of [-1, 1]) piercedPlate(kit, group, sides, holes, side > 0 ? half - sheet : -half, side > 0 ? half : -half + sheet, M.dark)
  pressed(build, [[-half + 0.0001, shoulder - 0.0004], [-0.0152, top], [0.0152, top], [half - 0.0001, shoulder - 0.0004], [half - 0.0024, shoulder - 0.0004], [0.0144, top - sheet], [-0.0144, top - sheet], [-half + 0.0024, shoulder - 0.0004]], X(rear), X(front), M.dark)
  for (const x of [544, 884]) box(group, S(10), 0.0052, half * 2 - 0.003, M.dark, X(x), 0.0166, 0)
  // the handguard
  sidePlate(kit, group, gun([[560, 118], [808, 122], [808, 202], [594, 200], [560, 184]]), -0.023, 0.023, M.rubber)
  for (const side of [-1, 1]) {
    box(group, S(196), S(30), 0.0062, M.dark, X(690), GAS + S(14), side * 0.025)
    sharp(kit, () => { for (let i = 0; i < 11; i++) box(group, 0.0053, S(27), 0.0044, M.dark, X(599 + i * 18.2), GAS + S(14), side * 0.029) })
    for (const x of [592, 788]) cylinderZ(group, S(6), 0.0016, M.steel, X(x + (x < 600 ? 4 : -4)), GAS - S(12), side * 0.0232, 14)
    sharp(kit, () => { for (let i = 0; i < 4; i++) box(group, S(30), S(7), 0.0012, M.hole, X(624 + i * 44), GAS - S(21), side * 0.0229) })
  }
}

/** The carrying handle on its arm, laid over to the right so that it leaves the sights clear. */
function buildHandle({ kit, group }: Build): void {
  const { M, cylinderX, cylinderZ } = kit
  sidePlate(kit, group, gun([[916, 72], [944, 62], [978, 62], [978, 92], [916, 92]]), -0.0092, 0.0092, M.metal)
  const pivot: Point = [X(944), Y(944, 72)]
  const handle = kit.pivot(group, pivot[0], pivot[1], 0)
  handle.rotation.x = 0.7
  const local = (points: Outline): Outline => points.map(([x, y]) => [X(x) - pivot[0], Y(x, y) - pivot[1]] as const)
  sidePlate(kit, handle, local([[890, 40], [896, 20], [912, 14], [926, 24], [968, 66], [966, 78], [936, 78], [902, 70], [892, 58]]), -0.0048, 0.0048, M.metal)
  const [hx, hy] = local([[910, 36]])[0]!
  cylinderZ(handle, S(24), 0.0168, M.dark, hx, hy, 0, 28)
  cylinderZ(handle, S(9), 0.0192, M.steel, hx, hy, 0, 18)
  for (const [from, to, radius, end] of [[1072, 1062, 13, 16.5], [1062, 1036, 16.5, 14], [1036, 985, 14, 14.5], [985, 945, 14.5, 12.5], [945, 912, 12.5, 14]] as const) {
    cylinderX(handle, S(radius), S(from - to), M.rubber, (X(from) + X(to)) / 2 - pivot[0], hy + S(3), 0, 22, S(end))
  }
}

function buildBipod({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[458, 236], [461, 208], [472, 197], [476, 180], [506, 180], [506, 197], [514, 208], [517, 236]]), -0.0152, 0.0152, M.metal)
  cylinderZ(group, S(9), 0.0342, M.dark, X(488), GAS - S(48), 0, 16)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(group, X(490), GAS - S(58), side * 0.0152)
    bipodLeg(leg, [side * -0.42, 0, 0.04], -1)
    // a pressed channel, the strip of its spring on it, and the shoe
    sidePlate(kit, leg, [[-0.0105, 0.004], [0.0105, 0.004], [0.0125, -0.06], [0.0135, -0.168], [-0.0135, -0.168], [-0.0125, -0.06]], -0.0042, 0.0042, M.metal)
    box(leg, 0.0082, 0.084, 0.0113, M.dark, 0.002, -0.056, 0)
    for (const down of [0.022, 0.056, 0.09]) cylinderZ(leg, 0.0018, 0.0138, M.steel, 0.002, -down, 0, 10)
    box(leg, 0.0195, 0.052, 0.0062, M.dark, 0, -0.186, 0)
    sidePlate(kit, leg, [[-0.022, -0.205], [0.02, -0.205], [0.027, -0.199], [0.031, -0.206], [0.022, -0.217], [-0.016, -0.219], [-0.03, -0.211]], -0.0108, 0.0108, M.metal)
  }
}

/** The FN MAG and, with the look of `m240b`, the M240B: belt fed from the left, the cases down through the floor, the charging handle on the right. */
export function buildMag(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  const m240 = options.look === 'm240b'
  const length = 1.263 - (m240 ? SHORTER : 0)
  const parts: ModelParts = { family: 'belt', glow: [] }
  const build: Build = { kit, group, parts, caliber: options.cal ?? '7,62×51', m240 }
  buildStock(build)
  buildReceiver(build)
  buildCover(build)
  buildRearSight(build)
  buildLooseBelt(build, X(FEED), Y(FEED, 88), -RECEIVER)
  buildCharging(build)
  buildGrip(build)
  buildBarrel(build, length)
  if (m240) buildHandguard(build)
  buildHandle(build)
  recordFitting(parts, 'bipod', group, () => buildBipod(build))
  parts.mag = null
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, X((PORT[0] + PORT[1]) / 2), Y(1178, 206), 0)
  parts.ejectSide = 'down'
  parts.loadPort = kit.mark(group, X(FEED), Y(FEED, 92), 0)
  parts.topLoad = kit.mark(group, X(FEED), Y(FEED, 30), 0)
  parts.places = { sling: { position: [X(529), Y(529, 133), 0], secondary: [X(1981), Y(1981, 95), 0] } }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: X(1600),
    receiverEnd: X(985),
    receiverHeight: S(124),
    receiverWidth: RECEIVER * 2,
    // the bare gun is held under the front of the receiver, short of the folded legs
    handguardEnd: X(m240 ? 560 : 827),
    handguardHold: 0.495,
    handguardUnder: m240 ? -0.063 : -0.072,
    magazineX: X(FEED),
    gripX: X(1512),
    hasRail: m240,
  }
  rakeGrip({ THREE: kit.THREE, parts })
  return { group, parts }
}
