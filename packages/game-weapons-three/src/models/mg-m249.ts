import { sharedTube } from './geometry-cache'
import type * as THREE_NS from 'three'

import { bipodLeg } from './attachments/bipod'
import { captured, recordFitting } from './capture'
import { rakeGrip } from './grip-rake'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { solid } from './loft'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { sharp } from './shotgun-parts'
import { piercedPlate, sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The M249 with the fixed stock, traced from "FN MINIMI Standard Right.jpg", CC BY 2.5, https://commons.wikimedia.org/wiki/File:FN_MINIMI_Standard_Right.jpg, turned level by
// its barrel; the box, the belt and the left side after "M249 FN MINIMI DA-SC-85-11586 c1.jpg", public domain,
// https://commons.wikimedia.org/wiki/File:M249_FN_MINIMI_DA-SC-85-11586_c1.jpg. The widths are by eye: neither photo shows the gun from over it.
// The short Para with its sliding stock after "FN Minimi 7.62 TR with Sliding Buttstock.jpg", CC BY-SA 2.0,
// https://commons.wikimedia.org/wiki/File:FN_Minimi_7.62_TR_with_Sliding_Buttstock.jpg.
// The outlines are in the units of the trace: x from the butt, y down, the bore at BORE; the whole gun is 1870 units long. Metres in the model: x from the butt, y up, z right.

type Point = readonly [number, number]
const PI = Math.PI
const BORE = 207
const BUTT = 15
const SCALE = 1.04 / 1870
const X = (x: number): number => (x - BUTT) * SCALE
const Y = (y: number): number => (BORE - y) * SCALE
const S = (units: number): number => units * SCALE
const gun = (points: Outline): Outline => points.map(([x, y]) => [X(x), Y(y)] as const)

/** Half the width of the receiver, of the feed cover and of the handguard, metres. */
const RECEIVER = 0.0225
const COVER = 0.021
const GUARD = 0.0285
const BARREL_RADIUS = 0.0078
/** Where the cover is hinged, at its front. */
const HINGE: Point = [925, 168]
const SIGHT = 119
/** The port low on the right: its rear, its front, its bottom and its top. */
const PORT = [838, 928, 281, 259] as const
const FEED = 850

interface Build {
  readonly kit: ModelKit
  readonly group: Parent
  readonly parts: ModelParts
  readonly caliber: string
}

/** The Para's: where its butt plate starts, in the units of the trace, and how much shorter its barrel is than the standard one (465 and 349 mm). */
const PARA = { butt: 71, barrel: 0.116 } as const

/** The rear of the Para that stays on the gun: the frame, the two tubes the rods run in and the buffer between them. */
function buildParaFrame({ kit, group }: Build): void {
  const { M, cylinderX, cylinderZ, torus, THREE } = kit
  sidePlate(kit, group, gun([[436, 176], [449, 171], [492, 334], [474, 340], [440, 340]]), -0.0241, 0.0241, M.metal)
  for (const [y, radius] of [[202, 23], [320, 21]] as const) {
    cylinderX(group, S(radius), S(104), M.metal, X(392), Y(y), 0, 26)
    cylinderX(group, S(radius + 2), S(9), M.dark, X(347), Y(y), 0, 26)
  }
  sidePlate(kit, group, gun([[350, 206], [442, 206], [442, 318], [350, 318]]), -0.0098, 0.0098, M.metal)
  cylinderX(group, S(35), S(86), M.metal, X(399), Y(262), 0, 28)
  cylinderX(group, S(19), S(40), M.dark, X(342), Y(262), 0, 22)
  cylinderZ(group, S(12), 0.052, M.dark, X(462), Y(219), 0, 18)
  torus(group, new THREE.TorusGeometry(S(11), 0.0015, 8, 18), M.metal, X(436), Y(168), 0)
}

/** The butt plate of the Para on its two rods, which slide into the receiver. */
function buildParaStock({ kit, group }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  for (const y of [202, 320]) {
    cylinderX(group, S(10), S(368), M.steel, X(266), Y(y), 0, 18)
    for (let i = 0; i < 8; i++) cylinderX(group, S(13), S(3.4), M.dark, X(96 + i * 6), Y(y), 0, 18)
  }
  sidePlate(kit, group, gun([[76, 178], [84, 172], [92, 178], [92, 338], [86, 350], [78, 344]]), -0.0165, 0.0165, M.dark)
  sharp(kit, () => { for (let i = 0; i < 11; i++) box(group, S(5), S(7), 0.031, M.rubber, X(PARA.butt + 2.5), Y(190 + i * 14), 0) })
  box(group, S(6), S(152), 0.029, M.rubber, X(76), Y(260), 0)
  for (const y of [180, 340]) cylinderZ(group, S(6), 0.035, M.steel, X(84), Y(y), 0, 12)
}

function buildStock({ kit, group }: Build): void {
  const { M, box, torus, THREE } = kit
  const section = (x: number, low: number, high: number, width: number): [number, number, number, number] => [X(x), Y(low), Y(high), width]
  solid(kit, group, [
    section(50, 427, 208, 0.04), section(66, 429, 205, 0.046), section(178, 421, 213, 0.046), section(206, 418, 231, 0.045), section(238, 416, 257, 0.043), section(256, 412, 256, 0.041),
    section(266, 396, 255, 0.038), section(271, 352, 254, 0.036), section(300, 342, 249, 0.036), section(380, 326, 221, 0.038), section(446, 322, 180, 0.042), section(470, 321, 172, 0.043),
  ], M.rubber, 0.55, 'm249-stock')
  // the plate of the butt with its eye, and the ribs of its rubber
  sidePlate(kit, group, gun([[36, 214], [52, 204], [52, 429], [42, 427], [36, 400]]), -0.0195, 0.0195, M.dark)
  sidePlate(kit, group, gun([[15, 198], [28, 194], [46, 178], [66, 178], [70, 204], [52, 206], [36, 216], [36, 246], [22, 222]]), -0.0045, 0.0045, M.metal)
  torus(group, new THREE.TorusGeometry(S(13), 0.0016, 6, 14), M.metal, X(57), Y(182), 0)
  sharp(kit, () => { for (let i = 0; i < 13; i++) box(group, 0.0022, 0.0034, 0.036, M.rubber, X(35), Y(252 + i * 13), 0) })
  // the frame it is bolted to, raked as the end of the receiver
  sidePlate(kit, group, gun([[436, 176], [449, 171], [492, 334], [474, 326]]), -0.0241, 0.0241, M.metal)
}

function buildReceiver({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[444, 172], [514, 160], [514, 196], [958, 196], [958, 300], [514, 300], [514, 334], [486, 334]]), -RECEIVER, RECEIVER, M.metal, [X(PORT[0]), X(PORT[1]), Y(PORT[2]), Y(PORT[3])])
  // the two ribs the length of it that the charging handle runs between
  for (const [from, to] of [[202, 212], [235, 243]] as const) sidePlate(kit, group, gun([[514, from], [954, from], [954, to], [514, to]]), -RECEIVER - 0.0016, RECEIVER + 0.0016, M.dark)
  // the rear blocks with the pins of the stock, and the marks of its rivets
  for (const outline of [[[459, 205], [502, 205], [506, 236], [467, 236]], [[474, 258], [530, 258], [543, 276], [530, 298], [486, 298]]] as const) sidePlate(kit, group, gun(outline), -RECEIVER - 0.0022, RECEIVER + 0.0022, M.metal)
  for (const [x, y, radius, out] of [[465, 219, 5, 0.0034], [486, 220, 6, 0.0034], [498, 268, 7, 0.0034], [518, 270, 9, 0.0036], [498, 318, 8, 0.0016], [702, 265, 5, 0.0009], [600, 268, 4, 0.0009]] as const) {
    cylinderZ(group, S(radius), (RECEIVER + out) * 2, M.dark, X(x), Y(y), 0, 16)
  }
  // the housing of the trigger, with the pin that holds it and the hole of the tripod's
  sidePlate(kit, group, gun([[514, 299], [806, 299], [800, 334], [782, 344], [556, 344], [514, 336]]), -0.0135, 0.0135, M.dark)
  for (const [x, y, radius] of [[634, 322, 11], [676, 330, 6], [718, 326, 4], [762, 322, 11]] as const) cylinderZ(group, S(radius), 0.0286, M.metal, X(x), Y(y), 0, 18)
  sidePlate(kit, group, gun([[742, 288], [782, 288], [782, 308], [768, 304], [742, 304]]), -RECEIVER - 0.0012, RECEIVER + 0.0012, M.metal)
  // the lip under the well, and the frame of the port the cases leave by
  sidePlate(kit, group, gun([[818, 299], [922, 299], [922, 308], [902, 316], [896, 306], [834, 306], [830, 316], [818, 308]]), -0.012, 0.012, M.metal)
  sidePlate(kit, group, gun([[790, 249], [950, 249], [950, 286], [800, 286], [781, 272], [781, 258]]), RECEIVER - 0.001, RECEIVER + 0.0024, M.metal, [X(PORT[0] - 2), X(PORT[1] + 2), Y(PORT[2] + 2), Y(PORT[3] - 2)])
  // the well of the magazine on the left, under the tray
  sidePlate(kit, group, gun([[786, 240], [930, 240], [930, 292], [800, 292]]), -RECEIVER - 0.0085, -RECEIVER + 0.001, M.metal)
  box(group, S(128), S(30), 0.004, M.hole, X(860), Y(266), -RECEIVER - 0.0085)
}

