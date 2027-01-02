import type * as THREE_NS from 'three'
import { hasHandleNotch } from '@adatechnology/game-weapons'
import type { CartridgeDims, MagazineGunContract } from '@adatechnology/game-weapons'

import { magazineCollider } from '../engine-loose'
import type { WeaponModel } from '../models'
import type { CartridgeShape } from '../models/cartridge'
import { createFalling } from './falling'
import type { LooseWorld } from './falling'
import type { Frame, LongGunAction, LongGunActions } from './long-gun-actions'
import { boltAt, boltMoments, boltSeconds } from './magazine-gun-bolt'
import type { BoltAction, BoltPlace } from './magazine-gun-bolt'
import type { FlankRoute } from './sidearm-actions'
import { createThrownRound } from './sidearm-slide'
import type { Thrown } from './sidearm-slide'
import type { OnSidearmSound, SidearmSound } from './sidearm-sound'

/**
 * The support hand of a long gun fed by magazines (`MagazineGunContract`): off the forend to the magazine, the old one let go, a full one from the belt into the well, and back. Run dry, a gun whose bolt does not
 * stay open has its handle drawn back and turned into its notch first, and slapped off it with the magazine in: the bolt goes home on a round. One whose bolt stays open is let go by the palm on its catch
 * (`ModelParts.boltCatch`) where that hand is on the catch's side; from the other side the finger of the hand on the grip reaches the catch, and the
 * support hand goes straight back to the forend.
 * Where the contract says the handle lets it go (`closes: 'handle'`), that hand draws the handle all the way and lets go of it, from either side.
 * Times are shares of the change the rule counts (`timings.reload`), so the hand is back on the gun as it fires again. They are CHOSEN, from the order the manuals give.
 */
type Three = typeof THREE_NS
type Vec = readonly [number, number, number]

const CHANGE = { on: 0.15, pressed: 0.18, out: 0.26, belt: 0.48, taken: 0.54, under: 0.74, home: 0.84, back: 1 } as const
const EMPTY = { handle: 0.15, drawn: 0.23, notched: 0.26, on: 0.34, pressed: 0.36, out: 0.42, belt: 0.56, taken: 0.6, under: 0.75, home: 0.82, over: 0.9, slapped: 0.925, back: 1 } as const
/** Run dry with the bolt open, let go by its handle: the change first, then the handle drawn and let go. */
const RACKED = { on: 0.11, pressed: 0.13, out: 0.185, belt: 0.38, taken: 0.42, under: 0.61, home: 0.675, over: 0.81, slapped: 0.885, back: 1 } as const
/** The cover of the port is thrown open in this long, seconds. */
const COVER_OPENS = 0.05
/** How far out of the well a magazine is when it is clear of it, metres, and how far down the old one is drawn before the fingers let go. */
const UNDER_WELL = 0.13
const LETS_GO = 0.06
/** From the middle of the palm's bones to the face of what lies in it, metres. */
const PALM = 0.018
/** The hand goes this far out of the body on its way from the belt. */
const AROUND = 0.08
const FLANK_JOINS = 0.25
/** The hand comes to the belt from this far over the magazine, metres, for the last share of its way there; and draws the new one straight up for the first share of its way back. */
const OVER_BELT = 0.07
const STRAIGHT = { down: 0.3, up: 0.3 } as const
/** The slap comes from this far over the handle, metres. */
const SLAP_FROM = 0.05
/** The paddle's turn and the button's way in as they are pressed (`ModelParts.magRelease`, `magReleaseButton`). */
const PADDLE = 0.35
/** The catch's turn as the palm presses it, and how long before and after the bolt goes it is pressed, share of the change. */
const CATCH = { turn: 0.2, press: 0.012 } as const
const EMPTY_KG = 0.17
/** The bolt after a shot: back and home, seconds. The kick each shot adds, against a 12 gauge's 1, the most of a burst, and how fast it leaves, seconds. */
const BOLT = { seconds: 0.06, travel: 0.045 } as const
const KICK = { each: 0.22, most: 0.5, leaves: 0.11 } as const

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export type MagazineGunHold = 'magazine' | 'spare' | 'handle' | 'slap' | 'tap'
export type MagazineGunAction = LongGunAction | BoltAction
const isBoltWork = (action: MagazineGunAction | null): action is BoltAction => action !== null && action !== 'reload' && action !== 'reload_empty'
type Anchor = { offset: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }

