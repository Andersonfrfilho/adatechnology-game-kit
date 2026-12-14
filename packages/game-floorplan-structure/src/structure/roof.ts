import type { JointKind } from '@adatechnology/game-contracts'

import { densityOf } from '../density'
import { distanceBetween, round2, touches, unionOf } from '../geometry'
import { ROOF_COVERINGS } from '../registry'
import type { RoofCoveringDef } from '../registry'
import { SLAB_PANEL_DEFAULTS } from '../slab-panels/options'
import type { Rect, RoofPane, StructurePart } from '../types'
import type { BuildContext } from './context'
import { OPEN_ROOM_TYPES } from './context'

const TRUSS_PITCH = 1.2
/** Metres of plan a patch of the roof's covering spans at most up the slope (along the eave it spans its bay): the tiles a blast breaks are counted in these. */
export const ROOF_PATCH = 0.6
const DEFAULT_PITCH = 20
const DEFAULT_EAVE = 0.4
/** Side of a ridge post (pontalete), metres. */
const RIDGE_POST_SIDE = 0.08
/** How far along the ridge a post moves off its truss position to stand on a ceiling joist (they are 0.6 m apart). */
const RIDGE_POST_SHIFT = 0.31
/** How far from the eave wall line a carrier of a rafter still is its foot (the wall plate and the pillars of that wall), metres: a wall's thickness. */
const FOOT_REACH = 0.2
/** Half the width of a rafter or truss across the eave, metres (an 8 cm timber). */
const FRAME_HALF_WIDTH = 0.04
/** Solid share of the triangle a truss or a pair of rafters frames under a slope: the weight of the roof's timber (rafters, purlins, battens) the frame carries. */
const FRAME_FILL = 0.25
/** Depth of a rafter under the slope, metres: the 8 x 16 cm sawn timber beam of a roof frame, its top the line the battens and tiles are laid on. */
const RAFTER_DEPTH = 0.16
const CLOSED_ONLY: readonly string[] = [...OPEN_ROOM_TYPES, 'void']

interface RoofUnit {
  suffix: string
  box: Rect
  floor: number
  annex: boolean
}

/** The main roof, plus an own roof for every room of a lower storey that the storey above does not cover (a ground floor wider than the upper one). */
function roofUnits(context: BuildContext, bearing: number): RoofUnit[] {
  const units: RoofUnit[] = [{ suffix: '', box: context.topBox, floor: bearing, annex: false }]
  if (context.floorCount <= 1 || context.isUnit || bearing !== context.floorCount - 1) return units
  for (let floor = 0; floor < context.floorCount - 1; floor++) {
    const above = context.source.rooms.filter((room) => room.floor === floor + 1).flatMap((room) => room.parts)
    const rooms = context.source.rooms.filter((room) => room.floor === floor && !OPEN_ROOM_TYPES.includes(room.type) && room.type !== 'void' && room.type !== 'elevator')
    for (const room of rooms) {
      const area = room.parts.reduce((total, part) => total + (part[2] - part[0]) * (part[3] - part[1]), 0)
      const covered = room.parts.reduce((total, part) => total + above.reduce((sum, other) => sum + Math.max(0, Math.min(part[2], other[2]) - Math.max(part[0], other[0])) * Math.max(0, Math.min(part[3], other[3]) - Math.max(part[1], other[1])), 0), 0)
      if (covered < area * 0.7) units.push({ suffix: `_${room.id}`, box: unionOf(room.parts), floor, annex: true })
    }
  }
  return units
}

