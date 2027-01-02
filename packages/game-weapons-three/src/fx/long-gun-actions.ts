import type * as THREE_NS from 'three'

import { PUMP_CYCLE } from '../animation/cycle-clips'
import { PUMP_TRAVEL } from '../animation/context'
import type { WeaponModel } from '../models'
import { buildRound } from '../models/cartridge'
import type { CartridgeShape } from '../models/cartridge'
import { modelKit } from '../models/kit'
import { LONG_GUN_KICK } from './long-gun-stance'
import type { ShellHome } from './shell-carrier'
import type { LooseWorld } from './falling'
import type { OnSidearmSound } from './sidearm-sound'
import type { FlankRoute } from './sidearm-actions'
import { createThrownRound } from './sidearm-slide'
import { TUBE_ROUND_LYING, handBackSeconds } from '@adatechnology/game-weapons'
import type { CartridgeDims } from '@adatechnology/game-weapons'

/**
 * What the hands do with a pump gun fed by a tube: the forend racked after each shot (the bolt with it, the case out of the open port), the rounds put in one at a time from the belt,
 * the forend worked once after the last round when the gun was run dry (nothing in the chamber; a loaded chamber is left alone). The rule keeps the time of it (`planReload`).
 */
type Three = typeof THREE_NS
export type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
export type LongGunAction = 'reload' | 'reload_empty'

/** The shell in the support hand, rounds drawn at their place in it (the shell's frame: x from the rim to the mouth, -y toward the palm's back). */
const PALM_UNDER = 0.0278
/** The fingers across the shell a little toward its mouth, radians: square to it, the wrist runs out of its turn under the port and the shell goes in askew. */
const SHELL_SLANT = 0.5
/** The rounds one at a time, as shares of the time of one: the hand down at the belt, the shell taken, at the port, pushed in. */
const ROUND = { atBelt: 0.38, leaves: 0.5, atPort: 0.8 } as const
/** How far before the port the shell comes to it, and how far out of the chest the hand goes on its way from the belt at the waist: crouched, the chest hangs over the belt, and out of the waist the way led into it. */
const PUSH = 0.05
const AROUND = 0.12
/** Lying on the belly: the share of the way between the belt and the port the hand takes to join the arm's own way round the flank, and to leave it. */
const FLANK_JOINS = 0.25
/** Lying, the palm comes to a shell on the flank turned this far about it, radians: from outside and above, not from under the hip. */
const FLANK_TURN = 3.1
/**
 * The arm lying on the belly as a shell is fetched, degrees (the order of `ArmIk.led`), by what the loops hang on: the `belt` of the trousers, or the `chest` or the `side` of the vest, a hand and a half nearer the
 * shoulder, where the elbow is bent 50 degrees more. The two of the vest are 10 cm apart round the body: by one way for both, the palm went 50 mm into the floor at the side.
 * `hand`: on a shell, from the loop behind the flank to the one farthest round to the front, evenly; those between are shared out from the two beside them. The wrist is bent back over the shell, where the way round
 * the flank has it bent the other way. On the vest every loop has its own: each lies another way against the ribs, and shared out from the ends alone the fingers were 29 mm in them. Led past its ends, or by another
 * place's, the arm leaps between there and the shell.
 * `way`: what bends it on the way from there to the port (a Bezier curve that ends in `port`), found by a search for the least the hand and the elbow go in any frame, with the drawn hand as it is led there from every
 * loop (what the two ends are off the way shared out along it), over the floor and out of the trunk on both bodies. Measured on the way of the arm alone, the belt's put the drawn hand 32 mm into the chest.
 * The way to a magazine ends with the palm turned 100 degrees from a shell at the port, and bends the wrist back in its first third: the hand went once round and back, 480 degrees in 15 frames.
 */
