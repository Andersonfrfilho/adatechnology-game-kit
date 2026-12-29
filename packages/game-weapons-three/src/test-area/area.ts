import type { BodyGuns } from '../fx/body-guns'
import type * as THREE_NS from 'three'
import type { AreaPlacement, BenchChange, DeferredQueue, DeferredQueueOptions, DestructibleSpec, HandTargets, HostLiquid, HostTool, ModuleArea, ModuleControl, ModuleHost, ModuleLayer, ModuleMetric, ReachTrialOf, TestableItem, TestableModule, Vec3 } from '@adatechnology/game-contracts'
import type { EngineSink } from '@adatechnology/game-audio'
import { markKitOrigin } from '@adatechnology/game-contracts'
import { SHIELDS, createArsenal, genericWeapons, roundsToWarningOf } from '@adatechnology/game-weapons'
import type { Arsenal, ShieldId, WeaponDef } from '@adatechnology/game-weapons'
import { furnitureSpec } from '@adatechnology/game-floorplan-three'
import { isPhysicsServices } from '@adatechnology/game-physics'
import { isLightBudget, isRenderPools } from '@adatechnology/game-render-three'
import { createAccessoryBench, accessoryControls, accessoryLayers, accessoryMetrics } from './accessory-bench'
import { accessoryTextOf } from './accessory-text'
import { SHOWCASE, SHOWCASE_PEDESTAL_ID, createWeaponShowcase, showcaseControls, showcasePedestalItem } from './showcase'
import { showcaseTextOf } from './showcase-text'
import { createWeaponAudio } from '../audio'
import type { WeaponAudio, WeaponSampleOptions } from '../audio'
import { createWeaponFx } from '../fx'
import { createHolsteredWeapons } from '../fx/holstered'
import type { WeaponFx } from '../fx'
import { createLaserRaycast } from '../laser-raycast'
import { ARCHETYPE_MODELS, hasWeaponModel } from '../models'
import { buildShieldModel, shieldItemId, shieldSpec } from '../models/shield'
import type { AttachmentModelRegistry } from '../models/attachments/types'
import { buildModeledProp, buildTripodMountedProp, modeledPropSpec } from '../modeled-prop'
import { BODY_ACTIONS, buildProp, weaponProp } from '../props'
import { defaultWeaponProps, hasThrowableModel } from '../weapon-item-model'
import type { WeaponProps } from '../weapon-item-model'
import type { ItemModels } from '../item-models'
import type { WeaponProp } from '../props'
import { DEFAULT_THUMBNAIL_BASE, weaponThumbnailCredit, weaponThumbnailUrl } from '../thumbnails'
import { WORLD_EXPLOSIVE_IDS, WORLD_EXPLOSIVE_PREFIX, worldExplosiveItem } from '../world-explosives'
import { createWorldEffects } from '../world-effects'
import { weaponsScenarios } from './scenarios'

export interface WeaponsTestModuleOptions {
  /** The guns a body holds itself (`createBodyGuns`): the one it shows is drawn by the body, and this module follows it with the flash, the case and the sounds. */
  bodyGuns?: BodyGuns
  /** `en` or `pt-BR` (default). */
  locale?: string
  /** The arsenal to lay out (default `createArsenal` with the locale). */
  arsenal?: Arsenal
  /** Play sounds (default true; silent anyway where there is no AudioContext). */
  sound?: boolean
  /** The recorded shots and reload steps (game-audio's sfx manifest and where its files are); without it the synthesized sounds play. */
  samples?: WeaponSampleOptions
  /** Wear of the weapon in the hands, which the gallery models show in their metal: `new` (default), `used`, `worn` or `rusty`. */
  condition?: string
  /** Seed of the scatter of casings and smoke (default 1). */
  seed?: number
  /** Builders of accessory models that replace or add to the ones the kit ships (by the `model` of the accessory). */
  attachmentModels?: AttachmentModelRegistry
  /** Folder (ending with a slash) the weapon thumbnails are served from, relative to the page (default `weapon-svg/`); `false` leaves the items without a thumbnail. */
  thumbnailBase?: string | false
  /** The rocket of a launcher flies out of the weapon in the hands (default true). A host that draws the projectile (the test room's `projectileModel`) passes false: one round flies. */
  flyRocket?: boolean
  /** The item models of game-items-three (`itemModels` there): the weapons the gallery did not draw get the team's model instead of the low-poly prop; default `itemModels` there (deprecated: pass it). */
  items?: ItemModels
  /** The weapon item model overrides to draw with (`createWeaponProps(...)`); default the shared set behind `registerWeaponItemModel`. */
  props?: WeaponProps
  /** Shows the photo of the real weapon on the showcase, small in a corner of the screen, opening large on a click (default false: only the weapons room page turns it on). */
  referencePhotos?: boolean
}

/** Prefix of the item ids of the weapon props (`weapon_beretta_92fs`). */
export const WEAPON_ITEM_PREFIX = 'weapon_'
// must not start with WEAPON_ITEM_PREFIX: hosts and tests tell the props apart by it
export const COUNTER_ITEM_ID = 'counter_weapons'

