import type { AnimationClipSpec, AnimationPose, DestructibleSpec, TestableItem } from '@adatechnology/game-contracts'
import { liftCheckFor } from '@adatechnology/game-player'

import { planFurnitureSeats } from '../furniture/plan-uses.js'
import { furnitureCatalogEntry, furnitureSpec, pieceMassKg } from '../furniture/spec.js'
import { furnitureGroundWorks } from '../furniture/ground-works.js'
import type { FurnitureCatalogEntry, FurnitureOpening, FurnitureSpecOptions } from '../furniture/spec.js'
import type { Three } from '../kernel-types.js'
import type * as THREE_NS from 'three'

/** Furniture the houses area offers by default: tables on legs, to break a leg and see what stood on the top go with it. */
export const DEFAULT_AREA_FURNITURE = ['dining_table', 'coffee_table', 'desk'] as const

/** Prefix of the catalogue ids of the area's furniture (`furniture_dining_table`). */
export const FURNITURE_ITEM_PREFIX = 'furniture_'

export type FurnitureItemsOptions = {
  readonly types: readonly string[]
  readonly catalog?: readonly FurnitureCatalogEntry[]
  /** The document the procedural textures are drawn on (the page's own by default). */
  readonly document?: FurnitureSpecOptions['document']
  /** The interactables kit the house is built with: the types the house draws as its objects are drawn by their assembly. */
  readonly interactives?: FurnitureSpecOptions['interactives']
  /** The species pack the plants and planters are drawn from (the one lent to the houses, `vegetation` of the house options). */
  readonly vegetationSpecies?: FurnitureSpecOptions['vegetationSpecies']
  readonly nameOf: (type: string) => string
}

/**
 * The furniture of the plans as catalogue items of the room: each is the builder's drawing with its destructible spec (`furnitureSpec`), every leg,
 * board and top a part of its own, so a shot or a kick breaks the leg it hits and the rest stands or goes over on what is left. Chairs around a table
 * are left out: in a house they are objects of their own. A piece fixed where it is laid (`DestructibleSpec.fixed`: on a wall, set in the ground, a tree) the room keeps where it is laid.
 */
export const furnitureItems = (options: FurnitureItemsOptions): TestableItem[] =>
  options.types.map((type) => {
    const entry = furnitureCatalogEntry(type, options.catalog)
    // where a body sits or lies on it (a swing, a sun lounger): the host's seating plays it (CLAUDE.md §18)
    const seats = entry ? planFurnitureSeats(type, entry) : []
    // what it cuts in the ground and the ladders it brings (a pool): the room opens the one and lets the player climb the other, as the house does
    const works = entry ? furnitureGroundWorks(type, entry) : null
    // the drawers, doors and lids the house opens open here too, read the same way (`FurnitureSpecResult.openings`, CLAUDE.md §17): known once the piece is drawn
    let clips: AnimationClipSpec[] = []
    // a big piece standing free on the floor is leaned on and pushed (a table, a bookcase), as the household's are: known once drawn, since what fixes it is drawn
    let pushable = false
    return {
    id: `${FURNITURE_ITEM_PREFIX}${type}`,
    name: options.nameOf(type),
    movable: true,
    ...(seats.length > 0 ? { seats } : {}),
    ...(works && works.pits.length > 0 ? { pits: works.pits } : {}),
    ...(works && works.ladders.length > 0 ? { ladders: works.ladders } : {}),
    get animations(): AnimationClipSpec[] {
      return clips
    },
    get pushable(): boolean {
      return pushable
    },
    build: (T: unknown) => {
      const made = furnitureSpec(T as Three, type, { ...(options.catalog ? { catalog: options.catalog } : {}), ...(options.document ? { document: options.document } : {}), ...(options.interactives ? { interactives: options.interactives } : {}), ...(options.vegetationSpecies ? { vegetationSpecies: options.vegetationSpecies } : {}), options: { chairs: false } })
      clips = made.animations ?? openingClips(made.openings, made.spec)
      pushable = isPushedPiece({ fixed: made.fixed, size: made.size, massKg: pieceMassKg(made.spec) })
      const root = made.build(T as Three)
      root.userData.furnitureSpec = made.spec
      return root
    },
    spec: (root: unknown): DestructibleSpec => JSON.parse(JSON.stringify((root as THREE_NS.Object3D).userData.furnitureSpec)) as DestructibleSpec,
    }
  })