/** The hinged feed cover with its rail and the rear sight, and the tray under it. It is hinged at its front, so it is hung on a pivot that looks back: the clip lifts it by the rear. */
function buildCover({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ, THREE, torus } = kit
  const back = kit.pivot(group, X(HINGE[0]), Y(HINGE[1]), 0)
  back.rotation.y = PI
  const cover = kit.pivot(back)
  parts.cover = cover
  const face = kit.pivot(cover)
  face.rotation.y = PI
  const inner = (points: Outline): Outline => points.map(([x, y]) => [X(x) - X(HINGE[0]), Y(y) - Y(HINGE[1])] as const)
  const at = (x: number, y: number): Point => [X(x) - X(HINGE[0]), Y(y) - Y(HINGE[1])]
  sidePlate(kit, face, inner([[513, 160], [560, 154], [912, 152], [934, 160], [934, 180], [905, 187], [800, 190], [786, 199], [513, 199]]), -COVER, COVER, M.metal)
  // the raised wing on each side, with its two rivets and the wire of the catch
  sidePlate(kit, face, inner([[516, 192], [598, 166], [614, 160], [640, 160], [652, 168], [712, 168], [724, 159], [746, 159], [774, 184], [742, 193]]), -COVER - 0.0018, COVER + 0.0018, M.dark)
  for (const x of [626, 736]) { const [px, py] = at(x, 172); cylinderZ(face, S(8), (COVER + 0.0032) * 2, M.metal, px, py, 0, 14) }
  { const [px, py] = at(681, 175); box(face, S(104), 0.0011, (COVER + 0.0026) * 2, M.steel, px, py, 0) }
  { const [px, py] = at(925, 163); cylinderZ(face, S(11), COVER * 2 + 0.006, M.dark, px, py, 0, 16) }
  { const [px, py] = at(860, 166); box(face, S(92), S(16), (COVER + 0.0014) * 2, M.dark, px, py, 0) }
  sharp(kit, () => {
    sidePlate(kit, face, inner([[598, 137], [911, 137], [911, 154], [598, 154]]), -0.0078, 0.0078, M.dark)
    sidePlate(kit, face, inner([[598, 133.5], [911, 133.5], [911, 139], [598, 139]]), -0.0106, 0.0106, M.dark)
    for (let i = 0; i < 18; i++) { const [px, py] = at(603 + i * 17.98, 130); box(face, 0.0053, 0.0044, 0.0204, M.dark, px, py, 0) }
  })
  // the rear sight between its ears, with the knob that turns it
  { const [px, py] = at(540, 151); box(face, S(106), S(12), 0.0252, M.dark, px, py, 0) }
  for (const side of [-1, 1]) sidePlate(kit, face, inner([[486, 153], [486, 116], [497, 105], [530, 104], [586, 126], [596, 153]]), side * 0.0132 - 0.0013, side * 0.0132 + 0.0013, M.dark)
  { const [px, py] = at(570, 135); for (const side of [-1, 1]) cylinderZ(face, S(11), 0.0042, M.metal, px, py, side * 0.0149, 18) }
  const [ex, ey] = at(538, SIGHT)
  const ring = new THREE.TorusGeometry(0.0046, 0.0015, 8, 20)
  ring.rotateY(PI / 2)
  torus(face, ring, M.dark, ex, ey, 0)
  box(face, 0.003, S(18), 0.006, M.dark, ex, ey - 0.0105, 0)
  // the tray the belt lies in, reaching out of the left
  box(group, S(150), 0.0035, 0.034, M.metal, X(FEED), Y(203), -RECEIVER - 0.013)
  box(group, S(150), 0.009, 0.0028, M.dark, X(FEED), Y(193), -RECEIVER - 0.0285)
  cylinderX(group, 0.0026, S(150), M.steel, X(FEED), Y(206), -RECEIVER - 0.028, 10)
}