// how loud an explosion is: a base plus what its reach adds (the game's `explosao` class is at full volume for a blast of 15 m or more)
const EXPLOSION_VOLUME_BASE = 0.4
const EXPLOSION_VOLUME_PER_METRE = 0.04
const SOUND_DISTANCE_MAX = 800
/** Longest safety fuse the bench offers, metres: one metre burns 131 s, enough to see a delayed trap. */
const FUSE_LENGTH_MAX = 1
const DEFAULT_FUSE_LENGTH = 0.03
const COUNTER = { length: 4.8, depth: 1.6, height: 0.9 }
// four columns on the free left side of the room, in two rows: counters fill in this order
const COUNTER_X = [-6.5, -9, -11.5, -14]
const COUNTER_Z = [-1, 5.5]
// the M134 mounted on its tripod stands apart from the counters, in front of the targets and pointing at them
export const MOUNTED_M134_ITEM_ID = 'm134_tripod'
const MOUNTED_M134 = { weaponId: 'm134', at: [-3.5, 0, 2] as Vec3, rotationY: Math.PI / 2 }
// props closer than this to a counter end have nothing next to them on one side
const END_MARGIN = 0.5
// the strip of counter a weapon lying across it takes: most are slim, a few are wide (a tripod, two fuel tanks, a bow limb)
const DEFAULT_PITCH = 0.16
const PITCH_BY_ID: Readonly<Record<string, number>> = { browning_m2: 0.5, m134: 0.45, m2_flamethrower: 0.45, bow: 0.3, crossbow: 0.3 }
// the explosives of the world stand together in the far corner (the player is at the other end, 17 m away): a bullet, fire or blast starts the chain reaction
const WORLD_EXPLOSIVES: Array<{ id: string; at: Vec3 }> = [
  { id: 'fuel_barrel', at: [10, 0, -8] },
  { id: 'fuel_barrel', at: [11.2, 0, -8] },
  { id: 'propane_p13', at: [10.6, 0, -9.3] },
  { id: 'car_fuel_tank', at: [8.6, 0, -9.3] },
]
// targets in front of the brick wall of the room, at shooting distances
const TARGETS: Array<{ id: string; at: Vec3 }> = [
  { id: 'target_steel_plate', at: [-1.5, 0, -7] },
  { id: 'target_plywood', at: [0, 0, -7] },
  { id: 'target_concrete', at: [1.5, 0, -7] },
]

const EMPTY_TOOL: HostTool = { weapon: '', category: '', ammo: 0, capacity: 0, reserve: 0, reloading: false }

interface Text {
  group: string
  name: string
  counter: string
  targets: Record<string, string>
  reloadStart: string
  /** The line of a reload start: how it goes (`kind`), the clip that plays and its seconds. */
  reloadClip: string
  reloadKinds: Record<string, string>
  /** The line of a sound cue of a reload clip and the name of each cue. */
  soundCue: string
  /** Appended to `soundCue`: the recording played, or the cue sounds inside the next one's recording. */
  cueRecorded: string
  cueFitted: string
  cueCarried: string
  gunshotSound: string
  /** Appended to `gunshotSound` when the recording played: which take near and far. */
  gunshotRecorded: string
  casingSound: string
  spaces: Record<'indoor' | 'outdoor', string>
  surfaces: Record<'hard' | 'wood' | 'metal' | 'soft', string>
  soundCues: Record<string, string>
  reloadEnd: string
  worldExplosives: Record<string, string>
  mountedM134: string
  condition: string
  conditionHint: string
  conditions: Record<string, string>
  ammoQuality: string
  ammoQualityHint: string
  ammoQualities: Record<string, string>
  soundDistance: string
  soundDistanceHint: string
  soundIndoors: string
  soundIndoorsHint: string
  fuseLength: string
  fuseLengthHint: string
  layers: Record<'muzzle_flash' | 'casings' | 'magazines', string>
  metrics: Record<'casings_live' | 'magazines_live' | 'heat' | 'rounds_to_warning' | 'blows_prepared' | 'blows_decided_late' | 'blow_begin_ms', string>
}

