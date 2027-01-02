import { sharedExtrusion } from './geometry-cache'
import type * as THREE_NS from 'three'

import { bipodLeg } from './attachments/bipod'
import { recordFitting } from './capture'
import { heatify } from './kit'
import type { ModelKit, Parent } from './kit'
import { solid } from './loft'
import { boreBottom, boreIn, boredX } from './muzzle-bore'
import { buildCurvedTrigger, buildLoopGuard } from './pistol-guard'
import { sharp } from './shotgun-parts'
import { sidePlate, type Outline } from './side-plate'
import { standing } from './smg-mp5'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

// The M24 Sniper Weapon System, traced from "M24 Rifle (7414626896).jpg", public domain, https://commons.wikimedia.org/wiki/File:M24_Rifle_(7414626896).jpg, its right side square to
// the lens; the bipod after "M24-Sniper-Weapon-System.png", public domain, https://commons.wikimedia.org/wiki/File:M24-Sniper-Weapon-System.png. The widths are by eye.
// The outlines are in the units of the photo: x from the butt plate, y down, the bore at BORE; the whole gun is 1999 units long. Metres in the model: x from the butt, y up, z right.

type Point = readonly [number, number]
const PI = Math.PI
const BORE = 146
const BUTT = 52
const SCALE = 1.092 / 1999
const X = (x: number): number => (x - BUTT) * SCALE
const Y = (y: number): number => (BORE - y) * SCALE
const S = (units: number): number => units * SCALE
const gun = (points: Outline): Outline => points.map(([x, y]) => [X(x), Y(y)] as const)

const BARREL_RADIUS = 0.0101
/** The tube of the action and the way of the bolt in it, metres; the port in it: its rear and its front. */
const ACTION = 0.0148
const WAY = 0.0114
const PORT = [788, 934] as const
const HANDLE = 704
/** The axis of the scope. */
const GLASS = 75

interface Build {
  readonly kit: ModelKit
  readonly group: Parent
  readonly parts: ModelParts
  readonly caliber: string
}

/** The stock in one piece, and the butt plate that comes out of it on its two rods by the wheel between them. */
function buildStock({ kit, group }: Build): void {
  const { M, box, cylinderX, cylinderZ, torus, THREE } = kit
  const section = (x: number, low: number, high: number, width: number): [number, number, number, number] => [X(x), Y(low), Y(high), width]
  solid(kit, group, [
    section(173, 360, 181, 0.036), section(178, 374, 178, 0.0405), section(190, 377, 177, 0.042), section(330, 341, 177, 0.043), section(458, 309, 177, 0.043), section(469, 313, 178, 0.0425), section(476, 327, 179, 0.0425),
    section(497, 337, 182, 0.042), section(512, 341, 190, 0.0415), section(528, 345, 199, 0.041), section(549, 346, 200, 0.04), section(556, 328, 199, 0.0395), section(563, 306, 198, 0.039), section(576, 282, 195, 0.039),
    section(592, 265, 190, 0.0395), section(612, 253, 183, 0.041), section(645, 247, 170, 0.044), section(690, 245, 156, 0.0465), section(714, 245, 143, 0.0485), section(786, 246, 143, 0.0495), section(792, 245, 154, 0.0495),
    section(931, 236, 154, 0.0505), section(938, 235, 143, 0.0505), section(1010, 229, 143.5, 0.052), section(1250, 224, 145, 0.053), section(1500, 219, 146.5, 0.053), section(1520, 217, 149, 0.0515), section(1528, 210, 155, 0.047), section(1533, 200, 164, 0.039),
  ], M.pistolPolymer, 0.52, 'm24-stock')
  // the plate: its rubber and the metal it is screwed to
  const lines = (points: readonly Point[]): Point[] => points.map(([y, x]) => [X(x), Y(y)])
  const slices = ([[397, 0.03], [392, 0.0385], [380, 0.042], [210, 0.042], [194, 0.0385], [188, 0.03]] as const).map(([y, width]): Point => [Y(y), width])
  standing(kit, group, lines([[397, 62], [392, 60], [380, 59], [210, 52], [194, 52.5], [188, 55]]), lines([[397, 84], [380, 82], [188, 77]]), slices, M.rubber, 'm24-pad')
  const metal = slices.map(([y, width]): Point => [y, width - 0.002])
  standing(kit, group, lines([[397, 81], [380, 80], [188, 74]]), lines([[397, 90], [388, 104], [370, 106], [220, 102], [200, 100], [188, 92]]), metal, M.dark, 'm24-plate')
  for (const y of [212, 326]) cylinderX(group, S(7.5), S(110), M.steel, X(140), Y(y), 0, 14)
  cylinderX(group, S(7), S(80), M.metal, X(130), Y(269), 0, 14)
  for (let i = 0; i < 9; i++) cylinderX(group, S(8.6), S(2), M.dark, X(108 + i * 4), Y(269), 0, 14)
  cylinderX(group, S(39), S(29), M.dark, X(157), Y(269), 0, 32)
  for (const x of [147, 157, 167]) cylinderX(group, S(40), S(3), M.metal, X(x), Y(269), 0, 32)
  // the swivels of the sling
  for (const [x, y] of [[250, 361], [1442, 220]] as const) {
    cylinderZ(group, S(6), 0.011, M.steel, X(x), Y(y + 9), 0, 12)
    box(group, S(12), S(14), 0.006, M.steel, X(x), Y(y + 2), 0)
  }
  torus(group, new THREE.TorusGeometry(S(13), 0.0011, 6, 18), M.steel, X(250), Y(382), 0)
}

