/** What the hand brings back from the body: a copy of the weapon's own magazine, a round, a speed loader (a ring of rounds), a belt box, a rocket, a fuel canister, an arrow (or a crossbow's bolt). */
export type FeedItem = 'magazine' | 'round' | 'loader' | 'box' | 'rocket' | 'canister' | 'arrow'

/** Where a reload takes what it loads from (`data/reload-feed.json`): the body's place, the hand that goes there, what it brings, and where it brings it. */
export interface FeedSource {
  readonly slot: string
  readonly hand: 'L' | 'R'
  readonly item: FeedItem
  readonly receiver: { readonly anchor: string; readonly part: string | null }
}
