import type * as THREE_NS from 'three'

import { bipodLeg } from './attachments/bipod'
import { recordFitting } from './capture'
import { sharedGeometry } from './geometry-cache'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { solid } from './loft'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { sharp } from './shotgun-parts'
import { piercedPlate, sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The MG42, measured on "MG42 1 noBG.jpg", CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:MG42_1_noBG.jpg (its left side, square to the lens); the right side, with the long
// opening the barrel comes out by, after "MG42-machine-gun-batey-haosef-2-1.jpg", CC BY 4.0, https://commons.wikimedia.org/wiki/File:MG42-machine-gun-batey-haosef-2-1.jpg.
// The widths and the drum are by eye: neither photo shows the gun from over it, nor a drum on it.
// The MG3 is the same gun in 7.62 (its barrel and its bolt fit the other's jacket): what differs is after "BundeswehrMG3 noBG.png", CC BY-SA 4.0,
// https://commons.wikimedia.org/wiki/File:BundeswehrMG3_noBG.png, and "MG3.jpg", CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:MG3.jpg.
// The outlines are in the units of the photo: x from the butt, y down, the bore at BORE; the whole gun is 2862 units long. Metres in the model: x from the butt, y up, z right.

type Point = readonly [number, number]
const PI = Math.PI
const BORE = 346
const BUTT = 95
const SCALE = 1.22 / 2862
const X = (x: number): number => (x - BUTT) * SCALE
const Y = (y: number): number => (BORE - y) * SCALE
const S = (units: number): number => units * SCALE
const gun = (points: Outline): Outline => points.map(([x, y]) => [X(x), Y(y)] as const)

/** Half the width of the receiver, of the feed cover and of the jacket, and the thickness of their sheet, metres. */
const RECEIVER = 0.0255
const COVER = 0.0258
const JACKET = 0.0245
const SHEET = 0.0018
const BARREL_RADIUS = 0.0098
/** Where the cover is hinged, at its front. */
const HINGE: Point = [1452, 256]
const SIGHT = 184
/** The port the cases fall out of, under the feed: its rear and its front. */
const PORT = [1235, 1370] as const
const FEED = 1340
/** The jacket: its rear, where it starts to close round the barrel, its top, its bottom and the rounding of its edges. */
const TUBE = { rear: 1506, front: 2622, top: 288, bottom: 410, round: 17 } as const

interface Build {
  readonly kit: ModelKit
  readonly group: Parent
  readonly parts: ModelParts
  readonly caliber: string
  /** The post-war gun: black grip, plain cover, a knurled ring on the booster, the anti-aircraft sight folded ahead of the rear one, and a loose belt in place of the drum. */
  readonly late: boolean
}

/** A pressed section drawn along the gun from `from` to `to`: `section` is seen from behind, z to the right and y up, metres. */
const pressed = ({ kit, group }: Build, section: Outline, from: number, to: number, material: THREE_NS.Material): void => {
  const { THREE } = kit
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(section.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: to - from, bevelEnabled: false })
  geometry.rotateY(PI / 2)
  geometry.translate(from, 0, 0)
  kit.torus(group, geometry as unknown as THREE_NS.TorusGeometry, material, 0, 0, 0)
}

/** The rounded edge of a pressed box, from its flat side to its flat top or bottom: `corner` is where the two would meet, `across` and `up` point into the box. */
const edgeOf = ([z, y]: Point, across: 1 | -1, up: 1 | -1, round: number, sheet: number): Outline => {
  const arc = (radius: number): Point[] => Array.from({ length: 7 }, (_, i): Point => {
    const turn = (i / 6) * (PI / 2)
    return [z + across * (round - radius * Math.cos(turn)), y + up * (round - radius * Math.sin(turn))]
  })
  return [...arc(round), ...arc(round - sheet).reverse()]
}

/** A slot with round ends. */
const slot = (rear: number, front: number, high: number, low: number): Outline => {
  const radius = (low - high) / 2, middle = (low + high) / 2
  const end = (x: number, from: number): Point[] => Array.from({ length: 9 }, (_, i): Point => [x + radius * Math.cos(from + (i / 8) * PI), middle + radius * Math.sin(from + (i / 8) * PI)])
  return [...end(front - radius, -PI / 2), ...end(rear + radius, PI / 2)]
}

/** The rear edge of the butt, hollowed for the shoulder: x at each height. */
const HOLLOW: readonly Point[] = [[219, 122], [232, 100], [250, 95], [272, 103], [300, 125], [330, 135], [400, 133], [500, 124], [530, 120], [552, 130], [570, 152]]
const hollowAt = (y: number): number => {
  const next = Math.max(1, HOLLOW.findIndex(([at]) => at >= y))
  const [a, b] = [HOLLOW[next - 1]!, HOLLOW[next]!]
  return a[1] + ((b[1] - a[1]) * Math.max(0, y - a[0])) / (b[0] - a[0])
}
const BUTT_FACE = 137
const BUTT_ENDS = 300

