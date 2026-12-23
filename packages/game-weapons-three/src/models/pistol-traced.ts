import type * as THREE_NS from 'three'

import { sharedGeometry } from './geometry-cache'
import { heatify } from './kit'
import type { ModelKit } from './kit'
import { aroundBore, BORE_DEPTH, boreRadiusOf, cartridgeLengthOf, openMuzzle, slideStrokeOf } from './pistol-barrel'
import { buildBand } from './pistol-guard'
import { alongBarrel, drawn, outlineSolid, sideOutline } from './pistol-outline'
import type { OutlineSolid } from './pistol-outline'
import { buildIronSights } from './pistol-sights'
import type { IronSightLook } from './pistol-sights'
import type { BuiltModel, ModelOptions, ModelParts } from './types'

/**
 * A pistol drawn from the trace of its side photograph: every point is in millimetres of that picture brought to the pistol's own length, muzzle to +x and y down, and every half width
 * (across the pistol, which the picture does not show) in millimetres too. The data of each one is in `traces/`; this only draws it.
 */
export type TracePoint = readonly [number, number]
export type TraceCoat = 'slide' | 'frame' | 'grip' | 'dark' | 'steel' | 'bright' | 'hole' | 'red'
export type TraceSides = 'left' | 'right' | 'both'

/** A stretch of the slide with one cross-section: its flanks upright from `kneeFoot` to `knee`, then drawn in to the `flat` top and foot. */
export type TraceRun = {
  readonly from: number
  readonly to: number
  readonly top: number
  readonly foot: number
  readonly half: number
  /** Half the width of its flat top and the height its flanks start to draw in at. */
  readonly flat: number
  readonly knee: number
  readonly flatFoot?: number
  readonly kneeFoot?: number
  /** How far its rear leans forward, metres per metre of height. */
  readonly lean?: number
  /** The hammer's way cut up its middle from the foot: its top. */
  readonly slot?: number
  /** The ejection port: open on the right and on top down to here. */
  readonly port?: number
}
/** A piece drawn from its side outline. `sides` lays it on the flank(s) of what is `on` half as wide, `half` then its own thickness; without it, it goes right through the pistol. */
export type TracePiece = {
  readonly points: readonly TracePoint[]
  readonly half: number
  readonly coat: TraceCoat
  readonly round?: number
  readonly smooth?: boolean
  readonly sides?: TraceSides
  readonly on?: number
}
export type TraceDisc = { readonly at: TracePoint; readonly radius: number; readonly half: number; readonly coat: TraceCoat; readonly sides?: TraceSides; /** Its slot for a screwdriver, radians. */ readonly slot?: number }
/** How deep a cut or a rib goes into its side, metres. */
const RIB_DEPTH = 0.0012

