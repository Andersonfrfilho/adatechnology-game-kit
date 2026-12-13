import type * as THREE_NS from 'three'
import type { FloorplanResult } from '@adatechnology/game-floorplan'
import type { GroundExcavation, GroundZone, HostSolid } from '@adatechnology/game-contracts'

import { CONSTRUCTION_LEVEL_MAX, clampConstructionLevel, constructionLevelInfo } from '../construction-stages/apply-level.js'
import type { ConstructionLevelInfo } from '../construction-stages/apply-level.js'

/** One stage of the works around the houses (a street's trenches, its layers, its poles), named by locale like the house's own stages. */
export interface AreaSiteStage {
  readonly title: Readonly<Record<string, string>>
  readonly description: Readonly<Record<string, string>>
}

export interface AreaSiteHouse {
  readonly group: THREE_NS.Object3D
  readonly plan: FloorplanResult
  readonly width: number
  readonly depth: number
  /** The house's tank (`House.water`): a dry tap is drawing it empty. */
  readonly water?: { readonly capacity: number; readonly points: Readonly<Record<string, unknown>>; level(): number; consume(point: string, liters: number): number; fill(liters: number): number }
}

/** What the site adds to the ground at a level: zones over the houses' own lot ground, trenches and pits open. */
export interface AreaSiteGround {
  readonly zones: readonly GroundZone[]
  readonly excavations: readonly GroundExcavation[]
}

/**
 * The works around the houses the area lays (the street of the lot with its networks), staged with the house's own construction levels in one sequence: `before` come first (the street's
 * works), then the house's nine levels, then `after` (the house's connections). The module shows the house at `level - before.length` and tells the site the whole level.
 */
export interface AreaSite {
  readonly before: readonly AreaSiteStage[]
  readonly after: readonly AreaSiteStage[]
  /** The houses were laid (their groups are placed in the scene): draws the site around them. */
  build(params: { readonly THREE: unknown; readonly scene: THREE_NS.Object3D; readonly houses: readonly AreaSiteHouse[]; readonly locale: string; /** The night layer is on: the street's lamps are lit. */ readonly isNight?: boolean; /** The host's light budget (`LightBudget` of game-render-three): the street's lamps take their lights from it. */ readonly lights?: unknown }): void
  /** Shows the site as it stands at this level of the whole sequence. */
  setLevel(level: number): void
  ground(level: number): AreaSiteGround
  update?(dt: number, focus: { readonly x: number; readonly z: number }): void
  /** Advances what the site moves with the physics: the module calls it in the world's fixed step. */
  step?(dt: number): void
  /** Whether a walking body of `radius` at (x, z) stands in something the site has drawn: the module adds it to what stops the player. */
  collide?(x: number, z: number, radius: number): boolean
  /** The fixed boxes of the same obstacles, the bodies of the module's blocker. */
  solids?(): readonly HostSolid[]
  clear(): void
}

export const siteLevelMax = (site: AreaSite | undefined): number => CONSTRUCTION_LEVEL_MAX + (site ? site.before.length + site.after.length : 0)

export const clampSiteLevel = (site: AreaSite | undefined, level: number): number => (site ? (Number.isFinite(level) ? Math.max(0, Math.min(siteLevelMax(site), Math.round(level))) : siteLevelMax(site)) : clampConstructionLevel(level))

/** The level of the house's own construction at a level of the whole sequence: 0 while the street is still being worked (the house is not on the lot yet), 8 once it stands. */
export const houseLevelAt = (site: AreaSite | undefined, level: number): number => Math.max(0, Math.min(CONSTRUCTION_LEVEL_MAX, level - (site?.before.length ?? 0)))

export const isHouseOnLot = (site: AreaSite | undefined, level: number): boolean => level >= (site?.before.length ?? 0)

/** Title and description of a level of the whole sequence, numbered along it. */
export function levelInfoOf({ site, level, locale }: { readonly site: AreaSite | undefined; readonly level: number; readonly locale: string }): ConstructionLevelInfo {
  if (!site) return constructionLevelInfo(level, locale)
  const pick = (record: Readonly<Record<string, string>>): string => record[locale] ?? record.en ?? Object.values(record)[0] ?? ''
  const before = site.before.length
  const stage = level < before ? site.before[level] : level > before + CONSTRUCTION_LEVEL_MAX ? site.after[level - before - CONSTRUCTION_LEVEL_MAX - 1] : undefined
  if (stage) return { level, title: `${level} · ${pick(stage.title)}`, description: pick(stage.description) }
  const own = constructionLevelInfo(houseLevelAt(site, level), locale)
  return { level, title: `${level} · ${own.title.replace(/^\d+ · /, '')}`, description: own.description }
}