/** The fish-tail butt with the toe the free hand holds, and the ring that locks it to the receiver. */
function buildStock(build: Build): void {
  const { kit, group, late } = build
  const { M, cylinderZ } = kit
  const section = (x: number, low: number, high: number, width: number): [number, number, number, number] => [X(x), Y(low), Y(high), width]
  const butt = solid(kit, group, [
    section(BUTT_FACE, 560, 219, 0.034), section(158, 569, 221, 0.039), section(182, 564, 230, 0.041), section(212, 552, 245, 0.042), section(250, 526, 260, 0.043), section(285, 506, 271, 0.043),
    section(318, 507, 279, 0.043), section(334, 509, 282, 0.043), section(348, 498, 284, 0.043), section(354, 458, 285, 0.043), section(368, 440, 286, 0.044), section(400, 432, 288, 0.045), section(474, 430, 290, 0.047),
  ], M.rubber, 0.62, 'mg42-butt')
  // the loft ends square: its rear is pushed to the curve of the photo, less and less until the neck
  const square = butt.geometry
  butt.geometry = sharedGeometry(kit, 'mg42-butt-hollow', () => {
    const geometry = square.clone(), at = geometry.getAttribute('position')
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i) / SCALE + BUTT, share = Math.max(0, (BUTT_ENDS - x) / (BUTT_ENDS - BUTT_FACE))
      at.setX(i, X(x + (hollowAt(BORE - at.getY(i) / SCALE) - BUTT_FACE) * share))
    }
    geometry.computeVertexNormals()
    return geometry
  })
  solid(kit, group, [section(473, 431, 289, 0.0478), section(489, 431, 289, 0.0478)], late ? M.rubber : M.steelL, 0.5, 'mg42-band')
  solid(kit, group, [section(488.5, 432, 289, 0.0484), section(506, 432, 289, 0.0484)], M.rubber, 0.5, 'mg42-neck')
  solid(kit, group, [section(505.5, 430, 292, 0.05), section(519, 429, 294, 0.0502)], M.dark, 0.35, 'mg42-ring')
  cylinderZ(group, S(8), 0.012, M.steel, X(437), Y(433), 0, 12)
}

/** The pressed receiver: open under the feed, where the cases fall, with the tray of the belt over the opening. */
function buildReceiver(build: Build): void {
  const { kit, group } = build
  const { M, box, cylinderZ, cylinderX, sphere } = kit
  const section = (x: number, low: number, high: number, width: number): [number, number, number, number] => [X(x), Y(low), Y(high), width]
  solid(kit, group, [section(517, 428, 297, RECEIVER * 2), section(690, 428, 297, RECEIVER * 2)], M.metal, 0.24, 'mg42-rear')
  const low = Y(428), high = Y(327.5), round = S(17)
  const side = (across: 1 | -1): Outline => {
    const wall = across * -RECEIVER, inner = across * SHEET
    const [outside, inside] = [edgeOf([wall, low], across, 1, round, SHEET).slice(0, 7), edgeOf([wall, low], across, 1, round, SHEET).slice(7)]
    return [[wall, high], ...outside, [wall + across * 0.013, low], [wall + across * 0.013, low + SHEET], ...inside, [wall + inner, high]]
  }
  for (const across of [1, -1] as const) pressed(build, side(across), X(686), X(1470), M.metal)
  // the floor either side of the port, and the dark of the inside over it
  for (const [from, to] of [[686, PORT[0]], [PORT[1], 1470]] as const) box(group, S(to - from), SHEET, (RECEIVER - 0.013) * 2, M.metal, X((from + to) / 2), low + SHEET / 2, 0)
  box(group, S(1470 - 686), S(12), (RECEIVER - SHEET) * 2 - 0.0004, M.hole, X(1078), Y(334), 0)
  // the rivets, and the line of the rib they hold
  for (const [x, y] of [[717, 353], [920, 351], [1120, 349]] as const) {
    cylinderZ(group, S(14), (RECEIVER + 0.0007) * 2, M.dark, X(x), Y(y), 0, 20)
    for (const right of [-1, 1]) sphere(group, S(9), M.steel, X(x), Y(y), right * (RECEIVER - 0.0008), 2)
  }
  cylinderZ(group, S(11), (RECEIVER + 0.0012) * 2, M.metal, X(1411), Y(384), 0, 18)
  cylinderZ(group, S(5), (RECEIVER + 0.0016) * 2, M.hole, X(1411), Y(384), 0, 12)
  // the catches of the butt and of the buffer under the rear, and the cover of the port slid back under the feed
  sidePlate(kit, group, gun([[532, 418], [640, 418], [640, 431], [622, 441], [568, 446], [534, 441]]), -0.011, 0.011, M.dark)
  sidePlate(kit, group, gun([[641, 418], [691, 418], [691, 436], [676, 436], [641, 434]]), -0.008, 0.008, M.metal)
  cylinderZ(group, S(4), 0.0232, M.steel, X(570), Y(436), 0, 10)
  for (const right of [-1, 1]) cylinderX(group, S(6), S(240), M.steelL, X(1305), Y(430), right * 0.0142, 10)
  sidePlate(kit, group, gun([[1425, 418], [1494, 418], [1488, 435], [1462, 438], [1430, 434]]), -0.013, 0.013, M.dark)
  // the rib along the right the handle runs under, with the teeth of its rear
  sidePlate(kit, group, gun([[540, 377], [1180, 377], [1180, 384], [540, 384]]), RECEIVER - 0.0001, RECEIVER + 0.0016, M.metal)
  sidePlate(kit, group, gun([[540, 404], [1180, 404], [1180, 411], [540, 411]]), RECEIVER - 0.0001, RECEIVER + 0.0016, M.metal)
  for (let i = 0; i < 10; i++) box(group, S(9), S(18), 0.0022, M.dark, X(556 + i * 20), Y(394), RECEIVER + 0.0002)
}

