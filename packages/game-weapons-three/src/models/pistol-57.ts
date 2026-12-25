import type * as THREE_NS from 'three'

import type { ModelKit } from './kit'
import { buildFixedBarrel, cartridgeLengthOf, fixedBarrelRadius, openNose, slideStrokeOf } from './pistol-barrel'
import { buildBand } from './pistol-guard'
import { drawn, outlineSolid, sideOutline } from './pistol-outline'
import type { OutlineSolid } from './pistol-outline'
import { boxesOf } from './pistol-ribs'
import type { Boxed } from './pistol-ribs'
import { buildIronSights } from './pistol-sights'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

/**
 * The polymer-clad 5.7 mm pistol traced off a side photograph of its right side (Wikimedia Commons, "FN Five Seven (cropped).jpg"), muzzle to +x: every point is a pixel of that picture at
 * 1000 across, in which the 208 mm of the pistol measure 922. What tells it apart: the wide cover over the rear of the slide with its sloped front, the adjustable rear sight on its
 * base, the safety over the trigger, the big square guard, the long full-width grip and the magazine's lipped foot.
 */
type TracePoint = readonly [number, number]

const PIXEL = 0.208 / 922
const REAR = 66
const MIDDLE = 119
const alongOf = (px: number): number => (px - REAR) * PIXEL
const heightOf = (py: number): number => (MIDDLE - py) * PIXEL
const sizeOf = (pixels: number): number => pixels * PIXEL
const traced = (points: readonly TracePoint[]): [number, number][] => points.map(([px, py]) => [alongOf(px), heightOf(py)])

const BORE = 120
const PORT = { from: 444, to: 618, foot: 122 } as const
const TRACE = {
  cover: [[66, 165], [69, 112], [78, 88], [98, 74], [PORT.from, 74], [PORT.from, PORT.foot], [PORT.to, PORT.foot], [PORT.to, 74], [666, 74], [704, 122], [704, 165]],
  nose: [[690, 165], [690, 83], [916, 79.6], [916, 165]],
  body: [[60, 168], [52, 188], [50, 240], [66, 261], [112, 287], [400, 287], [432, 268], [640, 267], [664, 248], [678, 218], [694, 168]],
  dust: [[684, 168], [963, 168], [957, 206], [684, 206]],
  rail: [[668, 204], [904, 204], [904, 230], [668, 230]],
  grip: [[84, 266], [113, 287], [143, 311], [153, 331], [149, 361], [127, 416], [103, 471], [77, 561], [61, 631], [57, 653], [66, 672], [178, 662], [200, 639], [306, 639], [312, 571], [332, 511], [350, 461], [356, 423], [351, 399], [372, 384], [385, 352], [389, 311], [397, 280]],
  foot: [[72, 684], [186, 670], [204, 646], [306, 642], [326, 660], [304, 682], [84, 692]],
  guard: [[360, 383], [410, 385], [500, 384], [560, 381], [588, 369], [607, 341], [614, 308], [617, 280], [624, 255]],
  trigger: { at: [464, 314], line: [[447, 268], [462, 288], [465, 314], [472, 340], [490, 363]] },
  gripAxis: { at: [230, 511], rake: -0.28, top: 320, foot: 648 },
} as const satisfies Readonly<Record<string, unknown>>
/** Half widths across the pistol, metres. */
const HALF = { cover: 0.0142, nose: 0.012, body: 0.0128, dust: 0.0112, rail: 0.0088, grip: 0.0156, foot: 0.0166, magazine: 0.0112, guard: 0.0052, port: 0.0092 } as const

const block = (from: TracePoint, to: TracePoint, half: number, turn = 0): OutlineSolid => outlineSolid([alongOf(from[0]), heightOf(from[1])], [alongOf(to[0]), heightOf(to[1])], half, turn)
/** A row of small blocks drawn as one piece, each still a solid of its own. */
const drawRow = (kit: ModelKit, parent: THREE_NS.Object3D, key: string, row: readonly Boxed[], material: THREE_NS.Material): THREE_NS.Mesh =>
  drawn(kit, parent, boxesOf(kit, key, () => row), material, row.map(({ at: [x, y], half: [along, up, across], turn }) => outlineSolid([x - along, y - up], [x + along, y + up], across, turn)))
/** Along a straight line of the photo, its x at a height. */
const lineAt = (a: TracePoint, b: TracePoint) => (py: number): number => a[0] + ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1])

