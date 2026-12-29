import type * as THREE_NS from 'three'

import type { ModelKit } from './kit'
import { heatify } from './kit'
import { boreRadiusOf, openMuzzle } from './pistol-barrel'
import { buildCylinder } from './revolver-cylinder'
import { buildBand } from './pistol-guard'
import { alongBarrel, drawn, outlineSolid, sideOutline } from './pistol-outline'
import type { OutlineSolid } from './pistol-outline'
import { buildIronSights } from './pistol-sights'
import { LARGE_FRAME, LARGE_GRIP, PYTHON_FRAME, PYTHON_GRIP, RUBBER_GRIP, SWING_OUT_FRAME, TANG, TARGET_GRIP, grown } from './revolver-trace'
import type { GripTrace, RevolverTrace, TracePoint } from './revolver-trace'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

/** Where the bore is over the model's origin, metres. */
const BORE = 0.009
/** Half breadths, metres: the frame, the crane in it, the guard, the hammer. */
const HALF = { frame: 0.0078, crane: 0.0077, guard: 0.0052, trigger: 0.0036, hammer: 0.0034 } as const
/** The crane's own axis: this much to the left of the frame's middle, so the cylinder comes all the way out beside it, and as far under the cylinder's. */
const CRANE = { left: 0.0042, under: 0.0242 } as const

/** How high over the bore a ventilated rib's underside is, metres: daylight between it and the barrel. */
const VENTED = 0.0112

type Lug = 'none' | 'short' | 'full'
/** What sets one revolver apart: the frame it is traced off and how much larger it is, its grip and its barrel (radius, the rib's height over the bore, the lug under it). */
interface RevolverDesign { readonly trace: RevolverTrace; readonly tang: TracePoint; readonly grow: number; readonly grip: GripTrace; readonly chambers: number; readonly barrel: { readonly radius: number; readonly rib: number; readonly lug: Lug; readonly under: number; readonly vents?: boolean } }
/** Cylinder diameters, from the makers' frames: 39.6 mm the 686's, 43.4 the Model 29's, 37.2 the 82's, 39.4 the Python's. */
const DESIGNS: Readonly<Record<string, RevolverDesign>> = {
  '686': { trace: SWING_OUT_FRAME, tang: TANG.swing, grow: 1, grip: RUBBER_GRIP, chambers: 7, barrel: { radius: 0.0092, rib: 0.0127, lug: 'full', under: 0.0182 } },
  '29': { trace: LARGE_FRAME, tang: TANG.large, grow: 1, grip: LARGE_GRIP, chambers: 6, barrel: { radius: 0.0095, rib: 0.0125, lug: 'short', under: 0.022 } },
  '82': { trace: SWING_OUT_FRAME, tang: TANG.swing, grow: 0.94, grip: TARGET_GRIP, chambers: 6, barrel: { radius: 0.0094, rib: 0.0119, lug: 'none', under: 0 } },
  python: { trace: PYTHON_FRAME, tang: TANG.python, grow: 1, grip: PYTHON_GRIP, chambers: 6, barrel: { radius: 0.0096, rib: 0.0137, lug: 'full', under: 0.0194, vents: true } },
}
const PLAIN = '82'

