import type * as THREE_NS from 'three'
import { JOINT_DEFAULTS, resolveStrings as resolveDestructionStrings } from '@adatechnology/game-destruction'
import type { BlastOptions, DestructibleImpl, DestructibleSpec, DestructionEvent, DestructionWorld, JointState, Quat, RayHit, ToolKind, Vec3, CarryHands } from '@adatechnology/game-destruction'
import { createAudioSink } from '@adatechnology/game-audio'
import { DEFAULT_GROUND_LAYOUT, GROUND_BURST_MAX, GROUND_ID, createKitWorldSync, createLoading, physicsHostOf, probeOf } from '@adatechnology/game-kit-defaults/world'
import { MIN_PIECE_MASS_KG, dragSoundKey, impactKey, impactSoundKeys, specFromObject3D } from '@adatechnology/game-destruction-three'
import { bodyMass, FIRST_PERSON_LAYER, KNOCK_CHEST, KNOCK_DOWN_SPEED, knockOf, surfaceOfMaterial } from '@adatechnology/game-contracts'
import type { ClipSample, ControlledHand, HostGesture } from '@adatechnology/game-contracts'
import { createRoomBlowSounds } from './blow-sounds'
import type { BlowClaim } from './blow-sounds'
import { blowOfTool, createBodySounds, swingLead } from './body-sounds'
import type { Piece } from '@adatechnology/game-destruction-three'
import { arbitrateHands, createStrikeChain, dragMarkFor, FURNITURE_PUSH_DEFAULTS, interactionHandsFor, PLAYER_WALK_PUSH_NEWTONS } from '@adatechnology/game-player'
import { canChangeMeleeHands, canDualWield, createArsenal, createMeleeBlowCycle, DEFAULT_LOADOUT, realLoadout } from '@adatechnology/game-weapons'
import { aimHandUse, HAND_USES, handUseForSide, handUseStoops } from '@adatechnology/game-items'
import { createUseHands, handsHudUses } from './use-hands'
import { createWornOutfit } from './worn-outfit'
import { createWardrobe } from './wardrobe'
import { createHandGrasp } from './hand-grasp'
import { createBodyFrames } from './body-frames'
import { createDrawnView, createFrontView } from './front-view'
import { createShotBlock } from './shot-block'
import { createEmptyUseHands, createHandItemUse, defaultFluidUses, reversedHandUse, usedPoseTargets, handUseEffectText, handUsesOf, holdOptionsOf, inEyeFrame, type RoomUsePlayer } from './hand-item-use'
import { createHandToolEffects } from './hand-tool-use'
import { createLeafLocks } from './leaf-locks'
import { KICK_MASS, STEP_UP } from './walk-limits'
import { openingProgress } from './opening-progress'
import { createEyePlacement } from './eye-placement'
import { WATER_ENTRY_SPEED, WATER_SPLASH_SOUND, WAVE_GRIP, WAVE_WAKE, waterEntryAlong, type WaterEntry } from './water-entry'
import { setDownRotation } from './set-down'
import { createRoomHandWork, GESTURE_STEP_GAP, reachRoomOf, weaponHandOf } from './hand-work'
import { partInspectOf } from './part-inspect'
import type { Detonation, MountKind, ReloadRequest, Shot, TriggerResult, Use, WeaponState } from '@adatechnology/game-weapons'
import { createItemUse, ITEM_USES, LIQUIDS, resolveStrings as resolveFluidStrings } from '@adatechnology/game-fluids'
import type { FluidEvent, StainState } from '@adatechnology/game-fluids'
import { WATER_SHOT_BY_CALIBER, waterShotClassOf } from '@adatechnology/game-vfx'
import { createStaticBatcher, createTracers, type StaticBatcher } from '@adatechnology/game-render-three'
import type { FluidRenderer } from '@adatechnology/game-fluids-three'
import { checkAnimation, checkBench, sampleClip, checkDestructible, checkSpec, createEnvironmentBus, createRainCover, sealBlock, sealOpener, shotExtras, useToHit } from '@adatechnology/game-contracts'
import type { AnimationClipSpec, HandPose, HandTargets, MuzzleSource, HostEvent, HostTool, ToolHand, ModuleItemUse, TwistStroke, ModuleBench, HostMovable, ModuleHost, TestableModule, ToolCommand, ToolCommandResult } from '@adatechnology/game-contracts'
import { preciseHeapReader, type Scheduler } from '@adatechnology/game-runtime'
import { createArena } from './arena'
import { requireRoomPhysics } from './room-physics'
import { createTopStains } from './top-stains'
import { createVessels } from './vessels'
import { createPartLeaks } from './part-leaks'
import { HAND_RECORDED_IDS, leafFoleyOf, openSoundOf, pickupSoundOf, USE_SOUND_EVERY, useSoundOf } from './hand-sounds'
import type { Arena, ArenaTop } from './arena'
import { createBenchStore, type BenchStore } from './bench'
import type { BenchView, MetricRow } from './bench-panel'
import { buildFromSpec, structuredCloneSpec } from './build-from-spec'
import { createDebrisShot } from './debris-shot'
import { displacedVolume } from './displaced-volume'
import { createCarriedScenery } from './carried-scenery'
import { createArrowFlights } from './arrow-flights'
import { coneRays } from './cone-rays'
import { createShotLog } from './shot-log'
import { createExplosives, flyingBodyHit } from './explosives'
import { createBlastSettings } from './blast-settings'
import { createTestTable } from './test-table'
import { groundHostOf, toHostEvent } from './host-events'
import { createDualReload } from './dual-reload'
import { createLog } from './log'
import { createInvariantLog } from './invariant-log'
import { createRoomMetrics, heapMB, ROOM_METRICS } from './metrics'
import { createMemoryWatch } from './memory-watch'
import { createPerfChannel, perfCountsOf } from './perf-channel'
import { gpuInfoOf } from './gpu-info'
import { createRoomGpuSwitch, gpuChoiceOf } from './gpu-switch'
import { createNarrator } from './narrate'
import { bindDebrisToPlayer } from './debris-contacts'
import { withSweep } from './strike-sweep'
import { BLOW_JOLT, blowJoltOf, createPlayer, PLAYER_RADIUS, type PlayerSlam } from './player'
import { createModuleBlockers, type Blocked } from './module-blockers'
import { createSceneryBlocking } from './scenery-blocking'
import { createRoomPush, PUSH_REACH } from './furniture-push'
import { bodySlotPose, clampCarriedReach, itemPoseOf } from './carry-poses'
import { aimHeldUse, followHeldTarget, useNod } from './held-follow'
import { createContentsRelease } from './contents-release'
import { createContentsActions, GRAB_REACH } from './contents-take'
import { createPieceLift, heaviestMaterialOf, liveMassOf, specMassOf } from './piece-lift'
import { createHeldHands, holsterEventOf } from './held-hands'
import { createOffHand, CUTLERY_CLIP, heldWith } from './held-items'
import { createWeaponThrow, throwImpulse } from './weapon-throw'
import { chargedThrowSpeed, createChargeHold } from './charge-hold'
import { createThrownBlades } from './thrown-blades'
import { hostTool } from './host-tool'
import { slamHitOf } from './slam-hit'
import { createLentHands } from './hand-seat'
import { createFirstPersonLayer } from './first-person-layer'
import { twistTargets } from './twist-hand'
import type { RoomPushRider, RoomPushTarget } from './furniture-push'
import type { CarryDrag } from './furniture-carry'
import { createRoomShove } from './furniture-shove'
import { stepWalkPlan } from './walk-plan'
import { createAimedActions } from './aimed-actions'
import { createRoomControls } from './controls-host'
import { createRoomItems } from './controls-items'
import { roomBodyOf } from './step-toward'
import { catalogIdOf, matchItemId } from './controls-items-pick'
import { roomItemOf } from './module-item'
import { createBodyActions } from './body-actions'
import { createSeatKey } from './seat-key'
import { createSeating } from './seating'
import { createLadderClimbing } from './ladder-climbing'
import { createSwimming } from './swimming'
import { createLedgeProbe } from './ledge-probe'
import { createFooting } from './player-footing'
import { createKickLight } from './kick-light'
import { createFootfalls, createSurfaceUnderFeet } from './footfalls'
import { createRoomGroundWorks } from './room-ground-works'
import type { SeatHolder } from './seating'
import { createRoomDoors, DOOR_REACH } from './door-open'
import { createItemLeaves } from './item-leaves'
import { releaseObject3D } from '@adatechnology/game-shapes-three'
import { createFootprints, waterLift, type TerrainLoad } from '@adatechnology/game-terrain'
import { terrainProfileName } from '@adatechnology/game-terrain-three'
import { DEFAULT_HAND_STANCES, DEFAULT_STRIKE_CLIPS, THIRD_PERSON_DEFAULTS, isRoomBodySlot, shoulderAimed, thirdPersonPose } from './avatar'
import { SHOVEL, biteShareOf, digsWith, shovelful, toolConditionOf, type ShovelMode, type ToolCondition } from './shovel'
import type { CameraMode, RoomAvatar, RoomAvatarState, RoomBodyHit, ThirdPersonOptions, ThirdPersonPose } from './avatar'
import { resolveStrings } from './locale'
import { createCornerImage } from './corner-image'
import { createUi } from './ui'
import { createRoomBag } from './inventory-room'
import { createHandTake, createTakenInHand, partNameOf } from './hand-take'
import type { BagHost } from './inventory-room'
import { createModuleViews } from './module-views'
import type { HudState, InspectInfo, RoomUi } from './ui'
import { nextTurn, runSteps, runStepsAsync } from './steps'
import { layAreaSteps, layRowsSteps, type AreaHost } from './area-steps'
import { createRoomVitals } from './room-vitals'
import { ammoText, numberFormat } from './hud-format'
import { vehicleLeafKey } from './vehicle-leaf-key'
import { weaponMenuGroups } from './tool-menu-groups'
import type { BurningStain, Entry, FireZone } from './room-entry'
import { FIXED_DT, TOOL_MENU_KEY_LABELS, MASS_SYNC_KG, WATER_DENSITY_KG_M3, NO_STATE_PIECE_KG, LITERS_PER_CUBIC_METRE, HOLDER_EDGE, HOLDER_TOP_DROP, LEFT_HAND_KEY, OFF_HAND_SEED, DEFAULT_PARTICLE_LIMIT, BATCH_MIN_MESHES, UNBATCHED_OWNERS, SHOT_REACH, LOAD_EVERY, RESTING_GAP, PLAYER_FOOTPRINT, RESTING_SPEED, GRAVITY_EARTH, SHOVE_SPEED, METRICS_INTERVAL_S, MAX_STRIDE_SPEED, MARK_EVENTS } from './room-constants'
import type { AnimationInfo, ItemSize, ModuleReport, RoomMetricId, RoomPlayerKnock, RoomPlayerShove, ScenarioContext, ScenarioReport, SpawnedObject, TestRoom, TestRoomItem, TestRoomOptions, TestRoomScenario, UseStatus } from './types'

type Vars = Record<string, string | number>

const v3 = (v: THREE_NS.Vector3): Vec3 => [v.x, v.y, v.z]
const dist3 = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/**
 * Create the test room. See `TestRoomOptions`. The room owns a renderer, scene and camera unless you pass them; with your own renderer you call
 * `room.update(dt)` every frame and render yourself.
 */
