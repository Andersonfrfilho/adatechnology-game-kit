import type * as THREE_NS from 'three'
import type { WeaponDef } from '@adatechnology/game-weapons'

import { drawItemWeapon } from './item-weapon-draw'
import type { BladeEdge, WeaponGrips } from './item-weapon-draw'
import { DEFAULT_ITEM_MODELS } from './item-models'
import type { ItemModels } from './item-models'
import { buildExplosiveModel, hasExplosiveModel } from './models/explosives'
import { buildProp, weaponProp } from './props'

/** How a weapon is drawn from an item model of game-items-three: the item (default the weapon id), and the turns the laying-down rule gets wrong. */
export interface WeaponItemModel {
  /** Catalog id of the item model; the weapon id when absent. */
  readonly item?: string
  /** Quarter turns about y after the long axis is laid along x (a crossbow's stock is shorter than its limbs). */
  readonly turn?: number
  /** Quarter turns about z after `turn`, standing the item on its edge (the brass knuckles are worn with the rings facing forward). */
  readonly roll?: number
  /** Turn it end for end after the head is found (the head is the narrow end: a knife's blade, a screwdriver's tip, an extinguisher's nozzle). */
  readonly flip?: boolean
  /**
   * Where a blade's edge is (`BladeEdge`): the way it faces in the item model's own frame, before it is laid down (the axe's bit drawn to +x), or for a blade curved along its length
   * the side of the curve, read from the model (a katana's and a machete's edge on the outside, `convex`). The weapon is drawn with that edge toward +z, the edge every hold and blow
   * of the kit leads with. Absent on a tool with no edge (a club, a hammer, a pickaxe's two points).
   */
  readonly edge?: BladeEdge
  /** Where the hands close on a long tool (both hands on a shovel's shaft); one hand on its handle when absent. */
  readonly grips?: WeaponGrips
}

