// The one assembly of a household object (CLAUDE.md §17): type of the catalogue → drawing, destruction pieces, materials, real mass, joints, cage or bricks, clips,
// water. Every room that shows a household object (the furniture room, the house complete, the showroom) takes it from here.
import type { DestructibleSpec, ModuleItemFluid } from '@adatechnology/game-contracts'
import { castWithMember } from '@adatechnology/game-interactables'
import type { ObjectSpec } from '@adatechnology/game-interactables'

import { createHousehold } from '../create'
import type { Household, HouseholdApi, HouseholdItem } from '../types'
import { buildAnimations } from './animations'
import type { AssembledClip } from './animations'
import { clusterStatics, layInStretches } from './cluster'
import type { CastWith } from './cluster'
import { createDrawRecorder, NOOP_API } from './draw-recorder'
import { revealersOf } from './enclosed'
import { boxGap } from './geometry'
import type { Box6, RecordedPrimitive } from './geometry'
import { fluidOf } from './fluid'
import { jointsOf } from './joints'
import type { AssembledJoint } from './joints'
import { partsOf } from './parts'
import type { AssembledPart } from './parts'
import { bodyPiecesOf, createIds, moverPiecesOf, partIdsOf } from './pieces'
import type { BodyPiece, MoverPiece } from './pieces'
import { markSlotSupports, slotSupportsOf } from './supports'
import type { SlotSupports } from './supports'

/** The seed every room draws a household object with, so the furniture room and the house complete show the same object. */
const ASSEMBLY_SEED = 1

export type AssembledDestructible = Omit<DestructibleSpec, 'parts' | 'joints'> & { name: string; parts: AssembledPart[]; joints: AssembledJoint[]; tags: string[] }

/** One household type assembled: what the rooms build the object from. */
export interface HouseholdAssembly {
  type: string
  spec: ObjectSpec
  /** The pieces of the static body (drawn as one `part` group each by `draw`). */
  pieces: BodyPiece[]
  /** The movable parts (doors, drawers, lids, knobs), each a piece of its own. */
  movers: MoverPiece[]
  /** The assembly's id of each part of the spec. */
  partIds: Map<string, string>
  destructible: AssembledDestructible
  /** Clips that open and close the doors, turn the knobs. */
  animations: AssembledClip[]
  /** The water a fixture holds (sinks, toilet), or none. */
  fluid: ModuleItemFluid | undefined
  /** The static primitives the pieces were planned on (a member laid in stretches). */
  statics: RecordedPrimitive[]
  /** What each slot of the containers rests on (also written in the slots of `spec` and of every spec `draw` gives, `SlotSpec.on`). */
  slotSupports: SlotSupports
}

interface AssembleParams {
  household: Household
  type: string
  castWith?: CastWith
}

/** How close (m) a piece must be to a water's box to bound it: the water lies on the floor or against the wall. */
const WATER_TOUCH = 0.025

const volumeOf = (box: Box6): number => (box[3] - box[0]) * (box[4] - box[1]) * (box[5] - box[2])
const overlapOf = (a: Box6, b: Box6, k: 0 | 2): number => Math.max(0, Math.min(a[k + 3], b[k + 3]) - Math.max(a[k], b[k]))

/**
 * Water is no solid and no piece: each drawn water goes in the piece that holds it, drawn in that piece's group so it is lost with it (CLAUDE.md §12). The vessel is the
 * smallest piece whose box holds the water (a bowl), else the piece it lies on (the floor of a shaft). The water drains when that piece or any piece bounding it (the walls of
 * a trough, the blocks of a curb) is lost.
 */
function attachLiquid(pieces: readonly BodyPiece[], statics: readonly RecordedPrimitive[]): void {
  statics.forEach((water, i) => {
    if (water.key !== 'water') return
    const w: Box6 = water.aabb
    const holds = pieces.filter((p) => p.box[0] <= w[0] + 1e-3 && p.box[1] <= w[1] + 1e-3 && p.box[2] <= w[2] + 1e-3 && p.box[3] >= w[3] - 1e-3 && p.box[4] >= w[4] - 1e-3 && p.box[5] >= w[5] - 1e-3)
    const under = pieces.filter((p) => p.box[4] <= w[1] + WATER_TOUCH && overlapOf(p.box, w, 0) * overlapOf(p.box, w, 2) > 0)
    const vessel = holds.sort((a, b) => volumeOf(a.box) - volumeOf(b.box))[0] ?? under.sort((a, b) => overlapOf(b.box, w, 0) * overlapOf(b.box, w, 2) - overlapOf(a.box, w, 0) * overlapOf(a.box, w, 2))[0]
    if (!vessel) return
    ;(vessel.liquid ??= []).push(i)
    // what stands in the water (a pedestal) holds none of it; what bounds it (the floor, the walls, the blocks of a curb) does
    const standsIn = (p: BodyPiece): boolean => p.box[0] > w[0] && p.box[3] < w[3] && p.box[2] > w[2] && p.box[5] < w[5]
    const walls = pieces.filter((p) => p.material === vessel.material && boxGap(p.box, w) <= WATER_TOUCH && !standsIn(p)).map((p) => p.id)
    vessel.liquidDrainParts = [...new Set([vessel.id, ...(vessel.liquidDrainParts ?? []), ...walls])]
  })
}