export interface MagazineGunOptions {
  readonly THREE: Three
  readonly model: WeaponModel
  /** The hand on the grip: the other one does the work. */
  readonly side: 'R' | 'L'
  readonly contract: MagazineGunContract
  /** The magazines on the belt: the pouch's socket on the body, and where each is in it. */
  readonly pouch: { readonly socket: string; readonly homes: readonly Frame[]; /** How far up a magazine is clear of its sleeve, metres. */ readonly clear: number; readonly magazines: readonly THREE_NS.Object3D[] }
  /** Seconds a change of magazine takes (`timings.reload`). */
  readonly seconds: number
  /** What is thrown out of the port when the bolt is worked by hand; left out: nothing is drawn. */
  readonly cartridge?: { readonly dims: CartridgeDims; readonly shape: CartridgeShape }
  readonly sound?: OnSidearmSound
  readonly loose?: LooseWorld
}

export interface MagazineGunActions extends Omit<LongGunActions, 'holds' | 'fingers' | 'active' | 'start'> {
  readonly active: MagazineGunAction | null
  /** `thrown`: what is in the chamber as the bolt is worked. */
  start(action: MagazineGunAction, thrown?: Thrown): boolean
  /** Whether the hands can do that with this bolt, as it stands now. */
  can(action: string): action is BoltAction
  /** The handle hangs in its notch with the bolt behind, left there by hand. */
  readonly notched: boolean
  /** The bolt was worked by hand in the last `update`: drawn and let go, left in its notch, or let go from it; null: it was not. */
  readonly worked: 'racked' | 'held' | 'freed' | null
  readonly holds: Readonly<Record<MagazineGunHold, Anchor>>
  readonly fingers: { readonly from: 'grip' | MagazineGunHold; readonly to: 'grip' | MagazineGunHold; readonly share: number } | undefined
}

/** The hands work it: its magazine and its handle are drawn as parts that move. */
export const worksByMagazine = ({ parts }: WeaponModel): boolean => Boolean(parts.mag && parts.boltHandle && parts.boltHandlePull)