/** The hinged feed cover, long as the receiver, and the tray the belt goes through under it. It is hinged at its front, so it is hung on a pivot that looks back: the clip lifts it by the rear. */
function buildCover(build: Build): void {
  const { kit, group, parts, late } = build
  const { M, box, cylinderY, cylinderZ, torus, sphere, THREE } = kit
  const back = kit.pivot(group, X(HINGE[0]), Y(HINGE[1]), 0)
  back.rotation.y = PI
  const cover = kit.pivot(back)
  parts.cover = cover
  const face = kit.pivot(cover)
  face.rotation.y = PI
  const at = (x: number, y: number): Point => [X(x) - X(HINGE[0]), Y(y) - Y(HINGE[1])]
  const section = (x: number, low: number, high: number, width: number): [number, number, number, number] => [at(x, 0)[0], at(0, low)[1], at(0, high)[1], width]
  solid(kit, face, [
    section(678, 318, 290, COVER * 2 - 0.0024), section(690, 327, 284, COVER * 2), section(808, 327, 284, COVER * 2), section(900, 327, 276, COVER * 2), section(1000, 327, 265, COVER * 2), section(1105, 327, 250, COVER * 2),
    section(1165, 327, 239, COVER * 2), section(1220, 327, 236, COVER * 2),
  ], M.metal, 0.24, 'mg42-cover')
  solid(kit, face, [section(1219, 271, 236.5, COVER * 2 - 0.0006), section(1430, 271, 238.5, COVER * 2 - 0.0006), section(1443, 271, 246, COVER * 2 - 0.004)], M.metal, 0.24, 'mg42-cover-feed')
  // the ribs pressed on its back, the domes of the feed's rivets, the studs of the ring sight
  const place = (x: number, y: number): Point => at(x, y)
  if (!late) for (const x of [1285, 1346, 1407]) { const [px, py] = place(x, 254); for (const right of [-1, 1]) sphere(face, S(13), M.steel, px, py, right * (COVER - 0.0036), 3) }
  for (const [x, y] of [[1155, 239], [1306, 235]] as const) { const [px, py] = place(x, y); cylinderY(face, S(17), 0.0034, M.metal, px, py, 0, 18); cylinderY(face, S(8), 0.0052, M.dark, px, py, 0, 14) }
  { const [px, py] = place(1255, 250); box(face, S(9), S(34), COVER * 2 + 0.0006, M.dark, px, py, 0) }
  // the catch at the rear that is pushed ahead to open it, and its ring
  sidePlate(kit, face, [place(664, 296), place(668, 281), place(725, 274), place(812, 278), place(818, 288), place(700, 296)], -0.0125, 0.0125, M.metal)
  { const [px, py] = place(790, 274); cylinderY(face, S(20), 0.004, M.dark, px, py, 0, 20) }
  { const [px, py] = place(671, 268); torus(face, new THREE.TorusGeometry(S(14), 0.0014, 8, 22), M.steel, px, py, 0) }
  // the pawls that pull the belt, under the front of the cover
  for (const x of [1262, 1346]) { const [px, py] = place(x, 284); box(face, S(20), S(28), 0.008, M.steel, px, py, -0.011) }

  // the tray: its floor, its curved lip out of the left and the two ends that guide the belt; low on the right where the belt leaves empty
  const lip = [[-RECEIVER + 0.0002, Y(306)], [-RECEIVER - 0.006, Y(307)], [-RECEIVER - 0.0125, Y(313)], [-RECEIVER - 0.0145, Y(323)], [-RECEIVER - 0.0125, Y(326)], [-RECEIVER - 0.0095, Y(318)], [-RECEIVER - 0.004, Y(314)], [-RECEIVER + 0.0002, Y(348)]] as const
  pressed(build, lip, X(1222), X(1456), M.metal)
  box(group, S(1456 - 1222), S(14), RECEIVER * 2 - 0.0006, M.steel, X(1339), Y(314), 0)
  for (const [x, top, low] of [[1212, 268, 326], [1462, 256, 341]] as const) box(group, S(10), S(low - top), 0.0106, M.steelL, X(x), Y((top + low) / 2), -RECEIVER - 0.0051)
  box(group, S(1456 - 1222), S(9), 0.006, M.metal, X(1339), Y(317), RECEIVER + 0.0022)
  // the hinge
  cylinderZ(group, S(10), RECEIVER * 2 + 0.0064, M.steel, X(HINGE[0] + 6), Y(HINGE[1] - 6), 0, 16)
}

