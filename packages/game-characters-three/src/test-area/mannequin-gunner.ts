import type { ModuleHost } from '@adatechnology/game-contracts'

import { createCarrySockets, gearBlock } from '../mannequin/carry-slots'
import type { CarrySlot } from '../mannequin/carry-slots'
import { createCarryWear } from '../mannequin/carry-wear'
import type { HeldTool } from '../mannequin/held-tool'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import type { CrowdSolve } from '../mannequin-gpu'
import { createPlayerMannequin } from '../runtime/player-mannequin'
import type { THREE_NS, Three } from '../three'
import type { MannequinAvatar } from './mannequin-avatar'
import { PITCH_FOLLOW } from './mannequin-avatar'

export type GunnerAction = 'reload' | 'reload_empty' | 'holster' | 'draw' | 'rack' | 'clear' | 'check' | 'inspect' | 'cock' | 'decock' | 'safety_on' | 'safety_off' | 'burst' | 'single_shots'
/** The support hand round the working one, or under the grip. */
export type SupportGripChoice = 'wrap' | 'under'
export type HolsterChoice = 'waist' | 'thigh' | 'chest'
export type PouchChoice = 'waist' | 'front' | 'thigh' | 'chest' | 'side'

/** A gun of the weapons package in the hands of the body (`BodyGun` of game-weapons-three, which this package does not import). */
export type GunnerGun = {
  readonly tool: HeldTool & {
    readonly action: string | null
    readonly holstered: boolean
    readonly cocked: boolean
    readonly safe: boolean
    readonly burst: boolean
    /** What is on it, as the rule has it, and the hands putting a piece on, taking it off or turning it on. */
    fitted(parts: readonly GunPart[]): void
    accessory(work: AccessoryWork): boolean
    /** Puts its levers at once where the rule has them. */
    lay(state: { readonly safe: boolean; readonly burst: boolean }): void
    act(action: GunnerAction, /** The chamber looked into or racked is empty. */ thrown?: 'nothing', seconds?: number): boolean
    setView(view: { readonly camera: THREE_NS.Camera; readonly root: THREE_NS.Object3D; readonly aim: number } | null): void
    setPitch(pitch: number): void
    /** Held by its own hand only, the other one with a gun of its own. */
    alone: boolean
    /** How much farther out from the shoulder it is held alone. */
    outward: number
    /** How far the other hand has left it, 0..1. */
    readonly single: number
  }
  readonly works: boolean
  readonly holster: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  readonly pouch: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  /** Where its accessories are kept. */
  readonly kit?: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  dispose(): void
}
/** An accessory on a gun (`HostTool.attachments`). */
export type GunPart = { readonly id: string; readonly mount: string; readonly on?: boolean; readonly integral?: boolean }
export type AccessoryWork = { readonly action: 'fit' | 'remove' | 'press'; readonly id: string; readonly mount: string; readonly on?: boolean; readonly seconds?: number }
export type GunnerGuns<TGun extends GunnerGun = GunnerGun> = {
  create(request: { readonly THREE: Three; readonly weapon: string; readonly side: 'R' | 'L'; readonly hands: 1 | 2; readonly holster: HolsterChoice; readonly pouch: PouchChoice; readonly supportGrip?: SupportGripChoice; readonly finish?: string; readonly sights?: 'fiber'; readonly empty?: boolean }): TGun | null
  show(gun: TGun | null, /** The other hand's, one of a pair. */ off?: boolean): void
  finishesOf(weapon: string): readonly string[]
  aim(): number
}

/** A shield of the weapons package in the hand that works no gun (`ShieldInHand` of game-weapons-three). */
export type GunnerShield = {
  readonly tool: HeldTool & {
    readonly contract: { readonly gunOut: number }
    readonly action: string | null
    readonly hung: boolean
    readonly keepsHand: boolean
    act(action: 'hang' | 'take' | 'bash'): boolean
    beside(gun: { readonly offset: THREE_NS.Vector3 } | null): void
  }
  /** The shield of the world, which follows the hand: a round that meets it leaves its hole there. */
  readonly body: { readonly root: unknown; remove(): void }
}
export type GunnerShields = {
  create(request: { readonly THREE: Three; readonly id: string; readonly side: 'R' | 'L'; /** Lands a blow with it: from its front, the way it goes. */ readonly onBlow: (energy: number) => void }): GunnerShield | null
  /** Whether it can be carried with this weapon in the other hand. */
  goesWith(id: string, weapon: string): boolean
}

