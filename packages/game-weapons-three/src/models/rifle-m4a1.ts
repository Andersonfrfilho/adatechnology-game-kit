import type * as THREE_NS from 'three'

import { captured, recordFitting } from './capture'
import { rail, scope } from './details'
import { extrudedProfile } from './extruded-profile'
import { heatify } from './kit'
import type { ModelKit } from './kit'
import { solid } from './loft'
import { BORE_CLEARANCE, boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger } from './pistol-guard'
import { raisedText } from './raised-text'
import { control, sharp } from './shotgun-parts'
import { sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The M4A1 with the rail handguard, traced from "PEO M4 Carbine RAS M68 CCO.png", photo courtesy of PEO Soldier, public domain,
// https://commons.wikimedia.org/wiki/File:PEO_M4_Carbine_RAS_M68_CCO.png. No marks and no lettering.
// The outlines are in the units of that trace: x from the butt, y down, the bore at BORE. Its rail teeth are 11 units apart and a Picatinny rail's are 10 mm, so the stock in
// the photo is in (757 mm) and a unit is SCALE mm. Metres in the model: x from the butt with the stock out, y up from the bore, z to the right.

type Point = readonly [number, number]

const PI = Math.PI
const BORE = 108.5
const SCALE = 757 / 840 / 1000
/** The way of the stock from in to out, metres. */
const STOCK_OUT = 0.083
const X = (x: number): number => STOCK_OUT + x * SCALE
/** The stock itself, drawn out. */
const S = (x: number): number => x * SCALE
const Y = (y: number): number => (BORE - y) * SCALE
const gun = (points: Outline): Outline => points.map(([x, y]) => [X(x), Y(y)] as const)
const butt = (points: Outline): Outline => points.map(([x, y]) => [S(x), Y(y)] as const)

/** Half widths: the upper receiver, the lower one behind the well, the well. */
const UPPER = 0.0132
const LOWER = 0.0112
const WELL = 0.0148
const BARREL_RADIUS = 0.0086
/** The round of the bolt's way on the left: its radius, and how far to the right of the bore its middle is. */
const WAY = { radius: 0.02, z: 0.005 } as const
/** The ejection port: rear, front, bottom, top. */
const PORT = [X(309), X(391), Y(112), Y(98)] as const
/** The bolt's way; the handle is drawn as far. */
const STROKE = 0.075
/** The rail of the receiver and of the handguard are one line: the top of its base. */
const RAIL_TOP = Y(80)
const HANDGUARD = { from: 431, to: 600, half: 0.0195 } as const
/** How far the optic's base is raised over the rail, metres. */
const ACOG_RISER = 0.0125
/** The selector turns a quarter from each position to the next: safe behind, semi down, automatic ahead. */
const SELECTOR_STEP = -PI / 2

interface Build {
  readonly kit: ModelKit
  readonly group: THREE_NS.Group
  readonly parts: ModelParts
  readonly caliber: string
}

/** The upper receiver, hollow behind the port, with the forward assist, the deflector and the open cover of the port. */
function buildUpper({ kit, group, parts, caliber }: Build): void {
  const { M, box, cylinderX, cylinderZ } = kit
  const walls = gun([[211, 127], [408, 127], [408, 88], [402, 84], [235, 84], [226, 93], [211, 93]])
  sidePlate(kit, group, walls, -UPPER, -UPPER + 0.003, M.metal)
  sidePlate(kit, group, walls, UPPER - 0.003, UPPER, M.metal, PORT)
  const roof = gun([[236, 87], [408, 87], [408, 81.5], [236, 81.5]])
  sidePlate(kit, group, roof, -0.0074, 0.0074, M.metal)
  sharp(kit, () => rail(kit, group, X(236), X(408) - X(236), RAIL_TOP - 0.0005, 0, 0.0188))
  // the round way the bolt runs in, swelling out of the left side, and the block of the gas key over it
  const way = new kit.THREE.CylinderGeometry(WAY.radius, WAY.radius, X(405) - X(226), 14, 1, false, PI - 0.6, 1.2)
  way.rotateZ(PI / 2)
  kit.torus(group, way as never, M.metal, (X(226) + X(405)) / 2, 0, WAY.z)
  sidePlate(kit, group, gun([[352, 87.5], [382, 87.5], [379, 101], [355, 101]]), -UPPER - 0.0021, -UPPER + 0.001, M.metal)
  // the ring the barrel nut goes on, and the dark behind the bolt
  boredX(kit, group, { radius: 0.0129, bore: 0.0088, length: 0.012, material: M.metal, x: X(401), segments: 20 })
  box(group, PORT[1] - PORT[0] + 0.008, 0.02, 0.0014, M.hole, (PORT[0] + PORT[1]) / 2, 0.003, -0.0085)

  // the forward assist: its housing and the plunger's button behind it
  cylinderX(group, 0.0084, X(266) - X(216), M.metal, (X(216) + X(266)) / 2, Y(110.5), 0.0142, 16)
  cylinderX(group, 0.0058, 0.012, M.steel, X(209), Y(110.5), 0.0152, 14)
  cylinderX(group, 0.0072, 0.004, M.steel, X(203.5), Y(110.5), 0.0152, 14)
  // the deflector behind the port
  sidePlate(kit, group, gun([[287, 109], [289, 92], [299, 88.5], [307, 93], [308, 105], [300, 107]]), UPPER - 0.001, UPPER + 0.0068, M.metal)
  // the cover of the port on its rod: drawn open, hanging from it, and shut at rest
  const hinge = { y: Y(117), z: UPPER + 0.0022 }
  cylinderX(group, 0.0019, X(404) - X(305), M.steel, (X(305) + X(404)) / 2, hinge.y, hinge.z, 8)
  const cover = kit.pivot(group, 0, hinge.y, hinge.z)
  cover.name = 'port-cover'
  const leaf = kit.pivot(cover, 0, -hinge.y, -hinge.z)
  sidePlate(kit, leaf, gun([[309, 118], [392, 118], [392, 136], [389, 139], [312, 139], [309, 136]]), UPPER + 0.0013, UPPER + 0.0031, M.metal)
  for (const [from, to] of [[313, 340], [360, 388]] as const) sidePlate(kit, leaf, gun([[from, 121], [to, 121], [to, 135], [from, 135]]), UPPER + 0.0025, UPPER + 0.0044, M.dark)
  cylinderZ(leaf, 0.0028, 0.0044, M.steel, X(350), Y(130), UPPER + 0.0044, 10)
  cover.rotation.x = -Math.PI
  parts.portCover = cover
  parts.portCoverOpen = 0

  // the carrier with the bolt's head at its front, seen through the port
  const bolt = kit.pivot(group)
  bolt.name = 'bolt'
  parts.bolt = bolt
  parts.stroke = STROKE
  cylinderX(bolt, 0.0082, X(369) - X(300), M.steel, (X(300) + X(369)) / 2, 0, 0.0009, 18)
  cylinderX(bolt, 0.0066, X(391) - X(369), M.steelL, (X(369) + X(391)) / 2 - 0.0005, 0, 0.0009, 16)
  box(bolt, X(338) - X(312), 0.0024, 0.0016, M.dark, X(325), -0.0008, 0.009)
  boredX(kit, group, { radius: 0.0098, bore: boreIn(caliber, BARREL_RADIUS), length: 0.014, material: M.steel, x: X(401) })
  parts.chamber = kit.mark(group, X(393), 0, 0)
}

/** The T of the charging handle over the stock's tube, its latch on the left, and the bar it is pulled by under the rail. */
function buildChargingHandle({ kit, group, parts }: Build): void {
  const { M, box } = kit
  const x = X(211), y = Y(87)
  const handle = control(kit, group, 'bolt-handle', x, y, 0)
  parts.boltHandle = handle
  parts.boltHandleRest = x
  parts.boltHandlePull = { travel: STROKE, turn: 0 }
  box(handle, 0.0095, 0.0092, 0.024, M.dark, 0, 0, 0)
  for (const side of [-1, 1]) {
    box(handle, 0.0085, 0.0086, 0.011, M.dark, 0.0012, 0, side * 0.0172, 0, side * 0.22)
    for (let i = 0; i < 3; i++) box(handle, 0.0016, 0.0074, 0.0014, M.metal, -0.0026, 0, side * (0.0142 + i * 0.0027))
  }
  box(handle, 0.016, 0.0062, 0.0036, M.metal, 0.0085, 0, -0.0188, 0, -0.12)
  box(handle, X(330) - X(214), 0.0036, 0.0088, M.dark, (X(214) + X(330)) / 2 - x, Y(90.5) - y, 0)
}

/** The lower receiver with the well, the guard, the grip and the trigger. */
function buildLower({ kit, group, parts }: Build): void {
  const { M, cylinderZ } = kit
  sidePlate(kit, group, gun([
    [201, 126.8], [404, 126.8], [404, 137], [396, 142], [331, 142], [331, 163], [318, 163], [310, 161.5], [262, 161.5], [262, 164], [227, 164], [226, 157], [221, 150], [213, 146], [203, 145],
  ]), -LOWER, LOWER, M.metal)
  // the ring the stock's tube screws into
  sidePlate(kit, group, gun([[201, 127], [211, 127], [211, 96], [208, 93], [201, 93]]), -0.0118, 0.0118, M.metal)
  sidePlate(kit, group, gun([[331, 141], [396, 141], [396, 165], [399, 175], [396, 181], [325, 195], [324, 165]]), -WELL, WELL, M.metal)
  sidePlate(kit, group, gun([[326, 185.5], [399.5, 172.5], [399, 177], [396, 182.5], [325, 196]]), -WELL - 0.0013, WELL + 0.0013, M.metal)
  // on the left: the rib down the back of the well, the step of the well's front, and what is stamped on it
  sidePlate(kit, group, gun([[331.5, 128], [346.5, 128], [346.5, 186], [331.5, 188.5]]), -WELL - 0.0012, -LOWER + 0.0008, M.metal)
  raisedText(kit, group, { text: 'M4A1', x: X(372), y: Y(152), z: -WELL, side: -1, height: 0.0034 })
  raisedText(kit, group, { text: 'CAL 5.56 MM', x: X(372), y: Y(160), z: -WELL, side: -1, height: 0.002 })
  // the fence round the magazine's button, and the pins
  sidePlate(kit, group, gun([[309, 142], [326, 142], [326, 159], [309, 159]]), LOWER - 0.001, LOWER + 0.0022, M.metal)
  for (const [x, y, radius, half] of [[231, 133, 0.0046, LOWER + 0.0011], [402, 132, 0.0044, LOWER + 0.0012], [282, 151, 0.0021, LOWER + 0.0006], [303, 143.5, 0.0021, LOWER + 0.0006]] as const) {
    cylinderZ(group, radius, half * 2, M.dark, X(x), Y(y), 0, 14)
  }

  const centre: Point = [X(222), Y(208)]
  const tilt = -0.36
  const grip = kit.pivot(group, centre[0], centre[1], 0)
  grip.name = 'grip'
  grip.rotation.z = tilt
  parts.grip = grip
  const local = ([x, y]: Point): Point => {
    const dx = X(x) - centre[0], dy = Y(y) - centre[1]
    return [dx * Math.cos(tilt) + dy * Math.sin(tilt), -dx * Math.sin(tilt) + dy * Math.cos(tilt)]
  }
  const rear = ([[179, 250], [200, 216], [216, 191], [224, 178], [227, 170], [229, 158], [231, 148]] as const).map(local)
  const front = ([[231, 262], [234, 254], [234, 248], [246, 224], [252, 209], [260, 195], [262, 184], [262.5, 172], [261, 156]] as const).map(local)
  const heights: readonly Point[] = [[-0.0475, 0.027], [-0.043, 0.029], [-0.03, 0.0285], [-0.012, 0.0275], [0.006, 0.0265], [0.022, 0.0255], [0.034, 0.0245], [0.0415, 0.0236], [0.052, 0.0196]]
  standing(kit, grip, rear, front, heights, M.rubber, 'm4a1-grip')
  // the ledge between the fingers
  sidePlate(kit, group, gun([[249, 206], [255, 206], [258, 214], [256, 219], [247, 221]]), -0.0085, 0.0085, M.rubber)
  for (const side of [-1, 1]) sharp(kit, () => {
    // the chequered panel, on the flats
    for (let row = 0; row < 9; row++) for (let i = 0; i < 4; i++) kit.box(grip, 0.0032, 0.0032, 0.0014, M.dark, -0.0052 + i * 0.005 + (row % 2) * 0.0025, -0.036 + row * 0.0052, side * (0.0141 - row * 0.00011), PI / 4)
  })

  // the guard: the strap under the trigger and its two posts
  sidePlate(kit, group, gun([
    [262, 161], [275, 161], [270, 170], [270, 180], [276, 188], [281, 190.2], [318, 190.2], [322, 184], [323, 172], [318, 164], [311, 161], [330, 161], [330, 194.5], [262, 194.5],
  ]), -0.0052, 0.0052, M.metal)
  parts.trigger = buildCurvedTrigger(kit, group, M.dark, X(287), -0.0595)
}

/** The selector and the bolt catch on the left, the magazine's button on the right: https://commons.wikimedia.org/wiki/File:GA_upgraded_M4_carbine_receiver,_stock_and_pistol_grip_close-up.jpg (public domain), laid on the outline by its two receiver pins. */
function buildControls({ kit, group, parts }: Build): void {
  const { M, box, cylinderZ } = kit
  const lever = control(kit, group, 'selector', X(252), Y(146), -LOWER - 0.0014)
  parts.selector = lever
  parts.safety = lever
  parts.selectorStep = SELECTOR_STEP
  // its hub, the arm that tapers to a round end, and the rib the thumb pushes: the arm points at SAFE ahead, down for SEMI and at AUTO behind
  cylinderZ(lever, 0.0061, 0.0032, M.dark, 0, 0, 0, 24)
  sidePlate(kit, lever, [[-0.0036, 0.002], [0.0036, 0.002], [0.0031, -0.0155], [0.0018, -0.0176], [-0.0018, -0.0176], [-0.0031, -0.0155]], -0.0029, -0.0004, M.dark)
  sidePlate(kit, lever, [[-0.0017, -0.0045], [0.0017, -0.0045], [0.0015, -0.0158], [-0.0015, -0.0158]], -0.0047, -0.0026, M.dark)
  // on the right only the end of its axle
  cylinderZ(group, 0.0046, 0.0016, M.dark, X(252), Y(146), LOWER + 0.0004, 20)
  for (const side of [-1, 1] as const) {
    const z = side * LOWER
    raisedText(kit, group, { text: 'SAFE', x: X(267.5), y: Y(149), z, side, height: 0.0027 })
    raisedText(kit, group, { text: 'SEMI', x: X(252), y: Y(134.6), z, side, height: 0.0027 })
    raisedText(kit, group, { text: 'AUTO', x: X(236.5), y: Y(149), z, side, height: 0.0027 })
  }
  // the two stops its arm comes to
  for (const x of [266.8, 236.8]) box(group, 0.0076, 0.0026, 0.0012, M.dark, X(x), Y(141.6), -LOWER - 0.0004)

  const button = control(kit, group, 'mag-release-button', X(317), Y(149), LOWER + 0.0032)
  parts.magReleaseButton = button
  box(button, 0.0072, 0.0104, 0.003, M.dark, 0, 0, 0)
  for (let i = 0; i < 3; i++) box(button, 0.0056, 0.0011, 0.001, M.metal, 0, -0.003 + i * 0.003, 0.0018)

  // the other end of the button: a bar along the left of the well, with its round head in a hollow
  sidePlate(kit, group, gun([[317.5, 144.8], [340, 144.8], [340, 152], [317.5, 152]]), -WELL - 0.0029, -LOWER + 0.0005, M.dark)
  cylinderZ(group, 0.0064, 0.0019, M.dark, X(346.5), Y(148.4), -WELL - 0.0021, 24)
  cylinderZ(group, 0.0046, 0.0012, M.metal, X(346.5), Y(148.4), -WELL - 0.0031, 20)
  cylinderZ(group, 0.0017, 0.0008, M.steel, X(322), Y(148.4), -WELL - 0.0031, 12)

  // it rocks about a pin along the gun: the round paddle over the pin is pressed in to let the bolt go
  const latch = control(kit, group, 'bolt-catch', X(319.5), Y(133), -UPPER - 0.0022)
  parts.boltCatch = latch
  cylinderZ(latch, 0.0043, 0.003, M.dark, 0, S(15.6), 0, 22)
  sidePlate(kit, latch, [[-0.0019, -0.0075], [0.0019, -0.0075], [0.0021, 0.0115], [-0.0021, 0.0115]], -0.0011, 0.0011, M.dark)
  sharp(kit, () => {
    for (let i = -2; i <= 2; i++) box(latch, Math.sqrt(0.0038 ** 2 - (i * 0.0014) ** 2) * 2, 0.0006, 0.0008, M.metal, 0, S(15.6) + i * 0.0014, -0.0017)
  })
  for (const side of [-1, 1]) box(group, 0.0034, 0.0062, 0.0058, M.metal, X(319.5) + side * 0.0046, Y(133), -LOWER - 0.0024)
}

/** The 30 round magazine: straight in the well, curved ahead under it, with its three ribs and the floor plate. */
function buildMagazine({ kit, group, parts }: Build): void {
  const { M } = kit
  const x = X(360), y = Y(150)
  const magazine = kit.pivot(group, x, y, 0)
  magazine.name = 'mag'
  parts.mag = magazine
  parts.magDrop = 0.17
  const local = (points: Outline): Outline => gun(points).map(([px, py]) => [px - x, py - y] as const)
  const rear: readonly Point[] = [[326, 143.5], [326, 190], [328, 205], [331, 225], [335, 243], [340, 262], [345, 281], [351, 300]]
  const front: readonly Point[] = [[391, 143.5], [391, 182], [392.5, 199], [395, 217], [399, 236], [403.5, 254], [408.5, 271], [413, 285]]
  sidePlate(kit, magazine, local([...front, ...[...rear].reverse()]), -0.0106, 0.0106, M.steel)
  // its lips, up in the receiver
  sidePlate(kit, magazine, local([[329, 145], [388, 145], [386, 131], [331, 130]]), -0.0086, 0.0086, M.steel)
  const lane = (share: number): Point[] => rear.slice(1).map(([px, py], i): Point => [px + (front[i + 1]![0] - px) * share, py + (front[i + 1]![1] - py) * share])
  for (const [from, to] of [[0.1, 0.18], [0.38, 0.46], [0.7, 0.8]] as const) sidePlate(kit, magazine, local([...lane(to), ...lane(from).reverse()]), -0.0119, 0.0119, M.steel)
  sidePlate(kit, magazine, local([[349.5, 299], [413.5, 284], [414, 287.5], [354, 304], [350.5, 303]]), -0.0132, 0.0132, M.dark)
}

/** The rail handguard: four rails on a vented square tube, the ring that holds it at the rear and the cap at the front. */
function buildHandguard({ kit, group }: Build): void {
  const { M, box, tubeX, cylinderX } = kit
  const from = X(HANDGUARD.from), to = X(HANDGUARD.to), length = to - from, middle = (from + to) / 2
  const half = HANDGUARD.half
  // the walls lean between the rails, open where the holes are
  for (const up of [-1, 1]) for (const side of [-1, 1]) {
    const lean = up * side * (-PI / 4)
    const at = half - 0.0045
    for (const edge of [-1, 1]) box(group, length, 0.0022, 0.0042, M.dark, middle, up * (at - edge * 0.0036), side * (at + edge * 0.0036), 0, 0, 0).rotation.x = -lean
    for (let i = 0; i <= 7; i++) box(group, 0.0072, 0.0021, 0.008, M.dark, from + 0.0036 + (i * (length - 0.0072)) / 7, up * at, side * at, 0, 0, 0).rotation.x = -lean
  }
  const seat = RAIL_TOP - 0.0005
  rail(kit, group, from, length, seat, 0, 0.0188)
  rail(kit, group, from, length, -seat, 0, 0.0188, PI)
  rail(kit, group, from, length, 0, seat, 0.0188, PI / 2)
  rail(kit, group, from, length, 0, -seat, 0.0188, -PI / 2)
  for (const up of [-1, 1]) {
    box(group, length, 0.0052, 0.016, M.dark, middle, up * (seat - 0.0046), 0)
    box(group, length, 0.016, 0.0052, M.dark, middle, 0, up * (seat - 0.0046))
  }
  // the sprung ring, cut round, that holds it to the receiver
  tubeX(group, 0.0258, X(427) - X(411), M.dark, (X(411) + X(427)) / 2, 0, 0, 24)
  for (let i = 0; i < 4; i++) tubeX(group, 0.0265, 0.0015, M.metal, X(413.5 + i * 3.6), 0, 0, 24)
  cylinderX(group, 0.0228, X(432) - X(426), M.dark, X(429), 0, 0, 20)
  cylinderX(group, 0.0222, X(608) - X(599), M.metal, X(603.5), 0, 0, 20)
  cylinderX(group, 0.0132, X(412) - X(407), M.metal, X(409.5), 0, 0, 18)
}

/** The barrel with the step the launcher clamps on, the gas tube and the front sight's tower on its two rings. */
function buildBarrel({ kit, group, parts, caliber }: Build, length: number): void {
  const { M, box, cylinderX, cylinderZ, torus, THREE } = kit
  const bore = boreIn(caliber, BARREL_RADIUS)
  const steps = [[404, 702, BARREL_RADIUS], [702, 726, 0.0073], [726, 768, 0.009], [768, 790, 0.0083]] as const
  for (const [from, to, radius] of steps) heatify(parts.glow, boredX(kit, group, { radius, bore, length: X(to) - X(from), material: M.metal, x: (X(from) + X(to)) / 2, segments: 18 }))
  cylinderX(group, 0.0024, X(640) - X(405), M.steel, (X(405) + X(640)) / 2, Y(92), 0, 8)
  const hole = gun([[618, 85], [635, 55], [642, 54.5], [644, 67], [650.5, 70], [650.5, 85]])
  extrudedProfile(kit, group, gun([[608, 81], [639, 38], [647, 35], [654, 37], [658, 44], [658, 101], [646, 101], [646, 97], [620, 97], [620, 101], [608, 101]]), 0.0098, M.metal, [
    new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))),
  ])
  for (const [from, to] of [[608, 620], [646, 658]] as const) {
    boredX(kit, group, { radius: 0.0117, bore: 0.0082, length: X(to) - X(from), material: M.metal, x: (X(from) + X(to)) / 2, segments: 18 })
    box(group, X(to) - X(from) - 0.001, 0.006, 0.011, M.metal, (X(from) + X(to)) / 2, -0.0128, 0)
    cylinderZ(group, 0.0016, 0.013, M.dark, (X(from) + X(to)) / 2, -0.0132, 0, 8)
  }
  sidePlate(kit, group, gun([[649, 124], [666, 119.5], [666, 129], [657, 133], [649, 133]]), -0.0036, 0.0036, M.metal)
  const post = box(group, 0.0021, 0.0075, 0.0021, M.dark, X(650), Y(35) + 0.0018, 0)
  parts.sights = [post]
  // the ears either side of the post
  for (const side of [-1, 1]) sidePlate(kit, group, gun([[641, 39], [645, 31], [654, 31], [657.5, 39]]), side * 0.0043 - 0.0012, side * 0.0043 + 0.0012, M.metal)
  const eye = torus(group, new THREE.TorusGeometry(0.0062, 0.0017, 6, 12), M.metal, X(614), Y(130), 0)
  eye.name = 'sling-eye-front'

  recordFitting(parts, 'muzzle_default', group, () => {
    const hider = bore + BORE_CLEARANCE
    for (const [from, to, radius] of [[789, 797, 0.0105], [797, 805, 0.0089], [805, 839.99, 0.0103]] as const) {
      heatify(parts.glow, boredX(kit, group, { radius, bore: hider, length: X(to) - X(from), material: M.dark, x: (X(from) + X(to)) / 2, segments: 18 }))
    }
    // five slots, none below: the dust stays down
    for (let i = 0; i < 5; i++) {
      const angle = ((i - 2) * PI) / 3
      box(group, 0.0165, 0.0014, 0.0034, M.hole, X(822), Math.cos(angle) * 0.0099, Math.sin(angle) * 0.0099, 0, 0, 0).rotation.x = angle
    }
  })
  boreBottom(kit, group, { muzzle: length, bore })
}