export const createMagazineGunActions = ({ THREE, model, side, contract, pouch, seconds, cartridge, sound, loose }: MagazineGunOptions): MagazineGunActions => {
  const { mag, boltHandle, boltHandlePull, boltCatch, bolt, magRelease, magReleaseButton, portCover } = model.parts
  if (!mag || !boltHandle || !boltHandlePull) throw new Error('createMagazineGunActions: the model has no magazine or no handle that moves')
  const v = (x = 0, y = 0, z = 0): THREE_NS.Vector3 => new THREE.Vector3(x, y, z)
  const frame = (): { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => ({ position: v(), quaternion: new THREE.Quaternion() })
  /** The support hand's own side of the gun: the left of a right-handed shooter. */
  const own = side === 'L' ? 1 : -1
  const one = v(1, 1, 1)
  const matrixOf = ({ position, quaternion }: Frame): THREE_NS.Matrix4 => new THREE.Matrix4().compose(position, quaternion, one)
  const toFrame = (matrix: THREE_NS.Matrix4, into: { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }): Frame => {
    matrix.decompose(into.position, into.quaternion, v())
    return into
  }
  const boxOf = (part: THREE_NS.Object3D): THREE_NS.Box3 => {
    const box = new THREE.Box3(), back = model.root.matrixWorld.clone().invert()
    part.traverse((child) => {
      const { geometry } = child as THREE_NS.Mesh
      if (!geometry) return
      const at = geometry.getAttribute('position'), into = back.clone().multiply(child.matrixWorld), point = v()
      for (let i = 0; i < at.count; i++) box.expandByPoint(point.fromBufferAttribute(at, i).applyMatrix4(into))
    })
    return box
  }
  model.root.updateWorldMatrix(true, true)

  /** A hand by where its fingers point and where its back faces, for the left hand; the right one is its mirror image, with the thumb the other way along its own z. */
  const handAt = (offset: THREE_NS.Vector3, fingers: Vec, back: Vec): Anchor => {
    const x = v(fingers[0], fingers[1], -own * fingers[2]).normalize()
    const y = v(back[0], back[1], -own * back[2])
    y.addScaledVector(x, -y.dot(x)).normalize()
    offset.addScaledVector(y, PALM)
    return { offset, quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, v().crossVectors(x, y))) }
  }
  const magBox = boxOf(mag), magSize = magBox.getSize(v()), magMiddle = magBox.getCenter(v())
  /** The middle of the magazine from front to back at a height of it: a curved one is not under itself. */
  const middleAt = (y: number): number => {
    const back = model.root.matrixWorld.clone().invert(), point = v()
    let least = Infinity, most = -Infinity
    mag.traverse((child) => {
      const { geometry } = child as THREE_NS.Mesh
      if (!geometry) return
      const at = geometry.getAttribute('position'), into = back.clone().multiply(child.matrixWorld)
      for (let i = 0; i < at.count; i++) {
        point.fromBufferAttribute(at, i).applyMatrix4(into)
        if (Math.abs(point.y - y) > magSize.y * 0.16) continue
        least = Math.min(least, point.x)
        most = Math.max(most, point.x)
      }
    })
    return least < most ? (least + most) / 2 : magMiddle.x
  }
  const onMagazine = (down: number, fingers: Vec): Anchor => {
    const y = magBox.max.y - magSize.y * down
    return handAt(v(middleAt(y), y, magMiddle.z + (own * magSize.z) / 2), fingers, [-0.15, 0, -1])
  }
  const handleBox = boxOf(boltHandle), handleTip = handleBox.getCenter(v())
  handleTip.z = own < 0 ? Math.min(handleTip.z, handleBox.min.z + 0.01) : handleTip.z
  const isAcross = handleTip.z * own < 0
  const handleTop = v(handleTip.x, handleBox.max.y, handleTip.z)
  /** The handle lets the open bolt go. */
  const racks = contract.bolt !== 'open' && contract.holdsOpen === true && contract.closes === 'handle'
  const catchBox = boltCatch && contract.holdsOpen === true && !racks ? boxOf(boltCatch) : null
  const catchMiddle = catchBox?.getCenter(v())
  /** The support hand is on the side the catch is on: its palm lets the bolt go. */
  const isByCatch = catchMiddle !== undefined && catchMiddle.z * own > 0
  const isByFinger = catchMiddle !== undefined && !isByCatch
  const holds: Record<MagazineGunHold, Anchor> = {
    magazine: onMagazine(0.42, [0.72, 0.6, 0.25]),
    // by its base, the fingers up along it: from above on the belt, from below at the well
    spare: onMagazine(0.8, [-0.35, 0.9, 0.1]),
    // the fingers over the handle from its own side, drawing it back; a hand from the other side comes over the top of the gun to it
    // a handle at the rear, over the stock, is hooked from its own side, the fingers across before it
    handle: contract.charging?.side === 'rear' ? handAt(v(handleTip.x + 0.004, handleTip.y - 0.02, handleTip.z + own * 0.04), [0.08, 0.8, 0.6], [0.6, 0.35, -0.7]) : isAcross ? handAt(handleTip.clone().add(v(0.008, 0, 0)), [0.3, 0.8, 0.5], [0.6, 0.2, -0.75]) : handAt(handleTip.clone().add(v(0.008, 0, 0)), [0.2, 0.85, 0.5], [0.8, 0.1, -0.6]),
    // an open hand from above and from its own side, the elbow under it
    slap: isByCatch && catchBox && catchMiddle ? handAt(v(catchMiddle.x, catchBox.max.y - 0.005, own < 0 ? catchBox.min.z : catchBox.max.z), [0.62, 0.76, 0.18], [-0.1, 0.12, -1]) : handAt(handleTop.add(v(-0.03, -0.004, 0)), [0.7, 0.65, 0.3], [-0.3, 0.45, -0.85]),
    // the open palm up under the magazine
    tap: handAt(v(middleAt(magBox.min.y), magBox.min.y, magMiddle.z), [0.45, 0, 0.9], [0, -1, 0]),
  }
  const inverseHolds = Object.fromEntries(Object.entries(holds).map(([name, { offset, quaternion }]) => [name, matrixOf({ position: offset, quaternion }).invert()])) as Record<MagazineGunHold, THREE_NS.Matrix4>
  const holdMatrix = Object.fromEntries(Object.entries(holds).map(([name, { offset, quaternion }]) => [name, matrixOf({ position: offset, quaternion })])) as Record<MagazineGunHold, THREE_NS.Matrix4>

  /** The magazine at rest: its place in what it hangs from, that in the gun, and the magazine in the gun. */
  const parent = mag.parent!
  const magRest = { position: mag.position.clone(), quaternion: mag.quaternion.clone() }
  const inRoot = model.root.matrixWorld.clone().invert().multiply(parent.matrixWorld), outOfRoot = inRoot.clone().invert()
  const restMatrix = new THREE.Matrix4().compose(magRest.position, magRest.quaternion, mag.scale)
  const magHome = matrixOf(toFrame(inRoot.clone().multiply(restMatrix), frame()))
  const magHomeInverse = magHome.clone().invert()
  /** Down along the magazine, out of the well. */
  const down = v(0, -1, 0)
  const scratch = v()
  /** The magazine laid where the gun would have it if the gun were moved by `moved` (the gun's own space). */
  const layMagazine = (moved: THREE_NS.Matrix4): void => {
    outOfRoot.clone().multiply(moved).multiply(inRoot).multiply(restMatrix).decompose(mag.position, mag.quaternion, scratch)
  }
  const restMagazine = (): void => {
    mag.position.copy(magRest.position)
    mag.quaternion.copy(magRest.quaternion)
    mag.visible = true
  }
  const old = mag.clone()
  old.visible = false
  old.scale.multiply(new THREE.Vector3().setFromMatrixScale(inRoot))
  model.root.add(old)
  const fallen = createFalling(THREE, old, {
    radius: magSize.z / 2,
    along: [0, 1, 0],
    collider: () => magazineCollider(magSize.toArray(), old.worldToLocal(model.root.localToWorld(magMiddle.clone())).toArray(), EMPTY_KG),
    ...(loose ? { loose } : {}),
  })

  const handleRest = { position: boltHandle.position.clone(), turn: boltHandle.rotation.x }
  const boltRest = bolt?.position.x ?? 0, paddleRest = magRelease?.rotation.z ?? 0, buttonRest = magReleaseButton?.position.z ?? 0
  const boltTravel = model.parts.stroke ?? BOLT.travel
  /** Something closed is to be opened, or let go: any gun run dry but one that fires from an open bolt. */
  const chambers = contract.bolt !== 'open'
  /** The bolt is not back by itself: the handle is drawn before the magazine is changed. */
  const draws = chambers && contract.holdsOpen !== true
  const catchRest = boltCatch?.rotation.x ?? 0

  const lastGun = frame(), target = frame(), from = frame(), last = frame()
  const gunMatrix = new THREE.Matrix4(), gunInverse = new THREE.Matrix4(), asked = new THREE.Matrix4()
  const thrown = cartridge && model.parts.eject ? createThrownRound(THREE, model, cartridge, loose) : null
  const hasNotch = boltHandlePull.turn > 0 && hasHandleNotch(model.id)
  let active: MagazineGunAction | null = null
  /** The handle was left in its notch; `starts`: it was as the reload began, with nothing to draw. */
  let notched = false, startsNotched = false
  let throws: Thrown = 'nothing'
  let worked: MagazineGunActions['worked'] = null
  let time = 0
  let back = -1
  /** The pace of the body now, and of the change under way: the rule plans it whole as it begins. */
  let paceNow = 1, pace = 1
  let lain = 0
  let flank = 0
  let loading = 0
  let kick = 0
  let shot = -1
  let spare = 0
  let isStarted = false
  let hasLeft = false
  let fingers: MagazineGunActions['fingers']
  /** The magazine in the hand this frame goes where the arm got to; in the well it is the gun's. */
  let carried: 'magazine' | 'spare' | null = null
  const played = new Set<string>()
  const play = (id: SidearmSound, when: number, now: number): void => {
    if (now < when || played.has(id)) return
    played.add(id)
    sound?.(id, { lead: 0 })
  }
  const between = (a: Frame, b: Frame, share: number): void => {
    target.position.lerpVectors(a.position, b.position, share)
    target.quaternion.slerpQuaternions(a.quaternion, b.quaternion, share)
  }
  const A = frame(), B = frame()
  /** Half way between the belt and the gun the fingers point where the gun does and the palm faces across the body: the forearm turns over by its short way, with the elbow down. */
  const middle = new THREE.Quaternion(), early = new THREE.Quaternion(), late = new THREE.Quaternion()
  const turnedOver = (a: Frame, b: Frame, share: number): void => {
    const ahead = v(1, 0, 0).applyQuaternion(lastGun.quaternion).setY(0).normalize()
    const backOf = v(0, 0, own).applyQuaternion(lastGun.quaternion).setY(0)
    backOf.addScaledVector(ahead, -backOf.dot(ahead)).normalize()
    middle.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ahead, backOf, v().crossVectors(ahead, backOf)))
    target.position.lerpVectors(a.position, b.position, share)
    early.slerpQuaternions(a.quaternion, middle, share)
    late.slerpQuaternions(middle, b.quaternion, share)
    target.quaternion.slerpQuaternions(early, late, share)
  }
  const onGun = (name: MagazineGunHold, moved: THREE_NS.Matrix4 | null, into: typeof A): Frame => toFrame(gunMatrix.clone().multiply(moved ?? new THREE.Matrix4()).multiply(holdMatrix[name]), into)
  const setFingers = (a: 'grip' | MagazineGunHold, b: 'grip' | MagazineGunHold, share: number): void => {
    fingers = { from: a, to: b, share }
  }
  /** The handle's way: drawn back 0..1, turned up into its notch 0..1. */
  const handleMoved = (drawn: number, turned: number): void => {
    boltHandle.position.x = handleRest.position.x - boltHandlePull.travel * drawn
    boltHandle.rotation.x = handleRest.turn + boltHandlePull.turn * turned
  }
  const drawnBy = (share: number): THREE_NS.Matrix4 => new THREE.Matrix4().makeTranslation(-boltHandlePull.travel * share, 0, 0)
  /** Where the handle is as the bolt is let go: back in its notch if the hand drew it, else at rest. */
  const slapped = drawnBy(draws ? 1 : 0)
  const slapFrom = (away: number): THREE_NS.Matrix4 => (isByCatch ? new THREE.Matrix4().makeTranslation(0, 0, own * away) : slapped.clone().multiply(new THREE.Matrix4().makeTranslation(0, away, 0)))
  const pressCatch = (at: number): void => {
    if (boltCatch && catchBox) boltCatch.rotation.x = catchRest + CATCH.turn * eased(EMPTY.slapped - CATCH.press, EMPTY.slapped, at) * (1 - eased(EMPTY.slapped + CATCH.press, EMPTY.slapped + 3 * CATCH.press, at))
  }
  const lowered = (by: number): THREE_NS.Matrix4 => new THREE.Matrix4().makeTranslation(down.x * by, down.y * by, down.z * by)

  let boltBack = 0
  /** The cover of the port: 0 shut, 1 open; nobody shuts it again. */
  let cover = 0
  const coverShut = portCover?.rotation.x ?? 0, coverOpen = model.parts.portCoverOpen ?? coverShut
  /** The handle and the bolt as nobody works them: home, or behind in the notch. */
  const restBolt = (): void => {
    boltBack = notched ? 1 : 0
    handleMoved(boltBack, boltBack)
  }
  const leaveOff = (): void => {
    if (!active) return
    active = null
    back = 0
    from.position.copy(last.position)
    from.quaternion.copy(last.quaternion)
    for (const piece of pouch.magazines) piece.visible = true
    carried = null
    restMagazine()
    restBolt()
    thrown?.seat(0)
    if (magRelease) magRelease.rotation.z = paddleRest
    if (magReleaseButton) magReleaseButton.position.z = buttonRest
    if (boltCatch) boltCatch.rotation.x = catchRest
  }

  /** The change from the hand on the way to the magazine: `T` its moments, `at` the share of the reload. */
  const change = (T: typeof CHANGE | typeof EMPTY | typeof RACKED, at: number, came: Frame, cameHolding: 'grip' | 'handle', starts: number, socket: Frame): number => {
    const pressed = eased(T.on, T.pressed, at) * (1 - eased(T.out, T.out + 0.05, at))
    if (magRelease) magRelease.rotation.z = paddleRest + PADDLE * pressed
    const home = pouch.homes[spare]!
    const atBelt = matrixOf(socket).multiply(matrixOf(home)).multiply(magHomeInverse)
    const lift = v(0, 1, 0).applyQuaternion(socket.quaternion)
    if (at < T.on) {
      const go = eased(starts, T.on, at)
      between(came, onGun('magazine', null, B), go)
      setFingers(cameHolding, 'magazine', go)
      return 1
    }
    if (at < T.out) {
      const moved = lowered(LETS_GO * eased(T.pressed, T.out, at))
      layMagazine(moved)
      toFrame(gunMatrix.clone().multiply(moved).multiply(holdMatrix.magazine), target)
      setFingers('magazine', 'magazine', 1)
      return 1
    }
    if (!hasLeft) {
      hasLeft = true
      layMagazine(lowered(LETS_GO))
      const world = toFrame(gunMatrix.clone().multiply(lowered(LETS_GO)).multiply(magHome), frame())
      fallen.leave(world, v(0, -0.4, 0), 2)
      mag.visible = false
    }
    if (at < T.taken) {
      const go = eased(T.out, T.belt, at)
      const lands = eased(1 - STRAIGHT.down, 1, go)
      toFrame(atBelt.clone().multiply(holdMatrix.spare), B).position.addScaledVector(lift, OVER_BELT * (1 - lands))
      turnedOver(onGun('magazine', lowered(LETS_GO), A), B, eased(0, 1 - STRAIGHT.down, go))
      target.position.addScaledVector(scratch.set(0, 0, 1).applyQuaternion(socket.quaternion), AROUND * (1 - lain) * Math.sin(Math.PI * go))
      setFingers('magazine', 'spare', go)
      return 1 - go
    }
    if (pouch.magazines[spare]) pouch.magazines[spare]!.visible = false
    mag.visible = true
    if (at < T.under) {
      const go = eased(T.taken, T.under, at)
      toFrame(atBelt.clone().multiply(holdMatrix.spare), A).position.addScaledVector(lift, pouch.clear * eased(0, STRAIGHT.up, go))
      turnedOver(A, onGun('spare', lowered(UNDER_WELL), B), eased(STRAIGHT.up, 1, go))
      target.position.addScaledVector(scratch.set(0, 0, 1).applyQuaternion(socket.quaternion), AROUND * (1 - lain) * Math.sin(Math.PI * go))
      carried = 'spare'
      setFingers('spare', 'spare', 1)
      return go
    }
    const moved = lowered(UNDER_WELL * (1 - eased(T.under, T.home, at)))
    layMagazine(moved)
    toFrame(gunMatrix.clone().multiply(moved).multiply(holdMatrix.spare), target)
    setFingers('spare', 'spare', 1)
    return 1
  }

  return {
    holds,
    get fingers() {
      return fingers
    },
    get active() {
      return active
    },
    travel: 0,
    get kick() {
      return kick
    },
    get loading() {
      return loading
    },
    get notched() {
      return notched
    },
    get worked() {
      return worked
    },
    can: (action): action is BoltAction => (action === 'hold_open' ? hasNotch && !notched : action === 'let_go' ? notched : action === 'clear' ? true : (action === 'rack' || action === 'check') && chambers && !notched),
    start(action, inChamber = 'round') {
      if (active || (!isBoltWork(action) && pouch.homes.length === 0)) return false
      active = action
      startsNotched = notched
      throws = inChamber
      time = 0
      pace = paceNow
      isStarted = hasLeft = false
      played.clear()
      return true
    },
    // the rule loads a magazine at once: it has no rounds to follow
    feed: () => undefined,
    work: () => undefined,
    end: leaveOff,
    hand: () => undefined,
    eject: () => undefined,
    fired(rounds) {
      if (rounds <= 0) return
      shot = 0
      kick = Math.min(KICK.most, kick + KICK.each * rounds)
    },
    update(dt) {
      kick = kick < 1e-3 ? 0 : kick * Math.exp(-dt / KICK.leaves)
      if (shot >= 0) shot = shot > BOLT.seconds ? -1 : shot + dt
      worked = null
      if (isBoltWork(active)) {
        const before = time, { throws: out, home, hung } = boltMoments(active)
        time += dt
        const passes = (moment: number): boolean => before < moment && time >= moment
        if (passes(out) && throws !== 'nothing') thrown?.leave(throws, lastGun.position, lastGun.quaternion)
        if (active === 'rack' && passes(out)) worked = 'racked'
        if (passes(hung)) [notched, worked] = [true, 'held']
        if (active === 'let_go' && passes(home)) [notched, worked] = [false, 'freed']
        if (time >= boltSeconds(active)) {
          active = null
          back = -1
          fingers = undefined
          thrown?.seat(0)
          restBolt()
        }
      } else if (active) {
        time += dt
        if (time >= seconds * pace) {
          active = null
          back = -1
          fingers = undefined
          carried = null
          for (const piece of pouch.magazines) piece.visible = true
          spare = (spare + 1) % pouch.homes.length
          restMagazine()
          restBolt()
        }
      } else if (back >= 0) {
        back += dt
        if (back >= 0.22) back = -1
      }
      if (bolt) bolt.position.x = boltRest - boltTravel * Math.max(boltBack, shot >= 0 ? Math.sin((Math.PI * Math.min(shot, BOLT.seconds)) / BOLT.seconds) : 0)
      if (portCover && cover < 1 && (cover > 0 || boltBack > 0 || shot >= 0)) {
        cover = Math.min(1, cover + dt / COVER_OPENS)
        portCover.rotation.x = coverShut + (coverOpen - coverShut) * cover
      }
      const ends = isBoltWork(active) ? boltSeconds(active) - 0.3 : seconds * pace * 0.86
      loading = Math.min(1, Math.max(0, loading + ((active && time < ends ? 1 : -1) * dt) / 0.25))
      const landing = Math.max(fallen.update(dt), 0), ejected = thrown?.update(dt) ?? 0
      if (ejected > 0) sound?.('casing_lands', { lead: 0, speed: ejected })
      if (landing > 0) sound?.('magazine_lands', { lead: 0, speed: landing })
    },
    settled() {
      const inverse = toFrame(matrixOf(lastGun).invert(), frame())
      fallen.lay(inverse)
      thrown?.lay(inverse)
    },
    support(gun, sockets, forend, route?: FlankRoute) {
      lastGun.position.copy(gun.position)
      lastGun.quaternion.copy(gun.quaternion)
      gunMatrix.copy(matrixOf(gun))
      gunInverse.copy(gunMatrix).invert()
      flank = 0
      fingers = undefined
      carried = null
      if (!active) {
        if (back < 0) return null
        const go = eased(0, 0.22, back)
        between(from, forend, go)
        last.position.copy(target.position)
        last.quaternion.copy(target.quaternion)
        return target
      }
      if (!isStarted) {
        isStarted = true
        from.position.copy(back >= 0 ? last.position : forend.position)
        from.quaternion.copy(back >= 0 ? last.quaternion : forend.quaternion)
        back = -1
      }
      if (isBoltWork(active)) {
        const { from: a, to: b, share, drawn, turned, held, off } = boltAt(active, time), { pulls, home, hits } = boltMoments(active)
        if (time >= hits) play('mag_seat', hits, time)
        play('charging_handle_pull', pulls, time)
        play('slide_release', home, time)
        boltBack = drawn
        handleMoved(drawn, turned)
        // a round comes out of the chamber with the bolt, on its extractor, until it is thrown
        const isIn = throws !== 'nothing' && drawn > 0 && (active === 'check' || time < boltMoments(active).throws) && time < home + 1e-6
        thrown?.seat(isIn ? boltTravel * drawn : 0, throws === 'casing')
        const placeOf = (place: BoltPlace, into: typeof A): Frame =>
          place === 'grip' ? (time < pulls && active !== 'let_go' ? from : active === 'let_go' && time < hits ? from : forend) : onGun(place, place === 'handle' ? drawnBy(held) : place === 'slap' ? drawnBy(1).multiply(new THREE.Matrix4().makeTranslation(0, off, 0)) : lowered(off), into)
        between(placeOf(a, A), placeOf(b, B), share)
        setFingers(a, b, share)
        last.position.copy(target.position)
        last.quaternion.copy(target.quaternion)
        return target
      }
      const at = time / (seconds * pace), socket = sockets[pouch.socket]
      if (!socket) return null
      const isDry = (active === 'reload_empty' || startsNotched) && chambers
      /** The hand draws the handle first: a dry gun whose bolt nobody left behind. */
      const isDrawn = draws && !startsNotched
      const isRacked = isDry && racks
      const T = isRacked ? RACKED : isDry ? EMPTY : CHANGE
      if (isRacked && at < RACKED.slapped) boltBack = 1
      let along = 1
      if (isDry && !racks && at < EMPTY.notched) {
        const drawn = isDrawn ? eased(EMPTY.handle, EMPTY.drawn, at) : 0
        if (isDrawn) {
          play('charging_handle_pull', EMPTY.handle, at)
          boltBack = drawn
          handleMoved(drawn, eased(EMPTY.drawn, EMPTY.notched, at))
          const go = eased(0, EMPTY.handle, at)
          between(from, onGun('handle', drawnBy(drawn), B), go)
          setFingers('grip', 'handle', go)
        } else {
          boltBack = 1
          if (startsNotched) handleMoved(1, 1)
          target.position.copy(from.position)
          target.quaternion.copy(from.quaternion)
        }
      } else if (at < T.home) {
        const isFromHandle = isDry && isDrawn
        play('mag_release', T.pressed, at)
        play('mag_out', T.out, at)
        play('mag_insert', T.under + 0.03, at)
        along = change(T, at, isFromHandle ? onGun('handle', drawnBy(1), frame()) : from, isFromHandle ? 'handle' : 'grip', isDry && !racks ? EMPTY.notched : 0, socket)
      } else {
        restMagazine()
        play('mag_seat', T.home, at)
        if (isRacked) {
          // to the handle, all the way back with it, and off it: it goes home with the bolt
          const isDrawing = at < RACKED.slapped
          const drawn = isDrawing ? eased(RACKED.over, RACKED.slapped, at) : 1 - eased(RACKED.slapped, RACKED.slapped + 0.02, at)
          play('charging_handle_pull', RACKED.over, at)
          play('slide_release', RACKED.slapped, at)
          if (!isDrawing) boltBack = drawn
          handleMoved(drawn, 0)
          const go = isDrawing ? eased(RACKED.home, RACKED.over, at) : eased(RACKED.slapped, RACKED.back, at)
          if (isDrawing) between(onGun('spare', null, A), onGun('handle', drawnBy(drawn), B), go)
          else between(onGun('handle', drawnBy(1), A), forend, go)
          setFingers(isDrawing ? 'spare' : 'handle', isDrawing ? 'handle' : 'grip', go)
        } else if (isDry && at < EMPTY.slapped && !isByFinger) {
          // over the handle or beside the catch, and onto it
          const over = slapFrom(SLAP_FROM * (1 - eased(EMPTY.over, EMPTY.slapped, at)))
          boltBack = 1
          pressCatch(at)
          const go = eased(EMPTY.home, EMPTY.over, at)
          between(onGun('spare', null, A), onGun('slap', over, B), go)
          setFingers('spare', 'slap', go)
        } else {
          if (isDry) {
            play('slide_release', EMPTY.slapped, at)
            const goes = 1 - eased(EMPTY.slapped, EMPTY.slapped + 0.02, at)
            boltBack = goes
            if (draws) handleMoved(goes, goes)
            if (at >= EMPTY.slapped) notched = false
            pressCatch(at)
          }
          const isSlapped = isDry && !isByFinger
          const begins = isSlapped ? EMPTY.slapped : T.home, holding = isSlapped ? 'slap' : 'spare'
          const go = eased(begins, T.back, at)
          between(onGun(holding, isSlapped ? slapped : null, A), forend, go)
          setFingers(holding, 'grip', go)
        }
      }
      if (route && lain > 0) {
        flank = lain * eased(0, FLANK_JOINS, along) * eased(0, FLANK_JOINS, 1 - along)
        if (flank > 0) {
          const way = route(along), was = { position: target.position.clone(), quaternion: target.quaternion.clone() }
          between(was, way, flank)
        }
      }
      last.position.copy(target.position)
      last.quaternion.copy(target.quaternion)
      if (carried) layMagazine(asked.copy(gunInverse).multiply(matrixOf(target)).multiply(inverseHolds[carried]))
      return target
    },
    get flank() {
      return flank
    },
    get lain() {
      return lain
    },
    set lain(on) {
      lain = on
    },
    get pace() {
      return pace
    },
    set pace(times) {
      paceNow = times
    },
    atPort(gun) {
      return onGunFrom(gun)
    },
    follow(left) {
      if (carried) layMagazine(asked.copy(gunInverse).multiply(matrixOf(left)).multiply(matrixOf(target)).multiply(inverseHolds[carried]))
    },
    dispose() {
      fallen.dispose()
      thrown?.dispose()
      old.removeFromParent()
    },
  }

  /** The farthest the hand goes on the gun now, for a gun that lies at `gun`: the handle while a dry gun is opened, or a magazine under the well. The body draws the gun in to what its arm reaches. */
  function onGunFrom(gun: Frame): THREE_NS.Vector3 {
    if (isBoltWork(active)) return toFrame(matrixOf(gun).multiply(holdMatrix[active === 'clear' && time < 0.4 ? 'tap' : 'handle']), frame()).position
    if (active === 'reload_empty' && draws && !startsNotched && time < EMPTY.drawn * seconds * pace) return toFrame(matrixOf(gun).multiply(holdMatrix.handle), frame()).position
    return toFrame(matrixOf(gun).multiply(lowered(UNDER_WELL)).multiply(holdMatrix.spare), frame()).position
  }
}