const buildSlide = (kit: ModelKit, slide: THREE_NS.Group, parts: ModelParts, metal: THREE_NS.Material, caliber: string | undefined): void => {
  const { M, box, cylinderZ } = kit
  drawn(kit, slide, sideOutline(kit, '57:cover', traced(TRACE.cover), HALF.cover, 0.0026), metal, [block([66, 74], [PORT.from, 165], HALF.cover), block([PORT.from, PORT.foot], [PORT.to, 165], HALF.cover), block([PORT.to, 80], [700, 165], HALF.cover)])
  drawn(kit, slide, sideOutline(kit, '57:nose', traced(TRACE.nose), HALF.nose, 0.0028), metal, [block([690, 80], [916, 165], HALF.nose)])
  const mouth = { from: alongOf(904), foot: heightOf(165.4), half: HALF.nose + 0.0001, y: heightOf(BORE), radius: fixedBarrelRadius(caliber) + 0.0001, metal } as const
  openNose(kit, slide, { ...mouth, to: alongOf(961), top: heightOf(79), round: 0.0028 })
  openNose(kit, slide, { ...mouth, from: alongOf(961), to: alongOf(968), top: heightOf(85), round: 0.0024, half: HALF.nose - 0.0006 })
  // the port opens to the right and on top: the left wall goes on past it
  box(slide, sizeOf(PORT.to - PORT.from + 8), sizeOf(PORT.foot - 76), 0.0032, metal, alongOf((PORT.from + PORT.to) / 2), heightOf((PORT.foot + 80) / 2), -HALF.cover + 0.0042)
  const { roundness } = kit
  kit.roundness = 0.3
  box(slide, sizeOf(15), sizeOf(72), HALF.cover * 2 + 0.0014, metal, alongOf(103), heightOf(121), 0, -0.12)
  kit.roundness = roundness
  drawRow(kit, slide, '57:ribs', Array.from({ length: 12 }, (_, i): Boxed => ({ at: [alongOf(136 + i * 13), heightOf(124), 0], half: [0.0006, sizeOf(24), HALF.cover + 0.0003], turn: 0.22 })), M.dark)
  for (const side of [1, -1] as const) cylinderZ(slide, sizeOf(8), 0.001, M.steel, alongOf(285), heightOf(100), side * HALF.cover, 14)
  // the base the adjustable rear sight stands on
  box(slide, sizeOf(120), sizeOf(20), 0.012, M.dark, alongOf(182), heightOf(67), 0)
  parts.sights = buildIronSights(kit, { front: { parent: slide, support: slide, x: alongOf(908) }, rear: { parent: slide, support: slide, x: alongOf(140) }, look: 'dots', gun: '57' })
}

const buildFrame = (kit: ModelKit, group: THREE_NS.Group, parts: ModelParts, polymer: THREE_NS.Material): void => {
  const { M, box, cylinderZ } = kit
  drawn(kit, group, sideOutline(kit, '57:body', traced(TRACE.body), HALF.body, 0.002), polymer, [block([50, 168], [420, 240], HALF.body), block([68, 240], [420, 262], HALF.body), block([112, 262], [420, 287], HALF.body), block([420, 168], [680, 267], HALF.body)])
  drawn(kit, group, sideOutline(kit, '57:dust', traced(TRACE.dust), HALF.dust, 0.0016), polymer, [block([684, 168], [960, 206], HALF.dust)])
  drawn(kit, group, sideOutline(kit, '57:rail', traced(TRACE.rail), HALF.rail, 0.0008), M.dark, [block([668, 204], [904, 230], HALF.rail)])
  for (const px of [690, 738, 786, 834, 884]) box(group, sizeOf(26), sizeOf(20), HALF.rail * 2 - 0.001, M.dark, alongOf(px), heightOf(236), 0)
  drawn(kit, group, sideOutline(kit, '57:grip', traced(TRACE.grip), HALF.grip, 0.005, { smooth: true }), polymer, [
    // the backstrap runs in under the tang: the web of the thumb lies there
    block([113, 270], [397, 311], HALF.grip), block([150, 311], [388, 350], HALF.grip), block([140, 340], [360, 440], HALF.grip), block([106, 420], [344, 540], HALF.grip, TRACE.gripAxis.rake), block([72, 520], [320, 660], HALF.grip, TRACE.gripAxis.rake * 0.8),
  ])
  buildBand(kit, group, traced(TRACE.guard), sizeOf(20), HALF.guard * 2, polymer)
  // the chequering down the front and the back of the grip
  const front = [lineAt([254, 415], [208, 629]), lineAt([346, 415], [300, 629])] as const
  const back = [lineAt([112, 415], [74, 629]), lineAt([155, 415], [112, 629])] as const
  drawRow(kit, group, '57:chequering', Array.from({ length: 13 }, (_, i) => 420 + i * 17).flatMap((py) => [front, back].map(([from, to]): Boxed => (
    { at: [alongOf((from(py) + to(py)) / 2), heightOf(py), 0], half: [sizeOf(to(py) - from(py)) / 2, sizeOf(4), HALF.grip + 0.0006], turn: 0 }))), M.dark)
  box(group, sizeOf(54), sizeOf(30), HALF.grip * 2 + 0.0016, M.steel, alongOf(354), heightOf(371), 0, -0.14)
  for (const [px, py, radius] of [[75, 194, 8], [165, 193, 8], [438, 239, 12], [627, 227, 10]] as const) cylinderZ(group, sizeOf(radius), HALF.body * 2 + 0.0014, M.steel, alongOf(px), heightOf(py), 0, 16)
  // the slide stop on the left, and the safety over the trigger on both sides
  box(group, sizeOf(96), sizeOf(14), 0.003, M.dark, alongOf(560), heightOf(182), -HALF.body - 0.0008)
  const safety = kit.pivot(group, alongOf(462), heightOf(196), 0)
  parts.safety = safety
  const mark = kit.pivot(group, 0, 0, 0)
  parts.fireMark = mark
  for (const side of [1, -1] as const) {
    cylinderZ(safety, sizeOf(22), 0.003, M.steel, 0, 0, side * (HALF.body + 0.0006), 20)
    box(safety, sizeOf(62), sizeOf(20), 0.0034, M.steel, sizeOf(34), sizeOf(8), side * (HALF.body + 0.0009), 0.35)
    cylinderZ(mark, sizeOf(6), 0.001, M.safetyRed, alongOf(540), heightOf(205), side * HALF.body, 12)
  }
}