/** The drum of fifty hung on the left of the feed, and the belt that goes from it to the tray: they leave together. */
function buildDrum({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderY, sphere } = kit
  const belt = kit.pivot(group, X(FEED), Y(429), -RECEIVER - 0.064)
  parts.belt = belt
  const radius = 0.059, half = 0.046
  cylinderX(belt, radius, half * 2, M.green, 0, 0, 0, 36)
  for (const end of [-1, 1]) cylinderX(belt, radius + 0.002, 0.004, M.green, end * half, 0, 0, 36)
  // the ends: a groove round the lid and its axle, each right through the drum
  for (const [round, out, material, sides] of [[radius * 0.72, 0.0044, M.dark, 32], [radius * 0.66, 0.0066, M.green, 32], [0.009, 0.0088, M.steel, 16]] as const) cylinderX(belt, round, (half + out) * 2, material, 0, 0, 0, sides)
  for (const x of [-0.016, 0.016]) cylinderX(belt, radius + 0.0012, 0.004, M.green, x, 0, 0, 36)
  // the mouth it feeds by, with the hook that goes over the tray, and its folding handle
  box(belt, half * 2 - 0.004, 0.022, 0.032, M.green, 0, 0.0465, 0.0275)
  box(belt, half * 2 - 0.012, 0.004, 0.024, M.dark, 0, 0.0577, 0.0275)
  for (const x of [-0.03, 0.03]) cylinderY(belt, 0.002, 0.03, M.steel, x, radius + 0.009, -0.014, 8)
  cylinderX(belt, 0.0034, 0.064, M.steel, 0, radius + 0.024, -0.014, 12)
  sphere(belt, 0.004, M.steel, half - 0.001, 0.0505, 0.0275, 1)
  // the rounds in the open links of the belt, nose to the muzzle: 57 mm of case, its shoulder and the bullet
  for (let i = 0; i < 6; i++) {
    const t = i / 5, z = 0.0275 + t * 0.047, y = 0.059 + Math.sin(Math.min(1, t * 1.5) * PI * 0.5) * 0.0085
    cylinderX(belt, 0.0058, 0.045, M.brass, -0.012, y, z, 12)
    cylinderX(belt, 0.0058, 0.007, M.brass, 0.014, y, z, 12, 0.0044)
    cylinderX(belt, 0.0042, 0.006, M.brass, 0.0205, y, z, 12)
    cylinderX(belt, 0.0041, 0.019, M.copper, 0.033, y, z, 10, 0.0008)
    for (const x of [-0.022, -0.004]) cylinderX(belt, 0.0067, 0.006, M.dark, x, y, z, 12)
  }
}

/** The belt with no box to it: in at the tray, over its lip and hanging down the left, nose to the muzzle. */
function buildLooseBelt({ kit, group, parts }: Build): void {
  const { M, cylinderX } = kit
  const belt = kit.pivot(group, X(FEED), Y(303), -RECEIVER)
  parts.belt = belt
  for (let i = 0; i < 14; i++) {
    // the first ones flat in the tray, then round the lip, then straight down with a little sway
    const flat = Math.min(i, 2), down = Math.max(0, i - 3)
    const z = 0.016 - flat * 0.0136 - (i > 2 ? 0.0112 : 0) - Math.sin(down * 0.42) * 0.004 - (i > 3 ? 0.004 : 0), y = 0.0015 - (i > 2 ? 0.0078 : 0) - down * 0.0134, x = down * -0.0011
    cylinderX(belt, 0.0059, 0.0385, M.brass, x - 0.013, y, z, 12)
    cylinderX(belt, 0.0059, 0.006, M.brass, x + 0.0092, y, z, 12, 0.0043)
    cylinderX(belt, 0.0041, 0.007, M.brass, x + 0.0157, y, z, 12)
    cylinderX(belt, 0.0039, 0.0195, M.copper, x + 0.0289, y, z, 10, 0.0008)
    for (const at of [-0.0225, -0.0045]) cylinderX(belt, 0.007, 0.0075, M.dark, x + at, y, z, 12)
  }
}

