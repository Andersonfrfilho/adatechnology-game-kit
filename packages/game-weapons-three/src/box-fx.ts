import type * as THREE_NS from 'three'
import type { GunshotSpace } from './audio/gunshot'
import { FIRST_PERSON_LAYER } from '@adatechnology/game-contracts'
import type { EffectSink, HandPose, HandSeat, HandTargets, HoldFrame, HostEvent, HostTool, MuzzlePose, ToolHand, Vec3 } from '@adatechnology/game-contracts'
import type { SeamWorld } from '@adatechnology/game-physics'
import type { LightBudget, RenderPools } from '@adatechnology/game-render-three'
import { createRng, meleeGripOf, muzzleEnergy } from '@adatechnology/game-weapons'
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
import { createWindUp } from './fx/wind-up'
import { handedHold, holdOfProp, oneHandAtBase, oneHandHold, targetsOf } from './fx/hand-hold'
import type { Hold } from './fx/hand-hold'
import { TOOL_MOTIONS, sampleToolMotion } from './fx/tool-motion'
import type { ToolMotion } from './fx/tool-motion'
import type { ItemModels } from './item-models'
import { BODY_ACTIONS } from './props'
import { buildWeaponModel } from './weapon-item-model'

/** How far from the shoulder pocket of the body (`bodyHold`) the hand reaches with a tool in a blow, metres of a grown body (scaled by the body's arm reach, `reachScale`). */
const TOOL_REACH = 0.47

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
  /** Casings and magazines currently on the floor or in the air. */
  readonly casings: number
  readonly magazines: number
  /** Takes every casing and magazine off the floor and out of the world. */
  clearLoose(): void
  dispose(): void
}

