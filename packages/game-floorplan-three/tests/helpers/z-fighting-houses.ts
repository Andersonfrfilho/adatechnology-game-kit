import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { engine } from '@adatechnology/game-floorplan'
import type { WindowFrame } from '@adatechnology/game-floorplan'
import { register as registerCommercial } from '@adatechnology/game-floorplan-commercial'
import { postApocalypticStates, register as registerPostApocalyptic } from '@adatechnology/game-floorplan-post-apocalyptic'
import { register as registerResidential } from '@adatechnology/game-floorplan-residential'
import { register as registerRural } from '@adatechnology/game-floorplan-rural'
import { register as registerStructure } from '@adatechnology/game-floorplan-structure'
import { GAME_DEPTH_PRECISION, coincidentFacesOf } from '@adatechnology/game-shapes-three'
import type { CoincidentFaceHit } from '@adatechnology/game-shapes-three'

import { THREE, houseOf } from './houses'
import { physicsOption } from '../setup-physics'
import type { HousePlan } from '../../src'

registerResidential(engine, { region: 'br' })
registerCommercial(engine, { region: 'br' })
registerStructure(engine)
registerRural(engine)
registerPostApocalyptic(engine)

/** The seeds the plan tests (all-plans.test.ts) use. */
export const ZFIGHT_SEEDS = [1, 2, 3] as const
export const ZFIGHT_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const
void postApocalypticStates

interface TemplateInfo { readonly id: string; readonly floorRange: readonly [number, number] | null }

/** Every template the engine lists (towers are 20 to 60 storeys of frame: their own package checks them at height, as the plan tests do). */
export function houseTemplates(): string[] {
  return (engine.listTemplates() as unknown as readonly TemplateInfo[]).filter((t) => (t.floorRange?.[0] ?? 1) < 10).map((t) => t.id)
}

/** The templates of a comma-separated list (every house template when empty). */
export function selectedTemplates(list: string | undefined): string[] {
  const asked = (list ?? '').split(',').map((id) => id.trim()).filter(Boolean)
  return asked.length ? asked : houseTemplates()
}

type StagedHouse = ReturnType<typeof houseOf>['house'] & { setConstructionLevel?(level: number, options?: { waterLayer?: boolean; roofLayer?: boolean; lotLayer?: boolean }): number }

export interface HouseConflict {
  readonly template: string
  readonly seed: number
  readonly level: number
  readonly hit: CoincidentFaceHit
}

/** Stable name of a part for the ledger: ids and indices dropped, so `wall_12` and `wall_3` are one kind of part. */
export const kindOf = (label: string): string => label.replace(/\d+(\.\d+)?/g, '#')

export const pairKey = (hit: CoincidentFaceHit): string => {
  const [a, b] = [kindOf(hit.labelA), kindOf(hit.labelB)].sort()
  return `${a} × ${b} (${hit.kind})`
}

/** One line of the report: where the two faces are and how far apart. */
export function describeConflict({ template, seed, level, hit }: HouseConflict): string {
  const gap = hit.separation === undefined ? '' : ` ${(hit.separation * 1000).toFixed(2)} mm apart`
  return `${template} #${seed} level ${level}: ${hit.labelA} × ${hit.labelB} (${hit.kind ?? 'coplanar'}${gap}) at (${hit.point.map((v) => v.toFixed(2)).join(', ')}), ${(hit.area * 1e4).toFixed(1)} cm²`
}

/** Every drawn mesh of one house at one level (structure, roof, gutters, installations, interactables, terrain, spoil heaps), through the near-coplanar detector. */
export function conflictsAt(house: StagedHouse, level: number, cap: number): CoincidentFaceHit[] {
  house.setConstructionLevel?.(level, { roofLayer: true, lotLayer: true, waterLayer: true })
  return coincidentFacesOf(house.group as never, { depth: GAME_DEPTH_PRECISION, maxHits: 50_000, maxPerPair: cap })
}

/** Builds one plan with the construction stages and walks the levels. A template that cannot be built staged returns the reason. */
export function houseConflicts(
  template: string,
  seed: number,
  cap: number,
  variant: { readonly windowFrame?: WindowFrame; readonly levels?: readonly number[] } = {},
): { conflicts: HouseConflict[]; skipped?: string } {
  const plan = engine.generate(template, { seed, state: 'normal' }) as unknown as HousePlan
  let house: StagedHouse
  try {
    const frame = variant.windowFrame ? { windowFrame: variant.windowFrame } : {}
    house = houseOf(plan, {}, { quality: 'game', constructionStages: true, constructionLevel: 8, ...frame }).house as StagedHouse
  } catch (error) {
    return { conflicts: [], skipped: String((error as Error).message).slice(0, 120) }
  }
  if (!house.setConstructionLevel) return { conflicts: [], skipped: 'no construction stages' }
  const conflicts = (variant.levels ?? ZFIGHT_LEVELS).flatMap((level) => conflictsAt(house, level, cap).map((hit) => ({ template, seed, level, hit })))
  return { conflicts }
}

