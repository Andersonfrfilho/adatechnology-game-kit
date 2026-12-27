import type { HandSeat, HandTargets, HostEvent, HostTool, MuzzlePose, ToolHand } from '@adatechnology/game-contracts'
import { createBoxFx } from './box-fx'
import type { WeaponFxOptions } from './box-fx'
import { hasWeaponModel } from './models'
import { createLayers } from './fx/layers'
import type { FxLayers } from './fx/layers'
import { createViewmodel } from './fx/viewmodel'
import type { ViewmodelOptions } from './fx/viewmodel'
import { blendPose, HAND_HOLD } from './fx/hand-hold'

export type { WeaponFxOptions } from './box-fx'
export type { FxLayers } from './fx/layers'

/** The weapon in the hands, its fire and reload motion, ejected casings and dropped magazines, and their sounds. */
export interface WeaponFx {
  /** Feed every tool event of the host, with the tool as it is after the event. */
  handle(event: HostEvent, tool: HostTool): void
  update(dt: number): void
  /** Dresses the weapon for its wear (`new`, `used`, `worn`, `rusty`); the gallery models show it in their metal. */
  setCondition(condition: string): void
  /** Where the hands take the weapon (world space, read every frame after `update`): the grip and the forend of the model, or the handle of the generic prop; null with nothing in the hands. */
  handTargets(): HandTargets | null
  /** The weapon a hand holds as drawn (`HeldTool`, a three.js `Object3D`): the left hand's own weapon with one in each hand, else the right one; null with nothing in the hands. The hands close their fingers on it. */
  held(hand: ToolHand): unknown
  /** Where the arms really took the hands (`HandSeat`): a tool rigid in the hand goes with it; a gun keeps its aim. */
  seat(reached: Parameters<HandSeat>[0]): boolean
  /**
   * The muzzle of the weapon in the hands as drawn now (world space): the gallery model's mark, or the front of the generic prop; null for a tool that fires no shot. `hand: 'L'` is the
   * one of the left hand's weapon with a weapon in each hand.
   */
  muzzle(hand?: ToolHand): MuzzlePose | null
  /** What is drawn (casings, magazines, muzzle flash): change a field and the next event follows it. */
  readonly layers: FxLayers
  /** Weapon shown in the hands, or null. */
  readonly inHand: string | null
  /** Weapon shown in the left hand with a weapon in each hand (`HostTool.offHand`), or null. */
  readonly inLeftHand: string | null
  /** The clips of the model playing now with the seconds each lasts (scaled to the rule's duration): which reload variant went (`reload` or `reload_empty`...). */
  readonly clips: ReadonlyArray<{ name: string; seconds: number }>
  /** Casings and magazines currently on the floor or in the air. */
  readonly casings: number
  readonly magazines: number
  /** Melee blows begun with the decision made before the attack, and blows decided at it, both hands. */
  blowDecisions(): { readonly prepared: number; readonly late: number; readonly beginMs: number }
  /** The room was cleared: the casings and magazines on the floor or in the air go, with their bodies in the physics world. */
  clearLoose(): void
  dispose(): void
}

/** What the left hand holds before the host tells: nothing. */
const EMPTY_HAND: HostTool = { weapon: '', category: '', ammo: 0, capacity: 0, reserve: 0, reloading: false }

/** The two presentations of the tool in one hand: the gallery model and, for what the gallery did not draw, the low-poly prop. */
interface HandFx {
  readonly box: ReturnType<typeof createBoxFx>
  readonly model: ReturnType<typeof createViewmodel>
}

/** What the weapon's presentation reads of the host's hands besides `WeaponFxOptions`. */
export interface WeaponFxHands {
  /** The hand the host has taken off the tool for a gesture of its own (`PlayerState.handAway`): a bow's drawing hand away, the bow hangs from its bow hand at the side. */
  handAway?: () => ToolHand | null
  /** The gun as a body holds it, when one draws it (`ViewmodelOptions.bodyGun`). */
  bodyGun?: ViewmodelOptions['bodyGun']
  /** The same for the other hand's gun, with one in each hand. */
  offBodyGun?: ViewmodelOptions['bodyGun']
}

/** A left-handed player's tool is held from the left shoulder: the body's frame there (`ModuleHost.holdFrame('L')`), or none (the eye's frame on the left) with no body. */
const leftShoulderOptions = (options: WeaponFxOptions & WeaponFxHands): WeaponFxOptions & WeaponFxHands => {
  const { bodyHold: _right, ...rest } = options
  return options.leftBodyHold ? { ...rest, bodyHold: options.leftBodyHold } : rest
}

