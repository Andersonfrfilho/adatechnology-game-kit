/**
 * @adatechnology/game-weapons-three: the three.js side of @adatechnology/game-weapons. Low-poly weapon models, the weapon in the hands with
 * fire and reload motion, ejected casings and dropped magazines, synthesized sounds, and the weapons test area as a `TestableModule`
 * (any host of @adatechnology/game-contracts, like the test room, loads it with `loadModule`).
 */
/** @deprecated import from '@adatechnology/game-weapons-three/testing' */
export { createWeaponsTestModule, weaponsLayout, WEAPON_ITEM_PREFIX, COUNTER_ITEM_ID, MOUNTED_M134_ITEM_ID } from './testing'
/** @deprecated import from '@adatechnology/game-weapons-three/testing' */
export type { WeaponsTestModuleOptions } from './testing'
export { WEAPON_THUMBNAILS, DEFAULT_THUMBNAIL_BASE, weaponThumbnailUrl, weaponThumbnailCredit } from './thumbnails'
export type { WeaponThumbnailEntry } from './thumbnails'
/** @deprecated import from '@adatechnology/game-weapons-three/testing' */
export { createExplosivesTestModule, DEFAULT_EXPLOSIVES_SCENE, EXPLOSIVES_AREA_ID } from './testing'
/** @deprecated import from '@adatechnology/game-weapons-three/testing' */
export type { ExplosivesRoom, ExplosivesScene, ExplosivesTestModuleOptions } from './testing'
/** @deprecated import from '@adatechnology/game-weapons-three/testing' */
export { EXPLOSIVES_TEXT, explosivesTextOf } from './testing'
/** @deprecated import from '@adatechnology/game-weapons-three/testing' */
export type { ExplosivesText } from './testing'
export { P13_VALVE_MESH, WORLD_EXPLOSIVE_IDS, WORLD_EXPLOSIVE_PREFIX, createWorldExplosiveShells, worldExplosiveItem, worldExplosiveShell, worldExplosiveValve } from './world-explosives'
export type { WorldExplosiveShells } from './world-explosives'
export type { WorldExplosiveOptions } from './world-explosives'
export type { ItemModelRequest, ItemModels } from './item-models'
export { projectileModel } from './projectile-model'
export { splitArrowModel } from './arrow-pieces'
export type { ArrowPiece, ArrowPieces } from './arrow-pieces'
export { LOOSE_ROLLING_RESISTANCE, casingCollider, dropLoose, explosiveCollider, magazineCollider, spawnLoose, syncLoose } from './engine-loose'
export type { LooseBody, LooseCollider, LooseLaunch, LooseReading } from './engine-loose'
export type { ProjectileModel, ProjectileQuery } from './projectile-model'
export { createWorldEffects, WORLD_EFFECTS } from './world-effects'
export type { WorldEffectIds, WorldEffectsOptions } from './world-effects'
export { createWeaponFx } from './fx'
export type { FxLayers, WeaponFx, WeaponFxHands, WeaponFxOptions } from './fx'
export {
  createWeaponAudio,
  computeShotSound,
  mechanicalSoundOf,
  MECHANICAL_SOUNDS,
  GAME_SOUND_CLASSES,
  GAME_DISTANCE_CURVE,
  DEFAULT_ENERGY_CURVE,
  CLASS_REFERENCE_ENERGY,
  computeGunshot,
  computeCasingSound,
  computeFlyby,
  computeRocketLaunch,
  LAUNCH_HALF_AT,
  ROCKET_BLAST_SAMPLE,
  ROCKET_TAIL_SAMPLE,
  TAIL_SYNTH_GAIN,
  GUNSHOT_PROFILES,
  GUNSHOT_SAMPLE,
  GUNSHOT_SAMPLE_IDS,
  LAUNCH_SAMPLE,
  LAUNCH_SOUND_IDS,
  RELOAD_SAMPLE,
  RELOAD_SAMPLE_HITS,
  CUES_IN_SAMPLE,
  WEIGHT_INTENSITY,
  weaponSampleBank,
  weaponSampleDefaults,
} from './audio'
export type {
  WeaponAudio,
  WeaponAudioOptions,
  ShotExtras,
  ShotSound,
  ShotSoundInput,
  ShotSoundOptions,
  ShotSoundClass,
  SoundClassDef,
  DistanceCurve,
  EnergyCurve,
  MechanicalSoundId,
  SoundStep,
  Gunshot,
  GunshotInput,
  GunshotPlayed,
  CuePlayed,
  CasingSound,
  FlybySound,
  LaunchKind,
  RocketLaunchInput,
  RocketLaunchLayer,
  RocketLaunchPlayed,
  WeaponSampleOptions,
} from './audio'
export { buildProp, weaponProp, BODY_ACTIONS } from './props'
export { buildBodyActionModel } from './body-action-models'
export type { WeaponProp } from './props'
export { buildItemWeaponModel, buildThrowableModel, buildWeaponModel, defaultWeaponProps, hasThrowableModel, itemModelOfWeapon, registerWeaponItemModel } from './weapon-item-model'
export type { WeaponItemModel, WeaponModelDef, WeaponProps } from './weapon-item-model'
export { buildExplosiveModel, EXPLOSIVE_MODEL_IDS, hasExplosiveModel } from './models/explosives'
export { buildModeledProp, buildTripodMountedProp, modeledPropSpec } from './modeled-prop'
export { createWeaponProps } from './weapon-props'
export type { WeaponPropsOptions } from './weapon-props'
export { MODEL_ENTRIES, ARCHETYPE_MODELS, buildWeaponModelById, hasWeaponModel } from './models'
export type { ModelEntry, ModelFamily, ModelOptions, ModelParts, WeaponModel } from './models'
export { buildCartridge, buildCasing, buildRound, cartridgeShape } from './models/cartridge'
export { applyCondition } from './models/condition'
export { partRegistry } from './models/part-registry'
export { buildToolClips } from './animation/clip-set'
export type { ClipContext } from './animation/context'
export type { CartridgeShape } from './models/cartridge'
export { modelKit } from './models/kit'
export type { ModelKit, ModelMaterials } from './models/kit'
export { fitAttachmentModels } from './models/attachments/fit'
export type { AttachmentRig, FitAttachmentOptions } from './models/attachments/fit'
export { ATTACHMENT_MODELS } from './models/attachments/registry'
export { mountFrame, deriveFrames } from './models/attachments/mount-frames'
export type { MountFrame } from './models/attachments/mount-frames'
export type { AttachmentBuildContext, AttachmentModel, AttachmentModelBuilder, AttachmentModelRegistry, LaserRaycast } from './models/attachments/types'
export { rigUnderbarrel } from './models/attachments/rig-underbarrel'
export { rigStock } from './models/rig-stock'
export { VIEW_HOLD, toWorldLens } from './fx/view-hold'
export type { ViewHoldKind } from './fx/view-hold'
export { VIEW_MOTION } from './fx/viewmodel'
export { FAMILY_MOTIONS, TOOL_MOTIONS, sampleToolMotion } from './fx/tool-motion'
export type { ToolMotion, ToolMotionKey } from './fx/tool-motion'
export { GROUND_SLOT, HOLSTER_PLACEMENT, HOLSTER_THROW, HOLSTER_TOSS, THROWN_SLOT, SLING_HANG, buildHolsterRig, createHolsteredWeapons, holsteredModel } from './fx/holstered'
export type { HolsterRig, HolsteredWeapons, HolsteredWeaponsOptions } from './fx/holstered'
export { createMeleeInHand } from './fx/melee-in-hand'
export { createBodyGuns } from './fx/body-guns'
export { createBodyShields } from './fx/body-shields'
export type { BodyShield, BodyShields } from './fx/body-shields'
export { createShieldInHand } from './fx/shield-in-hand'
export type { ShieldAction, ShieldInHand } from './fx/shield-in-hand'
export { buildShieldModel, shieldItemId, shieldSpec } from './models/shield'
export type { BodyGun, BodyGunRequest, BodyGuns, PouchPlace } from './fx/body-guns'
export { createFirearmInHand } from './fx/firearm-in-hand'
export { buildMagazinePouch, buildPistolHolster } from './fx/carry-gear'
export type { MagazinePouch, PistolHolster } from './fx/carry-gear'
export type { SidearmAction, SidearmCarry, SupportHold } from './fx/sidearm-actions'
export type { FirearmInHand, FirearmInHandOptions, SupportGrip } from './fx/firearm-in-hand'
export type { MeleeHaft, MeleeInHand, MeleeInHandOptions } from './fx/melee-in-hand'
export { createMannequinTools } from './mannequin-tools'
export type { MeleeToolChoice, MeleeTools, MeleeToolsOptions } from './mannequin-tools'