/** The round action of the 700, open on the right over the bolt, with its base for the scope in two pieces. */
function buildAction(build: Build): void {
  const { kit, group } = build
  const { M, box, cylinderX, cylinderY, THREE } = kit
  cylinderX(group, ACTION, X(PORT[0]) - X(714), M.metal, (X(714) + X(PORT[0])) / 2, 0, 0, 28)
  cylinderX(group, ACTION, X(1012) - X(PORT[1]), M.metal, (X(PORT[1]) + X(1012)) / 2, 0, 0, 28)
  // the action between them: the left wall and the floor, seen from behind, the opening from over the top to a little under the bolt on the right
  const arc = (radius: number, from: number, to: number): THREE_NS.Vector2[] => Array.from({ length: 21 }, (_, i) => new THREE.Vector2(-radius * Math.cos(from + ((to - from) * i) / 20), radius * Math.sin(from + ((to - from) * i) / 20)))
  const [from, to] = [PI * 0.44, PI * 1.9]
  const wall = sharedExtrusion(kit, new THREE.Shape([...arc(ACTION, from, to), ...arc(WAY, to, from)]), { depth: X(PORT[1]) - X(PORT[0]), bevelEnabled: false }, { turnY: PI / 2, move: [X(PORT[0]), 0, 0] })
  kit.torus(group, wall as unknown as THREE_NS.TorusGeometry, M.metal, 0, 0, 0)
  // the bases, their screws, and the grooves the rings are clamped in
  for (const [rear, front] of [[697, 787], [940, 1008]] as const) {
    sidePlate(kit, group, gun([[rear, 134], [rear, 112], [rear + 3, 109], [front - 3, 109], [front, 112], [front, 134]]), -0.0082, 0.0082, M.dark)
    box(group, S(front - rear - 6), S(5), 0.0206, M.dark, X((rear + front) / 2), Y(117), 0)
    for (const x of [rear + 11, front - 9]) cylinderY(group, S(5), S(4), M.steel, X(x), Y(109), 0, 12)
  }
  // the floor plate of the five rounds, let into the stock ahead of the guard, and its two screws
  sidePlate(kit, group, gun([[744, 238], [930, 228], [934, 236], [930, 239], [752, 250], [744, 250]]), -0.0125, 0.0125, M.metal)
}

/** The bolt, its shroud behind the action with the safety on its right, and the handle turned down with its knob. */
function buildBolt({ kit, group, parts }: Build): void {
  const { M, box, cylinderX, cylinderZ, sphere, THREE } = kit
  const bolt = kit.pivot(group)
  parts.bolt = bolt
  parts.stroke = 0.07
  cylinderX(bolt, 0.0098, X(978) - X(700), M.steelL, (X(978) + X(700)) / 2, 0, 0, 24)
  cylinderX(bolt, 0.0092, S(44), M.dark, X(680), 0, 0, 22, 0.0106)
  cylinderX(bolt, 0.0062, S(12), M.metal, X(653), 0, 0, 18, 0.0078)
  // the extractor's band and the two lugs at the head of the bolt, seen as it comes back
  box(bolt, S(34), 0.0035, 0.004, M.dark, X(880), 0.002, 0.0088)
  const safety = kit.pivot(bolt, X(676), Y(143), 0.0106)
  parts.safety = safety
  cylinderZ(safety, S(7), 0.0044, M.metal, 0, 0, 0, 14)
  box(safety, S(8), S(24), 0.0026, M.metal, S(-3), S(9), 0.0016, 0.35)

  const handle = kit.pivot(group, X(HANDLE), 0, 0)
  parts.boltHandle = handle
  parts.boltHandleRest = handle.position.x
  cylinderX(handle, 0.0123, S(17), M.metal, 0, 0, 0, 24)
  const [root, tip] = [new THREE.Vector3(S(2), S(-6), 0.0085), new THREE.Vector3(S(-17), S(-49), 0.0362)]
  const arm = kit.pivot(handle)
  arm.position.copy(root).add(tip).multiplyScalar(0.5)
  arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(root).normalize())
  kit.cylinderY(arm, 0.0052, root.distanceTo(tip), M.metal, 0, 0, 0, 16, 0.0042)
  sphere(handle, 0.0098, M.steel, S(-21), S(-59), 0.0415, 3)
}