/** Everything that carries the roof of one unit: the plates at its height, the pillars and the inner bearing walls under it. */
function roofCarriers(context: BuildContext, unit: RoofUnit): StructurePart[] {
  const platesHere = context.plates.get(unit.floor) ?? []
  const allPlates = [...context.plates.values()].flat()
  const eaveHeight = platesHere.length ? Math.max(...platesHere.map((plate) => plate.y1)) : 0
  const plates = allPlates.filter((plate) => Math.abs(plate.y1 - eaveHeight) < 0.4 && touches(plate.aabb, unit.box, 0.3))
  const pillars = (context.pillars.get(unit.floor) ?? []).filter((pillar) => touches(pillar.aabb, unit.box, 0.3))
  const walls = context.walls.filter((wall) => wall.floor === unit.floor && wall.role === 'wall' && !wall.exterior && touches(wall.box, unit.box, 0.2)).map((wall) => context.wallParts.get(wall.id)!)
  return [...plates, ...pillars, ...walls]
}

function addFlatRoof(context: BuildContext, unit: RoofUnit, carriers: StructurePart[]): RoofPane {
  const { builder, construction, system } = context
  const top = context.level(unit.floor) + context.ceilingOf(unit.floor)
  const [u0, v0, u1, v1] = unit.box
  const slab = builder.add({ id: `slab_top${unit.suffix}`, role: 'slab', material: construction.frame.slabs, aabb: [u0 - 0.15, v0 - 0.15, u1 + 0.15, v1 + 0.15], y0: top, y1: top + SLAB_PANEL_DEFAULTS.precastThickness }, { floor: unit.floor, cover: true, footprint: [unit.box] })
  for (const carrier of carriers.length ? carriers : (context.plates.get(unit.floor) ?? [])) builder.rest(slab, carrier, system.joints.slab)
  if (unit.suffix === '') context.topSlab = slab
  return { id: slab.id, aabb: slab.aabb, y0: slab.y0, y1: slab.y1, flat: true }
}

function addTrusses(context: BuildContext, unit: RoofUnit, carriers: StructurePart[], geometry: GableGeometry): StructurePart[] {
  const { builder, construction, system } = context
  const { box } = unit
  const { axis, length, eave, rise, eaveY } = geometry
  const count = Math.max(2, Math.ceil(length / TRUSS_PITCH) + 1)
  const trusses: StructurePart[] = []
  for (let k = 0; k < count; k++) {
    const at = (axis === 'u' ? box[0] : box[1]) + (k * length) / (count - 1)
    const aabb: Rect = axis === 'u' ? [at - 0.04, box[1] - eave * 0.5, at + 0.04, box[3] + eave * 0.5] : [box[0] - eave * 0.5, at - 0.04, box[2] + eave * 0.5, at + 0.04]
    const truss = builder.add({ id: `truss${unit.suffix}_${k}`, role: 'beam', material: construction.frame.timber, aabb, y0: eaveY, y1: eaveY + rise }, { floor: unit.floor, fill: FRAME_FILL })
    const touching = carriers.filter((carrier) => touches(aabb, carrier.aabb, 0.2) && carrier.role !== 'slab')
    const chosen = touching.length ? touching : carriers.slice().sort((a, b) => distanceBetween(aabb, a.aabb) - distanceBetween(aabb, b.aabb)).slice(0, 2)
    for (const carrier of chosen) builder.rest(truss, carrier, system.joints.truss)
    trusses.push(truss)
  }
  return trusses
}

interface GableGeometry {
  axis: 'u' | 'v'
  length: number
  eave: number
  rise: number
  eaveY: number
  /** Degrees. */
  pitch: number
}

function geometryOf(context: BuildContext, unit: RoofUnit): GableGeometry {
  const { box } = unit
  const roof = context.construction.roof
  const platesHere = context.plates.get(unit.floor) ?? []
  const width = box[2] - box[0]
  const depth = box[3] - box[1]
  const axis = roof.axis ?? (width >= depth ? 'u' : 'v')
  const span = axis === 'u' ? depth : width
  const pitch = unit.annex ? Math.min(roof.pitch || DEFAULT_PITCH, 20) : roof.pitch || DEFAULT_PITCH
  const eaveY = platesHere.length ? Math.max(...platesHere.map((plate) => plate.y1)) : context.level(unit.floor) + context.ceilingOf(unit.floor)
  return { axis, length: axis === 'u' ? width : depth, eave: roof.eave ?? DEFAULT_EAVE, rise: round2((span / 2) * Math.tan((pitch * Math.PI) / 180)), eaveY, pitch }
}

