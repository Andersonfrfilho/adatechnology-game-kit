import type * as THREE_NS from 'three'

import { worksByMagazine } from './magazine-gun-actions'
import { ATTACHMENTS, CALIBERS, HANDGUNS, WEAPONS, canFit, longGunOf, magazineGunOf, meleeFamilyOf, muzzleEnergy } from '@adatechnology/game-weapons'
import type { AttachmentDef, FittedAttachment } from '@adatechnology/game-weapons'
import { buildShellCarrier } from './shell-carrier'
import type { EffectSink, Vec3 } from '@adatechnology/game-contracts'
import type { SeamWorld } from '@adatechnology/game-physics'

import type { WeaponAudio } from '../audio'
import { soundProfileOf } from '../audio/reload-sounds'
import { buildWeaponModelById, finishesOf } from '../models'
import type { WeaponFinish } from '../models'
import type { FitAttachmentOptions } from '../models/attachments/fit'
import { buildAccessoryPouch, buildLoaderPouch, buildMagazinePouch, buildPistolHolster } from './carry-gear'
import type { HolsterPlace } from './carry-gear'
import { createWorldEffects } from '../world-effects'
import { cartridgeDrawnOf, speedLoaderOf } from './sidearm-cylinder'
import { createFirearmInHand } from './firearm-in-hand'
import type { FirearmInHand, SupportGrip } from './firearm-in-hand'
import { createMeleeInHand } from './melee-in-hand'
import type { MeleeInHand } from './melee-in-hand'
import type { ItemModels } from '../item-models'

type Side = 'R' | 'L'
export type PouchPlace = 'waist' | 'front' | 'thigh' | 'chest' | 'side'

export interface BodyGunRequest {
  readonly THREE: typeof THREE_NS
  readonly weapon: string
  readonly side: Side
  readonly hands: 1 | 2
  readonly holster: HolsterPlace
  readonly pouch: PouchPlace
  readonly supportGrip?: SupportGrip
  /** It is taken up empty: a pistol's slide stands open. */
  readonly empty?: boolean
  /** The rounds in a revolver (`FirearmInHandOptions.rounds`). */
  readonly rounds?: number
  readonly finish?: string
  /** The stock on a gun made with more than one, by its accessory's id. */
  readonly stock?: string
  /** The accessory in the place of its own forend (`forendOf`). */
  readonly forend?: FittedAttachment
  /** The thigh's holster hangs lower, under another on the hip of that side. */
  readonly low?: boolean
  /** Its pouch does not fill again by itself: with the last magazine used there is no more to put in. */
  readonly counted?: boolean
  /** Fibre-optic sights instead of its own. */
  readonly sights?: 'fiber'
}

/** A gun for a body to hold and what it is carried in, each to be hung on the body's socket of that name. */
export interface BodyGun {
  readonly tool: FirearmInHand
  /** The hands change its magazine, rack, holster and draw it (`tool.act`); false: it is only held and fired. */
  readonly works: boolean
  /** Its contract takes both hands (`LONG_GUNS.hands`). */
  readonly bothHands: boolean
  /** Rounds go into it one at a time, each fetched from the belt (`LONG_GUNS.feed`); null: not so. */
  readonly feed: 'tube' | null
  readonly holster: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  readonly pouch: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  /** The bandoliers of shells on the chest of a long gun's bearer. */
  readonly bandolier?: { readonly socket: string; readonly root: THREE_NS.Object3D }
  /** Where its light, its suppressor and the like are kept; null for a gun that takes none. */
  readonly kit: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  dispose(): void
}

/**
 * The guns of the bodies that hold them (`createFirearmInHand` with its holster and pouch), and which one the player's body shows now. The weapons module follows the one shown
 * (`WeaponFxHands.bodyGun`) and lends its sounds and how far it aims; whoever poses the body makes the guns and shows one.
 */
