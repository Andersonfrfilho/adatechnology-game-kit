import type * as THREE_NS from 'three'
import type { GunshotSpace } from './audio/gunshot'
import { DEFERRED_PRIORITY, DEFERRED_QUEUE_ID, FIRST_PERSON_LAYER, HAND_FIST } from '@adatechnology/game-contracts'
import type { BlowPhases, DeferredQueue, DeferredQueueOptions, EffectSink, HandPose, ReachTrial, ReachTrialOf, HandSeat, HandTargets, HoldFrame, HostEvent, HostLiquid, HostTool, MuzzlePose, ToolHand, Vec3 } from '@adatechnology/game-contracts'
import type { SeamWorld } from '@adatechnology/game-physics'
import type { LightBudget, RenderPools } from '@adatechnology/game-render-three'
import { createRng, meleeFamilyOf, meleeGripOf, muzzleEnergy } from '@adatechnology/game-weapons'
import type { Arsenal, WeaponDef } from '@adatechnology/game-weapons'
import type { CuePlayed, WeaponAudio } from './audio'
import type { SoundProfile } from './audio/reload-sounds'
import { createLayers } from './fx/layers'
import { EJECT_SCATTER, ejectDirection } from './models/eject-port'
import type { FxLayers } from './fx/layers'
import type { AttachmentModelRegistry, LaserRaycast } from './models/attachments/types'
import { IN_HAND_NODE_NAME } from './laser-raycast'
import { BODY_HOLD, createEyeFrame, placeOnBody, placeStowed, reachScale } from './fx/body-hold'
import { VIEW_HOLD, placeInView } from './fx/view-hold'
import { restOnBody } from './fx/rest-hold'
import { createStrikeBlow } from './fx/strike-blow'
import { createWindUp } from './fx/wind-up'
import { createTargetsScratch, handedHold, holdOfProp, oneHandAtBase, oneHandHold, restedHold, targetsInto, targetsOf } from './fx/hand-hold'
import type { HandAnchor, Hold, RestedHold } from './fx/hand-hold'
import { TOOL_MOTIONS, edgeLeadRoll, mirrorToolMotion, sampleToolMotion, sampleToolSpin } from './fx/tool-motion'
import type { ToolMotion } from './fx/tool-motion'
import type { ItemModels } from './item-models'
import { BODY_ACTIONS } from './props'
import { buildWeaponModel } from './weapon-item-model'
import { handModelOf } from './hand-model'
import { createWickFire } from './fx/wick-fire'
import { vesselLiquidOf } from './fx/vessel-liquid'
import { createRagLighting } from './fx/rag-lighting'

/** How far from the shoulder pocket of the body (`bodyHold`) the hand reaches with a tool in a blow, metres of a grown body (scaled by the body's arm reach, `reachScale`). */
export const TOOL_REACH = 0.47
/** The most rounds of pulling a tool in two hands toward each shoulder in turn (`keepInReach`); they settle in two or three. */
export const REACH_PASSES = 6
/** Passes of asking the arms for the working grip's turn through a blow in two hands (`askTheArm`): each turn moves the support grip the chest turns toward. */
const ARM_PASSES = 3
/**
 * The head a tool on the body keeps clear of (`clearOfHead`): its middle from the working shoulder's pocket (the other side, up, a little ahead; metres of a grown body, in the body's
 * yaw frame, mirrored for the left shoulder) and how far from it the tool's length keeps, with the tool's own half-thickness added.
 */
export const HEAD_CLEAR = { fromPocket: [-0.175, 0.305, -0.01], radius: 0.19 } as const
/** The most of a tool's half-thickness counted around its length: an axe's bit or a cleaver's blade reach out on one side only. */
const TOOL_RADIUS_MAX = 0.07

export interface BoxFxOptions extends WeaponFxOptions {
  /** The tool as a body holds it, when one draws it: the prop is then not drawn a second time (`WeaponFxHands.bodyGun`). */
  bodyGun?: (weapon: string) => { readonly model: THREE_NS.Object3D } | null
}

export interface WeaponFxOptions {
  /** The item models of game-items-three (`itemModels` there) that draw the weapons the gallery did not model; default `itemModels` there (deprecated: pass it). */
  items?: ItemModels
  THREE: typeof THREE_NS
  scene: THREE_NS.Scene
  camera: THREE_NS.Camera
  arsenal: Arsenal
  /** Height things rest on at (x, z): casings and magazines land there. */
  groundAt: (x: number, z: number) => number
  /** Sounds (`createWeaponAudio`); null or absent: silent. */
  audio?: WeaponAudio | null
  /** Seed of the scatter of the effects of the gallery models. */
  seed?: number
  /** The rocket of a launcher flies out of the viewmodel along the barrel (default true). A host that draws the projectile itself (the test room does) sets it to false, so one round flies, not two. */
  flyRocket?: boolean
  /** The tool as it is now (barrel heat, fuel burning). */
  tool?: () => HostTool
  /** Wear of the weapon: `new`, `used`, `worn` or `rusty`. */
  condition?: string
  /** What is drawn: read at the moment of each event, so the bench can change it live. */
  layers?: FxLayers
  /** Metres between the shooter and the listener, for the distance muffling of the shot sound (default 0). */
  soundDistance?: () => number
  /** Whether shots are in a room or in the open (the gunshot tail). Default outdoor. */
  soundSpace?: () => GunshotSpace
  /** The floor material under a point, for the sound of a case landing there. Default concrete. */
  surfaceAt?: (x: number, z: number) => string | undefined
  /** Told at every sound cue of a reload clip, at the moment the clip says it (also with no audio): the weapon, the cue id and the profile it sounds with. */
  onSound?: (cue: { weapon: string; cue: string; profile: SoundProfile; played?: CuePlayed }) => void
  /** Builders of accessory models that replace or add to the ones the kit ships (by the `model` of the accessory). */
  attachmentModels?: AttachmentModelRegistry
  /** How far a laser beam goes from a point along a direction (metres), or null when it hits nothing: the dot lands where it ends. */
  raycast?: LaserRaycast
  /** The host's physics world (`@adatechnology/game-physics`): the casings ejected by the models the gallery drew are bodies of it, rolling and sleeping as the engine decides (the host's loop steps it); the generic archetypes of this file and a host without it keep the gallery's own bounce. */
  physics?: SeamWorld
  /** Where the world is (distance from a point along a direction to the first surface, or null): the weapon in the hands comes back from a wall it would go through. */
  contact?: LaserRaycast
  /** Where the body holds the tool (`ModuleHost.holdFrame`): third person draws it there at its real size. */
  bodyHold?: () => HoldFrame | null
  /** The places of the body (`ModuleHost.bodySlot`): a pack the body wears (the tanks of a flamethrower) hangs on its `back` while the gun is in the hands, and a reload takes the new magazine or round from its pouch. */
  bodySlot?: (slot: string) => HandPose | null
  /** Where the crosshair is on (`ModuleHost.aimTarget`): the bore of the gun in the hands is turned onto it, in every view; without it the bore stays parallel to the aim. */
  aimTarget?: () => Vec3 | null
  /** Where the body holds a tool in the left hand (`ModuleHost.holdFrame('L')`), for the left hand's weapon with a weapon in each hand; without it, a body's left shoulder under the eye. */
  leftBodyHold?: () => HoldFrame | null
  /**
   * Where the body's other shoulder is (`ModuleHost.holdFrame` of the support hand: the left for a right-handed hold, the right for a left-handed one), so a blow keeps a tool in two
   * hands within the support arm's reach too (`keepInReach`). Without it only the working arm's reach is kept.
   */
  supportBodyHold?: () => HoldFrame | null
  /**
   * Where the body's arms would bring each hand for these targets now (`ModuleHost.trialReach`): through a blow of a tool in two hands in the third person, the tool is turned about the
   * working grip by what that wrist and forearm cannot give, before the body reaches. Without it the host's `seat` turns it after the reach. A family blow is decided on the body's
   * trials of its moments (the chest it will have then) and held at its impact as the drawn arm holds it there (`createStrikeBlow`).
   */
  trialReach?: (targets: HandTargets, who?: ReachTrialOf) => ReachTrial | null
  /** The phases of the body's attack clip (`ModuleHost.strikePhases`): a blow of a held melee tool is decided before the attack asks it, with them. */
  strikePhases?: (clipId: string) => BlowPhases | null
  /** Registers a deferred queue with the host's frame budget (`ModuleHost.defer`): where the next blow lands is decided there while the tool is held up. */
  defer?: (queue: DeferredQueue, options: DeferredQueueOptions) => () => void
  /** The player is left-handed (their choice): the tool in the hands is held by the left hand on the grip and the right supporting, the mirror image of the right-handed hold. Default false. */
  leftHanded?: boolean
  /** Whether the view is the player's own eye: the gallery's guns are then framed in the view (`VIEW_HOLD`) instead of held on the body. */
  firstPerson?: () => boolean
  /** The lens the host draws the first-person layer with (`ModuleHost.setViewmodelFov`): the gun in the hands sets the one of its family, and null when it leaves the view. */
  viewmodelFov?: (degrees: number | null) => void
  /** How far the gun is brought to the eye, 0 at the hip to 1 aimed down the sights. */
  aim?: () => number
  /** How the body moves, for the bob of the step and the sway of the gun in the view. */
  motion?: () => { readonly speed: number; readonly running: boolean }
  /** The host's effects: the muzzle flash, smoke, backblast and flame jet of the gallery models are recipes it plays; without it the viewmodel makes a world of its own for them. */
  effects?: EffectSink
  /** The host's liquids (`ModuleHost.holdLiquid`): what a weapon is filled with (a molotov's fuel) is drawn in its vessel while it is in the hand. */
  holdLiquid?: (object: THREE_NS.Object3D, liquid: HostLiquid) => () => void
  /** The most casings and magazines alive at once (`host.particleLimit`), read at each spawn; without it the viewmodel keeps a cap of its own. */
  particleLimit?: () => number | undefined
  /** The host's light budget (`host.lights`): the rocket in flight and the weapon light ask it for a light; without it they create lights of their own (deprecated, removed in the next major). */
  lights?: LightBudget
  /** The host's pools (`host.pools`): the burning droplets and the ground flames of a flamethrower take their geometry and material from them; without them each makes its own (deprecated, removed in the next major). */
  pools?: RenderPools
  /** The hand this presentation draws the tool in (default `R`); `L` is the left hand's tool with a tool in each hand (`HostTool.offHand`): held out to the left, the hand on the mirror of the grip. */
  hand?: ToolHand
  /** True while the other hand holds a tool of its own: the tool is held in this hand alone, out to its side, and never brought to the eye. */
  oneHand?: () => boolean
}