const TEXT: Record<string, Text> = {
  en: {
    group: 'Weapons',
    name: 'Weapons area',
    counter: 'Weapon counter',
    targets: { target_steel_plate: 'Steel plate target', target_plywood: 'Plywood target', target_concrete: 'Concrete block target' },
    reloadStart: 'Reload started: {weapon} ({ammo}/{capacity})',
    reloadClip: 'Reload of {weapon}: {kind}, clip {clip} ({seconds} s)',
    soundCue: 'Sound: {cue} ({weapon})',
    cueRecorded: ' · recorded',
    cueFitted: ' · fitted copy of the recording',
    cueCarried: ' · inside the next recording',
    gunshotSound: 'Shot sound: {profile}, take {take}/4, pitch {pitch}, {space}, {distance} m{far}',
    gunshotRecorded: ' · recorded take {takes}',
    casingSound: 'Case lands: {case} on {surface}',
    spaces: { indoor: 'indoors', outdoor: 'outdoors' },
    surfaces: { hard: 'concrete', wood: 'wood', metal: 'metal', soft: 'dirt' },
    soundCues: { mag_release: 'magazine release button', mag_out: 'magazine slides out', mag_insert: 'magazine slides in', mag_seat: 'magazine seats (click)', slide_release: 'slide snaps forward', charging_handle_pull: 'charging handle pulled', charging_handle_release: 'charging handle released', bolt_lift: 'bolt handle lifted', bolt_pull: 'bolt pulled back', bolt_push: 'bolt pushed forward', bolt_lock: 'bolt handle locked down', shell_insert: 'round inserted', pump_back: 'pump back', pump_forward: 'pump forward', lever_open: 'lever down', lever_close: 'lever up', cylinder_open: 'cylinder opens', cylinder_eject: 'cases fall out', speedloader: 'speed loader empties', cylinder_close: 'cylinder closes', barrels_open: 'barrels open', casings_eject: 'cases pop out', barrels_close: 'barrels close', belt_cover_open: 'cover opens', belt_insert: 'belt seats', belt_cover_close: 'cover closes', rocket_load: 'rocket slides in', rocket_seat: 'rocket seats', grenade_load: 'grenade goes in', breech_open: 'breech opens', breech_close: 'breech closes', tube_drop: 'empty tube dropped', tube_seat: 'new tube seats' },
    reloadKinds: { tactical: 'tactical (round chambered, no pull)', empty: 'empty chamber (works the action)', one_by_one: 'one by one', full: 'speed loader' },
    reloadEnd: 'Reload done: {weapon} ({ammo}/{capacity})',
    worldExplosives: { fuel_barrel: 'Fuel barrel', propane_p13: 'Propane cylinder (P13)', car_fuel_tank: 'Car fuel tank' },
    mountedM134: 'M134 Minigun on its tripod',
    condition: 'Weapon condition',
    conditionHint: 'Wear of the weapon: it jams more and the metal shows it',
    conditions: { new: 'New', used: 'Used', worn: 'Worn', rusty: 'Rusty' },
    ammoQuality: 'Ammunition',
    ammoQualityHint: 'Reloaded rounds misfire more often',
    ammoQualities: { factory: 'Factory', reloaded: 'Reloaded' },
    soundDistance: 'Sound distance',
    soundDistanceHint: 'How far the listener is from the shot: farther is quieter and duller',
    soundIndoors: 'Shot indoors',
    soundIndoorsHint: 'In a room the walls answer at once (short, dense tail); outdoors the field answers late (long tail and echoes)',
    fuseLength: 'Dynamite fuse length',
    fuseLengthHint: 'Metres of safety fuse (131 s per metre): a long one is set down lit, for a delayed trap',
    layers: { muzzle_flash: 'Muzzle flash', casings: 'Ejected casings', magazines: 'Dropped magazines' },
    metrics: { casings_live: 'Casings in the scene', magazines_live: 'Magazines in the scene', heat: 'Barrel temperature above ambient', rounds_to_warning: 'Rounds to the heat warning (cyclic rate, from cold)', blows_prepared: 'Melee blows decided before the attack', blows_decided_late: 'Melee blows decided at the attack (not prepared)', blow_begin_ms: 'Time the last melee blow took to start' },
  },
  'pt-BR': {
    group: 'Armas',
    name: 'Área de armas',
    counter: 'Balcão de armas',
    targets: { target_steel_plate: 'Alvo: chapa de aço', target_plywood: 'Alvo: compensado', target_concrete: 'Alvo: bloco de concreto' },
    reloadStart: 'Recarga iniciada: {weapon} ({ammo}/{capacity})',
    reloadClip: 'Recarga de {weapon}: {kind}, clipe {clip} ({seconds} s)',
    soundCue: 'Som: {cue} ({weapon})',
    cueRecorded: ' · gravação',
    cueFitted: ' · cópia medida da gravação',
    cueCarried: ' · dentro da gravação seguinte',
    gunshotSound: 'Som do tiro: {profile}, tomada {take}/4, tom {pitch}, {space}, {distance} m{far}',
    gunshotRecorded: ' · gravação, tomada {takes}',
    casingSound: 'Cápsula caiu: {case} em {surface}',
    spaces: { indoor: 'ambiente fechado', outdoor: 'ao ar livre' },
    surfaces: { hard: 'concreto', wood: 'madeira', metal: 'metal', soft: 'terra' },
    soundCues: { mag_release: 'botão do carregador', mag_out: 'carregador desliza para fora', mag_insert: 'carregador desliza para dentro', mag_seat: 'carregador encaixa (clique)', slide_release: 'ferrolho volta com estalo', charging_handle_pull: 'alavanca de armar puxada', charging_handle_release: 'alavanca de armar solta', bolt_lift: 'alavanca do ferrolho levantada', bolt_pull: 'ferrolho puxado', bolt_push: 'ferrolho empurrado', bolt_lock: 'alavanca do ferrolho travada', shell_insert: 'cartucho entra', pump_back: 'bomba para trás', pump_forward: 'bomba para frente', lever_open: 'alavanca para baixo', lever_close: 'alavanca para cima', cylinder_open: 'tambor abre', cylinder_eject: 'cápsulas caem', speedloader: 'speedloader esvazia', cylinder_close: 'tambor fecha', barrels_open: 'canos abrem', casings_eject: 'estojos saltam', barrels_close: 'canos fecham', belt_cover_open: 'tampa abre', belt_insert: 'cinta encaixa', belt_cover_close: 'tampa fecha', rocket_load: 'foguete desliza para dentro', rocket_seat: 'foguete encaixa', grenade_load: 'granada entra', breech_open: 'culatra abre', breech_close: 'culatra fecha', tube_drop: 'tubo vazio cai', tube_seat: 'tubo novo encaixa' },
    reloadKinds: { tactical: 'tática (com bala na câmara, sem puxar)', empty: 'vazia (puxa o ferrolho ou a trava)', one_by_one: 'uma a uma', full: 'carregador rápido' },
    reloadEnd: 'Recarga completa: {weapon} ({ammo}/{capacity})',
    worldExplosives: { fuel_barrel: 'Barril de combustível', propane_p13: 'Botijão de gás (P13)', car_fuel_tank: 'Tanque de combustível do carro' },
    mountedM134: 'M134 Minigun no tripé',
    condition: 'Estado da arma',
    conditionHint: 'Desgaste da arma: trava mais e o metal mostra',
    conditions: { new: 'Nova', used: 'Usada', worn: 'Gasta', rusty: 'Enferrujada' },
    ammoQuality: 'Munição',
    ammoQualityHint: 'Munição recarregada falha mais',
    ammoQualities: { factory: 'De fábrica', reloaded: 'Recarregada' },
    soundDistance: 'Distância do som',
    soundDistanceHint: 'Quão longe o ouvinte está do tiro: mais longe soa mais baixo e abafado',
    soundIndoors: 'Tiro em ambiente fechado',
    soundIndoorsHint: 'Numa sala as paredes respondem na hora (cauda curta e densa); ao ar livre o campo responde depois (cauda longa e ecos)',
    fuseLength: 'Pavio da dinamite',
    fuseLengthHint: 'Metros de pavio de segurança (131 s por metro): um longo é posto no chão aceso, para armadilha com atraso',
    layers: { muzzle_flash: 'Clarão do cano', casings: 'Cápsulas ejetadas', magazines: 'Pentes que caem' },
    metrics: { casings_live: 'Cápsulas na cena', magazines_live: 'Pentes na cena', heat: 'Temperatura do cano acima do ambiente', rounds_to_warning: 'Tiros até o aviso de calor (cadência, a frio)', blows_prepared: 'Golpes decididos antes do ataque', blows_decided_late: 'Golpes decididos no ataque (sem preparo)', blow_begin_ms: 'Tempo que o último golpe levou para começar' },
  },
}
const textOf = (locale: string): Text => TEXT[locale] ?? (TEXT.en as Text)
const fill = (template: string, vars: Record<string, string | number>): string => template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''))

