import type * as THREE_NS from 'three'

import type { ModelKit } from './kit'
import { heatify } from './kit'
import { HALF_WIDTH_92 as HALF, TRACE_92 as T, alongOf, heightOf, sizeOf } from './pistol-92-trace'
import type { TracePoint } from './pistol-92-trace'
import { alongBarrel, drawn, outlineSolid, sideOutline } from './pistol-outline'
import { buildIronSights } from './pistol-sights'
import type { ModelParts } from './types'

type Material = THREE_NS.Material
export type Finish92 = { readonly slide: Material; readonly frame: Material; readonly barrel: Material }

export const traced = (points: readonly TracePoint[]): [number, number][] => points.map(([px, py]) => [alongOf(px), heightOf(py)])

const flat = HALF.flat
const foot = heightOf(T.slide.bottom)
const edge = heightOf(T.slide.flat)
/** The rear of the slide in section: flat flanks, then drawn in and rounded over the top; `slot` how high the way of the hammer is cut up its middle. */
const drawBlock = (slot?: number) => (shape: THREE_NS.Shape): void => {
  const top = heightOf(T.slide.top)
  shape.moveTo(-flat, foot)
  if (slot !== undefined) {
    const half = sizeOf(T.slot.half), round = 0.0014
    shape.lineTo(-half, foot)
    shape.lineTo(-half, slot - round)
    shape.quadraticCurveTo(-half, slot, -half + round, slot)
    shape.lineTo(half - round, slot)
    shape.quadraticCurveTo(half, slot, half, slot - round)
    shape.lineTo(half, foot)
  }
  shape.lineTo(flat, foot)
  shape.lineTo(flat, edge)
  shape.lineTo(flat - 0.0011, edge + 0.0009)
  shape.lineTo(flat - 0.0014, edge + 0.0045)
  shape.quadraticCurveTo(flat - 0.0026, top - 0.0006, 0.0055, top)
  shape.lineTo(-0.0055, top)
  shape.quadraticCurveTo(-flat + 0.0026, top - 0.0006, -flat + 0.0014, edge + 0.0045)
  shape.lineTo(-flat + 0.0011, edge + 0.0009)
  shape.lineTo(-flat, edge)
}
/** One of the two rails the open top leaves beside the barrel. */
const drawRail = (side: 1 | -1) => (shape: THREE_NS.Shape): void => {
  const inside = sizeOf(T.barrel.radius) + 0.0008
  shape.moveTo(side * inside, foot + 0.0002)
  for (const [across, up] of [[flat - 0.0002, foot + 0.0002], [flat - 0.0002, edge], [flat - 0.0013, edge + 0.0009], [flat - 0.0022, heightOf(T.slide.rail)], [inside, heightOf(T.slide.rail)]] as const) shape.lineTo(side * across, up)
}
/** The ring that closes the slide round the muzzle. */
const drawRing = (THREE: ModelKit['THREE']) => (shape: THREE_NS.Shape): void => {
  const axis = heightOf(T.barrel.axis), radius = heightOf(T.slide.ringTop) - axis
  shape.moveTo(-flat + 0.0005, foot + 0.0001)
  shape.lineTo(flat - 0.0005, foot + 0.0001)
  shape.lineTo(flat - 0.0005, edge - 0.0008)
  shape.absarc(0, axis, radius, 0, Math.PI, false)
  shape.lineTo(-flat + 0.0005, edge - 0.0008)
  shape.holes.push(new THREE.Path().absarc(0, axis, sizeOf(T.barrel.radius) + 0.0002, 0, Math.PI * 2, true) as THREE_NS.Path)
}
const drawLug = (THREE: ModelKit['THREE']) => (shape: THREE_NS.Shape): void => {
  const axis = heightOf(T.lug.axis)
  shape.absarc(0, axis, sizeOf(T.lug.radius), 0, Math.PI * 2, false)
  shape.holes.push(new THREE.Path().absarc(0, axis, sizeOf(T.lug.rod) + 0.0002, 0, Math.PI * 2, true) as THREE_NS.Path)
}