/** The box of two hundred under the gun, and the belt that climbs from it to the tray: they leave together. */
function buildBelt({ kit, group, parts }: Build): void {
  const { M, box, cylinderX } = kit
  const belt = kit.pivot(group, X(FEED), Y(320), 0)
  parts.belt = belt
  const outline = (inset: number): Outline => [[-0.036 + inset, -0.004 - inset], [0.036 - inset, -0.004 - inset], [0.041 - inset, -0.012 - inset], [0.041 - inset, -0.142 + inset], [0.034 - inset, -0.15 + inset], [-0.034 + inset, -0.15 + inset], [-0.041 + inset, -0.142 + inset], [-0.041 + inset, -0.012 - inset]]
  sidePlate(kit, belt, outline(0), -0.062, 0.028, M.green)
  for (const [from, to] of [[-0.0638, -0.059], [0.025, 0.0298]] as const) sidePlate(kit, belt, outline(0.006), from, to, M.green)
  box(belt, 0.05, 0.012, 0.03, M.dark, 0, 0.001, 0)
  box(belt, 0.066, 0.004, 0.024, M.dark, 0, -0.003, -0.046)
  // nine rounds with their links, nose to the muzzle: a case, its shoulder and the bullet
  const high = Y(196) - Y(320)
  for (let i = 0; i < 9; i++) {
    const t = i / 8, y = -0.002 + t * high, z = -0.046 - Math.sin(t * PI) * 0.007 + Math.max(0, t - 0.8) * 0.06
    cylinderX(belt, 0.0045, 0.0355, M.brass, -0.012, y, z, 10)
    cylinderX(belt, 0.0046, 0.0052, M.brass, 0.0083, y, z, 10, 0.0032)
    cylinderX(belt, 0.0028, 0.015, M.copper, 0.0178, y, z, 8, 0.0007)
    sharp(kit, () => box(belt, 0.013, 0.0076, 0.0098, M.dark, -0.004, y, z))
  }
}

