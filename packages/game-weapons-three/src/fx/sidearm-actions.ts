import type * as THREE_NS from 'three'

import type { CartridgeDims, PistolWhip } from '@adatechnology/game-weapons'

import type { WeaponModel } from '../models'
import type { Fitted, HolsterPlace } from './carry-gear'
import type { CartridgeShape } from '../models/cartridge'
import { CHECK_DESK, CHECK_OPEN, CHECK_OPEN_DESK, INSPECT_END, LET_GO, RACKS, TAP, THROWN_AT, createThrownRound, foundAt, inspectTilt, pulledTo, slideDuring } from './sidearm-slide'
import type { RackTimes, Thrown } from './sidearm-slide'
import { HAMMERS, hammerDuring, squeezeDuring } from './sidearm-hammer'
import type { HammerAction, HammerHold } from './sidearm-hammer'
import { HAMMER_DESK, LEVERS, THUMB_DESK, LEVER_HAND, LEVER_OF, isLever, leverTurned } from './sidearm-levers'
import type { LeverAction, LeverName, LeverPoint } from './sidearm-levers'
import { DESKS, broughtBack, FITS, PRESS, beforePlace, seating } from './sidearm-accessories'
import type { AccessoryHold, AccessoryHoldAt, AccessoryPlace, GunDesk } from './sidearm-accessories'
import { CYLINDER_SWAP } from './sidearm-cylinder'
import type { CylinderChange, CylinderHold } from './sidearm-cylinder'
import { GRAVITY, createFalling } from './falling'
import type { LooseWorld } from './falling'
import { magazineCollider } from '../engine-loose'
import type { LooseCollider } from '../engine-loose'
import { whipDesk, whipShare, whipTrunk } from './sidearm-whip'
import { cuesOf, playCues } from './sidearm-sounds'
import type { OnSidearmSound } from './sidearm-sound'
import type { SidearmAction } from './sidearm-action'

/**
 * What the hands do with a handgun besides firing it: a magazine change (the old one let fall, a new one drawn from its pouch and pushed home, the slide racked when the gun ran dry) and
 * the way into the holster and out of it. Everything is worked out in the body's root space from where the gun and the body's sockets are in that very frame, so the hand is on the
 * magazine and the gun in its shell while the body walks. The support hand never follows a path of its own while it holds the magazine: it is laid on the magazine, wherever that is.
 */
type Three = typeof THREE_NS
export type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
export type { SidearmAction }
export type SupportHold = 'magazine' | 'push' | 'rack' | 'check' | 'cock' | 'cocked' | LeverName | `${LeverName}_worked` | AccessoryHold | CylinderHold
type DigitAt = { readonly digit: 'index' | 'thumb'; readonly at: THREE_NS.Vector3 }

/** Where the gun and its magazines are carried: the socket's name on the body and where each thing is home in that socket's frame (`buildPistolHolster`, `buildMagazinePouch`). */
export interface SidearmCarry {
  readonly holster?: { readonly socket: string; /** Where on the body it is: the way there goes low by the hip, or level before the chest. */ readonly place?: HolsterPlace; readonly gun: Frame; readonly clear: number; /** The way the gun is drawn, in the socket's frame. */ readonly out: THREE_NS.Vector3; /** The holster made for what the gun has on now. */ suit?(on: readonly Fitted[]): void }
  readonly pouch?: { readonly socket: string; readonly homes: readonly Frame[]; readonly clear: number; /** A pouch taken empty is full again at the next change (a range, a test room). */ readonly endless?: boolean; /** The magazines drawn in the pouch, hidden as they are taken. */ readonly magazines: readonly THREE_NS.Object3D[] }
  /** The pouch its accessories are kept in: the floor of it and how tall it is, in the socket's frame. */
  readonly kit?: { readonly socket: string; readonly floor: THREE_NS.Vector3; readonly clear: number }
}
/** The accessory in the hand: its drawn object and where it stands on the gun (the model's frame). */
export type AccessoryWork = { readonly place: AccessoryPlace; readonly object: THREE_NS.Object3D | null; readonly at: readonly [number, number, number] }

/** The moments of a magazine change, seconds of a change of `RELOAD_SECONDS`; `rack*` only when the gun ran dry. */
const RELOAD_SECONDS = 1.8
const AT = { in: 0.25, drops: 0.04, opened: 0.1, leaves: 0.07, over: 0.42, on: 0.52, pull: 0.58, clear: 0.74, level: 0.92, under: 1.08, turned: 1.2, home: 1.3, back: 1.7, rackOn: 1.6, rackHeld: 1.68, rackBack: 1.82, rackLet: 1.87, slideHome: 1.91, backEmpty: 2.3 } as const
/** When the gun and the pouch take up another kind of magazine, seconds of the change: the old one has dropped, the hand has not taken the new one yet. */
export const MAGAZINE_SWAPPED = AT.over
/** The moments of a holstering, seconds; a draw is the same way back. */
/** How far a gun leans out over a holster on the waist, radians: from a gun this long out of it, all of it with so much more, metres. */
const LEAN_OUT = { most: 0.3, from: 0.2, over: 0.08 } as const
const PUT = { away: 0.18, by: 0.34, over: 0.58, home: 0.82, open: 0.92, end: 1.15 } as const
/** How far under the well a new magazine is lined up, and how far over the pouch the open hand comes down on it, metres. */
const UNDER_WELL = 0.12
const OVER_POUCH = 0.06
/** Where the gun is held while its magazine is changed: before the middle of the chest, or the free hand, on its way from the pouch to the well and over to the slide, lags 3 to 5 cm behind the magazine it carries. */
const RELOAD_DESK: GunDesk = { across: 0.086, up: -0.028, ahead: 0.423, pitch: 0.544, lean: 0.433, yaw: 0.11 }
const PALM_HALF = 0.013
const OFF_HIP = 0.02
/** Lying on the belly: the way to the belt and back. */
const FLANK = {
  /** The hand is on the arm's own way from this share of the way between belt and gun on, and off it as long before its end. */
  joins: 0.25,
  /** Seconds more for the empty hand to come back round. */
  back: 0.4,
  /** Out of the holster the gun turns this far about its own barrel, the grip away from the hip, and its muzzle dips this much, radians: turned over the back instead (0.9) the wrist did not follow and the gun turned 70 degrees inside the hand. */
  rolls: 1.2,
  dips: 0.2,
  /** The other hand has let go of the gun, seconds of a holstering: before it swings out. */
  alone: 0.16,
  /** When each part of the way is made, seconds of a holstering: with the gun, and the empty hand's back. */
  out: { lifted: [0.08, 0.24], raised: [0.16, 0.34], out: [0.28, 0.44], behind: [0.37, 0.54], there: [0.46, 0.7] },
  home: { there: [0.92, 1.1], behind: [1.02, 1.17], out: [1.12, 1.27], raised: [1.24, 1.43], lifted: [1.36, 1.55] },
} as const
const WHIP_REST: GunDesk = { across: 0, up: 0, ahead: 0.4, pitch: 1, lean: 0, yaw: 0 }
/** The height a magazine's middle line lies at on the ground, metres. */
const LYING = 0.014
/** A double-stack steel magazine with nothing in it, kg. */
const EMPTY_MAGAZINE_KG = 0.08

export const easedShare = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