/** What decides whether a piece is pushed: fixed where it is laid, its box (metres) and what it weighs. */
export type PushedPieceParams = { readonly fixed: boolean; readonly size: { readonly w: number; readonly d: number; readonly h: number }; readonly massKg: number }

/**
 * Whether a body leans on the piece and pushes it instead of picking it up (`TestableItem.pushable`): it stands free (not fixed to a wall or the ground) and one person
 * does not lift it, by its real mass and its box (`liftCheckFor` of game-player: a table of 2 m, a bookcase of 60 kg). What goes up in the hands is taken, never pushed.
 */
export const isPushedPiece = ({ fixed, size, massKg }: PushedPieceParams): boolean => !fixed && liftCheckFor({ massKg, size: [size.w, size.d, size.h] }).verdict !== 'ok'

/** Seconds a drawer, a door or a lid takes to open. */
const OPEN_SECONDS = 0.6

/** Where `point` goes turned by `angle` about `axis` (a unit axis along x, y or z) through `pivot`. */
const turnedAbout = (point: readonly number[], pivot: readonly number[], axis: readonly number[], angle: number): [number, number, number] => {
  const [x, y, z] = [(point[0] ?? 0) - (pivot[0] ?? 0), (point[1] ?? 0) - (pivot[1] ?? 0), (point[2] ?? 0) - (pivot[2] ?? 0)]
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const [ax, ay, az] = [axis[0] ?? 0, axis[1] ?? 0, axis[2] ?? 0]
  // Rodrigues: v cos + (k × v) sin + k (k · v)(1 − cos)
  const dot = ax * x + ay * y + az * z
  return [
    (pivot[0] ?? 0) + x * c + (ay * z - az * y) * s + ax * dot * (1 - c),
    (pivot[1] ?? 0) + y * c + (az * x - ax * z) * s + ay * dot * (1 - c),
    (pivot[2] ?? 0) + z * c + (ax * y - ay * x) * s + az * dot * (1 - c),
  ]
}

/** The `open_*` clips of a piece's openings: each moves all its parts together, a drawer out of the front, a door or a lid about its hinge. */
export const openingClips = (openings: readonly FurnitureOpening[], spec: DestructibleSpec): AnimationClipSpec[] =>
  openings.map((opening) => {
    const open: Record<string, AnimationPose> = {}
    const rest: Record<string, AnimationPose> = {}
    for (const id of opening.parts) {
      const at = spec.parts.find((part) => part.id === id)?.position ?? [0, 0, 0]
      rest[id] = { position: [0, 0, 0], rotation: [0, 0, 0] }
      if (opening.kind === 'drawer') {
        open[id] = { position: [opening.axis[0] * opening.travel, opening.axis[1] * opening.travel, opening.axis[2] * opening.travel], rotation: [0, 0, 0] }
        continue
      }
      const moved = turnedAbout(at, opening.pivot, opening.axis, opening.angle)
      open[id] = { position: [moved[0] - (at[0] ?? 0), moved[1] - (at[1] ?? 0), moved[2] - (at[2] ?? 0)], rotation: [opening.axis[0] * opening.angle, opening.axis[1] * opening.angle, opening.axis[2] * opening.angle] }
    }
    return { id: `open_${opening.id}`, duration: OPEN_SECONDS, keys: [{ t: 0, parts: rest }, { t: OPEN_SECONDS, parts: open }] }
  })
