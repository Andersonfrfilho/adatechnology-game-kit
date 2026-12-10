import type { CategoryDef, ItemDef, ItemPack, Rarity } from './types'

/** The part of a weapon definition the bridge reads; `WeaponDef` of `@adatechnology/game-weapons` fits it without importing the package. */
export interface ArsenalWeaponLike {
  readonly id: string
  readonly mass: number
  readonly action: { readonly kind: string; readonly explosive?: string; readonly caliber?: string; readonly magazine?: number }
  readonly dimensions?: { readonly length: number; readonly height?: number; readonly width?: number }
  /** What the weapon takes (`MountDef` of game-weapons): a `magazine` mount is a detachable magazine. */
  readonly mounts?: readonly { readonly kind: string }[]
}

/** The part of a calibre definition the bridge reads; `CaliberDef` fits it. */
export interface ArsenalCaliberLike {
  readonly id: string
  readonly bulletGrams: number
  readonly pellets?: number
  readonly caseType?: string
  readonly cartridge?: { readonly caseDiameter: number; readonly overallLength: number; readonly caseLength: number }
}

/** The part of an `Arsenal` the bridge reads. */
export interface ArsenalLike {
  readonly weapons: ReadonlyMap<string, ArsenalWeaponLike>
  readonly calibers: ReadonlyMap<string, ArsenalCaliberLike>
  /** Mass in kg of one loaded cartridge of a calibre (`Arsenal.cartridgeKg`). */
  cartridgeKg(caliber: string): number
  /** The magazine of `rounds` of a calibre, its empty mass and loaded (`Arsenal.magazineMass`); undefined when there is none. */
  magazineMass(caliber: string, rounds: number): { emptyKg: number; loadedKg: number } | undefined
}

/** What the team's game says of a box or an arsenal item (`ammo-boxes.json`, from its `EXTRA` table); it wins over the estimates below. */
export interface ArsenalItemRecord {
  /** Id of the item; without it the bridge uses `ammo_<caliber>`, `firearm_<weapon>` or `throwable_<weapon>`. */
  id?: string
  kind: 'ammo_box' | 'firearm' | 'throwable'
  /** Calibre id of a box. */
  caliber?: string
  /** Weapon id of a firearm or throwable; for a throwable also the explosive it uses. */
  weapon?: string
  rounds?: number
  weight: number
  rarity: Rarity
}

export interface ArsenalItemsOptions {
  records?: readonly ArsenalItemRecord[]
  /** Ids of weapons some other pack already makes an item of (`ItemDef.weapon` of the goods' bows): no second item for the same weapon. */
  weaponsWithItem?: ReadonlySet<string>
}

export const ARSENAL_CATEGORIES: readonly CategoryDef[] = [
  { id: 'ammo', name: 'Ammo' },
  { id: 'firearms', name: 'Firearms' },
  { id: 'throwables', name: 'Throwables' },
  { id: 'magazines', name: 'Magazines' },
  { id: 'casings', name: 'Spent casings' },
  { id: 'launchers', name: 'Launchers' },
  { id: 'fire_tools', name: 'Fire tools' },
]

const MM = 0.001
const BOX_TARE_KG = 0.03
const BOX_WALL = 6 * MM
const ROUNDS_BY_CASE: Readonly<Record<string, number>> = { tiny: 50, pistol: 50, rifle: 20, shell: 25, big: 10 }
const DEFAULT_ROUNDS = 12
const BOX_DENSITY_KG_PER_M3 = 600
const THROWABLE_DENSITY_KG_PER_M3 = 1500

/** The kinds of weapon that are not a firearm or a throwable and still lie on a floor to be taken: launchers, flamethrowers, torches (`heat`), extinguishers. */
const HAND_CARRIED_KINDS: ReadonlySet<string> = new Set(['launcher', 'flame', 'heat', 'extinguisher'])
/** A magazine: a stick of rounds in two staggered columns (above `DRUM_ROUNDS` a drum, drawn as the cube that holds the rounds at `DRUM_PACKING`). Estimates (REF), as the boxes above. */
const DRUM_ROUNDS = 40
const DRUM_PACKING = 0.4
const MAG_WALL = 2 * MM
const MAG_ROW_PITCH = 1.2
const MAG_FLOOR = 15 * MM
/** What a spent case weighs: a share of the solid brass cylinder of its size, as `casingCollider` of game-weapons-three makes it (the case is hollow: a 9 mm one is about 3 g). */
const BRASS_KG_PER_M3 = 8500
const CASING_FILL = 0.25
/** A shotgun hull is polyethylene, not brass (a spent 12 gauge one is about 6 g). */
const HULL_KG_PER_M3 = 950
/** The hull of a shotgun shell is drawn on a 70 mm model scale by `buildCasing` of game-weapons-three: its radius, at that scale. */
const SHELL_RADIUS_AT_70MM = 0.0105
const SHELL_MODEL_LENGTH = 0.07