// the weapons whose item has another id, or that the laying-down rule turns the wrong way
export const SHIPPED_WEAPON_ITEM_MODELS: ReadonlyArray<readonly [string, WeaponItemModel]> = [
  ['wrench', { item: 'adjustable_wrench' }],
  ['extinguisher', { item: 'fire_extinguisher', flip: true }],
  ['blowtorch', { item: 'gas_torch', flip: true }],
  ['crossbow', { turn: 1 }],
  // the edge of each blade, where its item model draws it (`edge`): a knife's on the side whose line rises to the point (the belly; the spine drops or is clipped to it), a cleaver's
  // on the long side away from its handle and its thick spine, a sickle's on the inside of the hook, on the side the hook reaches (the inside of its curve, where a katana's or a
  // machete's is on the outside: its hook turns back on itself, so the side is given, not read from the curve)
  ['knife', { flip: true, edge: [0, 0, -1] }],
  ['tactical_knife', { edge: [0, 0, -1] }],
  ['meat_cleaver', { flip: true, edge: [0, 0, 1] }],
  ['sickle', { edge: [0, 0, 1] }],
  ['screwdriver', { flip: true }],
  // the Itens do Vale Cinzento hammer is a claw hammer: the head and the two-pronged claw
  ['claw_hammer', { item: 'hammer' }],
  // a shovel is held in both hands: the right on the grip at the end of the shaft, the left 27 cm down the shaft (within the arm's reach from the hold, with the shaft through the fist)
  ['shovel', { grips: { handle: -0.46, support: -0.22, round: true } }],
  // the blade of the KA-BAR and of the katana is the narrow end of the lying item, so the head is turned to +x; the katana is held with both hands on its long handle (the left 11 cm behind the right: 0.1122 of its 0.98 m; carried 15 cm apart, still under the guard); the brass knuckles lie with the ring row across the strike
  ['kabar', { flip: true, edge: [0, 0, -1] }],
  ['katana', { flip: true, edge: 'convex', grips: { handle: -0.35, support: -0.4622, rest: -0.31 } }],
  ['brass_knuckles', { turn: 1, roll: 1, grips: { handle: -0.35, handleAt: [-0.045, 0.03] } }],
  // a club is swung with both hands at the knob end as a batter holds it: the left hand below at the knob, the right just above it. A sledgehammer swung level is held the same way:
  // with the right hand 20 cm up the haft, the 20 cm below it went through the hips on the backswing. Carried between blows the right hand is up the haft (`rest`), two fists
  // apart, as one carries a bat or a sledgehammer (owner, 2026-12-08): 25 cm on a bat or a pipe (0.29 of 0.86 m), 26 cm on a sledgehammer (0.29 of 0.9 m: farther up, the right arm no longer reaches it at rest), 20 cm on a crowbar. Bats, pipes, the crowbar and a shovel are round where the hands close (`round`): the shaft turns in the fist; an axe's or a sledgehammer's oval haft does not
  ['baseball_bat', { grips: { handle: -0.3, support: -0.41, rest: -0.12, round: true } }],
  ['nail_bat', { grips: { handle: -0.3, support: -0.41, rest: -0.12, round: true } }],
  ['iron_pipe', { grips: { handle: -0.29, support: -0.41, rest: -0.1, round: true } }],
  ['crowbar', { grips: { handle: -0.3, support: -0.42, rest: -0.15, round: true } }],
  ['sledgehammer', { grips: { handle: -0.31, support: -0.42, rest: -0.13 } }],
  // an axe and a pickaxe held upright in both hands (owner, 2026-12-08): the left low at the base of the haft, the right a forearm higher up it; the axe carried with the right
  // hand farther up still, 22 cm from the left (`rest`; higher, the head stood over the first-person view), so seen from the right side the near fist does not hide the far one
  ['axe', { edge: [1, 0, 0], grips: { handle: -0.2, support: -0.44, rest: -0.13 } }],
  ['pickaxe', { grips: { handle: -0.22, support: -0.44 } }],
  // held in one hand, or in two by the player's choice (`MELEE_GRIPS` `either`): the left at the base, the right a hand's width (about 9 cm) above it; in one hand the right takes the base
  ['machete', { edge: 'convex', grips: { handle: -0.27, support: -0.42 } }],
  ['hatchet', { edge: [0, 0, -1], grips: { handle: -0.14, support: -0.39 } }],
  ['hammer', { grips: { handle: -0.14, support: -0.38 } }],
  // the police baton is a side-handle baton (a tonfa): its model marks the handle the fist closes on (`holdPart`), and the drawing lays it by that handle (`laySideHandle`), no grip here
  // a spear is thrust with both hands on the shaft, a forearm apart
  ['improvised_spear', { grips: { handle: -0.35, support: -0.12 } }],
]

/** The weapons whose item model has another id or turns another way, with the draw that reads them: one set, with no other set sharing it. */
export interface WeaponProps {
  /** Draws a weapon the gallery did not model with an item model of game-items-three (a game adds its own or corrects one; `null` keeps the low-poly prop). */
  register(weaponId: string, model: WeaponItemModel | null): void
  /** The override of a weapon, if the set has one. */
  get(weaponId: string): WeaponItemModel | undefined
  /** The item model of game-items-three that draws a weapon, or undefined when there is none. */
  itemModelOf(weaponId: string, items?: ItemModels): string | undefined
  /** `buildItemWeaponModel` with this set's overrides. */
  buildItemModel(THREE: typeof THREE_NS, def: Pick<WeaponDef, 'id'>, items?: ItemModels): THREE_NS.Group | undefined
  /** `buildWeaponModel` with this set's overrides. */
  buildModel(THREE: typeof THREE_NS, def: WeaponModelDef, items?: ItemModels): THREE_NS.Group
}

/** What a weapon model is drawn from: the id, the category and mass of the low-poly prop, and the action that names a throwable's explosive. */
export type WeaponModelDef = Pick<WeaponDef, 'id' | 'category' | 'mass'> & Partial<Pick<WeaponDef, 'action'>>