/** The folding rear sight, down on its rail: the gun is carried with its optic. */
function buildRearSight({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  box(group, X(275) - X(246), 0.0068, 0.0215, M.dark, (X(246) + X(275)) / 2, RAIL_TOP + 0.0068, 0)
  sidePlate(kit, group, gun([[228, 74], [231, 66], [262, 63.5], [272, 63.5], [274, 73], [250, 75]]), -0.0078, 0.0078, M.dark)
  cylinderZ(group, 0.0066, 0.0268, M.dark, X(233.5), Y(71), 0, 16)
  cylinderZ(group, 0.0022, 0.0248, M.steel, X(261), Y(77), 0, 8)
}

/** The tube the stock slides on: it stays on the gun. */
function buildTube({ kit, group }: Build): void {
  const { M, cylinderX, box } = kit
  cylinderX(group, 0.0146, X(203) - 0.088, M.metal, (X(203) + 0.088) / 2, 0, 0, 20)
  box(group, X(196) - 0.094, 0.006, 0.0082, M.metal, (X(196) + 0.094) / 2, -0.0158, 0)
  cylinderX(group, 0.0163, X(201.5) - X(190), M.dark, (X(190) + X(201.5)) / 2, 0, 0, 20)
  cylinderX(group, 0.0171, X(202) - X(199), M.metal, X(200.5), 0, 0, 20)
}

/** The stock that slides on it: the wide cheek, the open web under it, the lever that frees it and the rubber pad. */
function buildStock({ kit, group }: Build): void {
  const { M, box, cylinderZ } = kit
  solid(kit, group, [[S(10), Y(143), Y(93.5), 0.041], [S(16), Y(144), Y(92), 0.045], [S(150), Y(144), Y(91.6), 0.045], [S(171), Y(140), Y(91.6), 0.0435], [S(186), Y(124), Y(91.8), 0.04]], M.rubber, 0.5, 'm4a1-stock')
  const web = butt([[14, 141], [168, 141], [168, 157], [151, 158], [120, 156], [84, 171], [27, 211], [14, 211]])
  sidePlate(kit, group, web, -0.0062, 0.0062, M.rubber, [S(40), S(86), Y(155), Y(149)])
  for (const side of [-1, 1]) {
    sidePlate(kit, group, butt([[26, 205], [84, 166], [84, 171], [27, 211]]), side * 0.0092 - 0.0036, side * 0.0092 + 0.0036, M.rubber)
    box(group, S(4), Y(155) - Y(200), 0.0012, M.dark, S(33), Y(177.5), side * 0.0063)
  }
  cylinderZ(group, 0.0058, 0.0142, M.rubber, S(50), Y(170), 0, 14)
  sidePlate(kit, group, butt([[82, 169], [106, 151], [112, 147], [148, 147], [154, 158], [150, 162], [120, 162], [95, 181], [87, 184], [83, 180]]), -0.0095, 0.0095, M.dark)
  cylinderZ(group, 0.0034, 0.0142, M.metal, S(161), Y(149), 0, 10)
  const rear: readonly Point[] = [[S(12), Y(214)], [S(6), Y(205)], [S(4), Y(190)], [S(1.5), Y(150)], [S(0), Y(120)], [S(1.5), Y(103)], [S(8), Y(94)]]
  const front: readonly Point[] = [[S(24), Y(215)], [S(24), Y(200)], [S(17), Y(170)], [S(15), Y(140)], [S(14), Y(110)], [S(15), Y(93.5)]]
  const slices: readonly Point[] = [[Y(215), 0.026], [Y(208), 0.032], [Y(190), 0.036], [Y(160), 0.038], [Y(135), 0.041], [Y(110), 0.041], [Y(98), 0.037], [Y(93.5), 0.029]]
  standing(kit, group, rear, front, slices, M.dark, 'm4a1-butt')
}

/** The M4A1: flat receiver, rail handguard and sliding stock. */
export function buildM4a1(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  const parts: ModelParts = { family: 'rifle', glow: [] }
  const length = (options.L ?? 840) / 1000
  const build: Build = { kit, group, parts, caliber: options.cal ?? '5,56×45' }
  buildUpper(build)
  buildChargingHandle(build)
  buildLower(build)
  sharp(kit, () => buildControls(build))
  buildMagazine(build)
  // the teeth of the rails are square: rounded, they alone would be four fifths of the gun's triangles
  sharp(kit, () => buildHandguard(build))
  buildBarrel(build, length)
  buildRearSight(build)
  buildTube(build)
  parts.stockMeshes = captured(group, () => buildStock(build))
  if (options.scope) recordFitting(parts, 'acog_4x', group, () => {
    // on its riser: the eye looks through it over the front sight's tower, as on the photo
    const base = RAIL_TOP + 0.0035 + ACOG_RISER
    kit.box(group, 0.064, ACOG_RISER + 0.004, 0.021, kit.M.dark, X(350), RAIL_TOP + 0.0035 + ACOG_RISER / 2, 0)
    scope(kit, group, 2, X(350), base)
    // the neck between its base and its tube, and the block its drum and its fibre stand on
    kit.box(group, 0.056, 0.0066, 0.012, kit.M.dark, X(350), base + 0.0165, 0)
    kit.box(group, 0.05, 0.0056, 0.0105, kit.M.dark, X(350) - 0.006, base + 0.0484, 0)
  })

  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, (PORT[0] + PORT[1]) / 2, 0.003, UPPER + 0.006)
  parts.loadPort = kit.mark(group, X(360), Y(196), 0)
  parts.topLoad = kit.mark(group, X(350), RAIL_TOP + 0.004, 0)
  // on the teeth of the handguard's own rails
  const side = RAIL_TOP + 0.0048, along = X(560)
  parts.places = {
    sling: { position: [X(614), Y(134), 0], secondary: [X(205), Y(147), 0] },
    rail_left: { position: [along, 0, -side] },
    rail_right: { position: [along, 0, side] },
    rail_bottom: { position: [along, -side, 0] },
  }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: X(201),
    receiverEnd: X(408),
    receiverHeight: 2 * (RAIL_TOP - 0.0012),
    receiverWidth: UPPER * 2,
    handguardEnd: X(HANDGUARD.to),
    magazineX: X(360),
    gripX: X(236),
    hasRail: true,
  }
  return { group, parts }
}