/** The lug under the barrel: a channel for the ejector rod, open to the left as far as the rod goes, whole ahead of it. */
const buildLug = (kit: ModelKit, group: THREE_NS.Group, metal: THREE_NS.Material, key: string, from: number, rodEnd: number, to: number, axis: number, foot: number, /** The barrel's hole, which it stays under. */ hole: number): void => {
  const half = 0.0066, roof = -hole - 0.0006, wall = 0.0021, round = 0.003
  const channel = (shape: THREE_NS.Shape): void => {
    // drawn out along the barrel the shape's x is the gun's left: the open side is that one
    shape.moveTo(-half, roof)
    shape.lineTo(-half, foot + round)
    shape.quadraticCurveTo(-half, foot, -half + round, foot)
    shape.lineTo(half - round, foot)
    shape.quadraticCurveTo(half, foot, half, foot + round)
    shape.lineTo(half, Math.min(foot + round, axis - 0.0034) + 0.0002)
    shape.lineTo(-half + wall, axis - 0.0032)
    shape.lineTo(-half + wall, axis + 0.0034)
    shape.lineTo(half, axis + 0.0036)
    shape.lineTo(half, roof)
  }
  const whole = (shape: THREE_NS.Shape): void => {
    shape.moveTo(half, roof)
    shape.lineTo(half, foot + round)
    shape.quadraticCurveTo(half, foot, half - round, foot)
    shape.lineTo(-half + round, foot)
    shape.quadraticCurveTo(-half, foot, -half, foot + round)
    shape.lineTo(-half, roof)
  }
  const end = Math.min(rodEnd, to)
  drawn(kit, group, alongBarrel(kit, `${key}:channel`, channel, from, end), metal).position.y = BORE
  if (to - end > 0.002) drawn(kit, group, alongBarrel(kit, `${key}:lug`, whole, end, to), metal).position.y = BORE
}