/** Straight cuts or ribs in a row from the first to the last line. */
export type TraceRibs = { readonly first: readonly [TracePoint, TracePoint]; readonly last: readonly [TracePoint, TracePoint]; readonly count: number; readonly thick: number; readonly half: number; readonly coat: TraceCoat; /** On one side only (the other is cut away there). */ readonly sides?: TraceSides }
export type TraceLever = { readonly name: 'safety' | 'decocker'; readonly axis: TracePoint; readonly on: 'slide' | 'frame'; readonly pieces: readonly TracePiece[]; readonly discs?: readonly TraceDisc[] }
export type PistolTrace = {
  readonly name: string
  /** The rear and the front of the slide, the middle of its height and the line of the bore. */
  readonly rear: number
  readonly front: number
  readonly middle: number
  readonly bore: number
  readonly slide: { readonly runs: readonly TraceRun[]; readonly pieces?: readonly TracePiece[]; readonly discs?: readonly TraceDisc[]; readonly ribs?: readonly TraceRibs[]; /** Round pieces at its front: the barrel's bushing, the spring's plug. */ readonly collars?: readonly { readonly from: number; readonly to: number; readonly y: number; readonly radius: number; readonly coat: TraceCoat }[] }
  /** Half the width of the hammer's way. */
  readonly slotHalf?: number
  readonly sights: { readonly front: number; readonly rear: number; readonly look: IronSightLook; /** The front one stands on a fixed barrel, not on the slide. */ readonly fixedFront?: boolean }
  readonly barrel: { readonly from: number; readonly front: number; readonly radius: number; readonly port: readonly [from: number, to: number, top: number, half: number]; /** What its chamber is finished in: bare steel, unless said. */ readonly chamber?: TraceCoat; readonly rod?: { readonly y: number; readonly radius: number; readonly front: number }; /** The outside of a fixed barrel the slide does not cover. */ readonly runs?: readonly TraceRun[]; readonly pieces?: readonly TracePiece[] }
  readonly frame: { readonly pieces: readonly TracePiece[]; readonly discs?: readonly TraceDisc[]; readonly ribs?: readonly TraceRibs[]; }
  readonly grip: { readonly at: TracePoint; readonly rake: number; readonly top: number; readonly foot: number; readonly pieces: readonly TracePiece[]; readonly discs?: readonly TraceDisc[]; readonly ribs?: readonly TraceRibs[]; readonly plate: TracePiece; readonly magazine: number }
  readonly guard: { readonly line: readonly TracePoint[]; readonly thick: number; readonly half: number; readonly coat: TraceCoat }
  readonly trigger: { readonly at: TracePoint; readonly line: readonly TracePoint[]; readonly thick: number; readonly coat: TraceCoat; /** The little blade in its face that has to be pressed with it. */ readonly blade?: boolean }
  readonly hammer?: { readonly axis: TracePoint; readonly points: readonly TracePoint[]; readonly half: number; /** How far back it stands when cocked, radians, where it is not as far as most. */ readonly back?: number; readonly hole?: { readonly at: TracePoint; readonly radius: number } }
  readonly levers?: readonly TraceLever[]
  readonly kick?: number
}

const MM = 0.001
type Coats = Readonly<Record<TraceCoat, THREE_NS.Material>>
type Place = (point: TracePoint) => [number, number]
type Boxed = { readonly at: readonly [number, number, number]; readonly half: readonly [number, number, number]; readonly turn: number }

const CORNERS = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const
/** Many small blocks in one geometry: a row of serrations is one thing to draw. */
const boxesOf = (kit: ModelKit, key: string, boxes: readonly Boxed[]): THREE_NS.BufferGeometry => sharedGeometry(kit, key, () => {
  const position: number[] = [], normal: number[] = [], uv: number[] = []
  const a = new kit.THREE.Vector3(), n = new kit.THREE.Vector3(), up = new kit.THREE.Vector3(0, 0, 1)
  for (const { at, half, turn } of boxes) for (let axis = 0; axis < 3; axis++) for (const way of [1, -1] as const) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3
    n.set(0, 0, 0).setComponent(axis, way).applyAxisAngle(up, turn)
    for (const corner of way > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      const [across, along] = CORNERS[corner]!
      a.setComponent(axis, way * half[axis]!).setComponent(u, across * half[u]!).setComponent(v, along * half[v]!).applyAxisAngle(up, turn)
      position.push(a.x + at[0], a.y + at[1], a.z + at[2])
      normal.push(n.x, n.y, n.z)
      uv.push((across + 1) / 2, (along + 1) / 2)
    }
  }
  const geometry = new kit.THREE.BufferGeometry()
  geometry.setAttribute('position', new kit.THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new kit.THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new kit.THREE.Float32BufferAttribute(uv, 2))
  return geometry
})

/** Where a level line is inside an outline: its stretches, each from its first x to its last. */
const crossings = (points: readonly (readonly [number, number])[], y: number): (readonly [number, number])[] => {
  const xs = points.flatMap(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length]!
    return ay > y === by > y ? [] : [ax + ((bx - ax) * (y - ay)) / (by - ay)]
  }).sort((one, other) => one - other)
  return Array.from({ length: xs.length >> 1 }, (_, i) => [xs[i * 2]!, xs[i * 2 + 1]!] as const)
}