const frameOf = (THREE: Three): { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
/** `outer` times `inner`, into `into` (not either of them). */
const compose = (outer: Frame, inner: Frame, into: Frame): Frame => {
  into.position.copy(inner.position).applyQuaternion(outer.quaternion).add(outer.position)
  into.quaternion.multiplyQuaternions(outer.quaternion, inner.quaternion)
  return into
}
const between = (a: Frame, b: Frame, share: number, into: Frame): Frame => {
  into.position.lerpVectors(a.position, b.position, share)
  into.quaternion.slerpQuaternions(a.quaternion, b.quaternion, share)
  return into
}

/** The places of the way to the holster round a body lying on its belly: the elbow lifted off the floor, raised to the side, the forearm out beside it, the hand behind the shoulder. */
export const ROUND_PLACES = ['lifted', 'raised', 'out', 'behind'] as const
type RoundStep = (typeof ROUND_PLACES)[number] | 'there'
/** How far the hand has come to each of them and then over the holster, 0..1, one running into the next; `isEmpty`: the gun stays in the holster, the hand comes back alone. */
export type Round = Record<RoundStep, number> & { isEmpty: boolean }
const ROUND_STEPS = [...ROUND_PLACES, 'there'] as const satisfies readonly RoundStep[]
/** The hand of an arm on its way round a body lying on its belly, 0 at the belt, 1 at the gun; root space, reused from call to call. */
export type FlankRoute = (along: number, /** The arm at the belt, degrees, where what is taken there is not a magazine. */ belt?: ArrayLike<number>) => Frame
export interface SidearmActions {
  /** The support hand's other holds, each in the frame of what it holds: the magazine's own, or the gun's (`rack`). */
  readonly holds: Readonly<Partial<Record<SupportHold, { readonly anchor: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }; readonly over: 'magazine' | 'gun' | 'piece' | 'gun_open' | 'gun_pushed' | 'loader' | 'round'; /** The digit laid on a point of the gun, in its frame. */ readonly digit?: DigitAt; /** The working thumb lies across the grip meanwhile, out of the way. */ readonly aside?: boolean; /** The palm alone works it: the fingers stay straight (a slap under a magazine). */ readonly flat?: boolean }>>>
  readonly active: SidearmAction | null
  /** Seconds into it. */
  readonly time: number
  /** The hand has the slide, or is about to: nothing else moves it. */
  readonly onSlide: boolean
  /** The cylinder is out for it: a reload of a revolver or its check. */
  readonly onCylinder: boolean
  /** How far back a thumb has the hammer, 0..1; undefined: no thumb on it. */
  readonly thumbed: number | undefined
  /** How far the index squeezes the trigger in the action itself, 0..1. */
  readonly squeeze: number
  /** The gun is in its holster and no hand is on it. */
  readonly holstered: boolean
  /** Puts it in its holster at once: a gun carried there from the start. False: it has none, or a hand is at work with it. */
  putAway(): boolean
  /** It lies at `from` (root space), read every frame until the hand has it: the hand takes it up from there as it draws it, in `seconds`. False: a hand is at work with it. */
  takeFrom(from: Frame, seconds: number): boolean
  /** It is still where `takeFrom` has it: no hand of this body holds it. */
  readonly isLying: boolean
  /** The magazines (or loaders) left in the pouch. */
  readonly spares: number
  /** Fills the pouch again. */
  restock(): void
  /** `thrown`: what the port throws out when the slide is racked (the whole round of a loaded chamber on a `rack`, the stuck case on a `clear`, unless said otherwise). */
  start(action: SidearmAction, thrown?: Thrown, /** How long a magazine change, a holstering, a draw or an accessory takes this time, whole. */ seconds?: number, /** The accessory of `fit`, `remove` and `press`. */ work?: AccessoryWork, /** A revolver reloads this many one at a time; absent: all at once. */ rounds?: number): boolean
  /** The rule stopped a reload round by round: the hands close the cylinder with what is in. */
  cut(): void
  update(dt: number): void
  /** How far the gun is brought in to the chest and turned for the change, 0..1. */
  readonly workspace: number
  /** Seconds until the action has the gun back where it is held; 0: none is on, or it does not end there (the holster), or the body is still bowed over where the gun lay (`takeFrom`). */
  readonly homeIn: number
  /** How the gun is turned there, radians. */
  readonly tilt: { readonly pitch: number; readonly lean: number }
  /** Where the gun is held for an accessory to be put on or taken off; null: as for a magazine. */
  desk(): GunDesk | null
  /** Where the grip is as the butt lands in a `whip` (`whipLanding`): written by whoever places the gun, every frame until it does. */
  readonly landing: { -readonly [K in keyof GunDesk]: GunDesk[K] }
  /** Where the hand goes first for it (`whipLanding`). */
  readonly raised: { -readonly [K in keyof GunDesk]: GunDesk[K] }
  /** Whether the `whip` lands on somebody, who stops the hand; false: it runs on. */
  isMet: boolean
  /** The `update` the butt landed in. */
  readonly landed: boolean
  /** The trunk's part in a `whip`, radians (`whipTrunk`). */
  readonly trunk: { readonly lean: number; readonly turn: number }
  /** How far a reload has come from the magazine to the slide, 0..1. */
  readonly racks: number
  /** How far the gun is drawn back along its barrel there, for what lies further ahead than the arm goes, metres. */
  readonly back: number
  dispose(): void
  /** Moves the placed gun (root space, in place) to where the action has it; `way`: where it is with the arm on its way round the body (`around`). */
  carry(gun: Frame, sockets: Readonly<Record<string, Frame>>, chest: Frame, way?: Frame): void
  /** The support hand's target for the frame, or null while it holds the gun; writes the magazine and the slide. */
  support(gun: Frame, sockets: Readonly<Record<string, Frame>>, grip: Frame, route?: FlankRoute): Frame | null
  /** The arm did not bring the support hand quite where `support` asked: what it holds goes with it. `left`: what takes the one to the other, root space. */
  follow(left: Frame): void
  /** How far the body is down on its belly, 0..1. */
  lain: number
  /** On the way round the body to the holster, or back; null: on neither. */
  readonly around: Round | null
  /** Where the accessory being put on, taken off or switched goes; null: none is. */
  readonly place: AccessoryPlace | null
  /** How far the support hand is on the arm's own way round the body (`FlankRoute`), 0..1. */
  readonly flank: number
  /** How far the working thumb has gone out of the support hand's way, 0..1. */
  readonly aside: number
  readonly fingers: { from: SupportHold | 'grip' | 'free'; to: SupportHold | 'grip' | 'free'; share: number }
  readonly released: { working: number; support: number; folded: boolean }
  /** The index is off the trigger, 0..1. */
  readonly clear: number
  /** The working shoulder's rise toward the holster, 0..1. */
  readonly shrug: number
}

/** The frame of a hand from the way its fingers point and the way its back faces (made square to the fingers). */
const handFrame = (THREE: Three, fingers: THREE_NS.Vector3, back: THREE_NS.Vector3): THREE_NS.Quaternion => {
  const x = fingers.clone().normalize()
  const y = back.clone().addScaledVector(x, -back.dot(x)).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)))
}

/** How the support hand holds a magazine (its back turned from the bullets' side toward its own side by `turn` and tipped under the base plate by `tip`, its fingers leaning across by `lean`, the palm `low` along them) and racks a slide. */
export const SUPPORT_HOLDS = { turn: 0.3, tip: 1, lean: 0.2, low: -0.02, pushAcross: 0.4, rackForward: 0.9, rackAt: -0.01, rackAcross: 0.03, rackTilt: 0.2 } as const

/** The share of its way by which a hand leaving the grip is open, and from which it closes on what it goes to; how far out to its side it goes round, metres. */
const OPEN_BY = 0.3
const CLOSE_FROM = 0.75
const OFF_FLOOR = 0.03
/** A gun taken up from where it lies goes this far straight up before it goes to the chest, metres. */
const LIFT = 0.06
const AROUND = 0.03
/** The same for a digit of it that goes to a lever or to the hammer: out and back behind the tang, its thumb comes over it. */
const DIGIT_AROUND = { out: 0.06, back: 0.04 } as const
/** How long the support fingers take to open off what they held, seconds. */
const OPENS = 0.12
/** How it holds the slide's end to look into the chamber: its palm `at` along the slide, `low` under its top and `off` its flank, the fingers rising by `rise` and turned in over it by `turn`, the back of the hand up by `tip` (radians), the thumb's tip `thumb` along the top. */
const CHECKS = { at: -0.05, low: 0.015, off: 0.006, rise: 0.25, turn: 0.45, tip: 0.4, thumb: 0.018, /** ... no nearer the end than this. */ thumbLeast: 0.006, /** A port that begins nearer the slide's end than this has the hand held back by the rest, or it is over the round. */ port: 0.092 } as const