/** The bolt over the port, and the cocking handle on the right: a slide with an upright hand piece, that stays forward while the gun fires. */
function buildCharging({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderY } = kit
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = 0.09
  box(bolt, S(190), S(48), RECEIVER * 2 - 0.012, M.steelL, X(1300), Y(372), 0)
  cylinderX(bolt, S(20), S(60), M.steel, X(1420), Y(BORE + 14), 0, 18)
  const handle = kit.pivot(group)
  parts.boltHandle = handle
  sidePlate(kit, handle, gun([[846, 384.5], [936, 384.5], [936, 403.5], [846, 403.5]]), RECEIVER - 0.0002, RECEIVER + 0.0062, M.steel)
  box(handle, S(44), S(30), 0.0105, M.metal, X(884), Y(394), RECEIVER + 0.0082)
  cylinderY(handle, 0.0064, S(150), M.dark, X(884), Y(418), RECEIVER + 0.0136, 20)
  for (const y of [346, 490]) cylinderY(handle, 0.0072, S(9), M.metal, X(884), Y(y), RECEIVER + 0.0136, 20)
}

const GRIP_REAR: readonly Point[] = [[697, 939], [676, 926], [650, 886], [630, 886], [545, 931], [500, 940], [420, 938]]
const GRIP_FRONT: readonly Point[] = [[697, 964], [640, 965], [560, 1010], [532, 1045], [500, 1046], [480, 1055], [460, 1078], [449, 1100], [420, 1102]]
const across = (line: readonly Point[], y: number): number => {
  const next = Math.max(1, line.findIndex(([at]) => at <= y))
  const [a, b] = [line[next - 1]!, line[next]!]
  return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0])
}

/** The trigger housing under the receiver, the steel frame of the grip with its two grooved red-brown sides, and the safety that goes across it. */
function buildGrip({ kit, group, parts, late }: Build): void {
  const { M, box, cylinderZ } = kit
  sidePlate(kit, group, gun([[772, 418], [916, 418], [916, 471], [786, 471], [772, 462]]), -0.0085, 0.0085, M.metal)
  for (const [x, y, radius, material] of [[798, 445, 13, M.steelL], [889, 453, 13, M.metal]] as const) cylinderZ(group, S(radius), 0.0192, material, X(x), Y(y), 0, 20)
  box(group, S(3.5), S(24), 0.0196, M.dark, X(889), Y(453), 0)
  sidePlate(kit, group, gun([[1109, 418], [1186, 418], [1184, 466], [1109, 466]]), -0.0085, 0.0085, M.metal)
  piercedPlate(kit, group, gun([[1040, 462], [1184, 462], [1185, 505], [1180, 536], [1164, 553], [1140, 562], [1082, 562], [1062, 553], [1044, 545], [1030, 548]]), [gun(slot(1053, 1175, 463.5, 552))], -0.0056, 0.0056, M.metal)
  const centre: Point = [X(960), Y(560)]
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  parts.grip = grip
  const local = (points: Outline): Outline => points.map(([x, y]) => [X(x) - centre[0], Y(y) - centre[1]] as const)
  // the frame shows as a rim round the sides
  sidePlate(kit, grip, local([[917, 412], [1108, 412], [1108, 452], [1080, 462], [1056, 484], [1052, 505], [1052, 536], [1030, 549], [1014, 572], [984, 622], [970, 660], [973, 690], [960, 710], [905, 710], [884, 688], [875, 652], [880, 624], [904, 572], [922, 530], [925, 500], [917, 472]]), -0.0092, 0.0092, M.metal)
  const line = (points: readonly Point[]): Point[] => points.map(([y, x]) => [X(x) - centre[0], Y(y) - centre[1]])
  const widths = ([[697, 0.024], [676, 0.0285], [650, 0.0305], [560, 0.031], [500, 0.0305], [449, 0.029], [420, 0.0275]] as const).map(([y, width]): Point => [Y(y) - centre[1], width])
  standing(kit, grip, line(GRIP_REAR), line(GRIP_FRONT), widths, late ? M.rubber : M.bake, 'mg42-grip')
  sharp(kit, () => {
    for (let i = 0; i < 17; i++) {
      const y = 488 + i * 11.4, rear = across(GRIP_REAR, y), front = across(GRIP_FRONT, y)
      for (const side of [-1, 1]) box(grip, S((front - rear) * 0.5), 0.0013, 0.0011, M.hole, X((rear + front) / 2) - centre[0], Y(y) - centre[1], side * (y > 640 ? 0.0149 - (y - 640) * 0.00003 : 0.0151))
    }
  })
  for (const [x, y] of [[1000, 504], [922, 645]] as const) {
    cylinderZ(grip, S(10), 0.0322, M.steel, X(x) - centre[0], Y(y) - centre[1], 0, 18)
    box(grip, S(3), S(17), 0.0326, M.hole, X(x) - centre[0], Y(y) - centre[1], 0)
  }
  // the button of the safety, out on the right as it is to fire
  cylinderZ(grip, S(13), 0.034, M.steel, X(975) - centre[0], Y(457) - centre[1], 0.0022, 22)
  cylinderZ(grip, S(7), 0.0346, M.dark, X(975) - centre[0], Y(457) - centre[1], 0.0022, 18)
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, X(1088), Y(478))
}