/** The charging handle on the right: it runs back along the ribs with the bolt. */
function buildCharging({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = 0.09
  sidePlate(kit, bolt, gun([[772, 192], [798, 192], [798, 215], [884, 215], [884, 230], [778, 230]]), RECEIVER + 0.0008, RECEIVER + 0.006, M.metal)
  cylinderZ(bolt, S(16), 0.0125, M.metal, X(886), Y(222), RECEIVER + 0.0105, 20)
  cylinderZ(bolt, S(9), 0.0008, M.hole, X(886), Y(222), RECEIVER + 0.0171, 16)
  // the bolt itself, seen through the port
  box(bolt, S(118), S(34), RECEIVER * 2 - 0.007, M.steelL, X(883), Y(270), 0)
  cylinderX(bolt, S(13.5), S(52), M.dark, X(912), Y(222), RECEIVER + 0.0105, 18)
}

function buildGrip({ kit, group, parts }: Build): void {
  const { M, box } = kit
  const centre: Point = [X(610), Y(430)]
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  parts.grip = grip
  const local = ([x, y]: Point): Point => [X(x) - centre[0], Y(y) - centre[1]]
  const rear = ([[541, 527], [529, 504], [552, 465], [574, 434], [592, 404], [598, 380], [592, 342]] as const).map(local)
  const front = ([[641, 527], [636, 502], [650, 460], [664, 425], [674, 395], [680, 370], [684, 342]] as const).map(local)
  const widths = ([[527, 0.025], [518, 0.029], [500, 0.0305], [460, 0.03], [420, 0.0285], [385, 0.0275], [342, 0.0262]] as const).map(([y, width]): Point => [Y(y) - centre[1], width])
  standing(kit, grip, rear, front, widths, M.rubber, 'm249-grip')
  // the grooves across its flats
  sharp(kit, () => {
    for (let i = 0; i < 8; i++) {
      const y = 402 + i * 12.5, middle = 637 - i * 6.4
      for (const side of [-1, 1]) box(grip, S(58), 0.0018, 0.0012, M.dark, X(middle) - centre[0], Y(y) - centre[1], side * (0.01425 + i * 0.0001))
    }
  })
  sidePlate(kit, group, gun([[677, 342], [686, 342], [686, 392], [718, 404], [772, 393], [780, 342], [789, 342], [781, 401], [718, 414], [677, 399]]), -0.0042, 0.0042, M.metal)
  parts.trigger = buildCurvedTrigger(kit, group, M.dark, X(712), Y(357))
}

function buildHandguard({ kit, group }: Build): void {
  const { M, cylinderZ, cylinderX, torus, THREE } = kit
  const section = (x: number, low: number, high: number, width: number): [number, number, number, number] => [X(x), Y(low), Y(high), width]
  solid(kit, group, [
    section(959, 326, 208, 0.05), section(976, 342, 206, GUARD * 2), section(1160, 343, 205, GUARD * 2), section(1202, 342, 205, 0.055), section(1209, 332, 205, 0.053), section(1213, 285, 205, 0.052), section(1236, 269, 205, 0.051), section(1296, 268, 207, 0.049), section(1312, 262, 220, 0.043),
  ], M.rubber, 0.4, 'm249-handguard')
  // the rough panel, the step round the finger hollow and the screw
  for (const side of [-1, 1]) {
    const plate = (points: Outline, out: number, material: THREE_NS.Material): void => void sidePlate(kit, group, gun(points), Math.min(side * (GUARD - 0.002), side * (GUARD + out)), Math.max(side * (GUARD - 0.002), side * (GUARD + out)), material)
    plate([[982, 224], [1188, 224], [1166, 244], [1156, 262], [1154, 298], [982, 298]], 0.0006, M.dark)
    plate([[982, 314], [1160, 314], [1166, 320], [1166, 330], [982, 330]], 0.0009, M.rubber)
  }
  cylinderZ(group, S(6.5), GUARD * 2 + 0.0026, M.dark, X(1072), Y(307), 0, 14)
  // the front of the receiver, that carries the gas tube and the collar of the bipod
  sidePlate(kit, group, gun([[1300, 212], [1392, 212], [1392, 238], [1378, 246], [1378, 300], [1330, 300], [1318, 290], [1300, 290]]), -0.0115, 0.0115, M.metal)
  for (const [x, y, radius] of [[1341, 217, 12], [1341, 272, 9], [1326, 252, 5]] as const) cylinderZ(group, S(radius), 0.0252, M.dark, X(x), Y(y), 0, 16)
  cylinderX(group, S(31), S(44), M.dark, X(1408), Y(267), 0, 24)
  cylinderX(group, S(24), S(18), M.metal, X(1438), Y(267), 0, 22)
  for (const [x, y, radius, tube] of [[1278, 307, 24, 0.0046], [1365, 306, 12, 0.003]] as const) torus(group, new THREE.TorusGeometry(S(radius), tube, 10, 24), M.dark, X(x), Y(y), 0)
}

/** A round hole of `radius` units at (x, y) of the trace. */
const hole = (x: number, y: number, radius: number): Outline => gun(Array.from({ length: 16 }, (_, i) => [x + Math.cos((i / 16) * PI * 2) * radius, y + Math.sin((i / 16) * PI * 2) * radius] as const))

/** The front of the Para: the pierced channel the barrel lies in, the round ribbed cover under it and the rails behind and below. */
function buildParaHandguard({ kit, group }: Build): void {
  const { M, box, cylinderX, cylinderZ, torus, THREE } = kit
  const section = (x: number, low: number, high: number, width: number): [number, number, number, number] => [X(x), Y(low), Y(high), width]
  // the channel: a cheek on each side of the barrel, pierced, and its floor
  const cheek = gun([[955, 200], [1362, 200], [1376, 212], [1376, 240], [955, 240]])
  const holes = [1290, 1175, 1060].map((x) => hole(x, 214, 5.5)).concat([hole(1349, 215, 9)])
  for (const side of [-1, 1]) {
    piercedPlate(kit, group, cheek, holes, Math.min(side * 0.0158, side * 0.0186), Math.max(side * 0.0158, side * 0.0186), M.metal)
    torus(group, new THREE.TorusGeometry(S(11), 0.0013, 8, 20), M.dark, X(1349), Y(215), side * 0.0186)
  }
  sidePlate(kit, group, gun([[957, 232], [1373, 232], [1373, 246], [957, 246]]), -0.017, 0.017, M.metal)
  // the core all of it hangs from, and the ribbed cover with its clip in front
  solid(kit, group, [section(954, 304, 243, 0.034), section(1366, 304, 243, 0.034)], M.dark, 0.5, 'para-core')
  solid(kit, group, [section(1092, 308, 238, 0.043), section(1097, 312, 236, 0.047), section(1366, 312, 236, 0.047), section(1371, 308, 238, 0.043)], M.rubber, 0.95, 'para-cover')
  for (let i = 0; i < 11; i++) {
    const x = 1101 + i * 21
    solid(kit, group, [section(x, 314.5, 234, 0.0498), section(x + 17, 314.5, 234, 0.0498)], M.rubber, 0.95, `para-rib-${i}`)
  }
  solid(kit, group, [section(1342, 317, 232, 0.0525), section(1351, 317, 232, 0.0525)], M.metal, 0.95, 'para-clip')
  // the rails: one on each side behind the cover, one under it, and the block that clamps that one
  for (const side of [-1, 1]) {
    box(group, S(130), S(44), 0.0102, M.dark, X(1025), Y(270), side * 0.0172)
    sharp(kit, () => { for (let i = 0; i < 7; i++) box(group, S(10), S(39), 0.0042, M.dark, X(968 + i * 18.6), Y(270), side * 0.0236) })
  }
  box(group, S(236), S(31), 0.0212, M.dark, X(1078), Y(305.5), 0)
  sharp(kit, () => { for (let i = 0; i < 11; i++) box(group, S(10), S(9), 0.0178, M.dark, X(972 + i * 21.2), Y(322), 0) })
  sidePlate(kit, group, gun([[956, 294], [1004, 294], [1004, 340], [998, 346], [956, 346]]), -0.0142, 0.0142, M.metal)
  cylinderZ(group, S(9), 0.0308, M.dark, X(982), Y(327), 0, 16)
  // the front of the receiver, that carries the gas tube and the collar of the bipod
  sidePlate(kit, group, gun([[1360, 222], [1390, 222], [1390, 300], [1360, 300]]), -0.0145, 0.0145, M.metal)
  cylinderX(group, S(31), S(46), M.metal, X(1409), Y(267), 0, 26)
  for (const x of [1434, 1442]) cylinderX(group, S(30), S(4.5), M.dark, X(x), Y(267), 0, 26)
  cylinderX(group, S(24), S(18), M.metal, X(1438), Y(267), 0, 22)
  for (const [x, y, radius, tube] of [[1274, 316, 23, 0.0046], [1362, 312, 13, 0.003]] as const) torus(group, new THREE.TorusGeometry(S(radius), tube, 10, 24), M.dark, X(x), Y(y), 0)
}

/** The Para's bright gas block round the barrel, with the regulator before it and the front sight, pierced, on it. */
function buildParaGasBlock({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ, THREE, torus } = kit
  boredX(kit, group, { radius: 0.0152, bore: 0.0098, length: S(52), material: M.steelL, x: X(1471), segments: 8 })
  boredX(kit, group, { radius: 0.0138, bore: 0.0098, length: S(24), material: M.steelL, x: X(1434), segments: 24 })
  sidePlate(kit, group, gun([[1448, 228], [1497, 228], [1497, 290], [1450, 290]]), -0.0096, 0.0096, M.steelL)
  cylinderX(group, S(17), S(50), M.dark, X(1516), Y(267), 0, 20)
  cylinderX(group, S(29), S(13), M.dark, X(1545), Y(267), 0, 10)
  box(group, S(24), S(9), S(12), M.dark, X(1550), Y(238), 0)
  cylinderZ(group, S(6), 0.0212, M.dark, X(1475), Y(236), 0, 14)
  piercedPlate(kit, group, gun([[1449, 188], [1450, 150], [1462, 130], [1490, 130], [1490, 188]]), [hole(1471, 157, 9)], -0.0062, 0.0062, M.metal)
  box(group, S(48), S(5), 0.0142, M.dark, X(1470), Y(179), 0)
  const hood = new THREE.TorusGeometry(S(19), 0.0019, 8, 22)
  hood.rotateY(PI / 2)
  hood.scale(S(27) / 0.0038, 1, 1)
  torus(group, hood, M.metal, X(1476), Y(SIGHT), 0)
  parts.sights = [box(group, 0.0022, S(24), 0.0021, M.dark, X(1476), Y(SIGHT + 12), 0)]
}

/** The Para's carrying handle: a bent wire from the hinge over the barrel up to a grip with finger swells, leaning to the right so that it leaves the sights clear. */
function buildParaHandle({ kit, group }: Build): void {
  const { M, cylinderX, THREE } = kit
  sidePlate(kit, group, gun([[960, 134], [1000, 134], [1004, 160], [1022, 184], [1022, 208], [960, 208]]), -0.0088, 0.0088, M.metal)
  const handle = kit.pivot(group, 0, Y(146), 0)
  handle.rotation.x = 0.62
  const up = (y: number): number => (Y(y) - Y(146)) / Math.cos(0.62)
  cylinderX(handle, S(13.5), S(64), M.metal, X(990), 0, 0, 18)
  cylinderX(handle, S(9), S(16), M.dark, X(1027), 0, 0, 14)
  const path = new THREE.CatmullRomCurve3(([[1024, 146], [1080, 146], [1100, 142], [1114, 128], [1122, 100], [1125, 82], [1118, 66], [1100, 60]] as const).map(([x, y]) => new THREE.Vector3(X(x), up(y), 0)), false, 'centripetal')
  const wire = new THREE.Mesh(sharedTube(kit, path, 40, 0.0036, 10), M.metal)
  wire.castShadow = true
  wire.receiveShadow = true
  handle.add(wire)
  const hold = kit.pivot(handle, X(1036), up(42), 0)
  hold.rotation.z = -Math.atan2(up(15) - up(69), S(179))
  const swell = 187 / 10
  for (let i = 0; i < 10; i++) {
    const wide = [0.0117, 0.0101] as const
    cylinderX(hold, wide[i % 2]!, S(swell), M.rubber, S((i - 4.5) * swell), 0, 0, 22, wide[(i + 1) % 2]!)
  }
}

/** The gas block of the standard gun, its regulator and front sight, and its carrying handle. */
function buildFrontSight({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ, THREE, torus } = kit
  // the gas block, its regulator, and the front sight that stands on it
  boredX(kit, group, { radius: 0.0132, bore: 0.0098, length: S(66), material: M.metal, x: X(1463), segments: 24 })
  sidePlate(kit, group, gun([[1444, 226], [1497, 226], [1497, 288], [1449, 288]]), -0.0078, 0.0078, M.metal)
  cylinderX(group, S(20), S(58), M.steel, X(1470), Y(267), 0, 20)
  cylinderX(group, S(21), S(34), M.dark, X(1516), Y(267), 0, 20)
  cylinderX(group, S(28), S(17), M.dark, X(1541), Y(267), 0, 12)
  sidePlate(kit, group, gun([[1456, 188], [1458, 162], [1472, 142], [1500, 142], [1500, 188]]), -0.0062, 0.0062, M.metal)
  cylinderZ(group, S(9), 0.0128, M.dark, X(1476), Y(159), 0, 16)
  const hood = new THREE.TorusGeometry(S(19), 0.0019, 8, 22)
  hood.rotateY(PI / 2)
  hood.scale(S(20) / 0.0038, 1, 1)
  torus(group, hood, M.metal, X(1486), Y(SIGHT), 0)
  parts.sights = [box(group, 0.0022, S(24), 0.0021, M.dark, X(1486), Y(SIGHT + 12), 0)]

  // the carrying handle, laid over to the right as it is carried: upright it would stand before the sights
  sidePlate(kit, group, gun([[980, 154], [1016, 154], [1046, 186], [1046, 208], [980, 208]]), -0.0088, 0.0088, M.metal)
  const handle = kit.pivot(group, 0, Y(152), 0)
  handle.rotation.x = 1.2
  const up = (y: number): number => Y(y) - Y(152)
  cylinderX(handle, S(13.5), S(66), M.metal, X(997), 0, 0, 18)
  sidePlate(kit, handle, ([[1028, 157], [1108, 157], [1127, 147], [1137, 126], [1143, 72], [1133, 70], [1128, 122], [1120, 138], [1105, 147], [1028, 147]] as const).map(([x, y]) => [X(x), up(y)] as const), -0.0029, 0.0029, M.metal)
  const hold = kit.pivot(handle, X(1050), up(44), 0)
  hold.rotation.z = -0.26
  cylinderX(hold, 0.0108, S(178), M.rubber, 0, 0, 0, 20)
  for (let i = 0; i < 5; i++) cylinderX(hold, 0.0122, S(17), M.rubber, S(-68 + i * 33), 0, 0, 20)
}

function buildBarrel(build: Build, muzzle: number, /** How much shorter than the standard barrel, metres. */ cut: number): void {
  const { kit, group, parts, caliber } = build
  const { M, box } = kit
  const bore = boreIn(caliber, BARREL_RADIUS)
  for (const [from, to, radius, end] of [[950, 1404, 0.0101, 0.0101], [1404, 1432, 0.0113, 0.0113], [1432, 1500, 0.0104, 0.0104], [1500, 1776 - cut / SCALE, 0.0094, 0.0076]] as const) {
    heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore, length: X(to) - X(from), material: M.metal, x: (X(from) + X(to)) / 2, segments: 22 }))
  }
  if (cut > 0) {
    buildParaGasBlock(build)
    buildParaHandle(build)
  } else buildFrontSight(build)

  recordFitting(parts, 'muzzle_default', group, () => {
    const hider = bore + BORE_CLEARANCE
    for (const [from, to, radius, end] of [[1775, 1824, 0.0092, 0.0092], [1824, 1834, 0.0106, 0.0106], [1834, 1884.99, 0.0078, 0.0116]] as const) {
      heatify(parts.glow, boredX(kit, group, { radius, radiusEnd: end, bore: hider, length: X(to) - X(from), material: M.dark, x: (X(from) + X(to)) / 2 - cut, segments: 22 }))
    }
    for (let i = 0; i < 5; i++) {
      const angle = ((i - 2) * PI) / 3
      box(group, 0.0175, 0.0014, 0.0034, M.hole, X(1858) - cut, Math.cos(angle) * 0.0097, Math.sin(angle) * 0.0097).rotation.x = angle
    }
  })
  boreBottom(kit, group, { muzzle, bore })
}