/** How tall the slabs of an outline are, and how far its edge may run on before a slab no longer stands for the next one too, metres. */
const SLAB = { tall: 0.004, same: 0.0008 } as const
/** An outline as level slabs from its foot to its top, each as long as it is drawn there: a tang, a curved strap and a gap between two parts are where they are seen. */
const slabsOf = (points: readonly (readonly [number, number])[], half: number): OutlineSolid[] => {
  const ys = points.map(([, y]) => y), low = Math.min(...ys), high = Math.max(...ys)
  const count = Math.max(1, Math.round((high - low) / SLAB.tall)), tall = (high - low) / count
  const done: { from: number; to: number; readonly ends: readonly [number, number] }[] = []
  for (let i = 0; i < count; i++) {
    const from = low + tall * i
    for (const ends of crossings(points, from + tall / 2)) {
      const under = done.find((slab) => Math.abs(slab.to - from) < 1e-9 && slab.ends.every((end, k) => Math.abs(end - ends[k]!) < SLAB.same))
      if (under) under.to = from + tall
      else done.push({ from, to: from + tall, ends })
    }
  }
  return done.map(({ from, to, ends }) => outlineSolid([ends[0], from], [ends[1], to], half))
}

const sidesOf = (sides: TraceSides | undefined): readonly (1 | -1)[] => (sides === 'left' ? [-1] : sides === 'right' ? [1] : [1, -1])

/** How deep a piece laid on a flank goes into it, metres: never in the same plane. */
const SUNK = 0.0006
const createPen = (kit: ModelKit, name: string, coats: Coats) => {
  let next = 0
  const piece = (parent: THREE_NS.Object3D, place: Place, { points, half, coat, round = 0.8, smooth = false, sides, on = 0 }: TracePiece): void => {
    const outline = points.map(place)
    const thick = sides ? half + SUNK / 2 / MM : half
    const geometry = sideOutline(kit, `${name}:${next++}`, outline, thick * MM, Math.min(round, thick * 0.9) * MM, { smooth })
    if (!sides) {
      drawn(kit, parent, geometry, coats[coat], slabsOf(outline, half * MM))
      return
    }
    for (const side of sidesOf(sides)) drawn(kit, parent, geometry, coats[coat], slabsOf(outline, thick * MM)).position.z = side * ((on + half) * MM - SUNK / 2)
  }
  const disc = (parent: THREE_NS.Object3D, place: Place, { at, radius, half, coat, sides, slot }: TraceDisc): void => {
    const [x, y] = place(at)
    if (sides === undefined) kit.cylinderZ(parent, radius * MM, half * 2 * MM, coats[coat], x, y, 0, 18)
    else for (const side of sidesOf(sides)) kit.cylinderZ(parent, radius * MM, 0.003, coats[coat], x, y, side * (half * MM - 0.0015), 18)
    if (slot !== undefined) for (const side of sidesOf(sides)) kit.box(parent, 0.0009, radius * 1.7 * MM, 0.0006, kit.M.hole, x, y, side * (half * MM + 0.0001), slot)
  }
  const ribs = (parent: THREE_NS.Object3D, place: Place, { first, last, count, thick, half, coat, sides }: TraceRibs): void => {
    const [a, b, c, d] = [first[0], first[1], last[0], last[1]].map(place) as [[number, number], [number, number], [number, number], [number, number]]
    // cut into the skin of each side, not through the gun: they would cross the open port and the well
    const deep = RIB_DEPTH / 2
    const boxes = Array.from({ length: count }, (_, i): Boxed[] => {
      const share = count > 1 ? i / (count - 1) : 0
      const from = [a[0] + (c[0] - a[0]) * share, a[1] + (c[1] - a[1]) * share] as const, to = [b[0] + (d[0] - b[0]) * share, b[1] + (d[1] - b[1]) * share] as const
      return sidesOf(sides).map((out): Boxed => ({ at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, out * (half * MM - deep)], half: [(thick / 2) * MM, Math.hypot(to[0] - from[0], to[1] - from[1]) / 2, deep], turn: Math.atan2(to[1] - from[1], to[0] - from[0]) - Math.PI / 2 }))
    }).flat()
    drawn(kit, parent, boxesOf(kit, `${name}:${next++}`, boxes), coats[coat])
  }
  return { piece, disc, ribs, key: (): string => `${name}:${next++}` }
}
type Pen = ReturnType<typeof createPen>