/** The pressed jacket round the barrel: slots on the left and on top, and the whole of the right open for the barrel to be swung out. */
function buildJacket(build: Build): void {
  const { kit, group } = build
  const { M, box, cylinderX, cylinderZ, cylinderY } = kit
  const { rear, front, top, bottom, round } = TUBE
  const [high, low, from, to] = [Y(top), Y(bottom), X(rear), X(front)]
  for (const z of [1, -1] as const) for (const up of [1, -1] as const) pressed(build, edgeOf([-z * JACKET, up > 0 ? low : high], z, up, S(round), SHEET), from, to, M.metal)
  const slots = [[1790, 1892], [1918, 2020], [2046, 2146], [2173, 2273], [2299, 2399], [2424, 2522], [2547, 2589]] as const
  const flat: Outline = [[rear, top + round], [front, top + round], [front, bottom - round], [rear, bottom - round]]
  piercedPlate(kit, group, gun(flat), [...slots.map(([a, b]) => gun(slot(a, b, 321, 365))), gun([[1722, 320], [1746, 320], [1746, 370], [1722, 370]])], -JACKET, -JACKET + SHEET, M.metal)
  piercedPlate(kit, group, gun(flat), [gun(slot(1690, 2505, 312, 386))], JACKET - SHEET, JACKET, M.metal)
  // the top and the bottom, cut flat and laid down
  const lid = JACKET - S(round)
  const plan: Outline = [[from, -lid], [to, -lid], [to, lid], [from, lid]]
  const over = piercedPlate(kit, group, plan, slots.slice(1, 6).map(([a, b]) => slot(X(a), X(b), -0.0085, 0.0085)), high - SHEET, high, M.metal)
  over.rotation.x = -PI / 2
  const under = piercedPlate(kit, group, plan, slots.slice(1, 5).map(([a, b]) => slot(X(a) + 0.02, X(b) - 0.004, -0.007, 0.007)), low, low + SHEET, M.metal)
  under.rotation.x = -PI / 2
  // the collar of the receiver, its lugs, and the lever that lets the barrel out on the right
  const collar = (x: number, high2: number, low2: number, width: number): [number, number, number, number] => [X(x), Y(low2), Y(high2), width]
  solid(kit, group, [collar(1468, 292, 424, 0.0522), collar(1474, 276, 428, 0.0546), collar(1493, 276, 428, 0.0546), collar(1507, 284, 416, 0.0516)], M.metal, 0.26, 'mg42-collar')
  sidePlate(kit, group, gun([[1505, 318], [1558, 322], [1558, 376], [1505, 380]]), -JACKET - 0.0012, -JACKET + 0.0004, M.metal)
  sidePlate(kit, group, gun([[1505, 306], [1672, 316], [1684, 332], [1684, 368], [1672, 384], [1505, 392]]), JACKET - 0.0004, JACKET + 0.0024, M.metal)
  sidePlate(kit, group, gun([[1560, 336], [1664, 340], [1664, 358], [1560, 362]]), JACKET + 0.002, JACKET + 0.0042, M.dark)
  cylinderZ(group, S(12), 0.0012, M.steel, X(1707), Y(343), -JACKET - 0.0004, 18)
  // the front, closing round the muzzle
  solid(kit, group, [collar(2620, 288.6, 409.4, JACKET * 2 - 0.0004), collar(2650, 292, 404, 0.0462), collar(2692, 300, 392, 0.0392), collar(2704, 302, 390, 0.0374)], M.metal, 0.42, 'mg42-nose')
  // what hangs under it: the latch, the lugs and the ring of the sling
  sidePlate(kit, group, gun([[1672, 409.6], [1766, 409.6], [1766, 424], [1678, 424]]), -0.012, 0.012, M.steel)
  sidePlate(kit, group, gun([[1788, 409.6], [1826, 409.6], [1826, 427], [1792, 427]]), -0.009, 0.009, M.dark)
  sidePlate(kit, group, gun([[1952, 409.6], [2036, 409.6], [2012, 424], [1992, 427], [1954, 425]]), -0.0075, 0.0075, M.metal)
  cylinderX(group, S(9), S(38), M.metal, X(2265), Y(414), 0, 14)
  box(group, S(26), S(8), 0.012, M.metal, X(2335), Y(284.5), 0)
  cylinderY(group, S(6), S(16), M.dark, X(2331), Y(280), 0, 12)
}

