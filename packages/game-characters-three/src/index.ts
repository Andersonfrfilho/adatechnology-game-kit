/**
 * @adatechnology/game-characters-three: the three.js presentation of the living bodies. The instanced crowd body (GPU pose, LOD, baking,
 * variants, torn-off limbs) and the rich bodies (Bestiário v17 builder, survivors, animator, wounds). three.js is passed in by the host.
 */
export type { Three } from './three'
export { BODY_CHUNK, createBodyChunk } from './instanced/body-chunk'
export type { BodyChunkOptions } from './instanced/body-chunk'
export { buildInstancedBody, jointsOf } from './instanced/body-geometry'
export type { BodyJoints, BuildInstancedBodyParams } from './instanced/body-geometry'
export { createBodyMaterial } from './instanced/body-material'
export type { BodyMaterialParams } from './instanced/body-material'
export { createBodyBatch } from './instanced/body-batch'
export { ACCESSORY_BIT, GAIT_STYLE, STAGGER_POSE, TROUSER_PALETTE, clipSpeedOf, packIdentity, unpackIdentity } from './instanced/identity-layout'
export type { GaitStyle, IdentityLook } from './instanced/identity-layout'
export { createBodyChunkExt } from './instanced/body-chunk-ext'
export { CLIPS_BIT } from './instanced/identity-layout'
export { CLIP_BONES, CLIP_LIMIT, CLIP_RATE, CLIP_TEXELS, SEGMENT_CLIPS, bakeSegmentClips, clipIndexOf, createSegmentClipUniforms } from './instanced/segment-clips'
export type { ClipLimp, SegmentClipSet, SegmentClipSpec, SegmentClipUniforms } from './instanced/segment-clips'
export { KIT_ACCESSORIES, accessoryPlacement, buildKitAccessory } from './instanced/accessory'
export type { AccessoryAttach, KitAccessory } from './instanced/accessory'
export type { BodyBatch, BodyBatchMesh, BodyBatchOptions, BodyInstance } from './instanced/body-batch'
export { LOD_BAKE, LOD_BATCH_CAPACITY, LOD_CASTS_SHADOW, LOD_DISTANCES, LOD_SEGMENTS, lodAt } from './instanced/lod'
export { BAKE_NEUTRAL_POSE, bakeBody } from './instanced/bake'
export type { BakeBuilders, BakeSpec, BakedBody } from './instanced/bake'
export { bakeVariants, createVariantBatches } from './instanced/variants'
export type { VariantBatchesOptions } from './instanced/variants'
export { IMPOSTOR_ANGLES, IMPOSTOR_FRAMES, bakeImpostorAtlas } from './instanced/impostor-atlas'
export type { ImpostorAtlas, ImpostorAtlasOptions, ImpostorBody, ImpostorBox } from './instanced/impostor-atlas'
export { createImpostorBatch } from './instanced/impostor-batch'
export type { ImpostorBatch, ImpostorBatchOptions, ImpostorInstance } from './instanced/impostor-batch'
export { walkPoseVertex } from './instanced/impostor-pose'
export { createBlobShadowBatch } from './instanced/blob-shadow'
export type { BlobShadowBatch, BlobShadowOptions } from './instanced/blob-shadow'
export type { BodyVariant, VariantType } from './instanced/variants'
export { createFlyingLimbs } from './instanced/flying-limbs'
export type { FlyingLimb, FlyingLimbs, FlyingLimbsOptions, LimbEffects, LimbLaunch } from './instanced/flying-limbs'
export { createRigAnimator } from './rich/animator'
export type { PoseTargets, RichRig, RigAnimator, RigAnimatorOptions } from './rich/animator'
export { createBestBuilder } from './rich/best-builder'
export type { BestBuilder, BestBuilderOptions, BestTypeCard } from './rich/best-builder'
export { INSTANCED_HEIGHT_NORM, INSTANCED_PORT_SKULL_TOP_METRES, PORT_DEVIATIONS, RICH_HEIGHT_NORM, RICH_PORT_SKULL_TOP_METRES } from './rich/deviations'
export type { PortDeviation } from './rich/deviations'
export { createPersonBuilder } from './rich/person-builder'
export type { PersonBuilder, PersonBuilderOptions } from './rich/person-builder'
export type { ArmRig, BodySegment, LegRig, PersonCharacter, PersonExtra, PersonGroupSpec, PersonSpec } from './rich/types'
export { EXTRAS } from './rich/accessories/extras'
export { FACE_FEATURES } from './rich/accessories/face-features'
export { HATS } from './rich/accessories/hats'
export { HAND_ITEMS } from './rich/accessories/hand-items'
export { createEye, createGlowTexture, findEyes } from './eyes'
export type { EyeOptions, Eyes } from './eyes'
export { PENDULUM, createPendulum, stepPendulum } from './wounds/pendulum'
export type { Pendulum } from './wounds/pendulum'
export { blobGeometry, blobRadii, createWoundMaterials, makeCut, makeStump, ringWound } from './wounds/cut'
export type { WoundMaterials } from './wounds/cut'
export { createFlyingPieces } from './wounds/flying'
export type { FlyingPiece, FlyingPieces, FlyingPiecesOptions } from './wounds/flying'
export { exitWound, explodeChunks, gouge, starGeometry, woundDecal } from './wounds/marks'
export { woundBodyOf } from './wounds/segment-nodes'
export type { WoundBody, WoundNode } from './wounds/segment-nodes'
export { createWounds } from './wounds/wounds'
export type { Wounds, WoundsOptions } from './wounds/wounds'
export { bloodLookOfAge, createFluidsBridge } from './wounds/fluids-bridge'
export type { BloodAge, BloodLook, BloodLookOptions, BloodSink, FilmSink, FluidsBridge, FluidsBridgeOptions, WoundSpray } from './wounds/fluids-bridge'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export { createCharactersTestModule, CHARACTERS_AREA_ID, PERSON_ITEM_PREFIX, ZOMBIE_ITEM_PREFIX } from './testing'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export { HIT_PRESETS } from './testing'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export type { HitPreset } from './testing'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export type { CharactersTestOptions, ProfessionCard, UndeadCard, UndeadLike } from './testing'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export type { AreaContext } from './testing'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export { BODY_MATERIAL_DEF, registerBodyMaterial } from './testing'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export { personSpecOf } from './testing'
export { CHARACTER_SOUND_BANK, CHARACTER_SOUNDS, UNDEAD_VOICE_GROUP } from './audio/recipes'
export { BODY_SOUNDS, PLAYER_SOUNDS, UNDEAD_VOICES, UNDEAD_VOICE_SOURCES, createCharacterSound } from './audio/sound'
export type { BodySoundRule, CharacterSound, CharacterSoundOptions, CharacterSoundSink, CharacterSoundStyle, UndeadVoice, VoiceMoment, VoiceStep } from './audio/sound'
export { PLUNGE_STROKE_SECONDS, createPlayerAvatar } from './player/avatar'
export { BODY_SLOT_CLEARANCE, createBodySlots } from './player/body-slots'
export type { BodySlotName } from './player/body-slots'
export { createOutfit } from './player/outfit'
export type { Garment, Outfit, OutfitPart, OutfitSlot } from './player/outfit'
export { createBodyFoam, createFoamClusters } from './player/body-foam'
export type { BodyFoam, BodyFoamAmounts, BodyFoamAnchors, BodyFoamSurface, FoamPlace } from './player/body-foam'
export { createHandWater, palmFrameOf } from './player/hand-water'
export type { HandWater, HandWaterAnchor, HandWaterAnchors, PalmFrame } from './player/hand-water'
export type { AvatarClimbPose, AvatarEvent, AvatarFixturePose, AvatarItemUsePose, AvatarSwimPose, AvatarUpdate, PlayPoseOptions, PlayerAvatar, PlayerAvatarColors, PlayerAvatarOptions, PlayerAvatarSpec } from './player/avatar'
export type { AvatarViewMode } from './player/head-hiding'
export type { AvatarViewOptions } from './player/avatar'
export type { ReachView } from './player/arm-reach'
export { ARM_REACH, HAND_GROUP_BASIS } from './player/arm-reach'
export { ARM_JOINT_LIMITS, elbowFlexionOf, limitHandToForearm, wristAllowedForearm, wristAnglesOf, wristReachOf } from './joint-limits'
export type { WristAngles, WristParams } from './joint-limits'
export { toRoomAvatar } from './player/room-avatar'
export type { RoomAvatarLike, ToRoomAvatarOptions } from './player/room-avatar'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export { AVATAR_AREA_ID, createAvatarTestModule } from './testing'
/** @deprecated import from '@adatechnology/game-characters-three/testing' */
export type { AvatarTestOptions } from './testing'
export { createFirstPersonArms, FIRST_PERSON_BOB, FIRST_PERSON_COLORS, FIRST_PERSON_RIG, FIRST_PERSON_STANCES } from './first-person/arms'
export { solveTwoBone } from './first-person/ik'
export type { TwoBone } from './first-person/ik'
export type {
  FirstPersonArms,
  FirstPersonArmsOptions,
  FirstPersonArmsState,
  FirstPersonBob,
  FirstPersonColors,
  FirstPersonEvent,
  FirstPersonRig,
  RestPose,
  StanceDef,
} from './first-person/types'
export { BODY_LEVELS, CHILD_UP_TO_AGE, HAIR_CUTS, HAIR_STYLES, LAYER_COLORS, MANNEQUIN_COLORS, NO_LAYERS, createMannequin, createReadingLayers, defaultHairOf, hairCutOf, hairCutsFor, wearerOf } from './mannequin'
export type { BodyLevel, BoneInfo, HairAnchor, HairCut, HairStyle, HairWearer, LayerColors, Mannequin, MannequinColors, MannequinOptions, ReadingLayers, ReadingLayersHandle } from './mannequin'
