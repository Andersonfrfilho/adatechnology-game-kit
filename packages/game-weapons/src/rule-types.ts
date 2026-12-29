import type { AttachmentId, AttachmentInstall, MountKind, StatModifier, StockDef, StockState } from './attachment-types'
import type { ExplosiveTripwire } from './explosive-types'
import type { Magazine } from './magazine-belt'
import type { AmmoCore, AmmoJacket, CaseType, FireMode, WeaponCategory, WeaponDef, WeaponId } from './types'

/** The steps of cooking a throwable (`cook` events). */
export type CookPhase = 'light' | 'out' | 'start' | 'throw' | 'burst'

export type FaultId = 'misfire' | 'stovepipe' | 'double_feed' | 'failure_to_extract'

/** Wear of a weapon and how likely it jams. */
export interface ConditionDef {
  readonly id: string
  /** Chance of a fault per round, 0 to 1. */
  readonly faultChance: number
}

/** Quality of the ammunition and how likely a round does not fire. */
export interface AmmoQualityDef {
  readonly id: string
  readonly faultChance: number
}

export interface FaultContext {
  readonly def: WeaponDef
  readonly condition: ConditionDef
  /** Barrel temperature above ambient in °C. */
  readonly heat: number
}

/** Numbers that rule how weapons behave in a game; override any of them with `ArsenalOptions.rules`. */
export interface WeaponRules {
  readonly faults: boolean
  readonly conditions: readonly ConditionDef[]
  readonly defaultCondition: string
  readonly ammoQualities: readonly AmmoQualityDef[]
  readonly defaultAmmoQuality: string
  readonly faultChance: (context: FaultContext) => number
  /** Barrel temperature above ambient, in °C. A round adds `share x muzzle energy / (barrel mass x specificHeat)`; the barrel cools by Newton's law with a time constant that grows with its mass. */
  readonly heat: {
    /** Highest temperature above ambient the barrel can reach. */
    readonly cap: number
    /** The temperature the display shows as full (`heatLevel` 1). */
    readonly displayMax: number
    /** The warning: from here the weapon is hot enough to fail (the fault chance grows by `1 / faultSpan` per °C). */
    readonly faultFrom: number
    readonly faultSpan: number
    /** J/(kg·K) of the barrel steel. */
    readonly specificHeat: number
    /** Fraction of the muzzle energy of a round that ends as heat in the barrel, by cartridge case. */
    readonly barrelShare: Readonly<Record<CaseType, number>>
    /** Barrel kg per metre of barrel length, by category. */
    readonly barrelKilogramsPerMetre: Readonly<Partial<Record<WeaponCategory, number>>>
    /** What a weapon with no barrel length or no listed category is given. */
    readonly barrelFallback: { readonly metres: number; readonly kilogramsPerMetre: number }
    /** Cooling time constant in seconds: `baseSeconds + secondsPerKilogram x barrel mass`. */
    readonly cooling: { readonly baseSeconds: number; readonly secondsPerKilogram: number }
    /** °C a rocket launch adds to the tube. */
    readonly perRocket: number
    /** What the player sees of the heat: wisps of smoke only while the barrel is above `smokeFrom` and for `smokeSeconds` after the last shot, thicker over `smokeSpan` °C; the red glow from `glowFrom` over `glowSpan` °C. */
    readonly visual: {
      readonly smokeFrom: number
      readonly smokeSpan: number
      readonly smokeSeconds: number
      readonly glowFrom: number
      readonly glowSpan: number
    }
    /** The abstract units the Galeria 3D do Arsenal recorded (a fixed amount per case and linear cooling); when present they replace the physical model, so the recorded runs stay reproducible. */
    readonly gallery?: {
      readonly perShot: Readonly<Record<CaseType, number>>
      readonly decayBase: number
      readonly decayPerPoint: number
    }
  }
  /** Each shot in the last `window` seconds raises the noise radius by `step`, up to `cap`. */
  readonly noiseBurst: { readonly step: number; readonly window: number; readonly cap: number }
  /** How thrown and launched explosives fly and bounce. */
  readonly explosives: {
    /** m/s². */
    readonly gravity: number
    /** Fraction of the speed along the surface normal kept (and reversed) in a bounce off the ground. */
    readonly groundRestitution: number
    /** Fraction of the speed along the ground kept after a bounce off the ground. */
    readonly groundFriction: number
    /** Fraction of the speed kept (and reversed) in a bounce off a wall. */
    readonly wallRestitution: number
    /** A timer explosive whose fuse is at least this many seconds is set down lit instead of thrown (a long safety fuse: a delayed trap). */
    readonly placeFuseFrom: number
    /** The wire of a charge set down with the `wire` trigger that does not name one. */
    readonly tripwire: Required<ExplosiveTripwire>
    /**
     * What an impact fuze does when the round hits before it flew its arming distance: `detonate` (default: a launched round always goes off where
     * it lands, however close) or `dud` (the real safety of the fuze: it does not go off and the host decides what the inert round does).
     */
    readonly unarmedImpact: 'detonate' | 'dud'
    /** m/s: a launched impact-fuzed round blocked or stopped below this speed has come to rest on something and goes off; it never lies there live. */
    readonly restSpeed: number
    /** Seconds of flight after which a launched impact-fuzed round that hit nothing goes off by itself (the fuze's self-destruct). */
    readonly selfDestructSeconds: number
  }
  /** Putting accessories on and taking them off. */
  readonly attachments: {
    /** Seconds the work takes, by where it can be done: with the hands, with a tool, at a bench. */
    readonly fitSeconds: Readonly<Record<AttachmentInstall, number>>
    /** Seconds to change between the weapon and the launcher under its barrel. */
    readonly switchSeconds: number
    /** m/s: a bullet slower than this is subsonic (a suppressor mutes it more). */
    readonly speedOfSound: number
  }
  /** Time to raise the weapon to the sights (`base` + `perKg` × mass) and how much worse the hip is: `hipSpread` times the spread when not aiming (1: no difference). */
  readonly aim: {
    readonly base: number
    readonly perKg: number
    readonly hipSpread: number
    /**
     * How much the view closes in while aiming down the iron sights, by weapon category (1 no change): the eye settles on the sights and the field narrows. A fitted optic gives its
     * own magnification instead. A category left out does not zoom.
     */
    readonly ironSightZoom: Readonly<Record<string, number>>
  }
  /** Pulling the trigger of an empty weapon starts its reload by itself. False: it only clicks, and stays empty (a pistol with its slide open) until the player reloads it. What is thrown is not reloaded: the next ones always come to the hand. */
  readonly reloadOnEmpty: boolean
  /**
   * A weapon in each hand: which weapons a body can hold one of in each hand (by `categories`, plus the ids in `weapons`, less the ids in `exclude`), and how much worse each one shoots
   * then (`spread` and `recoil` multiply the one-handed numbers: one hand holds the weapon, none steadies it, and the eye cannot sight two at once).
   */
  readonly dualWield: {
    readonly categories: readonly WeaponCategory[]
    readonly weapons: readonly WeaponId[]
    readonly exclude: readonly WeaponId[]
    readonly spread: number
    readonly recoil: number
    /**
     * Seconds to put one weapon away against the body (tucked in the belt) to free its hand, and as long to take it back: a magazine is changed with the free hand, one weapon after
     * the other, and neither fires meanwhile.
     */
    readonly stowSeconds: number
  }
  /**
   * The hands a weapon takes and where it goes when the hands are wanted for something else (`weaponHandsOf`). A weapon is two-handed by its category (`twoHanded.categories`), its
   * id (`twoHanded.weapons`) or a `two_handed` tag, unless it goes one in each hand (`dualWield`). `slots` names, by category, the place on the body that takes it (`hip` a holster,
   * `back` a sling or back slot), and `weaponSlots` by id over it (null: none); a weapon left out of both has none, and goes to the ground when the hands are needed. The ids in
   * `bare` are the body itself (a kick, a shove, the fists): nothing in the hand, nothing to put away.
   */
  readonly hands: {
    readonly twoHanded: { readonly categories: readonly WeaponCategory[]; readonly weapons: readonly WeaponId[] }
    readonly slots: Readonly<Partial<Record<WeaponCategory, string>>>
    readonly weaponSlots: Readonly<Record<WeaponId, string | null>>
    readonly bare: readonly WeaponId[]
  }
  /** Folding or sliding in the stock: the seconds it takes and what it does to the weapon while it is in. */
  readonly stock: { readonly seconds: number; readonly collapsed: readonly StatModifier[] }
  /**
   * What a round does to flammable fluid it leaks into (a fuel tank, a jerrycan, a gas bottle): it goes into `Shot.ignition` and `Hit.ignition`, and
   * the damage model rolls it against the container (see `IgnitionRules` of `@adatechnology/game-contracts` for the target side: how full it is, the
   * wall, a fire nearby). A plain bullet that goes through only makes a leak.
   */
  readonly ignition: {
    /**
     * Chance, 0 to 1, that the hard part of the round throws a spark that lights the vapour when it goes through STEEL (nothing sparks against a
     * part that is not metal). Built from construction: the chance of the core and the chance of the jacket are independent, so
     * spark = 1 - (1 - core) x (1 - jacket).
     */
    readonly core: Readonly<Record<AmmoCore, number>>
    readonly jacket: Readonly<Record<AmmoJacket, number>>
    /** Chance, 0 to 1, that the flame of the round lights the fluid (any wall): an incendiary composition, a tracer pyrotechnic. */
    readonly flame: { readonly incendiary: number; readonly tracer: number }
  }
  readonly draw: number
  readonly clear: number
  readonly startSafe: boolean
}