export interface BodyGuns {
  create(request: BodyGunRequest): BodyGun | null
  show(gun: BodyGun | null, /** The other hand's, one of a pair. */ off?: boolean): void
  /** A hand weapon on the body (`createMeleeInHand`), the one the player shows until it is disposed; null: the id is none. */
  wield(request: { readonly THREE: typeof THREE_NS; readonly weapon: string; readonly side: Side }): { readonly tool: MeleeInHand; dispose(): void } | null
  /** The hand weapon the player's body shows now. */
  readonly wielded: MeleeInHand | null
  readonly shown: BodyGun | null
  readonly shownOff: BodyGun | null
  finishesOf(weapon: string): readonly string[]
  /** The gun takes both hands (`LONG_GUNS.hands`), asked before one is made. */
  bothHands(weapon: string): boolean
  /** The hand holds the gun another way with this stock than with the one before it (absent: the one it is born with). */
  regrips(weapon: string, stock: string, before: string | undefined): boolean
  /** What is in the place of a gun's own forend among what is on it, which the support hand holds another way; undefined: nothing. */
  forendOf(parts: readonly { readonly id: string; readonly mount: string }[]): FittedAttachment | undefined
  /** What a menu calls a weapon, and whether it is fed round by round (a tube), with no magazine to spare. */
  called(weapon: string): { readonly name: string; readonly loose: boolean }
  /** The handguns a menu offers, by name: the real ones, not the generic guns that stand for a calibre. */
  handguns(): readonly { readonly id: string; readonly name: string; /** It goes in a holster on the ankle too. */ readonly ankle: boolean }[]
  /** What is heard and seen of a gun someone else fires, `distance` metres away: with `seen`, its flash and its case too. */
  report(weapon: string, distance: number, seen?: { readonly origin: Vec3; readonly direction: Vec3; readonly effects: EffectSink | undefined }): void
  /** What the bodies round a gun sound like (`HAND_SOUNDS`): a blow on the wrist, hands that seize it, a shield against someone, a gun on the ground. */
  hear(what: 'blow' | 'seized' | 'let_go' | 'shield_bash' | 'shield_clash' | 'pistol_whip' | 'gun_lands'): void
  /** How far the right button has the sights to the eye, 0..1. */
  aim(): number
  /** The weapons module lends what it has; null when it goes. */
  lend(host: { /** The physics world what the hands let go of falls in. */ readonly loose?: SeamWorld; readonly audio: () => WeaponAudio | null; readonly aim: () => number; readonly surface: () => string | undefined; /** What drawing the accessories of a gun needs (the ray of a laser, the lights). */ readonly drawing?: () => FitAttachmentOptions } | null): void
}

const POUCH_SOCKET: Readonly<Record<PouchPlace, string>> = { waist: 'pouchWaist', front: 'pouchFront', thigh: 'pouchThigh', chest: 'pouchChest', side: 'pouchSide' }

const CATALOGUE: ReadonlyMap<string, AttachmentDef> = new Map(ATTACHMENTS.map((def) => [def.id, def]))
/** The accessories a weapon takes. */
const takenBy = (weapon: string): readonly AttachmentDef[] => {
  const def = WEAPONS.find(({ id }) => id === weapon)
  const action = def?.action
  const caliber = (action?.kind === 'firearm' ? CALIBERS.find(({ id }) => id === action.caliber) : undefined) ?? null
  return def ? ATTACHMENTS.filter((part) => canFit(def, part, [], { caliber, catalogue: CATALOGUE }).ok) : []
}

const takesBoth = (weapon: string): boolean => longGunOf(weapon)?.hands === 2

