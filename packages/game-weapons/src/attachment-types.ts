import type { Magazine } from './magazine-belt'
import type { CaliberId, DataSource, FireMode, WeaponCategory, WeaponDef, WeaponId } from './types'

export type AttachmentId = string

/** Where on a weapon something goes. */
export type MountKind = 'muzzle' | 'rail_top' | 'rail_bottom' | 'rail_left' | 'rail_right' | 'underbarrel' | 'magazine' | 'stock' | 'barrel' | 'sling' | 'feed'

/**
 * A place on a weapon an accessory can take. `interfaces` is what the place accepts: `picatinny`, `mlok`, `ak_side`, `dovetail`, `thread_1/2x28`, `thread_5/8x24`,
 * `thread_14x1lh`, `thread_24x1.5`, `hk_3lug`, `m203`, `gp25`, `ag36`, `mag_<family>` (`mag_flush`: a handgun nobody makes a longer magazine for), `pistol_rail`, `pistol_thread`, `pistol_optic` (a handgun's own sizes: a rifle's part does not go there), `buffer_tube`, `swivel`, `belt`, `tripod`,
 * `forend_light` (the pump's forend made with a light in it: only a light takes its place, and it goes with the pump), `forend_870` and `forend_mossberg`
 * (the place of the factory forend itself, for a forend that replaces it).
 */
export interface MountDef {
  readonly kind: MountKind
  readonly interfaces: readonly string[]
  /** Metres of rail or free length at the place. */
  readonly length?: number
  /** Rounds the longest magazine made for this very weapon holds, taken with an accessory of kind `magazine` (absent: the accessory's own effect counts). */
  readonly rounds?: number
  /**
   * Rounds of each other magazine really made for the weapon, by the accessory's id: one that changes the capacity and is not here does not go in. Absent: any magazine of its interface does, with the
   * accessory's own effect.
   */
  readonly capacities?: Readonly<Record<AttachmentId, number>>
  readonly sources: readonly DataSource[]
  /** Where it was read that the weapon takes it; absent: from memory, still to be checked against the maker's page. */
  readonly source?: string
}

/** What an accessory changes on the weapon it is on. */
export type WeaponStat =
  | 'noise'
  | 'spread'
  | 'hipSpreadExcess'
  | 'recoilVertical'
  | 'recoilHorizontal'
  | 'range'
  | 'muzzleSpeed'
  | 'mass'
  | 'capacity'
  | 'reload'
  | 'reloadEmpty'
  | 'draw'
  | 'aim'
  | 'faultChance'
  | 'heatPerShot'

/** When an effect counts: `supported` is lying down or on a bipod or tripod, `subsonic` the bullet is slower than sound, `collapsed` the stock is folded. */
export type EffectCondition = 'always' | 'aiming' | 'hip' | 'supported' | 'subsonic' | 'collapsed'

/** One change of one number: every `set` first, then the sum of the `add`s, then the product of the `mul`s. */
export interface StatModifier {
  readonly stat: WeaponStat
  readonly mul?: number
  readonly add?: number
  readonly set?: number
  readonly when?: EffectCondition
}

export type AttachmentKind =
  | 'suppressor'
  | 'muzzle_device'
  | 'optic'
  | 'light'
  | 'laser'
  | 'grip'
  | 'bipod'
  | 'underbarrel'
  | 'magazine'
  | 'stock'
  | 'barrel'
  | 'sling'
  | 'feed'
  | 'mount'

export type AttachmentInstall = 'field' | 'tool' | 'bench'