// the counters are the buffet of the furniture catalogue (a cabinet base under a top), drawn by the house renderer at the counter's measures: its width across x, its length along z
const COUNTER_FURNITURE = 'buffet'

/** A counter of the furniture catalogue (`furnitureSpec` of game-floorplan-three), as an item of the area. */
const counterItem = (name: string): TestableItem => {
  const counter = (THREE: unknown) => furnitureSpec(THREE as typeof THREE_NS, COUNTER_FURNITURE, { w: COUNTER.depth, d: COUNTER.length, h: COUNTER.height })
  return {
    id: COUNTER_ITEM_ID,
    name,
    build: (THREE: unknown) => {
      const piece = counter(THREE)
      const root = piece.build(THREE as typeof THREE_NS) as THREE_NS.Object3D
      root.userData.counterSpec = { ...piece.spec, name, tags: [...(piece.spec.tags ?? []), 'furniture'] }
      return root
    },
    spec: (root: unknown) => (root as THREE_NS.Object3D).userData.counterSpec as DestructibleSpec,
    movable: false,
  }
}

const targetProp = (id: string, name: string): WeaponProp => {
  const face: Record<string, [string, Vec3, number]> = {
    target_steel_plate: ['steel', [0.5, 0.5, 0.01], 0xb5bcc4],
    target_plywood: ['plywood', [0.6, 0.8, 0.018], 0xc9a26b],
    target_concrete: ['concrete', [0.4, 0.2, 0.2], 0x9a9a94],
  }
  const [material, size, color] = face[id]
  const spec: DestructibleSpec = {
    name,
    parts: [
      { id: 'post', material: 'steel', shape: { kind: 'box', size: [0.05, 1.1, 0.05] }, position: [0, 0.55, -0.05], anchored: true },
      { id: 'face', material, shape: { kind: 'box', size }, position: [0, 1.1 + size[1] / 2, 0] },
    ],
    joints: [{ a: 'post', b: 'face', kind: 'bolt' }],
    tags: ['target'],
  }
  return { spec, colors: { post: 0x3a3d42, face: color } }
}

/** A weapon on the counters: the gallery model when it drew one, else the item model of game-items-three (one rigid body of its measures), the low-poly prop of its category when neither. */
const weaponItem = (def: WeaponDef, name: string, items?: ItemModels, props: WeaponProps = defaultWeaponProps()): TestableItem => {
  const id = `${WEAPON_ITEM_PREFIX}${def.id}`
  if (!hasWeaponModel(def.id) && !props.itemModelOf(def.id, items) && !hasThrowableModel(def)) return asItem(id, name, weaponProp(def, name), { weapon: def.id, movable: true })
  return {
    id,
    name,
    build: (THREE: unknown) => buildModeledProp(THREE as typeof THREE_NS, def, name, undefined, items, props) as THREE_NS.Group,
    spec: (root: unknown) => modeledPropSpec(root, def, name),
    weapon: def.id,
    movable: true,
  }
}

/** The M134 standing on a tripod: the support the `tripod` accessory gives, as a prop of its own (aim at it and press H to take the gun). */
const mountedM134Item = (def: WeaponDef, name: string, items?: ItemModels, props?: WeaponProps): TestableItem => ({
  id: MOUNTED_M134_ITEM_ID,
  name,
  build: (THREE: unknown) => buildTripodMountedProp(THREE as typeof THREE_NS, def, name, items, props) as THREE_NS.Group,
  spec: (root: unknown) => modeledPropSpec(root, def, name),
  weapon: def.id,
  movable: false,
})

/** A shooting target of the range (a plate of steel, plywood or concrete on a post): a piece of the weapons kit itself, marked as such. */
const targetItem = (id: string, name: string): TestableItem => {
  const prop = targetProp(id, name)
  return { id, name, build: (THREE: unknown) => markKitOrigin(buildProp(THREE as typeof THREE_NS, prop), { owner: 'game-weapons-three', kind: 'target', id }), spec: prop.spec, movable: false }
}

const asItem = (id: string, name: string, prop: WeaponProp, extra: Partial<TestableItem> = {}): TestableItem => ({
  id,
  name,
  build: (THREE: unknown) => buildProp(THREE as typeof THREE_NS, prop),
  spec: prop.spec,
  ...extra,
})