const FETCH_ARM = {
  belt: { hand: [[-62, 1, -1, 95, -31, 79, 2], [-15, 25, 36, 84, -25, 53, 5]], way: [[-70, 46, -15, 183, -91, 66, -6], [-13, 101, -37, 87, -73, 21, -16], [103, 101, -22, 98, -39, 32, 28]], port: [123, -16, 12, 45, -84, -17, -25] },
  chest: {
    hand: [
      [-35, 36, 65, 135, 35, 38, -7],
      [-55, 58, 57, 132, -79, 93, 0],
      [-53, 48, 39, 139, -5, 41, -15],
      [-33, 62, 32, 124, -32, 71, -6],
      [-43, 47, 29, 126, -30, 65, 4],
      [-38, 37, 36, 115, -34, 45, 32],
      [-45, 34, 1, 122, -49, 69, 3],
      [-28, 29, 12, 121, -85, 52, -1],
    ],
    way: [[-26, 138, -60, 66, -128, 83, -5], [-3, 6, 10, 186, -30, 33, -71], [121, 99, -70, 118, -111, -146, 42]],
    port: [128, -14, 1, 53, -92, -35, -24],
  },
  side: {
    hand: [
      [-45, 68, 53, 140, -28, 64, -6],
      [-18, 49, 80, 150, -4, 66, -17],
      [-5, 70, 61, 143, -18, 84, -18],
      [-4, 67, 44, 151, -6, 81, -7],
      [-10, 69, 72, 132, -73, 107, 6],
      [-19, 65, 42, 134, -56, 109, 5],
      [-52, 80, 9, 128, -66, 55, 56],
      [-60, 29, 5, 123, -43, 54, 36],
    ],
    way: [[-44, 124, -59, 80, -137, 81, 3], [-2, 2, -4, 158, -27, 39, -44], [143, 117, -68, 128, -84, -138, 56]],
    port: [106, -30, 23, 58, -89, -37, -5],
  },
} as const
/** The share of that way the hand takes to get going, and to stop: the rest of it is at one speed. */
const GATHERS = 0.2
/** The elbow goes farthest for its share of that way about the middle of it: the hand is this much slower there, and quicker at the two ends. */
const SLOWS = { by: 0.17, from: 0.1 } as const
/** The same standing, radians: where the wrist gets nearest to it at every loop of the belt. */
const BELT_TURN = 1.35
/** The palm comes to a shell on the chest turned this far about it, radians, the wrist off the chest: flat on it, the forearm lies in the shells of the other band. */
const CHEST_TURN = 0.3
/** A shell drawn from its loop is as the hand holds it after this share of the way to the port: later, the forearm of who lies swung through a shell still on its way into the hand. */
const INTO_HAND = 0.3
/**
 * On the shell in its loop the palm is pressed this much nearer than it carries it, metres, by where the shell is worn: the wrist does not get to every loop's turn, and a finger was left off the shell. On the belt more,
 * where it is farthest from its turn, and lying less, where the arm has less way left; on the chest a palm any nearer has the forearm in the other shells there.
 */
const PRESSED = { chest: 0.003, belt: 0.005, beltLying: 0.003 } as const
/** Back from the port to the forend when the reload is over, seconds; from farther round the flank it is that much longer (`handBackSeconds`). */
const BACK = 0.22
/** No stroke of the forend is going on, nor waiting for the hand. */
const NO_STROKE = Number.NEGATIVE_INFINITY
/** The hand goes back to the forend under the gun, this share of the way below the straight line: straight, the hand and its forearm go through the forend. */
const UNDER = 0.4

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/** From rest to rest at one speed between, `GATHERS` of the time to get to it and to stop. */
const steady = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from))), ramp = 2 * GATHERS * (1 - GATHERS)
  return k < GATHERS ? (k * k) / ramp : k > 1 - GATHERS ? 1 - (1 - k) ** 2 / ramp : (k - GATHERS / 2) / (1 - GATHERS)
}

/** `along` with the middle of the way taken slower (`SLOWS`). */
const slowed = (along: number): number => along + (SLOWS.by / (2 * Math.PI)) * (Math.sin(2 * Math.PI * (along - SLOWS.from)) + Math.sin(2 * Math.PI * SLOWS.from))