export type SightsChoice = 'dots' | 'fiber'
export type GunnerSettings = { sex: 'male' | 'female'; holster: HolsterChoice; pouch: PouchChoice; vest: boolean; /** The shield in the other hand; empty: none. */ shield?: string; supportGrip: SupportGripChoice; /** Its own iron sights, or fibre-optic ones. */ sights?: SightsChoice; /** The finish chosen for each gun by its id; a gun not listed keeps its own look. */ readonly finishes: Record<string, string> }

/** The arm of the holster's side hangs this far outside it, degrees. */
const ASIDE = 11
/** Where the straps of a limb's holster and pouch go round the thigh, metres under the hip. */
const HOLSTER_STRAPS = [0.14, 0.24] as const
const POUCH_STRAPS = [0.16, 0.23] as const
/** Farther than this from the eyes the camera is not theirs yet (it comes from the view from outside), metres. */
const CAMERA_OFF = 0.35
/** The camera of the third person looks past the shoulder: the body turns onto the point under its crosshair at this rate (1/s), and onto none nearer than this, metres (it would turn aside). */
const TURN_RATE = 18
const NEAREST_TARGET = 1.5
/** No hand takes a gun to its holster, or out of it, faster than this, seconds. */
const QUICKEST_STOW = 0.45
/** The frames over which a shot turns the view, and how fast the other hand then follows it (1/s). */
const KICK_FRAMES = 12, KICK_FORGOTTEN = 3
/** What is left of it when the body follows the view as always again, radians. */
const KICK_LEFT = 0.004
/** With both hands free of work for this long, the shield is taken up again, seconds. */
const TAKES_UP_AFTER = 0.12
const OVER_THE_VEST: ReadonlySet<string> = new Set(['chest', 'side'])

export type MannequinGunner = {
  readonly avatar: MannequinAvatar
  readonly gun: GunnerGun | null
  readonly weapon: string
  /** The gun in the other hand; empty: none. */
  readonly offWeapon: string
  /** How far each hand is from where the gun asks for it (`HeldRig.reach`); null with empty hands. */
  readonly reach: HeldRig['reach'] | null
  /** The way the body faces in the third person, onto the point under the crosshair (the view's convention: 0 looks down -z, positive to the left); null: where the view looks. */
  readonly heading: { readonly yaw: number; readonly free: boolean } | null
  /** Puts a weapon in the hands (null where the guns have none for it: the body's hands are empty). */
  hold(weapon: string, /** There is nothing left in it: a pistol is taken with its slide open. */ empty?: boolean): boolean
  /** Puts a gun in the other hand too (null: takes it away); each hand then holds its own. */
  pair(weapon: string | null, empty?: boolean): boolean
  act(action: GunnerAction, seconds?: number, /** The other hand's gun. */ off?: boolean): boolean
  fired(rounds: number, last: boolean, off?: boolean): void
  /** The gun of a hand goes to its holster and stays there for the other's magazine change (`on`), or comes back, in `seconds`. */
  stow(on: boolean, seconds: number, off?: boolean): void
  /** What the rule has on a hand's gun; one turned on or off is turned by the thumb, unless it is a gun just taken (`laid`). */
  fitted(parts: readonly GunPart[], off?: boolean, laid?: boolean): void
  /** The hands put an accessory on, take it off or turn it on or off; false: they cannot, and `fitted` alone shows it. */
  accessory(work: AccessoryWork, off?: boolean): boolean
  /** Where the rule has the levers of a hand's gun: the hand puts them there as soon as it is free, or they are there at once (`laid`, a gun just taken; no hand to do it). */
  levers(state: { readonly safe: boolean; readonly burst: boolean }, off?: boolean, laid?: boolean): void
  /** The gun carried muzzle up. */
  raised: boolean
  /** The shield it carries, or null. */
  readonly shield: GunnerShield['tool'] | null
  /** Hangs the shield from its sling, for what takes both hands; true once the hand is free (always, without one). It is taken up again when they are done. */
  freeHand(): boolean
  /** A blow with the shield. */
  bash(): boolean
  update(dt: number, reloading: boolean): void
  dispose(): void
}