/** The weapon in the hands, its fire and reload motion, ejected casings and dropped magazines, and their sounds. */
export interface BoxFx {
  /** Feed every tool event of the host, with the tool as it is after the event. */
  handle(event: HostEvent, tool: HostTool): void
  update(dt: number): void
  /** Takes the weapon out of the hands. */
  unequip(): void
  /** Weapon shown in the hands, or null. */
  readonly inHand: string | null
  /** Where the hands take the prop now (world space): the right around its handle, the left under the barrel of a long gun; null with nothing in the hands. */
  handTargets(): HandTargets | null
  /** The prop as drawn in the hands (the node the hands close their fingers on), or null with nothing in the hands. */
  heldObject(): THREE_NS.Object3D | null
  /** The hands as the arms really took them (`HandSeat` of game-contracts): a tool rigid in the hand (a blade, a club, a spanner) goes with its hand; an aimed one keeps its aim. */
  seat(reached: Parameters<HandSeat>[0]): boolean
  /** Where the other hand goes to change this tool's magazine with a tool in each hand; the props have no magazine well drawn: null. */
  supportTarget(): HandPose | null
  /** The front end of the tool in the hands (world space) where its shot, flame or foam leaves, and the way it points; null for a tool with none (a blade, a bare hand). This presentation draws no muzzle flash. */
  muzzle(): MuzzlePose | null
  /** Blows begun with the decision made before the attack, and blows decided at it (`StrikeBlow.decisions`). */
  blowDecisions(): { readonly prepared: number; readonly late: number; readonly beginMs: number }
  /** Casings and magazines currently on the floor or in the air. */
  readonly casings: number
  readonly magazines: number
  /** Takes every casing and magazine off the floor and out of the world. */
  clearLoose(): void
  dispose(): void
}

/**
 * Tools that sit rigid in the fist and are not aimed: the hand that holds one decides where it is, so it never turns loose in a hand the arm could not turn all the way. A throwable
 * (a bottle, a grenade) is one: carried upright in the fist at rest as a hammer is, its top up; placed as an aimed gun, it lay level ahead along the aim.
 */
const RIGID_IN_HAND: ReadonlySet<string> = new Set(['melee', 'tool', 'throwable'])
/** The share of a blow at its start and its end in which the tool goes from the hand's rest to the ready placement of the clip and back. */
const BLOW_EASE = 0.2
/** How much of the ready placement a blow uses at `t` (0..1 of its time): 0 at the ends, 1 through its middle, eased. */
export const blowWeight = (t: number): number => {
  const k = Math.max(0, Math.min(1, Math.min(t, 1 - t) / BLOW_EASE))
  return k * k * (3 - 2 * k)
}
/** A hand this close to its grip (m, radians) is on it: the tool stays and the arms are not asked again. */
const SEAT_STILL = { distance: 1e-4, angle: 1e-4 } as const
/** Seconds the tool takes in the first person's view from its rest into a blow and back (`easeInView`), as long as the arms do: over before the strike starts. */
const VIEW_EASE = 0.16
/** Weapons that throw the spent case out on every shot, unless they keep it in the chamber until opened (`keepsCasesUntilOpened`). */
const EJECTS_ON_SHOT = new Set(['pistol', 'smg', 'carbine', 'rifle', 'sniper', 'shotgun'])
/** A revolver keeps its spent cases in the cylinder and a break action in its chambers until the reload opens them: then they fall out. */
const keepsCasesUntilOpened = (weapon: WeaponDef): boolean => weapon.category === 'revolver' || (weapon.action.kind === 'firearm' && weapon.action.modes.includes('break'))
/** A manual action worked after each shot (a pump, a bolt, a lever): the sound of the cycle. */
const cyclesByHand = (weapon: WeaponDef): boolean => weapon.action.kind === 'firearm' && weapon.action.modes.some((mode) => mode === 'pump' || mode === 'bolt' || mode === 'lever')
/** What leaves from the front end of the tool: a shot, a flame, a jet of heat, the foam of an extinguisher. */
const SPOUTS: ReadonlySet<string> = new Set(['firearm', 'flame', 'heat', 'extinguisher'])
/** Weapons whose reload drops a magazine. */
const DROPS_MAGAZINE = new Set(['pistol', 'smg', 'carbine', 'rifle', 'sniper'])
// a bow, a crossbow or a tool has no calibre: about a small handgun round
const FALLBACK_ENERGY = 300
const MAX_CASINGS = 120
const MAX_MAGAZINES = 12
const LIFETIME_S = 25
const GRAVITY = 9.81

interface Body {
  mesh: THREE_NS.Mesh
  velocity: THREE_NS.Vector3
  spin: THREE_NS.Vector3
  radius: number
  age: number
  resting: boolean
  bounces: number
  kind: 'casing' | 'magazine'
}

/** The presentation of a weapon the gallery did not draw (the generic archetypes): a low-poly prop in the hands, a dip on reload and a casing per shot. */
/** The box (model space) of a model's vertices past `fromX` along its length: the far end that a tool's head or barrel is. */
const farQuarterOf = (THREE: typeof THREE_NS, model: THREE_NS.Object3D, fromX: number): THREE_NS.Box3 => {
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  model.updateMatrixWorld(true)
  const toModel = new THREE.Matrix4().copy(model.matrixWorld).invert()
  model.traverse((node) => {
    const position = (node as THREE_NS.Mesh).isMesh ? (node as THREE_NS.Mesh).geometry.getAttribute('position') : undefined
    if (!position) return
    const toHere = new THREE.Matrix4().multiplyMatrices(toModel, node.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(toHere)
      if (point.x >= fromX) box.expandByPoint(point)
    }
  })
  return box
}