interface Frames {
  all: StructurePart[]
  sideA: StructurePart[]
  sideB: StructurePart[]
}

/** Rafters of each side at the truss positions, each resting on what is under its own side (the wall plate) and on the ridge beam, which stands on its posts (`addRidgePosts`). */
function addRafters(context: BuildContext, unit: RoofUnit, carriers: StructurePart[], geometry: GableGeometry): Frames {
  const { builder, construction, system } = context
  const { box } = unit
  const { axis, length, eave, rise, eaveY } = geometry
  const count = Math.max(2, Math.ceil(length / TRUSS_PITCH) + 1)
  const middle = axis === 'u' ? (box[1] + box[3]) / 2 : (box[0] + box[2]) / 2
  const frames: Frames = { all: [], sideA: [], sideB: [] }
  for (let k = 0; k < count; k++) {
    const at = (axis === 'u' ? box[0] : box[1]) + (k * length) / (count - 1)
    const halves: [string, Rect][] =
      axis === 'u'
        ? [['a', [at - FRAME_HALF_WIDTH, box[1] - eave * 0.5, at + FRAME_HALF_WIDTH, middle]], ['b', [at - FRAME_HALF_WIDTH, middle, at + FRAME_HALF_WIDTH, box[3] + eave * 0.5]]]
        : [['a', [box[0] - eave * 0.5, at - FRAME_HALF_WIDTH, middle, at + FRAME_HALF_WIDTH]], ['b', [middle, at - FRAME_HALF_WIDTH, box[2] + eave * 0.5, at + FRAME_HALF_WIDTH]]]
    for (const [side, aabb] of halves) {
      // the rafter is the beam laid along its slope (`slope`), never the box from the eave to the ridge round it: that box stood up to the ridge's height over the
      // whole slope, out of the tiles, and a shot or a rocket from above met it in the air before the tiles
      // (it weighs the share of the frame's timber the box round it held, `FRAME_FILL`, as the truss of the coarse detail does)
      const frame = (aabb[2] - aabb[0]) * (aabb[3] - aabb[1]) * rise * FRAME_FILL * densityOf(construction.frame.timber)
      const laid = rafterSliceOf({ aabb, unit, geometry, sign: side === 'a' ? 1 : -1 })
      const rafter = builder.add({ id: `rafter${unit.suffix}_${side}_${k}`, role: 'beam', material: construction.frame.timber, aabb, y0: laid.y0, y1: laid.y1 }, { floor: unit.floor, slope: laid.slope })
      rafter.mass = Math.max(1, Math.round(frame))
      // a pillar carries the rafter only where the rafter crosses it (one beside it, off its head, carries nothing)
      const touching = carriers.filter((carrier) => touches(aabb, carrier.aabb, carrier.role === 'column' ? 0 : 0.2) && carrier.role !== 'slab')
      const chosen = touching.length ? touching : carriers.slice().sort((x, y) => distanceBetween(aabb, x.aabb) - distanceBetween(aabb, y.aabb)).slice(0, 2)
      // under a ridge the rafter needs its foot (what carries it on the eave wall line) as much as its head: losing either brings it down instead of
      // hanging from the other. A wall or pillar further in is an extra support; a carrier that only stands nearest (none touches) is not a foot
      const outer = axis === 'u' ? (side === 'a' ? box[1] : box[3]) : side === 'a' ? box[0] : box[2]
      const across = axis === 'u' ? 1 : 0
      const isFoot = (carrier: StructurePart): boolean => !unit.annex && touching.length > 0 && carrier.aabb[across]! <= outer + FOOT_REACH && carrier.aabb[across + 2]! >= outer - FOOT_REACH
      for (const carrier of chosen) builder.rest(rafter, carrier, system.joints.truss, isFoot(carrier) ? 'foot' : undefined)
      frames.all.push(rafter)
      if (side === 'a') frames.sideA.push(rafter)
      else frames.sideB.push(rafter)
    }
  }
  if (!unit.annex) {
    const ridgeBox: Rect = axis === 'u' ? [box[0] - eave, middle - 0.05, box[2] + eave, middle + 0.05] : [middle - 0.05, box[1] - eave, middle + 0.05, box[3] + eave]
    const ridge = builder.add({ id: `ridge${unit.suffix}`, role: 'beam', material: construction.frame.timber, aabb: ridgeBox, y0: eaveY + rise - 0.12, y1: eaveY + rise }, { floor: unit.floor })
    for (const rafter of frames.all) builder.rest(rafter, ridge, system.joints.truss, 'head')
    const from = axis === 'u' ? box[0] : box[1]
    context.ridge = { part: ridge, axis, middle, floor: unit.floor, stations: Array.from({ length: count }, (_, k) => from + (k * length) / (count - 1)) }
  }
  context.roof.trusses += count
  return frames
}

