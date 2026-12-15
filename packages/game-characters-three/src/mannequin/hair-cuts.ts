/**
 * The catalogue of the mannequin's hair cuts (spec 027): one typed table, each cut with who wears it and the numbers of its shape. The drawing (`hair.ts`) reads only this table:
 * a cut is a row, never a branch in the code. Lengths are shares of the head's height, so one row suits every body.
 */

/** Who a cut is for: a man, a woman, a child, or anyone. A cut lists the groups that wear it. */
export type HairWearer = 'male' | 'female' | 'child' | 'any'

/** The oldest age the people catalogue still draws with the proportions of a child (`game-characters` measures: "a child of 12 or under"); from 13 the sex of the body decides. */
export const CHILD_UP_TO_AGE = 12

/** The group of a body: a child by age, otherwise the sex. */
export const wearerOf = (body: { readonly sex: 'male' | 'female'; readonly age: number }): Exclude<HairWearer, 'any'> => (body.age <= CHILD_UP_TO_AGE ? 'child' : body.sex)

/** A part of the hair: the azimuth of the line (radians from the middle of the forehead, positive towards +x) and how much of the shell's thickness it takes out (0 to 1). */
export type HairPart = { readonly at: number; readonly depth: number }

/**
 * Hair gathered in a tie. `at` is the azimuth of the tie as a share of pi from the middle of the forehead (1 the back, 0.5 the sides) and `pair` makes one at each side of the
 * head; `rise` is its height on the skull as a share of the skull's half height over its centre. A `tail` hangs `length` (share of the head height) and thins to `taper` of
 * its root girth, with a section `flat` times as deep as it is wide and `lumps` (share of the girth) of clumps, `strands` of them round it; a `bun` is the ball the hair of the shell coils into.
 */
export type HairGather =
  | { readonly kind: 'tail'; readonly at: number; readonly pair: boolean; readonly rise: number; readonly length: number; readonly taper: number; readonly flat: number; readonly lumps: number; readonly strands: number }
  | { readonly kind: 'bun'; readonly at: number; readonly pair: false; readonly rise: number; readonly lumps: number; readonly strands: number }

/**
 * The shell of a cut (the hair cap of real-time stylised characters: one closed volume over the scalp, instead of strands). `thickness` is its outer offset over the crown, `edge` at
 * the hairline; `taper` the places along the way from the crown to the hairline (0 to 1) where the full thickness ends and where the edge's is reached (a fade keeps the sides short);
 * `tuft` the irregularity of the clumps over the scalp (share of the thickness); `part` a parting; `hang` the length the hair falls below its hairline at the back and the sides (a
 * share of the head height, or `shoulders`) and `locks` the depth of the clumps of the hanging part; `recede` how far the hairline has gone up at the temples and the forehead (0 none,
 * 1 all the way to the top: male pattern baldness); `bare` the share of the scalp bare from the crown down, at the front, at the sides and at the back (the horseshoe of the
 * highest Norwood stages), or none; `gather` a tie.
 */
export type HairShape = {
  readonly thickness: number
  readonly edge: number
  readonly taper: readonly [number, number]
  readonly tuft: number
  readonly part: HairPart | null
  readonly hang: number | 'shoulders'
  readonly locks: number
  readonly recede: number
  readonly bare: readonly [number, number, number] | null
  readonly gather: HairGather | null
}

export type HairCut = {
  readonly id: string
  readonly name: { readonly en: string; readonly 'pt-BR': string }
  /** The groups that wear it: at least one. */
  readonly wearers: readonly HairWearer[]
  /** The shell; `null` for a head with no hair at all. */
  readonly shape: HairShape | null
}

const FULL_TAPER = [0.35, 1] as const
const SIDE = 0.12 * Math.PI

const cut = <I extends string>(id: I, en: string, ptBR: string, wearers: readonly HairWearer[], shape: Partial<HairShape> & Pick<HairShape, 'thickness' | 'edge'>): HairCut & { readonly id: I } => ({
  id,
  name: { en, 'pt-BR': ptBR },
  wearers,
  shape: { taper: FULL_TAPER, tuft: 0.12, part: null, hang: 0, locks: 0, recede: 0, bare: null, gather: null, ...shape },
})

