import type * as THREE_NS from 'three'
import { createToolClipPlayer, FIRST_PERSON_LAYER, toolAnimationStep, warnOnce } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import type { AnimationPose, EffectPose, EffectSink, HandTargets, HostEvent, HostTool, HostToolAttachment, MuzzlePose, ToolAnimationStep, ToolClipPlayer, ToolHand, HandPose, HoldFrame, Vec3 } from '@adatechnology/game-contracts'
import type { SeamWorld } from '@adatechnology/game-physics'
import { createRng, doubleActionSecondsOf, handgunOf, muzzleEnergy } from '@adatechnology/game-weapons'
import type { Arsenal, CaliberDef, FittedAttachment, MountKind, WeaponDef } from '@adatechnology/game-weapons'
import { ease } from '../animation/clip-builder'
import { buildToolClips } from '../animation/clip-set'
import { lockedSlideOf } from '../animation/context'
import type { CuePlayed, WeaponAudio } from '../audio'
import type { GunshotSpace } from '../audio/gunshot'
import { weaponEventOf } from '../audio/host-events'
import { soundProfileOf } from '../audio/reload-sounds'
import type { SoundProfile } from '../audio/reload-sounds'
import { buildWeaponModelById } from '../models'
import type { WeaponModel } from '../models'
import { fitAttachmentModels } from '../models/attachments/fit'
import type { AttachmentModelRegistry, LaserRaycast } from '../models/attachments/types'
import { rigUnderbarrel } from '../models/attachments/rig-underbarrel'
import { sightLineOf } from '../models/sight-line'
import type { SightLine } from '../models/sight-line'
import { rigStock } from '../models/rig-stock'
import { attachmentsKey } from '../attachments-key'
import { selectorAngle } from '../animation/selector'
import { createSurfaceRaycast, VIEWMODEL_NODE_NAME } from '../laser-raycast'
import { applyCondition } from '../models/condition'
import { cartridgeShape } from '../models/cartridge'
import { drawRevolver, revolverView } from './revolver-cylinder'
import { DRY_FROM, pullShape } from './sidearm-fire'
import { HAMMER_COCKED } from '../animation/shot-clips'
import { modelKit } from '../models/kit'
import { createVfxRenderer } from '@adatechnology/game-vfx-three'
import type { VfxRenderer } from '@adatechnology/game-vfx-three'
import { createEffects } from './effects'
import { createLayers } from './layers'
import { BODY_HOLD, createEyeFrame, limitSupportSpan, placeOnBody, placeStowed, reachScale } from './body-hold'
import { turnBoreOnto } from './bore-on-target'
import { BOW_ANCHOR, VIEW_HOLD, heldOnBody, placeInView, toWorldLens, viewKindOf } from './view-hold'
import type { ViewHoldKind } from './view-hold'
import { createWornPackRig } from './worn-pack-rig'
import type { WornPackRig } from './worn-pack-rig'
import type { FxLayers } from './layers'
import type { LightBudget, RenderPools } from '@adatechnology/game-render-three'
import { createRocketLight, flameJet, launchRocket, type HeavyContext } from './heavy'
import { createParticles } from './particles'
import { createModelRig } from './rig'
import type { FxWorld, Session } from './session'
import { toWorld, worldPositionOf } from './session'
import { createClipEventHandler } from './viewmodel-events'
import { anchorsOf, handWorkOf, workWeights } from './hand-work'
import { createFeedRuntime } from './feed-runtime'
import { feedSourceOf } from './reload-feed'
import { BOW_LOWERED, lowerBow } from './bow-lowered'
import { seatOnModel } from './hand-clearance'
import { HAND_HOLD, handedHold, holdOfModel, mirrorAnchor, oneHandHold, poseOf, targetsOf } from './hand-hold'
import { longGunGrip } from './long-gun-grip'
import type { FeedHand, HandAnchor, Hold } from './hand-hold'
import { createWindUp } from './wind-up'

const PI = Math.PI
/** The actions whose tool shoots along its bore: its muzzle is turned onto the point the crosshair is on (`turnBoreOnto`). A blade or a thrown tool is held as the body holds it. */
const BORE_AIMED: ReadonlySet<string> = new Set(['firearm', 'launcher', 'flame', 'extinguisher'])
/** How fast (per second) the bore comes onto the crosshair as the tool gets ready to shoot, and leaves it for a reload. */
const BORE_READY_RATE = 6
/** Closer than this to ready (or to put away) the easing lands: an easing that never arrives turned the gun a millionth every frame and the parts moved for ever. */
const BORE_READY_LANDED = 1e-3
/** How fast the string follows the aim (per second), and how fast a crossbow is cocked. */
export const BOW_DRAW = { aimRate: 6, cockRate: 1.1 } as const
const HEAT_DISPLAY_MAX_FALLBACK = 750
/** Wisps per second and extra thickness at full smoke level (the barrel at `smokeFrom + smokeSpan` or hotter). */
const SMOKE_WISPS_PER_SECOND = 10
const SMOKE_THICKNESS_GAIN = 1.7
/** The weapon against a wall: it comes back as far as it needs to stay `margin` in front of it, up to `max` metres or its own length when longer, at `rate` per second; the world is probed `probe` metres ahead. */
export const WALL_PULL = { margin: 0.03, max: 1.2, rate: 14, probe: 3 }
/** The grips of the hands stay above this height of the view (-1 is the bottom edge, 0 the middle): a weapon held low (a pistol grip on a short body, a heavy gun) is raised, up to `max` metres, at `rate` per second. */
export const HAND_IN_VIEW = { floor: -0.88, max: 0.3, rate: 10 }
// the launcher has no calibre: its shot is the game's `explosao` class, at the volume of a mid-sized blast
const LAUNCH_VOLUME = 0.6