export const createSidearmActions = (options: { readonly THREE: Three; readonly model: WeaponModel; readonly side: 'R' | 'L'; readonly carry: SidearmCarry; /** Its blow with the butt. Absent: none. */ readonly whip?: PistolWhip | null; /** How many times longer than a service 9 mm it takes to come out and go in (`handlingOf`). */ readonly slower?: number; readonly cartridge?: { readonly dims: CartridgeDims; readonly shape: CartridgeShape }; readonly tilt: { readonly pitch: number; readonly lean: number }; readonly seconds?: number; readonly sound?: OnSidearmSound; /** Where what is let go of falls. */ readonly loose?: LooseWorld; /** The support hand's thumb on the hammer; absent: there is none to thumb, or no hand to do it. */ readonly hammer?: { readonly cock: HammerHold; readonly cocked: HammerHold } | null; /** Where a digit lies on each lever; absent: no hand to work them. */ readonly levers?: readonly LeverPoint[] | null; /** How the support hand holds what goes on the gun, by place; absent: nothing does, or no hand to put it on. */ readonly accessories?: readonly AccessoryHoldAt[] | null; /** The cylinder of a revolver and its speed loader; absent: it takes a magazine, or there is no hand to do it. */ readonly cylinder?: CylinderChange | null }): SidearmActions => {
  const { THREE, model, carry } = options
  /** The side of the gun the support hand is on, along the model's z. */
  const own = options.side === 'R' ? -1 : 1
  const { mag, slide } = model.parts
  const swap = options.cylinder ?? null
  const whip = options.whip ?? null
  const landing = { ...WHIP_REST }, raised = { ...WHIP_REST }, whipped = { ...WHIP_REST }, trunk = { lean: 0, turn: 0 }
  let landed = false
  const reloadSeconds = swap ? CYLINDER_SWAP.end : RELOAD_SECONDS
  let pace = reloadSeconds / (options.seconds ?? reloadSeconds)
  const v = (x: number, y: number, z: number): THREE_NS.Vector3 => new THREE.Vector3(x, y, z)
  model.root.updateMatrixWorld(true)
  const toModel = model.root.matrixWorld.clone().invert()
  const inModel = (object: THREE_NS.Object3D): Frame => {
    const out = frameOf(THREE)
    toModel.clone().multiply(object.matrixWorld).decompose(out.position, out.quaternion, v(1, 1, 1))
    return out
  }
  const magazineHome = mag ? inModel(mag) : null
  const wellInverse = mag?.parent ? inModel(mag.parent) : null
  const box = new THREE.Box3()
  if (mag) {
    const inverse = mag.matrixWorld.clone().invert()
    mag.traverse((object) => {
      const mesh = object as THREE_NS.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.computeBoundingBox()
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)))
    })
  }
  const middle = mag ? box.getCenter(v(0, 0, 0)) : v(0, 0, 0)
  // let go, a magazine falls the length of itself down the well before it is free of the gun and of the hand round it
  const magazineTall = mag ? box.max.y - box.min.y : 0
  const droppedAt = AT.drops + Math.sqrt((2 * magazineTall) / GRAVITY)
  const slideBox = slide ? new THREE.Box3().setFromObject(slide).applyMatrix4(toModel) : new THREE.Box3()
  const H = SUPPORT_HOLDS
  const portAt = slide && model.parts.chamber ? model.root.worldToLocal(model.parts.chamber.getWorldPosition(v(0, 0, 0))).x : Infinity
  const behindPort = Math.max(0, CHECKS.port - (portAt - slideBox.min.x))
  // the back of the hand to the bullets' side, tipped under the base plate: the plate lies in the palm and the fingers run up the front of the magazine
  const holdBack = v(Math.cos(H.tip) * Math.cos(H.turn), -Math.sin(H.tip), own * Math.cos(H.tip) * Math.sin(H.turn))
  const holdFingers = v(Math.sin(H.tip), Math.cos(H.tip), -own * Math.sin(H.lean))
  const plate = v(middle.x, box.min.y, middle.z)
  const onHammer = ({ anchor, thumb }: HammerHold): { over: 'gun'; anchor: HammerHold['anchor']; digit: DigitAt; aside: true } => ({ over: 'gun', anchor, digit: { digit: 'thumb', at: thumb }, aside: true })
  const holds = {
    ...(options.hammer ? { cock: onHammer(options.hammer.cock), cocked: onHammer(options.hammer.cocked) } : {}),
    magazine: { over: 'magazine' as const, anchor: { offset: plate.clone().addScaledVector(holdBack, (Math.cos(H.tip) * (box.max.x - box.min.x)) / 2 + PALM_HALF).addScaledVector(holdFingers, H.low), quaternion: handFrame(THREE, holdFingers, holdBack) } },
    push: { over: 'magazine' as const, flat: true, anchor: { offset: v(middle.x, box.min.y - PALM_HALF, middle.z), quaternion: handFrame(THREE, v(Math.cos(H.pushAcross), 0, -own * Math.sin(H.pushAcross)), v(0, -1, 0)) } },
    // the palm against the support side of the slide's end, the fingers ahead along it and the thumb over its top: the port on the other side is left bare
    check: { over: 'gun' as const, anchor: { offset: v(slideBox.min.x + CHECKS.at - behindPort, slideBox.max.y - CHECKS.low, own * (slideBox.max.z + PALM_HALF + CHECKS.off)), quaternion: handFrame(THREE, v(Math.cos(CHECKS.rise), Math.sin(CHECKS.rise), -own * Math.sin(CHECKS.turn)), v(0, Math.sin(CHECKS.tip), own)) }, digit: { digit: 'thumb' as const, at: v(slideBox.min.x + Math.max(CHECKS.thumbLeast, CHECKS.thumb - behindPort), slideBox.max.y, -own * 0.006) }, aside: true },
    rack: { over: 'gun' as const, anchor: { offset: v(slideBox.min.x + H.rackAt, slideBox.max.y + PALM_HALF, own * H.rackAcross), quaternion: handFrame(THREE, v(Math.sin(H.rackForward), -Math.sin(H.rackTilt), -own * Math.cos(H.rackForward)), v(0, 1, 0)) } },
  }
  /** The support hand's levers: its thumb on each it works. */
  const leverHolds: Partial<Record<SupportHold, NonNullable<SidearmActions['holds'][SupportHold]>>> = {}
  for (const { name, holds: hands, ready, worked } of options.levers ?? []) if (hands) {
    const on = (point: THREE_NS.Vector3, anchor: typeof hands.ready): NonNullable<SidearmActions['holds'][SupportHold]> => ({ over: 'gun', anchor, digit: { digit: 'thumb', at: point }, aside: true })
    leverHolds[name] = on(ready, hands.ready)
    leverHolds[`${name}_worked`] = on(worked, hands.worked)
  }
  const pieceHolds: Partial<Record<SupportHold, NonNullable<SidearmActions['holds'][SupportHold]>>> = {}
  for (const { place, piece, press } of options.accessories ?? []) {
    pieceHolds[`piece_${place}`] = { over: 'piece', anchor: piece }
    if (press) pieceHolds[`press_${place}`] = { over: 'gun', anchor: { offset: press.offset, quaternion: press.quaternion }, digit: { digit: 'thumb', at: press.at }, aside: true }
  }
  const cylinderHolds: Partial<Record<SupportHold, NonNullable<SidearmActions['holds'][SupportHold]>>> = {}
  for (const [name, { anchor, digit, over }] of Object.entries(swap?.holds ?? {}) as [CylinderHold, CylinderChange['holds'][CylinderHold]][]) cylinderHolds[name] = { over, anchor, aside: true, ...(digit ? { digit } : {}) }
  const holdOf: SidearmActions['holds'] = { ...holds, ...leverHolds, ...pieceHolds, ...cylinderHolds }
  const beside: Frame = { position: v(slideBox.min.x + 0.01, slideBox.min.y - 0.02, own * 0.085), quaternion: handFrame(THREE, v(0.9, 0.35, 0), v(0, 0.2, own)) }
  const spare = mag?.clone()
  if (spare) model.root.add(spare)
  const magazineOf = (piece: THREE_NS.Object3D): LooseCollider => {
    // its box in its own frame, longer with what makes it longer
    const box = new THREE.Box3()
    const back = piece.matrixWorld.clone().invert()
    piece.traverse((part) => {
      const { geometry } = part as THREE_NS.Mesh
      if (!geometry) return
      if (!geometry.boundingBox) geometry.computeBoundingBox()
      box.union(geometry.boundingBox!.clone().applyMatrix4(part.matrixWorld.clone().premultiply(back)))
    })
    return magazineCollider(box.getSize(v(0, 0, 0)).toArray(), box.getCenter(v(0, 0, 0)).toArray(), EMPTY_MAGAZINE_KG)
  }
  const fallen = spare
    ? createFalling(THREE, spare, {
        radius: LYING,
        along: [0, 1, 0],
        collider: () => {
          spare.updateWorldMatrix(false, true)
          return magazineOf(spare)
        },
        ...(options.loose ? { loose: options.loose } : {}),
      })
    : null
  const slideRest = slide?.position.x ?? 0
  const thrown = options.cartridge && model.parts.eject ? createThrownRound(THREE, model, options.cartridge, options.loose) : null
  let throws: Thrown = 'nothing'
  /** The chamber looked into has a round. */
  let seated = false
  /** Where the slide stood when the action began, metres (negative: open), and whether the chamber is looked into as it stands: a gun fired empty has it open already, with nothing to pull. */
  let found = 0
  let stands = false
  const cues = cuesOf({ ...AT, dropped: droppedAt }, PUT, whip)
  const tilt = { pitch: options.tilt.pitch, lean: options.tilt.lean }
  const rackOf = (): RackTimes | null => (active === 'reload_empty' && !swap ? { on: AT.rackOn, held: AT.rackHeld, back: AT.rackBack, let: AT.rackLet, home: AT.slideHome, end: AT.backEmpty } : active === 'rack' || active === 'clear' || (active === 'check' && !stands && !swap) ? RACKS[active] : null)
  const fingers: SidearmActions['fingers'] = { from: 'grip', to: 'grip', share: 0 }
  const released = { working: 0, support: 0, folded: false }
  /** Where a gun taken up from outside its holster lies. */
  let lifted: Frame = frameOf(THREE)
  let isLifted = false
  let active: SidearmAction | null = null
  let holstered = false
  let put = 1
  let work: AccessoryWork | null = null
  let fitPace = 1
  let time = 0
  let taken = 0
  let droppedOne = false
  const A = frameOf(THREE), B = frameOf(THREE), C = frameOf(THREE), D = frameOf(THREE), E = frameOf(THREE), magazineNow = frameOf(THREE), target = frameOf(THREE), local = frameOf(THREE)
  const anchorFrame = (name: SupportHold): Frame => ({ position: holdOf[name]!.anchor.offset, quaternion: holdOf[name]!.anchor.quaternion })
  const inverseOf = (frame: Frame, into: Frame): Frame => {
    into.quaternion.copy(frame.quaternion).invert()
    into.position.copy(frame.position).negate().applyQuaternion(into.quaternion)
    return into
  }
  const gunInverse = frameOf(THREE), wellBack = frameOf(THREE), wellNow = frameOf(THREE)
  const leaned = new THREE.Quaternion(), forward = new THREE.Vector3(0, 0, 1), sideways = new THREE.Vector3(1, 0, 0)
  if (wellInverse) inverseOf(wellInverse, wellBack)
  /** From the gun's frame into the well's as it is drawn: scaled (and not alike along and across), where the gun is drawn to its real length. */
  const intoWell = mag?.parent ? toModel.clone().multiply(mag.parent.matrixWorld).invert() : new THREE.Matrix4()
  /** Lays an object of the gun at `frame` (root space): `parent` is what it hangs on, the well or the gun's own root. */
  const lay = (object: THREE_NS.Object3D, frame: Frame, inWell: boolean): void => {
    compose(gunInverse, frame, local)
    if (inWell) compose(wellBack, local, E)
    const at = inWell ? E : local
    object.position.copy(at.position)
    // by the well's own matrix: a gun is scaled to its real length over it, and half a metre out two in a hundred are a centimetre beside the hand
    if (inWell) object.position.copy(local.position).applyMatrix4(intoWell)
    object.quaternion.copy(at.quaternion)
  }
  /** What the support hand has in it this frame: where it was laid, and how much of it is still the hand's to move (none once the gun guides it). */
  const inHand: { object: THREE_NS.Object3D | null; readonly frame: Frame; share: number; lay: (object: THREE_NS.Object3D, frame: Frame) => void } = { object: null, frame: frameOf(THREE), share: 0, lay: () => undefined }
  const holdsIt = (object: THREE_NS.Object3D, frame: Frame, share: number, lays: typeof inHand.lay): void => {
    inHand.object = share > 0 ? object : null
    inHand.share = share
    inHand.lay = lays
    inHand.frame.position.copy(frame.position)
    inHand.frame.quaternion.copy(frame.quaternion)
  }
  const layLoose = (object: THREE_NS.Object3D, frame: Frame): void => lay(object, frame, false)
  const layMagazine = (object: THREE_NS.Object3D, frame: Frame): void => lay(object, frame, true)
  const underWell = (gun: Frame, under: number, into: Frame): Frame => {
    compose(gun, magazineHome!, into)
    into.position.addScaledVector(v(0, 1, 0).applyQuaternion(into.quaternion), -under)
    return into
  }
  /** The same for the old one as it slides out: a gun held low has the floor under its well, and the magazine comes to stand on it. */
  const outOfWell = (gun: Frame, under: number, into: Frame): Frame => {
    underWell(gun, 0, into)
    const down = v(0, 1, 0).applyQuaternion(into.quaternion).y
    return down > 0 ? underWell(gun, Math.min(under, Math.max(0, (into.position.y - LYING) / down - magazineTall / 2)), into) : underWell(gun, under, into)
  }
  const thumbing = (action: SidearmAction | null): action is HammerAction => action === 'cock' || action === 'decock'
  /** The moments of an action done by the support thumb. */
  const byThumb = (): { readonly on: number; readonly let: number; readonly end: number } | null => (thumbing(active) ? HAMMERS[active] : isLever(active) && holdOf[LEVER_OF[active]] ? LEVER_HAND[active === 'lower' ? 'back' : 'stays'] : active === 'press' ? PRESS : null)
  /** The holster is reached round the outside of the body lying on its belly: so from the start of the action to its end. */
  let isRound = false
  const around: Round = { lifted: 0, raised: 0, out: 0, behind: 0, there: 0, isEmpty: false }
  let lain = 0, flank = 0
  const roundAt = (away: number): Round => {
    const { out, home } = FLANK
    const isEmpty = away > PUT.open
    around.isEmpty = isEmpty
    for (const step of ROUND_STEPS) {
      const [from, to] = (isEmpty ? home : out)[step]
      const share = easedShare(from, to, away)
      around[step] = isEmpty ? 1 - share : share
    }
    return around
  }
  const putEnd = (): number => PUT.end + (isRound ? FLANK.back : 0)
  const fitting = (): boolean => active === 'fit' || active === 'remove'
  /** Seconds into putting it on; taking it off is the same way back. */
  const fitTime = (): number => (active === 'remove' ? FITS.end - time : time)
  const reloading = (): boolean => active === 'reload' || active === 'reload_empty'
  /** The action has the cylinder of a revolver out: its reloads and the check, which is what a pistol does with its slide. */
  const onCylinderNow = (): boolean => swap !== null && (reloading() || active === 'check')
  const end = (): number => (swap && onCylinderNow() ? swap.end : active === 'reload' ? AT.back : active === 'reload_empty' ? AT.backEmpty : active === 'inspect' ? INSPECT_END : active === 'whip' ? whip!.seconds : fitting() ? FITS.end : active === 'press' ? PRESS.end : isLever(active) ? LEVERS.end : thumbing(active) ? HAMMERS[active].end : active === 'rack' || active === 'clear' || active === 'check' ? RACKS[active].end : putEnd())
  /** How fast its clock goes. */
  const rateOf = (): number => (reloading() ? pace : active === 'holster' || active === 'draw' ? put : fitting() || active === 'press' ? fitPace : 1)
  const onSlide = (): boolean => !onCylinderNow() && (active === 'rack' || active === 'clear' || active === 'check')
  const restMagazine = (): void => {
    if (!mag || !magazineHome || !wellInverse) return
    compose(wellBack, magazineHome, E)
    mag.position.copy(magazineHome.position).applyMatrix4(intoWell)
    mag.quaternion.copy(E.quaternion)
  }
  const setFingers = (from: SidearmActions['fingers']['from'], to: SidearmActions['fingers']['to'], share: number): void => {
    const leaves = from === 'grip', back = to === 'grip'
    if (leaves === back || from === 'free' || to === 'free') {
      fingers.from = from
      fingers.to = to
      fingers.share = share
      return
    }
    // off the grip and back to it by the open hand: half closed on the way, the fingers went through the gun
    const isOpening = share < OPEN_BY
    fingers.from = isOpening ? from : 'free'
    fingers.to = isOpening ? 'free' : to
    fingers.share = isOpening ? share / OPEN_BY : Math.max(0, (share - CLOSE_FROM) / (1 - CLOSE_FROM))
  }
  /** Moves a hand `out` to its own side of the gun, metres: round what it would go through. */
  const aroundGun = (gun: Frame, hand: Frame, out: number): void => {
    hand.position.addScaledVector(A.position.set(0, 0, own).applyQuaternion(gun.quaternion), out)
  }

  const onlySlide = (action: SidearmAction): boolean => action === 'rack' || action === 'clear' || action === 'check'
  /** The support hand's way to the slide, with it and back to the grip, into `E`; `from` where it comes from (the magazine it pushed home), or the grip. */
  const rackHand = (gun: Frame, grip: Frame, times: RackTimes, from?: Frame): void => {
    const pull = active === 'check' ? 'check' : 'rack'
    const racking = compose(gun, anchorFrame(pull), B)
    const along = v(1, 0, 0).applyQuaternion(gun.quaternion)
    let leaves = from ? AT.home : 0
    let start = from ?? grip
    let startHold: SidearmActions['fingers']['from'] = from ? 'push' : 'grip'
    if (active === 'clear' && magazineHome) {
      // the heel of the hand up under the magazine, and off it
      const under = compose(underWell(gun, 0, A), anchorFrame('push'), D)
      const down = v(0, -1, 0).applyQuaternion(gun.quaternion)
      under.position.addScaledVector(down, TAP.below * (1 - easedShare(TAP.under, TAP.hit, time)))
      if (time < TAP.off) {
        between(grip, under, easedShare(0, TAP.under, time), E)
        aroundGun(gun, E, AROUND * Math.sin(Math.PI * easedShare(0, TAP.under, time)))
        setFingers('grip', 'push', easedShare(0, TAP.under, time))
        return
      }
      leaves = TAP.off
      start = under
      startHold = 'push'
    }
    if (time < times.let) {
      racking.position.addScaledVector(along, slide!.position.x - slideRest)
      // round the support side of the gun, the palm turning over it: straight across, the forearm would have to turn half round in the air
      const via = compose(gun, beside, C)
      const middle = (leaves + times.on) / 2
      if (time < middle) between(start, via, easedShare(leaves, middle, time), E)
      else between(via, racking, easedShare(middle, times.on, time), E)
      // down off the magazine first: straight to the side, its knuckles went through the floor plate
      if (startHold === 'push' && time < middle) E.position.addScaledVector(v(0, -1, 0).applyQuaternion(gun.quaternion), OFF_FLOOR * Math.sin(Math.PI * easedShare(leaves, middle, time)))
      // the fingers open as they leave what they held and close on the slide once they are over it: half closed on the way, they went through it
      const opened = Math.min(middle, leaves + OPENS)
      if (time < opened) setFingers(startHold, 'free', easedShare(leaves, opened, time))
      else setFingers('free', pull, easedShare(times.on - 0.04, times.held, time))
      return
    }
    // let go at the back of the stroke: the spring alone runs the slide home, the hand goes on back off its end and comes round the side of the gun to the grip
    const opened = times.let + LET_GO.seconds
    racking.position.addScaledVector(along, pulledTo(model, active as 'rack') - (pull === 'check' ? LET_GO.checked : LET_GO.back) * easedShare(times.let - LET_GO.seconds / 2, opened, time))
    racking.position.addScaledVector(A.position.set(0, 1, 0).applyQuaternion(gun.quaternion), LET_GO.up * easedShare(times.let, opened, time))
    const share = easedShare(opened - 0.03, times.end, time)
    const via = compose(gun, beside, C)
    between(between(racking, via, share, A), between(via, grip, share, D), share, E)
    // from beside the slide it goes out to its side as it opens, not along it
    if (pull === 'check') aroundGun(gun, E, AROUND * Math.sin(Math.PI * easedShare(times.let, times.end, time)))
    setFingers(time < opened ? pull : 'free', time < opened ? 'free' : 'grip', time < opened ? easedShare(times.let, opened - 0.04, time) : easedShare(times.end - 0.18, times.end, time))
  }

  /** The support hand's way to what a digit of it works, with it and back to the grip, into `E`: `on` and `let` as in `HAMMERS`, `along` how far it is from the hold `first` to `last`. */
  const digitHand = (gun: Frame, grip: Frame, first: SupportHold, last: SupportHold, along: number, times: { readonly on: number; readonly let: number; readonly end: number }): void => {
    const away = easedShare(0, times.on, time) * (1 - easedShare(times.let, times.end, time))
    between(compose(gun, anchorFrame(first), A), compose(gun, anchorFrame(last), B), along, C)
    between(grip, C, away, E)
    aroundGun(gun, E, DIGIT_AROUND.out * Math.sin(Math.PI * away))
    E.position.addScaledVector(A.position.set(1, 0, 0).applyQuaternion(gun.quaternion), -DIGIT_AROUND.back * Math.sin(Math.PI * away))
    if (time < times.on) setFingers('grip', first, away)
    else if (time < times.let) setFingers(first, last, along)
    else setFingers(along > 0.5 ? last : first, 'grip', 1 - away)
  }

  /** Seconds over which the gun takes the piece from the hand's own way to its place's axis. */
  const GUIDED = 0.14
  const pieceFrame = frameOf(THREE), pouched = frameOf(THREE), waits = frameOf(THREE), spun = frameOf(THREE), holdInverse = frameOf(THREE)
  const xAxis = v(1, 0, 0)
  const pieceParent = frameOf(THREE), unit = v(1, 1, 1)
  /** Lays an accessory at `frame` (root space), whatever part of the gun it is on. */
  const layPiece = (object: THREE_NS.Object3D, frame: Frame): void => {
    if (!object.parent) return
    toModel.copy(model.root.matrixWorld).invert().multiply(object.parent.matrixWorld).decompose(pieceParent.position, pieceParent.quaternion, unit)
    const stretch = object.parent === model.root ? 1 : object.scale.x
    compose(gunInverse, frame, local)
    compose(inverseOf(pieceParent, wellNow), local, C)
    object.position.copy(C.position)
    object.position.x *= stretch
    object.quaternion.copy(C.quaternion)
  }
  /** The support hand with an accessory: from the grip to the pouch, with it to its place and back to the grip, into `E`; lays the piece where the hand has it. */
  const fitHand = (gun: Frame, grip: Frame, sockets: Readonly<Record<string, Frame>>, { place, object, at }: AccessoryWork): void => {
    const now = fitTime()
    const hold = anchorFrame(`piece_${place}`)
    const { kit, pouch } = carry
    const socket = sockets[(kit ?? pouch)!.socket]!
    // in the pouch the hand comes down on it as it does on a magazine, and the piece stands on the floor as that hand has it
    const over = pouch ? compose(compose(sockets[pouch.socket]!, pouch.homes[0]!, A), anchorFrame('magazine'), B) : grip
    inverseOf(hold, holdInverse)
    pouched.quaternion.multiplyQuaternions(over.quaternion, holdInverse.quaternion)
    const up = v(0, 1, 0).applyQuaternion(socket.quaternion)
    const [solid] = options.accessories!.find((each) => each.place === place)!.solids
    const inPouch = v(0, 0, 0).copy(up).applyQuaternion(C.quaternion.copy(pouched.quaternion).invert())
    const stands = Math.abs(inPouch.x) * solid!.half[0] + Math.abs(inPouch.y) * solid!.half[1] + Math.abs(inPouch.z) * solid!.half[2]
    pouched.position.copy(kit?.floor ?? v(0, 0, 0)).applyQuaternion(socket.quaternion).add(socket.position).addScaledVector(up, stands).sub(v(...solid!.center).applyQuaternion(pouched.quaternion))
    if (lain > 0) {
      // the pouch lies on the floor with the body: a long piece is taken out clear of it
      const down = v(0, 1, 0).applyQuaternion(C.quaternion.copy(pouched.quaternion).invert())
      const deep = Math.abs(down.x) * solid!.half[0] + Math.abs(down.y) * solid!.half[1] + Math.abs(down.z) * solid!.half[2]
      const middle = v(...solid!.center).applyQuaternion(pouched.quaternion).y + pouched.position.y
      pouched.position.y += lain * Math.max(0, deep + LYING - middle)
      // and off the hip, or the forearm that holds a lamp goes through it
      pouched.position.x += Math.sign(socket.position.x) * lain * OFF_HIP
    }
    const clear = kit?.clear ?? 0.1
    waits.quaternion.copy(gun.quaternion)
    waits.position.copy(beforePlace(THREE, place)).add(v(...at)).applyQuaternion(gun.quaternion).add(gun.position)
    const { left, turn, hand } = seating(place, now)
    if (now < FITS.clear) {
      pieceFrame.quaternion.copy(pouched.quaternion)
      pieceFrame.position.copy(pouched.position).addScaledVector(up, clear * easedShare(FITS.on, FITS.clear, now))
    } else if (now < FITS.before) {
      D.quaternion.copy(pouched.quaternion)
      D.position.copy(pouched.position).addScaledVector(up, clear)
      between(D, waits, easedShare(FITS.clear, FITS.before, now), pieceFrame)
    } else {
      pieceFrame.quaternion.copy(gun.quaternion)
      pieceFrame.position.copy(beforePlace(THREE, place)).multiplyScalar(left).add(v(...at)).applyQuaternion(gun.quaternion).add(gun.position)
    }
    const spin = (angle: number): Frame => {
      spun.position.copy(pieceFrame.position)
      spun.quaternion.copy(pieceFrame.quaternion).multiply(D.quaternion.setFromAxisAngle(xAxis, angle))
      return spun
    }
    if (object) {
      object.visible = now >= FITS.on
      layPiece(object, spin(turn))
      if (now >= FITS.on) holdsIt(object, spun, 1 - easedShare(FITS.before, FITS.before + GUIDED, now), layPiece)
    }
    const onPiece = compose(spin(hand), hold, target)
    if (now < FITS.on) {
      D.position.copy(onPiece.position).addScaledVector(up, OVER_POUCH)
      D.quaternion.copy(onPiece.quaternion)
      if (now < FITS.over) between(grip, D, easedShare(0, FITS.over, now), E)
      else between(D, onPiece, easedShare(FITS.over, FITS.on, now), E)
      setFingers(now < FITS.over ? 'grip' : 'free', now < FITS.over ? 'free' : `piece_${place}`, now < FITS.over ? easedShare(0, 0.14, now) : easedShare(FITS.over + 0.03, FITS.on, now))
    } else if (now < FITS.home) {
      E.position.copy(onPiece.position)
      E.quaternion.copy(onPiece.quaternion)
      setFingers('free', `piece_${place}`, 1)
    } else {
      // off it first, then round the grip
      const off = easedShare(FITS.home, FITS.let, now)
      D.position.copy(onPiece.position).addScaledVector(v(0, 1, 0).applyQuaternion(onPiece.quaternion), 0.03 * off)
      D.quaternion.copy(onPiece.quaternion)
      between(D, grip, easedShare(FITS.let - 0.04, FITS.end, now), E)
      const closes = FITS.end - 0.18
      setFingers(now < closes ? `piece_${place}` : 'free', now < closes ? 'free' : 'grip', now < closes ? off : easedShare(closes, FITS.end, now))
    }
  }

  const supportOf = (gun: Frame, sockets: Readonly<Record<string, Frame>>, grip: Frame): Frame | null => {
    inverseOf(gun, gunInverse)
    inHand.object = null
    flank = 0
    const rack = rackOf()
    if (rack && slide && throws !== 'nothing' && thrown && time >= rack.held + (rack.back - rack.held) * THROWN_AT) {
      thrown.leave(throws, gun.position, gun.quaternion)
      throws = 'nothing'
    }
    thrown?.lay(gunInverse)
    fallen?.lay(gunInverse)
    swap?.lay(gun, gunInverse)
    if (swap && onCylinderNow() && carry.pouch) {
      const { socket, homes, clear, magazines } = carry.pouch
      const loader = magazines[taken]
      if (loader) loader.visible = swap.rounds !== null || time < CYLINDER_SWAP.take
      swap.hand({ gun, gunInverse, grip, socket: sockets[socket]!, home: homes[taken] ?? homes[0]!, clear, time }, target, setFingers)
      const { held } = swap
      if (held) holdsIt(held.object, held.frame, held.share, layLoose)
      return target
    }
    if (work && (fitting() || active === 'press')) {
      if (active === 'press') digitHand(gun, grip, `press_${work.place}`, `press_${work.place}`, 0, PRESS)
      else fitHand(gun, grip, sockets, work)
      target.position.copy(E.position)
      target.quaternion.copy(E.quaternion)
      return target
    }
    if (onSlide() && rack) {
      rackHand(gun, grip, rack)
      target.position.copy(E.position)
      target.quaternion.copy(E.quaternion)
      return target
    }
    const lever = isLever(active) ? LEVER_OF[active] : null
    if (thumbing(active) || (lever && holdOf[lever])) {
      if (thumbing(active)) digitHand(gun, grip, active === 'cock' ? 'cock' : 'cocked', active === 'cock' ? 'cocked' : 'cock', easedShare(HAMMERS[active].from, HAMMERS[active].to, time), HAMMERS[active])
      else digitHand(gun, grip, lever!, `${lever!}_worked`, leverTurned(active as LeverAction, time), LEVER_HAND[active === 'lower' ? 'back' : 'stays'])
      target.position.copy(E.position)
      target.quaternion.copy(E.quaternion)
      return target
    }
    if (!reloading() || !mag || !magazineHome || !carry.pouch) return null
    const { pouch } = carry
    // the old magazine falls out along the well, then free
    if (fallen) {
      if (time >= droppedAt && !droppedOne) {
        // as it is now, with what makes it longer
        droppedOne = true
        fallen.object.clear()
        for (const piece of mag.children) fallen.object.add(piece.clone())
        const well = outOfWell(gun, magazineTall, D)
        fallen.leave(well, v(0, -GRAVITY * (time - AT.drops), 0).applyQuaternion(well.quaternion), 2)
        fallen.lay(gunInverse)
      }
    }
    const socket = sockets[pouch.socket]!
    const home = compose(socket, pouch.homes[taken]!, A)
    const lift = v(0, 1, 0).applyQuaternion(socket.quaternion)
    const spare = pouch.magazines[taken]
    if (spare) spare.visible = time < AT.on
    mag.visible = time < droppedAt || time >= AT.on
    // where the new magazine is
    if (time < droppedAt) layMagazine(mag, outOfWell(gun, (GRAVITY * Math.max(0, time - AT.drops) ** 2) / 2, magazineNow))
    if (time < AT.on) {
      magazineNow.position.copy(home.position)
      magazineNow.quaternion.copy(home.quaternion)
    } else {
      const pulled = B
      pulled.position.copy(home.position).addScaledVector(lift, pouch.clear)
      pulled.quaternion.copy(home.quaternion)
      const under = underWell(gun, UNDER_WELL, C)
      if (time < AT.clear) between(home, pulled, easedShare(AT.pull, AT.clear, time), magazineNow)
      else if (time < AT.under) {
        // half way it lies across, its lips toward the working side and its bullets ahead: the forearm turns it over by the short way
        D.position.lerpVectors(pulled.position, under.position, 0.5).add(v(0, 0, 0.05))
        const lips = v(own === -1 ? -1 : 1, 0, 0), ahead = v(0, 0, 1)
        D.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ahead, lips, new THREE.Vector3().crossVectors(ahead, lips)))
        if (time < AT.level) between(pulled, D, easedShare(AT.clear, AT.level, time), magazineNow)
        else between(D, under, easedShare(AT.level, AT.under, time), magazineNow)
      } else underWell(gun, UNDER_WELL * (1 - easedShare(AT.under, AT.home, time)), magazineNow)
      layMagazine(mag, magazineNow)
      holdsIt(mag, magazineNow, 1 - easedShare(AT.under, AT.under + (AT.home - AT.under) * 0.4, time), layMagazine)
    }
    // where the hand is
    const onMagazine = compose(magazineNow, anchorFrame('magazine'), target)
    if (time < AT.on) {
      D.position.copy(onMagazine.position).addScaledVector(lift, OVER_POUCH)
      D.quaternion.copy(onMagazine.quaternion)
      if (time < AT.over) {
        const away = easedShare(AT.leaves, AT.over, time)
        between(grip, D, away, E)
        aroundGun(gun, E, AROUND * Math.sin(Math.PI * away))
      }
      else between(D, onMagazine, easedShare(AT.over, AT.on, time), E)
      setFingers(time < AT.over ? 'grip' : 'free', time < AT.over ? 'free' : 'magazine', time < AT.over ? easedShare(0, AT.opened, time) : easedShare(AT.over + 0.04, AT.on, time))
      target.position.copy(E.position)
      target.quaternion.copy(E.quaternion)
      return target
    }
    const pushing = compose(magazineNow, anchorFrame('push'), D)
    if (time < AT.home) {
      const turned = easedShare(AT.under, AT.turned, time)
      between(onMagazine, pushing, turned, E)
      setFingers('magazine', 'push', turned)
    } else if (active === 'reload') {
      between(pushing, grip, easedShare(AT.home + 0.05, AT.back, time), E)
      setFingers('push', 'grip', easedShare(AT.back - 0.2, AT.back, time))
    } else {
      rackHand(gun, grip, rackOf()!, pushing)
    }
    target.position.copy(E.position)
    target.quaternion.copy(E.quaternion)
    return target
  }
  /** Lying on the belly the hand between the gun and the belt goes round the outside of the shoulder and the ribs the way an arm takes it (`route`), and what it holds with it. */
  const aroundFlank = (gun: Frame, sockets: Readonly<Record<string, Frame>>, route: FlankRoute): void => {
    const name = fitting() ? (carry.kit ?? carry.pouch)?.socket : reloading() ? carry.pouch?.socket : undefined
    if (!name) return
    const belt = sockets[name]!.position
    const along = Math.min(1, Math.max(0, (target.position.z - belt.z) / (gun.position.z - belt.z)))
    flank = lain * easedShare(0, FLANK.joins, along) * easedShare(0, FLANK.joins, 1 - along)
    if (flank <= 0) return
    // what it holds stays as the hand has it
    const { object, frame } = inHand
    if (object) compose(inverseOf(target, D), frame, C)
    between(target, route(along), flank, E)
    target.position.copy(E.position)
    target.quaternion.copy(E.quaternion)
    if (!object) return
    compose(target, C, E)
    frame.position.copy(E.position)
    frame.quaternion.copy(E.quaternion)
    inHand.lay(object, frame)
  }
  /** The turn of a gun `share` of the way out of its holster, for a body lying on its belly, into `leaned`. */
  const turnedOut = (share: number, x: number): void => {
    leaned.setFromAxisAngle(sideways, -FLANK.dips * share).multiply(E.quaternion.setFromAxisAngle(forward, -Math.sign(x) * FLANK.rolls * share))
  }
  return {
    get place() {
      return active && work ? work.place : null
    },
    get flank() {
      return flank
    },
    get lain() {
      return lain
    },
    set lain(share) {
      lain = share
    },
    get around() {
      return isRound && (active === 'holster' || active === 'draw') ? roundAt(active === 'holster' ? time : putEnd() - time) : null
    },
    holds: holdOf,
    fingers,
    released,
    get active() {
      return active
    },
    get time() {
      return time
    },
    get onSlide() {
      return active !== null && rackOf() !== null
    },
    get onCylinder() {
      return onCylinderNow()
    },
    get thumbed() {
      return thumbing(active) && time >= HAMMERS[active].on && time < HAMMERS[active].let ? hammerDuring(active, time) : undefined
    },
    get aside() {
      if (swap && onCylinderNow()) return swap.aside(time)
      const times = byThumb() ?? (active === 'check' && !stands ? RACKS.check : null)
      if (!times) return 0
      const { on, let: let_, end: home } = times
      return easedShare(0, on * 0.6, time) * (1 - easedShare(let_ + (home - let_) * 0.4, home, time))
    },
    get squeeze() {
      return thumbing(active) ? squeezeDuring(active, time) : 0
    },
    get holstered() {
      return holstered
    },
    putAway() {
      if (active || !carry.holster) return false
      holstered = true
      return true
    },
    takeFrom(from, seconds) {
      if (active || !carry.holster) return false
      holstered = true
      lifted = from
      isLifted = this.start('draw', undefined, seconds)
      return isLifted
    },
    get isLying() {
      return isLifted && putEnd() - time > PUT.home
    },
    get spares() {
      return (carry.pouch?.homes.length ?? 0) - taken
    },
    restock() {
      if (reloading()) return
      taken = 0
      for (const magazine of carry.pouch?.magazines ?? []) magazine.visible = true
    },
    get shrug() {
      const away = active === 'holster' ? time : active === 'draw' ? putEnd() - time : 0
      if (isRound && away > 0) return roundAt(away).lifted
      return easedShare(0, PUT.over - 0.08, away) * (1 - easedShare(PUT.open, PUT.end, away))
    },
    get homeIn() {
      return active && active !== 'holster' && !isLifted ? Math.max(0, end() - time) / rateOf() : 0
    },
    get workspace() {
      if (active === 'whip') return whipShare(whip!, time)
      if (active === 'inspect') return easedShare(0, 0.35, time) * (1 - easedShare(INSPECT_END - 0.35, INSPECT_END, time))
      const rack = stands && active === 'check' ? RACKS.check : onSlide() ? rackOf() : null
      if (rack) return easedShare(0, AT.in, time) * (1 - easedShare(rack.home, rack.end, time))
      // what the thumb works is brought before the chest, where the wrist has the range for it
      if (fitting()) return easedShare(0, AT.in, time) * (1 - easedShare(FITS.end - 0.36, FITS.end, time))
      const thumb = byThumb()
      if (thumb) return easedShare(0, AT.in, time) * (1 - easedShare(thumb.let, thumb.end, time))
      if (!reloading() && !onCylinderNow()) return 0
      const out = swap ? swap.closedAt : active === 'reload' ? AT.home : AT.rackLet
      return easedShare(0, AT.in, time) * (1 - easedShare(out, end(), time))
    },
    tilt,
    landing,
    raised,
    isMet: false,
    trunk,
    get landed() {
      return landed
    },
    desk() {
      if (active === 'whip') return whipDesk(whip!, time, raised, landing, whipped, this.isMet)
      return swap && onCylinderNow() ? swap.desk(time) : reloading() ? RELOAD_DESK : work && fitting() ? DESKS[work.place] : active === 'check' ? (stands ? CHECK_OPEN_DESK : CHECK_DESK) : thumbing(active) ? HAMMER_DESK : isLever(active) && holdOf[LEVER_OF[active]] ? THUMB_DESK : null
    },
    get racks() {
      return active === 'reload_empty' && !swap ? easedShare(AT.home, AT.rackOn, time) : 0
    },
    get back() {
      return work && (fitting() || active === 'press') ? broughtBack(work.place, work.at) : 0
    },
    get clear() {
      if (holstered) return 1
      if (!active || active === 'decock' || isLever(active)) return 0
      if (active === 'draw') return 1 - easedShare(putEnd() - PUT.away, putEnd(), time)
      // on its way to the holster the finger stays off the trigger to the end
      return easedShare(0, 0.12, time) * (active === 'holster' ? 1 : 1 - easedShare(end() - 0.12, end(), time))
    },
    start(action, what, seconds, accessory, rounds) {
      if (active) return false
      if (action === 'draw' ? !holstered || !carry.holster : holstered) return false
      if (action === 'holster' && !carry.holster) return false
      if (action.startsWith('reload') && (!carry.pouch || !(mag || swap) || (taken >= carry.pouch.homes.length && !carry.pouch.endless && !(swap && rounds !== undefined)))) return false
      if (onlySlide(action) && !slide && !(action === 'check' && swap)) return false
      if (action === 'whip' && (!whip || lain > 0.5)) return false
      if (thumbing(action) && !options.hammer) return false
      if ((action === 'fit' || action === 'remove' || action === 'press') && (!accessory || !holdOf[`${action === 'press' ? 'press' : 'piece'}_${accessory.place}`])) return false
      work = accessory ?? null
      active = action
      if (reloading()) swap?.start(rounds)
      else if (action === 'check') swap?.check()
      isRound = lain > 0.5
      if (fitting() || action === 'press') fitPace = seconds ? end() / seconds : 1
      // a revolver's two reloads differ in length: with no seconds told, its own
      if (reloading() && seconds) pace = end() / seconds
      else if (reloading() && swap) pace = 1
      if (action === 'holster' || action === 'draw') put = seconds ? end() / seconds : 1 / (options.slower ?? 1)
      if (reloading() && taken >= carry.pouch!.homes.length && rounds === undefined) {
        taken = 0
        for (const magazine of carry.pouch!.magazines) magazine.visible = true
      }
      throws = what ?? (action === 'rack' ? 'round' : action === 'clear' ? 'casing' : 'nothing')
      found = slide ? slide.position.x - slideRest : 0
      stands = action === 'check' && -found > CHECK_OPEN
      seated = action === 'check' && what !== 'nothing' && !stands
      time = 0
      droppedOne = false
      if (action === 'draw') holstered = false
      return true
    },
    cut() {
      if (!swap || !reloading()) return
      const at = swap.cut(time)
      if (at === null) return
      // still opening, it goes on to close at once; else from the closing on
      if (at === time) pace = Math.max(pace, (swap.end - time) / CYLINDER_SWAP.end * 2)
      time = at
    },
    update(dt) {
      landed = false
      if (active) {
        const before = time, rate = rateOf()
        time += dt * rate
        // a draw lying starts with the hand's way round the body
        const lateBy = active === 'draw' && isRound ? FLANK.back : 0
        if (options.sound) playCues(swap && onCylinderNow() ? swap.cues : cues[active], before - lateBy, time - lateBy, rate, options.sound)
        if (active === 'whip') landed = before < whip!.lands && time >= whip!.lands
        if (time >= end()) {
          if (active === 'holster') holstered = true
          // a round at a time takes no loader from the pouch
          if (reloading() && (swap?.rounds ?? null) === null) taken += 1
          active = null
          time = 0
          restMagazine()
          setFingers('grip', 'grip', 0)
        }
      }
      if (slide) {
        const rack = rackOf()
        const back = rack && active ? slideDuring(rack, time, active === 'reload_empty' ? foundAt(model, active) : found, pulledTo(model, active as 'rack')) : 0
        if (rack) slide.position.x = slideRest + back
        else if (time === 0) slide.position.x = slideRest
        if (seated) thrown?.seat(active === 'check' ? slideRest - slide.position.x : 0)
        if (model.parts.hood) model.parts.hood.visible = slide.position.x > slideRest - 0.001
      }
      trunk.lean = trunk.turn = 0
      if (active === 'whip') whipTrunk(whip!, time, trunk)
      if (active === 'inspect') inspectTilt(time, tilt)
      else {
        tilt.pitch = options.tilt.pitch
        tilt.lean = options.tilt.lean
      }
      swap?.update(dt, onCylinderNow() ? time : null)
      const down = fallen?.update(dt) ?? 0
      if (down > 0) options.sound?.('magazine_lands', { lead: 0, speed: down })
      const landing = thrown?.update(dt) ?? 0
      if (landing > 0) options.sound?.('casing_lands', { lead: 0, speed: landing })
      const away = active === 'holster' ? time : active === 'draw' ? putEnd() - time : 0
      released.folded = active === 'whip'
      released.support = holstered ? 1 : active === 'check' && stands ? easedShare(0, 0.3, time) * (1 - easedShare(RACKS.check.end - 0.4, RACKS.check.end, time)) : active === 'inspect' ? easedShare(0, 0.4, time) * (1 - easedShare(INSPECT_END - 0.5, INSPECT_END, time)) : active === 'whip' ? easedShare(0, whip!.lands, time) * (1 - easedShare(whip!.off + 0.16, whip!.seconds, time)) : easedShare(0, isRound ? FLANK.alone : PUT.by - 0.04, away)
      released.working = holstered ? 1 : isRound ? (away > PUT.open ? 1 - roundAt(away).lifted : 0) : easedShare(PUT.open, PUT.end, away)
    },
    dispose() {
      thrown?.dispose()
      fallen?.dispose()
      swap?.dispose()
    },
    carry(gun, sockets, chest, way) {
      if (!holstered && active !== 'holster' && active !== 'draw') return
      if (active !== 'draw') isLifted = false
      const holster = carry.holster!
      const away = holstered ? putEnd() : active === 'holster' ? time : putEnd() - time
      if (isLifted) {
        A.position.copy(lifted.position)
        A.quaternion.copy(lifted.quaternion)
      } else compose(sockets[holster.socket]!, holster.gun, A)
      B.position.copy(A.position).addScaledVector(v(0, 0, 0).copy(holster.out).applyQuaternion(sockets[holster.socket]!.quaternion), holster.clear)
      B.quaternion.copy(A.quaternion)
      if (isLifted) B.position.copy(A.position).y += LIFT
      else if (isRound) {
        // the shoulder is ahead of the hip: a gun drawn straight out along the body folds the arm past what the wrist follows, so it rolls away from the hip
        turnedOut(1, A.position.x)
        B.position.sub(A.position).applyQuaternion(leaned).add(A.position)
        B.quaternion.premultiply(leaned)
      } else if (holster.place === 'waist') {
        // over the mouth of the holster the gun leans out from the hip about its muzzle, the more the longer it is: straight up, the hand of a long one is higher beside the ribs than the arm goes
        const lean = LEAN_OUT.most * Math.min(1, Math.max(0, (holster.clear - LEAN_OUT.from) / LEAN_OUT.over)) * (A.position.x < 0 ? 1 : -1)
        leaned.setFromAxisAngle(forward, lean)
        B.position.sub(A.position).applyQuaternion(leaned).add(A.position)
        B.quaternion.premultiply(leaned)
      }
      const over = isRound ? FLANK.out.there[1] : PUT.over
      if (away >= over) {
        const into = easedShare(over, PUT.home + 0.04 * Number(isRound), away)
        if (isRound) {
          turnedOut(1 - into, A.position.x)
          C.position.copy(holster.out).applyQuaternion(sockets[holster.socket]!.quaternion).multiplyScalar(holster.clear * (1 - into)).applyQuaternion(leaned).add(A.position)
          C.quaternion.multiplyQuaternions(leaned, A.quaternion)
        } else between(B, A, into, C)
      }
      else if (isRound && way) {
        const { lifted, there } = roundAt(away)
        between(gun, way, lifted, C)
        // the arm brings it there itself: what is left between the two is taken up at the end
        between(C, B, there ** 3, C)
      }
      // from the height of the chest and over it straight, not by way of the belt
      else if (isLifted && A.position.y > chest.position.y) between(gun, B, easedShare(0, PUT.over, away), C)
      else if (away >= PUT.by) between(chest, B, easedShare(PUT.by, PUT.over, away), C)
      else between(gun, chest, easedShare(0, PUT.by, away), C)
      gun.position.copy(C.position)
      gun.quaternion.copy(C.quaternion)
    },
    follow(left) {
      const { object, frame, share } = inHand
      if (!object) return
      compose(left, frame, A)
      between(frame, A, share, B)
      inHand.lay(object, B)
    },
    support(gun, sockets, grip, route) {
      const raw = supportOf(gun, sockets, grip)
      if (raw && lain > 0 && route) aroundFlank(gun, sockets, route)
      return raw
    },
  }
}
