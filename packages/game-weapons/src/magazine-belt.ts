/** Where the magazine that comes out with rounds in it goes, the player's choice: back on the belt, or let fall. An empty one always falls. */
export type OldMagazine = 'keep' | 'drop'

/** A magazine as a thing that is carried: it has a number of its own and keeps its rounds wherever it goes. */
export interface Magazine {
  /** Its number, given once and never used again on that belt. */
  readonly number: number
  /** The weapons it goes in. */
  readonly fits: readonly string[]
  readonly capacity: number
  readonly rounds: number
  /** Empty, kg; null: the table of magazines has no figure for it. */
  readonly emptyKg: number | null
  /** One whole cartridge, kg; null: unknown. */
  readonly roundKg: number | null
}

export type MagazineSpec = Omit<Magazine, 'number' | 'rounds' | 'emptyKg' | 'roundKg'> & Partial<Pick<Magazine, 'rounds' | 'emptyKg' | 'roundKg'>>

/** What magazines come to, for choosing what to take: how many, their rounds and room, and their mass, with how many of them have no mass on record (`kg` is without those). */
export interface MagazineSum {
  readonly magazines: number
  readonly rounds: number
  readonly capacity: number
  readonly kg: number
  readonly unweighed: number
}

/** Mass in kg of a magazine with what is in it; null when a figure it needs is missing. */
export const magazineKg = ({ rounds, emptyKg, roundKg }: Magazine): number | null =>
  emptyKg === null || (rounds > 0 && roundKg === null) ? null : emptyKg + rounds * (roundKg ?? 0)

export const sumMagazines = (magazines: readonly Magazine[]): MagazineSum => {
  const weights = magazines.map(magazineKg)
  return {
    magazines: magazines.length,
    rounds: magazines.reduce((sum, { rounds }) => sum + rounds, 0),
    capacity: magazines.reduce((sum, { capacity }) => sum + capacity, 0),
    kg: weights.reduce<number>((sum, kg) => sum + (kg ?? 0), 0),
    unweighed: weights.filter((kg) => kg === null).length,
  }
}

/** The magazines a person carries. Guns that take the same ones share it. */
export interface MagazineBelt {
  readonly carried: readonly Magazine[]
  /** A new magazine, with the next number, on the belt. Full unless `rounds` says otherwise. */
  add(spec: MagazineSpec): Magazine
  /** A number for a magazine that is not on the belt (the one in the gun); one that has its number keeps it. */
  number(spec: MagazineSpec & { readonly number?: number }): Magazine
  /** One that has its number already (kept, or picked up from the ground) goes on the belt. */
  put(magazine: Magazine): void
  /** Takes that one off the belt. */
  take(number: number): Magazine | null
  /** The one that goes in next: the one chosen by number, or the fullest, the lowest number among equals. Null: none with rounds for this weapon. */
  next(weapon: string): Magazine | null
  /** The player's choice for the next change; null: the fullest. Spent once it is taken. */
  choose(number: number | null): void
  isChosen(number: number): boolean
  /** Fills every magazine on it (test rooms). */
  refill(): void
}

export const createMagazineBelt = (specs: readonly MagazineSpec[] = []): MagazineBelt => {
  let last = 0
  let chosen: number | null = null
  const carried: Magazine[] = []
  const number = (spec: MagazineSpec & { readonly number?: number }): Magazine => {
    const { capacity, rounds = capacity } = spec
    if (!Number.isInteger(capacity) || capacity <= 0 || !Number.isInteger(rounds) || rounds < 0 || rounds > capacity) throw new Error(`game-weapons: a magazine of ${capacity} cannot hold ${rounds} rounds`)
    const own = spec.number ?? last + 1
    last = Math.max(last, own)
    return { emptyKg: null, roundKg: null, ...spec, rounds, number: own }
  }
  const belt: MagazineBelt = {
    carried,
    number,
    add(spec) {
      const magazine = number(spec)
      carried.push(magazine)
      return magazine
    },
    put(magazine) {
      if (carried.some((one) => one.number === magazine.number)) throw new Error(`game-weapons: magazine ${magazine.number} is on the belt already`)
      last = Math.max(last, magazine.number)
      carried.push(magazine)
    },
    take(wanted) {
      const at = carried.findIndex((one) => one.number === wanted)
      if (at < 0) return null
      if (chosen === wanted) chosen = null
      return carried.splice(at, 1)[0] ?? null
    },
    next(weapon) {
      const usable = carried.filter(({ fits, rounds }) => rounds > 0 && fits.includes(weapon))
      const picked = usable.find((one) => one.number === chosen)
      return picked ?? usable.reduce<Magazine | null>((best, one) => (!best || one.rounds > best.rounds || (one.rounds === best.rounds && one.number < best.number) ? one : best), null)
    },
    choose(wanted) {
      chosen = wanted
    },
    isChosen: (one) => chosen === one,
    refill() {
      carried.splice(0, carried.length, ...carried.map((one) => ({ ...one, rounds: one.capacity })))
    },
  }
  for (const spec of specs) belt.add(spec)
  return belt
}