/** Assembles one household type: the drawing is measured, never drawn. */
export function assembleHouseholdType({ household, type, castWith = castWithMember }: AssembleParams): HouseholdAssembly {
  const recorder = createDrawRecorder(NOOP_API)
  const spec = household.build(type, { seed: ASSEMBLY_SEED }, recorder.api)
  const def = household.types.find((t) => t.id === type)
  // what the type fixes where it is laid standing on the floor (a pole, a mast) is set in the ground: the pieces at its foot are anchored, the rest stands on them
  const planted = def?.fixed === true && def.y <= 0
  // what the type fixes on the wall, above the floor (a split air conditioner, a wall cabinet): the pieces flush with its back are screwed to the wall, the rest hangs from them
  const mounted = def?.fixed === true && def.y > 0
  if (planted) layInStretches(recorder.statics)
  const clusters = clusterStatics({ type, statics: recorder.statics, castWith, ...(spec.destruction?.units ? { unit: spec.destruction.units.size } : {}) })
  const unique = createIds()
  const partIds = partIdsOf(spec, unique)
  const pieces = bodyPiecesOf({ type, spec, clusters, statics: recorder.statics, unique })
  const byId = new Map(pieces.map((piece) => [piece.id, piece]))
  for (const [id, revealedBy] of revealersOf({ pieces, statics: recorder.statics })) {
    const piece = byId.get(id)
    if (piece) piece.revealedBy = revealedBy
  }
  attachLiquid(pieces, recorder.statics)
  const movers = moverPiecesOf({ spec, recorded: recorder.movers, partIds })
  const parts = partsOf({ type, spec, pieces, all: [...pieces, ...movers], massKg: def?.massKg, hold: planted ? 'ground' : mounted ? 'wall' : 'none' })
  const joints = jointsOf({ spec, pieces, movers, statics: recorder.statics })
  const destructible: AssembledDestructible = { name: type, parts, joints, tags: ['furniture', type], ...(planted || mounted ? { fixed: true } : {}) }
  const animations = buildAnimations({ spec, ids: partIds, present: new Set(movers.map((m) => m.source.id)) })
  const basinPiece = (pieces.find((p) => p.material === 'ceramic') ?? pieces[0])?.id
  const fluid = fluidOf({ type, basin: spec.basins?.[0], parts, basinPiece })
  const slotSupports = slotSupportsOf({ spec, pieces, statics: recorder.statics, partIds })
  markSlotSupports(spec, slotSupports)
  return { type, spec, pieces, movers, partIds, destructible, animations, fluid, statics: recorder.statics, slotSupports }
}

/**
 * Draws an assembled object through `api` (the host's mesh api): the movable parts as the builder draws them, the static body as one `part` group per piece of the
 * assembly, so the drawing and the destruction share the same pieces. Returns the spec the builder gave, its slots marked with what they rest on (`SlotSpec.on`).
 */
export function drawHouseholdAssembly(params: { household: Household; assembly: HouseholdAssembly; api: HouseholdApi }): ObjectSpec {
  const { household, assembly, api } = params
  const recorder = createDrawRecorder(api)
  const item: HouseholdItem = { seed: ASSEMBLY_SEED }
  const spec = household.build(assembly.type, item, recorder.api)
  recorder.flush(assembly.pieces, assembly.statics)
  markSlotSupports(spec, assembly.slotSupports)
  return spec
}

export type HouseholdLocale = 'en' | 'pt-BR'

export interface HouseholdAssemblies {
  /** The household of the locale (names, strings), made once. */
  household(locale: HouseholdLocale): Household
  /** The assembly of a type in the locale, made once. */
  assemble(locale: HouseholdLocale, type: string): HouseholdAssembly
  /** Draws the type through `api` as it was assembled (see `drawHouseholdAssembly`). */
  draw(locale: HouseholdLocale, type: string, api: HouseholdApi): ObjectSpec
}

/** The region each locale's household is drawn for (sockets, plugs, labels). */
const REGION_OF: Readonly<Record<HouseholdLocale, string>> = { en: 'us', 'pt-BR': 'br' }

/** The assemblies of the whole catalogue, by locale, each made once: what a room holds to show household objects. */
export function createHouseholdAssemblies(options: { castWith?: CastWith } = {}): HouseholdAssemblies {
  const households: Partial<Record<HouseholdLocale, Household>> = {}
  const assemblies = new Map<string, HouseholdAssembly>()
  const household = (locale: HouseholdLocale): Household => (households[locale] ??= createHousehold({ locale, region: REGION_OF[locale] }))
  const assemble = (locale: HouseholdLocale, type: string): HouseholdAssembly => {
    const key = `${locale}:${type}`
    let assembly = assemblies.get(key)
    if (!assembly) assemblies.set(key, (assembly = assembleHouseholdType({ household: household(locale), type, ...(options.castWith ? { castWith: options.castWith } : {}) })))
    return assembly
  }
  return {
    household,
    assemble,
    draw: (locale, type, api) => drawHouseholdAssembly({ household: household(locale), assembly: assemble(locale, type), api }),
  }
}