const cubeSide = (mass: number, density: number): number => Math.cbrt(mass / density)

/** Estimates (REF) for a calibre the game has no box for: rounds by case type, mass of the rounds plus a tare, a box that packs them in a near-square tray. */
const estimateBox = (arsenal: ArsenalLike, caliber: ArsenalCaliberLike): { rounds: number; weight: number; size: [number, number, number] } => {
  const rounds = ROUNDS_BY_CASE[caliber.caseType ?? ''] ?? DEFAULT_ROUNDS
  const weight = Number((rounds * arsenal.cartridgeKg(caliber.id) + BOX_TARE_KG).toFixed(3))
  return { rounds, weight, size: boxSize(caliber, rounds, weight) }
}

const boxSize = (caliber: ArsenalCaliberLike, rounds: number, weight: number): [number, number, number] => {
  if (!caliber.cartridge) {
    const side = cubeSide(weight, BOX_DENSITY_KG_PER_M3)
    return [side, side, side]
  }
  const rows = Math.ceil(Math.sqrt(rounds))
  const columns = Math.ceil(rounds / rows)
  const { caseDiameter, overallLength } = caliber.cartridge
  return [rows * caseDiameter * MM + BOX_WALL, overallLength * MM + BOX_WALL, columns * caseDiameter * MM + BOX_WALL]
}

const ammoItem = (arsenal: ArsenalLike, caliber: ArsenalCaliberLike, record: ArsenalItemRecord | undefined): ItemDef => {
  const estimate = estimateBox(arsenal, caliber)
  const weight = record?.weight ?? estimate.weight
  return {
    id: record?.id ?? `ammo_${caliber.id}`,
    category: 'ammo',
    size: record?.weight === undefined ? estimate.size : boxSize(caliber, record.rounds ?? estimate.rounds, weight),
    weight,
    stack: 4,
    shape: 'box',
    rarity: record?.rarity ?? 'uncommon',
  }
}

/** The densest a firearm's box gets, kg/m3: the steel pistols of the arsenal (a 1911, a P226, a Makarov) are 1750-1850 of their box; nothing longer is denser. */
const FIREARM_BOX_DENSITY_KG_PER_M3 = 1850

/**
 * A firearm's size from its length: height and thickness grow with it (a pistol 0.2 m is 0.10 x 0.03, a rifle 1 m is 0.20 x 0.05). Without a length, one from the mass.
 * A heavy gun (a 39 kg minigun 0.8 m long) would come out a sliver denser than steel in that box: its height and thickness grow together until the box holds its mass
 * at the density of the densest pistol.
 */
const firearmSize = (weapon: ArsenalWeaponLike): [number, number, number] => {
  const length = weapon.dimensions?.length ?? 0.15 + 0.2 * weapon.mass
  const height = 0.08 + 0.12 * length
  const thickness = 0.02 + 0.03 * length
  const grow = Math.max(1, Math.sqrt(weapon.mass / FIREARM_BOX_DENSITY_KG_PER_M3 / (length * height * thickness)))
  return [length, height * grow, thickness * grow]
}

/** A spent case lying on its side: its length and its diameter as `buildCasing` draws it (a shell's hull on the scale of its length). */
const casingItem = (caliber: ArsenalCaliberLike): ItemDef | undefined => {
  const cartridge = caliber.cartridge
  if (!cartridge) return undefined
  const length = cartridge.caseLength * MM
  const radius = caliber.caseType === 'shell' ? (SHELL_RADIUS_AT_70MM * length) / SHELL_MODEL_LENGTH : (cartridge.caseDiameter * MM) / 2
  return {
    id: `casing_${caliber.id}`,
    category: 'casings',
    size: [length, 2 * radius, 2 * radius],
    weight: Number((Math.PI * radius * radius * length * (caliber.caseType === 'shell' ? HULL_KG_PER_M3 : BRASS_KG_PER_M3) * CASING_FILL).toFixed(5)),
    stack: 50,
    shape: 'can',
    rarity: 'common',
  }
}

/** The loaded magazine of `rounds` of a calibre: its box and its mass, the arsenal's (`magazineMass`: the empty magazine's real mass plus the cartridges of the calibre data), the same the engine's loose magazine reads. None when the arsenal has no mass for it. */
const magazineItem = (arsenal: ArsenalLike, caliber: ArsenalCaliberLike, rounds: number): ItemDef | undefined => {
  const cartridge = caliber.cartridge
  const mass = arsenal.magazineMass(caliber.id, rounds)
  if (!cartridge || !mass) return undefined
  const diameter = cartridge.caseDiameter * MM
  const length = cartridge.overallLength * MM
  const size: [number, number, number] = rounds > DRUM_ROUNDS ? cubeOf((rounds * Math.PI * (diameter / 2) ** 2 * length) / DRUM_PACKING) : [2 * diameter + 2 * MAG_WALL, Math.ceil(rounds / 2) * diameter * MAG_ROW_PITCH + MAG_FLOOR, length + 2 * MAG_WALL]
  return {
    id: `magazine_${caliber.id}_${rounds}`,
    category: 'magazines',
    size,
    weight: Number(mass.loadedKg.toFixed(3)),
    stack: 1,
    shape: 'box',
    rarity: 'uncommon',
  }
}