export interface LongGunActions {
  /** The hold of the support hand on a shell, in the shell's frame, and the shell as blocks: the fingers close over it. */
  readonly holds: { readonly shell: { readonly anchor: { offset: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }; readonly solids: readonly { center: [number, number, number]; half: [number, number, number]; axes: [[number, number, number], [number, number, number], [number, number, number]] }[] } }
  readonly fingers: { readonly from: string; readonly to: string; readonly share: number } | undefined
  readonly active: LongGunAction | null
  /** How far the forend is back now, metres. */
  readonly travel: number
  /** The kick now, 0..1, with its sign the way it goes. */
  readonly kick: number
  /** How far the gun is turned and lowered for the loading, 0..1. */
  readonly loading: number
  start(action: LongGunAction, rounds?: number): boolean
  /** A round is in (the rule's `feed`): the next one starts. */
  feed(): void
  /** The tube of a gun run dry is loaded (the rule's `pump_cycle`): the hand goes back to the forend and chambers a round. */
  work(): void
  end(): void
  fired(rounds: number): void
  update(dt: number): void
  /** The body has its last turn of the frame (a long gun stands bladed): what was let go into the world is laid in the gun's space now. */
  settled(): void
  /** The support hand's place for the frame (body space), or null while it is on the forend; `forend` where that is now. */
  support(gun: Frame, sockets: Readonly<Record<string, Frame>>, forend: Frame, /** Lying on the belly: the way of that arm round the flank, 0 at the belt, 1 at the gun. */ route?: FlankRoute): Frame | null
  /** How far the support arm is on that way, 0..1: what leads its elbow. */
  readonly flank: number
  /** Where the hand is with a shell at the port, for a gun that lies at `gun`. */
  atPort(gun: Frame): THREE_NS.Vector3
  /** How far down on the belly the body is, 0..1: what is on its chest is between it and the floor, and the shells come from the belt, slid round to the flank. */
  lain: number
  /** How many times slower than the gun's own a round goes in, the rule's own pace: set as the body is now, taken at each round. */
  pace: number
  /** The arm did not bring the hand quite where it was asked: what is in it goes where the hand is. */
  follow(left: Frame): void
  /** The forend moved by hand on top of the rest, metres back; `seen`: a round shown in the chamber that far out of it; `safe`: how far the safety is pushed to safe, 0..1; `released`: how far the release of the action is pushed, 0..1. */
  hand(back: number, seen: number, safe?: number, released?: number): void
  /** A whole round thrown out of the port (racked by hand). */
  eject(): void
  dispose(): void
}

export interface LongGunOptions {
  readonly THREE: Three
  readonly model: WeaponModel
  /** The hand on the grip: the shells are in the other one. */
  readonly side: 'R' | 'L'
  readonly cartridge: { readonly dims: CartridgeDims; readonly shape: CartridgeShape }
  readonly carrier?: { readonly socket: string; readonly homes: readonly ShellHome[]; readonly shells: readonly THREE_NS.Object3D[]; readonly order: readonly number[] }
  /** Seconds a round takes, from the weapon's timings. */
  readonly perRound: number
  readonly sound?: OnSidearmSound
  readonly loose?: LooseWorld
}