export interface ViewmodelOptions {
  THREE: typeof THREE_NS
  scene: THREE_NS.Scene
  camera: THREE_NS.Camera
  arsenal: Arsenal
  groundAt: (x: number, z: number) => number
  audio: WeaponAudio | null
  /** Seed of the scatter of casings, smoke and sparks. */
  seed?: number
  /** The tool as it is now, for what no event announces: the barrel heat and the fuel burning. */
  tool?: () => HostTool
  /** Wear of the weapon (`new`, `used`, `worn`, `rusty`). */
  condition?: string
  /** What is drawn: read at the moment of each event, so the bench can change it live. */
  layers?: FxLayers
  /** Metres between the shooter and the listener, for the distance muffling of the shot sound (default 0). */
  soundDistance?: () => number
  /** Whether the shot is in a room or in the open (the tail and echoes of the gunshot). Default outdoor. */
  soundSpace?: () => GunshotSpace
  /** The floor material under a point (`concrete`, `wood_hard`, `soil`...), for the sound of a case landing there. Default concrete. */
  surfaceAt?: (x: number, z: number) => string | undefined
  /** Where the world is: the distance from a point along a direction to the first surface (not the weapon in the hands), or null. The weapon in the hands comes back from a wall it would go through. */
  contact?: LaserRaycast
  /** Where the crosshair is on (`ModuleHost.aimTarget`): the bore is turned onto it (`turnBoreOnto`), so the barrel points where the shot lands; absent, it stays parallel to the aim. */
  aimTarget?: () => Vec3 | null
  /** Where the body holds the tool now (`ModuleHost.holdFrame`): the tool is drawn there at its real size in every view; null or absent (no body), the frame of a body's right shoulder under the camera's eye. */
  bodyHold?: () => HoldFrame | null
  /** Where the body holds the tool at the other hand's shoulder (`ModuleHost.holdFrame`): a bow's bow hand, the bow hangs there while the drawing hand is away (`handAway`). */
  supportBodyHold?: () => HoldFrame | null
  /** The hand the host has taken off the tool for a gesture of its own (`PlayerState.handAway`): a bow's drawing hand away, the bow hangs from its bow hand at the side (`lowerBow`). */
  handAway?: () => ToolHand | null
  /** The gun as a body holds it (`FirearmInHand`), when one draws it: this viewmodel then only follows it unseen, for what leaves it (flash, case, smoke) and its shot's sound. `works`: the body's hands work it and make those sounds. */
  bodyGun?: (weapon: string) => { readonly model: THREE_NS.Object3D; readonly works: boolean; /** Its hands put its accessories on and press their switches, and it sounds that itself. */ readonly fits?: boolean } | null
  /** Where a place of the body is now (`ModuleHost.bodySlot`): the hand goes to the magazine pouch for a new magazine (without it the hand only dips to the gun's own magazine well), and a pack the body wears (the tanks of a flamethrower) hangs on its `back` while the gun is in the hands. */
  bodySlot?: (slot: string) => HandPose | null
  /** Whether the view is the player's own eye (first person): the gun is then held at the hip in the view at its real size (`VIEW_HOLD`: the barrel parallel to the aim, the grip low and right, where the hand reaches) instead of on the body. */
  firstPerson?: () => boolean
  /** The lens the host draws the first-person layer with (`ModuleHost.setViewmodelFov`): the gun in the hands sets the one of its family, and null when it leaves the view. */
  viewmodelFov?: (degrees: number | null) => void
  /** How far the gun is brought to the eye, 0 at the hip to 1 aimed down the sights. */
  aim?: () => number
  /** How the body moves, for the bob of the step and the sway of the gun in the view. */
  motion?: () => { readonly speed: number; readonly running: boolean }
  /** Told at every sound cue of a reload clip, at the moment the clip says it (also with no audio). */
  onSound?: (cue: { weapon: string; cue: string; profile: SoundProfile; played?: CuePlayed }) => void
  /** Builders of accessory models that replace or add to the ones the kit ships. */
  attachmentModels?: AttachmentModelRegistry
  /** How far a laser beam goes (metres) from a point along a direction, or null when it hits nothing. */
  raycast?: LaserRaycast
  /** The host's physics world: the ejected casings are bodies of it (see `WeaponFxOptions.physics`). */
  physics?: SeamWorld
  /** The most casings and magazines alive at once, read at each spawn (the host's one budget); without it the viewmodel keeps a cap of its own. */
  particleLimit?: () => number | undefined
  /** The host's effects (`host.effects`): the muzzle flash, the smoke, the backblast and the flame jet are recipes it plays. Without it the viewmodel makes a world of its own for them. */
  effects?: EffectSink
  /** The rocket of a launcher flies out along the barrel (default true); false leaves the round to the host. */
  flyRocket?: boolean
  /** The host's light budget (`host.lights`): the rocket in flight and the weapon light ask it for a light. Without it they create lights of their own (deprecated, removed in the next major). */
  lights?: LightBudget
  /** The host's pools (`host.pools`): the burning droplets and the ground flames of a flamethrower take their geometry and material from them. Without them each makes its own (deprecated, removed in the next major). */
  pools?: RenderPools
  /** The hand this viewmodel draws the tool in (default `R`). The left one draws the tool of the left hand with a tool in each hand: held out to the left, its hand on the mirror of the grip. */
  hand?: ToolHand
  /**
   * The player holds the tool as a left-handed person does (the player's choice): the left hand on the grip and the right one supporting, each the mirror image of the
   * right-handed hold (`handedHold`), the gun to the left of the view. Default false. Not the same as `hand: 'L'`, the second tool held alone in the left hand.
   */
  leftHanded?: boolean
  /** True while the other hand holds a tool of its own (a tool in each hand): the tool is held in this hand alone, out to its side, and never brought to the eye. */
  oneHand?: () => boolean
}

/** The weapon in the hands for the models the gallery drew: it follows the camera, plays the clips of the rule's events, and throws casings, magazines and smoke. */
export interface Viewmodel {
  /** Puts the weapon in the hands; false (and the hands stay as they were) when the gallery has no model for it. */
  equip(weapon: string): boolean
  /** Takes the weapon out of the hands. */
  unequip(): void
  handle(event: HostEvent, tool: HostTool): void
  update(dt: number): void
  setCondition(condition: string): void
  /** Where the hands take the weapon now (world space), or null with nothing in the hands. The right hand sits on the grip, the left on the forend, and goes to the magazine while it is changed. */
  handTargets(): HandTargets | null
  /** The gun as drawn in the hands (the node the hands close their fingers on), or null with nothing in the hands. */
  heldObject(): THREE_NS.Object3D | null
  /** Where the other hand goes to change this gun's magazine with a tool in each hand (the magazine well, world space), or null. */
  supportTarget(): HandPose | null
  /** The muzzle of the model in the hands now (the gallery's `muzzle` mark, world space) and the way the barrel points; null with nothing in the hands or a model with no muzzle. */
  muzzle(): MuzzlePose | null
  readonly inHand: string | null
  /** The clips playing now, with the seconds each lasts. */
  readonly clips: ReadonlyArray<{ name: string; seconds: number }>
  readonly casings: number
  readonly magazines: number
  /** Takes every casing, magazine and puff of smoke out of the scene and its body out of the world. */
  clearLoose(): void
  dispose(): void
}

interface Task {
  delay: number
  seconds: number
  elapsed: number
  step: (progress: number, dt: number) => void
  done: (() => void) | undefined
}

const fittedOf = (parts: readonly HostToolAttachment[]): FittedAttachment[] =>
  parts.map((part) => ({ id: part.id, mount: part.mount as MountKind, ...(part.integral ? { integral: true } : {}), ...(part.on === undefined ? {} : { on: part.on }) }))

/** The pose the stock pivot holds when the stock is collapsed: a half turn about its axis, or the slide along the weapon. */
const collapsedStockPose = (move: NonNullable<Session['model']['parts']['stockMove']>): AnimationPose => {
  if (move.kind === 'retract') return { position: [move.travel, 0, 0] }
  return { rotation: [move.axis === 'x' ? PI : 0, move.axis === 'y' ? PI : 0, move.axis === 'z' ? PI : 0] }
}

// the shot of the launcher under the barrel and its reload have clips of their own; the rest of the weapon's clips play as they are
const underbarrelStep = (step: ToolAnimationStep, tool: HostTool): ToolAnimationStep => (tool.underbarrelActive && step.type === 'play' && (step.clip === 'shot' || step.clip === 'reload') ? { ...step, variant: 'ugl' } : step)

const caliberOf = (arsenal: Arsenal, def: WeaponDef): CaliberDef | undefined => (def.action.kind === 'firearm' ? arsenal.calibers.get(def.action.caliber) : undefined)

/**
 * The curl of the trigger finger: along the frame (`TRIGGER_FINGER.safe`) until the weapon fires, on the trigger (`ready`) for `readySeconds` after a shot, and pulled in by the turn of the
 * trigger part (the clip's pull, `TRIGGER_TURN` radians), so each shot of a burst or of full auto pulls and releases it; a burst keeps it nearly pulled, with a small tremor per shot.
 */
export const TRIGGER_FINGER = { safe: 0, ready: 0.5, pulled: 1, readySeconds: 1.5, burstSeconds: 0.14, tremor: 0.03 } as const
const TRIGGER_TURN = 0.35
const indexCurl = (turn: number, sinceShot: number): number => {
  const ready = sinceShot < TRIGGER_FINGER.readySeconds ? TRIGGER_FINGER.ready : TRIGGER_FINGER.safe
  const pull = Math.min(1, Math.max(0, turn / TRIGGER_TURN))
  const held = sinceShot < TRIGGER_FINGER.burstSeconds ? TRIGGER_FINGER.pulled - TRIGGER_FINGER.tremor * (0.5 + 0.5 * Math.sin(sinceShot * 220)) : 0
  return Math.max(ready + (TRIGGER_FINGER.pulled - ready) * pull, held)
}