/** `in_hand`: one round the shooter already holds is put in (an arrow picked up, nocked on an empty bow): no trip to the body, and the reserve is not touched. */
export type ReloadKind = 'tactical' | 'empty' | 'one_by_one' | 'in_hand'

export type ReloadStageId =
  | 'magazine_out'
  | 'magazine_in'
  | 'charge'
  | 'bolt_open'
  | 'round_in'
  | 'bolt_close'
  | 'pump_cycle'
  | 'lever_cycle'
  | 'cylinder_open'
  | 'cylinder_eject'
  | 'cylinder_load'
  | 'cylinder_close'
  | 'barrels_open'
  | 'casings_eject'
  | 'rounds_in'
  | 'barrels_close'
  | 'cover_open'
  | 'belt_swap'
  | 'cover_close'
  | 'tank_swap'
  | 'tube_drop'
  | 'tube_seat'
  | 'rocket_seat'
  | 'breech_open'
  | 'breech_close'

/** `at` is a fraction (0 to 1) of the whole reload. */
export interface ReloadStage {
  readonly stage: ReloadStageId
  readonly at: number
}

/** Events a weapon emits for a host to animate and play sounds; `at` is the weapon clock in seconds. */
export type WeaponEvent =
  | { type: 'draw'; phase: 'start' | 'end'; at: number }
  | { type: 'shot'; shots: number; rounds: number; mode: FireMode; at: number; suppressed?: boolean }
  | { type: 'misfire'; at: number }
  | { type: 'cycle'; phase: 'start' | 'end'; at: number }
  | { type: 'reload'; phase: 'start' | 'end'; kind: ReloadKind; at: number; /** On `start` of a reload round by round: how many go in. */ rounds?: number }
  | { type: 'reload_stage'; stage: ReloadStageId; at: number }
  | { type: 'feed'; at: number }
  /** With its magazines counted (`carry`): the old one is on the belt again or on the ground, with its number and the rounds left in it. */
  | { type: 'magazine_out'; magazine: Magazine; to: 'belt' | 'ground'; at: number }
  | { type: 'empty'; at: number }
  | { type: 'mode'; mode: FireMode; at: number }
  | { type: 'fault'; fault: FaultId; at: number }
  | { type: 'clear'; fault: FaultId; phase: 'start' | 'end'; at: number }
  | { type: 'safety'; on: boolean; at: number }
  /** The hammer of a revolver is thumbed back (`cocked`, single action) or let down by hand (`false`); a shot always lets it fall. */
  | { type: 'hammer'; cocked: boolean; at: number }
  /**
   * Cooking a throwable: `start` pulls the pin (or the rag of one lit by hand catches), `throw` releases it with `fuse` seconds left, `burst` is the fuse running out while held (`fuse` 0).
   * One lit by hand (`ExplosiveDef.ignition`) first has `light` (the lighting starts, `fuse` its seconds) and, let go before it catches, `out` (nothing thrown).
   */
  | { type: 'cook'; phase: CookPhase; fuse: number; at: number }
  /** An accessory goes on (`fit`), comes off (`remove`) or breaks (`break`, a home-made suppressor). `mount` is where it was. */
  | { type: 'attachment'; action: 'fit' | 'remove' | 'break'; id: AttachmentId; mount: MountKind; at: number }
  /** A light or a laser is turned on or off. */
  | { type: 'toggle'; id: AttachmentId; on: boolean; at: number }
  /** The stock is folded or slid in (`collapsed`) or opened (`extended`). */
  | { type: 'stock'; state: StockState; kind: StockDef['kind']; at: number }
  /** The weapon in the hand changes between the rifle and the launcher under its barrel. */
  | { type: 'underbarrel'; on: boolean; at: number }
