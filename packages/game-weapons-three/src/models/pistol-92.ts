import type * as THREE_NS from 'three'

import type { ModelKit } from './kit'
import { HALF_WIDTH_92 as HALF, TRACE_92 as T, alongOf, heightOf, sizeOf } from './pistol-92-trace'
import { buildBarrel92, buildSlide92, traced } from './pistol-92-slide'
import type { Finish92 } from './pistol-92-slide'
import { cartridgeLengthOf, slideStrokeOf } from './pistol-barrel'
import { buildBand } from './pistol-guard'
import { alongBarrel, drawn, outlineSolid, sideOutline } from './pistol-outline'
import type { OutlineSolid } from './pistol-outline'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

const block = (from: readonly [number, number], to: readonly [number, number], half: number, turn = 0): OutlineSolid => outlineSolid([alongOf(from[0]), heightOf(from[1])], [alongOf(to[0]), heightOf(to[1])], half, turn)

/** The cover before the guard: a trough the slide's spring tube runs back in. */
const drawCover = (shape: THREE_NS.Shape): void => {
  const top = heightOf(T.cover.top), shoulder = heightOf(T.cover.shoulder), bottom = heightOf(T.cover.bottom)
  const { coverTop, coverFoot, channel } = HALF
  const outline = [[channel, top], [coverTop, top], [coverTop, shoulder], [coverFoot, bottom], [-coverFoot, bottom], [-coverTop, shoulder], [-coverTop, top], [-channel, top], [-channel, bottom + 0.0018], [channel, bottom + 0.0018]] as const
  outline.forEach(([across, up], i) => (i ? shape.lineTo(across, up) : shape.moveTo(across, up)))
}

const buildFrame = (kit: ModelKit, group: THREE_NS.Group, metal: THREE_NS.Material): void => {
  const { M, box, cylinderZ } = kit
  drawn(kit, group, sideOutline(kit, '92:body', traced(T.body), HALF.frame, 0.0008), metal, [block([164, 472], [955, 566], HALF.frame)])
  drawn(kit, group, sideOutline(kit, '92:web', traced(T.web), HALF.web, 0.0022, { smooth: true }), metal, [block([800, 550], [868, 590], HALF.web)])
  drawn(kit, group, alongBarrel(kit, '92:cover', drawCover, alongOf(T.cover.from), alongOf(T.cover.to)), metal)
  const rake = T.gripAxis.rake
  drawn(kit, group, sideOutline(kit, '92:grip', traced(T.grip), HALF.grip, 0.0035, { smooth: true }), metal, [
    block([66, 516], [190, 552], HALF.grip), block([176, 476], [484, 700], HALF.grip),
    block([142, 690], [446, 870], HALF.grip, rake), block([94, 860], [412, 1066], HALF.grip, rake * 0.6),
  ])
  buildBand(kit, group, traced(T.guard), sizeOf(T.guardBand), HALF.guard * 2, metal)
  // what the open slide shows between its rails: the top of the frame and the magazine's mouth
  box(group, sizeOf(640), sizeOf(48), 0.0148, M.hole, alongOf(622), heightOf(463), 0)
  // and the rail the slide runs on over the cover: without it the joint between the two is seen through
  box(group, alongOf(T.cover.to - 4) - alongOf(T.cover.from), 0.0012, 0.0118, M.hole, alongOf((T.cover.from + T.cover.to) / 2), heightOf(T.cover.top - 1), 0)
  cylinderZ(group, sizeOf(T.catch.radius), HALF.panel * 2 - 0.001, M.dark, alongOf(T.catch.at[0]), heightOf(T.catch.at[1]), 0, 18)
  const left = -HALF.frame - 0.0008
  const { takedown } = T
  drawn(kit, group, sideOutline(kit, '92:stop', traced(T.slideStop), 0.0014, 0.0004), M.dark).position.z = left
  drawn(kit, group, sideOutline(kit, '92:takedown', traced(takedown.arm), 0.0011, 0.0004), M.dark).position.z = left
  drawn(kit, group, sideOutline(kit, '92:bar', traced(T.bar), 0.001, 0.0004), M.dark).position.z = HALF.frame + 0.0003
  cylinderZ(group, sizeOf(takedown.radius), 0.003, M.dark, alongOf(takedown.at[0]), heightOf(takedown.at[1]), left + 0.0002, 20)
  cylinderZ(group, sizeOf(takedown.pin), 0.002, M.dark, alongOf(takedown.at[0]), heightOf(takedown.at[1]), HALF.frame, 18)
}