function buildTrigger({ kit, group, parts }: Build): void {
  const { M } = kit
  buildLoopGuard(kit, group, M.metal, X(697), Y(244))
  parts.trigger = buildCurvedTrigger(kit, group, M.steel, X(678), Y(246))
}

function buildBarrel({ kit, group, parts, caliber }: Build, length: number): void {
  const { M, box, cylinderY } = kit
  const bore = boreIn(caliber, BARREL_RADIUS)
  heatify(parts.glow, boredX(kit, group, { radius: 0.0132, radiusEnd: 0.0118, bore, length: X(1090) - X(1008), material: M.metal, x: (X(1090) + X(1008)) / 2, segments: 28 }))
  heatify(parts.glow, boredX(kit, group, { radius: 0.0118, radiusEnd: BARREL_RADIUS, bore, length: X(2042) - X(1089), material: M.metal, x: (X(2042) + X(1089)) / 2, segments: 28 }))
  heatify(parts.glow, boredX(kit, group, { radius: BARREL_RADIUS, radiusEnd: 0.0078, bore, length: length - X(2041.5), material: M.metal, x: (length + X(2041.5)) / 2, segments: 28 }))
  // the base of the iron sight kept for when the glass breaks
  sidePlate(kit, group, gun([[1961, 131], [1961, 116], [1965, 113], [2004, 113], [2004, 118], [1996, 131]]), -0.0045, 0.0045, M.dark)
  box(group, S(30), S(3), 0.0064, M.metal, X(1981), Y(117), 0)
  cylinderY(group, S(4), S(3), M.steel, X(1984), Y(112.5), 0, 10)
  boreBottom(kit, group, { muzzle: length, bore })
}

/** The scope of the rifle on its two steel rings: open tubes round its two glasses, the eye looks through it. */
function buildScope({ kit, group }: Build): void {
  const { M, box, cylinderX, cylinderY, cylinderZ, tubeX } = kit
  const y = Y(GLASS)
  const tube = (from: number, to: number, radius: number, end: number, material: THREE_NS.Material = M.dark): void => void tubeX(group, S(radius), X(to) - X(from), material, (X(from) + X(to)) / 2, y, 0, 30, S(end))
  // the eyepiece with the cap of its glass, the tube, the bell and its shade
  tube(589, 632, 38.5, 38.5, M.rubber)
  tube(630, 714, 36, 29, M.dark)
  tube(712, 721, 32, 32, M.dark)
  tube(718, 1022, 24, 24, M.dark)
  tube(1020, 1163, 24, 41, M.dark)
  tube(1161, 1166, 43, 43, M.steel)
  tube(1165, 1214, 43.5, 44.5, M.dark)
  cylinderX(group, S(35), 0.002, M.lens, X(600), y, 0, 28)
  cylinderX(group, S(41), 0.002, M.lens, X(1196), y, 0, 28)
  for (const [x, foot, top] of [[612, 33, 40], [1210, 26, 33]] as const) box(group, S(16), S(top - foot + 4), 0.008, M.rubber, X(x), Y((foot + top) / 2), 0)
  box(group, S(16), S(12), 0.008, M.rubber, X(612), Y(117), 0)
  // the saddle with its three knobs: elevation on top, windage on the right, focus on the left
  const saddle = (radius: number, from: number, to: number): void => void tubeX(group, S(radius), X(to) - X(from), M.dark, (X(from) + X(to)) / 2, y, 0, 30)
  saddle(28, 836, 903)
  saddle(30.5, 843, 896)
  cylinderY(group, S(25), S(22), M.dark, X(870), Y(41), 0, 26)
  cylinderY(group, S(26), S(13), M.metal, X(870), Y(23), 0, 26)
  cylinderY(group, S(20), S(4), M.dark, X(870), Y(15.5), 0, 24)
  sharp(kit, () => {
    for (let i = 0; i < 14; i++) {
      const turn = (i / 14) * PI * 2
      box(group, S(5), S(12), S(4), M.dark, X(870) + Math.cos(turn) * S(26), Y(23), Math.sin(turn) * S(26)).rotation.y = -turn
    }
  })
  for (const side of [1, -1]) {
    cylinderZ(group, S(26), S(24), M.dark, X(869), Y(68), side * S(38), 26)
    cylinderZ(group, S(28), S(12), M.metal, X(869), Y(68), side * S(50), 8)
    cylinderZ(group, S(19), S(4), M.dark, X(869), Y(68), side * S(57), 24)
  }
  // the rings: a steel band of two halves each, its foot on the base and the nut that clamps it
  for (const x of [771.5, 981]) {
    const [from, to] = [X(x - 14), X(x + 14)], middle = (from + to) / 2
    tubeX(group, S(28.5), to - from, M.steelL, middle, y, 0, 30)
    for (const up of [1, -1]) for (const side of [1, -1]) box(group, to - from, S(10), S(9), M.steelL, middle, y + up * S(5.2), side * S(29))
    box(group, S(27), S(17), 0.021, M.steelL, middle, Y(108.5), 0)
    cylinderZ(group, S(8), 0.0262, M.steel, middle, Y(107), 0, 6)
  }
}