export const createBodyGuns = ({ items }: { /** The item models that draw a hand weapon (`itemModels` of game-items-three). */ readonly items?: ItemModels } = {}): BodyGuns => {
  const caliberOf = (weapon: string) => {
    const def = WEAPONS.find(({ id }) => id === weapon)
    return def?.action.kind === 'firearm' ? CALIBERS.find(({ id }) => id === (def.action as { readonly caliber: string }).caliber) : undefined
  }
  const worldEffects = createWorldEffects({ caseTypeOf: (weapon) => caliberOf(weapon)?.caseType })
  let lent: Parameters<BodyGuns['lend']>[0] = null
  let shown: BodyGun | null = null
  let shownOff: BodyGun | null = null
  let wielded: MeleeInHand | null = null
  return {
    create({ THREE, weapon, side, hands, holster: place, pouch: pouchPlace, supportGrip, finish, stock, forend, sights, empty, rounds, counted = false, low = false }) {
      const model = buildWeaponModelById(THREE, weapon, { worn: 'separate' })
      if (!model) return null
      const { family, mag, slide } = model.parts
      const other: Side = side === 'R' ? 'L' : 'R'
      const loader = family === 'revolver' ? speedLoaderOf(THREE, model, weapon) : null
      const cartridge = cartridgeDrawnOf(weapon)
      const carrier = longGunOf(weapon) && cartridge ? buildShellCarrier(THREE, cartridge, side) : undefined
      const sidearm = (family === 'pistol' && Boolean(mag && slide)) || loader !== null
      /** A long gun fed by magazines whose hands are written (`magazine-gun-actions.ts`). */
      const fed = hands === 2 && !sidearm && !carrier && magazineGunOf(weapon) !== null && worksByMagazine(model)
      const works = sidearm || fed || carrier !== undefined
      const holster = sidearm ? buildPistolHolster(THREE, weapon, side, place) : undefined
      // a long gun's magazine is taken by its base from above, the palm to the body: it lies the other way round from a handgun's
      const pouch = loader ? buildLoaderPouch(THREE, loader) : sidearm || fed ? buildMagazinePouch(THREE, weapon, { hand: fed ? side : other }) : undefined
      const magazines = (pouch?.homes ?? []).map((home) => {
        const spare = (loader?.group ?? mag!).clone()
        spare.position.copy(home.position)
        spare.quaternion.copy(home.quaternion)
        pouch!.root.add(spare)
        return spare
      })
      const taken = works ? takenBy(weapon) : []
      const kit = pouch && sidearm && hands === 2 && taken.some(({ kind }) => kind !== 'magazine') ? buildAccessoryPouch(THREE) : undefined
      const kitSocket = `kit${other}`
      // on the ankle it is on the inner side of the other leg: that one is ahead when the body kneels for it
      const holsterSocket = `${place}${low && place === 'thigh' ? 'Low' : ''}${place === 'ankle' ? other : side}`
      const pouchSocket = `${POUCH_SOCKET[pouchPlace]}${other}`
      const profile = soundProfileOf(weapon, family)
      const tool = createFirearmInHand({
        THREE,
        weapon,
        side,
        hands,
        ...(supportGrip ? { supportGrip } : {}),
        ...(empty ? { empty } : {}),
        ...(rounds === undefined ? {} : { rounds }),
        ...(sights ? { sights } : {}),
        ...(stock && CATALOGUE.get(stock)?.stock ? { stock: CATALOGUE.get(stock)!.stock! } : {}),
        ...(forend ? { forend } : {}),
        ...(finish && (finishesOf(weapon) as readonly string[]).includes(finish) ? { finish: finish as WeaponFinish } : {}),
        accessories: { defs: taken, drawing: () => lent?.drawing?.() ?? { catalogue: CATALOGUE } },
        loose: () => lent?.loose ?? null,
        ...(carrier ? { carrier: { socket: pouchSocket, homes: carrier.homes, shells: carrier.shells, order: carrier.order, bandolier: carrier.bandolier.socket } } : {}),
        sound: (id, { lead, speed }) => {
          const audio = lent?.audio()
          const surface = lent?.surface()
          const landed = { ...(surface ? { surface } : {}), ...(speed === undefined ? {} : { speed }) }
          if (id === 'casing_lands') audio?.casing({ caseType: caliberOf(weapon)?.caseType ?? 'pistol', ...landed })
          else if (id === 'magazine_lands') audio?.thud(landed)
          else audio?.cue(id, profile, lead)
        },
        carry: {
          ...(holster ? { holster: { socket: holsterSocket, place, gun: holster.gun, get clear() { return holster.clear }, out: holster.out, suit: holster.suit } } : {}),
          ...(pouch ? { pouch: { socket: pouchSocket, homes: pouch.homes, clear: pouch.clear, magazines, endless: !counted } } : {}),
          ...(kit ? { kit: { socket: kitSocket, floor: kit.floor, clear: kit.clear } } : {}),
        },
      })
      return {
        tool,
        works,
        bothHands: takesBoth(weapon),
        feed: longGunOf(weapon)?.feed ?? null,
        holster: holster ? { socket: holsterSocket, root: holster.root } : null,
        pouch: pouch ? { socket: pouchSocket, root: pouch.root } : carrier ? { socket: pouchSocket, root: carrier.root } : null,
        kit: kit ? { socket: kitSocket, root: kit.root } : null,
        ...(carrier ? { bandolier: carrier.bandolier } : {}),
        dispose() {
          tool.dispose()
          holster?.dispose()
          pouch?.dispose()
          carrier?.dispose()
          kit?.dispose()
        },
      }
    },
    called: (weapon) => ({ name: WEAPONS.find(({ id }) => id === weapon)?.name ?? weapon, loose: longGunOf(weapon)?.feed === 'tube' }),
    handguns: () => WEAPONS.filter((def) => def.id in HANDGUNS && Boolean(def.archetype) && !def.offMenu).map(({ id, name = id }) => ({ id, name, ankle: HANDGUNS[id]!.size === 'compact' })),
    report(weapon, distance, seen) {
      const def = WEAPONS.find(({ id }) => id === weapon)
      const caliber = caliberOf(weapon)
      if (def && caliber) lent?.audio()?.shot(muzzleEnergy(caliber), def.category, { caliber, distance, space: 'outdoor' })
      if (seen) worldEffects.handle({ type: 'shot', weapon, shots: 1, recoil: [0, 0], origin: seen.origin, direction: seen.direction }, seen.effects)
    },
    hear: (what) => void lent?.audio()?.cue(what),
    show(gun, off = false) {
      if (off) shownOff = gun
      else shown = gun
    },
    wield({ THREE, weapon, side }) {
      const def = WEAPONS.find(({ id }) => id === weapon)
      if (def?.action.kind !== 'melee' || !meleeFamilyOf(weapon)) return null
      const tool = createMeleeInHand({ THREE, def, side, hands: 1, ...(items ? { items } : {}) })
      wielded = tool
      return {
        tool,
        dispose() {
          if (wielded === tool) wielded = null
          tool.dispose()
        },
      }
    },
    get wielded() {
      return wielded
    },
    get shownOff() {
      return shownOff
    },
    get shown() {
      return shown
    },
    finishesOf,
    bothHands: takesBoth,
    regrips(weapon, stock, before = WEAPONS.find(({ id }) => id === weapon)?.fitted?.find(({ mount }) => mount === 'stock')?.id) {
      const gripOf = (id: string | undefined) => (id ? CATALOGUE.get(id)?.stock?.grip : undefined)
      return gripOf(stock) !== gripOf(before)
    },
    forendOf: (parts) => (parts as readonly FittedAttachment[]).find(({ id }) => CATALOGUE.get(id)?.replaces === 'forend'),
    aim: () => lent?.aim() ?? 0,
    lend(host) {
      lent = host
    },
  }
}
