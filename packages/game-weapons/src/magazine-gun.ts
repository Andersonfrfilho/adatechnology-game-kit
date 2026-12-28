/**
 * What every self-loading long gun says about how it is worked (`CLAUDE.md` §19): read by the rule, the hands, the drawing and the sounds, never by a gun's name. Submachine guns, automatic rifles and
 * machine guns share it, so that one mechanism of the hands serves them all. Capacity, modes and measures are the arsenal's (`firearms.json`), never repeated here. A null is a fact not read anywhere yet.
 */
export type GunSide = 'left' | 'right'

/** What has to be read somewhere before it counts as true. */
export type MagazineGunFact = 'bolt' | 'holdsOpen' | 'charging' | 'selector' | 'release' | 'seating' | 'ejects'

export interface MagazineGunContract {
  /** `closed`: a round waits in the chamber; `open`: the bolt waits behind and runs forward on the shot, so nothing is ever chambered in a gun that is ready. */
  readonly bolt: 'closed' | 'open' | null
  /** The bolt stays behind after the last round of the magazine. */
  readonly holdsOpen: boolean | null
  /** How the hands let a bolt that stayed open go home on a fresh magazine: pressing its catch, or drawing the handle and letting go. Left out: its catch. */
  readonly closes?: 'catch' | 'handle' | null
  /** The handle that draws the bolt: where it is, and whether it goes back and forth with the shots. */
  readonly charging: { readonly side: GunSide | 'both' | 'top' | 'rear'; readonly reciprocates: boolean | null } | null
  /** What chooses safe and the modes of fire: where it is (`none`: the gun has none and fires one way; null: not read), and its positions in their real order. */
  readonly selector: { readonly place: GunSide | 'both' | 'guard' | 'none' | null; readonly positions: readonly ('safe' | 'semi' | 'burst' | 'auto')[] } | null
  /** What lets the magazine go. */
  readonly release: { readonly kind: 'paddle' | 'button' | 'lever'; readonly place: GunSide | 'both' | 'behind_magazine' | 'ahead_of_magazine' | 'heel' | null } | null
  /** How a magazine goes in: straight up its well, its front hooked first and rocked back, or its rear first and rocked forward. */
  readonly seating: 'straight' | 'rock_in' | 'rock_in_rear' | null
  /** The way the cases leave. */
  readonly ejects: GunSide | 'up' | 'down' | null
  /** Where each fact was read; null: pending. */
  readonly sources: Readonly<Record<MagazineGunFact, string | null>>
}