/** The cross-section of a run (z across, y up, metres). */
const sectionOf = (run: TraceRun, place: Place, slotHalf: number, /** Half the way of the chamber and of the round under the port, metres. */ way: number, open?: (shape: THREE_NS.Shape) => void) => (shape: THREE_NS.Shape): void => {
  const top = place([0, run.top])[1], foot = place([0, run.foot])[1], knee = place([0, run.knee])[1]
  // drawn out along the barrel, the plus of a section comes to the left of the gun: the open side of the port is the other one
  const out = run.port === undefined ? 1 : -1
  const half = out * run.half * MM, flat = out * run.flat * MM, flatFoot = out * (run.flatFoot ?? run.half) * MM, wayHalf = out * way
  const kneeFoot = place([0, run.kneeFoot ?? run.foot])[1]
  shape.moveTo(-flatFoot, foot)
  if (run.port !== undefined) {
    // hollow under the port: the wall of the near side is a piece of its own (`nearWallOf`)
    shape.lineTo(-wayHalf, foot)
    shape.lineTo(-wayHalf, place([0, run.port])[1])
  }
  if (run.slot !== undefined) {
    const roof = place([0, run.slot])[1], way = slotHalf * MM
    shape.lineTo(-way, foot)
    shape.lineTo(-way, roof)
    shape.lineTo(way, roof)
    shape.lineTo(way, foot)
  }
  if (run.port === undefined) {
    shape.lineTo(flatFoot, foot)
    if (kneeFoot > foot) shape.quadraticCurveTo(half, foot, half, kneeFoot)
  }
  if (run.port !== undefined) {
    const sill = place([0, run.port])[1], wall = Math.max(-half - PORT_WALL, -wayHalf)
    shape.lineTo(wall, sill)
    shape.lineTo(wall, knee + (top - knee) * 0.45)
  } else {
    shape.lineTo(half, knee)
    shape.quadraticCurveTo(half, top, flat, top)
    shape.lineTo(-flat, top)
  }
  shape.quadraticCurveTo(-half, top, -half, knee)
  if (kneeFoot > foot) {
    shape.lineTo(-half, kneeFoot)
    shape.quadraticCurveTo(-half, foot, -flatFoot, foot)
  } else shape.lineTo(-half, foot)
  open?.(shape)
}
/** The wall of the port's own side, up to its sill. */
const nearWallOf = (run: TraceRun, place: Place, way: number) => (shape: THREE_NS.Shape): void => {
  const foot = place([0, run.foot])[1], sill = place([0, run.port!])[1], kneeFoot = place([0, run.kneeFoot ?? run.foot])[1], half = -run.half * MM, wayHalf = -way
  shape.moveTo(wayHalf, foot)
  shape.lineTo(-(run.flatFoot ?? run.half) * MM, foot)
  if (kneeFoot > foot) shape.quadraticCurveTo(half, foot, half, kneeFoot)
  shape.lineTo(half, sill)
  shape.lineTo(wayHalf, sill)
}
/** How much wider the way in the slide is than the chamber that fills it, metres a side. */
const WAY_PLAY = 0.0003
const PORT_WALL = 0.0032
const RUN_SOLIDS = 0.0004

const drawRun = (kit: ModelKit, parent: THREE_NS.Object3D, pen: Pen, place: Place, run: TraceRun, slotHalf: number, material: THREE_NS.Material, wayHalf = 0, open?: (shape: THREE_NS.Shape) => void): void => {
  const [from, foot] = place([run.from, run.foot]), [to, top] = place([run.to, run.top])
  const geometry = alongBarrel(kit, pen.key(), sectionOf(run, place, slotHalf, wayHalf, open), from, to, run.lean ? { foot, by: run.lean } : undefined)
  drawn(kit, parent, geometry, material, runSolids(run, { from, to, foot, top, cut: place([0, run.slot ?? run.port ?? run.top])[1] }, slotHalf * MM, wayHalf))
  if (run.port !== undefined) drawn(kit, parent, alongBarrel(kit, pen.key(), nearWallOf(run, place, wayHalf), from, to), material, [])
}