/** The grip's panels with their screws and a plain round boss, hung on the grip's own pivot with the magazine. */
const buildGrip = (kit: ModelKit, group: THREE_NS.Group, parts: ModelParts, caliber: string | undefined, screw: THREE_NS.Material): void => {
  const { M, box, cylinderZ } = kit
  const { at, rake, top, foot } = T.gripAxis
  const gripX = alongOf(at[0]), gripY = heightOf(at[1])
  const grip = kit.pivot(group, gripX, gripY, 0)
  grip.rotation.z = rake
  parts.grip = grip
  const upright = kit.pivot(grip)
  upright.rotation.z = -rake
  const place = (points: readonly (readonly [number, number])[]): [number, number][] => traced(points).map(([x, y]) => [x - gripX, y - gripY])
  const solid = (from: readonly [number, number], to: readonly [number, number], turn: number): OutlineSolid => {
    const [a, b] = place([from, to]) as [[number, number], [number, number]]
    return outlineSolid(a, b, HALF.panel - 0.0012, turn)
  }
  drawn(kit, upright, sideOutline(kit, '92:panel', place(T.panel), HALF.panel, 0.0034, { smooth: true }), M.poly, [solid([176, 486], [478, 580], 0), solid([200, 570], [430, 740], 0), solid([146, 720], [400, 900], rake), solid([102, 890], [360, 1066], rake * 0.6)])
  for (const side of [1, -1] as const) {
    for (const [x, y] of place(T.screws.at)) {
      cylinderZ(upright, sizeOf(T.screws.radius), 0.0012, screw, x, y, side * HALF.panel, 16)
      box(upright, 0.0009, sizeOf(T.screws.radius) * 1.7, 0.0006, M.hole, x, y, side * (HALF.panel + 0.0005), 0.35)
    }
    const [[x, y]] = place([T.medallion.at]) as [[number, number]]
    cylinderZ(upright, sizeOf(T.medallion.radius), 0.001, M.dark, x, y, side * HALF.panel, 26)
    cylinderZ(upright, sizeOf(T.medallion.radius) * 0.84, 0.0008, M.poly, x, y, side * (HALF.panel + 0.0004), 26)
  }
  const magazine = kit.pivot(grip)
  parts.mag = magazine
  const length = sizeOf(foot - top) / Math.cos(rake)
  parts.magDrop = length * 1.15
  box(magazine, cartridgeLengthOf(caliber) + 0.004, length, HALF.magazine * 2, M.dark, 0, heightOf((top + foot) / 2) - gripY, 0)
  const plate = kit.pivot(magazine)
  plate.rotation.z = -rake
  drawn(kit, plate, sideOutline(kit, '92:plate', place(T.plate), HALF.plate, 0.001), M.dark)
}

const buildHammer = (kit: ModelKit, group: THREE_NS.Group, parts: ModelParts): void => {
  const [x, y] = [alongOf(T.hammer.axis[0]), heightOf(T.hammer.axis[1])]
  const hammer = kit.pivot(group, x, y, 0)
  parts.hammer = hammer
  const place = ([px, py]: readonly [number, number]): [number, number] => [alongOf(px) - x, heightOf(py) - y]
  drawn(kit, hammer, sideOutline(kit, '92:hammer', T.hammer.outline.map(place), HALF.hammer, 0.0006, { smooth: true, hole: { at: place(T.hammer.ring), radius: sizeOf(T.hammer.hole) } }), kit.M.dark)
}

/** The open-slide 9 mm pistol (Beretta 92FS) drawn from its photographs: blued, or in stainless steel with black controls. */
export const buildPistol92 = (kit: ModelKit, options: ModelOptions): BuiltModel => {
  const { M } = kit
  const slideMetal = M[options.coat?.slide ?? 'pistolSteel']
  const finish: Finish92 = { slide: slideMetal, frame: M[options.coat?.frame ?? 'blackAlloy'], barrel: slideMetal }
  const group = kit.group()
  const parts: ModelParts = { family: 'pistol', kick: 0.6, glow: [], stroke: slideStrokeOf(alongOf(T.slide.front), options.cal) }
  const slide = kit.pivot(group)
  parts.slide = slide
  buildSlide92(kit, slide, parts, finish.slide)
  buildBarrel92(kit, group, parts, finish.barrel)
  buildFrame(kit, group, finish.frame)
  buildGrip(kit, group, parts, options.cal, options.coat?.slide ? slideMetal : M.steel)
  const { at, line, band } = T.trigger
  const [x, y] = [alongOf(at[0]), heightOf(at[1])]
  parts.trigger = buildBand(kit, group, traced(line).map(([along, up]) => [along - x, up - y]), sizeOf(band), 0.0078, M.dark)
  parts.trigger.position.set(x, y, 0)
  buildHammer(kit, group, parts)
  parts.muzzle = kit.mark(group, alongOf(T.barrel.front) + 0.002, heightOf(T.barrel.axis), 0)
  parts.chamber = kit.mark(group, alongOf(T.slide.breech), heightOf(T.barrel.axis), 0)
  parts.eject = kit.mark(group, alongOf(T.slide.breech) + 0.01, heightOf(T.slide.top), HALF.flat * 0.5)
  return { group, parts }
}
