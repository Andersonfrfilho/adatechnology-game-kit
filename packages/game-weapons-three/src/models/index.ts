import { handgunOf, magazineGunOf } from '@adatechnology/game-weapons'
import { markKitOrigin } from '@adatechnology/game-contracts'
import type * as THREE_NS from 'three'
import { WEAPONS } from '@adatechnology/game-weapons'
import data from '../data/models.json'
import { buildBow } from './bow'
import { buildBreakAction } from './break-action'
import { buildBreakLauncher } from './break-launcher'
import { deriveFrames } from './attachments/mount-frames'
import { boreIn } from './muzzle-bore'
import { buildBullpup } from './bullpup'
import { coatOf, finishesOf } from './finishes'
import type { WeaponFinish } from './finishes'
import { modelKit } from './kit'
import { copiedModel } from './model-copy'
import type { ModelKit } from './kit'
import { buildLauncher } from './launcher'
import { buildStandaloneLauncher } from './launcher-standalone'
import { buildMgl } from './launcher-mgl'
import { buildM134 } from './m134'
import { buildM2 } from './m2'
import { buildM249 } from './mg-m249'
import { buildM60 } from './mg-m60'
import { buildMag } from './mg-mag'
import { buildMg42 } from './mg-mg42'
import { buildPkm } from './mg-pkm'
import { buildP90 } from './p90'
import { buildPs90 } from './ps90'
import { joinParts } from './join-parts'
import { partRegistry } from './part-registry'
import { buildPistol } from './pistol'
import { buildRevolver } from './revolver'
import { buildRifle } from './rifle'
import { buildAa12 } from './shotgun-aa12'
import { buildSaiga } from './shotgun-saiga'
import { buildKsg } from './shotgun-ksg'
import { buildM4 } from './shotgun-m4'
import { buildSpas } from './shotgun-spas'
import { buildKar98 } from './rifle-kar98'
import { buildM24 } from './rifle-m24'
import { buildVss } from './rifle-vss'
import { addHandgunLevers } from './handgun-levers'
import { buildSlingshot } from './slingshot'
import { buildM4a1 } from './rifle-m4a1'
import { buildRpk } from './rifle-rpk'
import { buildMp5 } from './smg-mp5'
import { buildMp40 } from './smg-mp40'
import { buildMp9 } from './smg-mp9'
import { buildPpsh } from './smg-ppsh'
import type { BuiltModel, ModelOptions, ModelParts, StockStyle, WeaponModel } from './types'

export type { ModelFamily, ModelOptions, ModelParts, WeaponModel } from './types'

/** One weapon of the gallery as `data/models.json` keeps it: the builder, the measures in mm and the builder's options. */
export interface ModelEntry {
  readonly builder: 'pistol' | 'revolver' | 'rifle' | 'bullpup' | 'p90' | 'break' | 'breakLauncher' | 'm2' | 'm134' | 'launcher' | 'standaloneLauncher' | 'bow' | 'slingshot' | 'mp5' | 'm4a1' | 'mp40' | 'mp9' | 'ps90' | 'ppsh' | 'kar98' | 'm24' | 'mg42' | 'mag' | 'pkm' | 'm60' | 'rpk' | 'm249' | 'vss' | 'mgl' | 'saiga' | 'aa12' | 'ksg' | 'm4' | 'spas'
  readonly caliber: string
  readonly length: number
  readonly barrel: number
  readonly options: ModelOptions
  readonly variantOf?: string
}

export const MODEL_ENTRIES: Readonly<Record<string, ModelEntry>> = data as Record<string, ModelEntry>

/**
 * The model each generic archetype wears: the one of the first brand weapon (lowest id) that points to it with `archetype` and fires the same way (a rocket launcher that points to
 * `shotgun_pump_12` does not lend its tube to the shotgun), a weapon of its own before a variant of another (`variantOf`): a variant added later never changes what the generic looks like.
 * An archetype nothing points to, the melee weapons and the bow keep their simple prop.
 */
export const ARCHETYPE_MODELS: Readonly<Record<string, string>> = (() => {
  const actionOf = new Map(WEAPONS.map((def) => [def.id, def.action.kind]))
  const chosen: Record<string, string> = {}
  const order = (def: (typeof WEAPONS)[number]): string => `${def.variantOf ? 1 : 0}${def.id}`
  for (const def of [...WEAPONS].sort((a, b) => (order(a) < order(b) ? -1 : 1))) {
    const { archetype } = def
    if (!archetype || !(def.id in MODEL_ENTRIES) || archetype in MODEL_ENTRIES || archetype in chosen) continue
    if (actionOf.get(archetype) === def.action.kind) chosen[archetype] = def.id
  }
  return chosen
})()

const BUILDERS: Record<ModelEntry['builder'], (kit: ModelKit, options: ModelOptions) => BuiltModel> = {
  pistol: buildPistol,
  revolver: buildRevolver,
  rifle: buildRifle,
  saiga: buildSaiga,
  aa12: buildAa12,
  ksg: buildKsg,
  m4: buildM4,
  spas: buildSpas,
  bullpup: buildBullpup,
  p90: (kit) => buildP90(kit),
  break: buildBreakAction,
  breakLauncher: buildBreakLauncher,
  m2: (kit) => buildM2(kit),
  m134: (kit) => buildM134(kit),
  launcher: buildLauncher,
  standaloneLauncher: buildStandaloneLauncher,
  bow: buildBow,
  slingshot: (kit) => buildSlingshot(kit),
  mp5: buildMp5,
  m4a1: buildM4a1,
  mp40: buildMp40,
  mp9: buildMp9,
  ps90: buildPs90,
  ppsh: buildPpsh,
  kar98: buildKar98,
  m24: buildM24,
  mg42: buildMg42,
  mag: buildMag,
  pkm: buildPkm,
  m60: buildM60,
  rpk: buildRpk,
  m249: buildM249,
  vss: buildVss,
  mgl: buildMgl,
}