/** The barrel inside, the recoil booster at its end: the pierced collar, its four fins and the cone. */
function buildBarrel({ kit, group, parts, caliber, late }: Build, length: number): void {
  const { M, box } = kit
  const bore = boreIn(caliber, BARREL_RADIUS)
  heatify(parts.glow, boredX(kit, group, { radius: 0.0125, bore, length: X(1690) - X(1508), material: M.steel, x: (X(1690) + X(1508)) / 2, segments: 24 }))
  heatify(parts.glow, boredX(kit, group, { radius: 0.0112, radiusEnd: BARREL_RADIUS, bore, length: length - 0.04 - X(1690), material: M.steel, x: (length - 0.04 + X(1690)) / 2, segments: 24 }))
  recordFitting(parts, 'muzzle_default', group, () => {
    const hollow = bore + BORE_CLEARANCE
    const ring = (from: number, to: number, radius: number, end: number, material: THREE_NS.Material): void =>
      void heatify(parts.glow, boredX(kit, group, { radius: S(radius), radiusEnd: S(end), bore: hollow, length: X(to) - X(from), material, x: (X(from) + X(to)) / 2, segments: 28 }))
    ring(2703, 2710, 41, 41, M.dark)
    ring(2709, 2750, 45, 45, M.metal)
    ring(2749, 2758, 50, 54, M.dark)
    ring(2757, 2801, 51, 51, M.metal)
    if (late) {
      ring(2800, 2857, 53, 50, M.metal)
      for (let i = 0; i < 26; i++) {
        const turn = (i / 26) * PI * 2
        box(group, S(40), S(7), S(6), M.dark, X(2828), Math.cos(turn) * S(53), Math.sin(turn) * S(53)).rotation.x = turn
      }
    } else for (let i = 0; i < 4; i++) {
      ring(2800 + i * 14, 2807.5 + i * 14, 57, 57, M.metal)
      ring(2807 + i * 14, 2814.5 + i * 14, 50, 50, M.dark)
    }
    ring(2856, 2866, 48, 40, M.metal)
    ring(2865, 2951, 25, 36.5, M.steel)
    ring(2950.5, 2957, 36.5, 35, M.steelL)
    for (let i = 0; i < 12; i++) {
      const turn = (i / 12 + 1 / 24) * PI * 2
      box(group, S(15), 0.0012, S(14), M.hole, X(2778), Math.cos(turn) * S(50.6), Math.sin(turn) * S(50.6)).rotation.x = turn
    }
  })
  boreBottom(kit, group, { muzzle: length, bore })
}

/** The sights, both up: the leaf of the rear one with its notch and its slide, and the folding post at the front. */
function buildSights({ kit, group, parts, late }: Build): void {
  const { M, box, cylinderZ } = kit
  for (const side of [-1, 1]) piercedPlate(kit, group, gun([[1582, 288.4], [1582, 262], [1598, 244], [1626, 240], [1795, 242], [1797, 288.4]]), [gun(slot(1640, 1734, 274, 286))], side * 0.0052 - 0.0011, side * 0.0052 + 0.0011, M.metal)
  box(group, S(170), S(6), 0.0086, M.dark, X(1708), Y(284), 0)
  for (const [x, y, radius] of [[1606, 258, 11], [1622, 272, 7], [1759, 252, 7]] as const) cylinderZ(group, S(radius), 0.0142, M.dark, X(x), Y(y), 0, 14)
  // the leaf, lying along the gun, the marks of its ranges and the slide with its two knobs
  sidePlate(kit, group, gun([[1592, 219], [1640, 219], [1784, 231], [1796, 238], [1796, 246], [1760, 246], [1592, 236]]), -0.0036, 0.0036, M.metal)
  for (let i = 0; i < 14; i++) box(group, S(2.4), S(11), 0.0078, M.hole, X(1642 + i * 8), Y(224.5 + i * 0.68), 0)
  cylinderZ(group, S(15), 0.0165, M.dark, X(1607), Y(224), 0, 20)
  cylinderZ(group, S(9), 0.019, M.metal, X(1607), Y(224), 0, 16)
  for (const side of [-1, 1]) sidePlate(kit, group, gun([[1566, 230], [1569, 218], [1573, SIGHT - 2], [1580, SIGHT - 2], [1584, 214], [1596, 218], [1596, 232]]), Math.min(side * 0.0009, side * 0.0052), Math.max(side * 0.0009, side * 0.0052), M.dark)
  sidePlate(kit, group, gun([[1568, 226], [1573, SIGHT + 9], [1580, SIGHT + 9], [1584, 226]]), -0.001, 0.001, M.dark)
  if (late) {
    // the anti-aircraft sight, folded ahead of it
    sidePlate(kit, group, gun([[1794, 288.4], [1794, 262], [1812, 250], [1890, 246], [2010, 250], [2090, 262], [2100, 272], [2100, 288.4]]), -0.0088, 0.0088, M.metal)
    sidePlate(kit, group, gun([[1880, 250], [1896, 236], [1914, 228], [1934, 236], [1950, 252]]), -0.0066, 0.0066, M.dark)
    for (const x of [1822, 2084]) cylinderZ(group, S(8), 0.0204, M.dark, X(x), Y(270), 0, 14)
  }
  // the front one: its long base on the jacket and the post in its two ears
  sidePlate(kit, group, gun([[2536, 290], [2550, 276], [2624, 276], [2680, 292], [2736, 298], [2736, 304], [2536, 304]]), -0.006, 0.006, M.metal)
  for (const x of [2573, 2616]) cylinderZ(group, S(5), 0.0136, M.steelL, X(x), Y(286), 0, 12)
  sidePlate(kit, group, gun([[2546, 278], [2550, 262], [2558, 250], [2552, 206], [2552, 196], [2578, 196], [2580, 206], [2576, 278]]), -0.0034, 0.0034, M.metal)
  parts.sights = [sidePlate(kit, group, gun([[2561, 198], [2563, SIGHT], [2570, SIGHT], [2574, 198]]), -0.0011, 0.0011, M.dark)]
}