function panesOf(unit: RoofUnit, geometry: GableGeometry): Rect[] {
  const [u0, v0, u1, v1] = unit.box
  const { eave, axis } = geometry
  if (unit.annex) return [[u0 - eave, v0 - eave, u1 + eave, v1 + eave]]
  const midV = (v0 + v1) / 2
  const midU = (u0 + u1) / 2
  return axis === 'u'
    ? [[u0 - eave, v0 - eave, u1 + eave, midV], [u0 - eave, midV, u1 + eave, v1 + eave]]
    : [[u0 - eave, v0 - eave, midU, v1 + eave], [midU, v0 - eave, u1 + eave, v1 + eave]]
}

/** A pane cut into bays between consecutive trusses (the eave overhang goes with the end bays), so a blast breaks only the bays it reaches. */
function baysOf(pane: Rect, unit: RoofUnit, geometry: GableGeometry): Rect[] {
  const { axis, length } = geometry
  const count = Math.max(2, Math.ceil(length / TRUSS_PITCH) + 1)
  const start = axis === 'u' ? unit.box[0] : unit.box[1]
  const lo = axis === 'u' ? pane[0] : pane[1]
  const hi = axis === 'u' ? pane[2] : pane[3]
  const bays: Rect[] = []
  for (let k = 0; k < count - 1; k++) {
    const a = k === 0 ? lo : start + (k * length) / (count - 1)
    const b = k === count - 2 ? hi : start + ((k + 1) * length) / (count - 1)
    bays.push(axis === 'u' ? [a, pane[1], b, pane[3]] : [pane[0], a, pane[2], b])
  }
  return bays
}

/**
 * A bay cut into the patches of tiles a blast breaks one by one: rows up the slope, each across the whole bay so it rests on the trusses at both its ends (the
 * battens under it span from one to the other). A charge on the roof breaks the tiles within its reach, never the whole strip from the eave to the ridge.
 */
function patchesOf(bay: Rect, axis: 'u' | 'v'): Rect[] {
  const [u0, v0, u1, v1] = bay
  // up the slope is across the ridge
  const [s0, s1] = axis === 'u' ? [v0, v1] : [u0, u1]
  const rows = Math.max(1, Math.ceil((s1 - s0) / ROOF_PATCH - 1e-9))
  const patches: Rect[] = []
  for (let row = 0; row < rows; row++) {
    const a = s0 + ((s1 - s0) * row) / rows, b = s0 + ((s1 - s0) * (row + 1)) / rows
    patches.push(axis === 'u' ? [u0, a, u1, b] : [a, v0, b, v1])
  }
  return patches
}

interface Slice {
  y0: number
  y1: number
  mass: number
  slope: NonNullable<StructurePart['slope']>
}

/**
 * The covering of one patch as it is laid: a slab `thickness` thick on its own row of the slope (from the height of the slope at its lower edge to the height at
 * its upper edge, plus the slab), weighing its area along the slope times the covering's weight. Without a known covering, `null` (the patch stays a box).
 */