const cubeOf = (volume: number): [number, number, number] => {
  const side = Math.cbrt(volume)
  return [side, side, side]
}

/** A launcher, flamethrower, torch or extinguisher: the box the data gives (`dimensions.height`, `width`), else the long gun's box of its length. */
const handCarriedItem = (weapon: ArsenalWeaponLike): ItemDef => {
  const dimensions = weapon.dimensions
  const box: [number, number, number] = dimensions?.height !== undefined && dimensions.width !== undefined ? [dimensions.length, dimensions.height, dimensions.width] : firearmSize(weapon)
  const launcher = weapon.action.kind === 'launcher'
  return { id: `${launcher ? 'launcher' : 'fire'}_${weapon.id}`, category: launcher ? 'launchers' : 'fire_tools', size: box, weight: weapon.mass, stack: 1, shape: 'long_tool', rarity: 'unique', weapon: weapon.id }
}

const weaponItem = (weapon: ArsenalWeaponLike, record: ArsenalItemRecord | undefined): ItemDef => {
  const isFirearm = weapon.action.kind === 'firearm'
  const side = cubeSide(weapon.mass, THROWABLE_DENSITY_KG_PER_M3)
  return {
    id: record?.id ?? `${isFirearm ? 'firearm' : 'throwable'}_${weapon.id}`,
    category: isFirearm ? 'firearms' : 'throwables',
    size: isFirearm ? firearmSize(weapon) : [side, side, side],
    weight: record?.weight ?? weapon.mass,
    stack: 1,
    shape: isFirearm ? 'long_tool' : 'jar',
    rarity: record?.rarity ?? 'unique',
    weapon: weapon.id,
  }
}

const recordFor = (records: readonly ArsenalItemRecord[], match: (record: ArsenalItemRecord) => boolean): ArsenalItemRecord | undefined => records.find(match)

/**
 * The arsenal as items, so a bag can carry it: a box `ammo_<caliber>` for every calibre, `firearm_<id>` for every firearm and `throwable_<id>` for every
 * throwable, with the mass and the real dimensions of the `WeaponDef` (`mass`, `dimensions.length`), `launcher_<id>` and `fire_<id>` for every launcher, flamethrower, torch and
 * extinguisher, `casing_<caliber>` for the spent case of every calibre with a cartridge and `magazine_<caliber>_<rounds>` for each magazine a firearm takes (`weaponsWithItem` leaves out the weapons another pack made an item of). A record from the team's game (`records`) gives the rounds
 * per box, the weight and the rarity of what it listed (9x19: 20 rounds, 0.24 kg); the rest are estimated from the calibre (REF): rounds by case type,
 * weight from the bullet. Returns a pack (with the `ammo`, `firearms` and `throwables` categories) for `createItems({ packs })`.
 */
export const itemsFromArsenal = (arsenal: ArsenalLike, options: ArsenalItemsOptions = {}): ItemPack => {
  const records = options.records ?? []
  const items: ItemDef[] = []
  for (const caliber of arsenal.calibers.values()) items.push(ammoItem(arsenal, caliber, recordFor(records, (record) => record.kind === 'ammo_box' && record.caliber === caliber.id)))
  const magazines = new Set<string>()
  for (const caliber of arsenal.calibers.values()) {
    const casing = casingItem(caliber)
    if (casing) items.push(casing)
  }
  for (const weapon of arsenal.weapons.values()) {
    const kind = weapon.action.kind
    if (options.weaponsWithItem?.has(weapon.id)) continue
    if (HAND_CARRIED_KINDS.has(kind)) {
      items.push(handCarriedItem(weapon))
      continue
    }
    if (kind === 'firearm' && weapon.mounts?.some((mount) => mount.kind === 'magazine') && weapon.action.caliber !== undefined && weapon.action.magazine !== undefined) {
      const key = `${weapon.action.caliber}_${weapon.action.magazine}`
      const caliber = arsenal.calibers.get(weapon.action.caliber)
      const magazine = !magazines.has(key) && caliber ? magazineItem(arsenal, caliber, weapon.action.magazine) : undefined
      if (magazine) items.push(magazine)
      magazines.add(key)
    }
    if (kind !== 'firearm' && kind !== 'throwable') continue
    items.push(weaponItem(weapon, recordFor(records, (record) => record.kind === kind && (record.weapon === weapon.id || record.weapon === weapon.action.explosive))))
  }
  return { id: 'arsenal', items, categories: ARSENAL_CATEGORIES }
}
