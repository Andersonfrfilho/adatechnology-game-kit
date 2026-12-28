import gunMagazinesJson from './data/gun-magazines.json'
import magazinesJson from './data/magazines.json'
import type { MagazineSpec } from './magazine-belt'
import type { CaliberDef } from './types'

/** The empty mass of one magazine type and where the figure is from (`estimated` when no published figure was found: the source then says what it is scaled from). */
export interface MagazineMass {
  readonly emptyKg: number
  readonly source: string
  readonly estimated?: true
}

/** Empty magazines by `<caliber>_<rounds>` (the key of the item `magazine_<caliber>_<rounds>`): the one source of a magazine's own mass, read by the catalogue item and by the loose magazine the engine drops. */
export const MAGAZINES = magazinesJson as unknown as Readonly<Record<string, MagazineMass>>

/** Empty magazines of one weapon by `<weapon>_<rounds>`, where a figure was read for it: guns of the same calibre and capacity do not share a magazine. It comes before `MAGAZINES`. */
export const GUN_MAGAZINES = gunMagazinesJson as unknown as Readonly<Record<string, MagazineMass>>

/** What a loaded cartridge weighs relative to its bullet (case, powder and primer), by case type: estimates (REF), the factor the ammo boxes of `game-items` use. */
const CARTRIDGE_MASS_FACTOR = 2.3
const SHELL_MASS_FACTOR = 1.5

/** Mass in kg of one cartridge (a shell: all its pellets) from the calibre data. */
export const cartridgeKg = (caliber: Pick<CaliberDef, 'bulletGrams' | 'pellets' | 'caseType'>): number =>
  caliber.bulletGrams * (caliber.pellets ?? 1) * (caliber.caseType === 'shell' ? SHELL_MASS_FACTOR : CARTRIDGE_MASS_FACTOR) * 0.001

/** The magazine of `rounds` of a calibre: its empty mass (the weapon's own when `weapon` has one, else the one of `MAGAZINES`) and the mass with the rounds in it; undefined when the table has no such magazine. */
export const magazineMass = (caliber: Pick<CaliberDef, 'id' | 'bulletGrams' | 'pellets' | 'caseType'>, rounds: number, weapon?: string): { emptyKg: number; loadedKg: number } | undefined => {
  const magazine = (weapon === undefined ? undefined : GUN_MAGAZINES[`${weapon}_${rounds}`]) ?? MAGAZINES[`${caliber.id}_${rounds}`]
  return magazine ? { emptyKg: magazine.emptyKg, loadedKg: magazine.emptyKg + rounds * cartridgeKg(caliber) } : undefined
}

/** What `MagazineBelt.add` takes for a magazine of `capacity` rounds of a calibre, its masses from the tables, the first weapon of `fits` leading (`emptyKg` null when it has no such magazine). */
export const magazineSpecOf = (fits: readonly string[], caliber: Pick<CaliberDef, 'id' | 'bulletGrams' | 'pellets' | 'caseType'>, capacity: number): MagazineSpec => ({
  fits,
  capacity,
  emptyKg: magazineMass(caliber, capacity, fits[0])?.emptyKg ?? null,
  roundKg: cartridgeKg(caliber),
})