/** The bipod under the collar of the gas tube: legs of folded sheet with a foot each, back under the handguard when folded. */
function buildBipod({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  const x = X(1405), y = Y(352)
  sidePlate(kit, group, gun([[1386, 296], [1428, 296], [1428, 372], [1386, 372]]), -0.0115, 0.0115, M.metal)
  cylinderZ(group, S(9), 0.027, M.dark, X(1402), Y(340), 0, 14)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(group, x, y, side * 0.0165)
    bipodLeg(leg, [side * -0.3, 0, -0.12], -1)
    box(leg, 0.0125, 0.205, 0.0072, M.metal, 0, -0.1025, 0)
    for (const down of [0.062, 0.11, 0.158]) box(leg, 0.0045, 0.013, 0.0078, M.hole, 0, -down, 0)
    box(leg, 0.008, 0.024, 0.005, M.steel, 0, -0.2145, 0)
    box(leg, 0.04, 0.005, 0.026, M.metal, 0.003, -0.2275, 0)
  }
}

/** Moves the whole gun back so that x is measured from its own butt, not from the longer stock of the standard gun. */
function startAt({ group, parts }: Build, rear: number): void {
  for (const child of group.children) child.position.x -= rear
  const { frames, places } = parts
  if (frames) parts.frames = { ...frames, receiverStart: frames.receiverStart - rear, receiverEnd: frames.receiverEnd - rear, handguardEnd: frames.handguardEnd - rear, ...(frames.handguardHold !== undefined && { handguardHold: frames.handguardHold - rear }), magazineX: frames.magazineX - rear, gripX: frames.gripX - rear }
  const sling = places?.sling
  if (sling?.secondary) parts.places = { ...places, sling: { ...sling, position: [sling.position[0] - rear, sling.position[1], sling.position[2]], secondary: [sling.secondary[0] - rear, sling.secondary[1], sling.secondary[2]] } }
}

