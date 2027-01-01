import type { Corpse, CrowdNumbers, CrowdPack, CrowdStore, NavGrid, Led, Swarms, ThrownPool } from '@adatechnology/game-crowd'

/** What the drawing reads of the crowd (`Crowd` of `game-crowd` is one). */
export type HordeCrowd = {
  readonly store: CrowdStore
  /** The real crowd carries this; optional for small drawing-only fixtures. */
  readonly pack?: CrowdPack
  readonly corpses: { readonly entries: readonly { readonly id: number; readonly age: number; readonly sink: number; readonly data: Corpse }[] }
  /** The bodies in the air (`Crowd.thrown`); left out, a thrown agent is drawn falling where the store has it, and a dead one not until it lands. */
  readonly thrown?: ThrownPool
  /** Where the walls are and how high the living steps against them stand (`traits.scales`); left out, nobody is drawn climbing on the others. */
  readonly grid?: NavGrid
  readonly pile?: ArrayLike<number>
  /** How high the top of the wall each goes up by its hands is over its feet (`Crowd.hauling`). */
  readonly hauling?: ArrayLike<number>
  /** Who is on a tower of bodies, what each does there and how many it carries (`Crowd.swarms`). */
  readonly swarms?: Pick<Swarms, 'phase' | 'carries'>
  /** Who is on another floor than the ground (`Crowd.led`), and who of them goes over something on its hands and feet. */
  readonly led?: Pick<Led, 'has' | 'over'>
  /** How high the ones on the floor lie by the cell, thousandths of a metre (`Crowd.mound`): the drawing has its own height for them. */
  readonly mound?: ArrayLike<number>
  readonly numbers?: Pick<CrowdNumbers, 'pileStep'>
}