/** Tools that sit rigid in the fist and are not aimed: the hand that holds one decides where it is, so it never turns loose in a hand the arm could not turn all the way. */
const RIGID_IN_HAND: ReadonlySet<string> = new Set(['melee', 'tool'])
/** The share of a blow at its start and its end in which the tool goes from the hand's rest to the ready placement of the clip and back. */
const BLOW_EASE = 0.2
/** How much of the ready placement a blow uses at `t` (0..1 of its time): 0 at the ends, 1 through its middle, eased. */
const blowWeight = (t: number): number => {
  const k = Math.max(0, Math.min(1, Math.min(t, 1 - t) / BLOW_EASE))
  return k * k * (3 - 2 * k)
}
/** A hand this close to its grip (m, radians) is on it: the tool stays and the arms are not asked again. */
const SEAT_STILL = { distance: 1e-4, angle: 1e-4 } as const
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
export function createBoxFx(options: WeaponFxOptions): BoxFx {
  const { THREE, scene, camera, arsenal, groundAt } = options
  const audio = options.audio ?? null
  const random = createRng(options.seed ?? 1)
  const layers = options.layers ?? createLayers()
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
  let motion: { readonly clip: ToolMotion; elapsed: number; readonly duration: number } | null = null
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
    if (anchor) {
      hand.updateMatrixWorld(true)
      hand.position.add(gripBefore.sub(anchor.part.localToWorld(gripAfter.copy(anchor.offset))))
    }
    hand.position.add(v.set(at.offset[0], at.offset[1], at.offset[2]).applyQuaternion(frame))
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
  /** On the body a motion never takes the grip farther from the shoulder than the arm reaches, so the hand stays on the tool through the whole blow. */
  const keepInReach = (body: HoldFrame): void => {
    const shoulder = body.position
    const reach = TOOL_REACH * reachScale(body)
    const anchor = heldAnchor(heldHold())
    if (!anchor) return
    hand.updateMatrixWorld(true)
    const away = anchor.part.localToWorld(gripAfter.copy(anchor.offset)).sub(gripBefore.set(shoulder[0], shoulder[1], shoulder[2]))
    const distance = away.length()
    if (distance <= reach) return
    hand.position.sub(away.multiplyScalar(1 - reach / distance))
    hand.updateMatrixWorld(true)
  }
  let dip = 0
  let reloading = false
  const v = new THREE.Vector3()
  const v2 = new THREE.Vector3()
  // a left-handed player's tool is the mirror image of the right-handed hold, from the left shoulder: the left hand on the grip, the right one supporting (`handedHold`)
  const leftHanded = options.leftHanded === true
  const side: ToolHand = leftHanded ? 'L' : (options.hand ?? 'R')
  const eyeFrame = createEyeFrame(THREE, camera, side)
  const isOneHand = (): boolean => (side === 'L' && !leftHanded) || options.oneHand?.() === true
  // a tool made for two hands has its handle mark where the upper hand goes: taken in one, the hand goes to the base; a one-hand tool's handle mark is already its one-hand grip
  const oneHanded = (held: Hold): Hold => (def && meleeGripOf(def.id)?.hands === 'two' ? oneHandAtBase(held, side) : oneHandHold(held, side))
  const heldHold = (): Hold | null => (!hold ? null : isOneHand() ? oneHanded(hold) : leftHanded ? handedHold(hold, 'L') : hold)
  const heldAnchor = (current: Hold | null): Hold['right'] => (side === 'L' ? (current?.left ?? null) : (current?.right ?? null))
  /** The anchor of the hand that supports, on a two-hand hold. */
  const supportAnchor = (current: Hold | null): Hold['right'] => (side === 'L' ? (current?.right ?? null) : (current?.left ?? null))
  let rear = 0
  let lengthMetres = 0
  const q = new THREE.Quaternion()
  const bodyFrame = new THREE.Quaternion()
  const q2 = new THREE.Quaternion()
  const seatTurn = new THREE.Quaternion()
  const seatAsked = new THREE.Quaternion()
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
  // the front end of the prop in its own space (x along it)
  const frontOf = new THREE.Vector3()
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

  const equip = (weapon: string): void => {
    if (model) hand.remove(model)
    model = null
    inHand = null
    def = arsenal.weapons.get(weapon) ?? null
    if (!def || BODY_ACTIONS.has(def.id)) return
    model = buildWeaponModel(THREE, def, options.items)
    restBox.setFromObject(model)
    inLens = false
    const length = new THREE.Box3().setFromObject(model).getSize(v).x
    rear = new THREE.Box3().setFromObject(model).min.x
    lengthMetres = length
    frontOf.copy(new THREE.Box3().setFromObject(model).getCenter(v)).setX(rear + length)
    model.quaternion.copy(pointForward)
    restSeat = null
    hand.add(model)
    inHand = def.id
    hold = holdOfProp(THREE, model, def.category, 1)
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
      if (!model || !held) return null
      hand.updateMatrixWorld(true)
      const targets = targetsOf(THREE, held, model.getWorldQuaternion(q2), 0)
      return isCarriedAtRest && restSupportAt && !options.firstPerson?.() ? { ...targets, restSupport: restSupportAt } : targets
    },
    seat(reached) {
      const held = heldHold()
      const got = reached[side]
      if (!model || !def || !held || !got || !RIGID_IN_HAND.has(def.action.kind)) return false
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
      // at rest the hand's own place is the tool's rest from now on, in the body's frame: the next frames ask the hand for where it already is. Not while a throw is wound up: the
      // wind-up is added on top of the rest every frame, and a rest taken from the wound-up hand added it again each frame (the arm went far past the wind-up, behind the head)
      if (!motion && !options.firstPerson?.() && (options.tool?.().charge ?? 0) <= 0) {
        frameTurn.copy(placedFrom.quaternion).invert()
        restSeat ??= { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
        restSeat.position.copy(hand.position).sub(placedFrom.position).applyQuaternion(frameTurn)
        restSeat.quaternion.copy(frameTurn).multiply(hand.quaternion)
      }
      return true
    },
    handle(event, tool) {
      if (event.type === 'explosion' || event.type === 'player' || event.type === 'footfall') return
      const weapon = arsenal.weapons.get(event.weapon)
      if (event.type === 'tool') {
        equip(event.weapon)
        motion = null
      }
      if (!weapon) return
      if (event.type === 'motion') {
        const clip = TOOL_MOTIONS.get(event.weapon)?.get(event.motion)
        if (clip && event.duration > 0) motion = { clip, elapsed: 0, duration: event.duration }
      }
      if (event.type === 'shot') onShot(weapon)
      else if (event.type === 'empty') audio?.click()
      else if (event.type === 'reload' && event.phase === 'start') onReloadStart(weapon, tool)
      else if (event.type === 'reload' && event.phase === 'end') audio?.reloadEnd(weapon.category)
      reloading = tool.reloading
    },
    update(dt) {
      kick *= Math.exp(-dt * 14)
      if (motion) {
        motion.elapsed += dt
        if (motion.elapsed >= motion.duration) motion = null
      }
      dip += ((reloading ? 1 : 0) - dip) * Math.min(1, dt * 8)
      if (inHand && model && options.firstPerson?.()) {
        setLens(true)
        const held = heldHold()
        // a gun held in one hand beside another is held out like one; a blade stays carried point up
        const kind = isOneHand() && def?.action.kind === 'firearm' ? 'dual' : 'tool'
        // a tool rigid in the fist rests upright and leaves its rest for the ready hold of its blow (`VIEW_HOLD.tool.rest`), as on the body
        const rest = def && RIGID_IN_HAND.has(def.action.kind) ? 1 - (motion ? blowWeight(motion.elapsed / motion.duration) : 0) : 0
        placeInView({ THREE, hand, holder: model, camera, right: heldAnchor(held), box: restBox, kind, aim: 0, offset: noMotion, rest, ...(side === 'L' ? { mirror: true } : {}) })
        hand.position.add(v.set(0, -0.12 * dip, 0.05 * kick).applyQuaternion(camera.quaternion))
        windUp({ hand, frame: camera.quaternion, charge: options.tool?.().charge ?? 0, way: 'view', mirror: side === 'L', turnAboutGrip, lean: (VIEW_HOLD.tool.rest?.lean ?? 0) * rest * (side === 'L' ? -1 : 1) })
        applyMotion(camera.quaternion)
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
        // a tool on its handle, in one hand or in two, first rests head up (`BODY_HOLD.toolRestTilt`), as the first person carries it, and in two hands across the chest toward the
        // support shoulder (`BODY_HOLD.toolRestCross`): the hand is asked for it there, and the rest the arm reaches is kept from then on (`restSeat`). The support grip of that carry
        // is where the chest turns toward at rest (`HandTargets.restSupport`), wherever the hands then take the tool
        const rigid = def !== null && RIGID_IN_HAND.has(def.action.kind)
        const carried = heldHold()
        const support = !isOneHand() ? supportAnchor(carried) : null
        isCarriedAtRest = rigid && support !== null && !motion
        // the head leans toward the shoulder of the hand nearer it: the upper hand's (the right one on an axe held with the left at the base, the left one on a shovel)
        const working = heldAnchor(carried)
        const lean = support ? (side === 'L' ? -1 : 1) * (working && working.offset.x > support.offset.x ? -1 : 1) * BODY_HOLD.toolRestCross : 0
        if (rigid && (!restSeat || isCarriedAtRest)) {
          restFrom.position.copy(hand.position)
          restFrom.quaternion.copy(hand.quaternion)
          turnAboutGrip(q.setFromAxisAngle(v.set(1, 0, 0).applyQuaternion(placedFrom.quaternion), BODY_HOLD.toolRestTilt))
          if (support) turnAboutGrip(q.setFromAxisAngle(v.set(0, 0, 1).applyQuaternion(placedFrom.quaternion), lean))
          if (support && carried) restSupportAt = targetsOf(THREE, carried, model.getWorldQuaternion(q2), 0)[side === 'L' ? 'R' : 'L'] ?? null
          if (restSeat) {
            hand.position.copy(restFrom.position)
            hand.quaternion.copy(restFrom.quaternion)
            hand.updateMatrixWorld(true)
          }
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
        windUp({ hand, frame: windFrame.fromArray(body.quaternion), charge: options.tool?.().charge ?? 0, way: 'body', mirror: side === 'L', turnAboutGrip, ...(rigid && support ? { lean } : {}) })
        if (motion) keepInReach(body)
      }
      stow(dt)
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
    dispose() {
      for (const body of [...bodies]) removeBody(body)
      hand.removeFromParent()
      brass.dispose()
      shell.dispose()
      steel.dispose()
    },
  }
}