/** The bipod on the front stud: a leg in two lengths on each side, forward under the barrel when folded. */
function buildBipod({ kit, group }: Build): void {
  const { M, box, cylinderY, cylinderZ, sphere } = kit
  const x = X(1395), y = Y(238)
  sidePlate(kit, group, gun([[1352, 219], [1438, 217], [1434, 231], [1414, 246], [1378, 246], [1358, 232]]), -0.019, 0.019, M.dark)
  cylinderZ(group, 0.0042, 0.052, M.steel, x, y, 0, 14)
  for (const side of [-1, 1]) {
    const leg = kit.pivot(group, x, y, side * 0.0225)
    bipodLeg(leg, [side * -0.36, 0, -0.1], 1)
    box(leg, 0.013, 0.026, 0.0085, M.dark, 0, -0.008, 0)
    cylinderY(leg, 0.0062, 0.112, M.dark, 0, -0.07, 0, 16)
    cylinderY(leg, 0.0078, 0.009, M.metal, 0, -0.126, 0, 16)
    cylinderY(leg, 0.0043, 0.086, M.steel, 0, -0.168, 0, 14)
    for (let i = 0; i < 5; i++) cylinderY(leg, 0.0047, 0.0016, M.dark, 0, -0.144 - i * 0.012, 0, 14)
    sphere(leg, 0.0085, M.rubber, 0, -0.213, 0, 2)
  }
}

/** The M24: the action of the Remington 700 in its long grey stock, with its butt plate on rods, its fixed scope and its bipod. */
export function buildM24(kit: ModelKit, options: ModelOptions): BuiltModel {
  const group = kit.group()
  const length = (options.L ?? 1092) / 1000
  const parts: ModelParts = { family: 'bolt', glow: [] }
  const build: Build = { kit, group, parts, caliber: options.cal ?? '7,62×51' }
  buildStock(build)
  buildAction(build)
  buildBolt(build)
  buildTrigger(build)
  buildBarrel(build, length)
  recordFitting(parts, 'fixed_scope_10x', group, () => buildScope(build))
  recordFitting(parts, 'bipod', group, () => buildBipod(build))
  parts.mag = null
  parts.muzzle = kit.mark(group, length + 0.01, 0, 0)
  parts.eject = kit.mark(group, X((PORT[0] + PORT[1]) / 2), 0.003, ACTION + 0.004)
  parts.loadPort = kit.mark(group, X(860), 0.004, ACTION)
  parts.topLoad = kit.mark(group, X(860), ACTION + 0.004, 0)
  parts.places = { sling: { position: [X(1442), Y(229), 0], secondary: [X(250), Y(370), 0] } }
  parts.frames = {
    length,
    barrelY: 0,
    barrelRadius: BARREL_RADIUS,
    receiverStart: X(690),
    receiverEnd: X(1012),
    receiverHeight: ACTION * 2,
    receiverWidth: ACTION * 2,
    handguardEnd: X(1528),
    magazineX: X(840),
    gripX: X(575),
    hasRail: false,
  }
  return { group, parts }
}