/** A double-action revolver traced off its photographs (`options.design`): the frame open round the cylinder, the crane that carries it out to the left, the ejector with its cases, the barrel and the grip. */
export function buildRevolver(kit: ModelKit, options: ModelOptions): BuiltModel {
  const { M, box, cylinderX, cylinderZ, THREE } = kit
  const name = options.python ? 'python' : options.design && DESIGNS[options.design] ? options.design : PLAIN
  const design = DESIGNS[name]!
  const { trace, grow, grip: stock } = design
  const grows = grown(trace, grow)
  const rear = Math.min(...stock.outline.map(([x]) => x))
  const along = (px: number): number => (px - design.tang[0]) * trace.pixel - rear
  const place = (point: TracePoint): [number, number] => {
    const [px, py] = grows(point)
    return [along(px), (trace.bore - py) * trace.pixel + BORE]
  }
  const traced = (points: readonly TracePoint[]): [number, number][] => points.map(place)
  const block = (from: TracePoint, to: TracePoint, half: number, turn = 0): OutlineSolid => outlineSolid(place(from), place(to), half, turn)
  const key = `revolver:${name}`
  const group = kit.group()
  const parts: ModelParts = { family: 'revolver', kick: options.cal === '.44 Magnum' ? 1.5 : 0.9, glow: [] }
  const metal = options.coat?.slide ? M[options.coat.slide] : options.steel ? M.inoxMatte : M.metal
  const bright = options.coat?.slide ? metal : options.steel ? M.inox : M.metal
  const { window } = trace

  drawn(kit, group, sideOutline(kit, `${key}:frame`, traced(trace.frame), HALF.frame, 0.0009), metal, [
    block([window.rear - 30, trace.strap], [window.front + 90, window.top], HALF.frame), block([window.front, trace.strap], [window.front + 90, window.top + 126], HALF.frame),
    block([window.rear - 60, window.top], [window.rear, window.foot], HALF.frame), block([window.rear - 60, window.foot], [window.front + 68, window.foot + 70], HALF.frame),
    block([window.rear - 190, window.top + 145], [window.rear - 50, window.foot + 70], HALF.frame), block([window.rear - 300, window.top + 160], [window.rear - 180, window.foot + 40], HALF.frame),
  ])
  const [axisX, axisY] = place([(trace.cylinder.rear + trace.cylinder.front) / 2, trace.cylinder.axis])
  const radius = trace.cylinder.radius * trace.pixel * grow
  const [breech] = place([trace.shield.front, 0]), [shieldRear] = place([trace.shield.rear, 0])
  cylinderX(group, trace.shield.radius * trace.pixel * grow, breech - shieldRear, metal, (breech + shieldRear) / 2, axisY, 0, 28)

  // the crane turns about its own axis under and to the left of the cylinder's: everything on it is placed from there
  const pivot: readonly [number, number, number] = [axisX, axisY - CRANE.under, -CRANE.left]
  const crane = kit.pivot(group, ...pivot)
  parts.crane = crane
  parts.craneOpen = 1.74
  drawn(kit, crane, sideOutline(kit, `${key}:crane`, traced(trace.crane).map(([x, y]) => [x - pivot[0], y - pivot[1]] as const), HALF.crane, 0.0007), metal).position.z = CRANE.left
  const [front] = place([trace.barrel.front, 0])
  const barrel = (options.B ?? 0) / 1000
  const rodEnd = Math.min(axisX + radius + 0.052, front + barrel * 0.94)
  buildCylinder(kit, {
    key, crane, at: [0, CRANE.under, CRANE.left], radius, length: (trace.cylinder.front - trace.cylinder.rear) * trace.pixel * grow, chambers: options.chambers ?? design.chambers,
    ring: BORE - axisY, caliber: options.cal, metal: bright, rod: rodEnd - axisX - 0.003, contract: options.cylinder,
  }, parts)

  const muzzle = front + barrel
  const collar = place([trace.frame.reduce((most, [x]) => Math.max(most, x), 0), 0])[0] - 0.0012
  const hole = boreRadiusOf(options.cal)
  heatify(parts.glow, openMuzzle(kit, group, { from: collar, front: muzzle, y: BORE, radius: design.barrel.radius, bore: hole, metal }))
  const { rib, lug, under, vents } = design.barrel
  const ribFoot = design.barrel.radius - 0.0012
  box(group, muzzle - collar - 0.0014, rib - (vents ? VENTED : ribFoot), 0.0074, metal, (muzzle + collar) / 2 - 0.0007, BORE + (rib + (vents ? VENTED : ribFoot)) / 2, 0)
  if (vents) {
    // the rib stands on posts, daylight between them
    const posts = Math.max(2, Math.round((muzzle - collar) / 0.044)), step = (muzzle - collar - 0.012) / posts
    for (let i = 0; i <= posts; i++) box(group, i === 0 || i === posts ? 0.014 : 0.013, VENTED - ribFoot + 0.0006, 0.007, metal, collar + 0.007 + i * step - (i === posts ? 0.0026 : 0), BORE + (VENTED + ribFoot) / 2, 0)
  }
  if (lug !== 'none') buildLug(kit, group, metal, key + barrel, collar, rodEnd + 0.002, lug === 'full' ? muzzle - 0.0012 : rodEnd + 0.007, axisY - BORE, -under, hole)

  buildBand(kit, group, traced(trace.guard.line), trace.guard.band * trace.pixel, HALF.guard * 2, metal)
  const [tx, ty] = place(trace.trigger.line[1]!)
  parts.trigger = buildBand(kit, group, traced(trace.trigger.line).map(([x, y]) => [x - tx, y - ty]), trace.trigger.band * trace.pixel, HALF.trigger * 2, M.steel)
  parts.trigger.position.set(tx, ty, 0)
  const [hx, hy] = place(trace.hammer.axis)
  const hammer = kit.pivot(group, hx, hy, 0)
  parts.hammer = hammer
  drawn(kit, hammer, sideOutline(kit, `${key}:hammer`, traced(trace.hammer.outline).map(([x, y]) => [x - hx, y - hy]), HALF.hammer, 0.0008, { smooth: true }), M.steel)

  // the latch that frees the cylinder, on the left
  const [lx, ly] = place(trace.latch.at)
  const latch = kit.pivot(group, lx, ly, -HALF.frame)
  parts.latch = latch
  parts.latchWay = options.cylinder?.latch === 'pull' ? -1 : 1
  const long = trace.latch.long * trace.pixel, high = trace.latch.high * trace.pixel
  box(latch, long, high * 0.6, 0.0022, M.dark, 0, 0, -0.0009)
  cylinderZ(latch, high / 2, 0.0044, M.dark, -long / 2 + high / 2, 0, -0.0018, 20)

  // the grip on its own axis, as the hands look for it
  const [gx, gy] = place(design.tang)
  const outline = stock.outline.map(([x, y]) => [x + gx, y + gy] as const)
  const low = Math.min(...outline.map(([, y]) => y)), high2 = Math.max(...outline.map(([, y]) => y))
  const middleOf = (at: number): number => {
    const crossings = outline.flatMap(([x, y], i) => {
      const [nx, ny] = outline[(i + 1) % outline.length]!
      return (y - at) * (ny - at) < 0 ? [x + ((at - y) / (ny - y)) * (nx - x)] : []
    })
    return (Math.min(...crossings) + Math.max(...crossings)) / 2
  }
  const upper = high2 - (high2 - low) * 0.5, lower = low + (high2 - low) * 0.12
  const rake = -Math.atan2(middleOf(upper) - middleOf(lower), upper - lower)
  const centre = (low + high2) / 2 - 0.004
  const middle = middleOf(centre)
  const grip = kit.pivot(group, middle, centre, 0)
  grip.rotation.z = rake
  parts.grip = grip
  const upright = kit.pivot(grip)
  upright.rotation.z = -rake
  const local = ([x, y]: TracePoint): [number, number] => [x + gx - middle, y + gy - centre]
  const blocks = [0.08, 0.26, 0.44, 0.62, 0.8].map((share): OutlineSolid => {
    const y = low + (high2 - low) * (share + 0.02), half = (high2 - low) * 0.09
    const across = outline.flatMap(([px, py], i) => {
      const [nx, ny] = outline[(i + 1) % outline.length]!
      return (py - y) * (ny - y) < 0 ? [px + ((y - py) / (ny - py)) * (nx - px)] : []
    })
    const from = Math.min(...across) - middle, to = Math.max(...across) - middle
    return outlineSolid([from + 0.001, y - centre - half], [to - 0.001, y - centre + half], stock.half - 0.0014, rake * 0.5)
  })
  const wood = design.grip !== RUBBER_GRIP
  drawn(kit, upright, sideOutline(kit, `${key}:grip`, stock.outline.map(local), stock.half, stock.round, { smooth: true }), wood ? M.wood : M.rubber, blocks)
  for (const side of [1, -1] as const) {
    if (stock.panel) drawn(kit, upright, sideOutline(kit, `${key}:panel`, stock.panel.map(local), 0.0014, 0.0004), wood ? M.woodL : M.dark).position.z = side * stock.half
    if (stock.screw) {
      const [x, y] = local(stock.screw)
      cylinderZ(upright, 0.0034, 0.001, M.steel, x, y, side * (stock.half + 0.0022), 16)
    }
    if (stock.medallion) {
      const [x, y] = local(stock.medallion)
      cylinderZ(upright, 0.0062, 0.0024, M.brass, x, y, side * stock.half, 24)
    }
  }

  const rearSight = place([trace.rearSight, 0])[0]
  const strap = place([window.rear + 40, trace.strap])[1]
  box(group, 0.0416, 0.0016, 0.007, M.dark, rearSight + 0.0292, strap + 0.0004, 0)
  parts.sights = buildIronSights(kit, { front: { parent: group, support: group, x: muzzle - 0.009 }, rear: { parent: group, support: group, x: rearSight + 0.004 }, look: 'ramp', gun: `${key}:${rearSight},${muzzle}` })
  // the ramp the front post stands at the end of
  const post = new THREE.Box3().setFromObject(parts.sights[0]!)
  const foot = BORE + rib - 0.0006, top = post.max.y - 0.0014
  drawn(kit, group, sideOutline(kit, `${key}:ramp`, [[muzzle - 0.04, foot], [muzzle - 0.0104, foot], [muzzle - 0.0104, top], [muzzle - 0.016, top - 0.0008], [muzzle - 0.034, foot + 0.0012]], 0.0015, 0.0002), M.dark)
  parts.muzzle = kit.mark(group, muzzle + 0.004, BORE, 0)
  parts.eject = kit.mark(group, axisX, axisY, 0)
  return { group, parts }
}