export const HAIR_CUTS = [
  { id: 'none', name: { en: 'Bald', 'pt-BR': 'Careca' }, wearers: ['any'], shape: null },
  cut('fade', 'Short with a fade', 'Curto masculino com degradê', ['male'], { thickness: 0.05, edge: 0.004, taper: [0.3, 0.62], part: { at: SIDE, depth: 0.9 } }),
  cut('long_loose', 'Long, loose', 'Comprido solto', ['female'], { thickness: 0.085, edge: 0.035, hang: 'shoulders', locks: 0.22, tuft: 0.25, part: { at: 0, depth: 0.9 } }),
  cut('ponytail', 'Ponytail', 'Rabo de cavalo', ['male', 'female'], {
    thickness: 0.04,
    edge: 0.012,
    tuft: 0.08,
    gather: { kind: 'tail', at: 1, pair: false, rise: 0.1, length: 0.95, taper: 0.18, flat: 0.6, lumps: 0.18, strands: 4 },
  }),
  cut('bun', 'Bun', 'Coque', ['female'], { thickness: 0.04, edge: 0.012, tuft: 0.08, gather: { kind: 'bun', at: 1, pair: false, rise: 0.55, lumps: 0.1, strands: 5 } }),
  cut('bob', 'Bob', 'Chanel', ['female'], { thickness: 0.075, edge: 0.03, hang: 0.22, locks: 0.04, tuft: 0.15, part: { at: SIDE, depth: 0.9 } }),
  cut('child_short', 'Short, child', 'Infantil curto', ['child'], { thickness: 0.055, edge: 0.02 }),
  cut('pigtails', 'Pigtails, child', 'Infantil com marias-chiquinhas', ['child'], {
    thickness: 0.05,
    edge: 0.018,
    part: { at: 0, depth: 0.9 },
    gather: { kind: 'tail', at: 0.5, pair: true, rise: 0.35, length: 0.8, taper: 0.3, flat: 0.8, lumps: 0.18, strands: 4 },
  }),
  cut('norwood_3', 'Male pattern baldness, Norwood 3', 'Calvície masculina, Norwood 3', ['male'], { thickness: 0.045, edge: 0.012, recede: 0.55 }),
  cut('norwood_6', 'Male pattern baldness, Norwood 6', 'Calvície masculina, Norwood 6', ['male'], { thickness: 0.04, edge: 0.01, recede: 0.9, bare: [0.97, 0.55, 0.62] }),
  cut('afro', 'Afro, voluminous', 'Crespo / afro volumoso', ['any'], { thickness: 0.19, edge: 0.11, taper: [0.7, 1], tuft: 0.15 }),
] as const

export type HairStyle = (typeof HAIR_CUTS)[number]['id']
export const HAIR_STYLES: readonly HairStyle[] = HAIR_CUTS.map((entry) => entry.id)

export const hairCutOf = (style: HairStyle): HairCut => HAIR_CUTS.find((entry) => entry.id === style)!

/** The cuts a body of this group may wear: those that list the group or anyone. */
export const hairCutsFor = (wearer: Exclude<HairWearer, 'any'>): readonly HairStyle[] => HAIR_CUTS.filter((entry) => (entry.wearers as readonly HairWearer[]).some((w) => w === 'any' || w === wearer)).map((entry) => entry.id)

/** What a body wears when nothing is chosen: the first cut of its group's own list, by sex and age. */
const DEFAULT_OF: Record<'male' | 'female' | 'child', HairStyle> = { male: 'fade', female: 'long_loose', child: 'child_short' }
export const defaultHairOf = (body: { readonly sex: 'male' | 'female'; readonly age: number }): HairStyle => (wearerOf(body) === 'child' && body.sex === 'female' ? 'pigtails' : DEFAULT_OF[wearerOf(body)])