export function createBoxFx(options: BoxFxOptions): BoxFx {
  const { THREE, scene, camera, arsenal, groundAt } = options
  const audio = options.audio ?? null
  // the SDK's fire on a lit rag in the hand (a molotov's), from the rag's catching to the throw
  const wickFire = createWickFire(THREE, {
    effects: () => options.effects,
    flameOf: (weapon) => {
      const action = arsenal.weapons.get(weapon)?.action
      return action?.kind === 'throwable' && action.explosive !== undefined ? arsenal.explosives.get(action.explosive)?.ignition : undefined
    },
  })
  const random = createRng(options.seed ?? 1)
  const layers = options.layers ?? createLayers()
  const onBody = (): { readonly model: THREE_NS.Object3D } | null => (inHand ? (options.bodyGun?.(inHand) ?? null) : null)
  const bodies: Body[] = []
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.8, roughness: 0.35 })
  const shell = new THREE.MeshStandardMaterial({ color: 0xa8322b, roughness: 0.6 })
  const steel = new THREE.MeshStandardMaterial({ color: 0x2f3237, metalness: 0.5, roughness: 0.5 })
  const hand = new THREE.Group()
  hand.name = IN_HAND_NODE_NAME
  scene.add(hand)
  let model: THREE_NS.Object3D | null = null
  let inHand: string | null = null
  let def: WeaponDef | null = null
  let hold: Hold | null = null
  let kick = 0
  // the motion the tool is making (a shovel's shovelful), and how far through it
  // `roll`: the turn about the tool's length that has a blade's edge lead the blow (`edgeLeadRoll`), taken in as the blow leaves the rest (`blowWeight`)
  // `phases`: the body clip's strike, impact and recover seconds the host sent with the blow (`HostEvent` `motion`), null for a motion without a body clip (a shovelful)
  let motion: { readonly clip: ToolMotion; elapsed: number; readonly duration: number; readonly roll: number; readonly phases: BlowPhases | null } | null = null
  /**
   * Puts the tool where its motion has it now, from where it is held: the offset in `frame` (the view in first person; the body's own yaw frame in third,
   * so down is down whatever the camera looks at), the turn about the grip.
   */
  const applyMotion = (frame: THREE_NS.Quaternion, turnFrame: THREE_NS.Quaternion | null = null): void => {
    if (!motion) return
    const at = sampleToolMotion(motion.clip, motion.elapsed / motion.duration)
    // a motion turned about the grip keeps the holding hand where the turn found it; the offset then moves both
    const anchor = motion.clip.pivot === 'grip' ? heldAnchor(heldHold()) : null
    if (anchor) {
      hand.updateMatrixWorld(true)
      anchor.part.localToWorld(gripBefore.copy(anchor.offset))
    }
    q.setFromEuler(new THREE.Euler(at.turn[0], at.turn[1], at.turn[2]))
    // the clip's turns are about the axes of the placement the clip was made for; a tool resting where the hand rests (`restSeat`) is turned about those, not about its own
    if (turnFrame) hand.quaternion.premultiply(q.premultiply(turnFrame).multiply(q2.copy(turnFrame).invert()))
    else hand.quaternion.multiply(q)
    // a blade turned about its length (the placement's z) so its edge leads; the hands, closed with the knuckles toward the edge, turn with it
    if (motion.roll) hand.quaternion.multiply(q.setFromAxisAngle(alongTool, motion.roll * blowWeight(motion.elapsed / motion.duration)))
    if (anchor) {
      hand.updateMatrixWorld(true)
      hand.position.add(gripBefore.sub(anchor.part.localToWorld(gripAfter.copy(anchor.offset))))
    }
    hand.position.add(v.set(at.offset[0], at.offset[1], at.offset[2]).applyQuaternion(frame))
  }
  const inView = { drawn: false, blow: false, share: 0, at: new THREE.Vector3(), grip: new THREE.Vector3(), turn: new THREE.Quaternion(), fromGrip: new THREE.Vector3(), fromTurn: new THREE.Quaternion(), round: new THREE.Quaternion() }
  /** The support hand on the tool (its hollow and its turn, in the tool's own space) as it was asked last, and as it was when `inView` last changed; `known` once asked. */
  const supportInView = { known: false, easing: false, place: new THREE.Vector3(), turn: new THREE.Quaternion(), fromPlace: new THREE.Vector3(), fromTurn: new THREE.Quaternion(), round: new THREE.Quaternion() }
  /**
   * The share `share` of `turn`, in it, the way round it had last (`round`, its own keeper): the blow goes on meanwhile, and where it comes past half a turn from where the tool was,
   * the shorter way is the other one, and the tool and the hand on it went over to it in a frame.
   */
  const partOfTurn = (turn: THREE_NS.Quaternion, round: THREE_NS.Quaternion, share: number): THREE_NS.Quaternion => {
    if (turn.dot(round) < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
    round.copy(turn)
    const sine = Math.hypot(turn.x, turn.y, turn.z)
    if (sine < 1e-9) return turn.identity()
    const half = Math.atan2(sine, turn.w) * share
    const part = Math.sin(half) / sine
    return turn.set(turn.x * part, turn.y * part, turn.z * part, Math.cos(half))
  }
  /**
   * The support hand goes along the haft over the same time (`easeInView`): a blow holds it where its arm reaches, the rest where it was authored. In the tool's own space (the view
   * moves the tool inside `hand`) and by the hollow of the closed fist, which is on the haft at both ends and so all the way, however the hand turns round it. Written into `pose`.
   */
  const easeSupport = (tool: THREE_NS.Object3D, pose: { position: [number, number, number]; quaternion: [number, number, number, number] }, fist: { readonly along: number; readonly depth: number }): void => {
    const { place, turn, fromPlace, fromTurn } = supportInView
    q2.fromArray(pose.quaternion)
    tool.worldToLocal(place.set(fist.along, -fist.depth, 0).applyQuaternion(q2).add(v.fromArray(pose.position)))
    turn.copy(tool.getWorldQuaternion(q)).invert().multiply(q2)
    if (supportInView.easing && inView.share > 0) {
      const away = inView.share * inView.share * (3 - 2 * inView.share)
      place.lerp(fromPlace, away)
      turn.multiply(partOfTurn(seatTurn.copy(turn).invert().multiply(fromTurn), supportInView.round, away))
      q.multiply(turn).toArray(pose.quaternion)
      tool.localToWorld(v.copy(place)).sub(v2.set(fist.along, -fist.depth, 0).applyQuaternion(q)).toArray(pose.position)
    }
    supportInView.known = true
  }
  /**
   * A blow has the tool where the body's arm holds it, and the view's rest is the camera's, a hold that arm does not have: taken from the one to the other in the frame the blow began
   * or ended, the tool and both hands turned up to 67°. The tool goes over `VIEW_EASE` from where the view last had it, turned about its grip. `blow`: the blow places it this frame.
   */
  const easeInView = (blow: boolean, dt: number): void => {
    const { grip, turn, at, fromGrip, fromTurn } = inView
    const anchor = heldAnchor(heldHold())
    hand.updateMatrixWorld(true)
    if (anchor) anchor.part.localToWorld(at.copy(anchor.offset))
    else at.copy(hand.position)
    if (inView.drawn && blow !== inView.blow) {
      inView.share = 1
      fromGrip.copy(grip)
      fromTurn.copy(turn)
      supportInView.easing = supportInView.known
      supportInView.fromPlace.copy(supportInView.place)
      supportInView.fromTurn.copy(supportInView.turn)
      // the shorter way as it sets out
      inView.round.identity()
      supportInView.round.identity()
    }
    inView.drawn = true
    inView.blow = blow
    if (inView.share > 0) {
      inView.share = Math.max(0, inView.share - dt / VIEW_EASE)
      const away = inView.share * inView.share * (3 - 2 * inView.share)
      seatTurn.copy(camera.quaternion).multiply(fromTurn).multiply(seatAsked.copy(hand.quaternion).invert())
      turnAboutGrip(partOfTurn(seatTurn, inView.round, away))
      v.copy(fromGrip).applyQuaternion(camera.quaternion).add(camera.position).sub(at).multiplyScalar(away)
      hand.position.add(v)
      at.add(v)
    }
    grip.copy(at).sub(camera.position).applyQuaternion(turn.copy(camera.quaternion).invert())
    turn.multiply(hand.quaternion)
  }
  /** Turns the tool by `turn` (world) about the grip of the hand that holds it: the grip stays where it is. */
  const turnAboutGrip = (turn: THREE_NS.Quaternion): void => {
    const anchor = heldAnchor(heldHold())
    hand.updateMatrixWorld(true)
    if (anchor) anchor.part.localToWorld(gripBefore.copy(anchor.offset))
    else gripBefore.copy(hand.position)
    hand.quaternion.premultiply(turn)
    hand.updateMatrixWorld(true)
    if (anchor) hand.position.add(gripBefore.sub(anchor.part.localToWorld(gripAfter.copy(anchor.offset))))
    hand.updateMatrixWorld(true)
  }
  /**
   * A blow of a tool in two hands asks the working grip only for the turns its arm gives (`trialReach`: the forearm's twist and the wrist's bend, each in its range): the tool is turned
   * about that grip by what the arm falls short of, and kept in both arms' reach again. Seated after the reach instead (`seat`), that turn came after the support hand had been
   * brought to the shaft and swung the far end off it (58 to 113 degrees through a pickaxe's or an axe's blow, the left palm 3 cm off the haft). A few passes: the turn moves the
   * support grip, and the chest turns toward it.
   */
  const askTheArm = (body: HoldFrame, held: Hold): void => {
    const ask = options.trialReach
    if (!ask || !model) return
    for (let pass = 0; pass < ARM_PASSES; pass++) {
      hand.updateMatrixWorld(true)
      const targets = targetsInto(held, model.getWorldQuaternion(q2), askScratch)
      const asked = targets[side]
      const gave = ask(targets)?.[side]
      if (!asked || !gave) return
      seatTurn.fromArray(gave.quaternion).multiply(seatAsked.fromArray(asked.quaternion).invert())
      if (2 * Math.acos(Math.min(1, Math.abs(seatTurn.w))) < SEAT_STILL.angle) return
      turnAboutGrip(seatTurn)
      keepInReach(body)
    }
  }
  const reachScratch = {
    point: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), grip: new THREE.Vector3(), along: new THREE.Vector3(), haft: new THREE.Vector3(),
    toShoulder: new THREE.Vector3(), shoulder: new THREE.Vector3(), axis: new THREE.Vector3(), turn: new THREE.Quaternion(), segment: new THREE.Line3(),
  }
  /**
   * Where the support hand may close on the tool nearest `shoulder` (world): the nearest point of the shaft it slides along (`Hold.slideLeft`), or its grip on a tool without one.
   */
  const supportPoint = (held: Hold, support: NonNullable<Hold['right']>, shoulder: THREE_NS.Vector3, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    const shaft = held.slideLeft
    if (!shaft) return support.part.localToWorld(out.copy(support.offset))
    const { segment, from, to } = reachScratch
    segment.set(shaft.part.localToWorld(from.copy(shaft.from)), shaft.part.localToWorld(to.copy(shaft.to)))
    return segment.closestPointToPoint(shoulder, true, out)
  }
  /** Moves the tool by the least that brings `at` (world, on the tool) within `within` of `from`; answers whether it had to. */
  const pull = (at: THREE_NS.Vector3, from: THREE_NS.Vector3, within: number): boolean => {
    const away = at.sub(from)
    const distance = away.length()
    if (distance <= within) return false
    hand.position.sub(away.multiplyScalar(1 - within / distance))
    hand.updateMatrixWorld(true)
    return true
  }
  /**
   * On the body a motion never takes a grip farther from its shoulder than that arm reaches, so both hands stay on the tool through the whole blow: the working grip from the working
   * shoulder (`bodyHold`) and, on a tool in two hands, the nearest point of the shaft the support hand slides on from the other one (`supportBodyHold`), each arm's reach scaled by
   * its length. The tool goes the least way that puts both in reach (alternating, each pull the shortest for its own arm); where they are too far apart for both shoulders at once,
   * it turns about the working grip just enough to bring the shaft into the support arm's reach. A pickaxe swung on the body put its haft past the left arm's reach and the left
   * palm 3.4 cm off it.
   */
  const keepInReach = (body: HoldFrame): void => {
    const held = heldHold()
    const working = heldAnchor(held)
    if (!held || !working) return
    const { point, grip, along, haft, toShoulder, shoulder, axis, turn } = reachScratch
    const reach = TOOL_REACH * reachScale(body)
    const workingShoulder = shoulder.set(body.position[0], body.position[1], body.position[2])
    hand.updateMatrixWorld(true)
    const supportFrame = isOneHand() ? null : (options.supportBodyHold?.() ?? null)
    const support = supportFrame ? supportAnchor(held) : null
    if (!support || !supportFrame) {
      pull(working.part.localToWorld(grip.copy(working.offset)), workingShoulder, reach)
      return
    }
    const supportJoint = supportFrame.joint ?? supportFrame.position
    const supportShoulder = toShoulder.set(supportJoint[0], supportJoint[1], supportJoint[2])
    // the support hand slides along the shaft (game-characters-three's arm reach): the shaft is out of its reach only past the stretched arm, from the shoulder's joint
    const supportReach = supportFrame.reach ?? BODY_HOLD.reach
    for (let pass = 0; pass < REACH_PASSES; pass++) {
      const movedWorking = pull(working.part.localToWorld(grip.copy(working.offset)), workingShoulder, reach)
      const movedSupport = pull(supportPoint(held, support, supportShoulder, point), supportShoulder, supportReach)
      if (!movedWorking && !movedSupport) return
    }
    pull(working.part.localToWorld(grip.copy(working.offset)), workingShoulder, reach)
    // the shaft still out of the support arm's reach with the working grip in its own: turn the tool about the working grip toward the support shoulder by the least angle that
    // brings it in (law of cosines on the haft from the working grip to that nearest point, and the line from the working grip to the shoulder)
    working.part.localToWorld(grip.copy(working.offset))
    haft.copy(supportPoint(held, support, supportShoulder, point)).sub(grip)
    axis.copy(supportShoulder).sub(grip)
    const a = haft.length()
    const b = axis.length()
    if (a < 1e-6 || b < 1e-6) return
    const now = Math.acos(Math.max(-1, Math.min(1, along.copy(haft).normalize().dot(axis.normalize()))))
    const needed = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - supportReach * supportReach) / (2 * a * b))))
    if (now <= needed) return
    axis.crossVectors(haft, axis)
    if (axis.lengthSq() < 1e-12) return
    turnAboutGrip(turn.setFromAxisAngle(axis.normalize(), now - needed))
  }
  const headScratch = { head: new THREE.Vector3(), back: new THREE.Vector3(), front: new THREE.Vector3(), along: new THREE.Vector3(), axis: new THREE.Vector3(), turn: new THREE.Quaternion(), yaw: new THREE.Quaternion(), euler: new THREE.Euler() }
  /**
   * A tool on the body never passes through the head (`HEAD_CLEAR`): where its length comes nearer the head's middle than the head and the tool's thickness allow, it turns about the
   * working grip away from the head by the least angle that clears it. Going back from a bat's follow-through over the left shoulder to the rest before the chest, the barrel was
   * blended straight through the face.
   */
  const clearOfHead = (body: HoldFrame): void => {
    const working = heldAnchor(heldHold())
    if (!model || !working) return
    const { head, back, front, along, yaw, euler } = headScratch
    const scale = reachScale(body)
    yaw.setFromEuler(euler.set(0, euler.setFromQuaternion(yaw.set(...body.quaternion), 'YXZ').y, 0, 'YXZ'))
    head.set(side === 'L' ? -HEAD_CLEAR.fromPocket[0] : HEAD_CLEAR.fromPocket[0], HEAD_CLEAR.fromPocket[1], HEAD_CLEAR.fromPocket[2]).multiplyScalar(scale).applyQuaternion(yaw)
    head.add(v.set(...body.position))
    hand.updateMatrixWorld(true)
    const grip = working.part.localToWorld(gripBefore.copy(working.offset))
    model.localToWorld(back.copy(backOf))
    model.localToWorld(front.copy(frontOf))
    along.copy(front).sub(back)
    const length = along.length()
    if (length < 1e-6) return
    along.divideScalar(length)
    // the nearest point of the tool's length to the head: none clears when it is far enough
    const share = Math.max(0, Math.min(length, v2.copy(head).sub(back).dot(along)))
    const nearest = v2.copy(back).addScaledVector(along, share)
    const far = front.distanceTo(grip) >= back.distanceTo(grip) ? front : back
    if (nearest.distanceTo(head) < (HEAD_CLEAR.radius + toolRadius) * scale) awayFromHead(head, grip, far, (HEAD_CLEAR.radius + toolRadius) * scale, yaw)
    // the bulk at the far end (a sledge's head, a bat's barrel) is thicker than the length's line allows for
    model.localToWorld(front.copy(endOf))
    if (front.distanceTo(head) < (HEAD_CLEAR.radius + endRadius) * scale) awayFromHead(head, grip, front, (HEAD_CLEAR.radius + endRadius) * scale, yaw)
  }
  /** Turns the tool about the grip so the way from the grip to a point of it passes the head at `clearance`, by the least angle. */
  const awayFromHead = (head: THREE.Vector3, grip: THREE.Vector3, point: THREE.Vector3, clearance: number, yaw: THREE.Quaternion): void => {
    const { along: way, axis, turn } = headScratch
    // from the grip, the angle between the way to that point past the head and the head; turned out to the angle at which it clears
    const toHead = v2.copy(head).sub(grip)
    const distance = toHead.length()
    if (distance <= clearance) return
    way.copy(point).sub(grip)
    const now = way.angleTo(toHead)
    const needed = Math.asin(clearance / distance)
    if (now >= needed) return
    axis.crossVectors(toHead, way)
    if (axis.lengthSq() < 1e-12) axis.set(0, 1, 0).applyQuaternion(yaw).cross(toHead)
    turnAboutGrip(turn.setFromAxisAngle(axis.normalize(), needed - now))
  }
  let dip = 0
  let reloading = false
  const v = new THREE.Vector3()
  const v2 = new THREE.Vector3()
  // a left-handed player's tool is the mirror image of the right-handed hold, from the left shoulder: the left hand on the grip, the right one supporting (`handedHold`)
  const leftHanded = options.leftHanded === true
  const side: ToolHand = leftHanded ? 'L' : (options.hand ?? 'R')
  const eyeFrame = createEyeFrame(THREE, camera, side)
  const ragLighting = createRagLighting({ THREE, scene, arsenal, side, effects: () => options.effects, ...(options.items ? { items: options.items } : {}) })
  // where the free hand goes this frame to light the rag (`ragLighting`), null when it does not
  let lightingPose: HandPose | null = null
  const facing = new THREE.Vector3()
  const isOneHand = (): boolean => (side === 'L' && !leftHanded) || options.oneHand?.() === true
  // a tool made for two hands has its handle mark where the upper hand goes: taken in one, the hand goes to the base; a one-hand tool's handle mark is already its one-hand grip
  const oneHanded = (held: Hold): Hold => (def && meleeGripOf(def.id)?.hands === 'two' ? oneHandAtBase(held, side) : oneHandHold(held, side))
  /** How far the tool in hand is carried at rest: 1 between blows and through a family's (`blowHold`), 0 through any other motion (`blowWeight`); the upper hand of two is carried up the haft by as much (`Hold.rightRest`). */
  let carryShare = 0
  const rested: RestedHold = { hold: null, right: null }
  const heldAnchor = (current: Hold | null): Hold['right'] => (side === 'L' ? (current?.left ?? null) : (current?.right ?? null))
  /**
   * The hold with the working fist where it was before the tool spun about its side handle (`applySpin`): the anchor turned back about the handle by the spin, so the hand stays and
   * the shaft turns in it. Written into `spun`; a new hold only when the one it comes from changes.
   */
  const spunHold = (held: Hold): Hold => {
    const working = heldAnchor(held)
    if (!working) return held
    spun.anchor ??= { part: working.part, offset: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
    spun.anchor.part = working.part
    spinTurn.setFromAxisAngle(handleAxis, -spinNow)
    spun.anchor.offset.copy(working.offset).sub(handleAt).applyQuaternion(spinTurn).add(handleAt)
    spun.anchor.quaternion.copy(spinTurn).multiply(working.quaternion)
    if (spun.from !== held || !spun.hold) {
      spun.from = held
      spun.hold = side === 'L' ? { ...held, left: spun.anchor } : { ...held, right: spun.anchor }
    }
    return spun.hold
  }
  const heldHold = (): Hold | null => {
    if (!hold) return null
    const one = isOneHand() ? oneHanded(hold) : null
    const both = one ?? restedHold(hold, carryShare, rested)
    const held = one ?? (leftHanded ? handedHold(both, 'L') : both)
    return spinNow !== 0 ? spunHold(held) : held
  }
  /**
   * Spins a tool on a side handle about that handle as its motion says (`sampleToolSpin`), the handle's axis staying where it is: the model turns in the hand group, and the working
   * fist keeps its place (`spunHold`). Nothing for any other tool or with no motion.
   */
  const applySpin = (): void => {
    spinNow = 0
    // through a family blow the tool's turn is the stroke's alone
    if (!motion || !model || !sideHandled || strikeBlow.active) return
    const turn = sampleToolSpin(motion.clip, motion.elapsed / motion.duration)
    if (turn === 0) return
    // the model's own transform times the turn about the handle's axis through `handleAt`: its position moves by base·p - base·S·p
    spinTurn.setFromAxisAngle(handleAxis, turn)
    model.position.add(v.copy(handleAt).applyQuaternion(model.quaternion)).sub(v2.copy(handleAt).applyQuaternion(spinTurn).applyQuaternion(model.quaternion))
    model.quaternion.multiply(spinTurn)
    hand.updateMatrixWorld(true)
    spinNow = turn
  }
  /** The anchor of the hand that supports, on a two-hand hold. */
  const supportAnchor = (current: Hold | null): Hold['right'] => (side === 'L' ? (current?.right ?? null) : (current?.left ?? null))
  let rear = 0
  let lengthMetres = 0
  // the tool's length as a line through the middle of its box, model space, and how thick it is around that line (`clearOfHead`)
  const backOf = new THREE.Vector3()
  let toolRadius = 0
  const q = new THREE.Quaternion()
  const bodyFrame = new THREE.Quaternion()
  const q2 = new THREE.Quaternion()
  const seatTurn = new THREE.Quaternion()
  const seatAsked = new THREE.Quaternion()
  // the targets the blow asks the arms for, written in place on each pass (`askTheArm`)
  const askScratch = createTargetsScratch(THREE)
  // the targets a blow's decision and its arm's answer are asked with, written in place (`createStrikeBlow`)
  const blowScratch = createTargetsScratch(THREE)
  /** The hold as a family blow has it: the grip the tool rests in, kept through the whole blow (specs/golpe-na-mira-design.md §13.2, the tool never slides in the working fist). */
  const blowHold = (): Hold | null => {
    const kept = carryShare
    carryShare = 1
    const held = heldHold()
    carryShare = kept
    return held
  }
  const strikeBlow = createStrikeBlow({
    THREE,
    camera,
    working: () => side,
    ...(options.aimTarget ? { aimTarget: options.aimTarget } : {}),
    ...(options.bodyHold ? { bodyHold: options.bodyHold } : {}),
    supportBodyHold: () => (isOneHand() ? null : (options.supportBodyHold?.() ?? null)),
    ...(options.trialReach ? { trialReach: options.trialReach } : {}),
    ...(options.firstPerson ? { firstPerson: options.firstPerson } : {}),
    // on the same hold its grip is read on (`gripNow`)
    targetsNow: () => {
      const held = blowHold()
      if (!model || !held) return null
      // each node read brings its own way up to date (`localToWorld`, `getWorldQuaternion`): not the whole model for each hold a decision asks
      return targetsInto(held, model.getWorldQuaternion(q2), blowScratch)
    },
    gripNow: (out) => {
      const anchor = heldAnchor(blowHold())
      if (!model || !anchor) return null
      hand.updateMatrixWorld(true)
      return model.worldToLocal(anchor.part.localToWorld(out.copy(anchor.offset)))
    },
    slideNow: (out) => {
      const held = blowHold()
      const support = isOneHand() ? null : supportAnchor(held)
      if (!model || !held || !support) return false
      hand.updateMatrixWorld(true)
      model.worldToLocal(support.part.localToWorld(out.rest.copy(support.offset)))
      out.fingers.set(1, 0, 0).applyQuaternion(support.quaternion).applyQuaternion(support.part.getWorldQuaternion(q2)).applyQuaternion(model.getWorldQuaternion(q).invert())
      const shaft = held.slideLeft
      // a tool's haft lies along the x of its own space (`holdOfProp`)
      const part = (shaft ?? support).part
      model.worldToLocal(part.localToWorld(out.haft.set(1, 0, 0))).sub(model.worldToLocal(part.localToWorld(reachScratch.haft.set(0, 0, 0)))).normalize()
      if (!shaft) {
        out.from.copy(out.rest)
        out.to.copy(out.rest)
        return true
      }
      model.worldToLocal(shaft.part.localToWorld(out.from.copy(shaft.from)))
      model.worldToLocal(shaft.part.localToWorld(out.to.copy(shaft.to)))
      return true
    },
  })
  // where the next blow lands is decided in the host's budget while the tool is held up (`StrikeBlow.prepare`): the blows of the family come in turn, the first again after `reset`
  const offBlowQueue = options.defer?.(strikeBlow.queue, DEFERRED_PRIORITY[DEFERRED_QUEUE_ID.BLOW_DECISION])
  const lastBlow = { family: '', index: -1, since: Infinity }
  const clipPhases = new Map<string, BlowPhases | null>()
  const phasesOf = (clip: string): BlowPhases | null => {
    let phases = clipPhases.get(clip)
    if (phases === undefined) clipPhases.set(clip, (phases = options.strikePhases?.(clip) ?? null))
    return phases
  }
  /** The blow the attack would start now with the tool held, for `prepare`; nothing outside a family, with no body's phases or while a motion plays. */
  const prepareNext = (): void => {
    const family = offBlowQueue && inHand && model && !motion && def && RIGID_IN_HAND.has(def.action.kind) ? meleeFamilyOf(inHand) : undefined
    if (!family || family.attacks.length === 0) {
      strikeBlow.prepare(null, null, 0, null, '', null)
      return
    }
    const index = lastBlow.family === family.id && lastBlow.since <= family.reset ? (lastBlow.index + 1) % family.attacks.length : 0
    const attack = family.attacks[index]!
    const phases = phasesOf(attack.clip)
    if (phases) strikeBlow.prepare(attack, phases, attack.seconds, model, inHand!, hand)
    else strikeBlow.prepare(null, null, 0, null, '', null)
  }
  // in third person, a tool rigid in the hand rests where the hand rests: its pose in the body's frame once the arm brought the hand to it (`seat`), null until then
  let restSeat: { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion } | null = null
  const frameTurn = new THREE.Quaternion()
  // where the body placed the tool this frame (its grip ready, the aim's pitch taken partly): the rest is kept against it, not against the shoulder the arms move as they reach
  const placedFrom = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  // the placement before the rest was turned on it, kept while the carried rest is measured; the carry's support grip (world) and whether it holds this frame
  const restFrom = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const windUp = createWindUp(THREE)
  const windFrame = new THREE.Quaternion()
  let restSupportAt: HandPose | null = null
  let isCarriedAtRest = false
  const pointForward = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)
  /**
   * A tool on a side handle (a tonfa, the `sideHandle` mark: its handle along x, the knuckles and its shaft along z) is held in guard: the shaft down the aim with the short end ahead
   * (-z) and the long arm back along the forearm, the handle up (y) and the back of the hand out to the side (x). Its blows are drawn from there.
   */
  const guardForward = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1)))
  /** The turn the model takes in the hand group before any blow: `pointForward`, or `guardForward` for a tool on a side handle. */
  const baseTurn = new THREE.Quaternion()
  let sideHandled = false
  /** Where the side handle's middle is in the model, the point the tool spins about (`ToolMotionKey.spin`). */
  const handleAt = new THREE.Vector3()
  const handleAxis = new THREE.Vector3(1, 0, 0)
  const spinTurn = new THREE.Quaternion()
  /** How far the tool is spun about its side handle this frame (0 until `applySpin`), and the hold whose working fist does not follow it (`spunHold`). */
  let spinNow = 0
  const spun: { from: Hold | null; hold: Hold | null; anchor: HandAnchor | null } = { from: null, hold: null, anchor: null }
  const alongTool = new THREE.Vector3(0, 0, 1)
  /**
   * The roll that has a blade's edge lead a motion (`edgeLeadRoll`); 0 for a tool with no edge. The head is taken at the middle of its outer quarter, from the grip; a motion not turned
   * about the grip turns about the placement's own point (the eye, the shoulder's pocket), from which the grip of its ready hold is (`VIEW_HOLD.tool`, `BODY_HOLD.handleGrip`).
   */
  const edgeRollOf = (clip: ToolMotion): number => {
    const grip = heldAnchor(heldHold())
    if (!model?.getObjectByName('bladeEdge') || !grip) return 0
    const toHead = new THREE.Vector3(0, 0, -Math.max(0, rear + lengthMetres * 0.875 - grip.offset.x))
    if (clip.pivot === 'grip') return edgeLeadRoll(THREE, clip, toHead)
    const view = options.firstPerson?.() === true
    const ready = view ? VIEW_HOLD.tool.grip : BODY_HOLD.handleGrip
    const from = new THREE.Vector3(side === 'L' ? -ready[0] : ready[0], ready[1], ready[2])
    if (view) from.applyAxisAngle(new THREE.Vector3(1, 0, 0), -(VIEW_HOLD.tool.tilt ?? 0))
    else from.multiplyScalar(reachScale(options.bodyHold?.() ?? eyeFrame()))
    return edgeLeadRoll(THREE, clip, toHead.add(from))
  }
  // the front end of the prop in its own space (x along it)
  const frontOf = new THREE.Vector3()
  /** The middle of the tool's far quarter in model space and half its thickness there (`clearOfHead`). */
  const endOf = new THREE.Vector3()
  let endRadius = 0
  // first person: the tool and the arms are drawn on the first-person layer through the world's lens, held as a tool in one hand (`VIEW_HOLD.tool`), carried point up
  const restBox = new THREE.Box3()
  const noMotion = new THREE.Vector3()
  const gripBefore = new THREE.Vector3()
  const gripAfter = new THREE.Vector3()
  let inLens = false
  const setLens = (on: boolean): void => {
    // through the world's own lens: the tool and the arms at their real size
    if (on !== inLens) options.viewmodelFov?.(on ? ((camera as THREE_NS.PerspectiveCamera).fov ?? null) : null)
    inLens = on
    const layer = on ? FIRST_PERSON_LAYER : 0
    hand.traverse((node) => node.layers.set(layer))
  }

  // the liquid the weapon in the hand holds (`holdLiquid`), taken out with it
  let dropLiquid: (() => void) | null = null
  const releaseLiquid = (): void => {
    dropLiquid?.()
    dropLiquid = null
  }
  const fillVessel = (weaponDef: WeaponDef, held: THREE_NS.Object3D): void => {
    const explosive = weaponDef.action.kind === 'throwable' && weaponDef.action.explosive !== undefined ? arsenal.explosives.get(weaponDef.action.explosive) : undefined
    const vessel = explosive?.contents && options.holdLiquid ? vesselLiquidOf(held, explosive.contents) : null
    if (vessel) dropLiquid = options.holdLiquid?.(vessel.object, vessel.liquid) ?? null
  }

  // a throwable of a stack leaves the hand with the throw: the hand is empty while the next one is drawn, and stays empty with none left (the rule's `ammo`, `draw`)
  // the core lets the next throw go when the draw is done within 1e-9 s (`EPS` of `game-weapons`): the hand shows it on the same frame, never later
  const DRAW_DONE = 1e-9
  let stackSeen = -1
  let drawLeft = 0
  const showStack = (dt: number): void => {
    if (!model || def?.action.kind !== 'throwable') return
    const ammo = options.tool?.().ammo ?? stackSeen
    if (stackSeen >= 0 && (ammo < stackSeen || (stackSeen === 0 && ammo > 0))) drawLeft = arsenal.rules.draw
    stackSeen = ammo
    drawLeft = Math.max(0, drawLeft - dt)
    const shown = ammo > 0 && drawLeft <= DRAW_DONE
    if (model.visible === shown) return
    model.visible = shown
    if (shown) fillVessel(def, model)
    else releaseLiquid()
  }

  const equip = (weapon: string): void => {
    stackSeen = -1
    drawLeft = 0
    wickFire.out()
    ragLighting.stop()
    releaseLiquid()
    if (model) hand.remove(model)
    model = null
    inHand = null
    def = arsenal.weapons.get(weapon) ?? null
    if (!def || BODY_ACTIONS.has(def.id)) return
    model = handModelOf(THREE, buildWeaponModel(THREE, def, options.items))
    restBox.setFromObject(model)
    inLens = false
    const length = new THREE.Box3().setFromObject(model).getSize(v).x
    rear = new THREE.Box3().setFromObject(model).min.x
    lengthMetres = length
    sideHandled = model.getObjectByName('sideHandle') !== undefined
    const box = new THREE.Box3().setFromObject(model)
    frontOf.copy(box.getCenter(v)).setX(rear + length)
    backOf.copy(frontOf).setX(rear)
    const size = box.getSize(v)
    toolRadius = Math.min(TOOL_RADIUS_MAX, Math.max(size.y, size.z) / 2)
    const end = farQuarterOf(THREE, model, rear + length * 0.75)
    end.getCenter(endOf)
    endRadius = Math.max(end.getSize(v).y, v.z) / 2
    if (sideHandled) {
      // the length of a tool on a side handle is its shaft, along z through the handle's root: the long arm (-z) is its far end, as thick as the shaft
      handleAt.copy(model.getObjectByName('handle')?.position ?? v.set(0, 0, 0))
      frontOf.copy(box.getCenter(v)).setZ(box.max.z)
      backOf.copy(frontOf).setZ(box.min.z)
      toolRadius = Math.min(TOOL_RADIUS_MAX, size.y / 2)
      endOf.copy(backOf)
      endRadius = size.y / 2
    }
    baseTurn.copy(sideHandled ? guardForward : pointForward)
    model.quaternion.copy(baseTurn)
    spinNow = 0
    restSeat = null
    hand.add(model)
    inHand = def.id
    hold = holdOfProp(THREE, model, def.category, 1)
    fillVessel(def, model)
  }

  // a point near the gun, an offset in camera space turned into the world
  const handPoint = (x: number, y: number, z: number, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
    if (!model) return out.set(x, y, z).applyQuaternion(camera.quaternion).add(camera.position)
    return out.set(x, y, z).applyQuaternion(camera.quaternion).add(model.getWorldPosition(v2))
  }

  // put away against the body (`HostTool.stowed`) to free the hand for the other tool's magazine: 0 in the hand to 1 tucked in the belt
  let stowK = 0
  const stowFrom = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const stow = (dt: number): void => {
    const want = options.tool?.().stowed === true ? 1 : 0
    const seconds = Math.max(0.05, arsenal.rules.dualWield.stowSeconds)
    stowK = want > stowK ? Math.min(want, stowK + dt / seconds) : Math.max(want, stowK - dt / seconds)
    if (stowK <= 0 || !model) return
    stowFrom.position.copy(hand.position)
    stowFrom.quaternion.copy(hand.quaternion)
    const holderAt = model.position.clone()
    placeStowed({ THREE, hand, holder: model, frame: options.bodyHold?.() ?? eyeFrame(), anchor: heldAnchor(heldHold()), ...(side === 'L' ? { mirror: true } : {}) })
    const k = stowK * stowK * (3 - 2 * stowK)
    hand.position.lerpVectors(stowFrom.position, hand.position, k)
    hand.quaternion.slerpQuaternions(stowFrom.quaternion, hand.quaternion.clone(), k)
    model.position.lerpVectors(holderAt, model.position, k)
    hand.updateMatrixWorld(true)
  }

  const throwBody = (kind: Body['kind'], mesh: THREE_NS.Mesh, from: THREE_NS.Vector3, velocity: THREE_NS.Vector3, radius: number): void => {
    if (!(kind === 'casing' ? layers.casings : layers.magazines)) {
      mesh.geometry.dispose()
      return
    }
    const limit = kind === 'casing' ? MAX_CASINGS : MAX_MAGAZINES
    const same = bodies.filter((b) => b.kind === kind)
    if (same.length >= limit) removeBody(same[0])
    mesh.position.copy(from)
    mesh.castShadow = true
    scene.add(mesh)
    bodies.push({ mesh, velocity, spin: new THREE.Vector3(random() * 20 - 10, random() * 30 - 15, random() * 20 - 10), radius, age: 0, resting: false, bounces: 0, kind })
  }

  /** The case leaves the port of the prop, on its own right side: where the prop points, not where the camera does. */
  const ejectCasing = (caliberMm: number, isShell: boolean): void => {
    if (!model) return
    const radius = isShell ? 0.0105 : Math.max(0.003, (caliberMm / 1000) * 0.6)
    const length = isShell ? 0.068 : Math.min(0.07, Math.max(0.015, (caliberMm / 1000) * 2.6))
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 8), isShell ? shell : brass)
    mesh.name = 'casing'
    hand.updateMatrixWorld(true)
    const from = model.localToWorld(new THREE.Vector3(frontOf.x - lengthMetres * 0.4, frontOf.y + 0.02, 0.015))
    const scatter = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(2 * EJECT_SCATTER)
    const velocity = ejectDirection(THREE, 'right').add(scatter).normalize().multiplyScalar(1.5 + random() * 0.6).applyQuaternion(model.getWorldQuaternion(q2))
    throwBody('casing', mesh, from, velocity, radius)
  }

  const dropMagazine = (category: string): void => {
    const long = category === 'rifle' || category === 'sniper' || category === 'carbine'
    const size: [number, number, number] = long ? [0.03, 0.17, 0.07] : [0.025, 0.11, 0.035]
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), steel)
    mesh.name = 'magazine'
    const from = handPoint(0, -0.06, 0, new THREE.Vector3())
    throwBody('magazine', mesh, from, new THREE.Vector3(0, -0.4, 0), size[1] / 2)
    audio?.reloadStart(category)
  }

  const caliberOf = (weapon: WeaponDef): number => {
    if (weapon.action.kind !== 'firearm') return 9
    return arsenal.calibers.get(weapon.action.caliber)?.diameter ?? 9
  }

  function removeBody(body: Body): void {
    body.mesh.removeFromParent()
    body.mesh.geometry.dispose()
    bodies.splice(bodies.indexOf(body), 1)
  }

  const onShot = (weapon: WeaponDef): void => {
    kick = 1
    const caliber = weapon.action.kind === 'firearm' ? arsenal.calibers.get(weapon.action.caliber) : undefined
    const energy = caliber ? muzzleEnergy(caliber) * (caliber.pellets ?? 1) : FALLBACK_ENERGY
    audio?.shot(energy, weapon.category, { ...(caliber ? { caliber } : {}), distance: options.soundDistance?.() ?? 0, space: options.soundSpace?.() ?? 'outdoor' })
    if (cyclesByHand(weapon)) audio?.cycle()
    if (EJECTS_ON_SHOT.has(weapon.category) && !keepsCasesUntilOpened(weapon)) ejectCasing(caliberOf(weapon), weapon.category === 'shotgun')
  }

  const onReloadStart = (weapon: WeaponDef, tool: HostTool): void => {
    if (DROPS_MAGAZINE.has(weapon.category)) dropMagazine(weapon.category)
    else audio?.reloadStart(weapon.category)
    if (!keepsCasesUntilOpened(weapon)) return
    // opened, the cylinder or the chambers let the spent cases fall
    const spent = Math.max(1, tool.capacity - tool.ammo)
    for (let i = 0; i < spent; i++) ejectCasing(caliberOf(weapon), weapon.category === 'shotgun')
  }

  const stepBody = (body: Body, dt: number): void => {
    body.age += dt
    if (body.resting) return
    body.velocity.y -= GRAVITY * dt
    body.mesh.position.addScaledVector(body.velocity, dt)
    body.mesh.rotation.x += body.spin.x * dt
    body.mesh.rotation.y += body.spin.y * dt
    body.mesh.rotation.z += body.spin.z * dt
    const floor = groundAt(body.mesh.position.x, body.mesh.position.z) + body.radius
    if (body.mesh.position.y > floor) return
    body.mesh.position.y = floor
    if (Math.abs(body.velocity.y) > 0.7 && body.bounces < 4) {
      body.bounces++
      body.velocity.y = -body.velocity.y * 0.35
      body.velocity.x *= 0.55
      body.velocity.z *= 0.55
      body.spin.multiplyScalar(0.5)
      if (body.kind === 'casing') audio?.clink()
      else audio?.thud()
      return
    }
    if (body.kind === 'magazine' && body.bounces === 0) audio?.thud()
    body.resting = true
    body.mesh.rotation.x = Math.PI / 2
    body.mesh.rotation.z = 0
  }

  return {
    unequip() {
      wickFire.out()
      ragLighting.stop()
      releaseLiquid()
      if (model) hand.remove(model)
      if (inLens) setLens(false)
      model = null
      inHand = null
      hold = null
    },
    supportTarget() {
      return null
    },
    muzzle() {
      if (!model || !def || !SPOUTS.has(def.action.kind)) return null
      hand.updateMatrixWorld(true)
      const at = model.localToWorld(v.copy(frontOf))
      const along = v2.set(1, 0, 0).applyQuaternion(model.getWorldQuaternion(q2)).normalize()
      return { position: [at.x, at.y, at.z], direction: [along.x, along.y, along.z], drawsFlash: false }
    },
    heldObject: () => (model ? hand : null),
    handTargets() {
      const held = heldHold()
      if (!model || !held || onBody()) return null
      hand.updateMatrixWorld(true)
      const targets = targetsOf(THREE, held, model.getWorldQuaternion(q2), 0)
      // through a family blow the body commits to it and the arms are thrown out for it (`HandTargets.strike`)
      const strike = strikeBlow.handStrike()
      if (strike) targets.strike = strike
      // and the support hand holds the haft where the stroke's table slides it (`StrikeBlow.supportShift`), in both cameras
      const supporting = side === 'L' ? targets.R : targets.L
      const marched = supporting ? strikeBlow.supportPose() : null
      if (supporting && marched) {
        for (let i = 0; i < 3; i++) supporting.position[i] = marched.position[i]!
        for (let i = 0; i < 4; i++) supporting.quaternion[i] = marched.quaternion[i]!
      } else if (supporting && strikeBlow.supportShift(v)) {
        supporting.position[0] += v.x
        supporting.position[1] += v.y
        supporting.position[2] += v.z
      }
      if (supporting && options.firstPerson?.()) easeSupport(model, supporting, targets.slideL?.hollow ?? HAND_FIST)
      if (lightingPose) targets[side === 'L' ? 'R' : 'L'] = lightingPose
      return isCarriedAtRest && restSupportAt && !options.firstPerson?.() && !lightingPose ? { ...targets, restSupport: restSupportAt } : targets
    },
    seat(reached) {
      ragLighting.seat(reached[side === 'L' ? 'R' : 'L'] ?? null)
      const held = heldHold()
      const got = reached[side]
      // through a family blow the tool is where the marched arm holds it (§13.4): the seat finds nothing to turn
      if (!model || !def || !held || !got || onBody() || !RIGID_IN_HAND.has(def.action.kind)) return false
      hand.updateMatrixWorld(true)
      const asked = targetsOf(THREE, held, model.getWorldQuaternion(q2), 0)[side]
      if (!asked) return false
      // the turn from where the grip asked the hand to be to where the hand is, about the grip: the whole tool takes it
      seatTurn.set(...got.quaternion).multiply(seatAsked.set(...asked.quaternion).invert())
      const off = Math.hypot(got.position[0] - asked.position[0], got.position[1] - asked.position[1], got.position[2] - asked.position[2])
      if (off < SEAT_STILL.distance && 2 * Math.acos(Math.min(1, Math.abs(seatTurn.w))) < SEAT_STILL.angle) return false
      hand.position.sub(v.set(...asked.position)).applyQuaternion(seatTurn).add(v.set(...got.position))
      hand.quaternion.premultiply(seatTurn)
      hand.updateMatrixWorld(true)
      return true
    },
    handle(event, tool) {
      if (event.type === 'explosion' || event.type === 'player' || event.type === 'footfall') return
      const weapon = arsenal.weapons.get(event.weapon)
      if (event.type === 'tool') {
        equip(event.weapon)
        motion = null
        strikeBlow.end()
        inView.drawn = false
        inView.share = 0
        supportInView.known = false
      }
      if (!weapon) return
      wickFire.handle(event)
      ragLighting.handle(event)
      if (event.type === 'motion') {
        const written = TOOL_MOTIONS.get(event.weapon)?.get(event.motion)
        // a left hand makes the mirror image of the motion written for the right
        const clip = written && side === 'L' ? mirrorToolMotion(written) : written
        if (clip && event.duration > 0) motion = { clip, elapsed: 0, duration: event.duration, roll: edgeRollOf(clip), phases: event.phases ?? null }
        // a blow of a melee family is drawn as its attack says (`MeleeAttack`), on the body clip's phases
        const attack = meleeFamilyOf(event.weapon)?.attacks.find((each) => each.id === event.motion)
        if (attack && event.phases && model && motion) {
          const family = meleeFamilyOf(event.weapon)!
          lastBlow.family = family.id
          lastBlow.index = family.attacks.indexOf(attack)
          lastBlow.since = 0
          strikeBlow.begin(attack, event.phases, event.duration, model, event.weapon, hand)
        } else strikeBlow.end()
      }
      if (event.type === 'shot') onShot(weapon)
      else if (event.type === 'empty') audio?.click()
      else if (event.type === 'reload' && event.phase === 'start') onReloadStart(weapon, tool)
      else if (event.type === 'reload' && event.phase === 'end') audio?.reloadEnd(weapon.category)
      reloading = tool.reloading
    },
    update(dt) {
      showStack(dt)
      wickFire.update(model)
      lightingPose = ragLighting.update(dt, model?.getObjectByName('wick') ?? null, camera.getWorldDirection(facing))
      kick *= Math.exp(-dt * 14)
      if (motion) {
        motion.elapsed += dt
        if (motion.elapsed >= motion.duration) {
          motion = null
          strikeBlow.end()
        }
      }
      dip += ((reloading ? 1 : 0) - dip) * Math.min(1, dt * 8)
      carryShare = def && RIGID_IN_HAND.has(def.action.kind) ? 1 - (motion && !strikeBlow.active ? blowWeight(motion.elapsed / motion.duration) : 0) : 0
      // the spin about a side handle is taken again this frame, after the placement
      if (model && sideHandled) model.quaternion.copy(baseTurn)
      spinNow = 0
      const body = onBody()
      hand.visible = !body
      if (!body) hand.scale.set(1, 1, 1)
      if (body) {
        if (inLens) setLens(false)
        // the tool's place is still asked for (its ends, a flame on it): it is where the body has it
        body.model.updateWorldMatrix(true, false)
        body.model.matrixWorld.decompose(hand.position, hand.quaternion, hand.scale)
        hand.updateMatrixWorld(true)
      } else if (inHand && model && options.firstPerson?.()) {
        setLens(true)
        const held = heldHold()
        // a gun held in one hand beside another is held out like one; a blade stays carried point up
        const kind = isOneHand() && def?.action.kind === 'firearm' ? 'dual' : sideHandled ? 'guard' : 'tool'
        // a tool rigid in the fist rests upright and leaves its rest for the ready hold of its blow (`VIEW_HOLD.tool.rest`), as on the body
        const rest = def && RIGID_IN_HAND.has(def.action.kind) ? 1 - (motion ? blowWeight(motion.elapsed / motion.duration) : 0) : 0
        placeInView({ THREE, hand, holder: model, camera, right: heldAnchor(held), box: restBox, kind, aim: 0, offset: noMotion, rest, edged: model.getObjectByName('bladeEdge') !== undefined, oneHand: isOneHand() || supportAnchor(held) === null, ...(side === 'L' ? { mirror: true, ...(held?.mirrorPlane ? { mirrorPlane: held.mirrorPlane } : {}) } : {}) })
        hand.position.add(v.set(0, -0.12 * dip, 0.05 * kick).applyQuaternion(camera.quaternion))
        windUp({ hand, frame: camera.quaternion, charge: options.tool?.().charge ?? 0, way: 'view', mirror: side === 'L', turnAboutGrip, lean: (VIEW_HOLD[kind].rest?.lean ?? 0) * rest * (side === 'L' ? -1 : 1) })
        applyMotion(camera.quaternion)
        applySpin()
        easeInView(!!motion && strikeBlow.place(motion.elapsed, hand), dt)
        hand.updateMatrixWorld(true)
      } else if (inHand && model) {
        if (inLens) setLens(false)
        const handgun = def?.category === 'pistol' || def?.category === 'revolver'
        if (isOneHand()) {
          const held = heldHold()
          const grip = def?.action.kind === 'firearm' ? BODY_HOLD.dualGrip : BODY_HOLD.toolGrip
          placeOnBody({ THREE, hand, holder: model, frame: options.bodyHold?.() ?? eyeFrame(), rear, lengthMetres, handgun: true, right: heldAnchor(held), left: null, grip, ...(side === 'L' ? { mirror: true } : {}) })
        } else {
          const held = heldHold()
          // a tool on its handle is held before the chest, not shouldered as a gun (its head went forward and the wrist hung it head down)
          placeOnBody({ THREE, hand, holder: model, frame: options.bodyHold?.() ?? eyeFrame(), rear, lengthMetres, handgun, right: heldAnchor(held), left: supportAnchor(held), ...(def && RIGID_IN_HAND.has(def.action.kind) ? { handle: true } : {}), ...(side === 'L' ? { mirror: true } : {}) })
        }
        placedFrom.position.copy(hand.position)
        placedFrom.quaternion.copy(hand.quaternion)
        // a tool on its handle rests where the body carries it (`REST_HOLD`), written as the working hand's pose with the wrist straight, so the arm reaches it every frame and a
        // left-handed body is its exact mirror; a rest taken from where the hand landed drifted along the edge of the wrist's range. The support grip of that carry is where the
        // chest turns toward at rest (`HandTargets.restSupport`), wherever the hands then take the tool
        const rigid = def !== null && RIGID_IN_HAND.has(def.action.kind)
        const carried = heldHold()
        const support = !isOneHand() ? supportAnchor(carried) : null
        isCarriedAtRest = rigid && support !== null && !motion
        const working = heldAnchor(carried)
        if (rigid && working) {
          restFrom.position.copy(hand.position)
          restFrom.quaternion.copy(hand.quaternion)
          const body = options.bodyHold?.() ?? eyeFrame()
          restOnBody({ THREE, hand, frame: body, anchor: working, twoHands: support !== null, headToWorking: support !== null && working.offset.x > support.offset.x, mirror: side === 'L', sideHandle: sideHandled, ...(carried?.mirrorPlane ? { mirrorPlane: carried.mirrorPlane } : {}) })
          if (support && carried) restSupportAt = targetsOf(THREE, carried, model.getWorldQuaternion(q2), 0)[side === 'L' ? 'R' : 'L'] ?? null
          frameTurn.copy(placedFrom.quaternion).invert()
          restSeat ??= { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
          restSeat.position.copy(hand.position).sub(placedFrom.position).applyQuaternion(frameTurn)
          restSeat.quaternion.copy(frameTurn).multiply(hand.quaternion)
          hand.position.copy(restFrom.position)
          hand.quaternion.copy(restFrom.quaternion)
          hand.updateMatrixWorld(true)
        }
        if (restSeat && def && RIGID_IN_HAND.has(def.action.kind)) {
          // a blow is drawn from the ready placement its clip was made for: the tool leaves the hand's rest for it at the start and comes back at the end
          const rest = 1 - (motion ? blowWeight(motion.elapsed / motion.duration) : 0)
          // between the rest and the blow the hand goes straight and the tool turns about it: the grip is blended, not the shoulder the tool hangs from
          const anchor = heldAnchor(heldHold())
          hand.updateMatrixWorld(true)
          const gripLocal = anchor ? hand.worldToLocal(anchor.part.localToWorld(gripBefore.copy(anchor.offset))) : gripBefore.set(0, 0, 0)
          gripAfter.copy(gripLocal).applyQuaternion(hand.quaternion).add(hand.position)
          q2.copy(placedFrom.quaternion).multiply(restSeat.quaternion)
          const restGrip = v.copy(gripLocal).applyQuaternion(q2).add(placedFrom.position).add(v2.copy(restSeat.position).applyQuaternion(placedFrom.quaternion))
          hand.quaternion.slerp(q2, rest)
          hand.position.copy(gripAfter.lerp(restGrip, rest)).sub(gripLocal.applyQuaternion(hand.quaternion))
        }
        hand.position.add(v.set(0, -0.12 * dip, 0.05 * kick).applyQuaternion(camera.quaternion))
        q.setFromEuler(new THREE.Euler(0.14 * kick - 0.25 * dip, 0, 0.6 * dip))
        hand.quaternion.multiply(q)
        const body = options.bodyHold?.() ?? eyeFrame()
        // a blow is drawn in the frame the body placed the tool in: its yaw, and the aim's pitch as far as the tool follows it (`BODY_HOLD.toolPitch`), turned about that placement's
        // axes, so a blow aimed high or low keeps the path it was made for about the body instead of swinging with the eye into the head or the legs
        applyMotion(bodyFrame.copy(placedFrom.quaternion), placedFrom.quaternion)
        // the wind-up is in the body's own frame (its facing), not the tool's placement, which the hold turned
        windUp({ hand, frame: windFrame.fromArray(body.quaternion), charge: options.tool?.().charge ?? 0, way: 'body', mirror: side === 'L', turnAboutGrip })
        applySpin()
        // a family blow writes the tool where the marched arm holds it (`createStrikeBlow`, specs/golpe-na-mira-design.md §13.4): the arm drawn plays that same march,
        // so nothing asks the arms again or moves the tool off it: the reach, the head and the wrists are the march's
        const marched = motion !== null && strikeBlow.place(motion.elapsed, hand)
        if (rigid && !marched) clearOfHead(body)
        if (motion && !marched) keepInReach(body)
        if (rigid && !marched) clearOfHead(body)
        if (motion && !marched && support && carried && !options.firstPerson?.()) askTheArm(body, carried)
      }
      if (!body) stow(dt)
      lastBlow.since += dt
      prepareNext()
      for (const body of [...bodies]) {
        stepBody(body, dt)
        if (body.age > LIFETIME_S) removeBody(body)
      }
    },
    get inHand() {
      return inHand
    },
    get casings() {
      return bodies.filter((b) => b.kind === 'casing').length
    },
    get magazines() {
      return bodies.filter((b) => b.kind === 'magazine').length
    },
    clearLoose() {
      for (const body of [...bodies]) removeBody(body)
    },
    blowDecisions: () => strikeBlow.decisions(),
    dispose() {
      offBlowQueue?.()
      wickFire.out()
      ragLighting.dispose()
      releaseLiquid()
      for (const body of [...bodies]) removeBody(body)
      hand.removeFromParent()
      brass.dispose()
      shell.dispose()
      steel.dispose()
    },
  }
}
