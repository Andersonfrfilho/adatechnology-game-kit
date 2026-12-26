import type { Arsenal, WeaponCategory, WeaponId } from './types'

/**
 * A shield carried in the hand that does not work the weapon (specs/regras/19-contrato-de-arma.md). The drawing, the body and the room read it from here. Whether a round goes through
 * it is not said: it comes from the round against the materials of its layers, in the destruction package.
 *
 * Its frame: the origin at the middle of its back, +x out toward what it faces, +y up, +z to the right of who stands behind it. Metres, radians, kilograms.
 */
export type ShieldLayer = { readonly material: string; readonly thickness: number }

/** Where the shield stands before the body that carries it: `ahead` of the shoulders (a forearm strapped to it says how far instead), its view port at the eye's height raised by `up`, tipped out at the foot by `tip`. */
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
  /** One bar the fist closes on, thumb up: its middle in the frame of a shield made for the left arm (`forArm` mirrors it) and its half thickness. Its top leans by `lean` to the side of the arm, square to the forearm behind the panel. */
  readonly grip: { readonly kind: 'fist'; readonly at: readonly [number, number, number]; readonly half: number; readonly length: number; readonly lean: number }
  /** What holds the forearm to the back: a pad and over it a strap of two flaps that shut on the arm and give way when it is pulled out, `along` from the bar toward the elbow, `broad` along the arm; `round`: the half thickness of arm they are made for. */
  readonly forearm: { readonly along: number; readonly broad: number; readonly round: number }
  /** A sling over the shoulders takes it when the hand has to let go. */
  readonly sling: boolean
  /** The weapons it goes with: those of these categories that one hand can work. */
  readonly combines: readonly WeaponCategory[]
  /** How far the edge stays from the middle line of the gun beside it, so a gun is always past the edge and never behind it. */
  readonly gunGap: number
  /** How much farther out from the shoulder than one of a pair the gun is held, for the eyes to be behind the view port and the gun past the edge. */
  readonly gunOut: number
  /** `guard` in the hand, `hung` from the sling at its full length; `taken`: as low as the hand still has the bar, where it lets go of it and takes it again with the sling drawn short. The foot never goes under `floor` metres from the ground: a kneeling body has it standing before it. */
  readonly poses: { readonly guard: ShieldPlace; readonly taken: ShieldPlace; readonly hung: ShieldPlace; readonly floor: number }
  /** Seconds: the hand lowers it onto the sling (`hang`), which runs out to its length (`drop`); the hand draws the sling short by its strap (`pull`), goes from the strap to the bar (`regrip`) and raises it (`take`); `reach`: between it and the gun. */
  readonly seconds: { readonly hang: number; readonly drop: number; readonly pull: number; readonly regrip: number; readonly take: number; readonly reach: number; /** From where it lies on the floor to its guard, the hand on its bar. */ readonly lift: number }
  readonly attacks: readonly ShieldAttack[]
  readonly source: string
}

/** A blow with the shield, strapped to the forearm: the trunk leans into it by `lean` radians and the elbow rises by `raise` metres, which take it `reach` metres ahead at `speed` m/s, and it comes back; the energy is that of its own mass and the arm's. */
export type ShieldAttack = { readonly id: 'bash'; readonly damage: 'blunt'; readonly reach: number; readonly lean: number; readonly raise: number; readonly speed: number; /** How far it is drawn back first, trunk and all, a share of `reach` and `lean`. */ readonly back: number; readonly seconds: number; /** When it lands, a share of `seconds`. */ readonly lands: number }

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
    grip: { kind: 'fist', at: [-0.105, 0.09, 0.122], half: 0.0155, length: 0.14, lean: 0.35 },
    forearm: { along: 0.215, broad: 0.05, round: 0.043 },
    sling: true,
    combines: ['pistol', 'revolver'],
    gunGap: 0.095,
    gunOut: 0.28,
    poses: { guard: { ahead: 0.36, up: 0, tip: 0 }, taken: { ahead: 0.31, up: -0.36, tip: 0.05 }, hung: { ahead: 0.3, up: -0.76, tip: 0.1 }, floor: 0.03 },
    seconds: { hang: 0.3, drop: 0.25, pull: 0.35, regrip: 0.25, take: 0.35, reach: 0.5, lift: 0.7 },
    attacks: [{ id: 'bash', damage: 'blunt', reach: 0.13, lean: 0.45, raise: 0.03, speed: 3, back: 0.3, seconds: 0.62, lands: 0.42 }],
    source: 'estimates: sizes and weight of a hand-held level IIIA shield (NIJ 0108.01 names 9 mm and .44 Magnum), not measured on a maker\'s model',
  },
}

/** What a person's forearm and hand add to the shield behind a blow, kilograms. */
const ARM_KG = 2

/** The part of the trunk behind a blow of a shield strapped to the forearm, kilograms. CHOSEN. */
const LEAN_KG = 10

/** Which arm carries it: a place across the shield made for the left one, on that arm's. */
export const forArm = (side: 'R' | 'L', across: number): number => (side === 'L' ? across : -across)

export const shieldOf = (id: string): ShieldContract | null => (Object.hasOwn(SHIELDS, id) ? SHIELDS[id as ShieldId] : null)

export const shieldWidth = ({ size }: ShieldContract): number => size.middle + 2 * size.wing * Math.cos(size.wingTurn)

/** The energy a blow of the shield lands with, joules. */
export const bashEnergy = (shield: ShieldContract, attack: ShieldAttack): number => 0.5 * (shield.massKg + ARM_KG) * attack.speed ** 2

/** What a blow of the shield pushes who takes it with, newton-seconds: the shield, the arm and the trunk that leans into it. */
export const bashImpulse = (shield: ShieldContract, attack: ShieldAttack): number => (shield.massKg + ARM_KG + LEAN_KG) * attack.speed

/** Whether the shield can be carried while the other hand works this weapon. */
export const goesWithShield = (arsenal: Pick<Arsenal, 'weapons'>, shieldId: string, weaponId: WeaponId): boolean => {
  const category = arsenal.weapons.get(weaponId)?.category
  return category !== undefined && (shieldOf(shieldId)?.combines.includes(category) ?? false)
}