/** What rides back with the slide: its rear block, the rails, the muzzle ring with the spring's tube under it, serrations, safety levers and sights. */
export const buildSlide92 = (kit: ModelKit, slide: THREE_NS.Group, parts: ModelParts, metal: Material): void => {
  const { M, THREE, box, cylinderX, cylinderZ } = kit
  const s = T.slide
  const at = { rear: alongOf(s.rear), breech: alongOf(s.breech), ring: alongOf(s.ring), front: alongOf(s.front) }
  const top = heightOf(s.top)
  const { slot } = T
  const deep = alongOf(slot.deep), passage = alongOf(slot.passage)
  drawn(kit, slide, alongBarrel(kit, '92:rear', drawBlock(heightOf(slot.top)), at.rear, deep, { foot, by: (alongOf(s.rearTop) - at.rear) / (top - foot) }), metal)
  drawn(kit, slide, alongBarrel(kit, '92:breech', drawBlock(heightOf(slot.passageTop)), deep, passage), metal)
  drawn(kit, slide, alongBarrel(kit, '92:block', drawBlock(), passage, at.breech), metal)
  cylinderX(slide, sizeOf(slot.pin.radius), 0.0024, M.steelL, deep - 0.0006, heightOf(slot.pin.at), 0, 16)
  cylinderX(slide, sizeOf(slot.pin.radius) * 1.5, 0.0008, M.dark, deep - 0.0002, heightOf(slot.pin.at), 0, 18)
  for (const side of [1, -1] as const) drawn(kit, slide, alongBarrel(kit, `92:rail:${side}`, drawRail(side), at.breech - 0.001, at.ring + 0.001), metal)
  drawn(kit, slide, alongBarrel(kit, '92:ring', drawRing(THREE), at.ring, at.front), metal)
  drawn(kit, slide, alongBarrel(kit, '92:lug', drawLug(THREE), alongOf(T.lug.rear), alongOf(T.lug.front)), metal)
  box(slide, sizeOf(90), 0.0016, 0.005, metal, alongOf(1240), foot - 0.0002, 0)
  const { from, to, count, tilt } = T.serrations
  const height = edge - foot - 0.0014
  for (let i = 0; i < count; i++) box(slide, 0.0012, height, (flat + 0.0003) * 2, M.dark, alongOf(from + ((to - from) * i) / (count - 1)), (edge + foot) / 2, 0, tilt)
  const { indicator } = T
  box(slide, alongOf(indicator.to) - alongOf(indicator.from), sizeOf(indicator.height), 0.002, M.dark, (alongOf(indicator.from) + alongOf(indicator.to)) / 2, heightOf(indicator.at), 0.0109)
  // the lever turns down over the red dot when the pistol is on safe: the dot seen is the pistol ready to fire
  const [leverX, leverY] = [alongOf(T.lever.axis[0]), heightOf(T.lever.axis[1])]
  const lever = kit.pivot(slide, leverX, leverY, 0)
  parts.safety = lever
  const mark = kit.pivot(slide, 0, 0, 0)
  parts.fireMark = mark
  const arm = sideOutline(kit, '92:lever', T.lever.arm.map(([px, py]) => [alongOf(px) - leverX, heightOf(py) - leverY]), 0.0015, 0.0005)
  for (const side of [1, -1] as const) {
    drawn(kit, lever, arm, M.dark).position.z = side * (flat + 0.0006)
    cylinderZ(lever, sizeOf(T.lever.drum), 0.004, M.dark, 0, 0, side * (flat - 0.0012), 18)
    cylinderZ(mark, sizeOf(T.dot.radius), 0.001, M.safetyRed, alongOf(T.dot.at[0]), heightOf(T.dot.at[1]), side * (flat - 0.0001), 14)
  }
  parts.sights = buildIronSights(kit, { front: { parent: slide, support: slide, x: alongOf(T.sights.front) }, rear: { parent: slide, support: slide, x: alongOf(T.sights.rear) }, look: 'dots', gun: '92' })
}

/** What stays with the frame inside the slide: the barrel with its chamber, open at the muzzle, and the recoil spring's guide rod, bare under the barrel once the slide is back. */
export const buildBarrel92 = (kit: ModelKit, group: THREE_NS.Object3D, parts: ModelParts, metal: Material): void => {
  const { M, THREE, cylinderX } = kit
  const b = T.barrel
  const barrel = kit.pivot(group, 0, heightOf(b.axis), 0)
  parts.barrel = barrel
  const front = alongOf(b.front), rear = alongOf(b.chamberEnd) - 0.002
  const radius = sizeOf(b.radius), bore = sizeOf(b.bore)
  const profile = [[radius, rear], [radius, front - 0.0008], [radius - 0.0008, front], [bore + 0.0006, front], [bore, front - 0.0008], [bore, front - 0.014]] as const
  const tube = new THREE.LatheGeometry(profile.map(([across, along]) => new THREE.Vector2(across, along)), 28).rotateZ(-Math.PI / 2)
  heatify(parts.glow, drawn(kit, barrel, tube, metal, [outlineSolid([rear, -radius], [front, radius], radius)]))
  cylinderX(barrel, bore + 0.0002, 0.001, M.hole, front - 0.0135, 0, 0, 18)
  const chamberFrom = alongOf(T.slide.breech) + 0.0003, chamberTo = alongOf(b.chamberEnd)
  const top = heightOf(b.chamberTop) - heightOf(b.axis), foot = heightOf(b.chamberFoot) - heightOf(b.axis)
  kit.roundness = 0.35
  kit.box(barrel, chamberTo - chamberFrom, top - foot, 0.0156, metal, (chamberFrom + chamberTo) / 2, (top + foot) / 2, 0)
  kit.roundness = null
  cylinderX(group, sizeOf(T.lug.rod), alongOf(T.lug.front) - 0.0006 - alongOf(T.lug.rodRear), M.dark, (alongOf(T.lug.front) - 0.0006 + alongOf(T.lug.rodRear)) / 2, heightOf(T.lug.axis), 0, 14)
}