/** Where the counters go and where each weapon lies on them: weapons side by side across the counters in order, each taking its strip, until the counter is full. */
export function weaponsLayout(weaponItemIds: string[], pitchOf: (itemId: string) => number = () => DEFAULT_PITCH): AreaPlacement[] {
  const usable = COUNTER.length - 2 * END_MARGIN
  const slots = COUNTER_Z.flatMap((z) => COUNTER_X.map((x) => ({ x, z })))
  const counterOf: Array<{ x: number; z: number; used: number }> = []
  const placements: AreaPlacement[] = []
  for (const item of weaponItemIds) {
    const pitch = pitchOf(item)
    let counter = counterOf[counterOf.length - 1]
    if (!counter || counter.used + pitch > usable + 1e-9) {
      const slot = slots[counterOf.length]
      if (!slot) throw new Error(`weapons area: ${weaponItemIds.length} weapons do not fit on ${slots.length} counters of ${usable.toFixed(2)} m`)
      if (pitch > usable + 1e-9) throw new Error(`weapons area: "${item}" takes ${pitch} m and a counter holds ${usable.toFixed(2)} m`)
      counter = { ...slot, used: 0 }
      counterOf.push(counter)
    }
    placements.push({ item, position: [counter.x, COUNTER.height + 0.01, counter.z - COUNTER.length / 2 + END_MARGIN + counter.used + pitch / 2], asleep: true })
    counter.used += pitch
  }
  const counters: AreaPlacement[] = counterOf.map(({ x, z }) => ({ item: COUNTER_ITEM_ID, position: [x, 0, z], surface: { halfSize: [COUNTER.depth / 2, COUNTER.length / 2], height: COUNTER.height } }))
  const targets: AreaPlacement[] = TARGETS.map((target) => ({ item: target.id, position: target.at }))
  const explosives: AreaPlacement[] = WORLD_EXPLOSIVES.map((explosive) => ({ item: `${WORLD_EXPLOSIVE_PREFIX}${explosive.id}`, position: explosive.at }))
  return [...counters, ...placements, ...targets, ...explosives]
}

/**
 * The weapons test area as a `TestableModule` of @adatechnology/game-contracts: every weapon of the arsenal on counters, the real model of each one the gallery drew (aim at one and
 * press H to equip it), targets at shooting distance, and, through `attach`, the weapon in the hands with its fire and reload motion,
 * ejected casings, dropped magazines and sounds, driven by the host's tool events.
 */