/** The blocks of a run: in layers where its rear leans, two cheeks beside the hammer's way, the far wall alone beside the port. */
const runSolids = (run: TraceRun, { from, to, foot, top, cut }: { readonly from: number; readonly to: number; readonly foot: number; readonly top: number; readonly cut: number }, slotHalf: number, wayHalf: number): OutlineSolid[] => {
  const half = run.half * MM, solids: OutlineSolid[] = []
  const layers = run.lean ? LEAN_LAYERS : 1
  const block = (low: number, high: number, left: number, right: number): void => {
    for (let i = 0; i < layers; i++) {
      const under = low + ((high - low) * i) / layers, over = low + ((high - low) * (i + 1)) / layers
      const rear = from + (run.lean ?? 0) * ((under + over) / 2 - foot)
      solids.push({ center: [(rear + to) / 2, (under + over) / 2, (left + right) / 2], half: [(to - rear) / 2 - RUN_SOLIDS, (over - under) / 2, (right - left) / 2], rotation: [0, 0, 0, 1] })
    }
  }
  if (run.slot !== undefined) {
    block(foot, cut, -half, -slotHalf)
    block(foot, cut, slotHalf, half)
    block(cut, top, -half, half)
  } else if (run.port !== undefined) {
    block(foot, cut, -half, -wayHalf)
    block(foot, cut, wayHalf, half)
    block(cut, top, -half, -half + PORT_WALL)
  } else block(foot, top, -half, half)
  return solids
}
const LEAN_LAYERS = 4

/** A few points of a photo as the bend they were read from. */
const bent = (kit: ModelKit, line: readonly (readonly [number, number])[]): [number, number][] =>
  new kit.THREE.CatmullRomCurve3(line.map(([x, y]) => new kit.THREE.Vector3(x, y, 0)), false, 'centripetal').getPoints((line.length - 1) * BEND_STEPS).map(({ x, y }) => [x, y])
const BEND_STEPS = 2

/** What is seen down the open port: the mouth of the magazine's well in the frame, as far as the slide opens over it. */
const buildWell = (kit: ModelKit, group: THREE_NS.Object3D, place: Place, run: TraceRun, port: PistolTrace['barrel']['port'], stroke: number, coats: Coats): void => {
  const [from, mouth] = place([port[0], run.foot]), [to] = place([port[1], 0])
  const { roundness } = kit
  kit.roundness = 0
  kit.box(group, to - from + stroke, WELL.deep, port[3] * 2 * MM, coats.hole, (from - stroke + to) / 2, mouth + WELL.over - WELL.deep / 2, 0)
  kit.roundness = roundness
}
/** How far over the foot of the slide the mouth is drawn, in its hollow and off the top of the frame, and how thick, metres. */
const WELL = { over: 0.003, deep: 0.001 } as const

const buildSlide = (kit: ModelKit, group: THREE_NS.Object3D, parts: ModelParts, pen: Pen, place: Place, trace: PistolTrace, coats: Coats): THREE_NS.Group => {
  const slide = kit.pivot(group)
  parts.slide = slide
  const { bore, front } = trace, axis = place([0, bore])[1], round = trace.barrel.radius * MM
  const clear = round + BARREL_PLAY
  const closes = (run: TraceRun): boolean => run.to > front - BORE_DEPTH / MM && run.top < bore && run.foot > bore
  for (const run of trace.slide.runs) {
    drawRun(kit, slide, pen, place, run, trace.slotHalf ?? 4, coats.slide, trace.barrel.port[3] * MM + WAY_PLAY, closes(run) ? (shape) => aroundBore(kit, shape, axis, clear) : undefined)
    if (run.port !== undefined) buildWell(kit, group, place, run, trace.barrel.port, parts.stroke!, coats)
    const [to] = place([run.to, 0])
    if (run.slot !== undefined) kit.cylinderX(slide, 0.0021, 0.0016, coats.bright, to - 0.0004, place([0, run.slot])[1] - 0.0042, 0, 14)
  }
  for (const each of trace.slide.pieces ?? []) pen.piece(slide, place, each)
  for (const each of trace.slide.ribs ?? []) pen.ribs(slide, place, each)
  for (const each of trace.slide.discs ?? []) pen.disc(slide, place, each)
  for (const { from, to, y, radius, coat } of trace.slide.collars ?? []) {
    if (Math.abs(y - bore) > radius) {
      kit.cylinderX(slide, radius * MM, (to - from) * MM, coats[coat], ...place([(from + to) / 2, y]), 0, 24)
      continue
    }
    const bushing = (shape: THREE_NS.Shape): void => {
      shape.absarc(0, place([0, y])[1], radius * MM, 0, Math.PI * 2, false)
      aroundBore(kit, shape, axis, clear)
    }
    drawn(kit, slide, alongBarrel(kit, pen.key(), bushing, place([from, 0])[0], place([to, 0])[0]), coats[coat])
  }
  return slide
}
/** Between the barrel and the slide round it, metres. */
const BARREL_PLAY = 0.0001

