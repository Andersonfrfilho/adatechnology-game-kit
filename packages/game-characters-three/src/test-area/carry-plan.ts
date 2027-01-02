/** `ankle`: a small gun of the firing hand, on the inner side of the other leg; the body kneels for it. */
export type HolsterChoice = 'waist' | 'thigh' | 'chest' | 'ankle'
export type PouchChoice = 'waist' | 'front' | 'thigh' | 'chest' | 'side'

/** The hand that fires has the first and the third gun, the other hand the second. */
export const CARRIED = ['main', 'second', 'third'] as const
export type CarriedSlot = (typeof CARRIED)[number]
/** The body's side a thing hangs on: the firing hand's, or the other's. */
export type CarrySide = 'firing' | 'other'
export type CarriedPlace = { readonly side: CarrySide; readonly holster: HolsterChoice; /** The thigh's holster hangs lower: the hip of that side has one too. */ readonly low?: true; /** On the side of the hand that takes the magazines: across from the holster. */ readonly pouch: PouchChoice }
export type CarryPlan = { readonly places: Readonly<Partial<Record<CarriedSlot, CarriedPlace>>>; readonly vest: boolean }

const OVER_THE_VEST: ReadonlySet<string> = new Set(['chest', 'side'])
const AT_THE_HIPS: ReadonlySet<PouchChoice> = new Set(['waist', 'front', 'thigh'])
const HOLSTERS = ['thigh', 'waist', 'chest'] as const satisfies readonly HolsterChoice[]
/** Where a third gun's magazines may go, the vest's first when one is worn. */
const THIRD_POUCHES = ['side', 'thigh', 'waist'] as const satisfies readonly PouchChoice[]

/**
 * Where every gun and its magazines hang so that nothing lies over anything else: one holster to a place of each side and one at the chest altogether, the magazines of a pair before the belly, clear of
 * the holster of each hip, and the third's where the first's are not (a vest is put on when the hips have no room left).
 */
export const carryPlan = (asked: { readonly holster: HolsterChoice; readonly pouch: PouchChoice; readonly vest: boolean; readonly second?: HolsterChoice; readonly third?: HolsterChoice }): CarryPlan => {
  const { holster, second, third } = asked
  const secondAt = second === 'chest' && holster === 'chest' ? 'waist' : second
  const chestTaken = holster === 'chest' || secondAt === 'chest'
  const freeFor = (place: HolsterChoice): boolean => place !== holster && !(place === 'chest' && chestTaken)
  const thirdAt = third && (freeFor(third) ? third : HOLSTERS.find(freeFor)!)
  const pouch = secondAt && AT_THE_HIPS.has(asked.pouch) ? 'front' : asked.pouch
  const isWorn = asked.vest || [holster, secondAt, thirdAt, pouch].some((place) => place !== undefined && OVER_THE_VEST.has(place))
  const beltTaken = pouch === 'waist' || pouch === 'front' || secondAt === 'waist'
  const taken: Readonly<Record<(typeof THIRD_POUCHES)[number], boolean>> = {
    side: pouch === 'side' || pouch === 'chest' || !isWorn,
    thigh: pouch === 'thigh' || secondAt === 'thigh',
    waist: beltTaken,
  }
  const thirdPouch = thirdAt && (THIRD_POUCHES.find((place) => !taken[place]) ?? 'side')
  const isBelowAnother = (place: HolsterChoice, partner: HolsterChoice | undefined): { readonly low?: true } => (place === 'thigh' && partner === 'waist' ? { low: true } : {})
  return {
    places: {
      main: { side: 'firing', holster, ...isBelowAnother(holster, thirdAt), pouch },
      ...(secondAt ? { second: { side: 'other' as const, holster: secondAt, pouch } } : {}),
      ...(thirdAt && thirdPouch ? { third: { side: 'firing' as const, holster: thirdAt, ...isBelowAnother(thirdAt, holster), pouch: thirdPouch } } : {}),
    },
    vest: isWorn || thirdPouch === 'side',
  }
}