export function createWeaponsTestModule(options: WeaponsTestModuleOptions = {}): TestableModule & { readonly audio: WeaponAudio | null; readonly fx: WeaponFx | null } {
  const locale = options.locale ?? 'pt-BR'
  const arsenal = options.arsenal ?? createArsenal({ locale })
  const text = textOf(locale)
  const showcaseText = showcaseTextOf(locale)
  const accessoryText = accessoryTextOf(locale)
  const seedOption = options.seed === undefined ? {} : { seed: options.seed }
  // the module's own audio, made when first needed (it makes no context until the first sound); when the host lends a sound engine, `attach` makes one on that engine instead
  let audio: WeaponAudio | null | undefined
  const ownAudio = (): WeaponAudio | null => (audio === undefined ? (audio = options.sound === false ? null : createWeaponAudio(undefined, { ...seedOption, ...(options.samples ? { samples: options.samples } : {}) })) : audio)
  // the generic guns (the `9 mm service pistol`) are not laid out nor listed: the real weapon that stands for each is (the hands still take them by id)
  const generics = genericWeapons(arsenal)
  const weaponDefs = [...arsenal.weapons.values()].filter((def) => !BODY_ACTIONS.has(def.id) && !generics.has(def.id))
  const thumbnailBase = options.thumbnailBase ?? DEFAULT_THUMBNAIL_BASE
  const withThumbnail = (item: TestableItem, key: string): TestableItem => {
    const thumbnail = thumbnailBase === false ? undefined : weaponThumbnailUrl(key, thumbnailBase)
    if (!thumbnail) return item
    const thumbnailCredit = weaponThumbnailCredit(key)
    return thumbnailCredit ? { ...item, thumbnail, thumbnailCredit } : { ...item, thumbnail }
  }
  // An archetype wearing the model of a brand weapon is the same thing twice on the counters: it stays in the catalogue (the hands still take it) but is not laid out.
  const weaponIds = weaponDefs.filter((def) => !(def.id in ARCHETYPE_MODELS)).map((def) => `${WEAPON_ITEM_PREFIX}${def.id}`)
  const pitchOf = (itemId: string): number => PITCH_BY_ID[itemId.slice(WEAPON_ITEM_PREFIX.length)] ?? DEFAULT_PITCH
  const worldExplosives = WORLD_EXPLOSIVE_IDS.flatMap((id) => {
    const def = arsenal.explosives.get(id)
    const item = def ? worldExplosiveItem(def, text.worldExplosives[id] ?? id, options.items === undefined ? {} : { items: options.items }) : undefined
    return item ? [item] : []
  })
  const worldExplosiveIds = new Set(worldExplosives.map((item) => item.id))
  const mountedM134Def = arsenal.weapons.get(MOUNTED_M134.weaponId)
  const mountedM134 = mountedM134Def && hasWeaponModel(mountedM134Def.id) ? [mountedM134Item(mountedM134Def, text.mountedM134, options.items, options.props)] : []
  let fx: WeaponFx | null = null
  let host: ModuleHost | null = null
  let soundDistance = 0
  let soundIndoors = false
  const barrelCelsius = (): number => (host?.tool().heat ?? 0) * arsenal.rules.heat.displayMax
  const roundsToWarning = (): number | string => {
    const weaponId = host?.tool().weapon
    const rounds = weaponId ? roundsToWarningOf(arsenal, weaponId) : Infinity
    return Number.isFinite(rounds) ? rounds : '-'
  }
  return {
    id: 'weapons_area',
    name: text.name,
    ground: { surface: 'concrete_slab' },
    group: text.group,
    get audio() {
      return ownAudio()
    },
    get fx() {
      return fx
    },
    // every tool of the arsenal has its picture: the hotbar shows it for the ones no item stands for too (the generic guns, the hand and the fists)
    toolThumbnails: () => {
      const urls: Record<string, string> = {}
      if (thumbnailBase === false) return urls
      for (const id of arsenal.weapons.keys()) {
        const url = weaponThumbnailUrl(id, thumbnailBase)
        if (url) urls[id] = url
      }
      return urls
    },
    items: () => [
      ...weaponDefs.map((def) => withThumbnail(weaponItem(def, arsenal.name(def.id), options.items, options.props), def.id)),
      ...(Object.keys(SHIELDS) as ShieldId[]).flatMap((id) => (['L', 'R'] as const).map((arm): TestableItem => {
        const name = SHIELDS[id].name[locale === 'en' ? 'en' : 'pt-BR']
        const itemId = shieldItemId(id, arm)
        return {
          id: itemId, name: arm === 'L' ? name : `${name} (${locale === 'en' ? 'right arm' : 'braço direito'})`,
          build: (THREE: unknown) => markKitOrigin(buildShieldModel(THREE as typeof THREE_NS, id, arm), { owner: 'game-weapons-three', kind: 'weapon', id: itemId }), spec: shieldSpec(id, arm),
        }
      })),
      counterItem(text.counter),
      showcasePedestalItem(showcaseText.pedestal),
      ...TARGETS.map((target) => targetItem(target.id, text.targets[target.id] ?? target.id)),
      ...worldExplosives.map((item) => withThumbnail(item, item.id.slice(WORLD_EXPLOSIVE_PREFIX.length))),
      ...mountedM134.map((item) => withThumbnail(item, MOUNTED_M134.weaponId)),
    ],
    scenarios: (scenarioLocale) => weaponsScenarios(scenarioLocale ?? locale),
    area: (): ModuleArea => ({
      placements: [
        ...weaponsLayout(weaponIds, pitchOf).filter((placement) => !placement.item.startsWith(WORLD_EXPLOSIVE_PREFIX) || worldExplosiveIds.has(placement.item)),
        ...mountedM134.map((item) => ({ item: item.id, position: MOUNTED_M134.at, rotationY: MOUNTED_M134.rotationY, asleep: true })),
        { item: SHOWCASE_PEDESTAL_ID, position: SHOWCASE.at, surface: { halfSize: [SHOWCASE.size / 2, SHOWCASE.size / 2], height: SHOWCASE.height } },
      ],
      view: { eye: [-3.4, 1.9, 9.2], target: [-9, 0.9, 1.6] },
    }),
    controls: (): ModuleControl[] => [
      {
        kind: 'choice',
        id: 'condition',
        name: text.condition,
        hint: text.conditionHint,
        options: arsenal.rules.conditions.map((entry) => ({ id: entry.id, name: text.conditions[entry.id] ?? entry.id })),
        default: options.condition ?? arsenal.rules.defaultCondition,
      },
      {
        kind: 'choice',
        id: 'ammo_quality',
        name: text.ammoQuality,
        hint: text.ammoQualityHint,
        options: arsenal.rules.ammoQualities.map((entry) => ({ id: entry.id, name: text.ammoQualities[entry.id] ?? entry.id })),
        default: arsenal.rules.defaultAmmoQuality,
      },
      { kind: 'number', id: 'sound_distance', name: text.soundDistance, hint: text.soundDistanceHint, unit: 'm', min: 0, max: SOUND_DISTANCE_MAX, step: 5, default: 0 },
      { kind: 'boolean', id: 'sound_indoors', name: text.soundIndoors, hint: text.soundIndoorsHint, default: false },
      { kind: 'number', id: 'fuse_length', name: text.fuseLength, hint: text.fuseLengthHint, unit: 'm', min: 0.01, max: FUSE_LENGTH_MAX, step: 0.01, default: arsenal.explosives.get('dynamite')?.fuseLength ?? DEFAULT_FUSE_LENGTH },
      ...accessoryControls(accessoryText),
      ...showcaseControls(arsenal, showcaseText, locale),
    ],
    layers: (): ModuleLayer[] => [...(['muzzle_flash', 'casings', 'magazines'] as const).map((id) => ({ id, name: text.layers[id] })), ...accessoryLayers(accessoryText)],
    metrics: (): ModuleMetric[] => [
      { id: 'casings_live', name: text.metrics.casings_live, read: () => fx?.casings ?? 0 },
      { id: 'magazines_live', name: text.metrics.magazines_live, read: () => fx?.magazines ?? 0 },
      { id: 'heat', name: text.metrics.heat, unit: '°C', max: arsenal.rules.heat.displayMax, digits: 0, read: barrelCelsius },
      { id: 'rounds_to_warning', name: text.metrics.rounds_to_warning, read: roundsToWarning },
      { id: 'blows_prepared', name: text.metrics.blows_prepared, read: () => fx?.blowDecisions().prepared ?? 0 },
      { id: 'blows_decided_late', name: text.metrics.blows_decided_late, read: () => fx?.blowDecisions().late ?? 0 },
      { id: 'blow_begin_ms', name: text.metrics.blow_begin_ms, unit: 'ms', digits: 2, read: () => fx?.blowDecisions().beginMs ?? 0 },
      ...accessoryMetrics(accessoryText, () => host?.tool() ?? EMPTY_TOOL),
    ],
    attach(lent) {
      host = lent
      const lentEngine = (lent.audio as EngineSink | undefined)?.engine
      if (lentEngine && options.sound !== false) {
        audio?.dispose()
        audio = createWeaponAudio(undefined, {
          ...seedOption,
          engine: lentEngine,
          ...(options.samples ? { samples: options.samples } : {}),
          onGunshot: (shot, input, played) => {
            const recorded = played.kind === 'sample' && played.layers.length > 0 ? fill(text.gunshotRecorded, { takes: played.layers.map((layer) => `${layer.role} ${layer.take + 1}`).join(', ') }) : played.kind === 'fitted' ? text.cueFitted : ''
            lent.log(
              fill(text.gunshotSound, { profile: shot.profile, take: String(shot.take + 1), pitch: `${shot.pitch >= 1 ? '+' : ''}${((shot.pitch - 1) * 100).toFixed(1)} %`, space: text.spaces[input.space ?? 'outdoor'], distance: String(Math.round(input.distance ?? 0)), far: shot.closeMix < 1 ? ` (${Math.round((1 - shot.closeMix) * 100)} % far)` : '' }) + recorded,
              { profile: shot.profile, take: shot.take, pitch: shot.pitch, space: input.space ?? 'outdoor', distance: input.distance ?? 0, closeMix: shot.closeMix, delay: shot.delay, samples: shot.samples, played },
              'sound',
            )
          },
          onCasing: (sound, played) => lent.log(fill(text.casingSound, { case: sound.kind, surface: text.surfaces[sound.surface] }) + (played === 'sample' ? text.cueRecorded : played === 'fitted' ? text.cueFitted : ''), { case: sound.kind, surface: sound.surface, sample: sound.sample, played }, 'sound'),
        })
      }
      let simulatedMs = 0
      // the lens of the first-person layer while the gun is on it (`viewmodelFov`)
      let layerFov: number | null = null
      const offClock = lent.onFrame((dt) => (simulatedMs += dt * 1000))
      const created = createWeaponFx({
        ...(lent.dominantHand?.() === 'L' ? { leftHanded: true } : {}),
        onSound: ({ weapon, cue, profile, played }) => lent.log(fill(text.soundCue, { weapon: arsenal.name(weapon), cue: text.soundCues[cue] ?? cue }) + (played === 'sample' ? text.cueRecorded : played === 'fitted' ? text.cueFitted : played === 'carried' ? text.cueCarried : ''), { weapon, cue, weight: profile.weight, material: profile.material, ...(played ? { played } : {}) }, 'sound'),
        THREE: lent.THREE as typeof THREE_NS,
        scene: lent.scene as THREE_NS.Scene,
        camera: lent.camera as THREE_NS.Camera,
        arsenal,
        ...(options.items ? { items: options.items } : {}),
        groundAt: lent.groundAt,
        audio: ownAudio(),
        tool: lent.tool,
        soundDistance: () => soundDistance,
        soundSpace: () => (soundIndoors ? 'indoor' : 'outdoor'),
        ...(lent.surfaceAt ? { surfaceAt: (x: number, z: number) => lent.surfaceAt?.(x, z) } : {}),
        raycast: createLaserRaycast(lent.THREE as typeof THREE_NS, lent.scene as THREE_NS.Scene, lent.camera as THREE_NS.Camera),
        // the weapon against a wall asks as often as the laser, on the clock of the simulation (so a fast-forwarded room measures as often per frame)
        contact: createLaserRaycast(lent.THREE as typeof THREE_NS, lent.scene as THREE_NS.Scene, lent.camera as THREE_NS.Camera, { now: () => simulatedMs }),
        ...(lent.bodySlot ? { bodySlot: (slot: string) => lent.bodySlot?.(slot) ?? null } : {}),
        ...(lent.aimTarget ? { aimTarget: () => lent.aimTarget?.() ?? null } : {}),
        ...(lent.holdFrame ? { bodyHold: () => lent.holdFrame?.() ?? null, leftBodyHold: () => lent.holdFrame?.('L') ?? null } : {}),
        ...(lent.trialReach ? { trialReach: (targets: HandTargets, who?: ReachTrialOf) => lent.trialReach?.(targets, who) ?? null } : {}),
        ...(lent.strikePhases ? { strikePhases: (clipId: string) => lent.strikePhases?.(clipId) ?? null } : {}),
        ...(lent.defer ? { defer: (queue: DeferredQueue, queueOptions: DeferredQueueOptions) => lent.defer!(queue, queueOptions) } : {}),
        ...(lent.bodySlot ? { bodySlot: (slot: string) => lent.bodySlot?.(slot) ?? null } : {}),
        firstPerson: () => lent.player().cameraMode === 'first',
        handAway: () => lent.player().handAway ?? null,
        ...(options.bodyGuns
          ? {
              bodyGun: (weapon: string) => {
                const { shown: gun, wielded } = options.bodyGuns!
                if (wielded?.id === weapon) return { model: wielded.model, works: false }
                return gun?.tool.id === weapon ? { model: gun.tool.model, works: gun.works, fits: gun.kit !== null && !gun.tool.alone } : null
              },
              offBodyGun: (weapon: string) => {
                const gun = options.bodyGuns!.shownOff
                return gun?.tool.id === weapon ? { model: gun.tool.model, works: gun.works } : null
              },
            }
          : {}),
        // the lens of the gun in first person, how far it is brought to the eye (the right button) and how the body moves (the bob and the sway follow it)
        ...(lent.setViewmodelFov ? { viewmodelFov: (degrees: number | null) => {
          layerFov = degrees
          lent.setViewmodelFov?.(degrees)
        } } : {}),
        aim: () => accessories.aimProgress,
        motion: () => ({ speed: lent.player().speed, running: lent.player().running }),
        ...(lent.effects ? { effects: lent.effects } : {}),
        ...(lent.holdLiquid ? { holdLiquid: (object: THREE_NS.Object3D, liquid: HostLiquid) => lent.holdLiquid?.(object, liquid) ?? (() => undefined) } : {}),
        ...(lent.particleLimit ? { particleLimit: lent.particleLimit } : {}),
        ...(isPhysicsServices(lent.physics) ? { physics: lent.physics.world } : {}),
        ...(isLightBudget(lent.lights) ? { lights: lent.lights } : {}),
        ...(isRenderPools(lent.pools) ? { pools: lent.pools } : {}),
        ...(options.attachmentModels ? { attachmentModels: options.attachmentModels } : {}),
        ...(options.condition ? { condition: options.condition } : {}),
        ...(options.seed === undefined ? {} : { seed: options.seed }),
        ...(options.flyRocket === undefined ? {} : { flyRocket: options.flyRocket }),
      })
      fx = created
      const camera = lent.camera as THREE_NS.Camera
      const accessories = createAccessoryBench({ arsenal, host: lent, text: accessoryText, unsighted: () => Boolean(options.bodyGuns?.shownOff), onLayer: () => layerFov !== null, offSight: () => { const gun = options.bodyGuns?.shown?.tool; return Boolean(gun && (gun.holstered || gun.action !== null || (gun.guarded ?? 0) > 0.1)) } })
      const bodyRay = createLaserRaycast(lent.THREE as typeof THREE_NS, lent.scene as THREE_NS.Scene, lent.camera as THREE_NS.Camera)
      const { bodyGuns } = options
      if (bodyGuns) lent.setFullReload?.((weapon) => [bodyGuns.shown, bodyGuns.shownOff].some((gun) => gun?.tool.id === weapon && gun.tool.loadsWhole))
      options.bodyGuns?.lend({
        drawing: () => ({ catalogue: arsenal.attachments, raycast: bodyRay, ...(options.attachmentModels ? { overrides: options.attachmentModels } : {}), ...(isLightBudget(lent.lights) ? { lights: lent.lights } : {}) }),
        audio: ownAudio,
        ...(isPhysicsServices(lent.physics) ? { loose: lent.physics.world } : {}),
        aim: () => accessories.aimProgress,
        surface: () => {
          const [x, , z] = lent.player().position
          return lent.surfaceAt?.(x, z)
        },
      })
      const showcase = createWeaponShowcase({ arsenal, host: lent, text: showcaseText, referencePhotos: options.referencePhotos === true })
      const offBench = lent.bench?.onChange((change: BenchChange) => {
        if (accessories.handleChange(change) || showcase.handleChange(change)) return
        if (change.kind === 'layer') {
          if (change.id === 'attachments') created.layers.attachments = change.on
          else if (change.id === 'beams') created.layers.beams = change.on
          else if (change.id === 'muzzle_flash') created.layers.muzzleFlash = change.on
          else if (change.id === 'casings') created.layers.casings = change.on
          else if (change.id === 'magazines') created.layers.magazines = change.on
        } else if (change.kind === 'control' && typeof change.value === 'string') {
          if (change.id === 'condition') {
            created.setCondition(change.value)
            lent.configureTool?.({ condition: change.value })
          } else if (change.id === 'ammo_quality') lent.configureTool?.({ ammo_quality: change.value })
        } else if (change.kind === 'control' && change.id === 'sound_distance' && typeof change.value === 'number') soundDistance = change.value
        else if (change.kind === 'control' && change.id === 'sound_indoors' && typeof change.value === 'boolean') soundIndoors = change.value
        else if (change.kind === 'control' && change.id === 'fuse_length' && typeof change.value === 'number') lent.configureTool?.({ fuse_length: String(change.value) })
      })
      const worldEffects = createWorldEffects({ arsenal })
      // the weapons put away on the body while the hands do something else (`holster` events), where the host's body keeps them
      const bodySlot = lent.bodySlot?.bind(lent)
      // the eye's pose while it is the body's (first person), refilled each time it is read
      const eye = { position: [0, 0, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number] }
      const eyeOfBody = (): typeof eye | null => {
        if (lent.player().cameraMode !== 'first') return null
        camera.position.toArray(eye.position)
        camera.quaternion.toArray(eye.quaternion)
        return eye
      }
      const holstered = bodySlot ? createHolsteredWeapons({ THREE: lent.THREE as typeof THREE_NS, scene: lent.scene as THREE_NS.Scene, arsenal, ...(options.items ? { items: options.items } : {}), bodySlot, holdFrame: () => lent.holdFrame?.('R') ?? null, eye: eyeOfBody }) : null
      const offEvents = lent.on((event) => {
        worldEffects.handle(event, lent.effects)
        if (event.type === 'holster') {
          holstered?.handle(event)
          return
        }
        if (event.type === 'explosion') {
          // a host that lends its engine (the test room) plays the blast itself, recorded, from the destruction sound: no second synthesized burst on top
          if (lentEngine) return
          const away = Math.hypot(event.point[0] - camera.position.x, event.point[1] - camera.position.y, event.point[2] - camera.position.z)
          ownAudio()?.play('explosion', Math.min(1, EXPLOSION_VOLUME_BASE + event.radius * EXPLOSION_VOLUME_PER_METRE), away)
          return
        }
        const tool = lent.tool()
        if (event.type === 'tool') holstered?.inHand(event.weapon)
        created.handle(event, tool)
        if (event.type === 'reload' && event.phase === 'start') {
          const clip = created.clips.find((entry) => entry.name.startsWith('reload'))
          if (clip) {
            const kind = event.kind ?? 'tactical'
            lent.log(fill(text.reloadClip, { weapon: arsenal.name(event.weapon), kind: text.reloadKinds[kind] ?? kind, clip: clip.name, seconds: clip.seconds.toFixed(2) }), { weapon: event.weapon, kind, clip: clip.name, seconds: clip.seconds })
          }
        }
        if (event.type === 'reload') lent.log(fill(event.phase === 'start' ? text.reloadStart : text.reloadEnd, { weapon: arsenal.name(event.weapon), ammo: tool.ammo, capacity: tool.capacity }), { weapon: event.weapon, phase: event.phase })
      })
      const offFrame = lent.onFrame((dt) => {
        created.update(dt)
        holstered?.update(dt)
      })
      // a weapon on its way between the hand and the body takes the right hand with it
      const offHands = lent.setHandTargets?.(
        () => holstered?.handTargets() ?? created.handTargets(),
        (reached) => !holstered?.handTargets() && created.seat(reached),
        (hand) => created.held(hand),
      )
      const offMuzzle = lent.setMuzzleSource?.((hand) => created.muzzle(hand))
      const offClear = lent.onClear?.(() => created.clearLoose())
      created.handle({ type: 'tool', weapon: lent.tool().weapon }, lent.tool())
      return () => {
        accessories.dispose()
        showcase.dispose()
        offBench?.()
        offEvents()
        offFrame()
        offClock()
        offHands?.()
        offMuzzle?.()
        offClear?.()
        options.bodyGuns?.lend(null)
        if (options.bodyGuns) lent.setFullReload?.(null)
        created.dispose()
        holstered?.dispose()
        audio?.dispose()
        fx = null
        host = null
      }
    },
  }
}