function sliceOf(patch: Rect, unit: RoofUnit, geometry: GableGeometry, sign: 1 | -1, laid: RoofCoveringDef | undefined): Slice | null {
  if (!laid) return null
  const { axis, eaveY, pitch } = geometry
  const rises: 'u' | 'v' = axis === 'u' ? 'v' : 'u'
  const [lo, hi] = rises === 'v' ? [patch[1], patch[3]] : [patch[0], patch[2]]
  const [wallLo, wallHi] = rises === 'v' ? [unit.box[1], unit.box[3]] : [unit.box[0], unit.box[2]]
  const radians = (pitch * Math.PI) / 180
  const tan = Math.tan(radians), cos = Math.cos(radians)
  // the slope passes the eave's height over the wall it rises from (the overhang hangs below it)
  const lowEdge = sign === 1 ? lo - wallLo : wallHi - hi
  const y0 = eaveY + lowEdge * tan
  const planArea = (patch[2] - patch[0]) * (patch[3] - patch[1])
  return { y0, y1: y0 + (hi - lo) * tan + laid.thickness / cos, mass: Math.max(1, Math.round((planArea / cos) * laid.weight)), slope: { axis: rises, sign, pitch } }
}

type RafterSliceParams = { readonly aabb: Rect; readonly unit: RoofUnit; readonly geometry: GableGeometry; readonly sign: 1 | -1 }

/**
 * A rafter as it is laid: a beam `RAFTER_DEPTH` deep whose top is the slope (the line the patches of the covering lie on, `sliceOf`), from the foot of its
 * overhang up to the ridge.
 */
function rafterSliceOf({ aabb, unit, geometry, sign }: RafterSliceParams): Omit<Slice, 'mass'> {
  const { axis, eaveY, pitch } = geometry
  const rises: 'u' | 'v' = axis === 'u' ? 'v' : 'u'
  const [lo, hi] = rises === 'v' ? [aabb[1], aabb[3]] : [aabb[0], aabb[2]]
  const [wallLo, wallHi] = rises === 'v' ? [unit.box[1], unit.box[3]] : [unit.box[0], unit.box[2]]
  const radians = (pitch * Math.PI) / 180
  const tan = Math.tan(radians), cos = Math.cos(radians)
  const lowEdge = sign === 1 ? lo - wallLo : wallHi - hi
  // the beam hangs its depth under the slope, measured square to it
  const y0 = eaveY + lowEdge * tan - RAFTER_DEPTH / cos
  return { y0, y1: y0 + (hi - lo) * tan + RAFTER_DEPTH / cos, slope: { axis: rises, sign, pitch } }
}

function coarseFrames(context: BuildContext, unit: RoofUnit, carriers: StructurePart[], geometry: GableGeometry): Frames {
  const trusses = addTrusses(context, unit, carriers, geometry)
  context.roof.trusses += trusses.length
  return { all: trusses, sideA: trusses, sideB: trusses }
}

