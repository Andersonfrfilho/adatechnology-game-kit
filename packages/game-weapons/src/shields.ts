import type { Arsenal, WeaponCategory, WeaponId } from './types'

/**
 * A shield carried in the hand that does not work the weapon (specs/regras/19-contrato-de-arma.md). The drawing, the body and the room read it from here. Whether a round goes through
 * it is not said: it comes from the round against the materials of its layers, in the destruction package.
 *
 * Its frame: the origin at the middle of its back, +x out toward what it faces, +y up, +z to the right of who stands behind it. Metres, radians, kilograms.
 */
export type ShieldLayer = { readonly material: string; readonly thickness: number }

/** Where the shield stands before the body that carries it: `ahead` of the chest, its view port at the eye's height raised by `up`, tipped out at the foot by `tip`. */
export type ShieldPlace = { readonly ahead: number; readonly up: number; readonly tip: number }

export interface ShieldContract {
  readonly category: 'ballistic'
  readonly name: { readonly en: string; readonly 'pt-BR': string }
  /** What it is sold to stop. A label: the test holds the layers to it, nothing reads it to stop a round. */
  readonly protection: { readonly level: 'IIIA'; readonly stops: readonly string[]; readonly pierced: readonly string[] }
  /** The flat middle and a wing on each side turned back by `wingTurn`. */
  readonly size: { readonly height: number; readonly middle: number; readonly wing: number; readonly wingTurn: number }
  /** The clear part, across the whole middle, `below` the top edge. */
  readonly viewPort: { readonly height: number; readonly below: number }
  readonly layers: { readonly panel: ShieldLayer; readonly viewPort: ShieldLayer }
  readonly massKg: number
  /** One upright bar the fist closes on, thumb up: its middle in the shield's frame and its half thickness. */
  readonly grip: { readonly kind: 'fist'; readonly at: readonly [number, number, number]; readonly half: number; readonly length: number }
  /** A sling over the shoulders takes it when the hand has to let go. */
  readonly sling: boolean
  /** The weapons it goes with: those of these categories that one hand can work. */
  readonly combines: readonly WeaponCategory[]
  /** How far the edge stays from the middle line of the gun beside it, so a gun is always past the edge and never behind it. */
  readonly gunGap: number
  /** How much farther out from the shoulder than one of a pair the gun is held, for the eyes to be behind the view port and the gun past the edge. */
  readonly gunOut: number
  /** `guard` and `aim` in the hand, `hung` from the sling. The foot never goes under `floor` metres from the ground: a kneeling body has it standing before it. */
  readonly poses: { readonly guard: ShieldPlace; readonly hung: ShieldPlace; readonly floor: number }
  /** Seconds the hand takes to lower it onto the sling, to raise it again, and to go between it and the gun. */
  readonly seconds: { readonly hang: number; readonly take: number; readonly reach: number }
  readonly attacks: readonly ShieldAttack[]
  readonly source: string
}

/** A blow with the shield: it goes `reach` metres ahead at `speed` m/s and comes back; the energy is that of its own mass and the arm's. */
export type ShieldAttack = { readonly id: 'bash'; readonly damage: 'blunt'; readonly reach: number; readonly speed: number; readonly seconds: number; /** When it lands, a share of `seconds`. */ readonly lands: number }

export type ShieldId = 'ballistic_shield'

export const SHIELDS: Readonly<Record<ShieldId, ShieldContract>> = {
  ballistic_shield: {
    category: 'ballistic',
    name: { en: 'Ballistic shield', 'pt-BR': 'Escudo balístico' },
    protection: { level: 'IIIA', stops: ['9x19', '.40 S&W', '.45 ACP', '.44 Magnum'], pierced: ['5.56x45', '7.62x39', '7.62x51'] },
    size: { height: 0.9, middle: 0.3, wing: 0.105, wingTurn: 0.35 },
    viewPort: { height: 0.16, below: 0.07 },
    layers: { panel: { material: 'aramid', thickness: 0.0085 }, viewPort: { material: 'polycarbonate', thickness: 0.032 } },
    massKg: 7,
    grip: { kind: 'fist', at: [-0.095, -0.12, 0], half: 0.0155, length: 0.14 },
    sling: true,
    combines: ['pistol', 'revolver'],
    gunGap: 0.075,
    gunOut: 0.165,
    poses: { guard: { ahead: 0.36, up: 0, tip: 0 }, hung: { ahead: 0.3, up: -0.76, tip: 0.1 }, floor: 0.03 },
    seconds: { hang: 0.35, take: 0.4, reach: 0.3 },
    attacks: [{ id: 'bash', damage: 'blunt', reach: 0.2, speed: 3, seconds: 0.55, lands: 0.35 }],
    source: 'estimates: sizes and weight of a hand-held level IIIA shield (NIJ 0108.01 names 9 mm and .44 Magnum), not measured on a maker\'s model',
  },
}

/** What a person's forearm and hand add to the shield behind a blow, kilograms. */
const ARM_KG = 2

export const shieldOf = (id: string): ShieldContract | null => (Object.hasOwn(SHIELDS, id) ? SHIELDS[id as ShieldId] : null)

export const shieldWidth = ({ size }: ShieldContract): number => size.middle + 2 * size.wing * Math.cos(size.wingTurn)

/** The energy a blow of the shield lands with, joules. */
export const bashEnergy = (shield: ShieldContract, attack: ShieldAttack): number => 0.5 * (shield.massKg + ARM_KG) * attack.speed ** 2

/** Whether the shield can be carried while the other hand works this weapon. */
export const goesWithShield = (arsenal: Pick<Arsenal, 'weapons'>, shieldId: string, weaponId: WeaponId): boolean => {
  const category = arsenal.weapons.get(weaponId)?.category
  return category !== undefined && (shieldOf(shieldId)?.combines.includes(category) ?? false)
}