export interface AttachmentDef {
  readonly id: AttachmentId
  /** Generic real-world description used as the default name. */
  readonly name?: string
  readonly kind: AttachmentKind
  /** The places it can take. */
  readonly mounts: readonly MountKind[]
  /** The interfaces it fits (one of them must be on the mount). */
  readonly interfaces: readonly string[]
  /** Places that stop being usable while it is on (a grenade launcher takes the lower rail). */
  readonly blocks?: readonly MountKind[]
  /** A suppressor takes calibres up to a diameter and an energy; `ids` limits it to named calibres. */
  readonly calibers?: { readonly maxDiameter?: number; readonly maxEnergy?: number; readonly ids?: readonly CaliberId[] }
  readonly categories?: readonly WeaponCategory[]
  /** Kg. */
  readonly mass: number
  /** Metres. */
  readonly dims?: { readonly length: number; readonly diameter?: number; readonly width?: number; readonly height?: number }
  /** A part of the weapon this one takes the place of: a `forend` swap hides the factory one and moves the sling's front swivel and the tube clamp ahead of it. */
  readonly replaces?: 'forend'
  /** Where it can be put on: in the field with the hands, with a tool, or only at a bench. */
  readonly install: AttachmentInstall
  readonly removable?: boolean
  readonly effects: readonly StatModifier[]
  readonly optic?: { readonly zoom: readonly [number, number]; readonly reticle: 'dot' | 'holo' | 'chevron' | 'duplex' | 'mildot'; readonly vision?: 'day' | 'night' | 'thermal'; readonly batteryHours?: number; /** Its dot is turned on and off (`toggle`), on as it is fitted; it helps the aim only while on. */ readonly switched?: boolean }
  readonly light?: { readonly coneDeg: number; readonly range: number; readonly visibleFrom: number; readonly batteryHours?: number }
  readonly laser?: { readonly color: number; readonly range: number; readonly visibleFrom: number }
  /** Legs folded inside it: turned on (`toggle`) they are out, this high and this wide, metres, and only then does it support the gun. */
  readonly legs?: { readonly height?: number; readonly width?: number }
  /** The barrel a swap (kind `barrel`) puts on: its length, metres. The renderer draws it, cuts a tube under it that would stick out past it and moves the muzzle. */
  readonly barrel?: { readonly length: number }
  /** The stock a swap (kind `stock`) puts on: a pistol grip or one piece with its semi pistol grip (`sporter`), and the finish of stock and forend together. */
  readonly stock?: { readonly grip: 'pistol' | 'sporter'; readonly finish: 'walnut' | 'hardwood' | 'synthetic' }
  /** Where it was read that the maker sells it so. */
  readonly source?: string
  /** The weapon a grenade launcher accessory is. */
  readonly launcher?: WeaponId
  /** Shots until it breaks, between the two numbers (a home-made suppressor). */
  readonly durability?: { readonly shots: readonly [number, number] }
  /** Carried on the back (an ammunition backpack). */
  readonly carry?: 'back'
  /** Can be slung, which lets the weapon be stowed on the body (a sling). */
  readonly stowable?: boolean
  /** The effects count on every second reload only: the spare magazine is already coupled (a dual coupler). */
  readonly secondReload?: boolean
  /** Name of the model the renderer draws it with. */
  readonly model: string
  readonly sources: readonly DataSource[]
}

/** An accessory on a weapon: the place it is in, whether it came with the weapon (`integral`) and, for a light, a laser or a dot sight with a switch, whether it is on. */
export interface FittedAttachment {
  readonly id: AttachmentId
  readonly mount: MountKind
  readonly integral?: boolean
  readonly on?: boolean
  /** Shots until a home-made accessory breaks (drawn when it goes on). */
  readonly shotsLeft?: number
}

export type StockState = 'collapsed' | 'extended'

/** What the stock of a weapon does: `fold` swings to a side, `retract` slides in, `none` has no shoulder piece. */
export interface StockDef {
  readonly kind: 'fixed' | 'fold' | 'retract' | 'fold_retract' | 'none'
  readonly foldAxis?: 'right' | 'left' | 'under' | 'over'
}

/** What `snapshot()` gives and `arsenal.restore()` takes: enough to rebuild a weapon exactly as it was (the random streams restart from the seed given). */
export interface WeaponSnapshot {
  readonly id: WeaponId
  readonly attachments: readonly FittedAttachment[]
  readonly stock: StockState
  readonly ammo: number
  readonly reserve: number
  readonly mode: FireMode
  readonly condition: string
  readonly ammoQuality: string
  /** Rounds in an empty tube that was filled and left before the action was worked: the chamber is empty. */
  readonly unchambered?: boolean
  readonly ammoKind?: string
  /** The magazine in it when they are counted one by one; the belt is the game's to keep. */
  readonly magazine?: Magazine
  readonly underbarrel?: WeaponSnapshot
}

// What `canFit` answers, here and not in `attachments.ts` so `types.ts` reads it without importing the rule (which reaches `fire.ts`).
export type FitRefusal = 'no_mount' | 'interface' | 'caliber' | 'category' | 'occupied' | 'blocked' | 'rejected'

export type CanFit = { readonly ok: true; readonly mount: MountKind } | { readonly ok: false; readonly reason: FitRefusal }

/** What a game adds to the rule: false keeps the accessory off the weapon whatever the mounts say. */
export type IsCompatible = (def: WeaponDef, attachment: AttachmentDef, fitted: readonly FittedAttachment[]) => boolean