const createHandFx = (handOptions: WeaponFxOptions & WeaponFxHands, layers: FxLayers, hand: ToolHand, oneHand?: () => boolean): HandFx => {
  const leftHanded = hand === 'R' && handOptions.leftHanded === true
  const options = leftHanded ? leftShoulderOptions(handOptions) : handOptions
  // the support hand of a tool in two hands is the other one: its shoulder is the left for a right-handed hold and the right for a left-handed one
  const supportBodyHold = hand === 'R' ? (leftHanded ? handOptions.bodyHold : handOptions.leftBodyHold) : undefined
  const box = createBoxFx({ ...options, layers, ...(supportBodyHold ? { supportBodyHold } : {}), ...(hand === 'L' ? { hand } : {}), ...(leftHanded ? { leftHanded: true } : {}), ...(oneHand ? { oneHand } : {}) })
  const model = createViewmodel({
    ...(hand === 'L' ? { hand } : {}),
    ...(leftHanded ? { leftHanded: true } : {}),
    ...(oneHand ? { oneHand } : {}),
    layers,
    ...(options.soundDistance ? { soundDistance: options.soundDistance } : {}),
    ...(options.soundSpace ? { soundSpace: options.soundSpace } : {}),
    ...(options.surfaceAt ? { surfaceAt: options.surfaceAt } : {}),
    ...(options.onSound ? { onSound: options.onSound } : {}),
    THREE: options.THREE,
    scene: options.scene,
    camera: options.camera,
    arsenal: options.arsenal,
    groundAt: options.groundAt,
    audio: options.audio ?? null,
    ...(options.seed === undefined ? {} : { seed: options.seed }),
    ...(options.tool ? { tool: options.tool } : {}),
    ...(options.condition ? { condition: options.condition } : {}),
    ...(options.attachmentModels ? { attachmentModels: options.attachmentModels } : {}),
    ...(options.raycast ? { raycast: options.raycast } : {}),
    ...(options.physics ? { physics: options.physics } : {}),
    ...(options.contact ? { contact: options.contact } : {}),
    ...(options.bodyHold ? { bodyHold: options.bodyHold } : {}),
    ...(supportBodyHold ? { supportBodyHold } : {}),
    ...(options.handAway ? { handAway: options.handAway } : {}),
    ...(options.bodyGun ? { bodyGun: options.bodyGun } : {}),
    ...(options.aimTarget ? { aimTarget: options.aimTarget } : {}),
    ...(options.bodySlot ? { bodySlot: options.bodySlot } : {}),
    ...(options.firstPerson ? { firstPerson: options.firstPerson } : {}),
    ...(options.viewmodelFov ? { viewmodelFov: options.viewmodelFov } : {}),
    ...(options.aim ? { aim: options.aim } : {}),
    ...(options.motion ? { motion: options.motion } : {}),
    ...(options.effects ? { effects: options.effects } : {}),
    ...(options.flyRocket === undefined ? {} : { flyRocket: options.flyRocket }),
    ...(options.particleLimit ? { particleLimit: options.particleLimit } : {}),
    ...(options.lights ? { lights: options.lights } : {}),
    ...(options.pools ? { pools: options.pools } : {}),
  })
  return { box, model }
}

/** Feeds one hand's presentations: the gallery model when it drew the weapon, the prop otherwise. */
const handleHand = (pair: HandFx, event: HostEvent, tool: HostTool): void => {
  const { box, model } = pair
  if (event.type === 'explosion' || event.type === 'player' || event.type === 'footfall' || event.type === 'holster') return
  if (event.type === 'tool') {
    if (hasWeaponModel(event.weapon)) box.unequip()
    else model.unequip()
  }
  if (model.inHand !== null || (event.type === 'tool' && hasWeaponModel(event.weapon))) model.handle(event, tool)
  else box.handle(event, tool)
}

/**
 * The presentation of the tool in the hands. The weapons the gallery drew (`MODEL_ENTRIES`) get their model and the clips the rule's events call for
 * (fire, cycle, jam, clear, safety, the seven reloads); the generic archetypes keep their low-poly prop.
 * With a tool in each hand (`HostTool.offHand`, events with `hand: 'L'`) the left hand gets presentations of its own.
 */