function addGableRoof(context: BuildContext, unit: RoofUnit, carriers: StructurePart[], covering: JointKind): RoofPane[] {
  const { builder, construction } = context
  const geometry = geometryOf(context, unit)
  const frames: Frames = context.rafterRoof ? addRafters(context, unit, carriers, geometry) : coarseFrames(context, unit, carriers, geometry)
  const panes: RoofPane[] = []
  const options = { floor: unit.floor, fill: construction.roof.covering === 'colonial' ? 0.12 : 0.05, ...(construction.roof.pitch === undefined ? {} : { pitch: construction.roof.pitch }) }
  const laid = ROOF_COVERINGS.get(construction.roof.covering)
  panesOf(unit, geometry).forEach((paneBox, k) => {
    const name = unit.annex ? 'annex' : k === 0 ? 'a' : 'b'
    const carried = unit.annex || !context.rafterRoof ? frames.all : k === 0 ? frames.sideA : frames.sideB
    const bays = unit.annex || !context.roofBays ? [paneBox] : baysOf(paneBox, unit, geometry)
    bays.forEach((bayBox, bay) => {
      const id = bays.length === 1 ? `roof${unit.suffix}_${name}` : `roof${unit.suffix}_${name}_${bay}`
      const patches = bays.length === 1 ? [bayBox] : patchesOf(bayBox, geometry.axis)
      patches.forEach((aabb, k) => {
        const slice = patches.length === 1 ? null : sliceOf(aabb, unit, geometry, name === 'a' ? 1 : -1, laid)
        const pane = slice
          ? builder.add({ id: `${id}_${k}`, role: 'roof', material: construction.roof.material, aabb, y0: slice.y0, y1: slice.y1 }, { ...options, slope: slice.slope })
          : builder.add({ id: patches.length === 1 ? id : `${id}_${k}`, role: 'roof', material: construction.roof.material, aabb, y0: geometry.eaveY, y1: geometry.eaveY + geometry.rise + 0.05 }, options)
        if (slice) pane.mass = slice.mass
        const under = bays.length === 1 ? carried : carried.filter((frame) => touches(aabb, frame.aabb, 0.05))
        for (const frame of under) builder.rest(pane, frame, covering)
        panes.push({ id: pane.id, aabb: pane.aabb, y0: pane.y0, y1: pane.y1 })
      })
    })
  })
  if (!unit.annex) {
    const roof = context.roof
    roof.axis = geometry.axis
    roof.ridge = round2(geometry.eaveY + geometry.rise)
    roof.eave = geometry.eave
    roof.y0 = round2(geometry.eaveY)
    roof.aabb = [unit.box[0] - geometry.eave, unit.box[1] - geometry.eave, unit.box[2] + geometry.eave, unit.box[3] + geometry.eave].map(round2) as Rect
  }
  return panes
}

/** Roof of a timber house: ceiling joists every 0.6 m tie the trusses and carry the attic floor. */
function addCeilingJoists(context: BuildContext): void {
  const { builder, construction } = context
  const bearing = context.roof.bearingFloor
  const rects = context.rectsOf(bearing, CLOSED_ONLY)
  const box = unionOf(rects.length ? rects : [context.topBox])
  const carriers = [...(context.plates.get(bearing) ?? []), ...context.walls.filter((w) => w.floor === bearing && w.role === 'wall' && !w.exterior).map((w) => context.wallParts.get(w.id)!)]
  const length = box[2] - box[0]
  const depth = box[3] - box[1]
  const alongU = length >= depth
  const span = alongU ? length : depth
  const count = Math.max(2, Math.round(span / 0.6) + 1)
  const beamTops = carriers.filter((carrier) => carrier.role === 'beam').map((carrier) => carrier.y0)
  const y0 = carriers.length ? Math.max(...beamTops, context.level(bearing) + 1) : context.topOf(bearing)
  const joists: StructurePart[] = []
  for (let k = 0; k < count; k++) {
    const at = (alongU ? box[0] : box[1]) + 0.05 + (k * (span - 0.1)) / (count - 1)
    const aabb: Rect = alongU ? [at - 0.025, box[1], at + 0.025, box[3]] : [box[0], at - 0.025, box[2], at + 0.025]
    const joist = builder.add({ id: `ceiling_joist_${k}`, role: 'beam', material: construction.frame.timber, aabb, y0: y0 - 0.02, y1: y0 + context.system.plateThickness - 0.02 }, { floor: bearing, spacing: 0.6 })
    const beams = carriers.filter((carrier) => carrier.role === 'beam' && touches(aabb, carrier.aabb, 0.2))
    for (const carrier of beams.length ? beams : carriers.slice(0, 2)) builder.rest(joist, carrier, 'nail')
    joists.push(joist)
  }
  context.ceilingJoists = joists
}