/** The bipod under the front of the jacket: two pressed legs with the spades of their feet, back under the gun when folded. */
function buildBipod({ kit, group }: Build): void {
  const { M, box, cylinderZ, cylinderY } = kit
  sidePlate(kit, group, gun([[2438, 409.6], [2632, 409.6], [2616, 418], [2602, 420], [2602, 456], [2536, 456], [2520, 420], [2438, 420]]), -0.0095, 0.0095, M.dark)
  cylinderZ(group, S(25), 0.034, M.metal, X(2575), Y(478), 0, 26)
  cylinderZ(group, S(16), 0.0364, M.dark, X(2575), Y(478), 0, 20)
  box(group, S(60), S(40), 0.018, M.metal, X(2568), Y(458), 0)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(group, X(2575), Y(480), side * 0.0125)
    bipodLeg(leg, [side * -0.34, 0, 0.05], -1)
    box(leg, 0.0195, 0.082, 0.0088, M.metal, 0, -0.05, 0)
    cylinderY(leg, 0.0068, 0.19, M.metal, 0, -0.165, 0, 14, 0.0086)
    box(leg, 0.0035, 0.045, 0.0092, M.hole, 0.004, -0.052, 0)
    box(leg, 0.013, 0.011, 0.0088, M.dark, -0.0095, -0.142, 0)
    box(leg, 0.0105, 0.03, 0.014, M.metal, 0.0018, -0.262, 0)
    // the spade
    sidePlate(kit, leg, [[-0.008, -0.268], [0.012, -0.268], [0.03, -0.29], [0.031, -0.3], [0.012, -0.303], [-0.006, -0.296]], -0.0085, 0.0085, M.metal)
  }
}

/** The MG42 and, with the look of `mg3`, the MG3: belt fed from the left, the cover hinged at the front, the cases out of the bottom and the barrel out of the right side of its jacket. */
export function buildMg42(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  // the MG3 is 5 mm longer: the model is drawn as the MG42 and stretched that much
  const length = 1.22, late = options.look === 'mg3'
  const parts: ModelParts = { family: 'belt', glow: [] }
  const build: Build = { kit, group, parts, caliber: options.cal ?? '7,92×57', late }
  buildStock(build)
  buildReceiver(build)
  buildCover(build)
  if (late) buildLooseBelt(build)
  else buildDrum(build)
  buildCharging(build)
  buildGrip(build)
  buildJacket(build)
  buildBarrel(build, length)
  buildSights(build)
  recordFitting(parts, 'bipod', group, () => buildBipod(build))
  parts.mag = null
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, X((PORT[0] + PORT[1]) / 2), Y(436), 0)
  parts.ejectSide = 'down'
  parts.loadPort = kit.mark(group, X(FEED), Y(306), 0)
  parts.topLoad = kit.mark(group, X(FEED), Y(236), 0)
  parts.places = { sling: { position: [X(2265), Y(424), 0], secondary: [X(437), Y(440), 0] } }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: X(517),
    receiverEnd: X(1506),
    receiverHeight: S(131),
    receiverWidth: RECEIVER * 2,
    handguardEnd: X(2500),
    magazineX: X(FEED),
    gripX: X(960),
    hasRail: false,
  }
  return { group, parts }
}