const buildBarrel = (kit: ModelKit, group: THREE_NS.Object3D, parts: ModelParts, pen: Pen, place: Place, { barrel: b, bore }: PistolTrace, coats: Coats, caliber: string | undefined): void => {
  const { cylinderX } = kit
  const [front, y] = place([b.front, bore]), [from] = place([b.from, bore])
  const barrel = kit.pivot(group, 0, y, 0)
  parts.barrel = barrel
  const radius = b.radius * MM, hole = boreRadiusOf(caliber)
  heatify(parts.glow, openMuzzle(kit, barrel, { from, front, y: 0, radius, bore: hole, metal: coats.steel }))
  const [portFrom, portTop] = place([b.port[0], b.port[2]]), [portTo] = place([b.port[1], 0])
  const foot = -radius
  const { roundness } = kit
  kit.roundness = 0.1
  kit.box(barrel, portTo - portFrom, portTop - y - foot, b.port[3] * 2 * MM, coats[b.chamber ?? 'steel'], (portFrom + portTo) / 2, (portTop - y + foot) / 2, 0)
  kit.roundness = roundness
  const about: Place = (point) => {
    const [along, up] = place(point)
    return [along, up - y]
  }
  for (const run of b.runs ?? []) drawRun(kit, barrel, pen, about, run, 0, coats.slide, 0, (shape) => aroundBore(kit, shape, 0, hole + 0.0003))
  for (const each of b.pieces ?? []) pen.piece(barrel, about, each)
  if (b.rod) {
    const [rodFront, rodY] = place([b.rod.front, b.rod.y])
    cylinderX(group, b.rod.radius * MM, rodFront - from, coats.dark, (rodFront + from) / 2, rodY, 0, 14)
  }
}

const buildGrip = (kit: ModelKit, group: THREE_NS.Object3D, parts: ModelParts, pen: Pen, place: Place, { grip: g }: PistolTrace, coats: Coats, caliber: string | undefined): void => {
  const [x, y] = place(g.at)
  const grip = kit.pivot(group, x, y, 0)
  grip.rotation.z = g.rake
  parts.grip = grip
  const upright = kit.pivot(grip)
  upright.rotation.z = -g.rake
  const inGrip: Place = (point) => {
    const [along, up] = place(point)
    return [along - x, up - y]
  }
  for (const each of g.pieces) pen.piece(upright, inGrip, each)
  for (const each of g.ribs ?? []) pen.ribs(upright, inGrip, each)
  for (const each of g.discs ?? []) pen.disc(upright, inGrip, each)
  const magazine = kit.pivot(grip)
  parts.mag = magazine
  const length = ((g.foot - g.top) * MM) / Math.cos(g.rake)
  parts.magDrop = length * 1.15
  kit.box(magazine, cartridgeLengthOf(caliber) + 0.003, length, g.magazine * 2 * MM, coats.dark, 0, inGrip([0, (g.top + g.foot) / 2])[1] / Math.cos(g.rake), 0)
  const foot = kit.pivot(magazine)
  foot.rotation.z = -g.rake
  pen.piece(foot, inGrip, g.plate)
}