/**
 * How the gun moves in the first-person view: it lags the turn of the view (`sway` metres per radian a second, up to `swayMax`, caught up at `swayRate`) and bobs with the step (`bobX`
 * across and `bobY` down at full walking speed, `run` times that running, `frequency` radians per metre walked).
 */
export const VIEW_MOTION = { sway: 0.006, swayMax: 0.02, swayRate: 9, bobX: 0.006, bobY: 0.008, run: 1.6, fullSpeed: 4, frequency: 3.2 } as const

export function createViewmodel(options: ViewmodelOptions): Viewmodel {
  const { THREE, scene, camera, arsenal, groundAt, audio } = options
  const kit = modelKit(THREE)
  const random = createRng(options.seed ?? 1)
  const layers = options.layers ?? createLayers()
  const distance = (): number => options.soundDistance?.() ?? 0
  const particles = createParticles(THREE, scene, groundAt, options.particleLimit, createSurfaceRaycast(THREE, scene), options.physics)
  // the casings and the magazines leave the gun as drawn through its lens, into the world
  const spawnParticle = particles.spawn.bind(particles)
  particles.spawn = (object, velocity, particleOptions) => {
    if (lens) toWorldLens(camera, object.position, worldFovOf(), lens.fov)
    spawnParticle(object, velocity, particleOptions)
  }
  particles.onBounce = (kind, hit) => {
    if (!audio || (kind !== 'casing' && kind !== 'magazine')) return
    const surface = hit ? options.surfaceAt?.(hit.object.position.x, hit.object.position.z) : undefined
    if (kind === 'magazine') {
      audio.thud({ ...(surface ? { surface } : {}), ...(hit ? { speed: hit.speed, bounce: hit.bounce } : {}) })
      return
    }
    const caseType = hit?.object.userData['caseType'] as string | undefined
    audio.casing({ ...(caseType ? { caseType } : {}), ...(surface ? { surface } : {}), ...(hit ? { speed: hit.speed, bounce: hit.bounce } : {}) })
  }
  // a host that lends no effect sink gets a world of its own for the flash and the smoke, stepped and drawn here (as `destruction-three` does)
  if (!options.effects) warnOnce('game-weapons-three.own-effects-world', 'game-weapons-three made an effects world of its own because the host lent none (options.effects); pass the host effects so the effects share one budget')
  const ownVfx: VfxRenderer | undefined = options.effects ? undefined : createVfxRenderer(THREE, { scene, camera, vfx: { profile: 'medium' }, ...(options.lights ? { lights: options.lights } : {}) })
  // in first person the gun is drawn through its own lens, and the world draws the flash and the smoke: they start where the world sees the muzzle of the gun as drawn
  const worldSink: EffectSink | undefined = options.effects ?? ownVfx
  const lensSink: EffectSink | undefined = worldSink
    ? {
        play: (request) => {
          if (!lens || !request.point) return worldSink.play(request)
          const at = toWorldLens(camera, lensPoint.set(...request.point), worldFovOf(), lens.fov)
          const track = request.track
          return worldSink.play({ ...request, point: [at.x, at.y, at.z], ...(track ? { track: () => seenThroughLens(track()) } : {}) })
        },
        stop: (handle) => worldSink.stop(handle),
      }
    : undefined
  const effects = createEffects(THREE, lensSink, random)
  /** A pose of the gun as drawn through its lens, where the world sees it (a tracked flash follows the muzzle the eye sees); as it is out of first person. */
  function seenThroughLens(pose: EffectPose | null): EffectPose | null {
    if (!pose || !lens) return pose
    const at = toWorldLens(camera, trackPoint.set(...pose.point), worldFovOf(), lens.fov)
    return { ...pose, point: [at.x, at.y, at.z] }
  }
  const hand = new THREE.Group()
  hand.name = VIEWMODEL_NODE_NAME
  scene.add(hand)
  const rocketLight = options.lights ? undefined : createRocketLight(THREE)
  if (rocketLight) scene.add(rocketLight)
  const holder = new THREE.Group()
  holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), PI / 2)
  hand.add(holder)
  let tasks: Task[] = []
  // the stock of the model in the hands, folded while it is held in one hand (a machine pistol held out has no shoulder to rest it on)
  let stockRig: ReturnType<typeof createModelRig> | null = null
  let wornRig: WornPackRig | null = null
  let stockFolded = false
  let session: Session | null = null
  let player: ToolClipPlayer | null = null
  let condition = options.condition ?? 'new'
  let lastAmmo = 0
  let smokeDebt = 0
  let secondsSinceShot = Number.POSITIVE_INFINITY
  let hold: Hold | null = null
  // the hold as the model and the hand's constants make it, before it is seated on the solids of the gun with its accessories (`seatHold`)
  let madeHold: Hold | null = null
  let reloading = false
  let magazineHand = 0
  const feedRuntime = createFeedRuntime(THREE, hand)
  let feedHand: FeedHand | null = null
  // the trigger finger: the seconds since the last shot and the turn of the trigger part at rest
  let clock = 0
  let lastShot = -Infinity
  let triggerRest = 0
  // whether the feed clip of the weapon in the hands carries its own sound
  let feedCued = false
  const rootQuaternion = new THREE.Quaternion()
  const muzzleAt = new THREE.Vector3()
  const nockAt = new THREE.Vector3()
  const muzzleAlong = new THREE.Vector3()

  // what leaves the muzzle this frame, emitted once the clips have posed the gun (the kick of the shot moves it after the event)
  const posed: Array<() => void> = []
  const world: FxWorld = {
    kit,
    scene,
    particles,
    effects,
    random,
    audio,
    layers,
    groundAt,
    sound: (weapon, cue, profile, lead) => {
      const played = audio?.cue(cue, profile, lead)
      options.onSound?.({ weapon, cue, profile, ...(played ? { played } : {}) })
    },
    afterPose: (emit) => void posed.push(emit),
    schedule: (delay, seconds, step, done) => void tasks.push({ delay, seconds, elapsed: 0, step: (progress) => step(ease(progress)), done }),
  }

  const heatMax = arsenal.rules.heat.displayMax || HEAT_DISPLAY_MAX_FALLBACK
  const visual = arsenal.rules.heat.visual
  const hasSuppressor = (parts: readonly FittedAttachment[]): boolean => parts.some((part) => arsenal.attachments.get(part.id)?.kind === 'suppressor')

  const release = (): void => {
    if (!session) return
    if (lens) options.viewmodelFov?.(null)
    lens = null
    lensLayer = -1
    session.attachments?.dispose()
    wornRig?.dispose()
    wornRig = null
    // the model is built for this equip (buildWeaponModelById): put away, it frees its own geometry and materials
    discardObject3D(session.model.root)
    player = null
    session = null
    stockRig = null
    tasks = []
    hold = null
    madeHold = null
    feedRuntime.clear()
    feedHand = null
  }

  const heavy = (current: Session): HeavyContext => ({
    kit,
    scene,
    particles,
    effects,
    random,
    parts: current.model.parts,
    forward: () => toWorld(current, new THREE.Vector3(1, 0, 0)).normalize(),
    positionOf: (part) => worldPositionOf(current, part, new THREE.Vector3()),
    orientation: () => current.model.root.getWorldQuaternion(new THREE.Quaternion()),
    every: (seconds, step, done) => void tasks.push({ delay: 0, seconds, elapsed: 0, step, done }),
    groundAt,
    ...(options.lights ? { lights: options.lights } : {}),
    ...(options.pools ? { pools: options.pools } : {}),
    ...(rocketLight ? { rocketLight } : {}),
  })

  const equip = (weapon: string): boolean => {
    const def = arsenal.weapons.get(weapon)
    const model = def ? buildWeaponModelById(THREE, weapon, { worn: 'separate' }) : undefined
    if (!def || !model) return false
    release()
    hold = null
    madeHold = null
    reloading = false
    magazineHand = 0
    reach = 0
    pull = 0
    lift = 0
    rigStock(THREE, model, def)
    rigUnderbarrel(THREE, model, def)
    wornRig = model.parts.worn ? createWornPackRig(THREE, scene, model.parts.worn) : null
    const modelBox = new THREE.Box3().setFromObject(model.root)
    const length = modelBox.getSize(new THREE.Vector3()).x
    modelRear = modelBox.min.x
    restBox.copy(modelBox)
    // the new model is drawn on the layer of the view it is in (`setLens` puts it there)
    lens = null
    lensLayer = -1
    holder.add(model.root)
    const caliber = caliberOf(arsenal, def)
    const dims = caliber?.cartridge
    const hostTool = options.tool?.()
    const onTool = hostTool?.weapon === weapon ? hostTool : undefined
    const fitted = onTool?.attachments ? fittedOf(onTool.attachments) : [...(def.fitted ?? [])]
    session = {
      id: weapon,
      def,
      caliber,
      model,
      holderScale: 1,
      lengthMetres: length,
      caseType: caliber?.caseType ?? 'rifle',
      soundProfile: soundProfileOf(weapon, model.parts.family),
      kit,
      cartridge: caliber && dims ? { dims, shape: cartridgeShape(caliber, dims), ...(caliber.caseType ? { caseType: caliber.caseType } : {}) } : null,
      stuckCase: null,
      nextChamber: 0,
      cylinderStep: null,
      hammerCocked: false,
      pulling: undefined,
      dryTurns: 0,
      attachments: null,
      attachmentsSignature: '',
      suppressed: onTool?.suppressed ?? hasSuppressor(fitted),
    }
    session.attachments = fitAttachmentModels(model, fitted, kit, { catalogue: arsenal.attachments, isDrawn: () => layers.attachments, areBeamsOn: () => layers.beams && !bodyGun(), ...(options.attachmentModels ? { overrides: options.attachmentModels } : {}), ...(options.raycast ? { raycast: options.raycast } : {}), ...(options.lights ? { lights: options.lights } : {}) })
    session.attachmentsSignature = attachmentsKey(onTool?.attachments)
    sightLine = sightLineOf(THREE, model, VIEW_HOLD[viewKindOf(model.parts, false)].eye)
    const action = def.action
    const reloadFamily = action.kind === 'firearm' || action.kind === 'flame' || action.kind === 'launcher' ? action.family : undefined
    const rpm = action.kind === 'firearm' ? action.rpm : 0
    const rig = createModelRig(model)
    stockRig = rig
    stockFolded = false
    const clips = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: session.caseType, reloadFamily })
    feedCued = clips.feed?.events?.some((entry) => entry.type === 'sound') ?? false
    player = createToolClipPlayer({
      clips,
      rig,
      onEvent: createClipEventHandler(world, session),
      repeatInterval: () => (rpm > 0 ? 60 / rpm : 0.1),
    })
    if (model.parts.stockMove && onTool?.stock === 'collapsed') {
      rig.setPartPose('stock', collapsedStockPose(model.parts.stockMove))
      stockFolded = true
    }
    const selected = selectorAngle(model.parts, onTool?.mode, onTool?.safety === true)
    if (selected !== null) rig.setPartPose('safety', { rotation: [0, 0, selected] })
    // a pistol picked up empty has its slide locked back, as the last round leaves it (`shot_last`)
    if (model.parts.family === 'pistol' && model.parts.slide && onTool?.ammo === 0) rig.setPartPose('slide', { position: [lockedSlideOf(model.parts), 0, 0] })
    applyCondition(kit, model, condition)
    lastAmmo = options.tool?.().ammo ?? 0
    // the recorded shots and reload steps load as the weapon comes to the hands, so the first shot already plays its recording
    void audio?.loadSamples()
    hand.updateMatrixWorld(true)
    hold = holdOfModel(THREE, model, 1)
    // square to the slope of a one-piece stock's wrist, the fingers point at the ground: the hand comes round it from behind
    const sporter = model.parts.frames?.stockHold?.grip === 'sporter' ? hold.right : null
    if (sporter) hold = { ...hold, right: longGunGrip(THREE, sporter, 'sporter') }
    const source = feedSourceOf(model, weapon)
    const receiver = source && source.receiver.anchor !== 'base' ? anchorsOf(THREE, model, hold.right)(source.receiver.anchor, source.receiver.part) : null
    madeHold = { ...hold, works: handWorkOf(THREE, model, weapon, hold.right), feed: source ? { source, receiver } : null }
    seatHands(model)
    triggerRest = model.parts.trigger?.rotation.z ?? 0
    lastShot = -Infinity
    return true
  }

  /**
   * Seats the places of the hands on the gun as it is now, accessories included (`seatOnModel`), with the hand group at rest: a palm in the middle of a part (a bow's riser) leaves it by
   * either face, and the turn the last tool left the hands in (its bore turned onto the crosshair) picked the face by the rounding of the world's numbers.
   */
  const seatAt = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const seatHands = (model: WeaponModel): void => {
    if (!madeHold) return
    seatAt.position.copy(hand.position)
    seatAt.quaternion.copy(hand.quaternion)
    hand.position.set(0, 0, 0)
    hand.quaternion.identity()
    hand.updateMatrixWorld(true)
    hold = seatOnModel(THREE, model, madeHold)
    hand.position.copy(seatAt.position)
    hand.quaternion.copy(seatAt.quaternion)
    hand.updateMatrixWorld(true)
  }
  const syncAttachments = (current: Session, tool: HostTool | undefined): void => {
    if (!current.attachments || tool?.weapon !== current.id) return
    if (tool.suppressed !== undefined) current.suppressed = tool.suppressed
    if (!tool.attachments) return
    const signature = attachmentsKey(tool.attachments)
    if (signature === current.attachmentsSignature) return
    current.attachmentsSignature = signature
    const fitted = fittedOf(tool.attachments)
    if (tool.suppressed === undefined) current.suppressed = hasSuppressor(fitted)
    current.attachments.sync(fitted)
    // an optic put on or taken off moves the line the gun is aimed along
    sightLine = sightLineOf(THREE, current.model, VIEW_HOLD[viewKindOf(current.model.parts, false)].eye)
    seatHands(current.model)
  }

  // the weapon against a wall: how far it reaches in front of the eye (measured once, with no pull) and how far it is pulled back now
  let reach = 0
  let pull = 0
  // how far the weapon is raised to keep the hands on it in view
  let lift = 0
  const restBox = new THREE.Box3()
  let sightLine: SightLine | undefined
  // first person: where the body holds the gun, before it is brought to the eye
  const bodyAt = new THREE.Vector3()
  const bodyTurn = new THREE.Quaternion()
  const bodyHolder = new THREE.Vector3()
  const noOffset = new THREE.Vector3()
  const easeAim = (k: number): number => {
    const t = Math.max(0, Math.min(1, k))
    return t * t * (3 - 2 * t)
  }
  // first person: the lens the gun and the arms are drawn with (`VIEW_HOLD`), null on the body; the layer the gun is on now
  let lens: { readonly kind: ViewHoldKind; readonly fov: number } | null = null
  let lensLayer = -1
  const lensPoint = new THREE.Vector3()
  const trackPoint = new THREE.Vector3()
  const worldFovOf = (): number => (camera as THREE_NS.PerspectiveCamera).fov ?? 72
  const setLens = (kind: ViewHoldKind | null): void => {
    // the layer is drawn through the world's own lens: the gun and the arms at their real size
    const fov = kind ? worldFovOf() : null
    if ((lens?.fov ?? null) !== fov) options.viewmodelFov?.(fov)
    lens = kind && fov !== null ? { kind, fov } : null
    const layer = lens ? FIRST_PERSON_LAYER : 0
    // an accessory fitted later (a light, a laser) joins the layer too: the gun's tree is small, walked every frame it is in the view
    if (layer === lensLayer && !lens) return
    lensLayer = layer
    hand.traverse((node) => node.layers.set(layer))
  }
  // the bob of the step and the sway of the gun behind the turn of the view, in the eye's frame; aimed, they shrink to a fifth
  const motion = { phase: 0, swayX: 0, swayY: 0, lastYaw: Number.NaN, lastPitch: Number.NaN }
  const motionEuler = new THREE.Euler(0, 0, 0, 'YXZ')
  const motionOffset = new THREE.Vector3()
  const viewMotion = (dt: number, aim: number): THREE_NS.Vector3 => {
    const moving = options.motion?.() ?? { speed: 0, running: false }
    const calm = 1 - 0.8 * Math.max(0, Math.min(1, aim))
    motionEuler.setFromQuaternion(camera.quaternion, 'YXZ')
    const turnYaw = Number.isNaN(motion.lastYaw) || dt <= 0 ? 0 : Math.atan2(Math.sin(motionEuler.y - motion.lastYaw), Math.cos(motionEuler.y - motion.lastYaw)) / dt
    const turnPitch = Number.isNaN(motion.lastPitch) || dt <= 0 ? 0 : (motionEuler.x - motion.lastPitch) / dt
    motion.lastYaw = motionEuler.y
    motion.lastPitch = motionEuler.x
    const follow = Math.min(1, dt * VIEW_MOTION.swayRate)
    motion.swayX += (Math.max(-VIEW_MOTION.swayMax, Math.min(VIEW_MOTION.swayMax, turnYaw * VIEW_MOTION.sway)) - motion.swayX) * follow
    motion.swayY += (Math.max(-VIEW_MOTION.swayMax, Math.min(VIEW_MOTION.swayMax, -turnPitch * VIEW_MOTION.sway)) - motion.swayY) * follow
    const stride = Math.min(1, moving.speed / VIEW_MOTION.fullSpeed) * (moving.running ? VIEW_MOTION.run : 1)
    motion.phase += dt * moving.speed * VIEW_MOTION.frequency
    return motionOffset.set(
      (motion.swayX + Math.sin(motion.phase) * VIEW_MOTION.bobX * stride) * calm,
      (motion.swayY - Math.abs(Math.cos(motion.phase)) * VIEW_MOTION.bobY * stride) * calm,
      0,
    )
  }
  const ahead = new THREE.Vector3()
  const up = new THREE.Vector3()
  const seen = new THREE.Vector3()
  const eyeTurn = new THREE.Quaternion()
  const corner = new THREE.Vector3()
  const bounds = new THREE.Box3()
  const measureReach = (current: Session): number => {
    bounds.setFromObject(current.model.root)
    let farthest = 0
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) farthest = Math.max(farthest, corner.set(x, y, z).sub(camera.position).dot(ahead))
    return farthest
  }

  // the tool is the body's own, at its real size, in every view
  let modelRear = 0
  const leftHanded = options.leftHanded === true
  const side: ToolHand = leftHanded ? 'L' : (options.hand ?? 'R')
  const eyeFrame = createEyeFrame(THREE, camera, side)
  // with a tool in each hand this one is held in its own hand alone; the left hand's is always so (a left-handed player's main tool takes both hands, mirrored)
  const isOneHand = (): boolean => (side === 'L' && !leftHanded) || options.oneHand?.() === true
  const heldHold = (): Hold | null => (!hold ? null : isOneHand() ? oneHandHold(hold, side) : leftHanded ? handedHold(hold, 'L') : hold)
  /** The anchor the hand that holds the tool takes: the right grip, or for the left hand its mirror. */
  const heldAnchor = (current: Hold | null): HandAnchor | null => current?.place ?? (side === 'L' ? (current?.left ?? null) : (current?.right ?? null))
  /** How far the weapon, as placed, has to rise for the grips of both hands to stay above `HAND_IN_VIEW.floor` of the view (the grips fixed on the model, not the hands, which move to the port and the magazine, nor a hand on a part that slides). */
  const liftToKeepInView = (): number => {
    const held = heldHold()
    if (!held || !session || !('fov' in camera)) return 0
    const tanHalf = Math.tan((((camera as THREE_NS.PerspectiveCamera).fov ?? 70) * PI) / 360)
    eyeTurn.copy(camera.quaternion).invert()
    const rest = targetsOf(THREE, held, session.model.root.getWorldQuaternion(rootQuaternion), 0)
    let needed = 0
    for (const [anchor, pose] of [[held.right, rest.R], [held.left, rest.L]] as const) {
      if (!anchor || !pose || anchor.part !== session.model.root) continue
      seen.set(...pose.position).sub(camera.position).applyQuaternion(eyeTurn)
      if (-seen.z > 0.05) needed = Math.max(needed, HAND_IN_VIEW.floor * -seen.z * tanHalf - seen.y)
    }
    return Math.max(0, Math.min(HAND_IN_VIEW.max, needed))
  }
  // how far the tool is put away against the body (`HostTool.stowed`), 0 in the hand to 1 tucked in the belt, eased over the rule's `stowSeconds`
  let stowK = 0
  const stowFrom = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), holder: new THREE.Vector3() }
  const bodyGun = (): { readonly model: THREE_NS.Object3D; readonly works: boolean; readonly fits?: boolean } | null => (session ? (options.bodyGun?.(session.id) ?? null) : null)
  const place = (dt = 0): void => {
    const onBody = bodyGun()
    hand.visible = !onBody
    if (onBody) {
      setLens(null)
      onBody.model.updateWorldMatrix(true, false)
      onBody.model.matrixWorld.decompose(hand.position, hand.quaternion, hand.scale)
      hand.quaternion.multiply(rootQuaternion.copy(holder.quaternion).invert())
      holder.position.set(0, 0, 0)
      hand.updateMatrixWorld(true)
      return
    }
    sightsK = 0
    placeHeld(dt)
    aimBore(dt)
    stow(dt)
  }
  // the bore of what shoots (a gun, a launcher, a nozzle) goes through the point the crosshair is on, in every view and at every pitch: the shot leaves the muzzle along the barrel
  const gripAt = new THREE.Vector3()
  // how far the gun is brought to the eye this frame: its sights are then on the crosshair, and the bore stays parallel under them
  let sightsK = 0
  // how ready to shoot the tool is, eased (`BORE_READY_RATE`): a gun being reloaded is not aimed (the hands are at its magazine), a bow is aimed as its string is drawn
  let readyK = 1
  // the tool readyK was eased for: a tool just taken in the hands starts as ready as it is
  let readyOf: Session | null = null
  const aimBore = (dt: number): void => {
    const target = options.aimTarget?.()
    const mark = session?.model.parts.muzzle
    if (!target || !session || !mark || !BORE_AIMED.has(session.def.action.kind)) return
    const parts = session.model.parts
    const ready = options.tool?.().reloading ? 0 : parts.draw && parts.drawn !== 'loaded' ? drawAmount : 1
    readyK = readyOf === session ? readyK + (ready - readyK) * Math.min(1, dt * BORE_READY_RATE) : ready
    if (Math.abs(ready - readyK) < BORE_READY_LANDED) readyK = ready
    readyOf = session
    const anchor = heldAnchor(heldHold())
    const grip = anchor ? anchor.part.localToWorld(gripAt.copy(anchor.offset)) : null
    // a bow raised to its anchor turns about the nock, held at the face by the string hand: turned about the riser, the nock swung off the anchor by the angle to the crosshair
    if (grip && parts.string && bowRaise > 0) grip.lerp(parts.string.getWorldPosition(bodyAt), easeAim(bowRaise))
    turnBoreOnto({ THREE, hand, root: session.model.root, muzzle: mark, grip, target, weight: readyK * (1 - sightsK) })
  }
  const stow = (dt: number): void => {
    const want = options.tool?.().stowed === true ? 1 : 0
    const seconds = Math.max(0.05, arsenal.rules.dualWield.stowSeconds)
    stowK = want > stowK ? Math.min(want, stowK + dt / seconds) : Math.max(want, stowK - dt / seconds)
    if (stowK <= 0 || !session) return
    stowFrom.position.copy(hand.position)
    stowFrom.quaternion.copy(hand.quaternion)
    stowFrom.holder.copy(holder.position)
    placeStowed({ THREE, hand, holder, frame: options.bodyHold?.() ?? eyeFrame(), anchor: heldAnchor(heldHold()), ...(side === 'L' ? { mirror: true } : {}) })
    const k = ease(stowK)
    hand.position.lerpVectors(stowFrom.position, hand.position, k)
    hand.quaternion.slerpQuaternions(stowFrom.quaternion, hand.quaternion.clone(), k)
    holder.position.lerpVectors(stowFrom.holder, holder.position, k)
    hand.updateMatrixWorld(true)
  }
  // a bow's string follows the aim (and snaps forward with the shot); a crossbow is cocked while it holds a bolt; the arrow is on it while there is one to shoot
  let drawAmount = 0
  /** How far a bow is raised to the aim (0 at rest, 1 held up while it is drawn): it follows whether the string is being drawn, not how far, so the riser stays at arm's length as the string comes back or creeps forward. */
  let bowRaise = 0
  const windUp = createWindUp(THREE)
  const windFrame = new THREE.Quaternion()
  const drawString = (current: Session, dt: number): void => {
    const { draw, drawn, arrow } = current.model.parts
    if (!draw) return
    const loaded = (options.tool?.().ammo ?? 1) > 0
    // a crossbow is cocked by the hand of its reload: the string goes back with the hand that pulls it
    const cocking = drawn === 'loaded' && !loaded && feedHand ? feedHand.worked : null
    // a bow held drawn (`HostTool.charge`) draws its string as far as the hold has gone, aimed or not
    const want = cocking ?? (!loaded ? 0 : drawn === 'loaded' ? 1 : Math.max(options.aim?.() ?? 0, options.tool?.().charge ?? 0))
    drawAmount = cocking ?? drawAmount + (want - drawAmount) * Math.min(1, dt * (drawn === 'loaded' ? BOW_DRAW.cockRate : BOW_DRAW.aimRate))
    draw(drawAmount)
    if (drawn !== 'loaded') bowRaise += ((want > 0 ? 1 : 0) - bowRaise) * Math.min(1, dt * BOW_DRAW.aimRate)
    // the arrow is on the string from the moment the hand nocks it, not only once the rule's reload is over: no frame between the hand's arrow and the string's
    if (arrow) arrow.visible = loaded || feedHand?.seated === true
  }
  /** Where the nock of `string` is at a full draw, world (in `bodyAt`), the bow as it is placed now: the string is drawn there and back to `drawAmount`. */
  const fullDrawNock = (current: Session, string: THREE_NS.Object3D): THREE_NS.Vector3 => {
    hand.updateMatrixWorld(true)
    current.model.parts.draw?.(1)
    string.getWorldPosition(bodyAt)
    current.model.parts.draw?.(drawAmount)
    return bodyAt
  }
  const placeHeld = (dt = 0): void => {
    if (!session) return
    session.holderScale = 1
    const oneHand = isOneHand()
    const held = heldHold()
    const current = session
    const placeHeldOnBody = (): void => {
      placeOnBody(heldOnBody({ THREE, hand, holder, frame: options.bodyHold?.() ?? eyeFrame(), rear: modelRear, lengthMetres: current.lengthMetres, parts: current.model.parts, hold: oneHand || leftHanded ? held : hold, oneHand, mirror: side === 'L' }))
      hand.updateMatrixWorld(true)
    }
    if (options.firstPerson?.()) {
      const kind: ViewHoldKind = held?.place ? 'bow' : viewKindOf(session.model.parts, oneHand)
      // two weapons, or a gun carried at the hip: no sights to bring to the eye
      const aim = oneHand || kind === 'hip' || kind === 'mounted' || kind === 'bow' ? 0 : (options.aim?.() ?? 0)
      setLens(kind)
      lift = 0
      pull = 0
      // the eye sees the gun where the body holds it, as the third person draws it (the same body seen from its eye); aimed, the sights come to the eye
      placeHeldOnBody()
      const motionOffset = viewMotion(dt, aim)
      const k = easeAim(aim)
      sightsK = k
      if (k > 0) {
        bodyAt.copy(hand.position)
        bodyTurn.copy(hand.quaternion)
        bodyHolder.copy(holder.position)
        placeInView({ THREE, hand, holder, camera, right: heldAnchor(held), box: restBox, kind, aim: 1, offset: noOffset, ...(sightLine === undefined ? {} : { sightLine }), ...(side === 'L' ? { mirror: true } : {}) })
        hand.position.lerpVectors(bodyAt, hand.position, k)
        hand.quaternion.slerpQuaternions(bodyTurn, hand.quaternion.clone(), k)
        holder.position.lerpVectors(bodyHolder, holder.position, k)
      }
      // a bow comes up when its string is drawn, the riser at arm's length where a full draw brings the nock to the anchor under the eye: the arrow lies along the eye's aim, and
      // only the string and the draw hand come back (a bow moved with the draw brought the riser to the face, and the creep of a tired arm pushed it out again)
      const string = kind === 'bow' ? session.model.parts.string : undefined
      if (string && bowRaise > 0) hand.position.addScaledVector(camera.localToWorld(bodyHolder.set(side === 'L' ? -BOW_ANCHOR[0] : BOW_ANCHOR[0], BOW_ANCHOR[1], BOW_ANCHOR[2])).sub(fullDrawNock(current, string)), easeAim(bowRaise))
      // the step's bob and the sway behind the turn of the view, in the eye's frame
      hand.position.add(motionOffset.applyQuaternion(camera.quaternion))
      if (!session.model.parts.draw) windUp({ hand, frame: camera.quaternion, charge: options.tool?.().charge ?? 0, way: 'view', mirror: side === 'L' })
      hand.updateMatrixWorld(true)
      hangBow(current, held, dt)
      return
    }
    setLens(null)
    hand.scale.set(1, 1, 1)
    placeHeldOnBody()
    // drawn, the bow is raised where a full draw brings the nock to the anchor at the corner of the mouth on the drawing hand's side (`bodySlot` `anchorR`, the body's own face): the arrow
    // along the aim from there, the riser out ahead of the body turned side-on (`HandTargets.sideOn`), as the first person's comes to its anchor under the eye. A body with no face to
    // lend keeps the anchor measured from its shoulder (`BODY_HOLD.bowAnchor`)
    const bowString = held?.place ? session.model.parts.string : undefined
    if (bowString && bowRaise > 0) {
      const body = options.bodyHold?.() ?? eyeFrame()
      const face = options.bodySlot?.(side === 'L' ? 'anchorL' : 'anchorR') ?? null
      const anchor = BODY_HOLD.bowAnchor
      const nock = fullDrawNock(current, bowString)
      const at = face
        ? bodyHolder.set(...face.position)
        : bodyHolder.set(side === 'L' ? -anchor[0] : anchor[0], anchor[1], anchor[2]).multiplyScalar(reachScale(body)).applyQuaternion(windFrame.fromArray(body.quaternion)).add(up.set(...body.position))
      hand.position.addScaledVector(at.sub(nock), easeAim(bowRaise))
    }
    // a body holds the gun on itself (its shoulder, its hands): only a gun with no body under it is raised into the eye's view
    lift += ((options.bodyHold?.() ? 0 : liftToKeepInView()) - lift) * Math.min(1, dt * HAND_IN_VIEW.rate)
    if (lift > 1e-4) hand.position.addScaledVector(up.set(0, 1, 0).applyQuaternion(camera.quaternion), lift)
    if (!session.model.parts.draw) windUp({ hand, frame: windFrame.fromArray((options.bodyHold?.() ?? eyeFrame()).quaternion), charge: options.tool?.().charge ?? 0, way: 'body', mirror: side === 'L' })
    hand.updateMatrixWorld(true)
    hangBow(current, held, dt)
    pullFromWall(dt)
  }
  // how far a bow hangs at its bow hand's side while the drawing hand is away (`lowerBow`): 0 held, 1 hanging
  let hanging = 0
  const hangBow = (current: Session, held: Hold | null, dt: number): void => {
    const anchor = held?.place
    const frame = anchor && current.model.parts.drawHook ? (options.supportBodyHold?.() ?? null) : null
    hanging += ((frame && options.handAway?.() === side ? 1 : 0) - hanging) * Math.min(1, dt * BOW_LOWERED.rate)
    if (frame && anchor) lowerBow({ THREE, hand, root: current.model.root, anchor, frame, left: side === 'R', k: hanging })
  }
  const pullFromWall = (dt: number): void => {
    if (!options.contact || !session) return
    ahead.set(0, 0, -1).applyQuaternion(camera.quaternion)
    if (reach === 0) reach = Math.max(0.01, measureReach(session))
    const free = options.contact(camera.position, ahead, WALL_PULL.probe)
    const want = free === null || hanging > 0.5 ? 0 : Math.max(0, Math.min(Math.max(WALL_PULL.max, session.lengthMetres * session.holderScale), reach + WALL_PULL.margin - free))
    pull += (want - pull) * Math.min(1, dt * WALL_PULL.rate)
    if (pull < 1e-4) return
    // drawn back level: along the eye's own ray, a gun held low before an eye looking down at a wall's foot went up over the head
    ahead.y = 0
    hand.position.addScaledVector(ahead, -pull)
    hand.updateMatrixWorld(true)
  }

  /** A revolver's cylinder at the chamber the rule's ammo says, with a head in each chamber that holds a round (`fx/revolver-cylinder.ts`). */
  const drawCylinder = (current: Session, tool: HostTool | undefined, dt: number): void => {
    const parts = current.model.parts
    if (parts.family !== 'revolver' || !parts.chambers) return
    const view = revolverView({ chambers: parts.chambers.length, ammo: tool?.ammo ?? parts.chambers.length, cocked: current.hammerCocked })
    const pulling = tool?.pulling
    const was = current.pulling
    current.pulling = pulling
    if (was !== undefined && was >= DRY_FROM && pulling === undefined && view.fired === parts.chambers.length) current.dryTurns += 1
    if (reloading) current.dryTurns = 0
    const shape = pulling === undefined ? null : pullShape(handgunOf(current.id), pulling)
    // in the pull the trigger has the cylinder: no easing behind it
    current.cylinderStep = drawRevolver(parts, { ...view, step: view.step + current.dryTurns + (shape?.turn ?? 0) }, shape ? null : current.cylinderStep, dt)
    // held back until the shot, whose clip drops it; a dry or lost pull lets it down here
    const hammer = parts.hammer
    if (hammer && shape) hammer.rotation.z = HAMMER_COCKED * shape.turn
    else if (hammer && was !== undefined && !current.hammerCocked && secondsSinceShot > dt) hammer.rotation.z = 0
  }

  /** A gun held in one hand beside another has its stock folded; back in two hands it is as the rule says. */
  const foldStock = (current: Session, tool: HostTool | undefined): void => {
    const move = current.model.parts.stockMove
    if (!move || !stockRig) return
    const want = isOneHand() || tool?.stock === 'collapsed'
    if (want === stockFolded) return
    stockFolded = want
    stockRig.setPartPose('stock', want ? collapsedStockPose(move) : {})
  }

  const glow = (tool: HostTool | undefined): void => {
    if (!session) return
    const heat = (tool?.heat ?? 0) * heatMax
    const level = Math.max(0, Math.min(1, (heat - visual.glowFrom) / visual.glowSpan))
    for (const mesh of session.model.parts.glow) {
      const material = mesh.material as THREE_NS.MeshStandardMaterial
      material.emissive.setRGB(level, 0.2 * level * level, 0.02 * level * level)
      material.emissiveIntensity = 2.2 * level
    }
  }

  const handleShot = (current: Session, event: Extract<HostEvent, { type: 'shot' }>, tool: HostTool): void => {
    secondsSinceShot = 0
    if (event.suppressed !== undefined) current.suppressed = event.suppressed
    else if (tool.suppressed !== undefined) current.suppressed = tool.suppressed
    else current.suppressed = hasSuppressor(tool.attachments ? fittedOf(tool.attachments) : (current.def.fitted ?? []))
    if (tool.underbarrelActive && current.model.parts.uglMuzzle) {
      audio?.launch('grenade', LAUNCH_VOLUME, distance())
      return
    }
    const action = current.def.action
    if (action.kind === 'launcher') {
      // a grenade launcher (the M79) fires no rocket and has no backblast: its grenade is the host's projectile
      const isRocket = current.model.parts.family === 'rocket'
      if (isRocket) launchRocket(heavy(current), options.flyRocket !== false)
      audio?.launch(isRocket ? 'rocket' : 'grenade', LAUNCH_VOLUME, distance())
    }
    if (action.kind !== 'firearm') return
    const caliber = caliberOf(arsenal, current.def)
    if (!caliber) return
    audio?.shot(muzzleEnergy(caliber) * (caliber.pellets ?? 1), current.def.category, { caliber, distance: distance(), space: options.soundSpace?.() ?? 'outdoor', ...(current.suppressed ? { suppressed: true } : {}) })
  }

  return {
    equip,
    unequip: release,
    handle(event, tool) {
      if (event.type === 'explosion' || event.type === 'player' || event.type === 'footfall') return
      if (event.type === 'tool') equip(event.weapon)
      if (!session || !player || event.weapon !== session.id) return
      const current = session
      if (event.type === 'shot') {
        lastShot = clock
        if (current.model.parts.draw) drawAmount = 0
        handleShot(current, event, tool)
      }
      else if (event.type === 'hammer') current.hammerCocked = event.cocked
      else if (event.type === 'reload' && event.phase === 'start') {
        current.nextChamber = 0
        current.hammerCocked = false
        reloading = true
      } else if (event.type === 'reload' && event.phase === 'end') reloading = false
      else if (event.type === 'clear' && event.phase === 'end') current.stuckCase = null
      const worked = bodyGun()?.works === true
      const mechanical = weaponEventOf(event)
      // the clips of the model say when each step of a reload makes its noise (`sound` cues): the rule's stage and feed events would sound it twice
      const cued = mechanical?.type === 'feed' ? feedCued : mechanical?.type === 'reload_stage' && (player.running.some(({ clip }) => clip.events?.some((entry) => entry.type === 'sound')) ?? false)
      if (mechanical && !cued && !(worked && (mechanical.type === 'reload_stage' || mechanical.type === 'feed')) && !(bodyGun()?.fits && ((mechanical.type === 'attachment' && mechanical.action !== 'break') || mechanical.type === 'toggle'))) audio?.event(mechanical)
      const step = toolAnimationStep(event)
      if (!step || (worked && event.type !== 'shot')) return
      const last = step.type === 'play' && step.clip === 'shot' && current.model.parts.family === 'pistol' && tool.ammo === 0
      // a revolver whose hammer a thumb or the pull already has back only drops it
      const fromCock = step.type === 'play' && step.clip === 'shot' && current.model.parts.family === 'revolver' && (current.hammerCocked || doubleActionSecondsOf(handgunOf(current.id)) > 0)
      if (event.type === 'shot') current.hammerCocked = false
      // a lever of three positions goes to safe from the mode it is at, and back to it
      if (event.type === 'safety' && step.type === 'play' && current.model.parts.selectorStep !== undefined) return void player.apply({ ...step, variant: tool.mode })
      player.apply(last ? { ...step, variant: 'last' } : fromCock ? { ...step, variant: 'cocked' } : underbarrelStep(step, tool))
    },
    update(dt) {
      clock += dt
      if (session) {
        place(dt)
        wornRig?.update(options.firstPerson?.() ? null : (options.bodySlot?.('back') ?? null))
        player?.update(dt)
        drawCylinder(session, options.tool?.(), dt)
        const held = heldHold()
        feedHand = session && held && !isOneHand() ? feedRuntime.step({ session, hold: held, running: player?.running ?? [], bodySlot: options.bodySlot, layer: lensLayer < 0 ? 0 : lensLayer }) : null
        drawString(session, dt)
        if (posed.length) {
          hand.updateMatrixWorld(true)
          for (const emit of posed.splice(0)) emit()
        }
        const wantsMagazine = reloading || options.tool?.().reloading === true
        magazineHand += ((wantsMagazine ? 1 : 0) - magazineHand) * Math.min(1, dt * HAND_HOLD.magRate)
        const tool = options.tool?.()
        foldStock(session, tool)
        syncAttachments(session, tool)
        session.attachments?.update()
        glow(tool)
        if (tool && session.def.action.kind === 'flame') {
          if (tool.ammo < lastAmmo) {
            flameJet(heavy(session), dt, session.model.parts.launcherType === 'flame' ? 1 : 0.6)
            // a flamethrower has no shot event: the trigger is down while the fuel burns
            lastShot = clock
          }
          lastAmmo = tool.ammo
        }
        secondsSinceShot += dt
        if (tool && tool.heat !== undefined && tool.heat * heatMax > visual.smokeFrom && secondsSinceShot < visual.smokeSeconds && session.model.parts.muzzle) {
          const smokeLevel = Math.min(1, (tool.heat * heatMax - visual.smokeFrom) / visual.smokeSpan)
          smokeDebt += dt * smokeLevel * SMOKE_WISPS_PER_SECOND
          while (smokeDebt > 1) {
            smokeDebt -= 1
            const k = 0.5 + smokeLevel * SMOKE_THICKNESS_GAIN
            effects.smoke(worldPositionOf(session, session.model.parts.muzzle, new THREE.Vector3()), new THREE.Vector3((random() - 0.5) * 0.015, 0.07 + random() * 0.08, (random() - 0.5) * 0.015), 0.004 * k, 1.2 + random() * 0.6, Math.min(0.18, 0.06 + k * 0.04))
          }
        }
      }
      for (const task of [...tasks]) {
        task.elapsed += dt
        if (task.elapsed < task.delay) continue
        const progress = task.seconds > 0 ? Math.min(1, (task.elapsed - task.delay) / task.seconds) : 1
        task.step(progress, dt)
        if (progress >= 1) {
          task.done?.()
          tasks = tasks.filter((other) => other !== task)
        }
      }
      particles.update(dt)
      ownVfx?.update(dt)
    },
    setCondition(next) {
      condition = next
      if (session) applyCondition(kit, session.model, condition)
    },
    muzzle() {
      const mark = session?.model.parts.muzzle
      if (!session || !mark) return null
      hand.updateMatrixWorld(true)
      const at = worldPositionOf(session, mark, muzzleAt)
      if (lens) toWorldLens(camera, at, worldFovOf(), lens.fov)
      const along = muzzleAlong.set(1, 0, 0).applyQuaternion(session.model.root.getWorldQuaternion(rootQuaternion)).normalize()
      const kind = session.def.action.kind
      const pose = { position: [at.x, at.y, at.z] as Vec3, direction: [along.x, along.y, along.z] as Vec3, drawsFlash: kind === 'firearm' || kind === 'launcher' }
      // a bow's nock, where the hand puts an arrow it holds (a crossbow's string is cocked first: none)
      const { string, draw, drawn } = session.model.parts
      if (!string || !draw || drawn === 'loaded') return pose
      // where the hands are drawn (the first-person layer's own space): the hand and what it holds go there, drawn with the same lens
      const nock = worldPositionOf(session, string, nockAt)
      return { ...pose, loadAt: [nock.x, nock.y, nock.z] }
    },
    heldObject: () => (session ? hand : null),
    handTargets() {
      const held = heldHold()
      if (!session || !held || bodyGun()) return null
      hand.updateMatrixWorld(true)
      // the hold of the gun, with no hand away at the body: the span below keeps the supporting hand within reach of the grip, not of a hand fetching a round from the belt
      const targets = targetsOf(THREE, held, session.model.root.getWorldQuaternion(rootQuaternion), feedHand ? 0 : magazineHand, held.works ? workWeights(held.works, player?.running ?? []) : undefined)
      // a gun lowered to be reloaded is not held up before the eye: the arms reach it with no view bend (the Remington's left palm stood 3 cm off its pump through the reload)
      if (targets.slideL?.heldUp && options.tool?.().reloading) targets.slideL = { ...targets.slideL, heldUp: false }
      const trigger = session.model.parts.trigger
      // a gun carried at the hip fires by the thumb on its spade grip: the whole hand, the index too, closes on the handle; any other gun: the index finger of the hand that holds it, on its trigger
      if (session.model.parts.carry === 'hip') targets.fingers = { index: 1 }
      else if (trigger) {
        const index = { index: indexCurl(trigger.rotation.z - triggerRest, clock - lastShot) }
        if (side === 'R') targets.fingers = index
        else targets.fingersL = index
      }
      // a bow's draw hand hooks its string (a Mediterranean draw): the fingers take the hook, not a fist closed round whatever is in the hand; a left-handed archer draws with the left
      if (session.model.parts.drawHook) {
        if (side === 'R') targets.fingers = { hook: true }
        else targets.fingersL = { hook: true }
        // raised to draw, the archer stands side-on: the bow arm's shoulder toward the target, the head turned to it
        targets.sideOn = easeAim(bowRaise)
      }
      // a drawn bow keeps the string hand at the string, as far from the bow hand as the draw takes it
      const reined = session.model.parts.draw ? targets : limitSupportSpan(targets, side)
      // the span only keeps a hand on the gun within reach of the grip: a hand that goes to the body for a magazine or a round goes where the body is, and the other keeps its hold
      const placed = feedHand ? { ...reined, [feedHand.hand]: feedHand.pose } : reined
      return placed
    },
    supportTarget() {
      // the other hand on the magazine well: the place the supporting hand of a two-hand hold takes for a new magazine (mirrored for the left hand's gun)
      const anchor = hold?.leftMagazine ?? hold?.left ?? null
      if (!session || !anchor) return null
      hand.updateMatrixWorld(true)
      return poseOf(side === 'L' ? mirrorAnchor(anchor, hold?.mirrorPlane, hold?.mirrorAt) : anchor, session.model.root.getWorldQuaternion(rootQuaternion))
    },
    get inHand() {
      return session?.id ?? null
    },
    get clips() {
      return (player?.running ?? []).map(({ name, clip }) => ({ name, seconds: clip.duration }))
    },
    get casings() {
      return particles.count('casing')
    },
    get magazines() {
      return particles.count('magazine')
    },
    clearLoose() {
      particles.clear()
    },
    dispose() {
      release()
      particles.dispose()
      ownVfx?.dispose()
      hand.removeFromParent()
      rocketLight?.removeFromParent()
      rocketLight?.dispose()
    },
  }
}