/** The gallery model of the explosive a throwable carries (the frag grenade's M67, the molotov, the dynamite...), or undefined for any other weapon. */
/** Whether the gallery drew the explosive a throwable carries. */
export const hasThrowableModel = (def: Partial<Pick<WeaponDef, 'action'>>): boolean => def.action?.kind === 'throwable' && def.action.explosive !== undefined && hasExplosiveModel(def.action.explosive)

export const buildThrowableModel = (THREE: typeof THREE_NS, def: Partial<Pick<WeaponDef, 'action'>>): THREE_NS.Group | undefined =>
  def.action?.kind === 'throwable' && def.action.explosive !== undefined ? buildExplosiveModel(THREE, def.action.explosive) : undefined

export const weaponPropsOver = (models: Map<string, WeaponItemModel>): WeaponProps => {
  const itemModelOf = (weaponId: string, items?: ItemModels): string | undefined => {
    const id = models.get(weaponId)?.item ?? weaponId
    return id && (items ?? DEFAULT_ITEM_MODELS).has(id) ? id : undefined
  }
  const buildItemModel = (THREE: typeof THREE_NS, def: Pick<WeaponDef, 'id'>, items?: ItemModels): THREE_NS.Group | undefined => {
    const itemId = itemModelOf(def.id, items)
    if (!itemId) return undefined
    const model = models.get(def.id)
    return drawItemWeapon({ THREE, def, items, itemId, turn: model?.turn ?? 0, roll: model?.roll ?? 0, flip: model?.flip === true, edge: model?.edge, grips: model?.grips })
  }
  return {
    register: (weaponId, model) => void models.set(weaponId, model ?? { item: '' }),
    get: (weaponId) => models.get(weaponId),
    itemModelOf,
    buildItemModel,
    buildModel: (THREE, def, items) => buildItemModel(THREE, def, items) ?? buildThrowableModel(THREE, def) ?? buildProp(THREE, weaponProp(def)),
  }
}

let defaultProps: WeaponProps | undefined

/** The set behind `registerWeaponItemModel`, `itemModelOfWeapon`, `buildItemWeaponModel` and `buildWeaponModel`, created on first use. */
export const defaultWeaponProps = (): WeaponProps => (defaultProps ??= weaponPropsOver(new Map(SHIPPED_WEAPON_ITEM_MODELS)))

/** @deprecated use `createWeaponProps(...).register`. */
export const registerWeaponItemModel = (weaponId: string, model: WeaponItemModel | null): void => defaultWeaponProps().register(weaponId, model)

/** The item model of game-items-three that draws a weapon (`baseball_bat`, `axe`, `fire_extinguisher`...), or undefined when there is none. @deprecated use `createWeaponProps(...).itemModelOf`. */
export const itemModelOfWeapon = (weaponId: string, items?: ItemModels): string | undefined => defaultWeaponProps().itemModelOf(weaponId, items)

/**
 * A weapon the gallery did not draw, with the team's item model (Itens do Vale Cinzento: the bat, the axe, the machete, the extinguisher...): its long axis turned
 * along +x and laid flat, the wider end (the head) at +x unless `registerWeaponItemModel` says otherwise, the origin at the bottom centre, an empty `handle` at the narrow end where the hand closes. Undefined
 * when `items` (the item models of game-items-three, lent by the host; default `itemModels` there) has none of it.
 * @deprecated use `createWeaponProps(...).buildItemModel`.
 */
export const buildItemWeaponModel = (THREE: typeof THREE_NS, def: Pick<WeaponDef, 'id'>, items?: ItemModels): THREE_NS.Group | undefined => defaultWeaponProps().buildItemModel(THREE, def, items)

/** The model of a weapon for the hands or a shelf: the team's item model when the kit has one (`buildItemWeaponModel`), the gallery model of a throwable's explosive, the low-poly prop the counters show otherwise. @deprecated use `createWeaponProps(...).buildModel`. */
export const buildWeaponModel = (THREE: typeof THREE_NS, def: WeaponModelDef, items?: ItemModels): THREE_NS.Group => defaultWeaponProps().buildModel(THREE, def, items)