export const buildTracedPistol = (kit: ModelKit, options: ModelOptions, trace: PistolTrace, looks: { readonly slide: THREE_NS.Material; readonly frame: THREE_NS.Material; readonly grip: THREE_NS.Material }): BuiltModel => {
  const { M } = kit
  const coats: Coats = { slide: options.coat?.slide ? M[options.coat.slide] : looks.slide, frame: options.coat?.frame ? M[options.coat.frame] : looks.frame, grip: looks.grip, dark: M.dark, steel: M.steel, bright: M.steelL, hole: M.hole, red: M.safetyRed }
  const place: Place = ([px, py]) => [(px - trace.rear) * MM, (trace.middle - py) * MM]
  const pen = createPen(kit, trace.name, coats)
  const group = kit.group()
  const parts: ModelParts = { family: 'pistol', kick: trace.kick ?? 0.6, glow: [], stroke: slideStrokeOf((trace.front - trace.rear) * MM, options.cal) }
  const slide = buildSlide(kit, group, parts, pen, place, trace, coats)
  buildBarrel(kit, group, parts, pen, place, trace, coats, options.cal)
  const stand = trace.sights.fixedFront ? parts.barrel! : slide
  parts.sights = buildIronSights(kit, { front: { parent: stand, support: stand, x: place([trace.sights.front, 0])[0] }, rear: { parent: slide, support: slide, x: place([trace.sights.rear, 0])[0] }, look: trace.sights.look })
  const { frame, guard, trigger, hammer } = trace
  for (const each of frame.pieces) pen.piece(group, place, each)
  for (const each of frame.ribs ?? []) pen.ribs(group, place, each)
  for (const each of frame.discs ?? []) pen.disc(group, place, each)
  buildBand(kit, group, bent(kit, guard.line.map(place)), guard.thick * MM, guard.half * 2 * MM, coats[guard.coat])
  buildGrip(kit, group, parts, pen, place, trace, coats, options.cal)
  const [x, y] = place(trigger.at)
  parts.trigger = buildBand(kit, group, bent(kit, trigger.line.map(place)).map(([along, up]) => [along - x, up - y]), trigger.thick * MM, 0.0078, coats[trigger.coat])
  parts.trigger.position.set(x, y, 0)
  if (trigger.blade) kit.box(parts.trigger, 0.0032, 0.011, 0.0026, M.metal, (trigger.thick / 2) * MM - 0.0008, 0.0006, 0)
  const about = (axis: TracePoint): Place => {
    const [ax, ay] = place(axis)
    return (point) => {
      const [along, up] = place(point)
      return [along - ax, up - ay]
    }
  }
  if (hammer) {
    const pivot = kit.pivot(group, ...place(hammer.axis), 0)
    parts.hammer = pivot
    if (hammer.back) parts.hammerBack = hammer.back
    const at = about(hammer.axis)
    drawn(kit, pivot, sideOutline(kit, pen.key(), hammer.points.map(at), hammer.half * MM, 0.0006, { smooth: true, ...(hammer.hole ? { hole: { at: at(hammer.hole.at), radius: hammer.hole.radius * MM } } : {}) }), M.dark)
  }
  for (const lever of trace.levers ?? []) {
    const pivot = kit.pivot(lever.on === 'slide' ? slide : group, ...place(lever.axis), 0)
    parts[lever.name] = pivot
    for (const each of lever.pieces) pen.piece(pivot, about(lever.axis), each)
    for (const each of lever.discs ?? []) pen.disc(pivot, about(lever.axis), each)
  }
  parts.muzzle = kit.mark(group, place([trace.barrel.front, 0])[0] + 0.002, place([0, trace.bore])[1], 0)
  const port = trace.barrel.port
  parts.chamber = kit.mark(group, ...place([port[0], trace.bore]), 0)
  parts.eject = kit.mark(group, place([(port[0] + port[1]) / 2, 0])[0], place([0, port[2]])[1], 0.006)
  return { group, parts }
}