export function createWeaponFx(options: WeaponFxOptions & WeaponFxHands): WeaponFx {
  const layers = options.layers ?? createLayers()
  // the left hand's weapon, with a weapon in each hand: made the first time the left hand takes one, and kept (put away) for the next
  let left: HandFx | null = null
  const leftOptions = (): WeaponFxOptions & WeaponFxHands => {
    // the gun the body holds is the main hand's, on whichever side that is
    const { bodyGun: _mainHand, offBodyGun, ...shared } = options
    const own: WeaponFxOptions & WeaponFxHands = { ...shared, ...(offBodyGun ? { bodyGun: offBodyGun } : {}), tool: () => options.tool?.().offHand ?? options.tool?.() ?? EMPTY_HAND }
    // the right hand's presentation sets the lens of the view, and the left one is drawn through it; neither goes to the eye
    delete own.viewmodelFov
    delete own.aim
    if (options.leftBodyHold) own.bodyHold = options.leftBodyHold
    else delete own.bodyHold
    return own
  }
  // how far each free hand is at the other weapon's magazine well (0 on its own weapon, 1 on the well)
  let supportL = 0
  let supportR = 0
  const leftHeld = (): boolean => (left?.model.inHand ?? left?.box.inHand ?? null) !== null
  // the right hand holds its tool alone with a tool in the left, or a melee weapon the player holds in one hand (`HostTool.hands`)
  const right = createHandFx(options, layers, 'R', () => leftHeld() || options.tool?.().hands === 1)
  const { box, model } = right
  const putAwayLeft = (): void => {
    left?.box.unequip()
    left?.model.unequip()
  }
  return {
    handle(event, tool) {
      if (event.type === 'explosion' || event.type === 'player' || event.type === 'footfall' || event.type === 'holster') return
      if (event.hand !== 'L') {
        handleHand(right, event, tool)
        return
      }
      if (event.type === 'tool' && (event.weapon === '' || !tool.offHand)) {
        putAwayLeft()
        return
      }
      left ??= createHandFx(leftOptions(), layers, 'L')
      handleHand(left, event, tool.offHand ?? tool)
    },
    update(dt) {
      box.update(dt)
      model.update(dt)
      left?.box.update(dt)
      left?.model.update(dt)
      // the free hand goes to the magazine well of the weapon being reloaded while the other weapon is tucked away, and comes back to its own as that one is drawn
      const now = options.tool?.()
      const toRight = now?.offHand?.stowed === true && now.reloading
      const toLeft = now?.stowed === true && now.offHand?.reloading === true
      const follow = Math.min(1, dt * HAND_HOLD.magRate)
      supportL += ((toRight ? 1 : 0) - supportL) * follow
      supportR += ((toLeft ? 1 : 0) - supportR) * follow
    },
    setCondition: (condition) => {
      model.setCondition(condition)
      left?.model.setCondition(condition)
    },
    held: (hand) => {
      const pair = hand === 'L' && left && leftHeld() ? left : right
      return pair.model.heldObject() ?? pair.box.heldObject()
    },
    handTargets: () => {
      const own = model.handTargets() ?? box.handTargets()
      if (!left || !leftHeld()) return own
      const other = left.model.handTargets() ?? left.box.handTargets()
      if (!own) return other
      if (!other) return own
      const merged: HandTargets = { ...own, L: other.L ?? null, ...(other.gripL === undefined ? {} : { gripL: other.gripL }), ...(other.fingersL ? { fingersL: other.fingersL } : {}) }
      // a magazine change with a tool in each hand: the free hand leaves its tucked weapon for the other one's magazine well
      const wellR = supportL > 1e-3 ? (model.inHand !== null ? model.supportTarget() : box.supportTarget()) : null
      if (wellR && merged.L) merged.L = blendPose(options.THREE, merged.L, wellR, supportL)
      const wellL = supportR > 1e-3 ? (left.model.inHand !== null ? left.model.supportTarget() : left.box.supportTarget()) : null
      if (wellL && merged.R) merged.R = blendPose(options.THREE, merged.R, wellL, supportR)
      if (supportL > 0.5) merged.gripL = HAND_HOLD.forend
      if (supportR > 0.5) delete merged.fingers
      return merged
    },
    seat: (reached) => {
      const moved = model.inHand === null && box.seat(reached)
      const movedLeft = left !== null && leftHeld() && left.model.inHand === null && left.box.seat(reached)
      return moved || movedLeft
    },
    muzzle: (hand) => {
      const pair = hand === 'L' ? left : right
      if (!pair) return null
      return pair.model.inHand !== null ? pair.model.muzzle() : pair.box.muzzle()
    },
    layers,
    get inHand() {
      return model.inHand ?? box.inHand
    },
    get inLeftHand() {
      return left ? (left.model.inHand ?? left.box.inHand) : null
    },
    get clips() {
      return model.clips
    },
    get casings() {
      return box.casings + model.casings + (left ? left.box.casings + left.model.casings : 0)
    },
    get magazines() {
      return box.magazines + model.magazines + (left ? left.box.magazines + left.model.magazines : 0)
    },
    blowDecisions() {
      const right = box.blowDecisions()
      const other = left?.box.blowDecisions()
      return { prepared: right.prepared + (other?.prepared ?? 0), late: right.late + (other?.late ?? 0), beginMs: Math.max(right.beginMs, other?.beginMs ?? 0) }
    },
    clearLoose() {
      box.clearLoose()
      model.clearLoose()
      left?.box.clearLoose()
      left?.model.clearLoose()
    },
    dispose() {
      box.dispose()
      model.dispose()
      left?.box.dispose()
      left?.model.dispose()
      left = null
    },
  }
}