/** The M249, the Minimi it is and, with the look of `para`, the short one with the sliding stock: belt fed from the box on the left, the cover hinged at the front, the charging handle on the right. */
export function buildM249(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  const length = (options.L ?? 1040) / 1000, isPara = options.look === 'para'
  const muzzle = isPara ? 1.04 - PARA.barrel : length
  const parts: ModelParts = { family: 'belt', glow: [] }
  const build: Build = { kit, group, parts, caliber: options.cal ?? '5,56×45' }
  if (isPara) {
    buildParaFrame(build)
    parts.stockMeshes = captured(group, () => buildParaStock(build))
  } else buildStock(build)
  buildReceiver(build)
  buildCover(build)
  buildBelt(build)
  buildCharging(build)
  buildGrip(build)
  if (isPara) buildParaHandguard(build)
  else buildHandguard(build)
  buildBarrel(build, muzzle, isPara ? PARA.barrel : 0)
  if (options.bipod) recordFitting(parts, 'bipod', group, () => buildBipod(build))
  parts.mag = null
  parts.muzzle = kit.mark(group, muzzle + 0.01, 0, 0)
  parts.eject = kit.mark(group, X(883), Y(270), RECEIVER + 0.006)
  parts.loadPort = kit.mark(group, X(FEED), Y(200), 0)
  parts.topLoad = kit.mark(group, X(FEED), Y(150), 0)
  parts.places = { sling: { position: [X(1365), Y(306), 0], secondary: isPara ? [X(436), Y(168), 0] : [X(57), Y(182), 0] } }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: X(444),
    receiverEnd: X(958),
    receiverHeight: S(145),
    receiverWidth: RECEIVER * 2,
    handguardEnd: X(isPara ? 1371 : 1209),
    handguardHold: isPara ? 0.688 : 0.618,
    handguardUnder: -0.08,
    magazineX: X(FEED),
    gripX: X(640),
    hasRail: true,
  }
  if (isPara) startAt(build, X(PARA.butt))
  rakeGrip({ THREE: kit.THREE, parts })
  return { group, parts }
}
