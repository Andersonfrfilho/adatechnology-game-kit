/** What `furnitureSpec` (`spec.ts`) answers for a piece, apart from it so the builders it calls (`plant-spec.ts`) type their result without importing it back. */
import type { AnimationClipSpec, DestructibleSpec, GroundExcavation, ItemLadder } from '@adatechnology/game-contracts'
import type * as THREE_NS from 'three'

import type { Three } from '../kernel-types.js'
import type { OpeningMotion } from './openings.js'

export interface FurnitureSpecResult {
  /** One part per box or cylinder the builder drew, origin at the centre of the footprint on the floor. */
  spec: DestructibleSpec
  /** Draws the piece: one mesh per part, named by the part id, coloured as the builder coloured it. */
  build(THREE: Three): THREE_NS.Group
  /** The widest high horizontal part and the height of its upper face (what loose things rest on), or null when the piece has none. */
  /** What loose things rest on. A solid top is boards: `parts` are all of them, `part` the one in the middle. */
  top: { part: string; y: number; parts?: string[] } | null
  /** Size the piece was drawn at. */
  size: { w: number; d: number; h: number }
  /** Where the water leaves the taps the builder drew (a sink, a tub), in the space of the spec; empty for furniture without a tap. */
  spouts: Array<[number, number, number]>
  /**
   * The piece is fixed where it is laid, not a loose body: a part hangs on the wall behind it (a range hood, a shower head, a curtain rod), it is set into the ground
   * (the legs of a swing), it is a tree standing in the ground by its trunk, or it is installed (a toilet, a basin, a shower stall: plumbed and bolted in).
   */
  fixed: boolean
  /**
   * What a hand opens on it, as the house finds it (`furniture/openings.ts`, CLAUDE.md §17): each drawer or door, the parts that move with it and how. Empty for a piece
   * that opens nothing.
   */
  openings: FurnitureOpening[]
  /** The clips of a piece drawn by the household assembly (doors, lids, knobs); the plan's pieces give `openings` instead. */
  animations?: AnimationClipSpec[]
  /** The pits the piece is set into, in its frame (a swimming pool): whoever lays it opens them in the ground (`furnitureGroundWorks`). Empty for a piece on the ground. */
  pits?: readonly GroundExcavation[]
  /** The ladders it brings, in its frame (the ladder out of a pool). */
  ladders?: readonly ItemLadder[]
}

/** A drawer or a door of a piece and the parts it moves (the front, its pull, the drawer box behind it). */
export type FurnitureOpening = { readonly id: string; readonly parts: readonly string[] } & OpeningMotion