export const createLongGunActions = ({ THREE, model, side, cartridge, carrier, perRound, sound, loose }: LongGunOptions): LongGunActions => {
  const { pump, bolt, loadPort } = model.parts
  if (!pump) throw new Error('createLongGunActions: the model has no forend')
  const pumpRest = pump.position.x, boltRest = bolt?.position.x ?? 0
  const at = (mark: THREE_NS.Object3D | undefined): THREE_NS.Vector3 => (mark ? model.root.worldToLocal(mark.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3())
  const portAt = at(loadPort)
  /** The socket on the chest, when shells are carried there. */
  const chest = carrier?.homes.find(({ socket }) => socket !== undefined)?.socket
  const length = cartridge.dims.caseLength / 1000, radius = cartridge.dims.caseDiameter / 2000
  const thrown = createThrownRound(THREE, model, cartridge, loose)
  const held = buildRound(modelKit(THREE), cartridge.dims, cartridge.shape).group
  held.visible = false
  held.name = 'held-shell'
  model.root.add(held)
  /** The fingers point across the shell away from the hand's own side of the body. */
  const way = side === 'L' ? -1 : 1
  /** The palm under the middle of the shell, the fingers across it. */
  const anchor = {
    offset: new THREE.Vector3(length / 2, -PALM_UNDER, 0),
    quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, way), new THREE.Vector3(0, -1, 0), new THREE.Vector3(way, 0, 0))).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), way * SHELL_SLANT)),
  }
  const holds = { shell: { anchor, solids: [{ center: [length / 2, 0, 0] as [number, number, number], half: [length / 2, radius, radius] as [number, number, number], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [[number, number, number], [number, number, number], [number, number, number]] }] } }

  const frame = (): { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion } => ({ position: new THREE.Vector3(), quaternion: new THREE.Quaternion() })
  const target = frame(), onWay = frame(), rolled = new THREE.Quaternion(), shellAxis = new THREE.Vector3(1, 0, 0), shellAt = frame(), beltHand = frame(), portHand = frame(), from = frame(), actual = frame(), shellAsked = frame(), offBelt = frame(), offGun = frame()
  const inverse = new THREE.Quaternion(), v = new THREE.Vector3(), safeAt = new THREE.Vector3()
  const compose = (a: Frame, local: Frame, into: Frame): Frame => {
    into.position.copy(local.position).applyQuaternion(a.quaternion).add(a.position)
    into.quaternion.multiplyQuaternions(a.quaternion, local.quaternion)
    return into
  }
  const hand = { position: anchor.offset, quaternion: anchor.quaternion }
  const pressed = { position: anchor.offset.clone(), quaternion: anchor.quaternion }
  const between = (a: Frame, b: Frame, share: number, into: Frame): Frame => {
    into.position.lerpVectors(a.position, b.position, share)
    into.quaternion.slerpQuaternions(a.quaternion, b.quaternion, share)
    return into
  }

  /** Where the gun was when the hands were last placed. */
  const lastGun = frame()
  let active: LongGunAction | null = null
  let time = 0
  /** The chamber is empty: the forend is still to be worked before this reload is over. */
  let dry = false
  /** The stroke going on chambers the first round: there is no case in the gun to throw. */
  let chambering = false
  let cycle = NO_STROKE
  let shot = -1
  let back = -1
  /** The seconds it takes the hand to go back. */
  let backIn = BACK
  let travel = 0
  let byHand = 0
  let byHandSeen = 0
  let loading = 0
  let share = 0
  /** The shell in its loop, and as the hand left it there: the wrist does not get to every loop's turn, and a shell that took the hand's turned in its loop, up to 18 mm off it. It comes into the hand on the way to the port. */
  const loop = frame(), taken = frame(), still = frame(), inHand = frame()
  /** How far it is still as the loop had it, and still rolled about itself as there: round, it rolls on the way to the port, off the floor. */
  let inLoop = 0, unrolled = 1
  const roll = new THREE.Quaternion(), swing = new THREE.Quaternion()
  let index = 0
  const fetchArm = FETCH_ARM[/Chest/.test(carrier?.socket ?? '') ? 'chest' : /Side/.test(carrier?.socket ?? '') ? 'side' : 'belt']
  const beltArm = Float64Array.from(fetchArm.hand[0]), wayArm = new Float64Array(beltArm.length)
  let lain = 0
  /** How far round to the front the loop of this round is, 0..1. */
  let toFront = 0
  const shareOf = (moment: keyof typeof ROUND): number => ROUND[moment] + (TUBE_ROUND_LYING[moment] - ROUND[moment]) * lain
  /** The hand `along` the arm's own way from the belt to the port. */
  const onPortWay = (route: FlankRoute, along: number): Frame => {
    const left = 1 - along, [a, b, c] = fetchArm.way
    for (let k = 0; k < wayArm.length; k++) wayArm[k] = left ** 4 * beltArm[k]! + 4 * left ** 3 * along * a[k]! + 6 * left ** 2 * along ** 2 * b[k]! + 4 * left * along ** 3 * c[k]! + along ** 4 * fetchArm.port[k]!
    return route(0, wayArm)
  }
  /** How far the hand is asked to be from where the way has it at one end of it. */
  const offWay = (route: FlankRoute, along: number, asked: Frame, into: Frame): void => {
    const way = onPortWay(route, along)
    into.position.copy(asked.position).sub(way.position)
    into.quaternion.copy(way.quaternion).invert().multiply(asked.quaternion)
  }
  /** How far off the way the hand is now, and was as it set off: the way goes with the body, so a body going down, or kicked by the shot, takes the hand with it. */
  const offNow = frame(), offStart = frame()
  /** The hand is on that way this frame, and where it set off was read from it. */
  let isOnWay = false, isStartRead = false
  const setsOff = (): void => {
    from.position.copy(last.position)
    from.quaternion.copy(last.quaternion)
    offStart.position.copy(offNow.position)
    offStart.quaternion.copy(offNow.quaternion)
    isStartRead = isOnWay
  }
  const startOff = (route: FlankRoute): Frame => {
    if (!isStartRead) offWay(route, slowed(setOff), from, offStart)
    isStartRead = true
    return offStart
  }
  /** Lying, the hand goes the arm's own way, what its two ends are off it shared out along it: the straight line between them leads through the ribs. */
  const aroundFlank = (route: FlankRoute, along: number, a: Frame, b: Frame, share: number): void => {
    const way = onPortWay(route, along)
    between(a, b, share, onWay)
    offNow.position.copy(onWay.position)
    offNow.quaternion.copy(onWay.quaternion)
    isOnWay = true
    onWay.position.add(way.position)
    onWay.quaternion.premultiply(way.quaternion)
    between(target, onWay, lain, target)
  }
  /** The pace of the body now, and of the round going in: changed with its time half gone, the hand leapt to another point of its way. */
  let paceNow = 1, pace = 1
  let flank = 0
  /** How far along that way the hand is, 0 at the belt, 1 at the gun, and where it was as it set off: cut short, it goes back from there. */
  let reached = 1, setOff = 1
  /** How far its arm is led along it there. */
  const ledAt = (along: number, isOnBelt: boolean): number => lain * (isOnBelt ? 1 : eased(0, FLANK_JOINS, along)) * eased(0, FLANK_JOINS, 1 - along)
  let holding = false
  /** The hand has not been anywhere yet in this round: it starts from where it is, `last` when it is not on the forend. */
  let started = false
  let isAway = false
  const last = frame()
  const played = new Set<string>()
  const play = (id: 'pump_back' | 'pump_forward' | 'shell_insert', when: number, now: number, key: string): void => {
    if (now < when || played.has(key)) return
    played.add(key)
    sound?.(id, { lead: 0 })
  }
  const forget = (prefix: string): void => {
    for (const key of played) if (key.startsWith(prefix)) played.delete(key)
  }
  /** The shell of the next round: the first left where the hand gets to as the body lies. A carrier emptied is full again. */
  const choose = (): void => {
    const { order, homes, shells } = carrier!
    // lying, the first loop of the belt is round behind the flank: the last the hand goes to
    const [behind, ...belt] = order.filter((at) => homes[at]!.socket === undefined)
    const within = lain > 0.5 ? [...belt, behind!] : order
    const next = within.find((at) => shells[at]!.visible)
    if (next === undefined) for (const at of within) shells[at]!.visible = true
    index = next ?? within[0]!
    toFront = (belt.indexOf(index) + 1) / belt.length
    const { hand } = fetchArm, round = toFront * (hand.length - 1), before = Math.min(Math.floor(round), hand.length - 2)
    for (let k = 0; k < beltArm.length; k++) beltArm[k] = hand[before]![k]! + (hand[before + 1]![k]! - hand[before]![k]!) * (round - before)
  }
  const putBack = (): void => {
    if (holding) carrier!.shells[index]!.visible = true
    holding = false
    held.visible = false
  }
  const takeHeld = (): void => {
    if (holding) return
    carrier!.shells[index]!.visible = false
    holding = true
  }

  const leaveOff = (): void => {
    if (!active) return
    active = null
    putBack()
    back = 0
    backIn = BACK + handBackSeconds({ share: time / (perRound * pace), perRound, pace: paceNow })
    setOff = reached
    setsOff()
  }
  /** The stroke that chambers a round, once the hand is back on the forend. */
  const chamber = (): void => {
    if (!dry) return
    dry = false
    leaveOff()
    chambering = true
    cycle = -backIn
    forget('cycle')
  }

  return {
    holds,
    get fingers() {
      return share > 0 ? { from: 'grip', to: 'shell', share } : undefined
    },
    get active() {
      return active
    },
    get travel() {
      return travel + byHand
    },
    get kick() {
      if (shot < 0) return 0
      const k = shot / LONG_GUN_KICK.peak
      return k * Math.exp(1 - k)
    },
    get loading() {
      return loading
    },
    start(action) {
      if (active || !carrier) return false
      active = action
      dry = action === 'reload_empty'
      time = 0
      pace = paceNow
      isAway = back >= 0
      setOff = reached
      back = -1
      started = false
      played.clear()
      return true
    },
    feed() {
      if (!active) return
      // the round that was in the hand is in the gun
      holding = false
      held.visible = false
      time = 0
      pace = paceNow
      isAway = true
      setOff = reached = 1
      started = false
      forget('in')
    },
    work: chamber,
    end() {
      // cut short before the pump (the trigger, another gun): an empty chamber is still to be fed
      if (dry) chamber()
      else leaveOff()
    },
    hand(back, seen, safe = 0, released = 0) {
      byHand = back
      byHandSeen = seen
      pump.position.x = pumpRest - travel - byHand
      if (bolt) bolt.position.x = boltRest - travel - byHand
      const { safetyButton, actionRelease } = model.parts
      if (safetyButton) safetyButton.part.position.lerpVectors(v.fromArray(safetyButton.fire), safeAt.fromArray(safetyButton.safe), safe)
      if (actionRelease) actionRelease.part.position.y = actionRelease.rest + actionRelease.up * released
      thrown.seat(seen)
    },
    eject() {
      thrown.leave('round', lastGun.position, lastGun.quaternion)
    },
    fired(rounds) {
      if (rounds <= 0) return
      shot = 0
      // the forend is not worked before the hand is back on it
      cycle = back < 0 ? 0 : Math.min(0, BACK - (backIn - back))
      dry = false
      chambering = false
      forget('cycle')
    },
    update(dt) {
      if (shot >= 0) shot = shot > 1 ? -1 : shot + dt
      travel = 0
      // negative: the hand is still on its way back to the forend
      if (cycle > NO_STROKE) {
        const before = cycle
        cycle += dt
        const { back: goes, forward, stroke, eject: ejects, seconds } = PUMP_CYCLE
        travel = -PUMP_TRAVEL * (eased(goes, goes + stroke, cycle) - eased(forward, forward + stroke, cycle))
        play('pump_back', goes, cycle, 'cycle:back')
        play('pump_forward', forward, cycle, 'cycle:forward')
        if (!chambering && before < ejects && cycle >= ejects) thrown.leave('casing', lastGun.position, lastGun.quaternion)
        if (cycle >= seconds) {
          cycle = NO_STROKE
          chambering = false
        }
      }
      if (active) {
        time += dt
        play('shell_insert', perRound * pace * shareOf('atPort'), time, 'in')
      } else if (back >= 0) {
        back += dt
        if (back >= backIn) {
          back = -1
          reached = 1
        }
      }
      pump.position.x = pumpRest - travel - byHand
      if (bolt) bolt.position.x = boltRest - travel - byHand
      // what the bolt draws out of the chamber: the spent case on the way back after a shot, the round going in as a dry chamber is fed
      const ejects = cycle >= PUMP_CYCLE.eject
      if (travel > 0 && (chambering ? cycle >= PUMP_CYCLE.forward : !ejects)) thrown.seat(travel, !chambering)
      else thrown.seat(byHandSeen)
      // toward the work: up quickly, back as the hand goes back
      loading = Math.min(1, Math.max(0, loading + ((active ? 1 : -1) * dt) / 0.25))
      const landing = thrown.update(dt)
      if (landing > 0) sound?.('casing_lands', { lead: 0, speed: landing })
    },
    settled() {
      inverse.copy(lastGun.quaternion).invert()
      thrown.lay({ position: v.copy(lastGun.position).negate().applyQuaternion(inverse).clone(), quaternion: inverse })
    },
    support(gun, sockets, forend, route) {
      lastGun.position.copy(gun.position)
      lastGun.quaternion.copy(gun.quaternion)
      inverse.copy(gun.quaternion).invert()
      held.visible = false
      share = flank = 0
      if (!active) {
        isOnWay = false
        if (back < 0) return null
        const gone = eased(0, backIn, back)
        between(from, forend, gone, target)
        target.position.addScaledVector(v.set(0, -1, 0).applyQuaternion(gun.quaternion), UNDER * from.position.distanceTo(forend.position) * (1 - lain) * Math.sin(Math.PI * gone))
        share = 1 - gone
        reached = setOff + (1 - setOff) * gone
        if (route && lain > 0 && setOff < 1) {
          // the way it came, from where on it the hand was: straight to the forend, the arm changed over from one posture to another in a frame
          flank = ledAt(reached, carrier!.homes[index]!.socket === undefined)
          offWay(route, 1, forend, offGun)
          aroundFlank(route, slowed(reached), startOff(route), offGun, gone)
        }
        last.position.copy(target.position)
        last.quaternion.copy(target.quaternion)
        return target
      }
      if (!started) {
        started = true
        choose()
        if (isAway) setsOff()
        else {
          from.position.copy(forend.position)
          from.quaternion.copy(forend.quaternion)
          isStartRead = false
        }
      }
      isOnWay = false
      const home = carrier!.homes[index]!
      const belt = sockets[home.socket ?? carrier!.socket]!
      compose(belt, home, shellAt)
      loop.position.copy(shellAt.position)
      loop.quaternion.copy(shellAt.quaternion)
      // a shell turned in its loop looks the same
      if (home.socket === undefined) {
        const turned = BELT_TURN + (FLANK_TURN - BELT_TURN) * lain
        shellAt.quaternion.multiply(rolled.setFromAxisAngle(shellAxis, side === 'L' ? turned - Math.PI : -turned))
      } else shellAt.quaternion.multiply(rolled.setFromAxisAngle(shellAxis, side === 'L' ? -CHEST_TURN : CHEST_TURN))
      pressed.position.y = (home.socket === undefined ? PRESSED.belt + (PRESSED.beltLying - PRESSED.belt) * lain : PRESSED.chest) - PALM_UNDER
      compose(shellAt, pressed, beltHand)
      // lying, the turn the arm there has: asked for the shell's own, past the end of the wrist, the arm went looking for it in other postures and leapt from one to the next; the palm stays over the shell, turned about its middle
      if (route && lain > 0 && home.socket === undefined) {
        beltHand.quaternion.slerp(onPortWay(route, 0).quaternion, lain)
        beltHand.position.set(0, pressed.position.y, 0).applyQuaternion(inverse.copy(anchor.quaternion).invert()).applyQuaternion(beltHand.quaternion).add(v.set(length / 2, 0, 0).applyQuaternion(shellAt.quaternion).add(shellAt.position))
      }
      const inPort = (push: number): Frame => {
        // the shell along the barrel, into the port under the receiver
        shellAt.position.set(portAt.x - length / 2 - PUSH * (1 - push), portAt.y - radius - 0.004 + radius * 2 * eased(0.6, 1, push), portAt.z)
        shellAt.quaternion.identity()
        shellAt.position.applyQuaternion(gun.quaternion).add(gun.position)
        shellAt.quaternion.premultiply(gun.quaternion)
        return compose(shellAt, hand, portHand)
      }
      const seconds = perRound * pace
      const atBelt = seconds * shareOf('atBelt'), leaves = seconds * shareOf('leaves'), arrives = seconds * shareOf('atPort'), takes = (atBelt + leaves) / 2
      inLoop = 1 - eased(takes, leaves + (arrives - leaves) * INTO_HAND, time)
      unrolled = 1 - eased(leaves, arrives, time)
      /** How far from the belt the hand is, 1 at the gun. */
      let along = 0
      /** The share of this way that is still to go, or gone, seen from the belt. */
      let far = 0
      if (time < leaves) {
        // it leaves the loop once the fingers have closed on it, not as the hand arrives
        if (time >= takes) takeHeld()
        between(from, beltHand, eased(0, atBelt, time), target)
        share = eased(0, atBelt, time)
        far = 1 - share + (share - steady(0, atBelt, time)) * lain
        along = setOff * far
      } else {
        takeHeld()
        const go = eased(leaves, arrives, time)
        const atGun = inPort(eased(arrives, seconds, time))
        between(beltHand, atGun, go, target)
        if (route && lain > 0) offWay(route, 1, atGun, offGun)
        // a shell on the chest is above the gun: out of the body, the forearm would go down through the barrel
        if (home.socket === undefined) target.position.addScaledVector(v.set(0, 0, 1).applyQuaternion((chest ? sockets[chest]! : belt).quaternion), AROUND * (1 - lain) * Math.sin(Math.PI * go))
        share = 1
        along = far = go + (steady(leaves, arrives, time) - go) * lain
        setOff = 1
      }
      if (route && lain > 0) {
        // led at the belt too: left to itself there, the arm took another posture for a turn the wrist has not, and leapt back as the way took it again
        flank = ledAt(along, home.socket === undefined)
        offWay(route, 0, beltHand, offBelt)
        offBelt.quaternion.slerp(still.quaternion, eased(0, FLANK_JOINS, slowed(along)))
        aroundFlank(route, slowed(along), offBelt, time < leaves ? startOff(route) : offGun, slowed(far))
      }
      reached = along
      last.position.copy(target.position)
      last.quaternion.copy(target.quaternion)
      held.visible = holding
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
      v.set(portAt.x - PUSH, portAt.y - radius - 0.004, portAt.z)
      v.y += anchor.offset.y
      return v.applyQuaternion(gun.quaternion).add(gun.position)
    },
    follow(left) {
      if (!holding) return
      // the shell goes where the hand got to: `left` carries what was asked of the hand to where its arm left it
      shellAsked.quaternion.copy(target.quaternion).multiply(inverse.copy(anchor.quaternion).invert())
      shellAsked.position.copy(target.position).sub(v.copy(anchor.offset).applyQuaternion(shellAsked.quaternion))
      compose(left, shellAsked, inHand)
      if (inLoop === 1) {
        inverse.copy(inHand.quaternion).invert()
        taken.position.copy(loop.position).sub(inHand.position).applyQuaternion(inverse)
        taken.quaternion.multiplyQuaternions(inverse, loop.quaternion)
      }
      roll.set(taken.quaternion.x, 0, 0, taken.quaternion.w).normalize()
      swing.copy(roll).invert().premultiply(taken.quaternion)
      onWay.position.copy(taken.position).multiplyScalar(inLoop)
      onWay.quaternion.slerpQuaternions(still.quaternion, swing, inLoop).multiply(rolled.slerpQuaternions(still.quaternion, roll, unrolled))
      compose(inHand, onWay, actual)
      inverse.copy(lastGun.quaternion).invert()
      held.position.copy(actual.position).sub(lastGun.position).applyQuaternion(inverse)
      held.quaternion.multiplyQuaternions(inverse, actual.quaternion)
    },
    dispose() {
      thrown.dispose()
      held.removeFromParent()
    },
  }
}