export function createTestRoom(options: TestRoomOptions): TestRoom {
  const THREE = options.THREE
  const locale = options.locale ?? 'en'
  const S = resolveStrings(locale)
  const dStrings = resolveDestructionStrings(locale)
  const fStrings = resolveFluidStrings(locale)
  const t = (key: string, vars?: Vars): string => {
    let s = S.text[key] ?? key
    if (vars) for (const k of Object.keys(vars)) s = s.split(`{${k}}`).join(String(vars[k]))
    return s
  }
  // the loading indicator of the room (and of its modules, as `host.loading`): any slow job shows a spinner or a bar so that the page never looks frozen; `ui: false` keeps the state and draws nothing
  const loading = createLoading({ container: options.container, draw: options.ui !== false, working: t('loading.working') })
  // the small corner picture a module can lend (`host.cornerImage`); `ui: false` draws nothing
  const cornerImage = options.ui !== false ? createCornerImage({ container: options.container, labels: { open: t('corner.open'), close: t('corner.close'), source: t('corner.source') } }) : null
  const num = numberFormat(locale)
  // ---------------------------------------------------------------------------------------------------------------------------------------
  // The world: the kit's host (`createKitWorldSync`, spec 011) makes the renderer, scene, camera, sun, ground, destruction, liquids, sound, effects, the
  // render budget and the frame. The room passes every option it has: its own physics (the page's loop, never 'jolt'), no workers of the host, and the
  // debris switches and the blast pacing explicit, off when the page leaves them out
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const arenaSize = options.arenaSize ?? 14
  const arena: Arena = createArena(THREE, arenaSize, options.scenery, options.tap)
  const quality = options.quality ?? 'medium'
  let simTime = 0
  const log = createLog({ exportCancelled: () => t('log.export_cancelled'), trimmed: (v) => t('log.trimmed', v) })
  log.setClock(() => simTime)
  const gpuChoice = gpuChoiceOf({ ...(typeof location === 'undefined' ? {} : { search: location.search }), ...(typeof localStorage === 'undefined' ? {} : { storage: localStorage }) })
  const kit = createKitWorldSync<Entry>(THREE, {
    container: options.container,
    renderer: options.renderer,
    powerPreference: gpuChoice,
    scene: options.scene,
    camera: options.camera,
    world: options.world,
    worldOptions: options.worldOptions,
    fluids: options.fluids,
    liquids: options.liquids,
    surfaces: [...arena.surfaces, ...(options.surfaces ?? [])],
    // the room's floor is paving: it soaks far less than bare soil
    groundPorosity: 0.05,
    locale,
    audio:
      options.audio === false
        ? false
        : {
            engine: options.audio,
            samplesBaseUrl: options.samplesBaseUrl,
            userSamplesBaseUrl: options.userSamplesBaseUrl,
            fittedSounds: options.fittedSounds,
            // the hand's sounds (a door, an item taken) load on the first key or click with the destruction's, so even the first one is the recording
            preloadIds: HAND_RECORDED_IDS,
            onUserSounds: (own) => log.add({ channel: 'event', type: 'user_sounds', text: `sons do dono: ${own.playing.length} tocando, ${own.behindKit.length} atrás do SDK`, data: { playing: own.playing, behindKit: own.behindKit } }),
          },
    onSound: options.onSound,
    bounds: [-arenaSize, -arenaSize, arenaSize, arenaSize],
    ground: options.ground,
    groundName: t('ground.name'),
    terrainBudget: options.terrainBudget,
    physics: requireRoomPhysics(options.physics),
    workers: 0,
    quality,
    // the player's graphics settings (game-graphics): only on a renderer the room owns, and only when the page asks (the example page does; tests keep the fixed look)
    graphics: options.graphics ? { ...(options.graphics === true ? {} : options.graphics), loading, label: t('loading.graphics'), ui: options.ui !== false } : false,
    debris: { ...options.debris, blast: options.debris?.blast ?? false, groundWorker: options.debris?.groundWorker ?? false, heldIgnores: () => player.shadowBody() },
    blastPacing: options.blastPacing ?? false,
    blastShove: options.blastShove,
    lightSizes: options.lightSizes,
    framesInFlight: options.framesInFlight,
    frame: { budgetMs: options.frameBudgetMs ?? 8, targetMs: options.frameTargetMs, onError: (error, system) => reportFrameError(error, system) },
    random: () => rnd(),
  })
  const { gl, scene, camera } = kit.view
  const container = options.container
  const ownRenderer = kit.view.ownsRenderer
  const dom = gl.domElement
  const resize = kit.view.resize
  const world = kit.destruction.world
  const renderer = kit.destruction.renderer
  const terrain = kit.ground.terrain
  const groundAt = kit.ground.at
  const { fluids, view: fluidView, film, water } = kit.liquids
  const audio = kit.sound.audio
  const playSound = kit.sound.play
  const vfx = kit.effects
  const { lights, pools, graphics, blastPacing } = kit
  const scheduler = kit.frame.scheduler
  scene.add(arena.group)
  // the extra views (mirrors, reversing cameras) and the main-view takeover that modules ask for
  const moduleViews = createModuleViews(THREE, gl)

  const partStands = (object: string, part: string): boolean => {
    const p = world.part(object, part)
    return !!p && p.status !== 'broken' && p.status !== 'melted' && p.status !== 'ashes' && !renderer.piece(object)
  }
  const topOk = (t: ArenaTop): boolean => (t.boards ? t.boards.some((b) => partStands(t.id, b.part)) : partStands(t.id, t.topPart))
  /** Whether the top holds what is at (x, z): the board there, on a top of boards. */
  const topHolds = (t: ArenaTop, x: number, z: number): boolean => (t.boards ? t.boards.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && partStands(t.id, b.part)) : topOk(t))
  // tops of spawned objects that hold others (a module's counter, a shelf board): loose things rest on them while the object stands where it was laid (a piece holds them by its own box)
  const restingTops: Array<{ objectId: string; minX: number; maxX: number; minZ: number; maxZ: number; top: number }> = []
  /** Counts the steps of the simulation (scripted ones too): the drawn boxes of the holders are measured once a step. */
  let simulationStamp = 0
  // the drawn boxes of each holder, measured once a frame: what the blast took off it no longer holds anything (no collider without geometry)
  const holderBoxes = new Map<string, { stamp: number; boxes: Array<[number, number, number, number, number, number]> }>()
  const holderTopAt = (c: (typeof restingTops)[number], x: number, z: number): number => {
    let known = holderBoxes.get(c.objectId)
    if (!known || known.stamp !== simulationStamp) {
      known = { stamp: simulationStamp, boxes: renderer.shownBoxes(c.objectId) }
      holderBoxes.set(c.objectId, known)
    }
    let top = 0
    for (const b of known.boxes) {
      if (x < b[0] - HOLDER_EDGE || x > b[3] + HOLDER_EDGE || z < b[2] - HOLDER_EDGE || z > b[5] + HOLDER_EDGE || b[4] < c.top - HOLDER_TOP_DROP) continue
      top = Math.max(top, Math.min(c.top, b[4]))
    }
    return top
  }
  const restingTopAt = (x: number, z: number): number => {
    let top = 0
    for (const c of restingTops) {
      if (x <= c.minX || x >= c.maxX || z <= c.minZ || z >= c.maxZ || c.top <= top || !world.has(c.objectId) || renderer.piece(c.objectId)) continue
      top = Math.max(top, holderTopAt(c, x, z))
    }
    return top
  }
  /** What lay on a holder that an event touched looks under itself again at once, instead of waiting for its turn: the top it lay on may be gone. */
  const wakeOnHolder = (objectId: string): void => {
    for (const c of restingTops) {
      if (c.objectId !== objectId) continue
      holderBoxes.delete(objectId)
      renderer.wakeRegion((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2, Math.hypot(c.maxX - c.minX, c.maxZ - c.minZ) / 2 + HOLDER_EDGE)
    }
  }
  const sceneryTopAt = (x: number, z: number): number => {
    let top = 0
    for (const t of arena.tops) if (t.top > top && x > t.minX && x < t.maxX && z > t.minZ && z < t.maxZ && topHolds(t, x, z)) top = t.top
    return top
  }
  // the floor is the terrain; a top (a table, a counter, a holder's board) answers only where there is one
  kit.ground.addProvider(() => sceneryTopAt)
  kit.ground.addProvider(() => restingTopAt)
  const defaultGround = options.ground ?? DEFAULT_GROUND_LAYOUT
  // the ground laid with the pits of the items in it dug, and the ladders of the items and of the module (`room-ground-works.ts`)
  const groundWorks = createRoomGroundWorks({ terrain, wakeRegion: (x, z, radius) => renderer.wakeRegion(x, z, radius), base: defaultGround })

  // what was spilt on a top goes with it (pushed, tipped over, broken or burnt away); a vessel that breaks and a part that leaks let their liquid fall
  const rootOf = (id: string): THREE_NS.Object3D | undefined => renderer.piece(id)?.root ?? entries.get(id)?.so.root
  const vessels = createVessels({ THREE, world, fluids, view: fluidView })
  const partLeaks = createPartLeaks({ THREE, world, fluids, rootOf })
  const topStains = createTopStains({ THREE, world, fluids, tops: arena.tops, objects: arena.objects, rootOf })
  const itemUseDefs = [...ITEM_USES, ...(options.itemUses ?? [])]
  const handUseDefs = [...HAND_USES, ...(options.handUses ?? [])]

  const rendererPieces = new Map<string, Piece>()
  const entries = kit.objects
  const invariants = createInvariantLog({ log, t, destruction: kit.destruction, subjectOf: (objectId) => { const e = entries.get(objectId); return e && { name: e.name, itemId: e.so.itemId } } })
  const splitOf = new Map<string, Entry>()

  // the body's own sounds (jump, landing, the swing and the knuckles, sole or blade of a blow); the footsteps are the player module's, on the footfalls the room sends
  const bodySounds = createBodySounds(audio)
  const blowSounds = createRoomBlowSounds(bodySounds)

  // a blast moves what is heavy but not nailed down: the renderer makes it a piece the moment the shove reaches it
  kit.destruction.shoveable((objectId) => {
    const e = entries.get(objectId)
    return e?.free === true && !e.piece
  })
  kit.destruction.on('loosened', (objectId, piece, cause) => {
    const e = entries.get(objectId)
    if (!e) return
    e.piece = piece
    leaveFootprint(objectId)
    rendererPieces.set(objectId, piece)
    if (!handTake.wasTakenFrom(objectId)) action('loosened', t(cause === 'blast' ? 'act.loosened' : cause === 'ground' ? 'act.lost_ground' : 'act.came_apart', { name: e.name }), { objectId, itemId: e.so.itemId })
  })
  // after a break the collision of the object is measured again from what is still drawn; what stood on nothing was let go, and a kit rule that made energy, are bugs the room says aloud
  kit.destruction.on('brokenChecked', (objectId, released) => {
    bodyBoxes.delete(objectId)
    if (standingIds.includes(objectId)) leaveFootprint(objectId)
    if (released) invariants.brokenFloating(objectId)
    contentsRelease(objectId)
  })
  kit.destruction.on('piece', (piece) => {
    rendererPieces.set(piece.objectId, piece)
    // find the entry it came from: the one whose spec holds all its parts and that is nearest
    const st = world.state(piece.objectId)
    if (!st) return
    let best: Entry | null = null
    let bestD = Infinity
    for (const e of entries.values()) {
      const spec = specs.get(e.so.objectId)
      if (!spec) continue
      const ids = new Set(spec.parts.map((p) => p.id))
      if (!st.parts.every((p) => ids.has(p.id))) continue
      const d = e.so.root.position.distanceTo(piece.root.position)
      if (d < bestD) {
        bestD = d
        best = e
      }
    }
    if (best) splitOf.set(piece.objectId, best)
    // a part that came away is no longer under what the object holds: what rested on it goes now, before the rest of the object moves on with the stack
    if (best) contentsRelease(best.so.objectId)
    handTake.arrived(piece)
  })
  // a module let an object go for good (a house replaced) and the renderer took its pieces out of the world: the room forgets them too
  kit.destruction.on('released', (pieceIds) => {
    for (const id of pieceIds) for (const forget of [rendererPieces, splitOf, bodyBoxes, inWater, prevVy]) forget.delete(id)
  })

  // the ground is an object of the world: shots, blows, blasts and flames reach it like anything else
  /** A charge goes off in or over water: what the water does, and whether it went off under it. */
  const blastWater = (detonation: Detonation): { readonly underwater: boolean } | null => {
    const here = terrain.waterAt(detonation.point[0], detonation.point[2])
    if (!here) return null
    const kind = arsenal.explosives.get(detonation.explosive)?.kind
    const plan = water.blast({ point: detonation.point, level: here.level, depth: here.depth, explosive: detonation.explosive, ...(detonation.tnt !== undefined ? { tnt: detonation.tnt } : {}), ...(kind ? { kind } : {}) })
    const surface: Vec3 = [detonation.point[0], here.level, detonation.point[2]]
    audio?.play(WATER_SPLASH_SOUND, { position: surface, volume: 1, intensity: 1 })
    // the rain of the column falls back a second later
    if (plan.columnHeight > 1) audio?.play(WATER_SPLASH_SOUND, { position: surface, volume: 0.5, intensity: 0.4, delay: Math.sqrt((2 * plan.columnHeight) / GRAVITY_EARTH) * 1.6 })
    const where = plan.underwater ? 'under' : plan.burstDepth < -0.3 ? 'over' : 'surface'
    action('water_blast', t('act.water_blast', { explosive: detonation.explosive, where: t(`water.${where}`), height: num(plan.columnHeight, 1), ring: num(plan.shockRadius, 1) }), {
      data: { explosive: detonation.explosive, tnt: plan.tnt, where, underwater: plan.underwater, columnHeight: plan.columnHeight, domeRadius: plan.domeRadius, shockRadius: plan.shockRadius, waveAmplitude: plan.waveAmplitude, point: detonation.point },
    })
    return { underwater: plan.underwater }
  }
  const specs = new Map<string, DestructibleSpec>()
  const loose = kit.pieces.all

  const arsenal = options.arsenal ?? createArsenal({ locale, weapons: options.weapons, seed: 1 })
  // the default hotbar holds the real weapons (the Beretta 92FS, the AK-47...) where the default loadout names a generic gun; a page's own loadout is kept as it is
  const loadout = (options.loadout ?? realLoadout(arsenal, DEFAULT_LOADOUT)).filter((id) => arsenal.weapons.has(id))
  const tools = new Map<string, WeaponState>()
  let toolIndex = Math.max(0, loadout.indexOf('hand'))
  let toolId = loadout[toolIndex] ?? 'hand'
  let carriedTool: { readonly weaponId: string; readonly itemId: string; readonly name: string; readonly saved: NonNullable<ReturnType<DestructionWorld['serializeObject']>> } | null = null
  const toolSettings: { condition?: string; ammoQuality?: string } = {}
  let fuseLength: number | undefined
  const SETTING_IDS = { condition: 'condition', ammoQuality: 'ammo_quality', fuseLength: 'fuse_length' } as const
  const toolState = (id: string): WeaponState => {
    let s = tools.get(id)
    if (!s) {
      s = arsenal.create(id, { seed: 7, reserve: 999, ...toolSettings })
      s.setFuseLength(fuseLength)
      s.refill()
      tools.set(id, s)
    }
    return s
  }
  let tool = toolState(toolId)
  // a tool in the left hand too (`rules.dualWield` of the arsenal): a state of its own, apart from `tools`, so two of the same weapon count their rounds apart
  let offToolId: string | null = null
  let offTool: WeaponState | null = null
  /** The states of what the left hand has held, as `tools` for the right: one taken again has the rounds it was put away with. */
  const offTools = new Map<string, WeaponState>()
  /** The left hand holds a weapon and the right none: the first button is its trigger. */
  const isLeftAlone = (): boolean => offTool !== null && (tool.def.category === 'hand' || tool.def.id === 'fists')
  let offHeld = false
  let offFirst = false
  // the hand that fired last: Q (fire mode) and B (safety) act on its weapon with a tool in each hand
  let firedHand: ToolHand = 'R'

  const catalogMap = new Map<string, TestRoomItem>()
  for (const i of options.catalog) catalogMap.set(i.id, i)
  const catalog = [...options.catalog]
// the picture of each tool of the hotbar, by arsenal id: what the modules name (`TestableModule.toolThumbnails`), else the silhouette of the catalogue item that equips it
const toolThumbnails = new Map<string, string>()
const thumbnailOfTool = (id: string): string | undefined => toolThumbnails.get(id) ?? catalog.find((item) => item.weapon === id && item.thumbnail)?.thumbnail

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Names and narration
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const entryOf = (objectId: string): Entry | undefined => entries.get(objectId) ?? splitOf.get(objectId)
  const nameOf = (objectId: string): string => {
    const e = entries.get(objectId)
    if (e) return e.name
    const s = splitOf.get(objectId)
    return s ? (partNameOf({ world, spec: specs.get(s.so.objectId), objectId, text: S.text }) ?? `${s.name} (${t('piece')})`) : objectId
  }
  const vitals = createRoomVitals(t)
  const narrator = createNarrator({
    world,
    fluids,
    log,
    now: () => simTime,
    t,
    num,
    nameOf,
    itemIdOf: (id) => entryOf(id)?.so.itemId,
    materialName: (id) => S.text[`material.${id}`] ?? dStrings.materialNames[id] ?? id,
    liquidName: (id) => fStrings.liquids[id] ?? id,
    jointKind: (k) => dStrings.jointKinds[k as keyof typeof dStrings.jointKinds] ?? k,
    toolName: (k) => dStrings.toolKinds[k as keyof typeof dStrings.toolKinds] ?? k,
    locatePart: (objectId, partId) => {
      const own = world.part(objectId, partId)
      if (own) return { objectId, part: own }
      for (const [id, owner] of splitOf) {
        if (owner.so.objectId !== objectId) continue
        const p = world.part(id, partId)
        if (p) return { objectId: id, part: p }
      }
      return null
    },
    containerName: (cid) => {
      for (const e of entries.values()) if (e.containerId === cid) return { name: e.name, objectId: e.so.objectId, itemId: e.so.itemId }
      return undefined
    },
  })

  let pending: DestructionEvent[] = []
  const eventListeners = new Set<(d: unknown) => void>()
  const listeners: Record<string, Set<(d: unknown) => void>> = { spawn: new Set(), tool: new Set(), grab: new Set(), throw: new Set(), event: eventListeners, camera: new Set(), footfall: new Set() }
  const fire = (type: string, data: unknown): void => {
    for (const fn of listeners[type] ?? []) fn(data)
  }
  world.on('*', (ev) => {
    pending.push(ev)
  })
  fluids.on('*', (ev: FluidEvent) => {
    if (ev.type === 'drink') vitals.drank(ev.thirst)
    narrator.fluid(ev)
    fire('event', ev)
  })

  const reports = kit.reports
  // a quick run of weapon changes by the player's own input (the wheel, the number keys) is one line: the last weapon equipped, decided by the real clock
  let toolFromInput = false
  let toolRunKey = 0
  let toolRunMs = Number.NEGATIVE_INFINITY
  reports.on((report) => {
    const entry = { channel: 'action' as const, ...report, text: report.text ?? report.type, ...(report.data ? { data: { ...report.data } } : {}) }
    if (report.type !== 'tool') {
      log.add(entry)
      return
    }
    const now = performance.now()
    if (!toolFromInput || now - toolRunMs > 1000) toolRunKey++
    toolRunMs = toolFromInput ? now : Number.NEGATIVE_INFINITY
    // the key names the run; the window is huge because a new run takes a new key
    if (toolFromInput) log.coalesce(`tool:${toolRunKey}`, entry, Number.MAX_SAFE_INTEGER)
    else log.add(entry)
  })
  const action = (type: string, text: string, extra: Partial<{ objectId: string; itemId: string; part: string; data: Record<string, unknown>; material: string }> = {}): void => reports.emit({ type, text, ...extra })

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Flush: events of the frame -> log, fluids glue, fire glue
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const tmpV = new THREE.Vector3()
  const tmpV2 = new THREE.Vector3()
  const tmpQ = new THREE.Quaternion()
  const tmpM = new THREE.Matrix4()

  const hostOf = (e: Entry): { objectId: string; root: THREE_NS.Object3D } => {
    if (e.fluidPart && !e.arena && !world.part(e.so.objectId, e.fluidPart)) {
      for (const [id, owner] of splitOf) {
        if (owner === e && world.part(id, e.fluidPart)) {
          const p = rendererPieces.get(id)
          if (p) return { objectId: id, root: p.root }
        }
      }
    }
    return { objectId: e.so.objectId, root: e.so.root }
  }

  const puncture = (ev: Extract<DestructionEvent, { type: 'leak' }>): void => {
    const e = entryOf(ev.object)
    if (!e?.containerId || e.fluidPart !== ev.part) return partLeaks.start(ev)
    const host = hostOf(e)
    host.root.updateMatrixWorld(true)
    tmpM.copy(host.root.matrixWorld).invert()
    const local = tmpV.set(ev.point[0], ev.point[1], ev.point[2]).applyMatrix4(tmpM)
    local.x -= e.fluidOffset[0]
    local.y -= e.fluidOffset[1]
    local.z -= e.fluidOffset[2]
    host.root.getWorldQuaternion(tmpQ).invert()
    const n = tmpV2.set(ev.direction[0], ev.direction[1], ev.direction[2]).applyQuaternion(tmpQ)
    const part = world.part(host.objectId, ev.part)
    const hole = part?.holes[part.holes.length - 1]
    fluids.puncture(e.containerId, [local.x, local.y, local.z], [n.x, n.y, n.z], hole?.diameter ?? 0.009)
  }

  const flush = (): void => {
    if (pending.length === 0) return
    const batch = pending
    pending = []
    narrator.events(batch)
    for (const ev of batch) {
      if (ev.object) wakeOnHolder(ev.object)
      if (ev.type === 'leak') puncture(ev)
      else if (ev.type === 'ignite') igniteNear(ev.point, 0.9)
      else if (ev.type === 'explode') {
        emitHost({
          type: 'explosion',
          source: ev.object,
          point: ev.point,
          energy: ev.energy,
          radius: ev.radius,
          cause: 'part',
          ...(ev.effect !== undefined ? { explosive: ev.effect } : {}),
          ...(ev.tnt !== undefined ? { tnt: ev.tnt } : {}),
          ...(ev.lethalRadius !== undefined ? { lethalRadius: ev.lethalRadius } : {}),
        })
      }
      fire('event', ev)
      options.onEvent?.(ev)
    }
  }
  log.setBeforeRead(flush)

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Player
  // ---------------------------------------------------------------------------------------------------------------------------------------
  let useHeld = false
  let useFirst = false
  const charge = createChargeHold({ turn: (pitch, yaw) => player.turnBy(pitch, yaw) }) // G or the right button held winds up a throw, the left one held draws a bow, a long hold tires the arm (`charge-hold.ts`)
  /** What modules ask the walking player to stay out of (`ModuleHost.addBlocker`). */
  const blockers = new Set<Blocked>()
  const moduleBlockers = new Set<Blocked>() // the modules' ones (a house's walls): a carried thing stays out of them too
  const moduleBlocking = createModuleBlockers({ all: blockers, modules: moduleBlockers }, renderer, !!kit.physics.services)
  const { drawnScenery, followedBody, followerOwns, followedBodyBlocks } = createSceneryBlocking(arena, entries, () => player.feet)
  blockers.add(followedBodyBlocks)
  // the footprints that still hold: the player and the push read this same list
  const standingColliders: Array<[number, number, number, number]> = []
  const standingIds: Array<string | null> = []
  /** Scenery too wide for the renderer's boxes that came loose: the body stops the player from then on (`inTheWay`), wherever it goes. */
  const footprintsWithBody = new Set<string>()
  /** Every piece of the scenery back where it stands. */
  const standFootprints = (): void => {
    standingColliders.length = 0
    standingIds.length = 0
    footprintsWithBody.clear()
    arena.colliders.forEach((collider, i) => {
      if (drawnScenery(i) || followedBody(arena.colliderIds[i] ?? null) || (kit.physics.services && arena.tapPost?.collider === collider)) return
      standingColliders.push(collider)
      standingIds.push(arena.colliderIds[i] ?? null)
    })
  }
  standFootprints()
  const tapSolids = kit.physics.services && arena.tapPost ? [arena.tapPost.solid] : null
  if (tapSolids) renderer.setHostSolids('arena:tap', () => tapSolids)
  /** The object is a body now: the footprint it had where it stood no longer means anything. */
  const leaveFootprint = (objectId: string): void => {
    const i = standingIds.indexOf(objectId)
    if (i < 0) return
    standingIds.splice(i, 1)
    standingColliders.splice(i, 1)
    footprintsWithBody.add(objectId)
  }
  const footing = createFooting({ renderer, world: () => world ?? null, followerOwns })
  // light pieces at the feet are kicked along (`kick-light.ts`)
  const kickLight = createKickLight({
    THREE, renderer, feet: () => player, mass: () => playerMass,
    onKick: (pc, impulse) => {
      const entry = entries.get(pc.objectId)
      if (entry) log.coalesce(`kick:${pc.objectId}`, { channel: 'action', type: 'kick', text: t('act.kick', { name: entry.name, speed: num(impulse / pc.mass, 1) }), objectId: pc.objectId, itemId: entry.so.itemId, data: { massKg: Math.round(pc.mass * 100) / 100, impulseNs: Math.round(impulse * 1000) / 1000 } }, 1)
    },
  })
  /** The body whose guard the right button holds up now (`RoomAvatar.guard`), or null. */
  let guarding: RoomAvatar | null = null
  /** Nothing in the hands, no weapon or tool: bare hands. */
  const bareHands = (): boolean => !heldPiece && !offHand.piece && !carriedTool && !offTool && (tool.def.id === 'hand' || tool.def.id === 'fists')
  const player = createPlayer(THREE, {
    camera,
    dom,
    colliders: standingColliders,
    footing,
    blockers,
    bodiedBlockers: moduleBlocking.bodied,
    limit: arenaSize,
    floorAt: terrain.footAt,
    speedAt: terrain.walkFactorAt,
    start: arena.playerStart,
    gaitsOf: () => {
      const gaits = avatar?.gaits?.() ?? null
      return gaits && bodyHeading?.()?.free && cameraMode === 'third' ? { walk: gaits.walk, run: gaits.run, crouchWalk: gaits.crouchWalk } : gaits
    },
    proneOf: () => avatar?.prone?.() ?? null,
    headElevationOf: () => avatar?.headElevation?.() ?? null,
    // the first person only: seen from the shoulder, a body on the floor keeps the player's own look
    fallingOf: () => !thirdActive() && avatar?.falling?.() === true,
    atEyesOf: () => !thirdActive(),
    crouchKeys: options.crouch?.keys, afterView: () => placeEye(), ...(kit.physics.services ? { engine: { services: kit.physics.services, scheduler, stepHeight: STEP_UP, fall: { report: invariants.playerFell, tileAt: (x, z) => renderer.groundTileAt(x, z), frame: () => { const stats = scheduler.stats(); return { substeps: stats.substepsLastFrame, droppedSeconds: stats.droppedSeconds } } } } } : {}),
    onSlam: (event) => slamPlayer(event),
    onFeet: (event) => {
      const at = player.position
      if (event.type === 'jump') bodySounds.jump(at)
      else {
        bodySounds.land(surfaceUnderFeet(), event.speed, at)
        action('landing_player', t('act.player_land', { speed: num(event.speed, 1) }), { data: { speedMs: Math.round(event.speed * 100) / 100, surface: surfaceUnderFeet() } })
      }
    },
    hooks: {
      look: (dx, dy) => frontView.turn(dx, dy),
      primaryDown: () => {
        if (tool.def.category === 'bow' && !offTool) return charge.begin('bow', simTime)
        if (isLeftAlone() && !entries.held) return void (offHeld = offFirst = true)
        useHeld = true
        useFirst = true
      },
      primaryUp: () => {
        if (charge.loose(simTime, () => useTool(0, false))) return
        useHeld = false
        releaseTrigger()
        if (offHeld && isLeftAlone()) {
          offHeld = false
          releaseTrigger('L')
        }
      },
      secondary: () => {
        // with a tool in each hand the right button is the left hand's trigger
        if (offTool && !entries.held) {
          offHeld = true
          offFirst = true
          return
        }
        if (entries.held || carriedTool) charge.begin('throw', simTime)
        // bare hands, a body with a guard: the right button raises it while held (`RoomAvatar.guard`)
        else if (bareHands() && avatar?.guard?.(true) === true) guarding = avatar
        else grab()
      },
      secondaryUp: () => {
        if (guarding) {
          guarding.guard?.(false)
          guarding = null
        }
        throwCharged()
        if (!offHeld) return
        offHeld = false
        releaseTrigger('L')
      },
      key: (code, down, e) => onKey(code, down, e),
      wheel: (dir) => cycleTool(dir),
    },
  })
  player.look(arena.playerStart, [0, 1.5, arena.wallZ])
  bindDebrisToPlayer(vfx.world.workshop(), player)
  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Spawning
  // ---------------------------------------------------------------------------------------------------------------------------------------
  let counter = 0
  let slot = 0
  const maxCarry = options.maxCarryKg ?? 60

  /** How far from straight ahead (cosine) something can be and still be what the player leans on. */
  const PUSH_AHEAD = 0.6
  /** How far the base of a loose thing may be from the top of a pushed piece and still rest on it, metres. */
  const RIDER_GAP = 0.06
  /** A pushable piece whose base is higher than this stands on something: a module's bodies do not shove it. */
  const MOVABLE_MAX_BASE = 0.12
  /** How far in from the side of a base its feet (or its edge) scrape the floor, metres. */
  const FOOT_INSET = 0.06
  const heaviestMaterial = (id: string): string | undefined => heaviestMaterialOf(world.state(id)?.parts ?? [])
  /** What the player stands against when the aim is not on it (from the shoulder the aim of something low falls on the floor beside it): the closest thing ahead within arm's reach. */
  const leanedOn = (): RoomPushTarget | null => {
    const fx = -Math.sin(player.yaw)
    const fz = -Math.cos(player.yaw)
    let best: Entry | null = null
    let bestDistance = PUSH_REACH
    for (const e of entries.values()) {
      if (!e.pushable || (!e.piece && !e.free)) continue
      const b = bodyBox(e)
      if (!b) continue
      const dx = Math.max(b.minX, Math.min(b.maxX, player.x)) - player.x
      const dz = Math.max(b.minZ, Math.min(b.maxZ, player.z)) - player.z
      const distance = Math.hypot(dx, dz)
      if (distance >= bestDistance || (distance > 1e-3 && (dx * fx + dz * fz) / distance < PUSH_AHEAD)) continue
      best = e
      bestDistance = distance
    }
    return best ? { objectId: best.so.objectId, root: best.so.root, name: nameOf(best.so.objectId), piece: best.piece ?? null } : null
  }
  /** The loose things whose base lies on the top of `box` (a cup on a table), not themselves pushable: they ride on the piece pushed. */
  const ridersOn = (objectId: string, box: { readonly min: Vec3; readonly max: Vec3 }): RoomPushRider[] => {
    const found: RoomPushRider[] = []
    for (const e of entries.values()) {
      const id = e.so.objectId
      if (id === objectId || e.pushable || !e.so.root.parent) continue
      // measured afresh: a body asleep keeps the box it had, and one carried on a pushed piece moved without waking
      bodyBoxes.delete(id)
      const b = bodyBox(e)
      if (!b || Math.abs(b.base - box.max[1]) > RIDER_GAP) continue
      const x = (b.minX + b.maxX) / 2
      const z = (b.minZ + b.maxZ) / 2
      if (x < box.min[0] || x > box.max[0] || z < box.min[2] || z > box.max[2]) continue
      found.push({ objectId: id, root: e.so.root, piece: rendererPieces.get(id) ?? null, massKg: massOfObject(id), material: heaviestMaterial(id) })
    }
    return found
  }
  const makePushPiece = (objectId: string): Piece => {
    const piece = renderer.makePiece(objectId, { mass: pieceMassOf(objectId) })
    const e = entries.get(objectId)
    if (e) e.piece = piece
    rendererPieces.set(objectId, piece)
    leaveFootprint(objectId)
    return piece
  }
  const pushDragSound = (objectId: string, point: Vec3, volume: number): void => playSound(dragSoundKey(world.materials.get(heaviestMaterial(objectId) ?? '')), point, volume)
  const pushRules = { ...FURNITURE_PUSH_DEFAULTS, ...options.push }
  /** A liquid spilled on the top of a pushed piece goes with it (the table's top is a surface of the fluids by the table's id). */
  const pushMoved = (objectId: string, dx: number, dz: number): void => fluids.moveSurface(objectId, [dx, 0, dz])
  /** Dragging scratches the floor under the two sides of the base, as the floor's material marks (game-player `dragMarks`): a stretch at a time, kept by the effects' marks. */
  const pushDragged = (_objectId: string, drag: CarryDrag): void => {
    const cx = (drag.min[0] + drag.max[0]) / 2
    const cz = (drag.min[2] + drag.max[2]) / 2
    const mark = dragMarkFor(surfaceOfMaterial(terrain.columnAt(cx, cz).material), pushRules)
    if (!mark) return
    const nx = -drag.uz
    const nz = drag.ux
    const across = Math.max(0, Math.abs(nx) * (drag.max[0] - drag.min[0]) / 2 + Math.abs(nz) * (drag.max[2] - drag.min[2]) / 2 - FOOT_INSET)
    for (const side of [-1, 1]) {
      vfx.world.scrape({
        x: cx - drag.ux * drag.length / 2 + nx * across * side,
        y: terrain.heightAt(cx, cz),
        z: cz - drag.uz * drag.length / 2 + nz * across * side,
        length: drag.length,
        width: mark.width,
        rotation: Math.atan2(drag.uz, drag.ux),
        color: mark.color,
      })
    }
  }
  const pushHitSound = (objectId: string, point: Vec3): void => {
    const material = heaviestMaterial(objectId) ?? ''
    const def = world.materials.get(material)
    playSound(impactKey(def), point, 0.5, impactSoundKeys(material, def, 'blunt'))
  }
  const push = createRoomPush({
    THREE,
    player,
    world,
    arena: { limit: arenaSize, colliders: standingColliders },
    blockers,
    ...(options.push ? { rules: options.push } : {}),
    pick: () => {
      if (heldPiece) return null
      aim()
      const r = rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], 3.2)
      const aimed = r ? (rendererPieces.get(r.object)?.root ?? (entries.get(r.object)?.free ? entries.get(r.object)?.so.root : undefined)) : undefined
      // the eye on something that is not pushed (a can on the floor) is the eye on what the hand takes, even against a sofa
      if (r && aimed) return entries.get(r.object)?.pushable ? { objectId: r.object, root: aimed, name: nameOf(r.object), piece: rendererPieces.get(r.object) ?? null } : null
      return leanedOn()
    },
    massOf: (objectId) => massOfObject(objectId),
    materialOf: heaviestMaterial,
    riders: (objectId, box) => ridersOn(objectId, box),
    makePiece: makePushPiece,
    dragSound: pushDragSound,
    moved: pushMoved,
    dragged: pushDragged,
    hitSound: pushHitSound,
    chainOf: (objectId) => {
      const e = entries.get(objectId)
      if (!e || (!e.piece && !e.free) || !e.so.root.parent) return null
      const b = bodyBox(e)
      return b && b.base <= MOVABLE_MAX_BASE ? { objectId, root: e.so.root, name: nameOf(objectId), piece: e.piece ?? null } : null
    },
    onEvent: (ev) => {
      const vars = { name: ev.name, kg: num(ev.massKg, 0) }
      action(`push_${ev.type}`, t(`act.push_${ev.type}`, vars), { objectId: ev.objectId, itemId: entryOf(ev.objectId)?.so.itemId, data: { massKg: Math.round(ev.massKg * 10) / 10 } })
      fire('push', ev)
      if (ev.type === 'grip') heldHands.begin(2)
      else if (ev.type === 'release') heldHands.end()
      if (ev.type === 'engaged') say(t('hud.push_on', vars))
      else if (ev.type === 'too_heavy') say(t('hud.push_too_heavy', vars))
      else if (ev.type === 'obstacle') say(t('hud.push_blocked', vars))
    },
    ring: (value) => ui?.holdRing(value),
    hasBody: () => !!avatar?.eye,
  })
  /** What stands on the floor and may be pushed, as a module's bodies see it (`ModuleHost.movables`). */
  const movableEntries = (): HostMovable[] => {
    const list: HostMovable[] = []
    for (const e of entries.values()) {
      if (!e.pushable || (!e.piece && !e.free)) continue
      const b = bodyBox(e)
      if (b && b.base <= MOVABLE_MAX_BASE) list.push({ objectId: e.so.objectId, minX: b.minX, minZ: b.minZ, maxX: b.maxX, maxZ: b.maxZ, top: b.top })
    }
    return list
  }
  const shoves = createRoomShove({
    THREE,
    world,
    arena: { limit: arenaSize, colliders: standingColliders },
    blockers,
    rules: pushRules,
    massOf: (objectId) => massOfObject(objectId),
    materialOf: heaviestMaterial,
    riders: (objectId, box) => ridersOn(objectId, box),
    makePiece: makePushPiece,
    dragSound: pushDragSound,
    moved: pushMoved,
    dragged: pushDragged,
    hitSound: pushHitSound,
    targetOf: (objectId) => {
      const e = entries.get(objectId)
      if (!e?.pushable || (!e.piece && !e.free)) return null
      return { objectId, root: e.so.root, name: nameOf(objectId), piece: e.piece ?? null }
    },
    isPushedByPlayer: (objectId) => push.state?.objectId === objectId,
    hitsPlayer: (min, max) => {
      const x = Math.max(min[0], Math.min(max[0], player.x)) - player.x
      const z = Math.max(min[2], Math.min(max[2], player.z)) - player.z
      return Math.hypot(x, z) < PLAYER_RADIUS
    },
    onEvent: (ev) => {
      const vars = { name: ev.name, kg: num(ev.massKg, 0), n: ev.pushers }
      action(`push_${ev.type}`, t(`act.push_${ev.type}`, vars), { objectId: ev.objectId, itemId: entryOf(ev.objectId)?.so.itemId, data: { massKg: Math.round(ev.massKg * 10) / 10, pushers: ev.pushers } })
    },
  })
  const seatHolder = (objectId: string): SeatHolder | null => {
    const e = entries.get(objectId)
    const seats = e?.item?.seats
    if (!e || !seats?.length || !world.has(objectId)) return null
    return { objectId, root: rendererPieces.get(objectId)?.root ?? e.so.root, seats }
  }
  const seating = createSeating({
    THREE,
    player,
    pick: () => {
      aim()
      const r = rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], 3.2)
      return r ? seatHolder(r.object) : null
    },
    find: seatHolder,
    hasBody: () => !!avatar?.eye,
    groundAt: (x, z) => groundAt(x, z),
    openWay: (objectId, from, to) => itemLeaves.openWay(objectId, from, to),
    onSit: (seat) => action('sit', t(seat.pose === 'lie' ? 'act.lie' : 'act.sit', { name: nameOf(seat.objectId) }), { objectId: seat.objectId, itemId: entryOf(seat.objectId)?.so.itemId, data: { seat: seat.seatId, pose: seat.pose } }),
    onStand: (seat) => action('stand', t('act.stand', { name: nameOf(seat.objectId) }), { objectId: seat.objectId, itemId: entryOf(seat.objectId)?.so.itemId, data: { seat: seat.seatId } }),
  })
  const climbing = createLadderClimbing({
    THREE,
    player,
    ladders: groundWorks.ladders,
    // both hands on the rails, in every area: a carried thing is put down and the weapons go to the body as for a push, and come back on top
    hands: {
      free: () => {
        releaseHeld()
        heldHands.begin(2)
      },
      give: () => heldHands.end(),
    },
    onClimb: (ladder) => action('ladder_climb', t('act.ladder_climb'), { data: { ladder: ladder.id } }),
    onTop: (ladder) => action('ladder_top', t('act.ladder_top'), { data: { ladder: ladder.id } }),
    // a jump in front of an edge takes it when the body's measures say it can (game-player `climbVerdict`)
    swimming: createSwimming({ player, physics: () => kit.physics.services ?? null, onUnavailable: () => log.add({ channel: 'event', type: 'swim_unavailable', text: t('ev.swim_unavailable') }), waterAt: terrain.waterAt, floorAt: (x, z, ground) => Math.max(groundAt(x, z), footing(x, z, 0.25, ground).floor), onDrown: (health) => vitals.body.harm(health, 'drowned'), onSwim: () => action('swim', t('act.swim')), onWade: () => action('wade', t('act.wade')) }),
    ledges: createLedgeProbe({ THREE, player, physics: () => kit.physics.services?.world ?? null, world, renderer, rootOf: (objectId) => entries.get(objectId)?.so.root, log: (type, data) => action(type, t(`act.${type}`, { reason: String(data.reason) }), { data }) }),
  })
  const bodyActions = createBodyActions({ THREE, player, seating, rootOf: (objectId) => entries.get(objectId)?.so.root, groundAt: (x, z) => groundAt(x, z) })
  /** The player chose to push the piece (E): E again lets it go. */
  let pushByKey = false

  // ----- doors, lids and drawers worked by hand: a tap of E on a leaf (a part an `open_*` clip of the item moves) opens or closes it
  const itemLeaves = createItemLeaves({ THREE, clipsOf: (objectId) => entries.get(objectId)?.item?.animations, partOf: (objectId, part) => entries.get(objectId)?.so.root.getObjectByName(part) ?? null, opening: (objectId, part) => doors.opening(objectId, part), open: (objectId, part) => doors.useLeaf(objectId, part), busy: () => doors.active })
  const leavesOf = itemLeaves.of
  /** Locked leaves: `objectId\0part`, or `objectId\0*` for every leaf of the object. */
  const leafLocks = createLeafLocks()
  // the flashlights, lighters, radios and keys used in the hand; a key turns the lock of the leaf in reach
  const toolEffects = createHandToolEffects({ THREE, lights, sound: playSound, turnKey: () => leafLocks.turn(keyLeaf()), press: (objectId) => entries.get(objectId)?.so.itemId.includes('remote_control') ? roomControls.toggleNearest('object:use_tv', player.position) : false })
  // the leaf a key in the hand reaches (the doors look past a hand that holds something only for it)
  let keyReach = false
  const keyLeaf = (): ReturnType<typeof doors.aimed> => {
    keyReach = true
    const leaf = doors.aimed()
    keyReach = false
    return leaf
  }
  const doorShoulder = new THREE.Vector3()
  const doors = createRoomDoors({
    THREE,
    player,
    world,
    camera,
    arena: { limit: arenaSize, colliders: standingColliders, ids: standingIds },
    ...(options.doors ? { rules: options.doors } : {}),
    shoulder: (hand) => {
      const joint = avatar?.shoulder?.(hand)
      if (!joint) return null
      joint.getWorldPosition(doorShoulder)
      return [doorShoulder.x, doorShoulder.y, doorShoulder.z]
    },
    // the free hand opens the leaf: a weapon or a thing held stays in its hand (owner, 2026-11-24); with both full nothing opens, and the player is told
    hand: () => handWork.freeHand(),
    pick: () => {
      if (heldPiece && !keyReach) return []
      aim()
      const hits: Array<{ objectId: string; part: string; point: Vec3 }> = []
      const r = rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], DOOR_REACH)
      if (r) hits.push({ objectId: r.object, part: r.part, point: r.point as Vec3 })
      // over the shoulder the crosshair can pass by a handle the body hides: what the eye itself faces comes next
      if (thirdActive()) {
        camera.getWorldDirection(tmpV2)
        const e = rayWorld([aimO[0], aimO[1], aimO[2]], [tmpV2.x, tmpV2.y, tmpV2.z], DOOR_REACH)
        if (e) hits.push({ objectId: e.object, part: e.part, point: e.point as Vec3 })
      }
      return hits
    },
    leaves: leavesOf,
    objectOf: (objectId, part) => entries.get(objectId)?.so.root.getObjectByName(part) ?? null,
    // every part the leaf's clip moves goes with it (a drawer's front, pull and box)
    pose: (objectId, leafPart, clip, fraction) => {
      const e = entries.get(objectId)
      for (const part of leavesOf(objectId).find((leaf) => leaf.part === leafPart)?.parts ?? [leafPart]) {
        const obj = e?.so.root.getObjectByName(part)
        if (!e || !obj) continue
        if (!restPose.has(obj)) restPose.set(obj, { p: [obj.position.x, obj.position.y, obj.position.z], r: [obj.rotation.x, obj.rotation.y, obj.rotation.z] })
        const rest = restPose.get(obj)!
        placePart(obj, rest, poseAt(clip, part, Math.max(0, Math.min(1, fraction)) * clip.duration))
        followPart(e, part, obj, rest)
      }
    },
    isLocked: leafLocks.isLocked,
    nameOf,
    impactKey: (objectId, part) => impactKey(world.materials.get(world.part(objectId, part)?.material ?? heaviestMaterial(objectId) ?? '')),
    leafSound: (objectId, part, moment) => {
      const spec = specs.get(objectId)
      return spec?.tags?.includes('vehicle') ? vehicleLeafKey(spec, part, moment) : undefined
    },
    sound: playSound,
    // a vehicle's doors, hood and lid have their own sounds in the vehicle bank (game-vehicles-three), not those of the house
    leafFoley: (objectId, part, slides) =>
      specs.get(objectId)?.tags?.includes('vehicle') ? null : leafFoleyOf(entryOf(objectId)?.item?.sounds, part, impactKey(world.materials.get(world.part(objectId, part)?.material ?? heaviestMaterial(objectId) ?? '')), slides),
    onEvent: (ev) => {
      const vars = { name: ev.name, percent: Math.round(ev.opening * 100) }
      action(`door_${ev.type}`, t(`act.door_${ev.type}`, vars), { objectId: ev.objectId, itemId: entryOf(ev.objectId)?.so.itemId, part: ev.part, data: { opening: Math.round(ev.opening * 1000) / 1000, ...(ev.by ? { by: ev.by } : {}) } })
      fire('door', ev)
      if (ev.type === 'locked') say(t('hud.door_locked', vars))
      else if (ev.type === 'blocked') say(t('hud.door_blocked', vars))
    },
  })

  /** What a piece weighs in the physics: its parts in the world (a body the world has no state for weighs `NO_STATE_PIECE_KG`), never under the floor. */
  const pieceMassOf = (id: string): number => Math.max(MIN_PIECE_MASS_KG, massOfObject(id) || NO_STATE_PIECE_KG)
  const massOfObject = (id: string): number => liveMassOf(world.state(id)?.parts ?? [])

  // the still meshes of an object draw in one batch per material; a mesh that is hit, moved or swung draws on its own again (createStaticBatcher)
  const batchers = new Map<string, StaticBatcher>()
  const roomItems = createRoomItems({
    THREE, entries, fluids, handUses: handUseDefs, pieces: rendererPieces, world, catalog: catalogMap,
    heldId: () => (heldPiece ? entries.heldId : null),
    ...roomBodyOf({ player, camera, avatar: () => avatar }),
    handsFree: bareHands,
    quench: (liquid, litres) => (vitals.drank((fluids.liquids.get(liquid)?.drink?.thirst ?? 0) * litres), litres),
    drawnOf: (root) => wrapped.get(root) ?? root,
    spawn: (itemId, position, rotationY) => spawn(itemId, position, rotationY).objectId,
    grab: (objectId, piece) => !heldHands.busy && grabPiece(objectId, piece, v3(piece.root.position)),
    placeHeld: (point) => placeHeldAt(point),
    playPose: (def, root, over) => (useItemPlayer && !useItemPlayer.done && useItemPlayer !== over ? null : ((useItemName = def.id), (useItemPlayer = createHandItemUse(handUseForSide(def, useHands.hand()), root)))),
  })
  const roomControls = createRoomControls({
    THREE,
    items: roomItems.hostFor,
    rootOf: (objectId) => entries.get(objectId)?.so.root,
    hand: () => handOf(heldPiece && entries.held),
    placeHeld: (point, awayFrom) => placeHeldAt(point, awayFrom),
    decant: (litres) => (entries.held?.containerId ? fluids.decant(entries.held.containerId, litres) : 0),
    play: (objectId, clipId) => playAnimation(clipId, objectId),
    leafOpening: (objectId, part) => (leavesOf(objectId).some((leaf) => leaf.part === part || leaf.parts?.includes(part)) ? doors.opening(objectId, part) : null),
    objects: () => [...entries.values()].map((e) => [e.so.objectId, e.so.root] as const),
    remove: (objectId) => removeEntry(objectId),
    say: (text) => (say(text), action('control_said', text)), // what an object did on its own time (a wash, a drink ended) goes to the behaviour log too
    fluids, containerOf: (objectId) => entries.get(objectId)?.containerId, massOf: (objectId) => pieceMassOf(objectId), bodyOf: (objectId) => bodyActions.bodyOf(objectId, avatar?.sex),
  })
  const staticBatchQueue = kit.staticBatchQueue
  const batchObject = (objectId: string, root: THREE_NS.Object3D): void => {
    let meshes = 0
    let unbatched = false
    // the owner mark may sit on an inner node (a wrapper around the vehicle's own root)
    root.traverse((object) => {
      if ((object as THREE_NS.Mesh).isMesh) meshes++
      if (UNBATCHED_OWNERS.test((object.userData.kitOrigin as { owner?: string } | undefined)?.owner ?? '')) unbatched = true
    })
    if (!unbatched && meshes >= BATCH_MIN_MESHES) batchers.set(objectId, createStaticBatcher(THREE, root, { queue: staticBatchQueue }))
  }
  const registerEntry = (
    objectId: string,
    itemId: string,
    root: THREE_NS.Object3D,
    spec: DestructibleSpec,
    name: string,
    parts: Record<string, THREE_NS.Object3D | THREE_NS.Object3D[]> | undefined,
    item: TestRoomItem | undefined,
    arenaObject: boolean,
    movable: boolean,
  ): Entry => {
    specs.set(objectId, spec)
    renderer.bind(objectId, root, parts ? { parts } : undefined)
    const so: SpawnedObject = { objectId, itemId, root, movable }
    const e: Entry = { so, item, name, arena: arenaObject, fluidOffset: [0, 0, 0], uses: [], piece: null, last: [root.position.x, root.position.y, root.position.z], velocity: [0, 0, 0] }
    entries.set(objectId, e)
    batchObject(objectId, root)
    groundWorks.layItem(objectId, root, item)
    if (item?.controls) roomControls.add(objectId, item.controls(root, objectId))
    if (movable) {
      e.piece = renderer.makePiece(objectId, { mass: pieceMassOf(objectId) })
      rendererPieces.set(objectId, e.piece)
    }
    const f = item?.fluid
    e.uses = handUsesOf(item, handUseDefs)
    if (f) {
      e.fluidPart = f.part
      e.fluidOffset = f.offset ?? [0, 0, 0]
      e.uses = [...e.uses, ...(f.uses ?? defaultFluidUses(f.container.liquid))]
      root.updateMatrixWorld(true)
      const q = root.getWorldQuaternion(tmpQ)
      const p = tmpV.set(e.fluidOffset[0], e.fluidOffset[1], e.fluidOffset[2]).applyMatrix4(root.matrixWorld)
      e.containerId = fluids.addContainer(f.container, { id: `${objectId}_fluid`, position: [p.x, p.y, p.z], rotation: [q.x, q.y, q.z, q.w] })
      e.fluidStart = f.container.liters
      e.fluidUsed = 0
      fluidView.bindContainer(e.containerId, root, { innerOffset: e.fluidOffset })
    }
    return e
  }

  const resolveSpec = (item: TestRoomItem, root: THREE_NS.Object3D): { spec: DestructibleSpec; parts?: Record<string, THREE_NS.Object3D[]> } => {
    if (typeof item.spec === 'function') return { spec: structuredCloneSpec(item.spec(root)) }
    if (item.spec) return { spec: structuredCloneSpec(item.spec) }
    const r = specFromObject3D(THREE, root, { name: item.id, ...item.specOptions })
    return { spec: r.spec, parts: r.parts }
  }

  const addArena = (): void => {
    for (const o of arena.objects) {
      const root = o.build ? o.build(THREE) : buildFromSpec(THREE, o.spec, { colors: o.colors })
      root.position.set(o.position[0], o.position[1], o.position[2])
      root.rotation.y = o.rotationY
      scene.add(root)
      root.updateMatrixWorld(true)
      world.add(structuredCloneSpec(o.spec), { id: o.id, position: o.position, ...(o.rotationY ? { rotation: [0, Math.sin(o.rotationY / 2), 0, Math.cos(o.rotationY / 2)] as [number, number, number, number] } : {}) })
      const e = registerEntry(o.id, o.id, root, o.spec, o.label ?? S.text[`arena.${o.id}`] ?? o.id, undefined, undefined, true, false)
      if (o.free) e.free = true
      if (o.pushable) e.pushable = true
      e.follower = o.follow?.(root, world, o.id) || null
    }
  }
  addArena()
  // the followers are known now: what they draw stops the player, not the footprint
  standFootprints()

  /**
   * The object of an item, with its root at scale 1: a builder that sizes its model by the scale of the root (the showcase models of game-items-three do, page units to metres) is wrapped
   * in a group, so that the destruction spec, the piece box and the mass read the object in metres like the eye does.
   */
  const wrapped = new WeakMap<THREE_NS.Object3D, THREE_NS.Object3D>()
  /** A holder that leaves the scene lets go of the object it held: the module that built it reads `root.parent === null` as "not on show". */
  const letGo = (root: THREE_NS.Object3D): void => {
    const inner = wrapped.get(root)
    if (!inner) return
    // eslint-disable-next-line kit/no-bare-remove -- the inner object belongs to the module that built it, which shows it again; removeEntry frees it when it goes
    inner.removeFromParent()
    wrapped.delete(root)
  }
  const buildRoot = (item: TestRoomItem): THREE_NS.Object3D => {
    const built = item.build(THREE)
    if (item.impl || (Math.abs(built.scale.x - 1) < 1e-6 && Math.abs(built.scale.y - 1) < 1e-6 && Math.abs(built.scale.z - 1) < 1e-6)) return built
    const holder = new THREE.Group()
    holder.name = built.name
    holder.userData = built.userData
    holder.add(built)
    wrapped.set(holder, built)
    // a module hides or shows its object through the root it built (the category filter of the items area does): the holder answers for it
    Object.defineProperty(holder, 'visible', { get: () => built.visible, set: (v: boolean) => void (built.visible = v), configurable: true })
    return holder
  }

  /** The items modules put in the world as scenery (`ModuleHost.addObject`): kept through `clear`; the scenarios run without them (each starts from the seeded room) and they come back after. */
  const sceneryObjects = new Map<string, { item: TestRoomItem; position: Vec3; rotationY: number; isCarried: boolean | 'other' }>()
  const carriedScenery = createCarriedScenery(world)
  const placeScenery = (objectId: string, item: TestRoomItem, position: Vec3, rotationY: number, isCarried: boolean | 'other'): Entry => {
    const root = buildRoot(item)
    root.position.set(position[0], position[1], position[2])
    root.rotation.y = rotationY
    root.name = item.id
    scene.add(root)
    root.updateMatrixWorld(true)
    const own = item.impl?.(root, objectId)
    const { spec, parts } = own ? { spec: structuredCloneSpec(own.describe()), parts: undefined } : resolveSpec(item, root)
    root.updateMatrixWorld(true)
    const q = root.getWorldQuaternion(tmpQ)
    if (own) world.register(own, { id: objectId, position, rotation: [q.x, q.y, q.z, q.w] })
    else world.add(spec, { id: objectId, position, rotation: [q.x, q.y, q.z, q.w] })
    const e = registerEntry(objectId, item.id, root, spec, item.name, parts, item, true, isCarried !== false)
    if (isCarried) carriedScenery.add(objectId, { root, piece: e.piece, isOthers: isCarried === 'other' })
    // a piece of furniture a module lays as scenery (the crowd bench's sofa) still stands free on the floor and is pushed, like the room's own shelf
    if ((item.pushable || item.wheeled) && !own) {
      e.free = true
      e.pushable = true
    }
    fire('spawn', e.so)
    return e
  }
  const restoreScenery = (): void => {
    for (const [objectId, o] of sceneryObjects) if (!entries.has(objectId)) placeScenery(objectId, o.item, o.position, o.rotationY, o.isCarried)
  }
  const addScenery = (itemId: string, { position, rotationY = 0, carried = false }: { readonly position: Vec3; readonly rotationY?: number; readonly carried?: boolean | 'other' }): { objectId: string; root: unknown; letGo(): void; takeUp(): void; remove(): void } | null => {
    const item = catalogMap.get(itemId)
    if (!item) return null
    const objectId = `${item.id}_scenery_${sceneryObjects.size + 1}`
    sceneryObjects.set(objectId, { item, position: [position[0], position[1], position[2]], rotationY, isCarried: carried })
    const e = placeScenery(objectId, item, position, rotationY, carried)
    action('spawn', t('act.spawn', { name: item.name, x: num(position[0], 1), z: num(position[2], 1) }), { objectId, itemId: item.id, data: { position, movable: false, scenery: true } })
    return {
      objectId,
      get root() {
        return entries.get(objectId)?.so.root ?? e.so.root
      },
      remove() {
        sceneryObjects.delete(objectId)
        removeEntry(objectId)
      },
      letGo: () => carriedScenery.letGo(objectId), takeUp: () => carriedScenery.takeUp(objectId),
    }
  }

  const spawn = (itemId: string, position?: Vec3, rotationY?: number): SpawnedObject => spawnPiece(itemId, { position, rotationY })
  // `fixed`: held where it is put, with no physics of its own (an area's piece hung on a wall), whatever the item says
  function spawnPiece(itemId: string, { position, rotationY, fixed = false }: { readonly position?: Vec3; readonly rotationY?: number; readonly fixed?: boolean }): SpawnedObject {
    const item = catalogMap.get(itemId)
    if (!item) throw new Error(`game-test-room: unknown item "${itemId}"`)
    const root = buildRoot(item)
    let pos: Vec3
    if (position) pos = [position[0], position[1], position[2]]
    else {
      const fx = -Math.sin(player.yaw)
      const fz = -Math.cos(player.yaw)
      const rx = Math.cos(player.yaw)
      const rz = -Math.sin(player.yaw)
      const side = ((slot % 5) - 2) * 0.55, depth = 2.4 + Math.floor(slot++ / 5) * 0.9
      const x = camera.position.x + fx * depth + rx * side
      const z = camera.position.z + fz * depth + rz * side
      const lim = arenaSize - 1
      pos = [Math.max(-lim, Math.min(lim, x)), groundAt(x, z), Math.max(-lim, Math.min(lim, z))]
    }
    root.position.set(pos[0], pos[1], pos[2])
    root.rotation.y = rotationY ?? player.yaw
    root.name = item.id
    scene.add(root)
    root.updateMatrixWorld(true)
    const objectId = `${item.id}_${++counter}`
    let own: DestructibleImpl | undefined
    let resolved: { spec: DestructibleSpec; parts?: Record<string, THREE_NS.Object3D[]> }
    if (item.impl) {
      own = item.impl(root, objectId)
      if (own.id !== objectId) throw new Error(`game-test-room: item "${item.id}": DestructibleImpl.id is "${own.id}", the room gave it "${objectId}" (use the id passed to impl)`)
      resolved = { spec: structuredCloneSpec(own.describe()) }
    } else resolved = resolveSpec(item, root)
    const { spec, parts } = resolved
    root.updateMatrixWorld(true)
    const mass = spec.parts.reduce((m, p) => m + (p.mass ?? 0), 0)
    const heavy = (mass || massGuess(spec)) > maxCarry
    const movable = own || fixed || spec.fixed ? false : (item.movable ?? !heavy)
    if (movable) {
      // things that can fall rest on the floor or the table by the bottom of their bounding box (or hang at the height asked for): no drop on spawn
      // (a drawing with no mesh has an empty box: it stays where it was asked, instead of going to minus infinity)
      const box = new THREE.Box3().setFromObject(root)
      const base = Math.max(pos[1], groundAt(pos[0], pos[2]))
      if (!box.isEmpty()) pos = [pos[0], pos[1] + (base - box.min.y), pos[2]]
      root.position.set(pos[0], pos[1], pos[2])
      root.updateMatrixWorld(true)
    }
    const q = root.getWorldQuaternion(tmpQ)
    if (own) world.register(own, { id: objectId, position: pos, rotation: [q.x, q.y, q.z, q.w] })
    else world.add(spec, { id: objectId, position: pos, rotation: [q.x, q.y, q.z, q.w] })
    const e = registerEntry(objectId, item.id, root, spec, item.name, parts, item, false, movable)
    // heavy by its mass and not said to be fixed: a blast can still push it
    if (!own && !fixed && !movable && item.movable === undefined) e.free = true
    if (item.pushable || item.wheeled) e.pushable = true
    action('spawn', t('act.spawn', { name: item.name, x: num(pos[0], 1), z: num(pos[2], 1) }), { objectId, itemId: item.id, data: { position: pos, movable, massKg: Math.round(massOfObject(objectId) * 10) / 10 } })
    fire('spawn', e.so)
    return e.so
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // The player against the objects: what stands on the floor blocks the walk, and the walk pushes what is light enough to slide
  // ---------------------------------------------------------------------------------------------------------------------------------------
  /** Objects lower than this (m) the player steps onto (a can, a concrete block): they do not block, the feet scuff them along. */
  const STEP_OVER = STEP_UP
  /** Things that hang higher than this (m) above the feet pass over the head. */
  const HEADROOM = 1.9
  /**
   * Horizontal force (N) a walking and a running player puts into what is in the way, and the floor's friction coefficient the push has to beat: a 3 kg bin slides off,
   * a 12 kg nightstand moves, a 70 kg fridge only blocks (it would take 0.5 x 70 x 9.8 = 343 N, a shove with the shoulder).
   */
  const PUSH_WALK_N = 250
  const PUSH_RUN_N = 450
  const FLOOR_FRICTION = 0.5
  interface BodyBox { minX: number; maxX: number; minZ: number; maxZ: number; base: number; top: number; stamp: number; parts: ReadonlyArray<readonly [number, number, number, number, number, number]> }
  const bodyBoxes = new Map<string, BodyBox>()
  const bodyBounds = new THREE.Box3()
  let frameStamp = 0
  /** World box of an object the player can bump into, kept until the object moves (a piece that is awake is measured again each frame). */
  const bodyBox = (e: Entry): BodyBox | null => {
    const id = e.so.objectId
    const known = bodyBoxes.get(id)
    if (known && (known.stamp === frameStamp || !e.piece || e.piece.sleeping)) return known
    if (!e.so.root.parent || world.state(id)?.destroyed) {
      bodyBoxes.delete(id)
      return null
    }
    // only what is still drawn collides: a broken leg leaves no box behind
    const parts = renderer.shownBoxes(id)
    if (parts.length === 0) {
      bodyBoxes.delete(id)
      return null
    }
    bodyBounds.makeEmpty()
    for (const p of parts) bodyBounds.expandByPoint(tmpV.set(p[0], p[1], p[2])).expandByPoint(tmpV.set(p[3], p[4], p[5]))
    const box = { minX: bodyBounds.min.x, maxX: bodyBounds.max.x, minZ: bodyBounds.min.z, maxZ: bodyBounds.max.z, base: bodyBounds.min.y, top: bodyBounds.max.y, stamp: frameStamp, parts }
    bodyBoxes.set(id, box)
    return box
  }
  const footPos = new THREE.Vector3()
  /**
   * Whether `e` stands in the player's way at the floor point (x, z): the arena has its own colliders, a held thing and a low one do not block. A piece that declares its
   * own footprint in `root.userData.collider` (a plant: the trunk as a cylinder, or null for grass the feet walk through) is tested against that instead of its whole box.
   */
  const inTheWay = (e: Entry, x: number, z: number, r: number): BodyBox | null => {
    if ((e.arena && !footprintsWithBody.has(e.so.objectId)) || (e.piece && e.piece.held)) return null
    const ud = e.so.root.userData as { collider?: { kind?: string; radius?: number; height?: number } | null }
    if ('collider' in ud && !ud.collider?.kind) return null
    const b = bodyBox(e)
    if (!b || b.base > player.feet + HEADROOM) return null
    const c = ud.collider
    if (c?.kind === 'cylinder' && c.radius != null) {
      e.so.root.getWorldPosition(footPos)
      const reach = c.radius + r
      return (x - footPos.x) ** 2 + (z - footPos.z) ** 2 < reach * reach ? { ...b, top: Math.min(b.top, footPos.y + (c.height ?? b.top - footPos.y)) } : null
    }
    if (!(x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r)) return null
    // the boxes of what is drawn there: under a table top on legs the body passes between the legs only up to the top
    let base = Infinity
    let top = -Infinity
    for (const p of b.parts) {
      // what passes over the head (the header rail of a shower door, a shelf high on the wall) is no part of what stands in the way down here
      if (p[1] > player.feet + HEADROOM || !(x > p[0] - r && x < p[3] + r && z > p[2] - r && z < p[5] + r)) continue
      // what is set into the ground under the feet (the shell of a pool) stands in the way only from the feet up: its coping is stepped on, its wall is no wall from the deck
      base = Math.min(base, Math.max(p[1], player.feet))
      top = Math.max(top, p[4])
    }
    return top > base ? { ...b, base, top } : null
  }
  blockers.add((x, z, r) => {
    for (const e of entries.values()) {
      const b = inTheWay(e, x, z, r)
      if (b && b.top - b.base >= STEP_OVER) return true
    }
    return false
  })
  /**
   * The walk pushes what it runs into, by the force of a person leaning on it against the floor's grip: the push brings the object up to the walking speed at most, at the
   * middle of where the body touches it (a waist-high bin slides, a tall light thing can tip), and a low thing the feet step over is scuffed along.
   */
  const pushByPlayer = (dt: number): void => {
    const [wx, wz] = player.takeWish()
    const len = Math.hypot(wx, wz)
    // leaning on a piece, the steps are the push's own (`moveBy`): the body does not also bump what rides on the piece
    if (dt <= 0 || len < 1e-6 || push.active) return
    const dx = wx / len
    const dz = wz / len
    const speed = len / dt
    const force = player.engine ? PLAYER_WALK_PUSH_NEWTONS : player.running ? PUSH_RUN_N : PUSH_WALK_N
    // where the step tried to go (and a hair more), so what the blocked step stopped against is found
    const ax = player.x + dx * (Math.min(len, 0.5) + 0.03)
    const az = player.z + dz * (Math.min(len, 0.5) + 0.03)
    for (const e of entries.values()) {
      const piece = e.piece
      if (!piece || piece.held) continue
      const b = inTheWay(e, ax, az, PLAYER_RADIUS)
      if (!b) continue
      // a light thing the feet step over (a can, a bottle) is not leaned on: the walk reaches it and kicks it (`kickLight`)
      if (piece.mass < KICK_MASS && b.top - b.base < STEP_OVER) continue
      const grip = FLOOR_FRICTION * piece.mass * 9.81
      if (force <= grip) continue
      const along = piece.velocity[0] * dx + piece.velocity[2] * dz
      const impulse = Math.min(piece.mass * Math.max(0, speed - along), (force - grip) * dt)
      if (impulse <= 1e-4) continue
      // the body touches it from the floor up to the chest (or its top): the push acts at the middle of that span
      const y = (b.base + Math.max(b.base, Math.min(b.top, player.feet + 1.4))) / 2
      const point: Vec3 = [Math.max(b.minX, Math.min(b.maxX, player.x)), y, Math.max(b.minZ, Math.min(b.maxZ, player.z))]
      piece.sleeping = false
      renderer.impulse(e.so.objectId, [dx * impulse, 0, dz * impulse], point)
      log.coalesce(`bump:${e.so.objectId}`, { channel: 'action', type: 'bump', text: t('act.bump', { name: e.name, kg: num(piece.mass, 1) }), objectId: e.so.objectId, itemId: e.so.itemId, data: { massKg: Math.round(piece.mass * 10) / 10, pushN: force } }, 1)
    }
  }
  const massGuess = (spec: DestructibleSpec): number => specMassOf(spec, (material) => world.materials.get(material)?.density)

  // A removed tree's geometries, materials and textures stay on the GPU (and in three.js's caches) until disposed: everything the room takes out of the scene
  // goes through `dropTree`, released at once or, inside `releasingTogether`, in one pass at its end (one walk of the scene for what is still drawn).
  let releaseBatch: THREE_NS.Object3D[] | null = null
  const dropTree = (root: THREE_NS.Object3D | undefined): void => {
    if (!root) return
    if (releaseBatch) releaseBatch.push(root)
    else releaseObject3D(root, { keep: scene })
  }
  const releasingTogether = (fn: () => void): void => {
    if (releaseBatch) return fn()
    releaseBatch = []
    try {
      fn()
    } finally {
      const roots = releaseBatch
      releaseBatch = null
      releaseObject3D(roots, { keep: scene })
    }
  }

  const removeEntry = (id: string): void => {
    const e = entries.get(id)
    if (!e) return
    groundWorks.forget(id)
    toolEffects.forget(id)
    if (entries.held === e) releaseHeld()
    for (let i = playing.length - 1; i >= 0; i--) if (playing[i].entry === e) playing.splice(i, 1)
    vessels.remove(e)
    try {
      renderer.unbind(id)
    } catch {
      // not bound
    }
    e.follower?.dispose?.()
    if (world.has(id)) world.remove(id)
    e.so.root.removeFromParent()
    const inner = wrapped.get(e.so.root)
    letGo(e.so.root)
    // after the renderer let go of it (its restore puts the original meshes back), so the tree released is the one that was drawn
    dropTree(e.so.root)
    dropTree(inner)
    entries.delete(id)
    batchers.get(id)?.dispose()
    batchers.delete(id)
    doors.forget(id)
    roomControls.forget(id)
    rendererPieces.delete(id)
    specs.delete(id)
  }

  const clearLoose = (): void => {
    for (const [id, owner] of [...splitOf]) {
      void owner
      const p = rendererPieces.get(id)
      try {
        renderer.unbind(id)
      } catch {
        // gone already
      }
      if (world.has(id)) world.remove(id)
      p?.root.removeFromParent()
      dropTree(p?.root)
      rendererPieces.delete(id)
      splitOf.delete(id)
    }
    kit.pieces.clear()
  }

  const clearEverything = (): void => releasingTogether(clearEverythingNow)
  const clearEverythingNow = (): void => {
    if (entries.held || heldPiece) releaseHeld()
    offHand.release()
    heldHands.clear()
    carriedTool = null
    bag.releaseHand()
    useItemPlayer = null
    playing.length = 0
    explosives.clear()
    arrows.clear()
    fireZones.length = 0
    burningStains.length = 0
    // every fire sound goes with the fires (the renderer's parts are cleared below without their burn_end)
    kit.sound.destruction?.reset()
    groundWorks.lay(defaultGround)
    for (const id of [...entries.keys()]) if (!entries.get(id)?.arena) removeEntry(id)
    clearLoose()
    for (const e of entries.values()) {
      world.reset(e.so.objectId)
      renderer.restore(e.so.objectId)
      e.follower?.restore?.()
    }
    renderer.clear()
    vfx.world.clear()
    water.clear()
    fluids.clearStains([0, 0, 0], 1e4)
    fluidView.clear()
    film.clear()
    fluids.setTap(TAP_ID, false)
  }

  const clearListeners = new Set<() => void>()
  const resetListeners = new Set<() => void>()
  const clear = (): void => {
    clearEverything()
    for (const listener of [...clearListeners]) listener()
    restingTops.length = 0
    pending = []
    action('clear', t('act.clear'))
  }

  const resetAll = (): void => {
    for (const e of entries.values()) {
      if (entries.held === e) continue
      world.reset(e.so.objectId)
      renderer.restore(e.so.objectId)
      e.follower?.restore?.()
      if (e.containerId) {
        const c = fluids.container(e.containerId)
        const f = e.item?.fluid?.container
        if (c && f && f.liquid) fluids.fill(e.containerId, f.liquid, Math.max(0, (f.liters ?? 0) - c.liters), f.temperature)
      }
    }
    action('reset', t('act.reset'))
  }

  /** Reset the worlds to their seeded start: used by scenarios so that each one is deterministic. */
  const hardReset = (): void => {
    seating.release()
    climbing.release()
    bodyActions.release()
    pushByKey = false
    push.end()
    shoves.clear()
    releasingTogether(() => {
      clearEverythingNow()
      for (const id of [...entries.keys()]) removeEntry(id)
    })
    renderer.reset()
    for (const listener of [...resetListeners]) listener()
    tools.clear()
    offTools.clear()
    tool = toolState(toolId)
    // a scenario starts from one tool in the right hand
    dualReload.cancel()
    offTool = null
    offToolId = null
    firedHand = 'R'
    if (kit.destruction.pristine) {
      for (const id of world.ids()) world.remove(id)
      world.load(kit.destruction.pristine)
      kit.ground.register()
    }
    if (kit.liquids.isOwned) {
      kit.liquids.reset()
      topStains.reset()
      partLeaks.clear()
    }
    pending = []
    strikes = []
    blowSounds.reset()
    rng = 12345
    kit.liquids.filmRandom.seed = 1
    kit.ground.resetFire()
    counter = 0
    slot = 0
    prevVy.clear()
    lastImpact.clear()
    addArena()
    standFootprints()
    scheduler.timeScale = 1
    fastForward = false
    kit.frame.repeat = 1
    walkPlan = null
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Aiming
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const aimO: Vec3 = [0, 0, 0]
  const aimD: Vec3 = [0, 0, -1]
  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Avatar and third-person camera. The simulation always sees the first-person camera (the eye: tools, grabs, walks, listener); the shoulder
  // view only moves the camera for the render (`applyCamera`), and the aim ray goes from the eye through the point the camera ray hits.
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const third: Required<ThirdPersonOptions> = { ...THIRD_PERSON_DEFAULTS, ...(options.dominantHand === 'L' ? { side: -THIRD_PERSON_DEFAULTS.side } : {}), ...options.thirdPerson }
  const thirdAimed = { ...third }
  let shoulderAim = 0
  let avatar: RoomAvatar | null = null
  /** The facing of a body that turns away from the view in the third person (`viewControl.setBodyHeading`): null, the body faces the view. */
  let bodyHeading: (() => { readonly yaw: number; readonly free: boolean } | null) | null = null
  let cameraMode: CameraMode = options.cameraMode ?? 'first'
  /** Crouched by a player module (`setAvatarState`); the crouch keys crouch too. */
  let crouchForced = false
  /** Down by a player module (`setAvatarState`: knocked by a zombie, dead); a blast that knocks the player off its feet puts the body down too. */
  let downForced = false
  /** Mass of the player's body for the shove of a blast (kg). */
  const playerMass = options.playerMass ?? bodyMass(1.75)
  /**
   * A blast shoves the player the way it shoves the people of the modules (`knockOf`, the host's `blastShove`), cut by the cover between the centre and the chest: strong
   * enough, it takes the player off its feet, and the body lies a while and gets up.
   */
  const slamHit = (feet: Vec3, direction: Vec3): RayHit | null =>
    slamHitOf({ feet, direction, lying: (player.knocked?.lying ?? 0) > 0.5, radius: PLAYER_RADIUS, stepOver: STEP_OVER, boxes: (x, z, r) => [...entries.values()].map((e) => inTheWay(e, x, z, r)), ray: rayWorld })
  /**
   * A body thrown into something firm: what it hit takes the blow of its weight (`½ m v²`, blunt, across the shoulder) and answers as its material does (drywall or a board
   * cracks or breaks, brick holds); the body falls with a thud and, when it was hard, cries out.
   */
  const slamPlayer = (event: PlayerSlam): void => {
    const [x, feet, z] = player.position
    const energy = 0.5 * playerMass * event.speed * event.speed
    let hit: RayHit | null = null
    if (event.against === 'obstacle') {
      hit = slamHit([x, feet, z], event.direction)
      if (hit) world.hitPart(hit.object, hit.part, { type: 'blunt', point: hit.point, direction: event.direction, energy, radius: 0.2, ...(hit.normal ? { normal: hit.normal } : {}) })
    }
    bodySounds.slam(event.speed, [x, feet + 0.5, z])
    action('player_slammed', t(event.against === 'obstacle' ? 'act.player_slammed' : 'act.player_fell', { speed: num(event.speed, 1), what: hit ? nameOf(hit.object) : '' }), {
      ...(hit ? { objectId: hit.object, part: hit.part } : {}),
      data: { against: event.against, speed: event.speed, energy, ...(hit ? { object: hit.object, part: hit.part } : {}) },
    })
  }
  const knockPlayer = (event: Extract<HostEvent, { type: 'explosion' }>): void => {
    if (seating.seat) return
    const feet: Vec3 = [player.x, player.feet, player.z]
    const chest: Vec3 = [feet[0], feet[1] + KNOCK_CHEST, feet[2]]
    const reach = world.blastReach(event.point, chest, event.source ? { ignore: [event.source] } : {})
    const blast = {
      point: event.point,
      energy: event.energy,
      radius: event.radius,
      reach,
      ...(event.tnt !== undefined ? { tnt: event.tnt } : {}),
      ...(event.lethalRadius !== undefined ? { lethalRadius: event.lethalRadius } : {}),
    }
    const knock = knockOf(blast, feet, playerMass, options.blastShove, options.blastImpulse)
    if (!knock) return
    player.knock(knock)
    const speed = Math.hypot(knock.velocity[0], knock.velocity[1], knock.velocity[2])
    const distance = Math.hypot(chest[0] - event.point[0], chest[1] - event.point[1], chest[2] - event.point[2])
    const data = { speed, reach, distance, down: knock.down, wounded: Boolean(knock.wounded), stunSeconds: knock.stunSeconds ?? 0, source: event.source }
    const values = { speed: num(speed, 1), reach: num(reach * 100, 0), distance: num(distance, 1), stun: num(knock.stunSeconds ?? 0, 1) }
    if (knock.wounded) action('player_wounded', t(speed >= KNOCK_DOWN_SPEED ? 'act.player_thrown_wounded' : 'act.player_wounded', values), { data })
    else if (knock.down) action('player_knocked_down', t('act.knocked_down', values), { data })
    else if (speed > 0) action('player_shoved', t('act.player_shoved', values), { data })
    else action('player_stunned', t('act.player_stunned', values), { data })
  }
  const avatarState: RoomAvatarState = { speed: 0, running: false, crouch: false, down: false, armed: false, pitch: 0 }
  let feetPrev: [number, number] | null = null
  /** `armed` forced by a module (the bench); null follows the tool in hand. */
  let armedForced: boolean | null = null
  let camDistance = Infinity

  const thirdPose = (dt: number): ThirdPersonPose => {
    const pose = thirdPersonPose({ x: player.drawnX, z: player.drawnZ, feet: climbing.step?.feet[1] ?? player.drawnFeet, yaw: player.yaw, pitch: seating.boomPitch(player.pitch), crouch: avatarState.crouch }, shoulderAimed(third, shoulderAim, thirdAimed), (o, d, max) =>
      withoutHeld(() => world.raycast(o, d, max))?.distance ?? null,
    )
    // a wall pulls the camera in at once, the way back is slow (`view.cd`, line 76559 of the team game)
    camDistance = pose.free <= camDistance ? pose.free : dt > 0 ? camDistance + (pose.free - camDistance) * (1 - Math.exp(-dt * third.recover)) : camDistance
    return { ...pose, position: pose.at(camDistance), free: camDistance }
  }

  const thirdActive = (): boolean => cameraMode === 'third' && avatar !== null
  const pageArms = options.firstPersonArms ?? null
  if (pageArms) {
    pageArms.root.visible = cameraMode === 'first'
    scene.add(pageArms.root)
  }
  // the page's first-person arms, unless the body worn draws its own arms in that view (`RoomAvatar.ownArms`): then the old arms are never drawn, nor play a blow over the body's
  let firstPersonArms = pageArms
  const syncAvatarVisible = (): void => {
    firstPersonArms = avatar?.ownArms ? null : pageArms
    if (pageArms) pageArms.root.visible = firstPersonArms !== null && cameraMode === 'first'
    if (!avatar) return
    // one body for both views: in first person the camera sits at its eyes and only the head (and the arms, when the view draws arms of its own) is kept out of that camera
    avatar.root.visible = cameraMode === 'third' || (!!avatar.eye && !eyeInBody())
    avatar.setView?.(cameraMode, camera, { arms: firstPersonArms !== null })
  }
  /** The first-person arms take the hands of the tool, on the first-person layer, every frame the eye is the view. */
  const updateFirstPersonArms = (dt: number): void => {
    if (!firstPersonArms || cameraMode !== 'first') return
    firstPersonArms.update(scheduler.paused ? 0 : dt * scheduler.timeScale, { camera, targets: lastHand.targets, stance: lastHand.stance, speed: player.speed, running: avatarState.running, crouch: avatarState.crouch, foam: roomItems.bodyFoam(), body: bodyFrames.bodyShoulders })
    // a strike's clip carries the drawn hand (a punch with brass knuckles): the tool goes with it; read after the arms are drawn, never the last frame's hand
    if (lastHand.stance === 'hold') reseat(lastHand.targets, lent.drawnHand(firstPersonArms, options.dominantHand ?? 'R'))
    graspLentTool(firstPersonArms)
    if (heldHands.hand === 'R' || heldHands.hand === 'L') seatUsedItem(lent.drawnHand(firstPersonArms, heldHands.hand), firstPersonArms)
    seatOff(offHand.piece && offHand.hand ? lent.drawnHand(firstPersonArms, offHand.hand) : null, firstPersonArms)
    firstPersonArms.root.traverse((node) => node.layers.set(FIRST_PERSON_LAYER))
  }
  const setCameraMode = (mode: CameraMode): void => {
    if (mode !== 'first' && mode !== 'third') return
    if (mode === cameraMode) return
    cameraMode = mode
    frontView.on = false
    camDistance = Infinity
    syncAvatarVisible()
    action('camera', t('act.camera', { mode: t(`camera.${mode}`) }), { data: { mode, avatar: avatar !== null } })
    fire('camera', mode)
  }
  const frontView = createFrontView(THREE, (o, d, max) => withoutHeld(() => world.raycast(o, d, max)))
  const nextView = (): void => frontView.next(cameraMode, setCameraMode, (share) => ui?.crosshair(share))
  const wornOutfit = createWornOutfit(() => avatar, firstPersonArms)
  const wardrobe = createWardrobe({
    outfit: wornOutfit,
    worn: () => useHands.worn,
    log: (type, name, { objectId, itemId, data }) => action(type, t(`act.${type}`, { name }), { ...(objectId ? { objectId } : {}), itemId, data }),
    layDown: (itemId) => void spawn(itemId, [player.position[0], 0.1, player.position[2] - 0.7], 0),
    busy: () => !!useItemPlayer && !useItemPlayer.done,
    defOf: (clip) => handUseDefs.find((d) => d.id === clip),
    playBackwards: (def, onDress, onEnd) => {
      useItemPlayer = createHandItemUse(reversedHandUse(def), new THREE.Object3D(), (event) => void (event.action === 'dress' && onDress()))
      useItemName = def.id
      handUseEnd = onEnd
    },
  })
  const setAvatar = (next: RoomAvatar | null): void => {
    if (avatar === next) return
    guarding?.guard?.(false)
    guarding = null
    avatar?.setView?.('third', null)
    // eslint-disable-next-line kit/no-bare-remove -- the avatar belongs to the host that set it (the player module), which may set it again or dispose it
    avatar?.root.removeFromParent()
    avatar = next
    player.setPitchRange(next?.pitchRange?.() ?? null)
    feetPrev = null
    wornOutfit.redress()
    if (!avatar) syncAvatarVisible()
    if (avatar) {
      // the weapon's contact and laser rays leave from the eye, inside the body: they must not stop at the chest
      avatar.root.userData.viewmodel = true
      scene.add(avatar.root)
      syncAvatarVisible()
      stepAvatar(0)
    }
    ui?.hud(hudState())
  }
  /** The blows the player's body took (`strikePlayer`). */
  let playerHitCount = 0
  let lastPlayerHit: RoomBodyHit | null = null
  const strikePlayer = (hit: RoomBodyHit): void => {
    playerHitCount++
    lastPlayerHit = hit
    const strength = Math.min(1, Math.max(0, hit.strength))
    // the head snaps the way the blow went (or drops with a blow that folds the body): `blowJoltOf`
    const jolt = blowJoltOf(hit, player.yaw)
    player.jolt(jolt.pitch, jolt.yaw, jolt.roll, BLOW_JOLT.seconds)
    ui?.hurtFlash(0.35 + 0.65 * strength)
    avatar?.hitBy?.(hit)
    action('player_struck', t('act.player_struck', { strength: num(strength, 2) }), { data: { strength, place: hit.place ?? 'face', fold: hit.fold === true, direction: [...hit.direction] } })
  }
  /** A knockout of the player by a module (`knockOutPlayer`): whether the screen goes dark, and how dark it is now. */
  let moduleKnock: { readonly blackout: boolean } | null = null
  let blackout = 0
  /** Seconds the screen takes to go dark once the view is on the floor, and to come back as it gets up (declared). */
  const BLACKOUT_IN = 0.6
  const BLACKOUT_OUT = 0.8
  /** How dark the screen gets (declared: dark enough to read as passed out, the floor still a shadow under it). */
  const BLACKOUT_LEVEL = 0.9
  const knockOutPlayer = (knock: RoomPlayerKnock): void => {
    if (seating.seat) return
    const length = Math.hypot(knock.away[0], knock.away[2]) || 1
    const away: Vec3 = [knock.away[0] / length, 0, knock.away[2] / length]
    player.knock({ velocity: [0, 0, 0], airborne: false, lying: 0, lieLeft: Math.max(0.1, knock.lieSeconds), down: true, wounded: true, away })
    moduleKnock = { blackout: knock.blackout === true }
    action('player_knocked_out', t('act.knocked_out'), { data: { lieSeconds: knock.lieSeconds, blackout: knock.blackout === true } })
  }
  /** The player's body got to its feet before the knockout was over (a blow as it got up): the view and the keys are its own again. */
  const standPlayer = (): void => {
    if (!moduleKnock) return
    moduleKnock = null
    player.standUp()
  }
  /** The player still lies, or is thrown, by a knock (one `standPlayer` ended is dropped by the next frame). */
  const knockHolds = (): boolean => player.knocked !== null && (player.knocked.down || player.knocked.lying > 0 || player.knocked.airborne)
  /**
   * A shove of the player by a module that does not fell it (`shovePlayer`): the player is carried along the way over its length (eased as a stepping plan's pelvis is: `smooth`), stopped by what is in
   * the way (`moveBy`); the view snaps back (`SHOVE_JOLT`, declared) and sways a little over the same seconds, then settles where it was (the sway is the change of a windowed sine, so it returns to nothing).
   * Over the shoulder neither (`RoomPlayerShove.view`): the body shows the push, and the sway turns the player's yaw, which the third person's body follows.
   */
  const SHOVE_JOLT = { minDeg: 6, maxDeg: 14, swayDeg: 2.5, swayHz: 2.2 } as const
  let shoveNow: { readonly away: readonly [number, number]; readonly distance: number; readonly seconds: number; readonly strength: number; readonly viewed: boolean; t: number; moved: number; swayed: number } | null = null
  let playerShoveCount = 0
  const shovePlayer = (shove: RoomPlayerShove): void => {
    if (seating.seat || moduleKnock || knockHolds()) return
    const length = Math.hypot(shove.away[0], shove.away[2]) || 1
    const strength = Math.min(1, Math.max(0, shove.strength))
    const viewed = strength > 0 && (shove.view === 'always' || (shove.view !== 'none' && !thirdActive()))
    shoveNow = { away: [shove.away[0] / length, shove.away[2] / length], distance: Math.max(0, shove.distance), seconds: Math.max(0.1, shove.seconds), strength, viewed, t: 0, moved: 0, swayed: 0 }
    player.plantFor(shove.planted ? shoveNow.seconds : 0)
    playerShoveCount++
    if (viewed) {
      const angle = ((SHOVE_JOLT.minDeg + (SHOVE_JOLT.maxDeg - SHOVE_JOLT.minDeg) * strength) * Math.PI) / 180
      const jolt = blowJoltOf({ direction: [shoveNow.away[0], 0, shoveNow.away[1]], strength: 0.5 }, player.yaw)
      const norm = Math.hypot(jolt.pitch, jolt.yaw, jolt.roll) || 1
      player.jolt((jolt.pitch / norm) * angle, (jolt.yaw / norm) * angle, (jolt.roll / norm) * angle, Math.min(0.8, shoveNow.seconds))
      ui?.hurtFlash(0.2 + 0.4 * strength)
    }
    action('player_module_shoved', t('act.player_module_shoved', { strength: num(strength, 2) }), { data: { strength, distance: shoveNow.distance, seconds: shoveNow.seconds, away: [...shoveNow.away], viewed } })
  }
  const stepShove = (dt: number): void => {
    const shove = shoveNow
    if (!shove) return
    if (knockHolds()) {
      shoveNow = null
      return
    }
    shove.t = Math.min(shove.seconds, shove.t + dt)
    const u = shove.t / shove.seconds
    const to = u * u * (3 - 2 * u) * shove.distance
    if (to > shove.moved) player.moveBy(shove.away[0] * (to - shove.moved), shove.away[1] * (to - shove.moved))
    shove.moved = to
    // the sway: a sine in a window that is 0 at both ends, turned into the change since the last step (the view returns to where it was looking)
    const swayAt = (x: number): number => Math.sin(Math.PI * x) ** 2 * Math.sin(2 * Math.PI * SHOVE_JOLT.swayHz * x * shove.seconds)
    const sway = shove.viewed ? ((SHOVE_JOLT.swayDeg * Math.PI) / 180) * shove.strength * swayAt(u) : 0
    if (sway !== shove.swayed) player.turnBy(0, sway - shove.swayed)
    shove.swayed = sway
    if (shove.t >= shove.seconds) shoveNow = null
  }
  const stepKnockout = (dt: number): void => {
    stepShove(dt)
    const knocked = player.knocked
    if (moduleKnock && !knocked) moduleKnock = null
    // dark only through the player's own eyes: in the third person the body on the floor is what shows
    const wanted = moduleKnock?.blackout && knocked && knocked.down && knocked.lying > 0.95 && !thirdActive() ? BLACKOUT_LEVEL : 0
    const rate = wanted > blackout ? BLACKOUT_LEVEL / BLACKOUT_IN : BLACKOUT_LEVEL / BLACKOUT_OUT
    blackout = wanted > blackout ? Math.min(wanted, blackout + rate * dt) : Math.max(wanted, blackout - rate * dt)
    ui?.blackout(blackout)
  }
  const stepAvatar = (dt: number): void => {
    stepKnockout(dt)
    if (!avatar) return
    const x = player.drawnX
    const z = player.drawnZ
    if (dt > 0 && feetPrev) {
      // a jump of position faster than the player can run is a teleport (`look`, an area opening), not a stride
      const raw = Math.hypot(x - feetPrev[0], z - feetPrev[1]) / dt
      avatarState.speed = raw > MAX_STRIDE_SPEED ? 0 : avatarState.speed + (raw - avatarState.speed) * (1 - Math.exp(-dt * 15))
      if (avatarState.speed < 0.02) avatarState.speed = 0
    }
    feetPrev = [x, z]
    avatarState.running = !player.crouching && (player.keys.has('ShiftLeft') || player.keys.has('ShiftRight'))
    avatarState.airborne = !player.grounded && !player.flying && !climbing.step
    avatarState.crouch = crouchForced || player.crouching || push.isBent; avatarState.squat = player.squat; avatarState.rise = player.rise; avatarState.pitchPaced = handWork.nodding
    avatarState.down = downForced || Boolean(player.knocked?.down || (player.knocked?.lying ?? 0) > 0.5)
    // a blast falls the body the way it pushed it; a module's own knock-down keeps the avatar's pick
    avatarState.fallForward = downForced ? undefined : player.knockedForward
    avatarState.armed = armedForced ?? tool.def.action.kind === 'firearm'
    avatarState.pitch = player.pitch
    avatarState.holding = heldPiece !== null
    avatarState.push = push.avatarState
    avatarState.seat = seating.bodySeat(player.drawnFeet)
    avatarState.fixture = bodyActions.pose
    avatarState.door = doors.avatarState
    avatarState.itemUse = useItemPlayer
      ? { id: useItemName, ...useItemPlayer.pose(), ...(twistHand?.gripL !== undefined ? { gripL: twistHand.gripL } : {}), ...(useItemPlayer.body ? { body: useItemPlayer.body } : {}), ...(useHands.hand() === 'L' ? { hand: 'L' as const } : {}) }
      : heldPiece && heldTilt > 0.01
        ? { id: 'tilt', position: [0.2, -0.1, -0.38], rotation: [-heldTilt, 0, 0] }
        : null
    const climb = climbing.step
    Object.assign(avatarState, climbing.avatarPose())
    // on a ladder the body is where the climb has it (the player's own feet stay on the ground under it), facing the ladder
    if (climb) avatar.root.position.set(climb.feet[0], climb.feet[1], climb.feet[2])
    else avatar.root.position.set(x, player.drawnFeet, z)
    avatar.root.rotation.set(0, climbing.bodyYaw(seating.bodyYaw((cameraMode === 'third' ? bodyHeading?.()?.yaw : undefined) ?? player.yaw)) + Math.PI, 0) // seated, the body keeps the seat's facing while the view turns; the body's front is +z (the three.js way, as the catalogue items), the view looks down -z at yaw 0
    avatarState.clipRate = scheduler.timeScale
    avatarState.foam = roomItems.bodyFoam()
    avatar.update(dt, avatarState)
    avatar.root.updateMatrixWorld(true)
    placeEye(true, dt)
    avatar.root.visible = cameraMode === 'third' || (!!avatar.eye && !eyeInBody())
    if (dt > 0 && thirdActive()) thirdPose(dt) // the boom eases back out only here: the render and the aim read it with dt 0
  }
  const { lookAt, placeEye, inBody: eyeInBody, triedView } = createEyePlacement({ THREE, player, avatar: () => avatar, rayWorld: (origin, direction, max) => rayWorld(origin, direction, max), camera, firstPerson: () => cameraMode === 'first' })
  // ----- the first-person arms: where the tool in the hands asks them to be (a module lends it), else the carried item, else nothing
  const lent = createLentHands(THREE)
  // the muzzle of the weapon a module draws in the hands (`setMuzzleSource`): the shots' tracers and flash leave from there
  let muzzleSource: MuzzleSource | null = null
  // the lens of the tool in the hands (`ModuleHost.setViewmodelFov`): null is the view's own
  let viewmodelFov: number | null = null
  // the first-person layer, drawn only while something is on it (first-person arms, or a module that set its lens)
  const drawLayer = createFirstPersonLayer({ THREE, gl, scene })
  const drawFirstPersonLayer = (): void => void ((firstPersonArms || viewmodelFov !== null) && drawLayer(camera, viewmodelFov ?? camera.fov))
  // a second camera the room can be drawn from without moving the player's: the arms stay where the player's eye puts them
  let debugView: THREE_NS.PerspectiveCamera | null = null
  let lastHand: { stance: string; triggerFinger: number | null; targets: HandTargets | null } = { stance: 'relaxed', triggerFinger: null, targets: null }
  const strikeClips: Readonly<Record<string, string>> = options.strikeClips ?? DEFAULT_STRIKE_CLIPS
  const handStances: Readonly<Record<string, string>> = options.handStances ?? DEFAULT_HAND_STANCES
  /** The body's hands go to the tool the module placed (a carried piece follows the hand instead, a push poses the hands itself, and a door's hand goes to the handle through the same reach). */
  // the shoulder pocket a stock rests in, the shoulders and the eye a use is measured from (`body-frames.ts`)
  const bodyFrames = createBodyFrames({ THREE, camera, avatar: () => avatar, view: () => player, thirdActive, thirdRay: () => thirdPose(0), ray: (o, d, max) => rayWorld(o, d, max), now: () => simTime, firstShell: (side) => (cameraMode === 'first' ? (firstPersonArms?.shell?.(side) ?? null) : null) })
  const useEye = bodyFrames.useEye
  const shotBlock = createShotBlock({ THREE, target: bodyFrames.aimTarget, ray: (o, d, max) => rayWorld(o, d, max) })
  const handWork = createRoomHandWork({
    THREE,
    camera,
    player,
    avatar: () => avatar, room: () => reachRoomOf({ physics: kit.physics.services?.world ?? null, renderer, own: player.ownBodies() }),
    down: () => Boolean(player.knocked) || avatarState.down,
    hands: () => ({ weapon: toolId !== 'hand', weaponIn: toolId === 'hand' ? undefined : weaponHandOf(lent.source?.() ?? null), offTool: offToolId !== null, held: heldWith(heldHands.hand, offHand.hand), piece: heldPiece !== null }),
    controlsOf: (objectId) => {
      const controls = roomControls.of(objectId)
      return controls ? { controls, host: roomControls.hostOf(objectId) } : null
    },
    rootOf: (objectId) => entryOf(objectId)?.so.root,
    itemIdOf: (objectId) => entryOf(objectId)?.so.itemId,
    bag: { canBag: (objectId) => bag.canBag(objectId), pickObject: (objectId) => bag.pickObject(objectId) },
    pushing: () => push.active,
    blocked: (x, z) => { for (const e of entries.values()) { const box = inTheWay(e, x, z, PLAYER_RADIUS + GESTURE_STEP_GAP); if (box && box.top - box.base >= STEP_OVER) return true } return false },
    action,
    say: (text) => say(text),
    t: (key) => t(key),
  })
  const gestureHands = handWork.gestures
  const emptyUseHands = createEmptyUseHands(THREE)
  const reachView = { camera, keepOutside: { contact: (origin: Vec3, direction: Vec3, maxDistance: number) => rayWorld(origin, direction, maxDistance)?.distance ?? null } }
  const reachAvatar = (): void => {
    const doorHand = doors.handTargets()
    // a thing used in the weapon hand (a drink) moves the arm by its own pose, and so does a use with nothing in the hands (water from the cupped hands)
    const used = useHands.work()
    // which target each hand follows (a control worked by hand puts the free hand on it over what the hands do already, CLAUDE.md §18): the SDK's one rule (CLAUDE.md §17)
    const { targets, rails: railHands } = arbitrateHands({ pushing: push.active, rails: () => climbing.handTargets(), door: doorHand, piece: heldPiece !== null, offPiece: Boolean(offHand.piece), carry: () => heldHands.targets, twist: twistHand, tool: () => lent.source?.() ?? null, offHand: (base) => offHand.targets(base, useHands.other()), gesture: (base) => gestureHands.targets(base),
      use: used ? { inView: () => useHands.inView(), bare: () => emptyUseHands(used, useEye(), player.yaw), withPiece: () => { const grip = heldHands.grip; return grip ? usedPoseTargets({ position: useAt.position, turn: useAt.target, grip, body: used.body, hand: useHands.hand(), palms: used.palms === true, rest: lent.source?.() ?? null, ...(used.otherHand ? { other: (holding) => used.otherHand?.({ holding, middle: [useAt.position.x, useAt.position.y, useAt.position.z], eye: useEye().position.toArray(), yaw: player.yaw, hand: useHands.hand() }) ?? null } : {}) }) : null } } : null })
    lastHand = {
      // on a ladder the hands follow the rails whatever the empty hands' own stance (fists) would hold them in
      stance: push.active || doorHand || gestureHands.busy || railHands ? 'hold' : (handStances[toolId] ?? (targets ? 'hold' : 'relaxed')),
      triggerFinger: targets?.fingers?.index ?? null,
      targets: push.handTargets() ?? targets,
    }
    if (!avatar?.reach) return
    // the camera is the eye here in both views (the shoulder view only moves it for the render): the same reach in both, so switching views moves no hand
    avatar.reach(targets, reachView)
    // in third person the body's hands are the ones seen: the tool rigid in the working hand the arm could not bring all the way goes with it, and the hands come to it again
    if (cameraMode === 'third' && avatar.reached && reseat(targets, avatar.reached(options.dominantHand ?? 'R'))) avatar.reach(lastHand.targets, reachView)
    if ((cameraMode === 'third' || !firstPersonArms) && heldHands.seatHand) seatUsedItem(avatar.reached?.(heldHands.seatHand) ?? null, avatar)
    seatOff((cameraMode === 'third' || !firstPersonArms) && offHand.hand ? avatar.reached?.(offHand.hand) : null, avatar)
    if (cameraMode === 'third' || !firstPersonArms) graspLentTool(avatar)
  }
  /** Tells the module where the drawn working hand (the dominant one) is when its tool is what the hands hold, and takes its targets read again when the tool moved with the hand: true when they were. */
  const seated: { R?: HandPose | null; L?: HandPose | null } = {}
  const reseat = (targets: HandTargets | null, working: HandPose | null): boolean => {
    seated[options.dominantHand ?? 'R'] = working
    const again = !targets || push.active || heldPiece || useItemPlayer || doors.handTargets() ? undefined : lent.reseat(seated)
    if (again === undefined) return false
    lastHand.targets = gestureHands.targets(again) // read again with the gesture's hand kept on the gesture (a take with the bow in the other hand)
    lastHand.triggerFinger = again?.fingers?.index ?? null
    return true
  }
  /** Moves the camera to the shoulder view for the render that follows, and answers the function that puts it back. */
  const applyThirdView = createDrawnView({
    THREE, camera, player, front: frontView, active: thirdActive, shoulder: () => thirdPose(0).position,
    boom: () => (player.knocked || seating.seat ? seating.boomPitch(player.pitch) : null),
    blocked: (home) => (muzzleSource?.() ? shotBlock(home, camera) : null),
    tell: (blocked) => ui?.shotBlocked(blocked),
  })

  /** Height of the hip above the feet (m): where a kick leaves from; and how far (rad) below the look it goes, so a level look kicks at the height of a chair seat. */
  /** The striking body (m above the feet): the shoulder standing and crouched, how low it gets bending down (hips) and crouching down, how far under the target it comes, how far the eye looks for it, and the highest a standing body's eye gets. */
  const MELEE_BODY = { downward: -0.3, shoulderStanding: 1.4, shoulderCrouched: 0.95, bentStanding: 0.7, bentCrouched: 0.4, armDrop: 0.4, lookRange: 6, eyeHighest: 1.9 } as const
  const KICK_HIP = 0.9
  const KICK_DROP = 0.35
  /**
   * A kick leaves the hip, not the eye: along the facing, 20 degrees below the look and kept between 50 degrees down (a stomp on what lies on the floor) and 6 up, so a kick
   * at a bin or a chair in front of the feet lands on it, as the leg reaches it, instead of on what the eye ray would find beyond the leg's reach.
   */
  const legAim = (): void => {
    aim()
    // never above the eye: a player low on the ground kicks from where it is, along its look
    const low = aimO[1] < player.feet + KICK_HIP
    const pitch = Math.max(-0.9, Math.min(0.1, player.pitch - (low ? 0 : KICK_DROP)))
    aimO[0] = player.x
    aimO[1] = Math.min(player.feet + KICK_HIP, aimO[1])
    aimO[2] = player.z
    aimD[0] = -Math.sin(player.yaw) * Math.cos(pitch)
    aimD[1] = Math.sin(pitch)
    aimD[2] = -Math.cos(player.yaw) * Math.cos(pitch)
  }
  const aim = (): void => {
    camera.updateMatrixWorld(true)
    camera.getWorldPosition(tmpV)
    camera.getWorldDirection(tmpV2)
    aimO[0] = tmpV.x
    aimO[1] = tmpV.y
    aimO[2] = tmpV.z
    aimD[0] = tmpV2.x
    aimD[1] = tmpV2.y
    aimD[2] = tmpV2.z
    if (thirdActive()) {
      // shoulder view: the camera ray finds the target, the shot leaves the eye for it (a shot from the camera would cross the player's own back)
      const pose = thirdPose(0)
      const reach = 80
      const hit = withoutHeld(() => world.raycast(pose.position, pose.direction, reach))
      const dist = hit ? hit.distance : reach
      const tx = pose.position[0] + pose.direction[0] * dist - aimO[0]
      const ty = pose.position[1] + pose.direction[1] * dist - aimO[1]
      const tz = pose.position[2] + pose.direction[2] * dist - aimO[2]
      const len = Math.hypot(tx, ty, tz)
      if (len > 0.5 && (tx * pose.direction[0] + ty * pose.direction[1] + tz * pose.direction[2]) / len > 0.5) {
        aimD[0] = tx / len
        aimD[1] = ty / len
        aimD[2] = tz / len
      }
    }
  }

  const FAR: Quat = [0, 0, 0, 1]
  /** Run `fn` with the held object moved away, so that rays and bullets do not hit what the player carries. */
  const withoutHeld = <T,>(run: () => T): T => {
    const fn = (): T => carriedScenery.without(run)
    const e = entries.held
    if (!e || !world.has(e.so.objectId)) return fn()
    const p = e.so.root.position
    const q = e.so.root.quaternion
    world.setTransform(e.so.objectId, [0, -5000, 0], FAR)
    try {
      return fn()
    } finally {
      world.setTransform(e.so.objectId, [p.x, p.y, p.z], [q.x, q.y, q.z, q.w])
    }
  }

  const rayWorld = (o: Vec3, d: Vec3, max: number): RayHit | null => withoutHeld(() => world.raycast(o, d, max))
  const debrisShot = createDebrisShot(renderer, (o, d, max) => world.raycast(o, d, max)?.distance ?? null, SHOT_REACH)

  const surfaceUnderFeet = createSurfaceUnderFeet({ player, ray: rayWorld, materialOf: (objectId, part) => world.state(objectId)?.parts.find((p) => p.id === part)?.material, groundMaterialAt: (x, z) => terrain.columnAt(x, z).material })

  const stepFeet = createFootfalls({
    player,
    bodyFootfall: () => (avatar?.footfall ? avatar.footfall() : undefined),
    seated: () => !!seating.seat,
    onStep: (foot, gait) => {
      emitHost({ type: 'footfall', foot, surface: surfaceUnderFeet(), gait, position: player.position })
      fire('footfall', { foot, gait, time: simTime })
    },
  })

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Particles helpers and a tiny seeded rng for visuals
  // ---------------------------------------------------------------------------------------------------------------------------------------
  let rng = 12345
  const rnd = (): number => {
    rng = (rng * 1664525 + 1013904223) >>> 0
    return rng / 4294967296
  }

  /** Where a shot leaves: the muzzle of the weapon drawn in the hands when a module lends it, else a point ahead of the eye, low and right, where a gun would be. */
  const muzzlePose = (hand: ToolHand = 'R'): { position: Vec3; drawsFlash: boolean } => {
    const lent = muzzleSource?.(hand)
    return lent ? { position: [...lent.position], drawsFlash: lent.drawsFlash } : { position: muzzle(hand), drawsFlash: false }
  }
  const muzzle = (hand: ToolHand = 'R'): Vec3 => {
    aim()
    const e = camera.matrixWorld.elements
    // right = x axis, up = y axis of the camera; the left hand's gun is as far to the left
    const side = hand === 'L' ? -0.16 : 0.16
    return [
      aimO[0] + aimD[0] * 0.45 + e[0] * side - e[4] * 0.1,
      aimO[1] + aimD[1] * 0.45 + e[1] * side - e[5] * 0.1,
      aimO[2] + aimD[2] * 0.45 + e[2] * side - e[6] * 0.1,
    ]
  }

  const tracers = createTracers(THREE, scene)
  const tracer = (a: Vec3, b: Vec3): void => tracers.draw(a, b, muzzleSource !== null)

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Fire glue: stains of flammable liquids, fire zones (molotov), dry water near fire
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const fireZones: FireZone[] = []
  const burningStains: BurningStain[] = []
  // a pool of fuel burning (a molotov's zone, a fuel stain on fire): the fire sound of a liquid, from when it lights to when it goes out (its flames with it)
  const poolFire = (point: Vec3, burning: boolean): void => playSound(burning ? 'burn_loop' : 'burn_end', point, 0.5, { fuel: 'liquid' })
  let poolFires = 0
  const dropFire = (list: Array<FireZone | BurningStain>, i: number): void => {
    const [fire] = list.splice(i, 1)
    if (!fire) return
    renderer.stopBurn(fire.key)
    poolFire('point' in fire ? fire.point : fire.center, false)
  }
  const dropZone = (i: number): void => dropFire(fireZones, i)
  const dropStain = (i: number): void => dropFire(burningStains, i)
  const stainRadius = (s: StainState): number => {
    let sum = 0
    for (const r of s.front) sum += r
    return s.front.length ? sum / s.front.length : 0.1
  }
  const stainBurning = (s: StainState): boolean => burningStains.some((b) => dist3(b.center, s.center) < 0.05)

  function igniteNear(point: Vec3, reach: number): void {
    let lit = false
    let water = false
    for (const s of fluids.stains()) {
      if (s.wetness < 0.05) continue
      if (Math.hypot(s.center[0] - point[0], s.center[2] - point[2]) > reach + stainRadius(s) || Math.abs(s.center[1] - point[1]) > 1.5) continue
      if (fluids.liquids.get(s.liquid)?.flammable) {
        if (stainBurning(s)) continue
        const seconds = Math.max(3, Math.min(20, 4 + s.liters * 30 + stainRadius(s) * 6))
        burningStains.push({ key: `stain#${++poolFires}`, center: [s.center[0], s.center[1], s.center[2]], remaining: seconds, acc: 0 })
        poolFire([s.center[0], s.center[1], s.center[2]], true)
        lit = true
        log.add({
          channel: 'event',
          type: 'stain_ignite',
          text: t('ev.stain_ignite', { liquid: fStrings.liquids[s.liquid] ?? s.liquid, x: num(s.center[0], 1), z: num(s.center[2], 1), seconds: num(seconds, 0) }),
          data: { stain: s.id, liquid: s.liquid, seconds },
        })
      } else water = true
    }
    if (water && !lit) {
      fluids.clearStains(point, Math.max(0.5, reach))
      log.coalesce('dry', { channel: 'event', type: 'stain_dried_by_fire', text: t('ev.fire_dries'), data: { point } }, 2)
    }
  }

  const hitFireAround = (point: Vec3, radius: number, temperature: number, duration: number): void => {
    for (const id of world.ids()) world.hit(id, { type: 'fire', point, temperature, radius, duration, source: 'fire' })
  }

  const updateFires = (dt: number): void => {
    for (let i = fireZones.length - 1; i >= 0; i--) {
      const z = fireZones[i]
      z.remaining -= dt
      z.acc += dt
      if (z.acc >= 0.1) {
        hitFireAround(z.point, z.radius, z.temperature, z.acc)
        igniteNear(z.point, z.radius)
        z.acc = 0
      }
      renderer.burnAt(z.key, z.point, z.radius, z.remaining)
      if (z.remaining <= 0) dropZone(i)
    }
    if (burningStains.length) {
      const stains = fluids.stains()
      for (let i = burningStains.length - 1; i >= 0; i--) {
        const b = burningStains[i]
        b.remaining -= dt
        b.acc += dt
        const st = stains.find((s) => dist3(s.center, b.center) < 0.05)
        const r = st ? stainRadius(st) : 0.3
        if (b.acc >= 0.1) {
          hitFireAround([b.center[0], b.center[1] + 0.1, b.center[2]], r + 0.2, 800, b.acc)
          b.acc = 0
        }
        renderer.burnAt(b.key, b.center, r, b.remaining)
        if (b.remaining <= 0 || !st) {
          fluids.clearStains(b.center, r + 0.1)
          log.add({ channel: 'event', type: 'stain_burned', text: t('ev.stain_burned'), data: { point: b.center } })
          dropStain(i)
        }
      }
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Tools
  // ---------------------------------------------------------------------------------------------------------------------------------------
  let progress: { label: string; value: number; at: number } | null = null
  let statusLine = ''
  let statusAt = 0
  const say = (msg: string): void => {
    statusLine = msg
    statusAt = simTime
    ui?.toast(msg)
  }

  const toolName = (id = toolId): string => arsenal.name(id)
  const toolDef = (id: string): { readonly category: string } | undefined => arsenal.weapons.get(id)
  /** What a blow met, for its sound: a body (a head apart) or anything else. */
  const blowTarget = (r: RayHit): 'body' | 'head' | 'object' => {
    const part = world.state(r.object)?.parts.find((p) => p.id === r.part)
    if (!part || !(world.materials.get(part.material)?.tags ?? []).includes('body')) return 'object'
    return /head|face|jaw|skull|neck/.test(r.part) ? 'head' : 'body'
  }
  const hitWhere = (r: RayHit): string => {
    const p = world.part(r.object, r.part)
    return `${nameOf(r.object)} › ${r.part}${p ? ` (${dStrings.materialNames[p.material] ?? p.material})` : ''}`
  }

  const pushPiece = (objectId: string, dir: Vec3, momentum: number, point: Vec3): void => {
    if (!rendererPieces.has(objectId)) return
    renderer.impulse(objectId, [dir[0] * momentum, dir[1] * momentum, dir[2] * momentum], point)
  }

  /** Speed (m/s) a swung tool arrives at: its mass follows from the blow's energy (`2 E / v^2`). */
  const BLOW_SPEED = 6
  /** Share of the approach speed a struck piece rebounds with (a tool on wood or steel: mostly inelastic). */
  const BLOW_RESTITUTION = 0.2
  /** Friction between a tool and what it strikes: the sideways share of a blow onto the ground cannot exceed this times the share pressed into it. */
  const BLOW_FRICTION = 0.4
  /** Metres under which the lowest point of a piece counts as standing on the ground. */
  const BLOW_SUPPORT_GAP = 0.03
  /**
   * What a swung tool gives the loose piece it hits: a two-body collision, `J = (1 + e) m_tool M / (m_tool + M) v`, so a light piece does not leave faster than the tool
   * arrived. A piece standing on the ground takes no impulse into it: the ground answers the downward part of the blow, and only what friction carries moves it sideways (`BLOW_FRICTION`).
   */
  const pushByBlow = (objectId: string, direction: Vec3, energy: number, point: Vec3): void => {
    const piece = renderer.piece(objectId)
    if (!piece) return
    const toolMass = (2 * energy) / (BLOW_SPEED * BLOW_SPEED)
    const momentum = ((1 + BLOW_RESTITUTION) * ((toolMass * piece.mass) / (toolMass + piece.mass)) * BLOW_SPEED)
    const lowest = new THREE.Box3().setFromObject(piece.root).min
    const isOnGround = direction[1] < 0 && lowest.y - groundAt(lowest.x, lowest.z) < BLOW_SUPPORT_GAP
    if (!isOnGround) return pushPiece(objectId, direction, momentum, point)
    // what the tool's grip on the piece can carry sideways is the friction on the part of the blow the ground took
    const flat = Math.hypot(direction[0], direction[2])
    if (flat < 1e-6) return
    const sideways = Math.min(flat, BLOW_FRICTION * -direction[1])
    pushPiece(objectId, [direction[0] / flat, 0, direction[2] / flat], momentum * sideways, point)
  }

  const shotRay = new THREE.Raycaster()
  // batched meshes leave the camera layer (createStaticBatcher), not the world: rays still find them
  shotRay.layers.enableAll()
  /** Metres of water a pistol round crosses to lose 1/e of its speed (a full can takes about a fifth of it in its 6 cm). */
  const LIQUID_SLOWING = 0.25
  /** Share of the momentum along the surface a round leaves in a wall it meets at a slant (the rest goes on with it). */
  const SHOT_GRIP = 0.3
  /**
   * The push a round gives what it hits, at the point of the drawn surface it meets (not the box the world sees): the momentum the round lost there (all of it when
   * it stopped; through a thin shell, only what the wall and the liquid inside took), along the inward normal of that surface plus a little along it. So a round on the
   * right of a can pushes it away and to the left and spins it, as a real one does.
   */
  const shotPush = (s: Shot, objectId: string, results: readonly { readonly object: string; readonly point?: Vec3; readonly normal?: Vec3; readonly penetrated: boolean; readonly exitEnergy: number }[], fallback: Vec3): { impulse: Vec3; point: Vec3 } => {
    const e = entries.get(objectId)
    const speed = Math.max(80, s.speed)
    const onIt = results.filter((r) => r.object === objectId)
    const last = onIt[onIt.length - 1]
    let kept = last && last.penetrated ? Math.sqrt(Math.max(0, Math.min(1, last.exitEnergy / Math.max(s.energy, 1e-6)))) : 0
    let point = fallback
    let inward: Vec3 = [s.direction[0], s.direction[1], s.direction[2]]
    if (e) {
      // a hosted body (a vehicle) already traced its drawn surface in `world.shoot` (surfaceRay): reuse the entry normal instead of
      // raycasting every triangle of the whole body again — that second traversal was the shot's frame spike
      const n = onIt[0]?.normal
      if (n) {
        point = onIt[0]!.point ?? fallback
        // the contract says it faces the round; a body that answers its box (no drawn surface) may not, so face it the same way the raycast below does
        const back = n[0] * s.direction[0] + n[1] * s.direction[1] + n[2] * s.direction[2] > 0
        inward = back ? [n[0], n[1], n[2]] : [-n[0], -n[1], -n[2]]
      } else {
        shotRay.set(new THREE.Vector3(...s.origin), new THREE.Vector3(...s.direction).normalize())
        shotRay.far = 60
        // sprites (labels, effects) under the object raycast against the camera
        shotRay.camera = camera
        const hit = shotRay.intersectObject(e.so.root, true).find((h) => (h.object as THREE_NS.Mesh).isMesh && !h.object.userData.destructionDebris && h.face)
        if (hit?.face) {
          point = [hit.point.x, hit.point.y, hit.point.z]
          const hn = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
          if (hn.x * s.direction[0] + hn.y * s.direction[1] + hn.z * s.direction[2] > 0) hn.negate()
          inward = [-hn.x, -hn.y, -hn.z]
        }
      }
      // the liquid inside slows the round down along the chord it crosses
      const c = kept > 0 && e.containerId ? fluids.container(e.containerId) : null
      if (c && c.liters > 1e-4) {
        const size = new THREE.Box3().setFromObject(e.so.root).getSize(new THREE.Vector3())
        kept *= Math.exp(-(Math.min(size.x, size.z) * 0.9) / LIQUID_SLOWING)
      }
    }
    const momentum = ((2 * s.energy) / speed) * (1 - kept)
    // the momentum of the round, split along the inward normal (all of it) and along the surface (a share)
    const along = s.direction[0] * inward[0] + s.direction[1] * inward[1] + s.direction[2] * inward[2]
    const impulse: Vec3 = [0, 1, 2].map((k) => momentum * (along * inward[k]! + SHOT_GRIP * (s.direction[k]! - along * inward[k]!))) as unknown as Vec3
    return { impulse, point }
  }

  /**
   * The push of one trigger pull on what stands free (`free`) and is not a piece yet: when the momentum of every round that hit it is enough to move
   * its mass (`SHOVE_SPEED`: a shotgun's load into a bookcase, not a pistol round), it becomes a piece and takes the push.
   */
  const shoveFree = (pushes: Map<string, { impulse: Vec3; point: Vec3 }>): void => {
    for (const [objectId, push] of pushes) {
      const e = entries.get(objectId)
      if (!e || e.piece || !e.free) continue
      const mass = pieceMassOf(objectId)
      if (Math.hypot(...push.impulse) / mass < SHOVE_SPEED) continue
      const piece = renderer.makePiece(objectId, { mass })
      e.piece = piece
      rendererPieces.set(objectId, piece)
      leaveFootprint(objectId)
      action('loosened', t('act.shoved', { name: e.name }), { objectId, itemId: e.so.itemId })
      renderer.impulse(objectId, push.impulse, push.point)
    }
  }

  const waterEntryOf = (origin: Vec3, direction: Vec3, reach: number): WaterEntry | null => waterEntryAlong(terrain, { origin, direction, reach })

  /**
   * A round that meets water on its way: the splash of its calibre at the surface, at its angle and speed. Below the angle a round skips off, it leaves
   * the water and flies on from there with what speed it kept; otherwise it goes in and on to what is under (the bed takes what the water left of it).
   */
  const shootThroughWater = (s: Shot, entry: { readonly point: Vec3; readonly distance: number }): { results: ReturnType<typeof world.shoot>; from: Vec3; direction: Vec3 } => {
    const left = s.energy > 0 ? Math.max(0, s.energyAt(entry.distance) / s.energy) : 1
    const speed = s.speed * Math.sqrt(left)
    const profile = WATER_SHOT_BY_CALIBER[s.caliberId] ?? waterShotClassOf({ grams: s.mass ?? 8, speed, diameter: s.caliber, pellet: s.pellet > 0 || s.ammo === 'buck' })
    const depth = terrain.waterAt(entry.point[0], entry.point[2])?.depth ?? 1
    const plan = water.shot({ point: entry.point, direction: s.direction, profile, depth, speed })
    audio?.play(WATER_SPLASH_SOUND, { position: entry.point, volume: Math.min(1, 0.15 + plan.columnHeight * 0.4), intensity: Math.min(1, plan.columnHeight / 2.2) })
    // one line per trigger pull: the first pellet of a load speaks for the rest
    if (s.pellet === 0) {
      action('water_splash', t('act.water_splash', { profile, height: num(plan.columnHeight, 2), angle: num(plan.angleDeg, 0), ricochet: plan.ricochet ? t('act.water_ricochet') : '' }), {
        data: { weapon: s.weapon, caliber: s.caliberId, profile, columnHeight: plan.columnHeight, ringRadius: plan.ringRadius, angleDeg: plan.angleDeg, ricochet: plan.ricochet !== null, trailLength: plan.trailLength, drops: plan.drops, point: entry.point },
      })
    }
    if (!plan.ricochet) return { results: world.shoot(s.origin, s.direction, s.energy, s.caliber, 'player', shotExtras(s)), from: s.origin, direction: s.direction }
    const share = plan.ricochet.speedShare
    const out = plan.ricochet.direction as Vec3
    const from: Vec3 = [entry.point[0] + out[0] * 0.02, entry.point[1] + out[1] * 0.02, entry.point[2] + out[2] * 0.02]
    return { results: world.shoot(from, out, s.energyAt(entry.distance) * share * share, s.caliber, 'player', shotExtras(s, entry.distance)), from, direction: out }
  }

  /** One round through the world: the water it meets first, then what it hits. */
  const traceShot = (s: Shot): { results: ReturnType<typeof world.shoot>; from: Vec3; direction: Vec3; entry: Vec3 | null } => {
    const entry = waterEntryOf(s.origin, s.direction, SHOT_REACH)
    const before = entry ? world.raycast(s.origin, s.direction, entry.distance) : null
    if (!entry || (before && before.distance < entry.distance - 0.01)) return { results: world.shoot(s.origin, s.direction, s.energy, s.caliber, 'player', shotExtras(s)), from: s.origin, direction: s.direction, entry: null }
    return { ...shootThroughWater(s, entry), entry: entry.point }
  }

  /** Where one round's results land: the piece it struck takes the push of the material it met, gathered in `pushes`; answers the first part struck. */
  const landShot = (s: Shot, results: ReturnType<typeof world.shoot>, pushes: Map<string, { impulse: Vec3; point: Vec3 }>): { object: string; part: string; point: Vec3 } | null => {
    const r0 = results.find((r) => r.part && r.point)
    if (!r0?.point || !r0.part) return null
    const blow = shotPush(s, r0.object, results, r0.point)
    if (rendererPieces.has(r0.object)) renderer.impulse(r0.object, blow.impulse, blow.point)
    const push = pushes.get(r0.object) ?? { impulse: [0, 0, 0] as Vec3, point: blow.point }
    for (let k = 0; k < 3; k++) push.impulse[k] += blow.impulse[k]!
    pushes.set(r0.object, push)
    return { object: r0.object, part: r0.part, point: r0.point }
  }

  // an arrow strikes as a shot of what it meets there, with the energy it has left after its flight
  // what is left of it is the physics of the blow with the stuff it met; whole ones are taken back into the quiver, and the bow or crossbow of that calibre gets the round back
  const bodyGesture = (gesture: HostGesture): boolean => (avatar?.shoulder ? handWork.hostGesture(gesture) : (gesture.onAct(), true)) // the body's hands play it (§18); without arms it is done at once
  const arrows = createArrowFlights({ THREE, scene, projectileModel: options.projectileModel, arrowPieces: options.arrowPieces, dragOf: (caliberId) => arsenal.calibers.get(caliberId)?.dragPer100m, probe: (origin, direction, max) => withoutHeld(() => world.raycast(origin, direction, max)), events: (listener) => world.on('*', listener), groundAt, ground: kit.ground.view.group,
    materialAt: (object, part, at) => world.materials.get((object && part && object !== GROUND_ID ? world.part(object, part)?.material : undefined) ?? terrain.columnAt(at[0], at[2]).material), softReference: world.materials.get('wood_hard'), rootOf: (object) => entryOf(object)?.so.root, quiverAt: () => bodySlotPose(avatar?.slot?.('quiver'))?.position ?? null, nockAt: (caliberId) => { const hand: ToolHand = offTool?.caliber?.id === caliberId ? 'L' : 'R'; const state = toolOf(hand)?.state; const pose = state?.caliber?.id === caliberId && state.ammo < 1 && !state.reloading ? muzzleSource?.(hand) : null; return pose?.loadAt ? { at: pose.loadAt, along: pose.direction } : null }, handLayer: () => (cameraMode === 'first' ? FIRST_PERSON_LAYER : 0),
    gesture: bodyGesture, recovered: (caliberId, kind, nocked) => { const state = kind === 'arrow' ? [tool, offTool].find((one) => one?.caliber?.id === caliberId) : undefined; if (state && !(nocked && startReload(state === offTool ? 'L' : 'R', 'in_hand'))) state.reserve += 1 }, strike: (s, strike) => {
    const pushes = new Map<string, { impulse: Vec3; point: Vec3 }>()
    const energy = s.energyAt(strike.travelled)
    const r0 = withoutHeld(() => landShot({ ...s, origin: strike.from, direction: strike.direction }, world.shoot(strike.from, strike.direction, energy, s.caliber, 'player', shotExtras(s, strike.travelled)), pushes))
    shoveFree(pushes)
    logShot({ id: s.weapon, hand: 'R', shots: 1, hits: r0 ? 1 : 0, energy, first: r0 ? { ...r0, normal: [0, 1, 0], distance: strike.travelled } : null, caliber: s.caliber })
  } })

  const fireShots = (shots: Shot[], recoil: [number, number], id = toolId, hand: ToolHand = 'R'): void => {
    if (shots.length === 0) return
    const { position: m, drawsFlash } = muzzlePose(hand)
    // the module that draws the weapon draws its own flash at the muzzle: a second one here would be off the barrel
    if (!drawsFlash) {
      renderer.emit('flash', m, [aimD[0], aimD[1], aimD[2]], 1, 0)
      renderer.emit('sparks', m, [aimD[0], aimD[1], aimD[2]], 4, 6)
    }
    let hits = 0
    let flown = 0
    let first: RayHit | null = null
    let energy = 0
    const pushes = new Map<string, { impulse: Vec3; point: Vec3 }>()
    withoutHeld(() => {
      for (const s of shots) {
        energy = Math.max(energy, s.energy)
        // an arrow or a bolt flies its arc and strikes when it gets there
        if (s.flies && arrows.launch(s, m)) {
          flown++
          continue
        }
        const traced = debrisShot(s) ?? traceShot(s)
        const results = traced.results
        const r0 = landShot(s, results, pushes)
        let end: Vec3 = [traced.from[0] + traced.direction[0] * SHOT_REACH, traced.from[1] + traced.direction[1] * SHOT_REACH, traced.from[2] + traced.direction[2] * SHOT_REACH]
        if (r0) {
          hits++
          end = r0.point
          if (!first) first = { object: r0.object, part: r0.part, point: r0.point, normal: [0, 1, 0], distance: dist3(s.origin, r0.point) }
        }
        const skipped = traced.entry && traced.from !== s.origin ? traced.entry : null
        if (shots.length <= 3 || rnd() < 0.34) {
          tracer(m, skipped ?? end)
          if (skipped) tracer(skipped, end)
        }
      }
    })
    shoveFree(pushes)
    player.kick(recoil[0], recoil[1])
    // a round in the air says where it struck when it gets there
    if (flown < shots.length) logShot({ id, hand, shots: shots.length - flown, hits, energy, first, caliber: shots[0].caliber })
  }

  const logShot = createShotLog({ name: toolName, t, num, hitWhere, itemOf: (objectId) => entryOf(objectId)?.so.itemId, action })

  const heatRays = (u: Extract<Use, { kind: 'flame' | 'heat' }>, type: 'fire' | 'heat'): void => {
    const w = toolName()
    const cone = u.kind === 'flame' ? u.cone : false
    const rays = coneRays(THREE, { origin: u.origin, direction: u.direction, range: u.range, cone, radius: u.radius })
    let target: RayHit | null = null
    const m = muzzlePose().position
    withoutHeld(() => {
      for (const d of rays) {
        const r = world.raycast(u.origin, d, u.range)
        if (!r) continue
        if (!target) target = r
        world.hit(r.object, { ...useToHit(u, r.point, r.normal)!, type, direction: d, source: 'player' })
        if (type === 'fire') igniteNear(r.point, 0.25)
        else renderer.emit('sparks', r.point, r.normal, 2, 4)
      }
    })
    if (type === 'fire') {
      renderer.emit('fire', m, [u.direction[0], u.direction[1], u.direction[2]], cone ? 5 : 1, Math.max(0.6, u.range * 1.1))
      if (cone) renderer.emit('smoke', m, [u.direction[0], u.direction[1] + 0.3, u.direction[2]], 1, u.range * 0.5)
      // nothing hit: the stain on the ground in front may still catch
      if (!target && u.direction[1] < -0.2) {
        const t0 = (0.05 - u.origin[1]) / u.direction[1]
        if (t0 > 0 && t0 < u.range) igniteNear([u.origin[0] + u.direction[0] * t0, 0.05, u.origin[2] + u.direction[2] * t0], 0.3)
      }
    }
    const tg = target as RayHit | null
    log.coalesce(
      `use:${toolId}`,
      {
        channel: 'action',
        type,
        text: tg ? t(type === 'fire' ? 'act.flame.hit' : 'act.heat.hit', { weapon: w, where: hitWhere(tg), temp: num(u.temperature, 0) }) : t(type === 'fire' ? 'act.flame.air' : 'act.heat.air', { weapon: w }),
        objectId: tg?.object,
        part: tg?.part,
        data: { weapon: toolId, temperatureC: u.temperature },
      },
      1,
    )
  }

  /**
   * A kick leaves the leg, not the eye: level, the way the player faces, at the heights of `kickHeights` above the feet (shin, knee, hip), it finds the nearest
   * thing standing low in front (a chair, a door, a crate) within the tool's reach; when none of those rays finds anything the eye's aim decides, as for any other blow.
   */
  const kickHeights = options.kickHeights ?? [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85]
  const footRay = (u: Extract<Use, { kind: 'melee' }>): Extract<Use, { kind: 'melee' }> => {
    const flat = Math.hypot(u.direction[0], u.direction[2])
    const direction: Vec3 = flat > 1e-6 ? [u.direction[0] / flat, 0, u.direction[2] / flat] : [-Math.sin(player.yaw), 0, -Math.cos(player.yaw)]
    const feet = player.position
    let best: { origin: Vec3; distance: number } | null = null
    for (const height of kickHeights) {
      const origin: Vec3 = [feet[0], feet[1] + height, feet[2]]
      const hit = rayWorld(origin, direction, u.reach)
      if (hit && (!best || hit.distance < best.distance)) best = { origin, distance: hit.distance }
    }
    return best ? { ...u, origin: best.origin, direction } : u
  }
  /**
   * A blow reaches from the body, not from the eye: aimed down, the striker bends (at the hips, or crouches further) to the spot the eye looks at, and the reach is measured
   * from the shoulder it brings there. So what lies on the floor in front of the feet is hit where it is aimed, and what is beyond arm and tool length is not. What the eye already has within the tool's reach (a knife 0.2 m from a can on a table) is struck as aimed.
   */
  const bodyReach = (use: Extract<Use, { kind: 'melee' }>): Extract<Use, { kind: 'melee' }> => {
    // an eye placed higher than a standing body's (a scripted view over a tall plant) has no body under it to bend: the blow leaves from the eye
    if (use.direction[1] > MELEE_BODY.downward || use.origin[1] - player.feet > MELEE_BODY.eyeHighest) return use
    const seen = rayWorld(use.origin, use.direction, MELEE_BODY.lookRange)
    if (!seen || seen.distance <= use.reach) return use
    const crouched = player.crouching
    const shoulder = player.feet + (crouched ? MELEE_BODY.shoulderCrouched : MELEE_BODY.shoulderStanding)
    const lowest = player.feet + (crouched ? MELEE_BODY.bentCrouched : MELEE_BODY.bentStanding)
    const height = Math.max(lowest, Math.min(shoulder, seen.point[1] + MELEE_BODY.armDrop))
    const origin: Vec3 = [player.x, height, player.z]
    const dx = seen.point[0] - origin[0], dy = seen.point[1] - origin[1], dz = seen.point[2] - origin[2]
    const length = Math.hypot(dx, dy, dz)
    if (length < 1e-6) return use
    return { ...use, origin, direction: [dx / length, dy / length, dz / length] }
  }
  const meleeUse = (use: Extract<Use, { kind: 'melee' }>, id = toolId, motion?: string, claim?: BlowClaim): void => {
    const w = toolName(id)
    const u = id === 'kick' ? footRay(use) : bodyReach(use)
    const r = rayWorld(u.origin, u.direction, u.reach)
    if (!r) {
      // nothing of the world met: a module's body still has its frame to claim the blow, and then it is over
      blowSounds.onWorld(claim, () => undefined)
      action('melee', t('act.melee.miss', { weapon: w }), { data: { weapon: id } })
      return
    }
    const hit = withSweep(useToHit(u, r.point, r.normal)!, { weapon: id, motion, forward: u.direction })
    const result = world.hitPart(r.object, r.part, { ...hit, source: 'player' })
    // a blow that leaves no mark (a punch on solid wood, a kick on the ground) still meets the surface: its impact sounds, by material and blow
    const marked = result.events.some((e) => MARK_EVENTS.has(e.type))
    const material = world.part(r.object, r.part)?.material ?? heaviestMaterial(r.object) ?? ''
    const blow = blowOfTool(id, toolDef(id)?.category ?? '')
    const target = blowTarget(r)
    // a module's body in the way of the blow takes it: the world behind it does not sound (`createRoomBlowSounds`)
    blowSounds.onWorld(claim, () => {
      if (!marked) {
        const def = world.materials.get(material)
        playSound(impactKey(def), r.point, Math.min(0.8, 0.25 + u.energy / 400), impactSoundKeys(material, def, hit.type))
      }
      if (blow) bodySounds.hit(blow, target, r.point as Vec3, u.energy)
    })
    pushByBlow(r.object, u.direction, u.energy, r.point)
    action('melee', t('act.melee.hit', { weapon: w, energy: num(u.energy, 0), where: hitWhere(r), dist: num(r.distance, 1) }), {
      objectId: r.object,
      itemId: entryOf(r.object)?.so.itemId,
      part: r.part,
      data: { weapon: id, damage: u.damage, energyJ: u.energy, distanceM: Math.round(r.distance * 100) / 100 },
    })
  }

  /** Strikes that have begun and whose blow has not landed yet: the tool they belong to, the simulated seconds left and what lands. */
  let strikes: Array<{ key: string; remaining: number; land: () => void; swing?: () => void; lead?: number }> = []
  /**
   * A melee blow. A tool with a strike clip (`strikeClips`) on an avatar that plays it starts the clip on the body, in both views, and the blow lands when the clip reaches its
   * impact, with the aim read again then; any other blow lands now.
   */
  const kickLeg = options.kickLeg ?? 'alternate'
  let nextLeg: 'left' | 'right' = 'right'
  const punchHand = options.punchHand ?? 'alternate'
  const punchTools = new Set(options.punchTools ?? ['hand', 'fists', 'brass_knuckles'])
  let nextHand: 'left' | 'right' = 'right'
  // the combo (an ability the page gives, `strikeCombo`): while it is on, each blow of its tools is its next step, and a pause longer than `reset` after a blow is back on its guard
  // starts it over; a punch pressed while one plays is kept and thrown at that blow's contact (`createStrikeChain`, window 1 = from the contact: the first press counts, the rest are let go)
  const combo = options.strikeCombo
  let comboOn = !!combo && options.strikeComboOn === true
  const strikeChain = createStrikeChain()
  /** The tools whose presses go through `strikeChain`: the bare hands always (a press while a punch plays waits for it, it never piles up), the punch tools and the combo's. */
  const chainsBlows = (id: string): boolean => id === 'hand' || punchTools.has(id) || !!combo?.tools.includes(id)
  /** A kept press is being thrown (`strikeChain.due`): it does not press the chain again. */
  let throwingKept = false
  const setStrikeCombo = (on: boolean): void => {
    if (!combo || on === comboOn) return
    comboOn = on
    strikeChain.clear()
    const name = combo.name?.[locale] ?? combo.id
    action('combo', t(on ? 'act.combo.on' : 'act.combo.off', { name }), { data: { combo: combo.id, on } })
    say(t(on ? 'act.combo.on' : 'act.combo.off', { name }))
  }
  /** `side` is a blow of the left hand's tool (a tool in each hand): that hand strikes, and the blow waits on a key of its own. */
  /** What damage did to the tools in hand, by arsenal id (`setToolCondition`): a snapped handle cannot swing or dig, a bent blade takes a smaller bite. */
  const toolConditions = new Map<string, ToolCondition>()
  const meleeBlows = createMeleeBlowCycle()
  const strikeUse = (u: Extract<Use, { kind: 'melee' }>, id = toolId, side?: { readonly hand: 'left'; readonly key: string }): void => {
    if (toolConditions.get(id)?.handleBroken) {
      action('tool_broken', t('act.tool.handle_broken', { weapon: toolName(id) }), { data: { weapon: id } })
      say(t('act.tool.handle_broken', { weapon: toolName(id) }))
      return
    }
    // a shovel aimed down at the ground near the feet digs (or throws earth back) instead of striking
    if (!side && digsWith(arsenal.weapons.get(id)) && u.direction[1] < SHOVEL.downward) {
      // the aim may start behind the shoulder (third person): what counts is how far the ground it meets is from the feet
      const r = rayWorld(u.origin, u.direction, SHOVEL.aimReach)
      const [px, feet, pz] = player.position
      // the room's ground, or the ground an object stands on (the soil under a house, part of its spec)
      if (r && (r.object === GROUND_ID || r.terrain) && Math.hypot(r.point[0] - px, r.point[2] - pz) <= SHOVEL.reachFromFeet && r.point[1] > feet - SHOVEL.reachDown) {
        startShovelful(id, r.point as Vec3, u.direction as Vec3)
        return
      }
    }
    // a weapon of a melee family (a knife, a bat) strikes with the family's blows in turn: the body plays the blow's clip and the weapon moves through its motion
    const familyBlow = side || options.strikeClips?.[id] ? undefined : meleeBlows.next(id, simTime)
    // a tool with motions of its own (a shovel's swing) moves through it while the body swings
    if (!side && digsWith(arsenal.weapons.get(id))) emitHost({ type: 'motion', weapon: id, motion: 'swing', duration: SHOVEL.swingSeconds })
    else if (familyBlow) emitHost({ type: 'motion', weapon: id, motion: familyBlow.motion, duration: familyBlow.seconds, phases: avatar?.strikePhases?.(familyBlow.clip) ?? undefined })
    const stepIndex = comboOn && combo?.tools.includes(id) && combo.steps.length > 0 ? strikeChain.step(simTime, combo.steps.length, combo.reset) : null
    const written = stepIndex === null ? undefined : combo!.steps[stepIndex]
    // the steps are written for the orthodox guard: a southpaw throws each with the other hand, so the jab stays the lead hand's
    const step = written && written.hand && avatar?.lead?.() === 'R' ? { ...written, hand: written.hand === 'left' ? ('right' as const) : ('left' as const) } : written
    const clip = step ? step.clip : (familyBlow?.clip ?? strikeClips[id])
    // a kick uses the leg the option says (alternating from the right), a punch the hand (the same way) or the one of its combo step, whatever the avatar does with them
    const leg = id === 'kick' ? (kickLeg === 'alternate' ? nextLeg : kickLeg) : undefined
    // a punch tool held in one hand (brass knuckles) punches with that hand: alternating, or the right first, threw the bare hand for a left-handed player
    const held = lastHand.targets?.R && !lastHand.targets.L ? 'right' : lastHand.targets?.L && !lastHand.targets.R ? 'left' : undefined
    const hand = side ? side.hand : step ? step.hand : punchTools.has(id) ? (held ?? (punchHand === 'alternate' ? nextHand : punchHand)) : familyBlow && options.dominantHand === 'L' ? 'left' : undefined
    const limb = leg ? { leg } : hand ? { hand } : undefined
    const blow = blowOfTool(id, toolDef(id)?.category ?? '')
    let thrown: number | null = null
    const throwClip = (): void => {
      thrown = clip === undefined ? null : (avatar?.strike?.(clip, limb) ?? null)
    }
    const claim = blow ? blowSounds.claim(blow, throwClip) : (throwClip(), undefined)
    const seconds = thrown as number | null
    // the first-person arms play the same blow (their clip of that id, same length and impact), so the fist, the push and the foot are seen in the view too
    if (seconds !== null && clip !== undefined) firstPersonArms?.play?.(clip, limb)
    if (leg && seconds !== null && kickLeg === 'alternate') nextLeg = leg === 'right' ? 'left' : 'right'
    if (!step && !side && !held && hand && seconds !== null && punchHand === 'alternate') nextHand = hand === 'right' ? 'left' : 'right'
    // a punch of the bare hands, of a punch tool or of a combo's tool: the next press waits for this one's window (`strikeChain`), and the combo goes on from its end
    if (chainsBlows(id)) {
      const phases = clip === undefined || seconds === null ? null : (avatar?.strikePhases?.(clip) ?? null)
      strikeChain.thrown(simTime, seconds ?? 0, phases?.end === undefined ? 0 : phases.end - phases.impact)
    }
    // the swing's loudest part meets the contact: it starts `swingLead` before the clip's impact (counted in the room's time, so slow motion keeps it), or now
    const lead = blow ? swingLead(blow) : 0
    const swing = blow ? (): void => bodySounds.swing(blow, player.position) : undefined
    if (swing && (seconds === null || seconds <= lead)) swing()
    if (clip === undefined || seconds === null) {
      if (leg) {
        legAim()
        meleeUse({ ...u, origin: [aimO[0], aimO[1], aimO[2]], direction: [aimD[0], aimD[1], aimD[2]] }, id, familyBlow?.motion)
      } else meleeUse(u, id)
      return
    }
    const text = leg ? 'act.strike.leg' : hand ? 'act.strike.hand' : 'act.strike'
    action('strike', t(text, { weapon: toolName(id), clip, seconds: num(seconds, 2), leg: leg ? t(`leg.${leg}`) : '', hand: hand ? t(`hand.${hand}`) : '' }), {
      data: { weapon: id, clip, impactIn: seconds, ...(leg ? { leg } : {}), ...(hand ? { hand } : {}), ...(step ? { combo: combo!.id, step: stepIndex } : {}) },
    })
    strikes.push({
      key: side?.key ?? id,
      remaining: seconds,
      ...(swing && seconds > lead ? { swing, lead } : {}),
      land: () => {
        if (leg) legAim()
        else aim()
        meleeUse({ ...u, origin: [aimO[0], aimO[1], aimO[2]], direction: [aimD[0], aimD[1], aimD[2]] }, id, familyBlow?.motion, claim)
      },
    })
  }
  const stepStrikes = (dt: number): void => {
    if (strikes.length === 0) return
    for (const strike of strikes) {
      strike.remaining -= dt
      if (strike.swing && strike.remaining <= (strike.lead ?? 0)) {
        strike.swing()
        delete strike.swing
      }
    }
    const landed = strikes.filter((strike) => strike.remaining <= 0)
    strikes = strikes.filter((strike) => strike.remaining > 0)
    for (const strike of landed) strike.land()
  }

  /** What the shovel does where it is aimed now (`cycleToolMode` turns it over): dig, or throw earth back from the heap. */
  let shovelMode: ShovelMode = 'dig'
  /**
   * A shovelful: the body digs (`shovel_dig` on the avatar, in both views) and the tool moves through its motion; when the blade bites (the clip's impact) the
   * ground gives what it gives: earth thrown aside, a hole closing (mud), or the blade bouncing off what it cannot dig.
   */
  const startShovelful = (id: string, point: Vec3, direction: Vec3): void => {
    const seconds = avatar?.strike?.('shovel_dig') ?? null
    emitHost({ type: 'motion', weapon: id, motion: shovelMode, duration: SHOVEL.seconds })
    const mode = shovelMode
    const share = biteShareOf(toolConditions.get(id)?.bend ?? 0)
    strikes.push({ key: id, remaining: seconds ?? SHOVEL.seconds / 2, land: () => landShovelful(id, mode, point, direction, share) })
  }
  const landShovelful = (id: string, mode: ShovelMode, point: Vec3, direction: Vec3, share: number): void => {
    const done = shovelful(terrain, mode, point, direction, share)
    const name = (material: string): string => S.text[`material.${material}`] ?? dStrings.materialNames[material] ?? material
    if (done.kind === 'dug') {
      const soil = world.materials.get(done.material)
      renderer.emit('dust', done.dump, [0, 1, 0], 10, 1.4)
      renderer.emit('chips', done.dump, [0, 1, 0], 6, 2)
      playSound(impactKey(soil), done.dump, 0.45, impactSoundKeys(done.material, soil))
      action('dig', t('act.dig.dug', { weapon: toolName(id), litres: num(done.volume * 1000, 0), material: name(done.material) }), { data: { weapon: id, volumeM3: done.volume, material: done.material, biteShare: share } })
    } else if (done.kind === 'refused') {
      // the blade bounces off: sparks off rock and concrete, a knock on the rest; the blow wears the blade as a strike would
      const def = world.materials.get(done.material)
      renderer.emit(done.material === 'stone' || done.material === 'concrete' ? 'sparks' : 'chips', done.point, [0, 1, 0], 4, 3)
      playSound(impactKey(def), done.point, 0.7, impactSoundKeys(done.material, def, 'blunt'))
      action('dig', t('act.dig.refused', { weapon: toolName(id), material: name(done.material) }), { data: { weapon: id, refused: done.material } })
      say(t('act.dig.refused', { weapon: toolName(id), material: name(done.material) }))
    } else if (done.kind === 'closed') {
      renderer.emit('dust', done.point, [0, 1, 0], 4, 0.8)
      say(t('act.dig.closed', { weapon: toolName(id), material: name(done.material) }))
    } else if (done.kind === 'filled') {
      renderer.emit('dust', done.point, [0, 1, 0], 8, 1)
      action('dig', t('act.dig.filled', { weapon: toolName(id), litres: num(done.volume * 1000, 0) }), { data: { weapon: id, filledM3: done.volume } })
    } else say(t('act.dig.no_heap', { weapon: toolName(id) }))
  }

  const toolWork = (u: Extract<Use, { kind: 'tool' }>, dt: number): void => {
    const w = toolName()
    const r = rayWorld(u.origin, u.direction, u.reach)
    if (!r) {
      progress = null
      log.coalesce(`use:${toolId}`, { channel: 'action', type: 'tool', text: t('act.tool.none', { weapon: w }), data: { weapon: toolId } }, 1)
      return
    }
    const j: JointState | null = world.nearestJoint(r.object, r.point, 0.45, u.tool as ToolKind)
    if (!j) {
      progress = null
      log.coalesce(`use:${toolId}`, { channel: 'action', type: 'tool', text: t('act.tool.nojoint', { weapon: w, where: hitWhere(r) }), objectId: r.object, part: r.part }, 1)
      return
    }
    const tool_ = u.tool as ToolKind
    const p = world.disassemble(r.object, j.id, tool_, dt)
    const kind = dStrings.jointKinds[j.kind] ?? j.kind
    if (p < 0) {
      const need = JOINT_DEFAULTS[j.kind].tools.map((k) => dStrings.toolKinds[k] ?? k).join(', ') || t('tool.none')
      progress = { label: t('hud.refused', { kind }), value: 0, at: simTime }
      log.coalesce(
        `refuse:${r.object}:${j.id}:${toolId}`,
        {
          channel: 'action',
          type: 'tool_refused',
          text: t('act.tool.refused', { weapon: w, kind, obj: nameOf(r.object), need }),
          objectId: r.object,
          itemId: entryOf(r.object)?.so.itemId,
          data: { weapon: toolId, joint: j.id, kind: j.kind, needs: JOINT_DEFAULTS[j.kind].tools },
        },
        2,
      )
      return
    }
    progress = { label: `${kind} (${j.id})`, value: p, at: simTime }
    renderer.emit('sparks', r.point, r.normal, 1, 2)
  }

  const extinguishUse = (u: Extract<Use, { kind: 'extinguish' }>): void => {
    const w = toolName()
    const rays = coneRays(THREE, { origin: u.origin, direction: u.direction, range: u.range, cone: true, radius: 0.6 })
    const m = muzzlePose().position
    renderer.emit('foam', m, [u.direction[0], u.direction[1], u.direction[2]], 8, u.range * 1.2)
    const hit = new Set<string>()
    withoutHeld(() => {
      for (const d of rays) {
        const r = world.raycast(u.origin, d, u.range)
        if (!r) continue
        hit.add(r.object)
        world.extinguish(r.object, undefined, u.coolC * Math.max(u.duration, 0.05) * 6)
        fluids.clearStains(r.point, 0.5)
        for (let i = burningStains.length - 1; i >= 0; i--) if (Math.hypot(burningStains[i].center[0] - r.point[0], burningStains[i].center[2] - r.point[2]) < 1.2) dropStain(i)
        for (let i = fireZones.length - 1; i >= 0; i--) if (Math.hypot(fireZones[i].point[0] - r.point[0], fireZones[i].point[2] - r.point[2]) < 1.5) dropZone(i)
      }
    })
    log.coalesce(
      `use:${toolId}`,
      { channel: 'action', type: 'extinguish', text: hit.size ? t('act.extinguish.hit', { weapon: w, what: [...hit].map(nameOf).join(', ') }) : t('act.extinguish.air', { weapon: w }), data: { objects: [...hit] } },
      1,
    )
  }

  const startFire = (weapon: string, at: Vec3, fire: { temperature: number; radius: number; seconds: number }, impact: boolean): void => {
    fluids.splash('fuel', [at[0], Math.max(at[1], groundAt(at[0], at[2])), at[2]], 0.5)
    const zone: FireZone = { key: `zone#${++poolFires}`, point: [at[0], Math.max(0.02, groundAt(at[0], at[2])), at[2]], radius: fire.radius, temperature: fire.temperature, remaining: fire.seconds, acc: 0 }
    fireZones.push(zone)
    poolFire(zone.point, true)
    renderer.emit('fire', at, [0, 1, 0], 24, 3)
    action('molotov_fire', t('act.molotov_fire', { weapon: toolName(weapon), seconds: num(fire.seconds, 0), radius: num(fire.radius, 1) }), { data: { weapon, impact } })
  }

  /** The bodies that trip a wire: the player (a column from the ground to the eyes) and every object of the room that is not the arena. */
  function crossingBodies(): { id: string; box: THREE_NS.Box3 }[] {
    const bodies = [...entries.values()].filter((e) => !e.arena).map((e) => ({ id: e.so.objectId, box: new THREE.Box3().setFromObject(e.so.root) }))
    const { x, y, z } = camera.position
    const feet = groundAt(x, z)
    bodies.push({ id: 'player', box: new THREE.Box3(new THREE.Vector3(x - PLAYER_RADIUS, feet, z - PLAYER_RADIUS), new THREE.Vector3(x + PLAYER_RADIUS, y + 0.1, z + PLAYER_RADIUS)) })
    return bodies
  }

  // ----- the blast options of the room's explosions (the HUD toggles them), what the last blast did, and the pacer that spreads a grenade over frames (spec 018 D2)
  const blastSettings = createBlastSettings(options.blast)

  // ----- projectiles (grenades, molotovs, rockets) and charges set down: the room lends the explosives its world, log and host
  const explosives = createExplosives({
    THREE,
    scene,
    camera,
    world,
    renderer,
    effects: vfx.world, fires: vfx, holdLiquid: vessels.held.hold,
    arsenal,
    objects: () => [...entries.values()].filter((e) => !e.arena).map((e) => e.so.root),
    bodies: crossingBodies,
    toolId: () => toolId,
    toolName,
    withoutHeld,
    groundAt,
    blast: blastSettings.options,
    blasted: blastSettings.blasted,
    blasts: blastPacing,
    translate: t,
    format: num,
    action,
    emitHost,
    startFire,
    say,
    projectileModel: options.projectileModel, physics: kit.physics.services && player.ignoringOwnBody(kit.physics.services).world,
    audio,
    water: blastWater,
    waterLevelAt: (x, z) => terrain.waterAt(x, z)?.level ?? null,
    splash: (point, velocity) => {
      const speed = Math.hypot(velocity[0], velocity[1], velocity[2])
      if (speed < 1e-3) return
      water.shot({ point, direction: [velocity[0] / speed, velocity[1] / speed, velocity[2] / speed], profile: 'object', speed, depth: terrain.waterAt(point[0], point[2])?.depth ?? 1 })
      audio?.play(WATER_SPLASH_SOUND, { position: point, volume: 0.5, intensity: 0.3 })
    },
  })

  // ----- the trigger
  /** Pulls the trigger of the tool in hand; answers what the trigger said (`drawing` while the draw is not over yet, `ok` when it did something). */
  /** The tool of a hand: the right one is the tool in hand, the left one is there only with a tool in each hand. */
  const toolOf = (hand: ToolHand): { readonly id: string; readonly state: WeaponState } | null =>
    hand === 'L' ? (offTool && offToolId ? { id: offToolId, state: offTool } : null) : { id: toolId, state: tool }
  const dualReload = createDualReload(
    {
      needs: (hand) => {
        const state = toolOf(hand)?.state
        return state !== undefined && (state.def.action.kind === 'firearm' || state.def.action.kind === 'launcher') && state.ammo < state.capacity && state.reserve > 0
      },
      startReload: (hand) => startReload(hand),
      reloading: (hand) => toolOf(hand)?.state.reloading ?? false,
      stow: (hand, on, seconds) => {
        const slot = toolOf(hand)
        if (!slot) return
        if (on) slot.state.release()
        emitHost({ type: 'stow', weapon: slot.id, on, duration: seconds, ...(hand === 'L' ? { hand } : {}) })
        action('stow', t(on ? 'act.stow' : 'act.unstow', { weapon: toolName(slot.id), hand: t(hand === 'L' ? 'hand.left' : 'hand.right') }), { data: { weapon: slot.id, hand, on, seconds } })
      },
    },
    () => arsenal.rules.dualWield.stowSeconds,
  )
  /** The key a blow of the hand's tool waits on: the left hand's own, so two machetes swing apart. */
  const strikeKeyOf = (id: string, hand: ToolHand): string => (hand === 'L' ? `${id}${LEFT_HAND_KEY}` : id)
  const useTool = (dt: number, held: boolean, hand: ToolHand = 'R'): UseStatus => {
    aim()
    const slot = toolOf(hand)
    if (!slot) return 'cooldown'
    const { id, state } = slot
    // with a tool in each hand a magazine change takes both hands: one works the magazine, the other weapon is tucked away
    if (offTool && dualReload.busy) {
      if (!held) say(t('hud.reloading'))
      return 'reloading'
    }
    const cat = state.def.category
    if (cat === 'hand') {
      // a press while a punch plays is kept and thrown at that punch's contact (one: the rest are let go), so a quick second click is the next blow of the combo, not lost
      const pressed = throwingKept ? 'now' : strikeChain.press(simTime)
      if (pressed !== 'now') return pressed === 'kept' ? 'ok' : 'cooldown'
      strikeUse({ kind: 'melee', damage: 'blunt', energy: 25, radius: 0.1, reach: 0.8, origin: [aimO[0], aimO[1], aimO[2]], direction: [aimD[0], aimD[1], aimD[2]] }, 'hand')
      return 'ok'
    }
    // a click of a punch tool (fists, brass knuckles, a combo's tool) while its blow plays is kept for that blow's window, as the bare hands' is; a held button does not repeat it
    if (hand === 'R' && !held && !throwingKept && chainsBlows(id)) {
      const pressed = strikeChain.press(simTime)
      if (pressed !== 'now') return pressed === 'kept' ? 'ok' : 'cooldown'
    }
    if (strikes.some((strike) => strike.key === strikeKeyOf(id, hand))) return 'cooldown' // the blow of this tool is still on its way
    const res = state.trigger([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], dt, held, 'player')
    flushEvents(id, state, res.recoil, hand)
    if (res.status === 'empty') {
      if ((arsenal.rules.reloadOnEmpty || state.def.action.kind === 'throwable') && !state.reloading && state.reserve > 0) {
        if (offTool) dualReload.start([hand, hand === 'R' ? 'L' : 'R'])
        else startReload(hand)
      }
      say(t(state.reloading ? 'hud.reloading' : state.reserve > 0 ? 'hud.empty_reload' : 'hud.empty'))
      return res.status
    }
    if (res.status !== 'ok') {
      if (res.status === 'reloading') say(t('hud.reloading'))
      else if (res.status === 'no_fuel') say(t('hud.no_fuel'))
      else if (res.status === 'fault' && res.fault) say(t('hud.fault', { fault: t(`fault.${res.fault}`) }))
      else if (res.status === 'safe') say(t('hud.safe'))
      return res.status
    }
    firedHand = hand
    applyUses(res, dt, hand)
    return res.status
  }

  const applyUses = (res: TriggerResult, dt: number, hand: ToolHand = 'R'): void => {
    const id = toolOf(hand)?.id ?? toolId
    if (res.shots.length) fireShots(charge.bowShots(res.shots), res.recoil, id, hand)
    for (const u of res.uses) {
      switch (u.kind) {
        case 'melee':
          if (hand === 'L') strikeUse(u, id, { hand: 'left', key: strikeKeyOf(id, hand) })
          else strikeUse(u)
          break
        case 'flame':
          heatRays(u, 'fire')
          break
        case 'heat':
          heatRays(u, 'heat')
          break
        case 'throw':
          explosives.throwUse(u)
          break
        case 'place':
          explosives.placeUse(u)
          break
        case 'backblast':
          explosives.backblastUse(u)
          break
        case 'tool':
          toolWork(u, dt)
          break
        case 'extinguish':
          extinguishUse(u)
          break
        default:
          break
      }
    }
  }

  /** The trigger goes up: a grenade being cooked leaves the hand now, with the fuse that is left (or has already gone off in it). */
  const releaseTrigger = (hand: ToolHand = 'R'): void => {
    const slot = toolOf(hand)
    if (!slot) return
    if (!slot.state.cooking) {
      slot.state.release()
      return
    }
    aim()
    const res = slot.state.release([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]])
    flushEvents(slot.id, slot.state, undefined, hand)
    if (res) applyUses(res, 0, hand)
  }

  /** The kick key (K, Shift+V) and the kick button: a kick with the `kick` tool, whatever tool is selected (it keeps its own cooldown). False when there is no kick or it is not ready. */
  const kick = (): boolean => {
    if (!arsenal.weapons.has('kick') || strikes.some((strike) => strike.key === 'kick')) return false
    aim()
    const res = toolState('kick').trigger([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], 0, false, 'player')
    if (res.status !== 'ok') return false
    for (const u of res.uses) if (u.kind === 'melee') strikeUse(u, 'kick')
    return true
  }
  const kickKeys = options.kick?.keys ?? ['KeyK']
  const hammerKeys = options.hammer?.keys ?? ['Comma']
  const stowKeys = options.stow?.keys ?? ['KeyJ']
  const toolMenuKeys = options.toolMenu === false ? [] : (options.toolMenu?.keys ?? ['Backquote'])
  const toggleToolMenu = (open?: boolean): boolean => ui?.toolMenu(open) ?? false
  /** Lets the left hand go: back to one tool, in the right hand, held and aimed as usual. */
  const dropOffTool = (): void => {
    if (!offTool) return
    releaseTrigger('L')
    offTool = null
    offToolId = null
    offHeld = false
    offFirst = false
    dualReload.cancel()
    firedHand = 'R'
    tool.setStance({ dualWield: false })
    action('tool_left', t('act.tool_left_off'), { data: { hand: 'L' } })
    emitHost({ type: 'tool', weapon: '', hand: 'L' })
  }
  /**
   * Puts one of `id` in the left hand, beside the tool in the right (a pistol in each hand); false, and nothing changes, when the arsenal's `rules.dualWield` does not take the weapon
   * or the tool in the right. `null` lets the left hand go.
   */
  const setOffTool = (id: string | null): boolean => {
    if (id === null) {
      dropOffTool()
      return true
    }
    if (!arsenal.weapons.has(id)) throw new Error(`game-test-room: unknown weapon "${id}"`)
    if (!canDualWield(arsenal, id) || !(canDualWield(arsenal, toolId) || tool.def.category === 'hand' || toolId === 'fists')) return false
    if (offTool) releaseTrigger('L')
    const state = offTools.get(id) ?? arsenal.create(id, { seed: OFF_HAND_SEED, reserve: 999, ...toolSettings })
    if (!offTools.has(id)) {
      state.setFuseLength(fuseLength)
      state.refill()
      offTools.set(id, state)
    }
    state.setStance({ dualWield: true })
    tool.setStance({ dualWield: true })
    offTool = state
    offToolId = id
    dualReload.cancel()
    action('tool_left', t('act.tool_left', { weapon: toolName(id) }), { data: { weapon: id, hand: 'L' } })
    state.draw()
    flushEvents(id, state, undefined, 'L')
    return true
  }
  const setTool = (id: string, fromInput = false, keepOff = false): void => {
    if (!arsenal.weapons.has(id)) throw new Error(`game-test-room: unknown weapon "${id}"`)
    if (carriedTool && carriedTool.weaponId !== id) putDownTool()
    if (!keepOff) dropOffTool()
    releaseTrigger()
    toolId = id
    const i = loadout.indexOf(id)
    if (i >= 0) toolIndex = i
    tool = toolState(id)
    if (offTool) tool.setStance({ dualWield: true })
    progress = null
    toolFromInput = fromInput
    action('tool', t('act.tool', { weapon: toolName(id) }), { data: { weapon: id } })
    toolFromInput = false
    fire('tool', id)
    tool.draw()
    flushEvents(id, tool)
  }
  const cycleTool = (dir: 1 | -1): void => {
    if (!loadout.length) return
    toolIndex = (toolIndex + dir + loadout.length) % loadout.length
    setTool(loadout[toolIndex], true)
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Grabbing, carrying, throwing
  // ---------------------------------------------------------------------------------------------------------------------------------------
  let heldPiece: Piece | null = null
  let heldName = ''
  let heldYaw = 0
  let heldTilt = 0
  const restTilt = (): number => {
    const id = entries.held?.item?.id ?? entries.held?.so.itemId ?? ''
    return id === 'remote_control' || id === 'item_remote_control' || id === 'car_alarm_remote' || id === 'item_car_alarm_remote' ? 1.75 : 0
  }
  let tiltKey = 0
  const heldLocal = new THREE.Vector3()
  const heldSize = new THREE.Vector3(0.2, 0.2, 0.2)
  let heldTips: Array<[number, number, number]> = []
  const heldVel: Vec3 = [0, 0, 0]
  let useItemPlayer: RoomUsePlayer | null = null
  /** What ends a hand use (`useByHand`): the effect told, the item spent. */
  let handUseEnd: (() => void) | null = null
  let useItemName = ''
  /** The use asked for while the seal's opening use (`ModuleItemSeal.openUse`) plays: it starts once the item is open. */
  let afterOpening: string | null = null
  /** The other hand turning the seal's part during the opening use: the stroke and how far the part is off (0..1). */
  let twisting: { stroke: TwistStroke; lift: number } | null = null
  /** The left hand on the part being turned, world space, set by `followHeld` while `twisting`. */
  let twistHand: HandTargets | null = null

  const releaseHeld = (): void => {
    if (heldPiece) {
      heldPiece.held = false
      heldPiece.sleeping = false
      heldPiece.velocity = [heldVel[0], heldVel[1], heldVel[2]]
    }
    useItemPlayer?.cancel()
    useItemPlayer = null
    useHands.on = 'work'
    handUseEnd = null
    afterOpening = null
    twisting = twistHand = null
    heldHands.end()
    entries.release()
    heldPiece = null; heldTilt = 0
  }
  /** What the hand holds, as an object's controls take it (`ControlledHand`): the piece held, its size and the liquid in it. */
  const handOf = (e: Entry | null | undefined): ControlledHand | null => {
    if (!e || !heldPiece) {
      if (!carriedTool) return null
      const item = catalogMap.get(carriedTool.itemId)
      return { itemId: carriedTool.itemId, name: carriedTool.name, kg: item?.physical?.weightKg ?? 1, size: item?.physical?.size ?? [0.25, 0.05, 0.25], ...(item?.tools ? { tools: item.tools } : {}) }
    }
    const liquid = e.containerId ? fluids.container(e.containerId) : null
    return { itemId: e.so.itemId, name: e.name, kg: heldPiece.mass, size: e.item?.physical?.size ?? [heldSize.x, heldSize.y, heldSize.z], ...(e.item?.tools ? { tools: e.item.tools } : {}), ...(liquid?.liquid && liquid.liters > 0 ? { liquid: { kind: liquid.liquid, litres: liquid.liters, closed: liquid.closed } } : {}) }
  }
  /** Picks a yaw for a handled skillet on a burner so its handle points outward when clear and avoids walls and other pans. */
  const chooseSkilletYaw = (point: Vec3, baseYaw: number, awayFrom?: Vec3): number => {
    const outYaw = awayFrom && Math.hypot(point[0] - awayFrom[0], point[2] - awayFrom[2]) > 0.02
      ? Math.atan2(-(point[2] - awayFrom[2]), point[0] - awayFrom[0])
      : baseYaw - Math.PI / 2
    const candidates = [
      outYaw,
      outYaw + Math.PI / 4,
      outYaw - Math.PI / 4,
      outYaw + Math.PI / 2,
      outYaw - Math.PI / 2,
      outYaw + (3 * Math.PI) / 4,
      outYaw - (3 * Math.PI) / 4,
      outYaw + Math.PI,
    ]
    const others: Array<{ readonly x: number; readonly z: number }> = []
    for (const e of entries.values()) {
      if (e.arena || e.so.objectId === entries.heldId) continue
      if (Math.abs(e.so.root.position.y - point[1]) > 0.25) continue
      if (!e.item?.tools?.includes('cookware')) continue
      others.push({ x: e.so.root.position.x, z: e.so.root.position.z })
    }
    let bestYaw = candidates[0]!
    let bestScore = -Infinity
    for (const yaw of candidates) {
      const hx = Math.cos(yaw)
      const hz = -Math.sin(yaw)
      const hit = rayWorld([point[0], point[1] + 0.04, point[2]], [hx, 0, hz], 0.36)
      const wallClear = hit ? hit.distance : 0.36
      let minPan = 1
      for (const o of others) {
        for (const r of [0.14, 0.24]) {
          const d = Math.hypot(point[0] + hx * r - o.x, point[2] + hz * r - o.z)
          if (d < minPan) minPan = d
        }
      }
      if (!hit && minPan >= 0.18) return yaw
      const score = Math.min(wallClear, minPan)
      if (score > bestScore) {
        bestScore = score
        bestYaw = yaw
      }
    }
    return bestYaw
  }
  /** The piece held let go still at a world point (put into a bin, a drum). */
  const placeHeldAt = (point: Vec3, awayFrom?: Vec3): boolean => {
    if (!heldPiece) {
      const id = carriedTool?.itemId ?? ''
      const yaw = id === 'cast_iron_skillet' || id === 'item_cast_iron_skillet' ? chooseSkilletYaw(point, player.yaw, awayFrom) : undefined
      return weaponThrow.putDownAt(point, yaw)
    }
    heldVel.fill(0)
    const q = setDownRotation(heldPiece.root.quaternion.toArray() as Quat)
    heldPiece.root.position.set(point[0], point[1], point[2]); heldPiece.root.quaternion.fromArray(q)
    world.setTransform(heldPiece.objectId, point, q)
    releaseHeld()
    return true
  }

  /**
   * The click with bare hands: a punch (`strikeClips.hand`, the clip plays on the body and the blow lands at its impact). With something in the hands the
   * click lets it go; E grabs and drops, the right button grabs or throws.
   */
  const handUse = (): UseStatus => {
    if (!heldPiece) return useTool(FIXED_DT, false)
    grab()
    return 'ok'
  }
  /**
   * A tool of the arsenal picked up from the world (an item with a `weapon`): the object left the world with all its damage, the tool is in hand with the condition that damage
   * gives it, and dropping or throwing it puts the same object back, damage and all.
   */
  const pickUpTool = (objectId: string, entry: Entry, weaponId: string): boolean => {
    const saved = world.serializeObject(objectId)
    if (!saved || !entry.item) return false
    if (carriedTool) putDownTool()
    if (!bag.holdTool(objectId)) return false
    toolConditions.set(weaponId, toolConditionOf(saved.spec, saved.state))
    carriedTool = { weaponId, itemId: entry.item.id, name: entry.name, saved }
    removeEntry(objectId)
    weaponThrow.restore(objectId)
    equip(weaponId)
    action('pickup_tool', t('act.pickup_tool', { name: entry.name, weapon: toolName(weaponId) }), { itemId: entry.item.id, data: { weapon: weaponId, ...toolConditions.get(weaponId) } })
    return true
  }
  const weaponThrow = createWeaponThrow({
    world, catalog, loadout, tools,
    carried: { get: () => carriedTool, set: (carried) => (carriedTool = carried) },
    hands: () => ({ R: { id: toolId, state: tool }, L: offTool && offToolId ? { id: offToolId, state: offTool } : null }),
    free: (next) => {
      const left = offTool
      if (next !== 'left' || !left || !offToolId) return equip('hand')
      tools.set(offToolId, left)
      setTool(offToolId)
      left.setStance({ dualWield: false })
    },
    release: (weaponId) => (bag.releaseHand(), toolConditions.delete(weaponId)),
    adopt: (snapshot) => void tools.set(snapshot.id, arsenal.restore(snapshot, { seed: 7 })),
    aim: () => (aim(), { origin: aimO, direction: aimD }),
    feet: () => ({ x: player.x, z: player.z, yaw: player.yaw }),
    groundAt, spawn: (itemId, position, yaw) => spawn(itemId, position, yaw).objectId, redraw: (objectId) => renderer.redraw(objectId), pieceOf: (objectId) => rendererPieces.get(objectId), impulse: (objectId, push) => renderer.impulse(objectId, push),
    handPose: () => lent.source?.()?.R ?? null,
    instant: () => !avatar?.shoulder,
    emit: emitHost,
    sound: (position, volume) => playSound('item_throw', position, volume),
    report: (type, { objectId, itemId, name }, data) => action(type, type === 'throw' ? t('act.throw', { name, speed: num(Number(data?.speedMs ?? 0), 1) }) : t('act.drop', { name }), { objectId, itemId, ...(data ? { data: { ...data } } : {}) }),
    say: (key, weapon) => say(t(key, { weapon: weapon ? toolName(weapon) : '' })),
    launched: (objectId, weapon, flight) => blades.launch(objectId, weapon, flight.direction, flight.speed),
  })
  const blades = createThrownBlades({
    piece: (objectId) => rendererPieces.get(objectId),
    material: (object, part) => ((def) => def && { penetration: def.penetration, slash: def.damageScale?.slash })(world.materials.get(world.part(object, part)?.material ?? heaviestMaterial(object) ?? '')),
    strike: (hit, blow) => (world.hit(hit.object, { ...useToHit({ kind: 'melee', damage: 'slash', energy: blow.energy, radius: 0.02, reach: 0, origin: hit.point, direction: blow.direction }, hit.point, hit.normal)!, direction: blow.direction, source: 'thrown' }), action('blade_lodged', t('act.blade_lodged', { where: hitWhere({ ...hit, distance: 0 }), energy: num(blow.energy, 0) }), { objectId: hit.object, part: hit.part, data: { energyJ: Math.round(blow.energy) } })),
    pin: (objectId, point) => { const pose = world.state(objectId); if (pose) world.setTransform(objectId, point, [...pose.rotation] as Quat); rendererPieces.get(objectId)?.root.position.set(point[0], point[1], point[2]) },
  })
  world.on('*', blades.event)
  const putDownTool = weaponThrow.putDown
  const bagEnabled = options.inventory !== false
  const bagHost: BagHost = {
    t,
    say,
    action,
    aimedObject: () => {
      aim()
      const r = rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], 3.2)
      return r && rendererPieces.has(r.object) ? r.object : null
    },
    inspect: (objectId) => {
      const entry = entryOf(objectId)
      const piece = rendererPieces.get(objectId)
      const saved = world.serializeObject(objectId)
      if (!entry?.item || !piece || !saved) return null
      const weapon = entry.item.weapon && arsenal.weapons.has(entry.item.weapon) ? entry.item.weapon : undefined
      const size = new THREE.Box3().setFromObject(piece.root).getSize(new THREE.Vector3())
      const temperatures = saved.state.parts.map((part) => part.temperature)
      return {
        itemId: entry.item.id,
        name: entry.name,
        ...(weapon ? { weapon } : {}),
        kg: entry.item.physical?.weightKg ?? piece.mass,
        size: entry.item.physical?.size ?? [size.x, size.y, size.z],
        ...(entry.item.physical?.litres === undefined ? {} : { litres: entry.item.physical.litres }),
        state: { destruction: saved, ...(weapon ? { condition: toolConditionOf(saved.spec, saved.state) } : {}), ...(temperatures.length > 0 ? { temperatureC: Math.max(...temperatures) } : {}) },
      }
    },
    remove: removeEntry,
    heldObject: () => heldPiece?.objectId ?? null,
    placeBack: ({ itemId, name, state }) => {
      const objectId = state.destruction ? weaponThrow.respawn(itemId, state.destruction, false) : spawn(itemId, [player.x - Math.sin(player.yaw) * 0.7, groundAt(player.x, player.z), player.z - Math.cos(player.yaw) * 0.7], player.yaw).objectId
      action('drop', t('act.drop', { name }), { objectId, itemId })
    },
    equipTool: ({ itemId, name, weapon, state }) => {
      if (!state.destruction) return
      if (state.condition) toolConditions.set(weapon, state.condition)
      carriedTool = { weaponId: weapon, itemId, name, saved: state.destruction }
      equip(weapon)
    },
    clearHandTool: () => {
      if (carriedTool) toolConditions.delete(carriedTool.weaponId)
      carriedTool = null
    },
    onOpen: (open) => {
      if (open && document.pointerLockElement) document.exitPointerLock?.()
    },
  }
  const handTake = createHandTake(world, (objectId, piece, point, hands) => grabPiece(objectId, piece, point, hands))
  /** The catalogue's own item for a goods id (`item_cup` for `cup`, by `catalogId`), else the item of that very id; never a copy the hand made. */
  const catalogItemOf = (item: string): TestRoomItem | undefined => [...catalogMap.values()].find((entry) => entry.group !== 'taken' && matchItemId(catalogIdOf(entry.id, entry), [item]) !== undefined)
  const takeInHand = createTakenInHand({ catalog: catalogMap, spawn: (itemId, position) => spawn(itemId, position), pieceOf: (objectId) => rendererPieces.get(objectId), grab: (objectId, piece, point, hands) => grabPiece(objectId, piece, point, hands), remove: (objectId) => removeEntry(objectId), ownItemOf: (item) => (catalogMap.get(item)?.group === 'taken' ? undefined : catalogMap.has(item) ? item : catalogItemOf(item)?.id) })
  const bag = createRoomBag(bagHost, { maxKg: maxCarry, ...(typeof options.inventory === 'object' ? options.inventory : {}) })
  if (bagEnabled) container.appendChild(bag.element)
  const seatKeys = options.seat?.keys ?? ['KeyL']
  const seatKey = createSeatKey({ keys: seatKeys, seating, ...(options.seat?.holdSeconds !== undefined ? { holdSeconds: options.seat.holdSeconds } : {}), onNothing: () => say(t('act.menu.nothing')) })
  const aimedObject = (): string | null => (aim(), rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], 3.2)?.object ?? null)
  const aimedActions = createAimedActions({
    container,
    t,
    say,
    keys: options.actionMenu === false ? [] : (options.actionMenu?.keys ?? ['KeyU']),
    actionKeys: { sit: seatKeys[0] ?? 'KeyL', grab: 'KeyE', store: 'KeyP', equip: 'KeyH' },
    onOpen: bagHost.onOpen,
    aimed: aimedObject,
    around: () => roomControls.standingIn(player.position),
    title: nameOf,
    target: (objectId) => {
      const piece = rendererPieces.get(objectId)
      const e = entryOf(objectId)
      const weapon = e?.item?.weapon
      const controls = roomControls.of(objectId)?.list(roomControls.hostOf(objectId))
      // a piece is pushed when it stands on the floor to be pushed, and goes in the bag only when the bag takes it now (its weight, volume and length against what is in it)
      return { seats: seatHolder(objectId)?.seats ?? [], canGrab: !!piece && !e?.item?.wheeled && lift.verdict(piece) === 'ok', canPush: !!e?.pushable, canOpen: leavesOf(objectId).length > 0, canStore: bagEnabled && !!piece && bag.canBag(objectId).ok, ...(controls ? { controls } : {}), ...(heldPiece ? {} : { contents: contentsActions.aimedIn(objectId) ?? undefined }), ...(weapon && arsenal.weapons.has(weapon) ? { weaponId: weapon } : {}) }
    },
    run: (objectId) => ({
      sit: (pose: 'sit' | 'lie') => void seating.sit(objectId, undefined, pose),
      grab: () => void grab(),
      push: () => void (pushByKey = push.begin()),
      open: () => void doors.use(),
      store: () => handWork.stowAimed(objectId),
      equip,
      control: (id: string) => handWork.runControl(objectId, id),
      takeContents: () => void contentsActions.take(),
      readContents: () => void contentsActions.read(),
    }),
  })
  const actionMenu = aimedActions.menu
  const heldHands = createHeldHands({
    dominant: () => options.dominantHand ?? 'R',
    arsenal,
    loadout,
    catalog,
    inHand: () => ({ R: toolId, L: offToolId }), fitted: (hand) => toolOf(hand)?.state.attachments ?? [],
    equip: (hand, weapon) => (hand === 'L' ? setOffTool(weapon) : equip(weapon ?? 'hand')),
    handPose: (hand) => lent.source?.()?.[hand] ?? null,
    instant: () => !avatar?.shoulder, byEdges: (): boolean => useHands.work()?.byEdges === true,
    carried: { get: () => carriedTool, set: (carried) => (carriedTool = carried), putDown: () => putDownTool() },
    place: (item) => bagHost.placeBack({ ...item, state: {} }),
    report: (e) => {
      const event = holsterEventOf(e)
      if (event) emitHost(event)
      if (e.type !== 'toss' && e.type !== 'gone') action(`hands_${e.type}`, t(`act.hands_${e.type}${e.fell === false ? '_lost' : ''}`, { weapon: toolName(e.weapon), slot: t(`hands.slot.${e.slot ?? ''}`) }), { data: { ...e } })
    },
    slots: options.bodySlots,
  })
  const grab = (): boolean => {
    if (push.active || heldHands.busy) return false
    if (!heldPiece && carriedTool) {
      putDownTool()
      fire('grab', { held: false })
      return true
    }
    if (heldPiece && offHand.takeAimed()) return true
    if (heldPiece) {
      // another thing aimed: one the other hand cannot take (two hands, or that hand busy) goes to the working hand, what it held going into the bag, or let go with it full (`grabPiece`)
      aim()
      const next = rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], GRAB_REACH)
      const aimedPiece = next ? rendererPieces.get(next.object) : undefined
      if (next && aimedPiece && aimedPiece !== heldPiece && aimedPiece !== offHand.piece) return grabPiece(next.object, aimedPiece, next.point as Vec3)
      const name = heldName
      releaseHeld()
      action('drop', t('act.drop', { name }))
      fire('grab', { held: false })
      return true
    }
    if (contentsActions.take()) return true
    aim()
    const r = rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], GRAB_REACH)
    if (!r) {
      say(t('hud.nothing_to_grab'))
      return false
    }
    const piece = rendererPieces.get(r.object)
    // a thing on wheels is taken by its handle and pushed along, never lifted: the click leans on it
    if (piece && entryOf(r.object)?.item?.wheeled) return (pushByKey = push.begin())
    if (piece) return grabPiece(r.object, piece, r.point as Vec3)
    if (handTake.take(r.object, r.part, r.point as Vec3) !== null) return true
    // fixed to the wall or the ground (or too heavy to be offered): said and logged with its reason, and still there to be used
    const text = t('hud.cannot_grab', { name: nameOf(r.object) })
    say(text)
    action('grab_refused', text, { objectId: r.object, data: { reason: 'fixed' } })
    return false
  }
  const lift = createPieceLift(THREE, maxCarry, (objectId) => renderer.loadOn(objectId).kg)
  const offHand = createOffHand({
    THREE,
    camera,
    presenting: () => useItemName === CUTLERY_CLIP && useItemPlayer !== null,
    aimed: () => (aim(), oneHandPiece(rayWorld([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], GRAB_REACH)?.object)),
    sizeOf: (piece) => (lift.verdict(piece), lift.size),
    holdBy: (piece) => holdOptionsOf(entryOf(piece.objectId)?.item, handUseDefs),
    bars: (piece) => {
      lift.measure(piece, tmpV, tmpV2)
      const { handle, part, sections } = lift.holds(piece, tmpV)
      return handle ? { handle: handle.center, handleDirection: handle.direction } : part ? { part } : { sections }
    },
    shoulder: bodyFrames.shoulderAt,
    yaw: () => player.yaw,
    freeHand: () => handWork.freeHand(),
    gesture: bodyGesture, // a body without arms takes it at once
    hold: (piece, on) => void Object.assign(piece, { held: on, sleeping: false, velocity: [0, 0, 0] }),
    impulse: (piece, d, speed) => renderer.impulse(piece.objectId, [d[0] * speed * piece.mass, (d[1] * speed + 1.2) * piece.mass, d[2] * speed * piece.mass]),
    action: (type, piece, data) => action(type, t(`act.${type}`, { name: nameOf(piece.objectId), kg: num(piece.mass, 1), speed: num(Number(data.speedMs ?? 0), 1) }), { objectId: piece.objectId, itemId: entryOf(piece.objectId)?.so.itemId, data }),
  })
  /** A piece one hand takes: light and short enough, and the lift lets it go. */
  const oneHandPiece = (objectId: string | undefined): Piece | null => {
    const piece = objectId ? rendererPieces.get(objectId) : undefined
    return piece && lift.verdict(piece) === 'ok' && interactionHandsFor({ massKg: piece.mass, size: lift.size }) === 1 ? piece : null
  }
  const contentsActions = createContentsActions({
    THREE,
    aim: () => (aim(), { origin: [aimO[0], aimO[1], aimO[2]], direction: [aimD[0], aimD[1], aimD[2]] }),
    ray: (origin, direction, max) => (push.active || heldHands.busy ? null : rayWorld(origin, direction, max)),
    rootOf: (objectId) => entries.get(objectId)?.so.root,
    entryOf: (item) => catalogItemOf(item),
    taken: (item, from) => (action('take_contents', t('act.take_contents', { name: item.name, from: nameOf(from) }), { objectId: from, itemId: item.itemId }), takeInHand(item)),
    readClipOf: (item) => (catalogItemOf(item)?.use?.effect?.id === 'read' ? catalogItemOf(item)?.use?.clip : undefined),
    holding: () => heldPiece !== null && !heldHands.busy,
    useHeld: (clip) => useItem(clip),
  })
  const contentsRelease = createContentsRelease({
    THREE,
    rootOf: (objectId) => entries.get(objectId)?.so.root,
    boxesOf: (objectId) => renderer.shownBoxes(objectId),
    // a part that broke, melted, burnt away or fell with its group carries nothing; one that came away as a piece of its own is no part of the object any more
    standingPartsOf: (objectId) => new Set((world.state(objectId)?.parts ?? []).filter((part) => part.status === 'intact' || part.status === 'damaged').map((part) => part.id)),
    itemIdOf: (item) => catalogItemOf(item)?.id,
    spawn: (itemId, position, rotationY) => void spawn(itemId, position, rotationY),
  })
  const grabPiece = (objectId: string, piece: Piece, point: Vec3, hands?: CarryHands): boolean => {
    blades.forget(objectId)
    const kg = piece.mass
    const toolWeapon = entryOf(objectId)?.item?.weapon
    const verdict = lift.verdict(piece)
    if (verdict !== 'ok') {
      const text = t(`hud.${verdict}`, { name: nameOf(objectId), kg: num(verdict === 'pinned' ? lift.load : kg, 0) })
      say(text)
      action('grab_refused', text, { objectId, data: { reason: verdict, massKg: Math.round(kg * 10) / 10, loadKg: Math.round(lift.load * 10) / 10, size: lift.size } })
      return false
    }
    const toolEntry = entries.get(objectId)
    const isTool = Boolean(toolWeapon && toolEntry && arsenal.weapons.has(toolWeapon))
    if (!isTool && !handWork.takeReach.begin(point)) return false // above the hand's reach on tiptoe: not taken, the player told why; low, the body crouches as the hand goes
    // what the hand already carries goes into the bag (or, the bag full, is let go): never left hanging in the air where the hand was
    if (heldPiece && heldPiece !== piece && !(bagEnabled && bag.storeHeld().ok)) releaseHeld()
    // a weapon off the floor: the hand reaches it as for any take (the body's one reach, crouching as deep as it lies low) and closes on it, and only then is it the tool in hand
    if (isTool && toolEntry && toolWeapon) {
      const toolAt: Vec3 = [0, 0, 0]
      const toolBox = new THREE.Box3()
      return bodyGesture({
        gesture: 'pick_up',
        at: () => {
          toolBox.setFromObject(piece.root).getCenter(tmpV)
          toolAt[0] = tmpV.x
          toolAt[1] = tmpV.y
          toolAt[2] = tmpV.z
          return toolAt
        },
        onAct: () => void (entries.get(objectId) && pickUpTool(objectId, toolEntry, toolWeapon) && fire('grab', { held: true, objectId })),
      })
    }
    lift.measure(piece, heldLocal, heldSize)
    heldTips = lift.tips(piece, heldLocal)
    // a thing with a carry handle (a bucket) is taken by it and hangs from the hand
    const { handle: handleBar, part, sections } = lift.holds(piece, heldLocal)
    const handle = handleBar?.center ?? null
    // the weapons go off the hands, the hand reaches the thing and closes on it: only then is it held
    heldHands.begin(hands ?? { massKg: kg, size: [heldSize.x, heldSize.y, heldSize.z] }, { size: [heldSize.x, heldSize.y, heldSize.z], handle, ...(handleBar ? { handleDirection: handleBar.direction } : {}), part, sections, ...holdOptionsOf(entryOf(objectId)?.item, handUseDefs), item: () => itemPoseOf(piece.root, heldLocal), taken: () => holdPiece(objectId, piece, point, hands) })
    return true
  }
  const holdPiece = (objectId: string, piece: Piece, point: Vec3, hands?: CarryHands): void => {
    const kg = piece.mass
    heldPiece = piece
    entries.hold(objectId)
    heldName = nameOf(objectId)
    piece.held = true
    piece.sleeping = false
    heldYaw = 0
    heldTilt = restTilt()
    heldVel[0] = heldVel[1] = heldVel[2] = 0
    playSound(pickupSoundOf(entries.held?.item?.sounds, world.materials.get(heaviestMaterial(objectId) ?? '')), point, Math.min(1, 0.45 + kg * 0.1))
    action('grab', t('act.grab', { name: heldName, kg: num(kg, 1) }), { objectId, itemId: entryOf(objectId)?.so.itemId, data: { massKg: Math.round(kg * 10) / 10, ...(hands ? { hands } : {}) } })
    fire('grab', { held: true, objectId })
  }

  const throwHeld = (speed = 9): boolean => {
    if (!heldPiece) return (aim(), offHand.throw([aimD[0], aimD[1], aimD[2]], speed)) || weaponThrow.throw(speed)
    const piece = heldPiece
    const name = heldName
    const id = piece.objectId
    aim()
    releaseHeld()
    piece.velocity = [0, 0, 0]
    renderer.impulse(id, throwImpulse(aimD, speed, piece.mass))
    playSound('item_throw', [piece.root.position.x, piece.root.position.y, piece.root.position.z], Math.min(1, 0.3 + speed * 0.04))
    action('throw', t('act.throw', { name, speed: num(speed, 1) }), { objectId: id, itemId: entryOf(id)?.so.itemId, data: { speedMs: speed, massKg: piece.mass } })
    fire('throw', { objectId: id, speed })
    return true
  }

  /** The wind-up let go: thrown as hard as it was held (`chargedThrowSpeed`). */
  const throwCharged = (): void => void ((held) => held !== undefined && throwHeld(chargedThrowSpeed(heldPiece?.mass ?? tool.mass, held)))(charge.end('throw', simTime))
  const gripQuat = new THREE.Quaternion()
  /** Where the use in progress sends the hand that holds the thing (its pose before the eye): the hand's target, the thing riding the hand as drawn. */
  const useAt = { position: new THREE.Vector3(), target: new THREE.Quaternion(), grip: new THREE.Quaternion() }
  /** A thing being used goes by its use's pose before the eye (to the mouth, under a tap) and the hand follows it, in both views: the camera is the eye here in both (`reachAvatar`). */
  const useHands = createUseHands({ workingHand: () => heldHands.hand, otherHand: () => offHand.hand, workEntry: () => entries.held ?? undefined, otherEntry: () => (offHand.piece ? entryOf(offHand.piece.objectId) : undefined), player: () => useItemPlayer })
  // the things in the hands ride them as drawn and the fingers close on them (`hand-grasp.ts`)
  const handGrasp = createHandGrasp({ THREE, heldRoot: () => heldPiece?.root ?? null, heldLocal, heldHands, useHands, offHand, twisting: () => twisting !== null, targets: () => lastHand.targets, pushing: () => push.active, lentTool: (side) => lent.tool(side), gestureHeld: () => gestureHands.held, drawnHand: (by, side) => (by === firstPersonArms ? lent.drawnHand(firstPersonArms, side) : (avatar?.reached?.(side) ?? null)), gestureDrawn: (side, pose) => gestureHands.drawn(side, pose) })
  const seatUsedItem = handGrasp.seatUsed
  const graspLentTool = handGrasp.graspLent
  const seatOff = handGrasp.seatOff
  const followHeld = (dt: number): void => {
    const piece = heldPiece
    twistHand = null
    heldHands.update(handWork.takeReach.follow(heldHands.phase, dt))
    weaponThrow.update(dt)
    blades.update()
    if (charge.kind) progress = { label: t(`hud.charge_${charge.kind}`), value: charge.share(simTime), at: simTime }
    contentsActions.update(dt)
    player.setNod(useNod(useHands.work() ?? useHands.other(), cameraMode === 'first'))
    offHand.follow(useHands.other())
    heldHands.carry({ shoulder: bodyFrames.shoulderAt, eye: bodyFrames.carryEye(), yaw: player.yaw, tool: () => lent.source?.() ?? null, turn: { yaw: heldYaw, tilt: heldTilt } })
    if (!piece) return
    camera.updateMatrixWorld(true)
    const root = piece.root
    const targetQ = tmpQ
    const hand = avatar?.hand?.(heldHands.hand === 'L' ? 'L' : 'R')
    const isDrink = useItemName === 'drink' || useItemName === 'sip' || useItemName === 'chug'
    // held in the palm (`HeldHands.item`): exactly where the hand's grip puts it; a thing being used rides the hand by its own pose
    const placed = useHands.work() || twisting ? null : heldHands.item
    if (hand) heldHands.drawOn(root, cameraMode === 'first' ? FIRST_PERSON_LAYER : 0) // in first person what a hand holds goes with the hands, or the hand covers it
    if (hand && placed) {
      targetQ.set(placed.quaternion[0], placed.quaternion[1], placed.quaternion[2], placed.quaternion[3])
      gripQuat.copy(targetQ)
      tmpV.set(placed.position[0], placed.position[1], placed.position[2])
    } else {
      const using = useHands.inView()
      if (using) aimHeldUse({ THREE, work: useHands.work(), hand: useHands.hand(), isDrink, yaw: player.yaw, turn: { yaw: heldYaw, tilt: heldTilt }, camera: useEye(), grips: { R: heldHands.gripOn('R'), L: heldHands.gripOn('L'), working: heldHands.grip }, size: heldSize, tips: heldTips }, useAt)
      if (using && hand && avatar?.reached) {
        tmpV.copy(useAt.position)
        targetQ.copy(useAt.target)
        gripQuat.copy(useAt.grip)
      } else followHeldTarget({ THREE, hand: hand ?? null, carried: using || (heldHands.hand === 'R' && !heldHands.hanging) ? null : (heldHands.item?.position ?? null), use: useHands.work()?.pose() ?? null, isDrink, yaw: player.yaw, turn: { yaw: heldYaw, tilt: heldTilt }, camera: useEye() }, { position: tmpV, target: targetQ, grip: gripQuat })
    }
    const pos = tmpV
    const k = placed ? 1 : Math.min(1, (useHands.work() ? 30 : 16) * dt)
    const px = root.position.x
    const py = root.position.y
    const pz = root.position.z
    root.quaternion.slerp(targetQ, placed ? 1 : Math.min(1, k * 0.9))
    // the middle of the carried object follows the target; the offset uses the current rotation so it does not orbit
    const off2 = tmpV2.copy(heldLocal).multiplyScalar(useHands.work()?.kept ?? 1).applyQuaternion(root.quaternion)
    clampCarriedReach({ x: player.position[0], z: player.position[2] }, pos, moduleBlockers, Math.max(0.04, Math.min(heldSize.x, heldSize.z) / 2)) // (it never goes into a wall, nor through one when let go)
    root.position.set(root.position.x + (pos.x - off2.x - root.position.x) * k, root.position.y + (pos.y - off2.y - root.position.y) * k, root.position.z + (pos.z - off2.z - root.position.z) * k)
    if (dt > 0) {
      heldVel[0] = (root.position.x - px) / dt
      heldVel[1] = (root.position.y - py) / dt
      heldVel[2] = (root.position.z - pz) / dt
    }
    root.updateMatrixWorld(true)
    twistHand = twistTargets(THREE, { root, gripQ: gripQuat, local: heldLocal, size: heldSize, twisting })
  }

  /** How far (m) from the player an item on the table still counts as at hand (a can opener next to the tin). */
  const TOOL_REACH = 1.6
  /** Ids of what the player could open a seal with: the weapons of the loadout and the items within `TOOL_REACH` (catalogue and item ids). */
  const toolsAtHand = (): string[] => {
    const here = player.position
    const near: string[] = [...loadout]
    for (const other of entries.values()) {
      if (other === entries.held || other.arena) continue
      const p = other.so.root.position
      if (Math.hypot(p.x - here[0], p.z - here[2]) <= TOOL_REACH) near.push(other.so.itemId)
    }
    return near
  }
  /** Litres a sealed item lost that nobody ate or drank; once it is open, only what it had lost before (a spill from the open mouth spoils nothing). */
  const sealLoss = (e: Entry): number => {
    if (e.sealLoss !== undefined) return e.sealLoss
    const c = e.containerId ? fluids.container(e.containerId) : undefined
    return c && e.fluidStart !== undefined ? Math.max(0, e.fluidStart - c.liters - (e.fluidUsed ?? 0)) : 0
  }
  /** The seal state of an item: opened, holed through (any part) or leaking (it lost contents while sealed). */
  const sealState = (e: Entry): { opened: boolean; breached: boolean; leaked: boolean } => {
    const breached = world.state(e.so.objectId)?.parts.some((p) => p.holes.some((h) => h.through && !h.vent)) ?? false
    const leaked = e.fluidStart !== undefined && sealLoss(e) > Math.max(0.002, e.fluidStart * 0.02)
    return { opened: !!e.opened, breached, leaked }
  }
  /** Opens a sealed item: the container opens, the model is drawn open and the room says with what. False when it needs a tool that is not at hand. */
  const openSeal = (e: Entry): boolean => {
    const seal = e.item?.seal
    if (!seal || e.opened) return true
    const opener = sealOpener(seal, toolsAtHand())
    if (!opener.ok) {
      // the names of the catalogue's items; the arsenal's names only when the catalogue has none of them
      const listed = (seal.openWith ?? []).map((id) => catalogMap.get(id)?.name).filter((n): n is string => !!n)
      const names = [...new Set(listed.length ? listed : (seal.openWith ?? []).filter((id) => arsenal.weapons.has(id)).map((id) => toolName(id)))]
      const why = t('hud.needs_opener', { name: e.name, tools: names.join(', ') })
      say(why)
      action('sealed', why, { objectId: e.so.objectId, itemId: e.so.itemId, data: { openWith: [...(seal.openWith ?? [])] } })
      return false
    }
    e.sealLoss = sealLoss(e)
    e.opened = true
    if (e.containerId) fluids.open(e.containerId)
    seal.open?.(wrapped.get(e.so.root) ?? e.so.root)
    playSound(openSoundOf(e.item?.sounds, world.materials.get(heaviestMaterial(e.so.objectId) ?? '')), v3(e.so.root.getWorldPosition(tmpV)), 0.7)
    const tool = opener.tool ? (catalogMap.get(opener.tool)?.name ?? (arsenal.weapons.has(opener.tool) ? toolName(opener.tool) : opener.tool)) : undefined
    action('open_seal', tool ? t('act.open_with', { name: e.name, tool }) : t('act.open_by_hand', { name: e.name }), { objectId: e.so.objectId, itemId: e.so.itemId, data: { tool: opener.tool ?? 'hand' } })
    return true
  }

  /** C crouches unless the page moved the crouch to other keys; while it does, an item's second use is on Shift+F instead of C. */
  const crouchOnC = (options.crouch?.keys ?? ['KeyC']).includes('KeyC')

  /** A use in the hand without a liquid (`TestRoomItem.use`): the hand use plays, and at its end the effect is told and a spent item is gone. */
  const useByHand = (e: Entry, use: ModuleItemUse): boolean => {
    const def = handUseDefs.find((d) => d.id === use.clip)
    if (!def || (useItemPlayer && !useItemPlayer.done)) return false
    // a fork eats what the other hand holds: that food's effect and its portion, the fork stays
    const food = use.clip === CUTLERY_CLIP ? foodOf(offHand.piece?.objectId) : null
    if (use.clip === CUTLERY_CLIP && !food) return (say(t('hud.food_in_other_hand')), false)
    // a key goes to the lock of the leaf in reach the eye rests on, and turns in the air without one
    const lock = def.body === 'reach' && keyLeaf() ? (aim(), rayWorld(aimO, aimD, DOOR_REACH)) : null
    let effect: string | undefined
    // the data is the right hand's: the hand that holds the item plays its own version (a left hand, the mirror image)
    const sided = handUseForSide(def, useHands.hand())
    const aimed = lock ? aimHandUse(sided, inEyeFrame(lock.point, v3(useEye().position), player.yaw), useHands.hand()) : sided
    useItemPlayer = createHandItemUse(aimed, e.so.root, (event) => {
      effect = toolEffects.act(event.action, e.so.objectId, e.so.root) ?? effect
      // a garment pulled on is on the body: it leaves the hand's view while the hand comes back to rest
      if (event.action === 'dress') e.so.root.visible = false
    })
    useItemName = def.id
    action('use_item', t('act.use_item', { name: e.name, use: S.text[`use.${def.id}`] ?? def.id }), { objectId: e.so.objectId, itemId: e.so.itemId, data: { use: def.id } })
    handUseEnd = () => {
      const eaten = food?.item?.use ?? use
      const moved = vitals.used(eaten)
      const told = `${t(eaten.consumes ? 'act.used_up' : 'act.used', { name: food?.name ?? e.name, effect: effect ? t(effect) : handUseEffectText(eaten, t) })}${moved ? ` · ${moved}` : ''}`
      say(told)
      action('used_item', told, { objectId: e.so.objectId, itemId: e.so.itemId, data: { use: def.id, consumes: use.consumes, ...(use.effect ? { effect: use.effect.id, ...use.effect } : {}), hunger: vitals.body.state.hunger, thirst: vitals.body.state.thirst, health: vitals.body.state.health } })
      // the thing spent leaves the hand that held it: the food under the fork, or what the other hand ate (Alt+F)
      if (eaten.consumes && (food || useHands.on === 'other')) offHand.release()
      // a piece of clothing put on leaves the hand for the body: the room keeps what the body wears (`worn`)
      if (use.effect?.id === 'wear') wardrobe.putOn({ objectId: e.so.objectId, itemId: e.so.itemId, name: e.name, root: e.so.root, use })
      if (eaten.consumes) removeEntry((food ?? e).so.objectId)
    }
    return true
  }
  /** The entry of a thing that is eaten (its use eats it), or null. */
  const foodOf = (objectId: string | undefined): Entry | null => {
    const entry = objectId ? entryOf(objectId) : undefined
    return entry?.item?.use?.effect?.id === 'consume_nutrition' ? entry : null
  }

  const useItem = (useId: string, from: 'work' | 'other' = 'work'): boolean => {
    if (useItemPlayer && !useItemPlayer.done) return false
    useHands.on = from
    const e = useHands.entry()
    if (e?.item?.use?.clip === useId && (!e.containerId || !itemUseDefs.some((u) => u.id === useId))) return useByHand(e, e.item.use)
    if (!e?.containerId) return false
    const def = itemUseDefs.find((u) => u.id === useId)
    if (!def) return false
    const c = fluids.container(e.containerId)
    if (!c) return false
    if (def.liquids && def.liquids.length > 0 && (!c.liquid || !def.liquids.includes(c.liquid))) return false
    const eating = useId === 'drink' || useId === 'sip' || useId === 'chug' || useId === 'eat'
    if ((useId === 'drink' || useId === 'sip' || useId === 'chug') && !defaultFluidUses(c.liquid).includes(useId)) return false
    const consuming = eating || useId === 'pour' || useId === 'pour_out'
    const seal = e.item?.seal
    if (seal && (consuming || useId === 'open')) {
      const state = sealState(e)
      const spoiled = sealBlock(seal, { ...state, opened: true })
      if (eating && spoiled) {
        say(t(spoiled === 'leaked' ? 'hud.spoiled_leak' : 'hud.spoiled_hole', { name: e.name }))
        action('spoiled', t(spoiled === 'leaked' ? 'hud.spoiled_leak' : 'hud.spoiled_hole', { name: e.name }), { objectId: e.so.objectId, itemId: e.so.itemId, data: { reason: spoiled } })
        return false
      }
      if (!e.opened) {
        const opening = seal.byHand && seal.openUse ? itemUseDefs.find((u) => u.id === seal.openUse) : undefined
        if (opening) {
          // the other hand turns it open first; what was asked for follows once it is open
          useItemPlayer = createItemUse(fluids, e.containerId, handUseForSide(opening, useHands.hand()))
          useItemName = opening.id
          afterOpening = useId === 'open' ? null : useId
          return true
        }
        if (!openSeal(e)) return false
        // a tool opens the tin and that is the whole use; a pull tab opens on the way to the mouth
        if (!seal.byHand || useId === 'open') {
          useItemPlayer = createItemUse(fluids, e.containerId, handUseForSide(itemUseDefs.find((u) => u.id === 'open') ?? def, useHands.hand()))
          useItemName = 'open'
          return true
        }
      } else if (useId === 'open') return false
    }
    if (consuming && c.liters <= 1e-6) {
      say(t('hud.empty_container', { name: e.name }))
      return false
    }
    if (consuming && c.closed) fluids.open(e.containerId)
    useItemPlayer = createItemUse(fluids, e.containerId, handUseForSide(def, useHands.hand()))
    useItemName = def.id
    useSoundIn = 0
    if (eating) useLiters = c.liters
    action('use_item', t('act.use_item', { name: e.name, use: S.text[`use.${def.id}`] ?? def.id }), { objectId: e.so.objectId, itemId: e.so.itemId, data: { use: def.id } })
    return true
  }
  /** Litres in the container when an eat or drink use began: what it took out is counted as eaten, not leaked. */
  let useLiters: number | null = null
  /** Seconds until the next sound of the use in progress. */
  let useSoundIn = 0

  /** The body stoops while a use takes the thing lower than the standing arm reaches (shoes pulled onto the feet). */
  let stoopedByUse = false
  const updateItemUse = (dt: number): void => {
    toolEffects.update(dt)
    const stoops = useItemPlayer !== null && !useItemPlayer.done && handUseStoops(useItemPlayer.def)
    if (stoops !== stoopedByUse) handWork.stoopForUse((stoopedByUse = stoops))
    if (!useItemPlayer) return
    const e = useHands.entry()
    const c = e?.containerId ? fluids.container(e.containerId) : undefined
    const before = c?.liters
    useItemPlayer.update(dt)
    // a use that lasts repeats its sound (a gulp, a bite chewed) while the container gives something
    const useSound = e && useLiters !== null ? useSoundOf(e.item?.sounds, useItemName) : undefined
    if (useSound && e) {
      useSoundIn -= dt
      const now = e.containerId ? fluids.container(e.containerId)?.liters : undefined
      if (useSoundIn <= 0 && before !== undefined && now !== undefined && now < before) {
        playSound(useSound, v3(e.so.root.getWorldPosition(tmpV)), 0.6)
        useSoundIn = USE_SOUND_EVERY
      }
    }
    const seal = e?.item?.seal
    twisting = null
    if (e && seal?.openUse === useItemName && !e.opened) {
      twisting = openingProgress(useItemPlayer.def, useItemPlayer.time)
      seal.turn?.(wrapped.get(e.so.root) ?? e.so.root, { turned: twisting.stroke.turned, lift: twisting.lift })
      if (twisting.lift >= 1 || useItemPlayer.done) {
        openSeal(e)
        twisting = null
      }
    }
    if (e && useLiters !== null && before !== undefined) {
      const after = (e.containerId ? fluids.container(e.containerId)?.liters : undefined) ?? before
      e.fluidUsed = (e.fluidUsed ?? 0) + Math.max(0, before - after)
      if (e.opened && e.fluidStart) e.item?.seal?.contents?.(wrapped.get(e.so.root) ?? e.so.root, after / e.fluidStart)
    }
    if (useItemPlayer.done) {
      if (e && useLiters !== null && useItemName === 'eat') {
        const left = (e.containerId ? fluids.container(e.containerId)?.liters : undefined) ?? 0
        const moved = vitals.ate(e.item?.use, (useLiters - left) / (e.fluidStart ?? useLiters))
        action('ate', `${t(left <= 1e-4 ? 'act.ate_all' : 'act.ate', { name: e.name, grams: Math.round((useLiters - left) * 1000) })}${moved ? ` · ${moved}` : ''}`, { objectId: e.so.objectId, itemId: e.so.itemId, data: { liters: Math.round((useLiters - left) * 1000) / 1000 } })
      }
      useLiters = null
      useItemPlayer = null
      useItemName = ''
      const ended = handUseEnd
      handUseEnd = null
      ended?.()
      const next = afterOpening
      const on = useHands.on
      afterOpening = null
      // the hands go back to the working one's thing, unless the use opened the other hand's for what was asked next
      useHands.on = 'work'
      if (next && e?.opened) useItem(next, on)
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Tap
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const TAP_ID = 'room_tap'
  const TAP_RATE = 0.25
  if (arena.tapSpout) fluids.addTap({ id: TAP_ID, position: arena.tapSpout, liquid: 'water', rate: TAP_RATE, temperature: 16, on: false })
  const isTapOn = (): boolean => fluids.taps().some((x) => x.id === TAP_ID && x.on)
  const toggleTap = (on = !isTapOn()): boolean => {
    fluids.setTap(TAP_ID, on)
    action('tap', t(on ? 'act.tap.on' : 'act.tap.off'))
    return on
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Thrown and falling pieces: damage to what they hit
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const lastImpact = new Map<string, number>()
  /** Landings slower than this (m/s) are not logged (the renderer only treats 3 m/s and up as a hard landing; nothing below 1.5 m/s is ever worth a line). */
  const MIN_LANDING_LOG = 3
  const updateImpacts = (): void => {
    const check = (piece: Piece): void => {
      if (piece.held || piece.sleeping) return
      const v = piece.velocity
      const speed = Math.hypot(v[0], v[1], v[2])
      if (speed < 3.5) return
      if ((lastImpact.get(piece.objectId) ?? -9) > simTime - 0.25) return
      const dir: Vec3 = [v[0] / speed, v[1] / speed, v[2] / speed]
      const box = tmpBox.setFromObject(piece.root)
      const centre = box.getCenter(tmpV)
      const size = box.getSize(tmpV2)
      const reach = Math.max(size.x, size.y, size.z) * 0.5
      const origin: Vec3 = [centre.x + dir[0] * (reach + 0.02), centre.y + dir[1] * (reach + 0.02), centre.z + dir[2] * (reach + 0.02)]
      const r = withoutHeld(() => flyingBodyHit(world, origin, dir, speed * FIXED_DT * 2 + 0.06))
      if (!r || r.object === piece.objectId || r.object === GROUND_ID) return
      // a blade thrown end over end may bite into it instead (`thrown-blades.ts`)
      if (blades.meet(piece.objectId, { object: r.object, part: r.part, point: r.point, normal: r.normal })) return
      const energy = 0.5 * piece.mass * speed * speed
      lastImpact.set(piece.objectId, simTime)
      world.hitPart(r.object, r.part, { type: 'blunt', point: r.point, direction: dir, energy, radius: 0.08, source: 'thrown' })
      if (world.has(piece.objectId)) world.hit(piece.objectId, { type: 'blunt', point: r.point, direction: [-dir[0], -dir[1], -dir[2]], energy: energy * 0.4, radius: 0.08, source: 'thrown' })
      pushPiece(r.object, dir, piece.mass * speed * 0.5, r.point)
      piece.velocity = [-v[0] * 0.25, Math.abs(v[1]) * 0.3 + 0.5, -v[2] * 0.25]
      action('impact', t('act.impact', { name: nameOf(piece.objectId), where: hitWhere(r), energy: num(energy, 0), speed: num(speed, 1) }), {
        objectId: piece.objectId,
        itemId: entryOf(piece.objectId)?.so.itemId,
        data: { energyJ: Math.round(energy), speedMs: Math.round(speed * 10) / 10, target: r.object, targetPart: r.part },
      })
    }
    const strikeGroundWith = (piece: Piece, energy: number): void => {
      const box = tmpBox.setFromObject(piece.root)
      const centre = box.getCenter(tmpV)
      const size = box.getSize(tmpV2)
      if (sceneryTopAt(centre.x, centre.z) > 0 || restingTopAt(centre.x, centre.z) > 0) return
      const result = terrain.strike('blunt', { x: centre.x, z: centre.z, energy, contactRadius: Math.max(size.x, size.z) / 2 })
      if (result.radius > 0) kit.ground.showBlow(result)
    }
    const land = (piece: Piece): void => {
      const vy = piece.velocity[1]
      const prev = prevVy.get(piece.objectId) ?? 0
      prevVy.set(piece.objectId, vy)
      // the renderer applies the landing damage itself (source 'fall'); here we only describe it in the log
      if (piece.held || prev > -MIN_LANDING_LOG || vy < prev + 2 || !world.has(piece.objectId)) return
      const energy = 0.5 * piece.mass * prev * prev
      strikeGroundWith(piece, energy)
      action('landing', t('act.landing', { name: nameOf(piece.objectId), speed: num(-prev, 1), energy: num(energy, energy < 100 ? 1 : 0) }), {
        objectId: piece.objectId,
        itemId: entryOf(piece.objectId)?.so.itemId,
        data: { energyJ: Math.round(energy * 10) / 10, speedMs: Math.round(-prev * 10) / 10 },
      })
    }
    for (const e of entries.values()) if (e.piece) { check(e.piece); land(e.piece) }
    for (const p of loose) { check(p); land(p) }
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Water on the ground: what displaces more than it weighs floats, the rest goes to the bed
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const inWater = new Set<string>()
  const floatPiece = (piece: Piece, dt: number): void => {
    if (piece.held || piece.sleeping) return
    const box = tmpBox.setFromObject(piece.root)
    const centre = box.getCenter(tmpV)
    const here = terrain.waterAt(centre.x, centre.z)
    if (!here || box.min.y >= here.level) {
      inWater.delete(piece.objectId)
      return
    }
    const size = box.getSize(tmpV2)
    const volume = displacedVolume(specs.get(piece.objectId), world.state(piece.objectId), piece.halfExtents[0] * piece.halfExtents[1] * piece.halfExtents[2] * 8)
    if (!inWater.has(piece.objectId)) {
      inWater.add(piece.objectId)
      const speed = -piece.velocity[1]
      if (speed > WATER_ENTRY_SPEED) {
        renderer.emit('foam', [centre.x, here.level + 0.05, centre.z], [0, 1, 0], Math.min(GROUND_BURST_MAX, Math.ceil(piece.mass)), speed * 0.5)
        terrain.ripple(centre.x, centre.z, Math.max(size.x, size.z))
      }
    }
    const lift = waterLift({ mass: piece.mass, volume, submerged: (here.level - box.min.y) / Math.max(1e-3, size.y) })
    // the crest of a blast's wave carries what floats with it
    const wave = lift.floats ? water.waveAt(centre.x, centre.z) : null
    const isRocked = wave !== null && Math.hypot(wave.push[0], wave.push[1]) > WAVE_WAKE
    // a floater already at its line stays asleep; one held under by what lay on it, or that fell in, wakes
    if (piece.sleeping && !isRocked && !(lift.floats && lift.acceleration > 9.81 * 1.1)) return
    piece.sleeping = false
    const keep = Math.exp(-lift.drag * dt)
    const carry = isRocked ? Math.min(1, WAVE_GRIP * dt) : 0
    const pushX = wave?.push[0] ?? 0
    const pushZ = wave?.push[1] ?? 0
    piece.velocity = [(piece.velocity[0] + (pushX - piece.velocity[0]) * carry) * keep, (piece.velocity[1] + lift.acceleration * dt) * keep, (piece.velocity[2] + (pushZ - piece.velocity[2]) * carry) * keep]
    piece.angularVelocity = [piece.angularVelocity[0] * keep, piece.angularVelocity[1] * keep, piece.angularVelocity[2] * keep]
  }
  /** A player standing in water is carried by the crest of a blast's wave. */
  const rockPlayer = (dt: number): void => {
    const here = terrain.waterAt(player.position[0], player.position[2])
    if (!here || player.position[1] >= here.level) return
    const wave = water.waveAt(player.position[0], player.position[2])
    if (Math.hypot(wave.push[0], wave.push[1]) <= WAVE_WAKE) return
    player.moveBy(wave.push[0] * dt, wave.push[1] * dt)
  }
  const updateWater = (dt: number): void => {
    for (const e of entries.values()) if (e.piece) floatPiece(e.piece, dt)
    for (const p of loose) floatPiece(p, dt)
  }
  const footprints = createFootprints(terrain)

  // weight standing still: what rests on bare bars bends them, and a slab over a void gives way under what its bars cannot hold
  let loadClock = 0
  const restingLoad = (piece: Piece): TerrainLoad | null => {
    // what is still weighs on the ground under it, through whatever it rests on (a stack, a shelf); what is falling does not yet
    if (piece.held || Math.sqrt(piece.velocity[0] * piece.velocity[0] + piece.velocity[1] * piece.velocity[1] + piece.velocity[2] * piece.velocity[2]) > RESTING_SPEED) return null
    const at = piece.root.position
    return { x: at.x, z: at.z, radius: Math.max(piece.halfExtents[0], piece.halfExtents[2]), newtons: piece.mass * GRAVITY_EARTH }
  }
  const updateLoads = (dt: number): void => {
    loadClock += dt
    if (loadClock < LOAD_EVERY) return
    loadClock = 0
    const loads: TerrainLoad[] = []
    const [px, py, pz] = player.position
    if (py - terrain.heightAt(px, pz) <= RESTING_GAP) loads.push({ x: px, z: pz, radius: PLAYER_FOOTPRINT, newtons: playerMass * GRAVITY_EARTH })
    for (const e of entries.values()) {
      const load = e.piece ? restingLoad(e.piece) : null
      if (load) loads.push(load)
    }
    for (const p of loose) {
      const load = restingLoad(p)
      if (load) loads.push(load)
    }
    if (loads.length > 0 && terrain.bear(loads)) action('ground_gave_way', t('act.ground_gave_way'))
  }
  const prevVy = new Map<string, number>()
  const tmpBox = new THREE.Box3()

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Keys
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const onKey = (code: string, down: boolean, e: KeyboardEvent): void => {
    if (down && (seating.takesKey(code, e) || actionMenu.handleKey(code, { repeat: e.repeat, ctrl: e.ctrlKey || e.metaKey }))) return
    if (!e.ctrlKey && !e.metaKey && seatKey.handleKey(code, down, e.repeat)) return
    if (!down) {
      if (code === 'KeyZ') tiltKey = 0
      if (code === 'KeyG') throwCharged()
      return
    }
    if (bagEnabled && !e.ctrlKey && !e.metaKey && bag.handleKey(code, { shift: e.shiftKey, repeat: e.repeat })) return
    const digit = /^Digit(\d)$/.exec(code)
    if (digit && !e.ctrlKey && !e.metaKey) {
      const n = (Number(digit[1]) + 9) % 10
      const page = Math.floor(toolIndex / 10)
      const idx = page * 10 + n
      if (idx < loadout.length) setTool(loadout[idx], true)
      return
    }
    if (toolMenuKeys.includes(code) && !e.ctrlKey && !e.metaKey && !e.repeat) {
      toggleToolMenu()
      return
    }
    // the kick has a key of its own (K by default); a weapon module that takes the same key first (the laser of a firearm) wins while that weapon is in hand
    if (kickKeys.includes(code) && !e.ctrlKey && !e.metaKey) {
      kick()
      return
    }
    if (hammerKeys.includes(code) && !e.ctrlKey && !e.metaKey && !e.repeat) {
      toggleHammer()
      return
    }
    if (stowKeys.includes(code) && !e.ctrlKey && !e.metaKey && !e.repeat) {
      toggleStow()
      return
    }
    switch (code) {
      case 'KeyE':
        if (e.repeat) break
        // E again lets go of the piece pushed; E does what the aim allows (what it lands on inside an open piece first), or what the body stands in allows (a held bottle of shampoo under the shower), else takes or lets go
        if (pushByKey) {
          pushByKey = false
          push.end()
        } else if (!(aim(), arrows.takeAimed([aimO[0], aimO[1], aimO[2]], [aimD[0], aimD[1], aimD[2]], GRAB_REACH)) && !aimedActions.pressE(Boolean(heldPiece))) grab()
        break
      case 'KeyG':
        if (!e.repeat) charge.begin('throw', simTime)
        break
      case 'KeyR':
        if (heldPiece) heldYaw += Math.PI / 8
        else {
          reloadHands()
          say(t('hud.reloading'))
        }
        break
      case 'KeyQ':
        cycleToolMode()
        break
      case 'KeyX':
        clearToolFault()
        break
      case 'KeyB':
        toggleSafety()
        break
      case 'KeyZ':
        tiltKey = 1
        break
      case 'KeyF': {
        // Alt+F uses the thing in the other hand (Alt+Shift+F its second use); Shift+F is the second use while C crouches
        const use = e.altKey ? useHands.otherUses()[e.shiftKey ? 1 : 0] : entries.held?.uses[e.shiftKey && crouchOnC ? 1 : 0]
        if (e.altKey) e.preventDefault()
        if (use) useItem(use, e.altKey ? 'other' : 'work')
        break
      }
      case 'KeyC':
        if (entries.held?.uses[1] && !crouchOnC) useItem(entries.held.uses[1])
        break
      case 'KeyV':
        if (entries.held?.uses[2]) useItem(entries.held.uses[2])
        else if (avatar && !e.shiftKey) nextView()
        else kick()
        break
      case 'KeyT':
        toggleTap()
        break
      case 'KeyY':
        explosives.detonateCharges()
        break
      case 'KeyN':
        setStrikeCombo(!comboOn)
        break
      case 'KeyM':
        if (!e.repeat) say(t(player.toggleFly() ? 'hud.fly_on' : 'hud.fly_off'))
        break
      case 'KeyH': {
        const w = (entries.held ?? entryOf(inspectTarget()?.object ?? ''))?.item?.weapon
        if (w) equip(w)
        // H with no weapon item at hand: the weapon on the body back to the hands, letting go of what they hold
        else if (heldHands.away.length === 0) say(t('act.hands_nothing_to_draw'))
        else {
          if (heldPiece) releaseHeld()
          heldHands.drawBack()
        }
        break
      }
      case 'BracketRight':
        toolIndex = Math.min(loadout.length - 1, (Math.floor(toolIndex / 10) + 1) * 10)
        setTool(loadout[toolIndex])
        break
      case 'BracketLeft':
        toolIndex = Math.max(0, (Math.floor(toolIndex / 10) - 1) * 10)
        setTool(loadout[toolIndex])
        break
      case 'Tab':
        ui?.togglePanels()
        break
      default:
        break
    }
  }

  const equip = (weaponId: string): void => {
    if (!arsenal.weapons.has(weaponId)) return
    if (!loadout.includes(weaponId)) loadout.push(weaponId)
    setTool(weaponId)
  }
  /**
   * The weapon picker: a click puts the weapon in hand (one weapon); a Shift+click (`second`) puts one in the left hand too (two of it, or, with one in each hand already, this one in
   * the left). A weapon that does not go one in each hand (`rules.dualWield`) is equipped alone, and the HUD says why.
   */
  const pickTool = (weaponId: string, pick: { readonly second: boolean } = { second: false }): void => {
    if (!arsenal.weapons.has(weaponId)) return
    if (!pick.second) {
      equip(weaponId)
      return
    }
    if (!canDualWield(arsenal, weaponId)) {
      equip(weaponId)
      say(t('hud.no_dual', { weapon: toolName(weaponId) }))
      return
    }
    if (!offTool || !canDualWield(arsenal, toolId)) equip(weaponId)
    setOffTool(weaponId)
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Inspector
  // ---------------------------------------------------------------------------------------------------------------------------------------
  // one aim ray per HUD refresh: the inspect line and the animation panel both read what the eye rests on, and a ray that crosses a vehicle
  // tests its drawn triangles (`surfaceRay`); `undefined` outside a refresh
  let hudAimHit: RayHit | null | undefined
  const inspectTarget = (): RayHit | null => {
    if (hudAimHit !== undefined) return hudAimHit
    aim()
    return rayWorld(aimO, aimD, 14)
  }

  /** What E does to the leaf in reach the eye rests on (open, close, locked). */
  const leafNote = (distance: number): string | undefined => {
    if (distance > DOOR_REACH) return undefined
    const leaf = doors.aimed()
    if (!leaf) return undefined
    return t(leaf.locked ? 'hud.door_hint_locked' : leaf.open ? 'hud.door_hint_close' : 'hud.door_hint_open')
  }

  const diggableKey = (dig: { readonly closes?: boolean } | undefined): string => (!dig ? 'ground.diggable.no' : dig.closes ? 'ground.diggable.closes' : 'ground.diggable.yes')
  /** The floor under the aim: the profile and the layer there, read from the terrain at the point the ray reached (the floor of a crater, not the flat top). */
  const groundInspect = (r: RayHit): InspectInfo => {
    const onFloor = terrain.raycast(aimO, aimD, r.distance + 3)
    const [x, , z] = onFloor?.point ?? r.point
    const column = terrain.columnAt(x, z)
    const materialName = S.text[`material.${column.material}`] ?? dStrings.materialNames[column.material] ?? column.material
    return {
      object: t('ground.name'),
      objectId: GROUND_ID,
      part: column.profile,
      material: materialName,
      // whether a shovel goes in here: the ground's own data (game-terrain's `dig`), mud lifting and closing behind the blade
      status: t(diggableKey(terrain.material(column.material).dig)),
      hp: 0,
      maxHp: 0,
      temperature: 0,
      burning: false,
      char: column.scorch,
      melt: 0,
      dents: 0,
      holes: 0,
      cracks: 0,
      mass: 0,
      joints: [],
      distance: onFloor?.distance ?? r.distance,
      ground: { surface: terrainProfileName(column.profile, locale), material: materialName, dug: column.depth, remaining: column.remaining, scorch: column.scorch },
    }
  }

  const inspectInfo = (): InspectInfo | null => {
    const r = inspectTarget()
    if (!r) return null
    if (r.object === GROUND_ID) return groundInspect(r)
    const state = world.state(r.object)
    const part = world.part(r.object, r.part)
    if (!state || !part) return null
    const e = entryOf(r.object)
    const info = partInspectOf({ state, part, partId: r.part, strings: dStrings, materialName: (material) => S.text[`material.${material}`] })
    return { ...info, object: nameOf(r.object), objectId: r.object, note: leafNote(r.distance) ?? e?.item?.note, thumbnail: e?.item?.thumbnail, thumbnailCredit: e?.item?.thumbnailCredit, distance: r.distance }
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------------------------------------------------------------------
  let fastForward = false
  let hudAcc = 1
  let metricsAcc = 0
  // when the room runs its own loop it feeds the counters the unclamped real delta; otherwise update(dt) is the only source
  let ownsLoop = false
  let moduleFrameCount = 0
  // the module being attached: its frame callbacks carry its id, so a frame's time can be read per module
  let attachingModule: string | undefined
  // the modules' frame callbacks by system id: the performance probe (tools/gpu/room-explosion.mjs) times them in place
  const moduleFrames = new Map<string, { update: (dt: number) => void }>()
  // the room's frame: 0.05 s is the clamp the loop always had, and 8 ms is the biggest budget of the loose queues of today
  // a system that throws: the display loop logs each id once and keeps going; a headless frame (room.update, a scenario step) holds the errors and throws them after the frame, as the loose loops did
  const headlessErrors = new Map<string, unknown>()
  const loggedErrors = new Set<string>()
  let headlessDepth = 0
  const reportFrameError = (error: unknown, system: { id: string; phase: string }): void => {
    if (headlessDepth > 0) {
      if (!headlessErrors.has(system.id)) headlessErrors.set(system.id, error)
      return
    }
    if (loggedErrors.has(system.id)) return
    loggedErrors.add(system.id)
    console.error(`test-room: ${system.id} (${system.phase}) threw`, error)
  }
  const runHeadless = (run: () => void): void => {
    headlessDepth++
    try {
      run()
    } catch (error) {
      headlessErrors.clear()
      throw error
    } finally {
      headlessDepth--
    }
    if (headlessDepth > 0 || headlessErrors.size === 0) return
    const errors = [...headlessErrors.values()]
    headlessErrors.clear()
    throw errors.length === 1 ? errors[0] : new AggregateError(errors, `${errors.length} systems threw in one frame`)
  }
  const roomMetricIds: readonly RoomMetricId[] = options.metrics === false ? [] : options.metrics ?? ROOM_METRICS
  const roomMetrics = createRoomMetrics({ gl, destruction: renderer, fluids: fluidView, effects: vfx.world, ids: roomMetricIds, blast: blastSettings.last })
  const perfChannel = createPerfChannel({ log, t, scheduler, canvas: dom, heap: preciseHeapReader(), ...(options.perfWork ? { work: { world, THREE, ...(kit.physics.services ? { physics: kit.physics.services.world } : {}) } } : {}), gpu: typeof gl.getContext === 'function' ? gpuInfoOf(gl.getContext()) : undefined, programs: () => (gl as { info?: { programs?: readonly unknown[] | null } }).info?.programs?.length ?? 0, counts: () => perfCountsOf({ destruction: renderer, fluids: fluidView, effects: vfx.world, gl, ...(kit.physics.services ? { physics: kit.physics.services.world } : {}) }) })
  const gpuSwitch = createRoomGpuSwitch({ t, choice: gpuChoice, gpu: typeof gl.getContext === 'function' ? gpuInfoOf(gl.getContext()) : undefined, machine: perfChannel.machineGpus })
  // CLAUDE.md, "Memória": after each clear the GPU counts come back to the scenery; when they keep growing clear after clear the room says so on screen
  const MEMORY_CLEARS = 4
  const memoryWatch = createMemoryWatch({
    clears: MEMORY_CLEARS,
    read: () => {
      const memory = (gl as { info?: { memory?: { geometries: number; textures: number } } }).info?.memory
      const heap = heapMB()
      return memory ? { geometries: memory.geometries, textures: memory.textures, ...(heap === undefined ? {} : { heapMB: heap }) } : undefined
    },
  })
  clearListeners.add(() => {
    const verdict = memoryWatch.cleared(activeBench ?? undefined)
    if (!verdict) return
    if (!verdict.leaking) {
      ui?.alert(null)
      return
    }
    const text = t('memory.leak', { geometries: verdict.grew.geometries, textures: verdict.grew.textures, clears: MEMORY_CLEARS })
    log.add({ channel: 'event', type: 'memory_leak', text, data: { ...verdict.after, grew: verdict.grew } })
    ui?.alert(`⚠ ${text}`)
  })
  let qualityName: 'low' | 'medium' | 'high' = quality

  const syncContainers = (sdt: number): void => {
    vessels.held.sync(sdt)
    const drinkingHeld = useItemPlayer !== null && (useItemName === 'drink' || useItemName === 'sip' || useItemName === 'chug')
    for (const e of entries.values()) {
      if (!e.containerId) continue
      const host = hostOf(e)
      host.root.updateMatrixWorld(true)
      const q = host.root.getWorldQuaternion(tmpQ)
      const p = tmpV.set(e.fluidOffset[0], e.fluidOffset[1], e.fluidOffset[2]).applyMatrix4(host.root.matrixWorld)
      const vel: Vec3 | undefined = sdt > 0 ? [(p.x - e.last[0]) / sdt, (p.y - e.last[1]) / sdt, (p.z - e.last[2]) / sdt] : undefined
      e.last = [p.x, p.y, p.z]
      // while the player's mouth covers the opening to drink, keep the fluid simulation upright so the drink does not spill onto the floor
      const rot: Quat = drinkingHeld && e === entries.held ? [0, 0, 0, 1] : [q.x, q.y, q.z, q.w]
      fluids.setTransform(e.containerId, [p.x, p.y, p.z], rot, vel)
    }
  }

  /** A container that lost liquid (drunk, poured or leaked) weighs less: the piece's physics mass drops by the litres gone at the liquid's density. */
  const syncPieceMass = (e: Entry, c: { liters: number; liquid: string | null }): void => {
    // the liquid may sit in a piece that split off the entry: that piece is the one that gets lighter
    const hostId = hostOf(e).objectId
    if (!renderer.piece(hostId)) return
    // the first look at a container is when it was full: what it had at the start
    e.fluidMassStart ??= e.fluidStart ?? c.liters
    const kgPerLiter = (LIQUIDS.find((liquid) => liquid.id === c.liquid)?.density ?? WATER_DENSITY_KG_M3) / LITERS_PER_CUBIC_METRE
    // signed: a container filled past what it started with weighs more
    const lostKg = (e.fluidMassStart - c.liters) * kgPerLiter
    if (Math.abs(lostKg - (e.fluidMassLost ?? 0)) < MASS_SYNC_KG) return
    e.fluidMassLost = lostKg
    renderer.setPieceMass(hostId, pieceMassOf(hostId) - lostKg)
  }
  const syncLiters = (): void => {
    for (const e of entries.values()) {
      if (!e.containerId || vessels.shatterIfBroken(e, hostOf(e).objectId)) continue
      const c = fluids.container(e.containerId)
      if (!c) continue
      if (e.fluidPart) {
        const host = hostOf(e)
        const part = world.part(host.objectId, e.fluidPart)
        if (part && part.liters !== undefined && Math.abs(part.liters - c.liters) > 1e-4) world.setLiters(host.objectId, e.fluidPart, c.liters)
      }
      // after the world has the litres: the inertia of a round piece is fitted from what is left in it
      syncPieceMass(e, c)
    }
  }

  let walkPlan: { x: number; z: number; remaining: number } | null = null
  // inside `room.simulate` (fixedSimulate, once per tick: `dt` is one tick of simulated seconds), before the world's own step (`world.update` repeated by the
  // fast-forward with fire only in the first, the fluids, the physics, the destruction renderer, the ground's fire, the water): the player's action
  kit.frame.beforeWorld((dt) => {
    simTime += dt
    walkPlan = stepWalkPlan({ plan: walkPlan, dt, player, camera })
    stepStrikes(dt)
    // the punch kept while the last one played goes in that one's window; down, seated or on a ladder the body throws nothing and the kept press is let go, and with
    // something else in the hands by then too
    if (player.knocked || moduleKnock || seating.seat || climbing.step) {
      if (strikeChain.kept > 0) strikeChain.clear()
    } else if (strikeChain.due(simTime)) {
      if (!heldPiece && !push.active && (tool.def.category === 'hand' || chainsBlows(toolId))) {
        throwingKept = true
        const status = useTool(dt, false)
        throwingKept = false
        // the tool's own pace (a fist's rate) refused it this frame: kept for the next
        if (status === 'cooldown') strikeChain.putBack()
      } else strikeChain.clear()
    }
    updateAnimations(dt)
    updateItemUse(dt)
    vitals.update(dt, player.running)
    explosives.update(dt)
    arrows.update(dt)
    syncContainers(dt)
  })
  kit.rules.use({
    fire: (dt) => updateFires(dt),
    beforePhysics: () => {
      syncLiters()
      simulationStamp++
    },
  })
  // the same entry, after the world's step: what reads the room's own objects
  kit.frame.afterWorld((dt) => {
    updateImpacts()
    // a piece that moves can tip over with no break: what stood on its shelves falls out once it is turned past the tilt a shelf holds
    for (const e of entries.values()) if (e.piece && !e.piece.sleeping) contentsRelease(e.so.objectId)
    updateWater(dt)
    rockPlayer(dt)
    updateLoads(dt)
    topStains.update()
    partLeaks.update()
    flush()
  })

  // lateSimulate, around the host's frame (sun, sound, terrain, effects, water, fluids, film, listener): what only draws or follows the frame
  kit.frame.on('afterSound', () => {
    for (const e of entries.values()) e.follower?.update?.()
  })
  kit.frame.on('afterWaterView', () => {
    if (player.position[1] <= terrain.footAt(player.position[0], player.position[2]) + 0.15) footprints.update(player.position[0], player.position[2])
  })
  kit.frame.on('afterFilm', (dt) => {
    for (const [id, s] of tools) {
      s.update(dt)
      flushEvents(id, s)
    }
    if (offTool && offToolId) {
      offTool.update(dt)
      flushEvents(offToolId, offTool, undefined, 'L')
      dualReload.step(dt)
    }
  })
  // lateSimulate, after the modules' frame callbacks; the host presents the effects in between
  kit.frame.on('beforePresent', (dt) => {
    tracers.update(dt, () => muzzleSource?.() ?? null)
  })
  kit.frame.on('afterPresent', () => flush())

  // input: real time, what the player does (the world is paused or slowed without touching it)
  const updateInput = (dt: number, isPaused: boolean): void => {
    if (!ownsLoop) roomMetrics.frame(dt)
    frameStamp++
    seating.update(dt)
    if (!seating.seat) climbing.update(dt)
    seatKey.update()
    player.update(dt, isPaused ? 0 : dt)
    charge.step(isPaused ? 0 : dt, tool.def.bowDraw)
    push.step(isPaused ? 0 : dt)
    shoves.step(isPaused ? 0 : dt)
    doors.step(isPaused ? 0 : dt)
    gestureHands.step(isPaused ? 0 : dt)
    roomControls.update(isPaused ? 0 : dt)
    if (!isPaused) kickLight(dt)
    if (!isPaused) pushByPlayer(dt)
    else player.takeWish()
    stepAvatar(isPaused ? 0 : dt)
    blowSounds.step()
    stepFeet(isPaused ? 0 : dt)
    const baseTilt = restTilt()
    if (tiltKey || heldTilt !== baseTilt) {
      heldTilt = tiltKey
        ? Math.min(2.4, heldTilt + 2.2 * dt)
        : Math.max(baseTilt, heldTilt - 3 * dt)
    }
    // a click that was pressed and let go between two frames still counts (useFirst stays until a frame reads it)
    if ((useHeld || useFirst) && !isPaused && !push.active) {
      if (tool.def.category === 'hand') {
        if (useFirst) handUse()
      } else if (useHeld) useTool(dt, !useFirst)
      useFirst = false
    }
    // the right button with a tool in each hand: the left hand's trigger
    if ((offHeld || offFirst) && offTool && !isPaused && !push.active) {
      useTool(dt, !offFirst, 'L')
      offFirst = false
    }
    if (!isPaused) followHeld(dt)
  }

  // present: what the player reads (HUD, progress, log, bench metrics), by real time
  const updatePresent = (dt: number): void => {
    reachAvatar()
    updateFirstPersonArms(dt)
    if (progress && simTime - progress.at > 0.25) progress = null
    // the log first: it scrolls before anything of this frame touches the DOM, so reading its height lays nothing out
    ui?.flushLog()
    hudAcc += dt
    if (hudAcc >= 0.1 && ui) {
      hudAcc = 0
      ui.hud(hudState())
    }
    metricsAcc += dt
    if (metricsAcc >= METRICS_INTERVAL_S && ui) {
      metricsAcc = 0
      if (ui.benchVisible) ui.metrics(metricRows())
    }
  }

  const hudState = (): HudState => {
    hudAimHit = inspectTarget()
    try {
      return readHudState()
    } finally {
      hudAimHit = undefined
    }
  }
  const readHudState = (): HudState => {
    const page = Math.floor(toolIndex / 10)
    const slots = loadout.slice(page * 10, page * 10 + 10).map((id) => ({ name: arsenal.name(id), thumbnail: thumbnailOfTool(id) }))
    const left = offTool ? ammoText(offTool, num) : ''
    const ammo = `${ammoText(tool, num)}${left ? ` | ${t('hud.left')} ${left}` : ''}`
    const otherName = offHand.piece ? nameOf(offHand.piece.objectId) : ''
    return {
      toolName: offToolId ? `${toolName()} + ${toolName(offToolId)}` : toolName(),
      toolId,
      ammo,
      slots,
      slot: loadout[toolIndex] === toolId ? toolIndex - page * 10 : -1,
      page: page + 1,
      pages: Math.max(1, Math.ceil(loadout.length / 10)),
      status: simTime - statusAt < 2 ? statusLine : '',
      progress: progress ? { label: progress.label, value: progress.value } : null,
      held: entries.held || heldPiece || offHand.piece ? { name: [heldPiece ? heldName : '', otherName].filter(Boolean).join(' + '), uses: handsHudUses({ work: entries.held?.uses ?? [], other: useHands.otherUses(), otherName, crouchOnC, label: (u) => S.text[`use.${u}`] ?? u }), weapon: entries.held?.item?.weapon ? arsenal.name(entries.held.item.weapon) : undefined, using: useItemName } : null,
      inspect: inspectInfo(),
      animations: animationsOf(),
      locked: player.locked,
      timeScale: scheduler.timeScale,
      fast: fastForward,
      tap: isTapOn(),
      combo: combo ? comboOn : null,
      blast: { shelter: blastSettings.isOn('shelter'), fragmentHits: blastSettings.isOn('fragmentHits'), confinement: blastSettings.isOn('confinement') },
      quality: qualityName,
      camera: avatar ? (frontView.on ? 'front' : cameraMode) : null,
      objects: [...entries.values()].filter((e) => !e.arena).length,
      vitals: vitals.view(),
    }
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Item animations (clips of AnimationClipSpec)
  // ---------------------------------------------------------------------------------------------------------------------------------------
  interface Playing {
    entry: Entry
    clip: AnimationClipSpec
    t: number
    fired: number
    targets: Map<string, THREE_NS.Object3D>
  }
  const playing: Playing[] = []
  const restPose = new WeakMap<THREE_NS.Object3D, { p: Vec3; r: Vec3 }>()
  const ZERO: Vec3 = [0, 0, 0]
  const animTarget = (): Entry | undefined => {
    if (entries.held) return entries.held
    const r = inspectTarget()
    return r ? entryOf(r.object) : undefined
  }
  // the clip's turn mixed as a quaternion (`sampleClip`): mixing Euler angles one by one tips a door that opens past 90 degrees out of its plane
  const poseAt = (clip: AnimationClipSpec, id: string | null, time: number): ClipSample => sampleClip(clip, id === null ? undefined : id, time)
  const restTurn = new THREE.Quaternion()
  const restEuler = new THREE.Euler()
  /** A part at rest, then the clip's move: position added in the parent's frame, the turn on top of the rest rotation (about the part's own axes). */
  const placePart = (obj: THREE_NS.Object3D, rest: { p: Vec3; r: Vec3 }, pose: ClipSample): void => {
    obj.position.set(rest.p[0] + pose.position[0], rest.p[1] + pose.position[1], rest.p[2] + pose.position[2])
    restTurn.setFromEuler(restEuler.set(rest.r[0], rest.r[1], rest.r[2]))
    obj.quaternion.set(pose.quaternion[0], pose.quaternion[1], pose.quaternion[2], pose.quaternion[3]).premultiply(restTurn)
  }
  const applyClip = (pl: Playing): void => {
    for (const [id, obj] of pl.targets) {
      const rest = restPose.get(obj)
      if (!rest) continue
      const pose = poseAt(pl.clip, id === '' ? null : id, pl.t)
      placePart(obj, rest, pose)
      // animations are visual only: move the part's collision/raycast shape to the same pose
      if (id !== '') followPart(pl.entry, id, obj, rest)
    }
  }
  const fpRest = new THREE.Matrix4()
  const fpNow = new THREE.Matrix4()
  const fpRoot = new THREE.Matrix4()
  const fpPart = new THREE.Matrix4()
  const fpPos = new THREE.Vector3()
  const fpQuat = new THREE.Quaternion()
  const fpScale = new THREE.Vector3()
  const fpEuler = new THREE.Euler()
  /**
   * Moves a part's collision shape the way its drawn group moved from rest: a door group turns on its hinge (its origin), so the shape goes round the hinge with it and does
   * not spin on its own centre into the body next to it.
   */
  const followPart = (e: Entry, id: string, obj: THREE_NS.Object3D, rest: { p: Vec3; r: Vec3 }): void => {
    // what the object collides as follows the part (a door swung open no longer stops a body where it stood closed)
    renderer.markPartsMoved(e.so.objectId)
    bodyBoxes.delete(e.so.objectId)
    const ps = specs.get(e.so.objectId)?.parts.find((p) => p.id === id)
    if (!ps || !obj.parent || !world.part(e.so.objectId, id)) return
    const root = e.so.root
    root.updateMatrixWorld(true)
    fpRoot.copy(root.matrixWorld).invert()
    fpNow.multiplyMatrices(fpRoot, obj.matrixWorld)
    fpEuler.set(rest.r[0], rest.r[1], rest.r[2])
    fpRest.compose(fpPos.set(rest.p[0], rest.p[1], rest.p[2]), fpQuat.setFromEuler(fpEuler), obj.scale)
    fpRest.premultiply(obj.parent.matrixWorld).premultiply(fpRoot)
    // the move of the group since rest, in the item's frame, carried onto the spec's pose of the part
    fpNow.multiply(fpRest.invert())
    const r0 = ps.rotation ?? ZERO
    fpPart.compose(fpPos.set(ps.position[0], ps.position[1], ps.position[2]), fpQuat.setFromEuler(fpEuler.set(r0[0], r0[1], r0[2])), fpScale.set(1, 1, 1))
    fpPart.premultiply(fpNow).decompose(fpPos, fpQuat, fpScale)
    fpEuler.setFromQuaternion(fpQuat)
    world.setPartPose(e.so.objectId, id, [fpPos.x, fpPos.y, fpPos.z], [fpEuler.x, fpEuler.y, fpEuler.z])
  }
  const updateAnimations = (dt: number): void => {
    for (let i = playing.length - 1; i >= 0; i--) {
      const pl = playing[i]
      pl.t = Math.min(pl.clip.duration, pl.t + dt)
      applyClip(pl)
      const evs = pl.clip.events ?? []
      while (pl.fired < evs.length && evs[pl.fired].t <= pl.t) {
        const ev = evs[pl.fired++]
        action('animation_event', t('act.anim_event', { name: pl.entry.name, clip: pl.clip.id, type: ev.type }), { objectId: pl.entry.so.objectId, itemId: pl.entry.so.itemId, data: { clip: pl.clip.id, type: ev.type, at: ev.t, ...(ev.data ?? {}) } })
        const key = ev.type === 'sound' ? ev.data?.key : undefined
        if (typeof key === 'string') playSound(key, v3(pl.entry.so.root.getWorldPosition(tmpV)), 1)
      }
      if (pl.t >= pl.clip.duration) {
        playing.splice(i, 1)
        action('animation_end', t('act.anim_end', { name: pl.entry.name, clip: pl.clip.id }), { objectId: pl.entry.so.objectId, itemId: pl.entry.so.itemId, data: { clip: pl.clip.id } })
      }
    }
  }
  const animationsOf = (): AnimationInfo | null => {
    const e = animTarget()
    if (!e || e.arena) return null
    const clips = (e.item?.animations ?? []).map((c) => ({ id: c.id, duration: c.duration }))
    return { objectId: e.so.objectId, itemId: e.so.itemId, name: e.name, clips, playing: playing.find((p) => p.entry === e)?.clip.id ?? null }
  }
  const playAnimation = (clipId: string, objectId?: string): boolean => {
    const e = objectId ? entries.get(objectId) : animTarget()
    const clip = e?.item?.animations?.find((c) => c.id === clipId)
    if (!e || !clip) return false
    for (let i = playing.length - 1; i >= 0; i--) if (playing[i].entry === e && playing[i].clip.id === clipId) playing.splice(i, 1)
    const targets = new Map<string, THREE_NS.Object3D>()
    const ids = new Set<string>()
    for (const k of clip.keys) for (const id of Object.keys(k.parts ?? {})) ids.add(id)
    const grab = (key: string, obj: THREE_NS.Object3D | undefined): void => {
      if (!obj) return
      if (!restPose.has(obj)) restPose.set(obj, { p: [obj.position.x, obj.position.y, obj.position.z], r: [obj.rotation.x, obj.rotation.y, obj.rotation.z] })
      targets.set(key, obj)
    }
    if (clip.keys.some((k) => k.position || k.rotation)) grab('', e.so.root)
    for (const id of ids) grab(id, e.so.root.getObjectByName(id) ?? undefined)
    const pl: Playing = { entry: e, clip, t: 0, fired: 0, targets }
    playing.push(pl)
    applyClip(pl)
    action('animation', t('act.anim_start', { name: e.name, clip: clip.id, seconds: num(clip.duration, 1) }), { objectId: e.so.objectId, itemId: e.so.itemId, data: { clip: clip.id, duration: clip.duration } })
    return true
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // Scenarios and modules
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const extraScenarios: TestRoomScenario[] = [...(options.scenarios ?? [])]
  /** A module holds the player (`holdPlayer`): the keys are that module's while it lasts. */
  let moduleHeld = false
  const moduleCheck = (ok: boolean, text: string, data: Record<string, unknown>, itemId?: string): void => {
    log.add({ channel: 'check', type: ok ? 'pass' : 'fail', text: `${ok ? '✓' : '✗'} ${text}`, itemId, data: { ok, ...data } })
  }
  // ---------------------------------------------------------------------------------------------------------------------------------------
  // What modules get from the room (game-contracts ModuleHost): the scene, the tool events and the frame
  // ---------------------------------------------------------------------------------------------------------------------------------------
  const modules = new Map<string, TestableModule<ScenarioContext>>()
  const detachers = new Map<string, () => void>()
  const benches = new Map<string, BenchStore>()
  let activeBench: string | null = null
  const lastBench = (): string | null => [...benches.keys()].pop() ?? null
  const benchView = (): BenchView | null => {
    const store = activeBench ? benches.get(activeBench) : undefined
    if (!store) return null
    return { title: modules.get(store.moduleId)?.name ?? store.moduleId, controls: store.controls(), layers: store.layers(), sheet: store.sheet() }
  }
  const METRIC_UNAVAILABLE = 'n/a'
  const metricText = (value: number | string | undefined, digits: number, unit?: string): string =>
    typeof value === 'number' ? `${num(value, digits)}${unit ? ` ${unit}` : ''}` : value ?? METRIC_UNAVAILABLE
  const reportedFailures = new Set<string>()
  // a module's failure is told once (not every metrics tick) in the room log
  const reportOnce = (key: string, text: string): void => {
    if (reportedFailures.has(key)) return
    reportedFailures.add(key)
    host.log(text)
  }
  const failureText = (error: unknown): string => (error instanceof Error ? error.message : String(error))
  const moduleMetrics = (): Record<string, number | string> => {
    const store = activeBench ? benches.get(activeBench) : undefined
    const out: Record<string, number | string> = {}
    for (const metric of store?.metrics ?? []) {
      try {
        out[metric.id] = metric.read()
      } catch (error) {
        out[metric.id] = METRIC_UNAVAILABLE
        reportOnce(`${store?.moduleId}:metric:${metric.id}`, t('mod.metric_failed', { name: modules.get(store?.moduleId ?? '')?.name ?? '', metric: metric.id, error: failureText(error) }))
      }
    }
    return out
  }
  const metricRows = (): { room: MetricRow[]; module: MetricRow[] } => {
    const sampled = roomMetrics.sample()
    const room: MetricRow[] = roomMetricIds.flatMap((id): MetricRow[] => {
      const value = sampled[id]
      return value === undefined ? [] : [{ id, name: t(`metric.${id}`), text: num(value, id === 'frame_ms' ? 1 : 0) }]
    })
    // stays on the counters line until a clear finds the memory back down
    const leak = memoryWatch.last
    if (leak?.leaking) room.push({ id: 'memory_leak', name: '⚠', text: t('memory.leak_short', { geometries: leak.grew.geometries, textures: leak.grew.textures, clears: MEMORY_CLEARS }) })
    room.push(...[perfChannel.gpuRow()].filter((row) => row !== undefined))
    const values = moduleMetrics()
    const declared = (activeBench ? benches.get(activeBench)?.metrics : undefined) ?? []
    const module = declared.map((metric) => {
      const value = values[metric.id]
      const ratio = metric.max && typeof value === 'number' ? value / metric.max : undefined
      return { id: metric.id, name: metric.name, text: metricText(value, metric.digits ?? 0, metric.unit), ...(typeof value === 'number' ? { value } : {}), ...(ratio === undefined ? {} : { ratio }) }
    })
    return { room, module }
  }
  const showBench = (): void => {
    if (!ui) return
    ui.bench(benchView())
    ui.metrics(metricRows())
  }
  const hostListeners = new Set<(event: HostEvent) => void>()
  const environment = options.environment ?? createEnvironmentBus()
  const rainCover = createRainCover()
  const audioSink = audio ? createAudioSink(audio) : undefined
  function emitHost(event: HostEvent): void {
    if (event.type === 'explosion') knockPlayer(event)
    for (const listener of hostListeners) listener(event)
  }
  function flushEvents(id: string, state: WeaponState, recoil?: [number, number], hand: ToolHand = 'R'): void {
    const phase = state.phase
    for (const event of state.drain()) {
      const hostEvent = toHostEvent(id, event, { ...(recoil ? { recoil } : {}), phase })
      if (hostEvent) emitHost(hand === 'L' ? ({ ...hostEvent, hand } as HostEvent) : hostEvent)
    }
  }
  let fullReload: ((weapon: string) => boolean) | null = null
  let beltPace: (() => number) | null = null
  /** Reloads the tool of a hand; answers whether the reload started. */
  function startReload(hand: ToolHand = 'R', request: ReloadRequest = 'auto'): boolean {
    const slot = toolOf(hand)
    if (!slot) return false
    slot.state.beltPace = beltPace?.() ?? 1
    const started = slot.state.reload(request === 'auto' && fullReload?.(slot.id) ? 'full' : request)
    flushEvents(slot.id, slot.state, undefined, hand)
    return started
  }
  /**
   * R: the tool in hand reloads. With one in each hand a hand is needed for the magazine: the left weapon is tucked against the body, the left hand changes the right one's magazine,
   * the left weapon comes back; then the right one is tucked and the right hand changes the left one's (`dualReload`). Neither fires meanwhile.
   */
  function reloadHands(): void {
    if (!offTool) {
      startReload()
      return
    }
    dualReload.start(['R', 'L'])
  }
  /** The hand whose weapon Q and B act on: the one that fired last (the right one with a single tool). */
  const commandHand = (): ToolHand => (offTool ? firedHand : 'R')
  /** X clears a stuck weapon: the one of the hand that fired last when it is stuck, else the other one. */
  function clearToolFault(): void {
    const order: ToolHand[] = offTool ? [firedHand, firedHand === 'R' ? 'L' : 'R'] : ['R']
    for (const hand of order) {
      const slot = toolOf(hand)
      if (!slot?.state.fault || !slot.state.clearFault()) continue
      flushEvents(slot.id, slot.state, undefined, hand)
      say(t('hud.clearing'))
      return
    }
  }
  function toggleSafety(): void {
    const hand = commandHand()
    const slot = toolOf(hand)
    if (!slot) return
    const before = slot.state.safety
    if (slot.state.setSafety(!before) === before) {
      say(t('hud.no_safety'))
      return
    }
    flushEvents(slot.id, slot.state, undefined, hand)
    say(`${t(slot.state.safety ? 'hud.safety_on' : 'hud.safety_off')}${offTool ? ` (${toolName(slot.id)}, ${t(hand === 'L' ? 'hand.left' : 'hand.right')})` : ''}`)
  }
  function toggleHammer(): void {
    const hand = commandHand()
    const slot = toolOf(hand)
    if (!slot) return
    const cocked = slot.state.setHammer(!slot.state.hammerCocked)
    flushEvents(slot.id, slot.state, undefined, hand)
    say(t(cocked ? 'hud.hammer_cocked' : 'hud.hammer_down'))
  }
  /** The stow key: the weapons in the hands go to the body (their move seen); with the hands bare it draws back what is on the body. */
  function toggleStow(): void {
    if (heldPiece || heldHands.stow()) return
    if (heldHands.away.length > 0) heldHands.drawBack()
    else say(t('hud.stow_nothing'))
  }
  function cycleToolMode(): void {
    const hand = commandHand()
    const slot = toolOf(hand)
    if (!slot) return
    // a shovel has no fire modes: its mode is what it does where it is aimed, dig or fill
    if (digsWith(arsenal.weapons.get(slot.id))) {
      shovelMode = shovelMode === 'dig' ? 'fill' : 'dig'
      say(t(`act.dig.mode.${shovelMode}`, { weapon: toolName(slot.id) }))
      return
    }
    // a melee weapon that may be held either way goes to the other number of hands (Q)
    if (canChangeMeleeHands(slot.id)) return say(t('hud.melee_hands', { weapon: toolName(slot.id), hands: slot.state.setHands(slot.state.hands === 2 ? 1 : 2) }))
    slot.state.cycleMode()
    flushEvents(slot.id, slot.state, undefined, hand)
    if (offTool) say(`${toolName(slot.id)} (${t(hand === 'L' ? 'hand.left' : 'hand.right')}): ${slot.state.mode}`)
  }
  function runToolCommand(request: ToolCommand): ToolCommandResult {
    // the room is the bench: every accessory can be fitted here, whatever it needs (a tool, a workbench)
    const work = (done: ReturnType<WeaponState['fit']>): ToolCommandResult => (done.ok ? { ok: true, seconds: done.seconds } : { ok: false, reason: done.reason })
    tool.beltPace = beltPace?.() ?? 1
    switch (request.type) {
      case 'fit':
        return work(tool.fit(request.attachment, { install: 'bench', ...(request.mount ? { mount: request.mount as MountKind } : {}) }))
      case 'remove':
        return work(tool.remove(request.attachment, { install: 'bench' }))
      case 'toggle':
        return tool.toggle(request.attachment) === null ? { ok: false, reason: 'not_fitted' } : { ok: true }
      case 'stock':
        return tool.setStock(request.state) ? { ok: true } : { ok: false, reason: 'busy' }
      case 'underbarrel':
        return tool.useUnderbarrel(request.on) ? { ok: true } : { ok: false, reason: 'busy' }
      case 'stance': {
        const { state } = toolOf(request.hand ?? 'R') ?? {}
        if (!state) return { ok: false, reason: 'no_tool' }
        state.setStance({ ...(request.unsteadyDeg === undefined ? {} : { unsteadyDeg: request.unsteadyDeg }), ...(request.aiming === undefined ? {} : { aiming: request.aiming }), ...(request.supported === undefined ? {} : { supported: request.supported }), ...(request.oneHanded === undefined ? {} : { oneHanded: request.oneHanded }) })
        return { ok: true }
      }
      case 'let_go': {
        const slot = toolOf(request.hand ?? 'R')
        dualReload.cancel()
        if (!slot?.state.letGo()) return { ok: false, reason: 'idle' }
        flushEvents(slot.id, slot.state, undefined, request.hand ?? 'R')
        return { ok: true }
      }
      default:
        return { ok: false, reason: 'unknown' }
    }
  }
  const hostToolOf = (id: string, state: WeaponState): HostTool => hostTool(id, state, charge.kind === (state.def.category === 'bow' ? 'bow' : 'throw') ? charge.share(simTime) : undefined)
  const host: ModuleHost = {
    THREE,
    scene,
    camera,
    locale,
    dominantHand: () => options.dominantHand ?? 'R',
    ...(graphics ? { graphics: graphics.host } : {}),
    ...(audioSink ? { audio: audioSink } : {}),
    bodySounds: blowSounds.host,
    environment,
    rainCover,
    groundAt,
    // the terrain's material where the floor is the top; a table or a counter answers undefined (the module's default)
    surfaceAt: (x, z) => (Math.max(sceneryTopAt(x, z), restingTopAt(x, z)) > terrain.heightAt(x, z) ? undefined : terrain.columnAt(x, z).material),
    setGround: (layout) => groundWorks.lay(layout),
    setLadders: groundWorks.setHostLadders, ...groundHostOf(kit.ground, fluids), holdLiquid: vessels.held.hold, ...physicsHostOf({ physics: { services: kit.physics.services && player.ignoringOwnBody(kit.physics.services) } }, options.workers),
    effects: vfx,
    particleLimit: () => options.debris?.particleLimit ?? DEFAULT_PARTICLE_LIMIT,
    lights,
    pools,
    loading,
    addView: (view) => moduleViews.add(view),
    setViewCamera: (view) => moduleViews.setMain((view as THREE_NS.Camera | null) ?? null),
    holdPlayer: (held) => {
      moduleHeld = held
      player.hold(held)
    },
    playerHeld: () => moduleHeld,
    seating: seating.host,
    ...(options.blastShove ? { blastShove: options.blastShove } : {}),
    blastReach: (point, target, ignore) => world.blastReach(point, target, ignore ? { ignore } : {}),
    tool: () => ({
      ...hostToolOf(toolId, tool),
      ...(dualReload.stowed('R') ? { stowed: true } : {}),
      ...(offTool && offToolId ? { offHand: { ...hostToolOf(offToolId, offTool), ...(dualReload.stowed('L') ? { stowed: true } : {}) } } : {}),
    }),
    command(request) {
      const result = runToolCommand(request)
      flushEvents(toolId, tool)
      return result
    },
    player: () => ({
      position: player.position,
      yaw: player.yaw,
      pitch: player.pitch,
      crouching: crouchForced || player.crouching,
      speed: player.speed,
      running: player.running,
      radius: PLAYER_RADIUS,
      cameraMode, handAway: gestureHands.hand,
    }),
    configureTool(settings) {
      const condition = settings[SETTING_IDS.condition]
      const ammoQuality = settings[SETTING_IDS.ammoQuality]
      if (condition !== undefined) toolSettings.condition = condition
      if (ammoQuality !== undefined) toolSettings.ammoQuality = ammoQuality
      const fuseMetres = settings[SETTING_IDS.fuseLength] === undefined ? undefined : Number(settings[SETTING_IDS.fuseLength])
      if (fuseMetres !== undefined && fuseMetres > 0) fuseLength = fuseMetres
      for (const state of [...tools.values(), ...offTools.values()]) {
        if (condition !== undefined) state.setCondition(condition)
        if (ammoQuality !== undefined) state.setAmmoQuality(ammoQuality)
        if (fuseMetres !== undefined && fuseMetres > 0) state.setFuseLength(fuseMetres)
      }
    },
    on(listener) {
      hostListeners.add(listener)
      return () => hostListeners.delete(listener)
    },
    defer: (queue, queueOptions) => scheduler.budget.register(queue, queueOptions),
    onFrame(update, frameOptions) {
      const id = `module.frame#${moduleFrameCount++}${attachingModule === undefined ? '' : `:${attachingModule}`}`
      const frameEntry = { update }
      moduleFrames.set(id, frameEntry)
      const remove = scheduler.add(
        (ctx) => {
          // called as a plain function, as before: the module's callback never sees the entry as `this`
          const run = frameEntry.update
          run(ctx.dt)
        },
        { phase: frameOptions?.phase ?? 'lateSimulate', order: frameOptions?.order ?? 0, id },
      )
      return () => {
        moduleFrames.delete(id)
        remove()
      }
    },
    holdFrame: (hand) => bodyFrames.holdFrame(hand),
    // the phases a blow of a clip will carry in its `motion` event, before it is asked (a module prepares where the blow lands while the tool is held up)
    strikePhases: (clipId) => avatar?.strikePhases?.(clipId) ?? null,
    // the reach the room makes after the modules (`reachAvatar`), tried with the same view; 'drawn' in first person: the arms of the view (ModuleHost.trialReach), on the body's shoulders at `strike.at`
    trialReach: (targets, who) => (who !== 'body' && cameraMode === 'first' && firstPersonArms?.trial ? firstPersonArms.trial(targets, camera, targets.strike?.at !== undefined ? bodyFrames.triedBody(avatar?.trialReach?.(targets, reachView)) : null) : triedView(avatar?.trialReach?.(targets, reachView) ?? null)),
    aimTarget: () => bodyFrames.aimTarget(),
    bodySlot: (slot) => (isRoomBodySlot(slot) ? bodySlotPose(avatar?.slot?.(slot)) : null),
    reachFor: (reach) => void (avatar ? doors.reachFor(reach) : reach.onGrip?.()),
    // a host without a body leaves the gesture out (ModuleHost.gesture): the module then works the thing at once; with a body, false (and the reason said) when nothing was done
    get gesture() {
      return avatar?.shoulder ? handWork.hostGesture : undefined
    },
    takeInHand: (item) => takeInHand(item),
    setHandTargets: (source, seat, held) => lent.lend(source, seat, held),
    setViewmodelFov: (degrees) => void (viewmodelFov = degrees),
    setCrosshair: (share) => ui?.crosshair(frontView.on ? 0 : share),
    setShoulderAim: (share) => void (shoulderAim = share),
    setFullReload: (asks) => void (fullReload = asks),
    setBeltPace: (asks) => void (beltPace = asks),
    setMuzzleSource(source) {
      muzzleSource = source
      return () => {
        if (muzzleSource === source) muzzleSource = null
      }
    },
    log(text, data, type) {
      action(type ?? 'module_note', text, { data })
    },
    addBlocker: moduleBlocking.add,
    cornerImage(image) {
      cornerImage?.show(image)
    },
    movables: movableEntries,
    shove: (objectId, push) => shoves.shove(objectId, push),
    onClear(listener) {
      clearListeners.add(listener)
      return () => clearListeners.delete(listener)
    },
    onReset(listener) {
      resetListeners.add(listener)
      return () => resetListeners.delete(listener)
    },
    addObject(itemId, place) {
      return addScenery(itemId, place)
    },
  }
  let sendingInitial = false
  const lendBench = (store: BenchStore): ModuleBench => ({
    value: store.value,
    layer: store.layer,
    onChange: store.onChange,
    patch: store.patch,
    sheet: store.setSheet,
    // the initial and restored values only set the module's state: they do not move the player's camera (`ModuleArea.view` is how a module asks for a view when its area opens)
    look: (eye, target) => {
      if (!sendingInitial) room.look(eye, target)
    },
  })
  const checkModuleBench = (mod: TestableModule<ScenarioContext>, fail: (problem: string) => void): BenchStore | null => {
    const store = createBenchStore(mod, locale, (error) => reportOnce(`${mod.id}:listener`, t('mod.listener_failed', { name: mod.name, error: failureText(error) })))
    const { controls, layers, metrics } = store.declared
    if (controls.length + layers.length + metrics.length === 0) return null
    const r = checkBench(store.declared)
    const text = r.ok ? t('mod.bench_ok', { name: mod.name, controls: controls.length, layers: layers.length, metrics: metrics.length }) : t('mod.bench_fail', { name: mod.name, problems: r.problems.join('; ') })
    moduleCheck(r.ok, text, { module: mod.id, check: 'bench', problems: r.problems })
    for (const p of r.problems) fail(`bench: ${p}`)
    return r.ok ? store : null
  }

  // the host warms the destruction, the effects, the liquids, the film and every explosion; the room adds the probes its scenery lends
  for (const object of arena.objects) {
    const probes = object.warmUpProbes
    if (probes) kit.warmup.register(probeOf({ id: `scenery:${object.id}`, adapter: { warmUpProbes: () => probes(THREE) } }))
  }

  // one item's throw-away build and checks per step: `loadModuleAsync` lets the page paint between them (a fleet of vehicles takes seconds)
  function* loadModuleSteps(mod: TestableModule<ScenarioContext>): Generator<string, ModuleReport> {
    const report: ModuleReport = { module: mod.id, items: [], scenarios: [], ok: true, problems: [] }
    const fail = (problem: string): void => {
      report.ok = false
      report.problems.push(problem)
    }
    const added = mod.items(locale)
    for (const [id, thumbnail] of Object.entries(mod.toolThumbnails?.() ?? {})) toolThumbnails.set(id, thumbnail)
    for (const ti of added) {
      yield ti.id
      const item = roomItemOf(ti, mod.group)
      catalogMap.set(item.id, item)
      const at = catalog.findIndex((c) => c.id === item.id)
      if (at >= 0) catalog[at] = item
      else catalog.push(item)
      report.items.push(item.id)
      // contract checks on a throwaway build of the item (never added to the scene)
      let partIds: string[] = []
      const base = { module: mod.id, item: item.id }
      let checked: THREE_NS.Object3D | undefined
      try {
        const root = (checked = buildRoot(item))
        root.updateMatrixWorld(true)
        if (item.impl) {
          const probe = item.impl(root, `${item.id}_check`)
          const r = checkDestructible(probe, { materials: world.materials.keys() })
          partIds = probe.describe().parts.map((p) => p.id)
          moduleCheck(r.ok, r.ok ? t('mod.destructible_ok', { name: item.name, parts: partIds.length }) : t('mod.destructible_fail', { name: item.name, problems: r.problems.join('; ') }), { ...base, check: 'destructible', problems: r.problems }, item.id)
          for (const p of r.problems) fail(`${item.id}: ${p}`)
        }
        if (!item.impl || item.spec) {
          // the spec is resolved after the build (it may be a function of the root, or derived from the meshes)
          const spec = resolveSpec(item, root).spec
          if (!item.impl) partIds = spec.parts.map((p) => p.id)
          const r = checkSpec(spec, { materials: world.materials.keys() })
          moduleCheck(r.ok, r.ok ? t('mod.spec_ok', { name: item.name, parts: spec.parts.length }) : t('mod.spec_fail', { name: item.name, problems: r.problems.join('; ') }), { ...base, check: 'spec', problems: r.problems, warnings: r.warnings }, item.id)
          for (const p of r.problems) fail(`${item.id}: ${p}`)
          for (const w of r.warnings) log.add({ channel: 'check', type: 'warn', text: `⚠ ${t('mod.spec_warn', { name: item.name, warning: w })}`, itemId: item.id, data: { ok: true, ...base, check: 'spec', warning: w } })
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        moduleCheck(false, t('mod.destructible_fail', { name: item.name, problems: msg }), { ...base, check: 'destructible', problems: [msg] }, item.id)
        fail(`${item.id}: ${msg}`)
      }
      if (checked) letGo(checked)
      for (const clip of item.animations ?? []) {
        const r = checkAnimation(clip, partIds)
        moduleCheck(r.ok, r.ok ? t('mod.animation_ok', { name: item.name, clip: clip.id, seconds: num(clip.duration, 1) }) : t('mod.animation_fail', { name: item.name, clip: clip.id, problems: r.problems.join('; ') }), { ...base, check: 'animation', clip: clip.id, problems: r.problems }, item.id)
        for (const p of r.problems) fail(`${item.id}: ${p}`)
      }
    }
    for (const ms of mod.scenarios?.(locale) ?? []) {
      const sc: TestRoomScenario = { id: ms.id, name: ms.name, run: ms.run }
      const at = extraScenarios.findIndex((x) => x.id === sc.id)
      if (at >= 0) extraScenarios[at] = sc
      else extraScenarios.push(sc)
      report.scenarios.push(sc.id)
    }
    action('module', t('act.module_loaded', { name: mod.name, items: report.items.length, scenarios: report.scenarios.length, result: t(report.ok ? 'mod.all_ok' : 'mod.some_failed') }), { data: { module: mod.id, items: report.items, scenarios: report.scenarios, ok: report.ok } })
    const bench = checkModuleBench(mod, fail)
    detachers.get(mod.id)?.()
    detachers.delete(mod.id)
    // a reloaded module keeps its live bench state; the host's state only seeds a module the room has not seen
    const previous = benches.get(mod.id)
    const kept = previous?.encode()
    previous?.dispose()
    benches.delete(mod.id)
    for (const key of [...reportedFailures]) if (key.startsWith(`${mod.id}:`)) reportedFailures.delete(key)
    modules.set(mod.id, mod)
    if (bench) {
      const seed = options.bench?.state?.[mod.id]
      const restored = kept ?? (typeof seed === 'string' ? seed : undefined)
      if (restored !== undefined) bench.restore(restored)
      benches.set(mod.id, bench)
      let reportedState = bench.encode()
      bench.watch(() => {
        const encoded = bench.encode()
        if (encoded !== reportedState) {
          reportedState = encoded
          options.bench?.onChange?.(mod.id, encoded)
        }
        if (activeBench === mod.id) ui?.bench(benchView())
      })
      if (!activeBench || !benches.has(activeBench)) activeBench = mod.id
    } else if (activeBench === mod.id) activeBench = lastBench()
    if (mod.attach) {
      const attach = mod.attach
      attachingModule = mod.id
      try {
        detachers.set(mod.id, attach(bench ? { ...host, bench: lendBench(bench) } : host))
      } finally {
        attachingModule = undefined
      }
    }
    sendingInitial = true
    try {
      bench?.sendInitial()
    } finally {
      sendingInitial = false
    }
    showBench()
    ui?.refresh()
    kit.invalidateWarmUp()
    return report
  }
  const loadModule = (mod: TestableModule<ScenarioContext>): ModuleReport => runSteps(loadModuleSteps(mod))
  // the page paints between the steps: nothing is drawn until the job ends, and what it brought is warmed before the first draw
  const heldDraws = async <TResult>(job: () => Promise<TResult>): Promise<TResult> => {
    const release = kit.holdDraws()
    try {
      return await job()
    } finally {
      release()
    }
  }
  const loadModuleAsync = (mod: TestableModule<ScenarioContext>, between: (itemId: string) => Promise<void>): Promise<ModuleReport> => heldDraws(() => runStepsAsync(loadModuleSteps(mod), between))

  const allScenarios = (): TestRoomScenario[] => [...extraScenarios]
  let scenarioRunning = false

  // a scenario steps the world through the scheduler: input and present know they are scripted (ctx.scripted) and keep to what the step always did
  const step = (seconds: number): void => kit.frame.runAt(seconds > 6 ? 1 / 30 : FIXED_DT, (dt) => runHeadless(() => scheduler.advance(seconds, { dt })))

  const runScenarios = async (list?: TestRoomScenario[]): Promise<ScenarioReport> => {
    const all = list ?? allScenarios()
    const report: ScenarioReport = { passed: 0, failed: 0, results: [] }
    scenarioRunning = true
    const wasPaused = scheduler.paused
    scheduler.resume()
    try {
      for (const sc of all) {
        hardReset()
        player.look(arena.playerStart, [0, 1.5, arena.wallZ])
        useHeld = false
        const checks: Array<{ label: string; ok: boolean }> = []
        log.add({ channel: 'check', type: 'scenario', text: t('sc.start', { name: sc.name }), data: { id: sc.id } })
        const ctx: ScenarioContext = {
          room,
          step,
          expect(condition, label, data) {
            checks.push({ label, ok: !!condition })
            log.add({ channel: 'check', type: condition ? 'pass' : 'fail', text: `${condition ? '✓' : '✗'} ${label}`, data: { scenario: sc.id, ok: !!condition, ...(data ?? {}) } })
          },
        }
        try {
          await sc.run(ctx)
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          ctx.expect(false, t('sc.error', { msg }))
        }
        flush()
        const ok = checks.length > 0 && checks.every((c) => c.ok)
        report.results.push({ id: sc.id, name: sc.name, ok, checks })
        if (ok) report.passed++
        else report.failed++
        log.add({ channel: 'check', type: ok ? 'scenario_pass' : 'scenario_fail', text: t(ok ? 'sc.pass' : 'sc.fail', { name: sc.name }), data: { id: sc.id, ok } })
        await new Promise<void>((res) => setTimeout(res, 0))
      }
    } finally {
      scenarioRunning = false
      if (wasPaused) scheduler.pause()
      restoreScenery()
    }
    return report
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // The room object
  // ---------------------------------------------------------------------------------------------------------------------------------------
  /** The name an area is shown with: its module's group, a demo group, or the id. */
  const areaLabel = (area: string): string => {
    const mod = [...modules.values()].find((m) => m.id === area || m.group === area)
    return mod?.group ?? S.groups[area] ?? area
  }

  // a test environment per catalogue group, the way the demo site links each area of the index: a loaded module brings its own area,
  // any other group is laid in rows (small things in front, fixed big ones behind)
  function* openAreaSteps(area: string): Generator<string, SpawnedObject[]> {
    clear()
    const mod = [...modules.values()].find((m) => m.id === area || m.group === area)
    groundWorks.setHostLadders([])
    groundWorks.lay(mod?.ground ?? DEFAULT_GROUND_LAYOUT)
    const label = mod?.group ?? S.groups[area] ?? area
    ui?.showGroup(label)
    activeBench = mod && benches.has(mod.id) ? mod.id : lastBench()
    showBench()
    const layout = mod?.area?.(locale)
    const spawned = layout ? yield* layAreaSteps(layout, areaHost) : yield* layRowsSteps(catalog.filter((item) => item.group === label), (itemId, position) => spawn(itemId, position, 0))
    kit.invalidateWarmUp()
    return spawned
  }
  const openArea = (area: string): SpawnedObject[] => runSteps(openAreaSteps(area))
  const areaHost: AreaHost = {
    known: (itemId) => catalogMap.has(itemId),
    skipped: (itemId) => void action('area_skip', t('act.area_skip', { item: itemId }), { itemId }),
    spawnPiece,
    addTop: (top) => void restingTops.push(top),
    sleep: (objectId) => {
      const piece = rendererPieces.get(objectId)
      if (piece) piece.sleeping = true
    },
    look: (eye, target) => room.look(eye, target),
  }

  // ----- the test table: a group of the catalogue laid on the `test_table` piece a page at a time, and the trials on one of its items
  const catalogGroups = (): Map<string, TestRoomItem[]> => {
    const m = new Map<string, TestRoomItem[]>()
    for (const i of catalog) {
      if (i.weapon && arsenal.weapons.get(i.weapon)?.offMenu) continue
      const g = m.get(i.group) ?? []
      g.push(i)
      m.set(i.group, g)
    }
    return m
  }
  const tableOptions = options.testTable === false ? {} : (options.testTable ?? {})
  const tableScenery = tableOptions.scenery ?? 'test_table'
  // the footprint of a catalogue item at rotation 0, from its model built once (the table lays rows by it, an area packs its pieces by it)
  const measured = new Map<string, ItemSize>()
  const measureItem = (itemId: string): ItemSize | null => {
    const known = measured.get(itemId)
    if (known) return known
    const item = catalogMap.get(itemId)
    if (!item) return null
    const box = new THREE.Box3().setFromObject(buildRoot(item))
    const size = box.isEmpty() ? { w: 0.3, d: 0.3, h: 0.3 } : { w: box.max.x - box.min.x, d: box.max.z - box.min.z, h: box.max.y - box.min.y }
    measured.set(itemId, size)
    return size
  }
  const testTable = createTestTable(
    {
      groups: catalogGroups,
      top: () => {
        const top = arena.tops.find((x) => x.id === tableScenery)
        return top && topOk(top) ? top : null
      },
      measure: (itemId) => measureItem(itemId) ?? { w: 0.3, d: 0.3, h: 0.3 },
      spawn: (itemId, position) => spawn(itemId, position, 0),
      clear,
      resetAll,
      box: (objectId) => {
        const e = entries.get(objectId)
        if (!e || !world.has(objectId)) return null
        const box = new THREE.Box3().setFromObject(e.so.root)
        return box.isEmpty() ? null : { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] }
      },
      equip: (weapon) => {
        if (!arsenal.weapons.has(weapon)) return false
        if (entries.held) releaseHeld()
        equip(weapon)
        room.waitUntilReady()
        return true
      },
      look: (eye, target) => lookAt(eye, target),
      use: (hold) => room.use(hold),
      blastAt: (weapon, point) => {
        const def = arsenal.weapons.get(weapon)
        const explosive = def?.action.kind === 'throwable' ? def.action.explosive : def?.action.kind === 'launcher' ? def.action.projectile : undefined
        return explosive !== undefined && explosives.blastAt(weapon, explosive, point)
      },
      log: (type, text, data) => action(type, text, { data }),
      translate: t,
    },
    tableOptions,
  )

  const room: TestRoom & {
    tilt(rad: number): void
    toggleTap(on?: boolean): boolean
    blast(): BlastOptions
    setBlast(options: BlastOptions): void
    setSlowMotion(on: boolean): void
    setFastForward(on: boolean): void
    setStrikeCombo(on: boolean): void
    readonly strikeCombo: boolean | null
    kick(): boolean
    equip(weaponId: string): void
    readonly scenarios: TestRoomScenario[]
    readonly fluidRenderer: FluidRenderer
    inspectInfo(): InspectInfo | null
    /** The parts of the frame that are not on the room's surface, for the performance probe (tools/gpu/room-explosion.mjs), which times their methods in place. */
    readonly frameParts: { readonly terrainView: object; readonly water: object; readonly waterView: object; readonly explosives: object; readonly footprints: object; readonly moduleFrames: ReadonlyMap<string, { update: (dt: number) => void }>; readonly scheduler: Scheduler }
  } = {
    world,
    renderer,
    scene,
    camera,
    arsenal,
    fluids,
    film: kit.liquids.filmBridge,
    vfx: vfx.world,
    effects: vfx,
    fluidRenderer: fluidView,
    audio,
    environment,
    rainCover,
    log,
    get tool() {
      return tool
    },
    get scenarios() {
      return allScenarios()
    },
    testTable,
    measure: measureItem,
    spawn,
    clear,
    resetAll,
    setTool: (id, { keepOff = false } = {}) => setTool(id, false, keepOff),
    inventory: () => bag.snapshot(),
    openInventory: (open) => bagEnabled && bag.panel.toggle(open),
    pickToBag: () => bag.pickToBag(),
    handsHeld: () => ({ working: heldHands.hand, other: offHand.hand }),
    storeHeld: () => bag.storeHeld(),
    equipSlot: (slotId) => bag.equipSlot(slotId),
    dropSlot: (slotId) => bag.dropSlot(slotId),
    setToolCondition(weaponId, condition) {
      if (condition) toolConditions.set(weaponId, condition)
      else toolConditions.delete(weaponId)
    },
    setOffTool,
    get offTool() {
      return offTool
    },
    useOff(hold = 0) {
      if (!offTool) return 'cooldown'
      const status = useTool(FIXED_DT, false, 'L')
      flush()
      let t0 = 0
      while (t0 < hold) {
        useTool(FIXED_DT, true, 'L')
        directStep = true
        try {
          runHeadless(() => scheduler.advance(FIXED_DT))
        } finally {
          directStep = false
        }
        t0 += FIXED_DT
      }
      releaseTrigger('L')
      return status
    },
    reload: () => reloadHands(),
    useItem,
    takeOff: (id) => wardrobe.takeOff(id),
    get worn() {
      return wardrobe.worn()
    },
    use(hold = 0) {
      if (tool.def.category === 'hand') {
        const status = handUse()
        flush()
        return status
      }
      const status = useTool(FIXED_DT, false)
      flush()
      let t0 = 0
      while (t0 < hold) {
        useTool(FIXED_DT, true)
        directStep = true
        try {
          runHeadless(() => scheduler.advance(FIXED_DT))
        } finally {
          directStep = false
        }
        t0 += FIXED_DT
      }
      releaseTrigger()
      return status
    },
    grab, heldGrip: () => (heldHands.seatHand ? (heldHands.grip?.local ?? null) : null),
    throwHeld,
    look(position, target) {
      lookAt(position, target)
    },
    inspect() {
      const r = inspectTarget()
      if (!r) return null
      return { objectId: r.object, partId: r.part, itemId: entryOf(r.object)?.so.itemId ?? '' }
    },
    inspectInfo,
    spawned() {
      return [...entries.values()].filter((e) => !e.arena).map((e) => e.so)
    },
    update: (dt, options): void => kit.frame.runAt(dt, () => runHeadless(() => scheduler.frame(dt, { render: false, exact: options?.live !== true, ...(options?.frameStartMs === undefined ? {} : { frameStartMs: options.frameStartMs }) })), options?.live),
    waitUntilReady(maxSeconds = 5) {
      let waited = 0
      while (tool.phase && waited < maxSeconds) {
        room.update(FIXED_DT)
        waited += FIXED_DT
      }
      // the trigger judges a frame by where it starts: one more frame, or the first pull of a fresh draw still answers `drawing`
      room.update(FIXED_DT)
      return waited + FIXED_DT
    },
    on(type, fn) {
      listeners[type].add(fn)
      return () => listeners[type].delete(fn)
    },
    runScenarios,
    tilt(rad) {
      heldTilt = rad
    },
    toggleTap,
    blast: () => ({ ...blastSettings.options() }),
    setBlast: blastSettings.set,
    blastAt: (explosive, point) => explosives.blastAt(toolId, explosive, point),
    pause() {
      scheduler.pause()
    },
    resume() {
      scheduler.resume()
    },
    get paused() {
      return scheduler.paused
    },
    walk(to, seconds) {
      walkPlan = seconds > 0 ? { x: to[0], z: to[2], remaining: seconds } : null
      if (!walkPlan) player.moveBy(to[0] - camera.position.x, to[2] - camera.position.z)
    },
    setSlowMotion(on) {
      scheduler.timeScale = on ? 0.25 : 1
    },
    setFastForward(on) {
      fastForward = on
      kit.frame.repeat = on ? 10 : 1
    },
    setStrikeCombo,
    kick,
    get strikeCombo() {
      return combo ? comboOn : null
    },
    equip,
    toggleToolMenu,
    terrain,
    openArea,
    modules: () => [...modules.values()].map((m) => ({ id: m.id, name: m.name, group: m.group, hasArea: typeof m.area === 'function' })),
    openAreaAsync: (area, between = nextTurn) => heldDraws(() => loading.busy(t('loading.open_area', { area: areaLabel(area) }), () => runStepsAsync(openAreaSteps(area), between))),
    loading,
    graphics: graphics?.controller ?? null,
    graphicsScreen: graphics?.screen ?? null,
    busy: (label, work, busyOptions) => loading.busy(label, work, busyOptions),
    loadModule,
    loadModuleAsync,
    warmUp: () => {
      audio?.warmUp()
      kit.warmUp()
    },
    warmUpAsync: async () => {
      audio?.warmUp()
      await kit.warmUpAsync()
    },
    animations: animationsOf,
    playAnimation,
    useLeaf: (objectId, part) => doors.useLeaf(objectId, part),
    leafOpening: (objectId, part) => doors.opening(objectId, part ?? leavesOf(objectId)[0]?.part ?? ''),
    leaves: (objectId) => leavesOf(objectId).map((l) => l.part),
    lockLeaf: (objectId, locked = true, part) => leafLocks.set(objectId, locked, part),
    get door() {
      return doors.state
    },
    bench(moduleId) {
      const id = moduleId ?? activeBench
      return (id ? benches.get(id) : undefined) ?? null
    },
    applyCamera: () => {
      const back = applyThirdView()
      const shake = vfx.applyCamera()
      return () => {
        shake()
        back()
      }
    },
    setAvatar,
    get avatar() {
      return avatar
    },
    get bodySoundsPlayed() {
      return [...bodySounds.played]
    },
    strikePlayer,
    knockOutPlayer,
    standPlayer,
    shovePlayer,
    get playerShoves() {
      return { count: playerShoveCount, now: shoveNow ? { seconds: shoveNow.t, of: shoveNow.seconds } : null }
    },
    get playerKnockout() {
      return moduleKnock && player.knocked ? { blackout, down: player.knocked.down || player.knocked.lying > 0 } : null
    },
    get playerHits() {
      const j = player.jolted
      return { count: playerHitCount, last: lastPlayerHit, jolt: (Math.hypot(j.pitch, j.yaw, j.roll) * 180) / Math.PI }
    },
    addKeyHelp: (text) => ui?.addHelp(text) ?? (() => undefined),
    setAvatarState(state) {
      if (state.crouch !== undefined) {
        crouchForced = state.crouch
        avatarState.crouch = state.crouch || player.crouching
      }
      if (state.down !== undefined) {
        downForced = state.down
        avatarState.down = state.down || Boolean(player.knocked?.down)
      }
      if (state.armed !== undefined) armedForced = state.armed
    },
    avatarState: () => ({ ...avatarState }),
    body: () => vitals.body.state,
    handState: () => ({ ...lastHand }),
    setDebugCamera(view) {
      debugView = view ? debugView : null
      if (!view) return
      debugView ??= new THREE.PerspectiveCamera(60, camera.aspect, 0.01, 200)
      debugView.fov = view.fov ?? 40
      debugView.aspect = camera.aspect
      debugView.position.set(...view.position)
      debugView.lookAt(...view.target)
      debugView.updateProjectionMatrix()
      debugView.updateMatrixWorld(true)
    },
    get playerPosition() {
      return player.position
    },
    get flying() {
      return player.flying
    },
    toggleFly() {
      return player.toggleFly()
    },
    setFly(enabled) {
      player.setFly(enabled)
    },
    get playerKnock() {
      return player.knocked
    },
    sit: (objectId, seatId) => seating.sit(objectId, seatId),
    stand: () => seating.stand(),
    get seat() {
      return seating.seat
    },
    push: { begin: () => push.begin(), end: () => push.end(), setWalk: (walk) => push.setWalk(walk), get state() { return push.state } },
    setCameraMode,
    setThirdPerson(next) {
      Object.assign(third, next)
    },
    get thirdPerson() {
      return third
    },
    get cameraMode() {
      return cameraMode
    },
    viewControl: {
      get keys() {
        return player.keys
      },
      get walkIntent() {
        return player.walkIntent
      },
      get yaw() {
        return player.yaw
      },
      get pitch() {
        return player.pitch
      },
      get thirdPerson() {
        return cameraMode === 'third' && avatar !== null
      },
      get crouching() {
        return crouchForced || player.crouching
      },
      get armed() {
        return armedForced ?? tool.def.action.kind === 'firearm'
      },
      turnBy: (pitch, yaw) => player.turnBy(pitch, yaw),
      moveBy(dx, dz) {
        if (!seating.seat) player.moveBy(dx, dz, true)
      },
      wayOf: (from, dx, dz) => player.wayOf(from, dx, dz, true),
      setBodyHeading(heading, only) {
        if (heading === null && only !== undefined && bodyHeading !== only) return
        bodyHeading = heading
      },
    },
    metrics() {
      return { room: roomMetrics.sample(), module: moduleMetrics() }
    },
    frameStats: () => scheduler.stats(),
    lights,
    webgl: gl,
    frameParts: { terrainView: kit.ground.view, water, waterView: kit.liquids.waterView, explosives, footprints, moduleFrames, scheduler },
    dispose() {
      perfChannel.dispose()
      for (const detach of detachers.values()) detach()
      detachers.clear()
      moduleViews.dispose()
      for (const store of benches.values()) store.dispose()
      benches.clear()
      player.dispose()
      cornerImage?.dispose()
      ui?.dispose()
      bag.element.remove()
      tracers.dispose()
      explosives.clear()
      arrows.clear()
      try {
        kit.dispose()
      } finally {
        loading.dispose()
      }
    },
  }

  // ---------------------------------------------------------------------------------------------------------------------------------------
  // UI and loop
  // ---------------------------------------------------------------------------------------------------------------------------------------
  /** Runs a change of the bench panel: a control the module declares `slow` shows the loading indicator first (and gets its frame to paint), any other runs at once. */
  const slowly = (moduleId: string, controlId: string, run: () => unknown): void => {
    const control = benches.get(moduleId)?.controls().find((c) => c.id === controlId)
    const slow = control?.slow
    if (!slow) {
      run()
      return
    }
    void loading.busy(typeof slow === 'string' ? slow : control.name, run).catch((error: unknown) => {
      action('bench_failed', t('act.bench_failed', { name: control.name, error: error instanceof Error ? error.message : String(error) }), { data: { module: moduleId, control: controlId } })
    })
  }
  let ui: RoomUi | null = null
  if (options.ui !== false) {
    ui = createUi({
      container, locale,
      strings: S,
      t,
      log, previousLog: () => perfChannel.previous?.ndjson, benchExtra: gpuSwitch.element,
      groups: catalogGroups,
      loadout: () => loadout.map((id) => ({ id, name: arsenal.name(id) })),
      onSpawn: (id) => {
        const item = catalogMap.get(id)
        // an item that declares itself slow (a vehicle: its first build takes most of a second) spawns behind the loading indicator
        if (item?.slow) void loading.busy(typeof item.slow === 'string' ? item.slow : t('loading.spawn', { name: item.name }), () => spawn(id))
        else spawn(id)
      },
      onEquip: (itemId) => {
        const w = catalogMap.get(itemId)?.weapon
        if (w) equip(w)
      },
      onClear: clear,
      onResetAll: resetAll,
      onSlow: (on) => room.setSlowMotion(on),
      onFast: (on) => room.setFastForward(on),
      onQuality: (q) => {
        qualityName = q
        if (ownRenderer) kit.setQuality(q)
      },
      quality: qualityName,
      ...(graphics?.screen ? { onGraphics: () => graphics.screen?.open() } : {}),
      scenarios: allScenarios,
      onRun: async (sc) => {
        await runScenarios([sc])
      },
      onRunAll: async () => {
        await runScenarios()
      },
      onTool: (index) => {
        toolIndex = index
        setTool(loadout[index])
      },
      onTap: () => toggleTap(),
      ...(combo ? { combo: { label: combo.name?.[locale] ?? combo.id, onToggle: () => setStrikeCombo(!comboOn) } } : {}),
      ...(arsenal.weapons.has('kick') ? { kick: { label: `${t('ui.kick')} (${kickKeys.map((key) => key.replace(/^Key/, '')).join('/')})`, onKick: () => void kick() } } : {}),
      onBlast: (key) => blastSettings.toggle(key),
      onPlay: (objectId, clipId) => {
        playAnimation(clipId, objectId)
      },
      onResize: resize,
      onControl: (id, value) => {
        if (activeBench) slowly(activeBench, id, () => benches.get(activeBench as string)?.set(id, value))
      },
      onLayer: (id, on) => {
        if (activeBench) benches.get(activeBench)?.setLayer(id, on)
      },
      onAction: (id) => {
        if (activeBench) slowly(activeBench, id, () => benches.get(activeBench as string)?.act(id))
      },
      ...(options.testTable !== false && arena.tops.some((x) => x.id === tableScenery) ? { testTable } : {}),
      ...(options.toolMenu !== false
        ? {
            toolMenu: {
              groups: () => weaponMenuGroups(arsenal, catalog, locale),
              onPick: pickTool,
              currentLeft: () => offToolId,
              // the list takes clicks: the mouse leaves the view while it is open
              onOpen: (open: boolean) => {
                if (open && document.pointerLockElement) document.exitPointerLock?.()
              },
              keyLabel: toolMenuKeys.map((key) => TOOL_MENU_KEY_LABELS[key] ?? key.replace(/^Key/, '')).join('/'),
            },
          }
        : {}),
    })
    ui.hud(hudState())
    showBench()
  }

  let directStep = false
  scheduler.add(
    (ctx) => {
      if (directStep) return
      if (!ctx.scripted) return updateInput(ctx.dt, ctx.paused)
      seating.update(ctx.dt)
      if (!seating.seat) climbing.update(ctx.dt)
      player.update(0)
      push.step(ctx.dt)
      doors.step(ctx.dt)
      gestureHands.step(ctx.dt)
      followHeld(ctx.dt)
    },
    { phase: 'input', id: 'room.input' },
  )
  scheduler.add(
    (ctx) => {
      if (ctx.simulated && !ctx.scripted) updatePresent(ctx.realDt)
    },
    { phase: 'present', id: 'room.present' },
  )
  // the host draws and runs the loop on a renderer it made; with the page's own renderer the page calls room.update and draws
  if (ownRenderer) {
    kit.start({
      onFrame: (realSeconds) => (perfChannel.frameStart(), roomMetrics.frame(realSeconds)),
      onWarmUp: (event) => perfChannel.warmUp(event),
      skipSimulation: () => scenarioRunning,
      renderHooks: {
        beforeRender: () => {
          for (const batcher of batchers.values()) batcher.update()
          return room.applyCamera()
        },
        view: () => debugView ?? moduleViews.main(camera),
        extraPasses: (_scene, view) => {
          if (view === camera && cameraMode === 'first') drawFirstPersonLayer()
          moduleViews.render(scene)
        },
        afterRender: () => roomMetrics.rendered(),
      },
    })
    ownsLoop = kit.isLooping
  }

  if (options.initial) {
    for (const [i, id] of options.initial.entries()) spawn(id, [(i - (options.initial.length - 1) / 2) * 1.3, 0, 0.5])
  }
  if (options.avatar) setAvatar(options.avatar)
  if (options.area) openArea(options.area)

  return room
}