const buildGrip = (kit: ModelKit, group: THREE_NS.Group, parts: ModelParts, caliber: string | undefined): void => {
  const { at, rake, top, foot } = TRACE.gripAxis
  const gripX = alongOf(at[0]), gripY = heightOf(at[1])
  const grip = kit.pivot(group, gripX, gripY, 0)
  grip.rotation.z = rake
  parts.grip = grip
  const magazine = kit.pivot(grip)
  parts.mag = magazine
  const length = sizeOf(foot - top) / Math.cos(rake)
  parts.magDrop = length * 1.15
  kit.box(magazine, cartridgeLengthOf(caliber) + 0.003, length, HALF.magazine * 2, kit.M.dark, 0, heightOf((top + foot) / 2) - gripY, 0)
  const plate = kit.pivot(magazine)
  plate.rotation.z = -rake
  drawn(kit, plate, sideOutline(kit, '57:foot', traced(TRACE.foot).map(([x, y]) => [x - gripX, y - gripY] as const), HALF.foot, 0.0016), kit.M.dark)
}

/** The polymer-clad 5.7 mm pistol (FN Five-seveN), drawn from its photograph. */
export const buildPistol57 = (kit: ModelKit, options: ModelOptions): BuiltModel => {
  const { M } = kit
  const group = kit.group()
  const length = alongOf(968)
  const parts: ModelParts = { family: 'pistol', kick: 0.6, glow: [], stroke: slideStrokeOf(length, options.cal) }
  const slide = kit.pivot(group)
  parts.slide = slide
  buildSlide(kit, slide, parts, M[options.coat?.slide ?? 'blackAlloy'], options.cal)
  const bore = heightOf(BORE)
  buildFixedBarrel(kit, group, parts, { length, from: alongOf(PORT.to), y: bore, caliber: options.cal })
  // the chamber the open side shows, and under the open slide the magazine's mouth
  kit.box(parts.barrel!, sizeOf(PORT.to - PORT.from + 40), sizeOf(60), HALF.port * 2, M.steelL, alongOf((PORT.from + PORT.to) / 2 + 22), heightOf(118), 0)
  kit.box(group, sizeOf(300), sizeOf(30), 0.013, M.hole, alongOf(560), heightOf(176), 0)
  buildFrame(kit, group, parts, M[options.coat?.frame ?? 'pistolPolymer'])
  buildGrip(kit, group, parts, options.cal)
  const { at, line } = TRACE.trigger
  const [x, y] = [alongOf(at[0]), heightOf(at[1])]
  parts.trigger = buildBand(kit, group, traced(line).map(([along, up]) => [along - x, up - y]), sizeOf(17), 0.0078, M.dark)
  parts.trigger.position.set(x, y, 0)
  parts.muzzle = kit.mark(group, length + 0.004, bore, 0)
  parts.chamber = kit.mark(group, alongOf(PORT.from + 2), bore, 0)
  parts.eject = kit.mark(group, alongOf(530), heightOf(80), HALF.cover * 0.6)
  return { group, parts }
}