/** The player's body as a mannequin with a gun of the weapons package in its hands, the holster and the pouch on it, seen from its own eyes and from outside. */
export type ShieldBlow = { /** The middle of the shield's front. */ readonly from: THREE_NS.Vector3; readonly direction: THREE_NS.Vector3; readonly energy: number }

export const createMannequinGunner = (options: { readonly THREE: Three; /** Solves the body's ground clips off the frame. */ readonly solve?: CrowdSolve; readonly shields?: GunnerShields; readonly onBlow?: (blow: ShieldBlow) => void; readonly guns: GunnerGuns; readonly player: ModuleHost['player']; /** The camera of the view: off the body's eyes while a wall, or a view a script asked for, keeps it there. */ readonly camera: THREE_NS.Object3D; /** The point under the crosshair in the world (`ModuleHost.aimTarget`). Absent: the gun stays parallel to the view. */ readonly target?: () => readonly [number, number, number] | null; readonly side: 'R' | 'L'; readonly settings: GunnerSettings }): MannequinGunner => {
  const { THREE, guns, settings, side, camera } = options
  const other = side === 'R' ? 'L' : 'R'
  const avatar = createPlayerMannequin({ THREE, body: { sex: settings.sex }, ...(options.solve ? { solve: options.solve } : {}) })
  avatar.root.updateMatrixWorld(true)
  const { mannequin, skeleton } = avatar
  const sockets = createCarrySockets(THREE, mannequin)
  const wear = createCarryWear(THREE, mannequin)
  const worn = [wear.belt()]
  if (settings.vest || OVER_THE_VEST.has(settings.holster) || OVER_THE_VEST.has(settings.pouch)) worn.push(wear.vest())
  if (settings.holster === 'thigh') for (const below of HOLSTER_STRAPS) worn.push(wear.strap(`hip${side}`, below))
  if (settings.pouch === 'thigh') for (const below of POUCH_STRAPS) worn.push(wear.strap(`hip${other}`, below))
  // the eye the view of the body's own eyes is taken from, in the body's space: the gun is laid on it in the very frame the body is posed
  const eye = new THREE.PerspectiveCamera()
  const bodySpace = new THREE.Object3D()
  const eyeR = skeleton.index.get('eyeR')! * 3, eyeL = skeleton.index.get('eyeL')! * 3
  const ahead = new THREE.Quaternion(0, 1, 0, 0)
  const xAxis = new THREE.Vector3(1, 0, 0)
  const view = { camera: eye as THREE_NS.Camera, root: bodySpace as THREE_NS.Object3D, aim: 0 }
  const off = new THREE.Vector3(), eyesAt = new THREE.Vector3()
  const gunAt = new THREE.Vector3()
  const bodyInverse = new THREE.Quaternion()
  /** A hand's gun: the main one's, and with one in each hand the other's. */
  type Hand = { readonly side: 'R' | 'L'; readonly off: boolean; gun: GunnerGun | null; rig: HeldRig | null; weapon: string; shots: number; emptied: boolean; parts: readonly GunPart[]; stowed: { on: boolean; seconds: number } | null; /** Where it points, and what it keeps of where it pointed when the other gun kicked the view. */ readonly level: { pitch: number; kept: number; frames: number } }
  const handOf = (at: 'R' | 'L', off: boolean): Hand => ({ side: at, off, gun: null, rig: null, weapon: '', shots: 0, emptied: false, parts: [], stowed: null, level: { pitch: 0, kept: 0, frames: 0 } })
  const main = handOf(side, false), second = handOf(other, true)
  const both = [main, second] as const
  let raised = false
  let shield: { readonly made: GunnerShield; readonly rig: HeldRig } | null = null
  /** What waits for the shield to be on its sling, and how long the hands have been idle with it there. */
  let waits: { readonly action: GunnerAction; readonly seconds: number | undefined } | null = null
  let idle = 0
  const shieldAt = new THREE.Vector3(), shieldTurn = new THREE.Quaternion(), blowAt = new THREE.Vector3()
  const dropShield = (): void => {
    shield?.rig.dispose()
    shield?.made.tool.dispose()
    shield?.made.body.remove()
    shield = null
    waits = null
  }
  /** The shield of the world where the hand has it. */
  const settleShield = (): void => {
    if (!shield) return
    const { placed } = shield.made.tool
    const root = shield.made.body.root as THREE_NS.Object3D
    avatar.root.updateMatrixWorld()
    root.position.copy(placed!.offset).applyMatrix4(avatar.root.matrixWorld)
    root.quaternion.copy(placed!.quaternion).premultiply(avatar.root.getWorldQuaternion(shieldTurn))
    root.updateMatrixWorld(true)
  }
  const onBlow = (energy: number): void => {
    if (!shield || !options.onBlow) return
    const root = shield.made.body.root as THREE_NS.Object3D
    shieldAt.set(1, 0, 0).applyQuaternion(root.quaternion)
    options.onBlow({ from: blowAt.copy(root.position).addScaledVector(shieldAt, 0.03), direction: shieldAt, energy })
  }
  const heading = { yaw: 0, pitch: 0, free: false }
  /** The kick of one gun of a pair turns the view, not the hand that holds the other. */
  const steadied = ({ level }: Hand, asked: number): number => {
    if (level.frames > 0) level.kept += level.pitch - asked
    level.pitch = asked
    return asked + level.kept
  }
  let turned = false
  const put = (hand: Hand): void => {
    guns.show(null, hand.off)
    hand.rig?.dispose()
    hand.gun?.dispose()
    hand.rig = null
    hand.gun = null
    hand.parts = []
    hand.stowed = null
  }
  type Gear = NonNullable<NonNullable<Parameters<typeof createHeldRig>[3]>['gear']>
  /** Where the gun of a hand and its magazines are carried: one of a pair has its own hip, and the magazines of both go before the belly, out of the way of the two holsters. */
  const carriedAt = (hand: Hand, paired: boolean): { holster: HolsterChoice; pouch: PouchChoice } => {
    const holster = hand.off && settings.holster === 'chest' ? 'waist' : settings.holster
    const atHips = settings.pouch === 'waist' || settings.pouch === 'thigh'
    return { holster, pouch: paired && atHips ? 'front' : settings.pouch }
  }
  /** Makes the guns of both hands again, each with its gear, and lays them on the body. */
  const dress = (weapons: readonly [string, string], empty: readonly [boolean, boolean]): boolean => {
    avatar.setHeld(null)
    for (const hand of both) put(hand)
    dropShield()
    const paired = weapons[1] !== ''
    const shielded = !paired && settings.shield && weapons[0] && options.shields?.goesWith(settings.shield, weapons[0]) ? settings.shield : ''
    const gear: Gear[number][] = []
    both.forEach((hand, i) => {
      hand.weapon = weapons[i]!
      hand.emptied = empty[i]!
      if (!hand.weapon) return
      const made = guns.create({ THREE, weapon: hand.weapon, side: hand.side, hands: 2, ...carriedAt(hand, paired), supportGrip: settings.supportGrip, ...(settings.sights === 'fiber' ? { sights: 'fiber' as const } : {}), ...(settings.finishes[hand.weapon] ? { finish: settings.finishes[hand.weapon]! } : {}), empty: empty[i]! })
      if (!made) return
      hand.gun = made
      made.tool.alone = paired
      for (const piece of [made.holster, made.pouch, paired || shielded ? null : made.kit]) if (piece) {
        const socket = sockets[piece.socket as CarrySlot]
        socket.add(piece.root)
        if (/^(chest|pouchChest|pouchSide)/.test(piece.socket)) gear.push({ ...gearBlock(THREE, socket, piece.root), ...(piece === made.pouch ? { upperOnly: true } : {}) })
      }
    })
    const holding = both.filter((hand) => hand.gun)
    if (!main.gun) return false
    for (const hand of holding) {
      hand.rig = createHeldRig(skeleton, mannequin, hand.gun!.tool, { sockets, gear, aside: carriedAt(hand, paired).holster === 'chest' ? {} : { [hand.side]: ASIDE } })
      guns.show(hand.gun, hand.off)
    }
    if (shielded) {
      const made = options.shields!.create({ THREE, id: shielded, side: other, onBlow })
      if (made) {
        shield = { made, rig: createHeldRig(skeleton, mannequin, made.tool) }
        main.gun.tool.outward = made.tool.contract.gunOut
        main.gun.tool.alone = true
      }
    }
    avatar.setHeld({
      tool: main.gun.tool,
      apply(pose, posed, motion, share) {
        const { pitch, cameraMode } = options.player()
        if (cameraMode === 'first') {
          const at = posed.position
          eye.position.set((at[eyeR]! + at[eyeL]!) / 2, (at[eyeR + 1]! + at[eyeL + 1]!) / 2, (at[eyeR + 2]! + at[eyeL + 2]!) / 2)
          if (off.length() < CAMERA_OFF) eye.position.add(off)
          eye.quaternion.setFromAxisAngle(xAxis, pitch).premultiply(ahead)
          eye.updateMatrixWorld(true)
          // no eye goes down two pairs of sights
          view.aim = second.gun ? 0 : guns.aim()
        }
        for (const hand of holding) {
          hand.gun!.tool.setPitch(steadied(hand, turned && cameraMode === 'third' ? heading.pitch : pitch))
          hand.gun!.tool.setView(cameraMode === 'first' ? view : null)
          hand.rig!.apply(pose, posed, motion, share)
        }
        if (shield) {
          shield.made.tool.beside(main.gun!.tool.holstered ? null : main.gun!.tool.placed ?? null)
          shield.rig.apply(pose, posed, motion, share)
        }
      },
      settled: settleShield,
    })
    return true
  }
  return {
    avatar,
    get gun() {
      return main.gun
    },
    get weapon() {
      return main.weapon
    },
    get offWeapon() {
      return second.weapon
    },
    get reach() {
      return main.rig?.reach ?? null
    },
    get heading() {
      return turned ? heading : null
    },
    get raised() {
      return raised
    },
    set raised(on) {
      raised = on
    },
    get shield() {
      return shield?.made.tool ?? null
    },
    freeHand() {
      if (!shield || shield.made.tool.hung) return true
      idle = 0
      shield.made.tool.act('hang')
      return false
    },
    bash: () => shield?.made.tool.act('bash') ?? false,
    hold: (next, empty = false) => dress([next, ''], [empty, false]),
    pair: (next, empty = false) => (main.weapon ? dress([main.weapon, next ?? ''], [main.emptied, empty]) : false),
    act(action, seconds, off = false) {
      const hand = off ? second : main
      // the other gun is in its holster: its hand is free for this one's magazine
      if (hand.gun && !shield && action.startsWith('reload')) hand.gun.tool.alone = false
      if (hand.gun?.tool.act(action, hand.emptied && (action === 'check' || action === 'rack') ? 'nothing' : undefined, seconds)) return true
      // it takes the hand that holds the shield: once that is on its sling
      if (!hand.gun || !shield || shield.made.tool.hung || hand.gun.tool.action || hand.gun.tool.holstered) return false
      waits = { action, seconds }
      idle = 0
      return shield.made.tool.act('hang') || shield.made.tool.action === 'hang'
    },
    fired(rounds, last, off = false) {
      const hand = off ? second : main
      hand.shots += rounds
      hand.emptied = last
      ;(off ? main : second).level.frames = KICK_FRAMES
    },
    stow(on, seconds, off = false) {
      const hand = off ? second : main
      if (!hand.gun) return
      hand.stowed = { on, seconds }
      const partner = off ? main : second
      if (!on && partner.gun) partner.gun.tool.alone = true
    },
    fitted(parts, off = false, laid = false) {
      const hand = off ? second : main
      const before = hand.parts
      if (before === parts || !hand.gun) return
      hand.parts = parts
      const turned = laid ? undefined : parts.find(({ id, on }) => before.some((part) => part.id === id && (part.on ?? false) !== (on ?? false)))
      if (turned) hand.gun.tool.accessory({ action: 'press', id: turned.id, mount: turned.mount })
      hand.gun.tool.fitted(parts)
    },
    accessory: (work, off = false) => (off ? second : main).gun?.tool.accessory(work) ?? false,
    levers({ safe, burst }, off = false, laid = false) {
      const tool = (off ? second : main).gun?.tool
      if (!tool || tool.action || tool.holstered) return
      const asked = { safe, burst }
      if (!laid && tool.safe === safe && tool.burst === burst) return
      const moved = !laid && (tool.safe !== safe ? tool.act(safe ? 'safety_on' : 'safety_off') : tool.act(burst ? 'burst' : 'single_shots'))
      if (!moved) tool.lay(asked)
    },
    update(dt, reloading) {
      // read between frames, with the body and the camera both where the last one left them: inside the body's update its feet are not on the floor yet
      off.copy(camera.position).sub(avatar.eye(eyesAt)).applyQuaternion(bodyInverse.copy(avatar.root.quaternion).invert())
      const { yaw, pitch, cameraMode, position } = options.player()
      const at = cameraMode === 'third' && main.gun && !main.gun.tool.holstered ? options.target?.() : null
      if (at) {
        // from where the gun is, not the body's axis: it is held off it, and lower than the eyes
        main.gun!.tool.model.getWorldPosition(gunAt)
        if (second.gun && !second.gun.tool.holstered) gunAt.lerp(second.gun.tool.model.getWorldPosition(eyesAt), 0.5)
        const across = at[0] - gunAt.x, forth = at[2] - gunAt.z
        const far = Math.hypot(across, forth)
        const onto = Math.hypot(at[0] - position[0], at[2] - position[2]) > NEAREST_TARGET
        const wantYaw = onto ? Math.atan2(-across, -forth) : yaw
        const wantPitch = onto ? Math.atan2(at[1] - gunAt.y, far) : pitch
        const share = turned ? 1 - Math.exp(-TURN_RATE * dt) : 1
        const way = wantYaw - heading.yaw
        heading.yaw += Math.atan2(Math.sin(way), Math.cos(way)) * share
        heading.pitch += (wantPitch - heading.pitch) * share
      }
      turned = Boolean(at)
      const isKicked = second.gun !== null && cameraMode === 'third' && both.some(({ level }) => level.frames > 0 || Math.abs(level.kept) > KICK_LEFT)
      avatar.pitchFollow = isKicked ? KICK_FORGOTTEN : PITCH_FOLLOW
      for (const hand of both) {
        const { gun, stowed, level } = hand
        level.frames = Math.max(0, level.frames - 1)
        level.kept *= Math.exp(-KICK_FORGOTTEN * dt)
        if (!gun) continue
        // a gun told to go or to come back while its hand is still busy goes as soon as it is free
        if (stowed && gun.tool.action === null) {
          if (gun.tool.holstered === stowed.on) hand.stowed = null
          else gun.tool.act(stowed.on ? 'holster' : 'draw', undefined, Math.max(QUICKEST_STOW, stowed.seconds))
        }
        gun.tool.update?.(dt, { fired: hand.shots, last: hand.emptied, reloading: reloading && !gun.works, raised })
        hand.shots = 0
      }
      if (shield && main.gun) {
        const { tool } = shield.made, gun = main.gun.tool
        tool.update?.(dt, { fired: 0, reloading: false })
        gun.alone = tool.keepsHand
        const isBusy = gun.action !== null || reloading || waits !== null
        idle = isBusy || !tool.hung ? 0 : idle + dt
        if (tool.hung && waits && !gun.action) {
          const { action, seconds } = waits
          waits = null
          gun.act(action, undefined, seconds)
        } else if (idle > TAKES_UP_AFTER) tool.act('take')
      }
    },
    dispose() {
      avatar.setHeld(null)
      for (const hand of both) put(hand)
      dropShield()
      for (const piece of worn) piece.dispose()
      avatar.dispose()
    },
  }
}