/**
 * The house finished (level 8, no stages) with a floor slab opened by blows from under it, as a blast or a pick does: the breach view cuts the slab's
 * shell and lays its blocks bare round the hole. Its conflicts, the same way as `conflictsAt` (CLAUDE.md §13 for what the cut adds).
 */
export function holedSlabConflicts(template: string, seed: number, cap: number): { conflicts: HouseConflict[]; skipped?: string } {
  const plan = engine.generate(template, { seed, state: 'normal' }) as unknown as HousePlan
  const world = createDestruction({ seed: 5 })
  const scene = new THREE.Scene()
  const renderer = createDestructionRenderer(THREE, { physics: physicsOption(), scene, world })
  const { house } = houseOf(plan, { destruction: world, destructionRenderer: renderer }, { quality: 'game' })
  scene.add(house.group)
  house.destruction.activate()
  const slab = house.structure.parts.find((p) => p.role === 'slab' && p.floor > 0 && house.structure.meshesOf(p.id).some((it) => it.mesh))
  if (!slab || !house.destruction.id) return { conflicts: [], skipped: 'no floor slab drawn as a piece' }
  house.group.updateMatrixWorld(true)
  const at = house.group.localToWorld(new THREE.Vector3(slab.aabb[0] + (slab.aabb[2] - slab.aabb[0]) * 0.3, slab.y0, slab.aabb[1] + (slab.aabb[3] - slab.aabb[1]) * 0.4))
  for (let k = 0; k < 8 && !world.part(house.destruction.id, slab.id)?.opening; k++) {
    world.hitPart(house.destruction.id, slab.id, { type: 'blunt', point: [at.x, at.y, at.z], direction: [0, 1, 0], energy: 2e4, radius: 0.3, source: 'test' })
  }
  for (let t = 0; t < 1; t += 0.1) world.update(0.1)
  house.destruction.breach.flush(Infinity)
  if (!house.destruction.breach.has(slab.id)) return { conflicts: [], skipped: `the slab ${slab.id} was not cut` }
  // what the cut draws: the slab's shells and its blocks and lumps laid bare (the rest of a house bound to a world is not this sweep's)
  const cut = (label: string): boolean => label.includes('breach-shell') || label.includes(`breach:${slab.id}`)
  const hits = coincidentFacesOf(house.group as never, { depth: GAME_DEPTH_PRECISION, maxHits: 50_000, maxPerPair: cap }).filter((hit) => cut(hit.labelA) || cut(hit.labelB))
  return { conflicts: hits.map((hit) => ({ template, seed, level: 8, hit })) }
}

/** Above every footing, sandbag and path of a lot: what is higher and on the lot is its wall and what stands on it. */
const LOT_TOP_FROM = 1.6

/**
 * The top of the lot's wall of a post-apocalyptic house: barbed wire and concertina, cut where an outbuilding of the house meets the wall and closed
 * with a post. Only the lot's conflicts up there (the rest of what a state adds to a house is not this sweep's). `cut` says the plan has such a stretch.
 */
export function lotTopConflicts(template: string, seed: number, state: (typeof postApocalypticStates)[number], cap: number): { conflicts: HouseConflict[]; cut: boolean } {
  const plan = engine.generate(template, { seed, state }) as unknown as HousePlan & {
    lot?: { perimeter: { u0: number; v0: number; u1: number; v1: number; top: string }[] }
    outbuildings?: { aabb: [number, number, number, number] }[]
  }
  const cut = (plan.lot?.perimeter ?? []).some((piece) => piece.top === 'barbed_wire' && piece.u0 === piece.u1
    && (plan.outbuildings ?? []).some(({ aabb }) => piece.u0 >= aabb[0] - 0.3 && piece.u0 <= aabb[2] + 0.3))
  const house = houseOf(plan, {}, { quality: 'game' }).house as StagedHouse
  const onLot = (hit: CoincidentFaceHit): boolean => hit.point[1] > LOT_TOP_FROM && (hit.labelA.startsWith('lot/') || hit.labelB.startsWith('lot/'))
  return { cut, conflicts: conflictsAt(house, 8, cap).filter(onLot).map((hit) => ({ template, seed, level: 8, hit })) }
}

export { THREE }