/**
 * The posts that carry the ridge (pontaletes), one at each truss position that has something under it: the ceiling slab or joists, or the gable walls and the
 * walls and pillars that cross the middle. A roof with none of these (a room on a terrace, its walls closing only) has its two gable posts on the floor of
 * its storey. After the water tank, which may cast the ceiling slab.
 */
export function addRidgePosts(context: BuildContext): void {
  const { builder, construction, system, ridge } = context
  if (!ridge) return
  const { part, axis, middle, floor, stations } = ridge
  const bases = [
    ...[builder.find('slab_ceiling'), ...(context.ceilingJoists ?? [])].filter((base): base is StructurePart => base !== undefined),
    ...(context.plates.get(floor) ?? []), ...(context.pillars.get(floor) ?? []),
    ...context.walls.filter((wall) => wall.floor === floor && wall.role === 'wall').map((wall) => context.wallParts.get(wall.id)!),
  ]
  const half = RIDGE_POST_SIDE / 2
  // the range of a base along the ridge, only for the bases that reach under its line
  const [along, across] = axis === 'u' ? [0, 1] : [1, 0]
  const underRidge = bases.filter((base) => base.y1 < part.y0 && base.aabb[across]! <= middle + half && base.aabb[across + 2]! >= middle - half)
  // the post stands at its truss position, or moved along the ridge onto the nearest joist
  const stand = (station: number, k: number, candidates: readonly StructurePart[]): boolean => {
    const reach = candidates.map((base) => ({ base, at: Math.min(base.aabb[along + 2]!, Math.max(base.aabb[along]!, station)) })).filter((c) => Math.abs(c.at - station) <= RIDGE_POST_SHIFT)
    if (!reach.length) return false
    const nearest = Math.min(...reach.map((c) => Math.abs(c.at - station)))
    const { base, at } = reach.filter((c) => Math.abs(c.at - station) <= nearest + 0.005).reduce((highest, other) => (other.base.y1 > highest.base.y1 ? other : highest))
    const [u, v] = axis === 'u' ? [at, middle] : [middle, at]
    const aabb: Rect = [u - half, v - half, u + half, v + half]
    const post = builder.add({ id: `ridge_post_${k}`, role: 'column', material: construction.frame.timber, aabb, y0: base.y1, y1: part.y0 }, { floor })
    builder.rest(post, base, system.joints.truss)
    builder.rest(part, post, system.joints.truss)
    return true
  }
  const posts = stations.filter((station, k) => stand(station, k, underRidge)).length
  const storey = builder.find(`slab_${floor}`)
  if (!posts && storey) for (const k of [0, stations.length - 1]) stand(stations[k]!, k, [storey])
}

/** The roof over the top storey: a flat slab or trusses and two panes, and the ceiling joists of a timber house. */
export function addRoof(context: BuildContext): void {
  const { construction } = context
  const covering = ROOF_COVERINGS.get(construction.roof.covering)
  const bearing = construction.roof.bearingFloor ?? context.floorCount - 1
  const open = context.rectsOf(context.floorCount - 1, OPEN_ROOM_TYPES)
  const topRects = context.rectsOf(context.floorCount - 1, CLOSED_ONLY)
  const body = unionOf(open.length ? open : topRects)
  context.topBox = context.floorCount - 1 === bearing ? body : unionOf(context.rectsOf(bearing, OPEN_ROOM_TYPES))
  context.roof = { shape: construction.roof.shape, covering: construction.roof.covering, material: construction.roof.material, pitch: construction.roof.pitch || 0, bearingFloor: bearing, panes: [], trusses: 0 }
  for (const unit of roofUnits(context, bearing)) {
    const carriers = roofCarriers(context, unit)
    if (construction.roof.shape === 'slab') context.roof.panes.push(addFlatRoof(context, unit, carriers))
    else context.roof.panes.push(...addGableRoof(context, unit, carriers, covering?.joint ?? 'nail'))
  }
  if (context.isTimber && construction.roof.shape !== 'slab') addCeilingJoists(context)
}