/** Builders of long guns whose still pieces are joined by material, as a handgun's are: they draw many small ones. */
const JOINED: ReadonlySet<ModelEntry['builder']> = new Set(['ksg', 'm4', 'spas', 'mp5', 'm4a1', 'm249', 'mg42', 'mag', 'pkm', 'm60', 'rpk', 'm24'])

/** Builders whose model is drawn at its real size: it is only moved so that its rear is at the origin, not stretched to a length along x. */
const UNSTRETCHED: ReadonlySet<ModelEntry['builder']> = new Set(['launcher', 'standaloneLauncher', 'bow', 'slingshot'])

const nameParts = (parts: ModelParts): void => {
  for (const [name, part] of partRegistry(parts)) part.name = name
}

/** Stretches the model along x to the real length of the weapon (the page's `fitLength`) and puts its rear at the origin. */
const fitLength = (kit: ModelKit, inner: THREE_NS.Group, lengthMetres: number): THREE_NS.Group => {
  const box = new kit.THREE.Box3().setFromObject(inner)
  const factor = lengthMetres / (box.max.x - box.min.x)
  inner.scale.x = factor
  inner.position.x = -box.min.x * factor
  const root = kit.group()
  root.add(inner)
  return root
}

export const hasWeaponModel = (id: string): boolean => id in MODEL_ENTRIES || id in ARCHETYPE_MODELS

export { finishesOf }
export type { WeaponFinish }

/** `worn: 'separate'` leaves the pack a body wears (the tanks of a flamethrower) out of the model, for the hands to hold the gun alone; the default hangs it on the gun. */
export interface BuildWeaponModelOptions {
  readonly worn?: 'attached' | 'separate'
  /** The finish of a gun made in more than one (`finishesOf`); the default is the one the catalogue draws. */
  readonly finish?: WeaponFinish
  /** The stock on a gun that comes with more than one (`ModelParts.stockSwap`), in place of its factory's. */
  readonly stock?: StockStyle
  /** Fibre-optic sights put on a handgun instead of its own: a red end on the post, green ones at the rear. */
  readonly sights?: 'fiber'
  /** Every piece its own mesh, as its builder drew it, for a check of each of them; the default joins what does not move (`joinParts`). */
  readonly apart?: boolean
}

/** The gallery model of a weapon (or of the brand weapon an archetype wears, see `ARCHETYPE_MODELS`), long axis along +x, rear at the origin; undefined for melee, throwables and what nothing drew. */
export function buildWeaponModelById(THREE: typeof THREE_NS, id: string, options: BuildWeaponModelOptions = {}): WeaponModel | undefined {
  const entry = MODEL_ENTRIES[ARCHETYPE_MODELS[id] ?? id]
  if (!entry) return undefined
  const kit = modelKit(THREE)
  // a handgun's nodes, parts and materials are all plain to copy; `apart` is a check's, made afresh
  if (handgunOf(id) && !options.apart) return copiedModel(kit, JSON.stringify([id, options.finish, options.sights, options.worn]), () => buildEntry(kit, id, entry, options))
  return buildEntry(kit, id, entry, options)
}

const buildEntry = (kit: ModelKit, id: string, entry: ModelEntry, options: BuildWeaponModelOptions): WeaponModel => {
  const { THREE } = kit
  // the kit is shared: what one gun is given is not left on the next
  kit.ironSights = options.sights
  const modelOptions: ModelOptions = { L: entry.length, B: entry.barrel, cal: entry.caliber, ...entry.options }
  if (modelOptions.chambers && id in ARCHETYPE_MODELS) modelOptions.chambers = 6 // a generic weapon holds six, not the brand's capacity
  const coat = options.finish && coatOf(id, options.finish)
  if (coat) modelOptions.coat = coat
  if (options.stock) Object.assign(modelOptions, { cabo: options.stock.grip, finish: options.stock.finish })
  if (options.worn === 'separate') modelOptions.separateWorn = true
  const contract = handgunOf(id)
  if (contract?.cylinder) modelOptions.cylinder = contract.cylinder
  const built = BUILDERS[entry.builder](kit, modelOptions)
  if (contract) addHandgunLevers(kit, built, contract)
  nameParts(built.parts)
  let root: THREE_NS.Group
  if (UNSTRETCHED.has(entry.builder)) {
    root = kit.group()
    root.add(built.group)
    built.group.position.x = -new THREE.Box3().setFromObject(built.group).min.x
  } else root = fitLength(kit, built.group, entry.length / 1000)
  if ((contract || JOINED.has(entry.builder)) && !options.apart) joinParts(kit, built.group, built.parts, JSON.stringify([ARCHETYPE_MODELS[id] ?? id, modelOptions, options.finish, options.sights]))
  root.name = id
  const positions = built.parts.selectorStep === undefined ? undefined : magazineGunOf(ARCHETYPE_MODELS[id] ?? id)?.selector?.positions
  if (positions) built.parts.selectorPositions = positions
  markKitOrigin(root, { owner: 'game-weapons-three', kind: 'weapon', id })
  const model: WeaponModel = { id, root, inner: built.group, parts: built.parts }
  if (!built.parts.frames) built.parts.frames = deriveFrames(THREE, model)
  built.parts.bore = boreIn(entry.caliber, built.parts.frames.barrelRadius)
  return model
}
