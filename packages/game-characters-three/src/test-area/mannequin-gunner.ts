import type { ModuleHost } from '@adatechnology/game-contracts'

import { createCarrySockets, gearBlock } from '../mannequin/carry-slots'
import type { CarrySlot } from '../mannequin/carry-slots'
import { createCarryWear } from '../mannequin/carry-wear'
import type { HeldTool } from '../mannequin/held-tool'
import { createHeldRig } from '../mannequin/held-tool-rig'
import type { HeldRig } from '../mannequin/held-tool-rig'
import { createPlayerMannequin } from '../runtime/player-mannequin'
import type { THREE_NS, Three } from '../three'
import type { MannequinAvatar } from './mannequin-avatar'

export type GunnerAction = 'reload' | 'reload_empty' | 'holster' | 'draw' | 'rack' | 'clear' | 'check' | 'inspect'
/** The support hand round the working one, or under the grip. */
export type SupportGripChoice = 'wrap' | 'under'
export type HolsterChoice = 'waist' | 'thigh' | 'chest'
export type PouchChoice = 'waist' | 'thigh' | 'chest' | 'side'

/** A gun of the weapons package in the hands of the body (`BodyGun` of game-weapons-three, which this package does not import). */
export type GunnerGun = {
  readonly tool: HeldTool & {
    readonly action: string | null
    readonly holstered: boolean
    act(action: GunnerAction, thrown?: undefined, seconds?: number): boolean
    setView(view: { readonly camera: THREE_NS.Camera; readonly root: THREE_NS.Object3D; readonly aim: number } | null): void
    setPitch(pitch: number): void
  }
  readonly works: boolean
  readonly holster: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  readonly pouch: { readonly socket: string; readonly root: THREE_NS.Object3D } | null
  dispose(): void
}
export type GunnerGuns<TGun extends GunnerGun = GunnerGun> = {
  create(request: { readonly THREE: Three; readonly weapon: string; readonly side: 'R' | 'L'; readonly hands: 1 | 2; readonly holster: HolsterChoice; readonly pouch: PouchChoice; readonly supportGrip?: SupportGripChoice; readonly finish?: string; readonly empty?: boolean }): TGun | null
  show(gun: TGun | null): void
  finishesOf(weapon: string): readonly string[]
  aim(): number
}

export type GunnerSettings = { sex: 'male' | 'female'; holster: HolsterChoice; pouch: PouchChoice; vest: boolean; supportGrip: SupportGripChoice; /** The finish chosen for each gun by its id; a gun not listed keeps its own look. */ readonly finishes: Record<string, string> }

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
const OVER_THE_VEST: ReadonlySet<string> = new Set(['chest', 'side'])

export type MannequinGunner = {
  readonly avatar: MannequinAvatar
  readonly gun: GunnerGun | null
  readonly weapon: string
  /** How far each hand is from where the gun asks for it (`HeldRig.reach`); null with empty hands. */
  readonly reach: HeldRig['reach'] | null
  /** The way the body faces in the third person, onto the point under the crosshair (the view's convention: 0 looks down -z, positive to the left); null: where the view looks. */
  readonly heading: { readonly yaw: number; readonly free: boolean } | null
  /** Puts a weapon in the hands (null where the guns have none for it: the body's hands are empty). */
  hold(weapon: string, /** There is nothing left in it: a pistol is taken with its slide open. */ empty?: boolean): boolean
  act(action: GunnerAction, seconds?: number): boolean
  fired(rounds: number, last: boolean): void
  /** The gun carried muzzle up. */
  raised: boolean
  update(dt: number, reloading: boolean): void
  dispose(): void
}

/** The player's body as a mannequin with a gun of the weapons package in its hands, the holster and the pouch on it, seen from its own eyes and from outside. */
export const createMannequinGunner = (options: { readonly THREE: Three; readonly guns: GunnerGuns; readonly player: ModuleHost['player']; /** The camera of the view: off the body's eyes while a wall, or a view a script asked for, keeps it there. */ readonly camera: THREE_NS.Object3D; /** The point under the crosshair in the world (`ModuleHost.aimTarget`). Absent: the gun stays parallel to the view. */ readonly target?: () => readonly [number, number, number] | null; readonly side: 'R' | 'L'; readonly settings: GunnerSettings }): MannequinGunner => {
  const { THREE, guns, settings, side, camera } = options
  const other = side === 'R' ? 'L' : 'R'
  const avatar = createPlayerMannequin({ THREE, body: { sex: settings.sex } })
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
  let gun: GunnerGun | null = null
  let rig: HeldRig | null = null
  let weapon = ''
  let shots = 0
  let emptied = false
  let raised = false
  const heading = { yaw: 0, pitch: 0, free: false }
  let turned = false
  const put = (): void => {
    avatar.setHeld(null)
    guns.show(null)
    rig?.dispose()
    gun?.dispose()
    rig = null
    gun = null
  }
  return {
    avatar,
    get gun() {
      return gun
    },
    get weapon() {
      return weapon
    },
    get reach() {
      return rig?.reach ?? null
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
    hold(next, empty = false) {
      put()
      weapon = next
      const made = guns.create({ THREE, weapon: next, side, hands: 2, holster: settings.holster, pouch: settings.pouch, supportGrip: settings.supportGrip, ...(settings.finishes[next] ? { finish: settings.finishes[next] } : {}), empty })
      if (!made) return false
      const gear = [made.holster, made.pouch].flatMap((piece) => {
        if (!piece) return []
        const socket = sockets[piece.socket as CarrySlot]
        socket.add(piece.root)
        return /^(chest|pouchChest|pouchSide)/.test(piece.socket) ? [{ ...gearBlock(THREE, socket, piece.root), ...(piece === made.pouch ? { upperOnly: true } : {}) }] : []
      })
      const held = createHeldRig(skeleton, mannequin, made.tool, { sockets, gear, aside: settings.holster === 'chest' ? {} : { [side]: ASIDE } })
      rig = held
      gun = made
      guns.show(made)
      avatar.setHeld({
        tool: made.tool,
        apply(pose, posed, motion, share) {
          const { pitch, cameraMode } = options.player()
          made.tool.setPitch(turned && cameraMode === 'third' ? heading.pitch : pitch)
          if (cameraMode === 'first') {
            const at = posed.position
            eye.position.set((at[eyeR]! + at[eyeL]!) / 2, (at[eyeR + 1]! + at[eyeL + 1]!) / 2, (at[eyeR + 2]! + at[eyeL + 2]!) / 2)
            if (off.length() < CAMERA_OFF) eye.position.add(off)
            eye.quaternion.setFromAxisAngle(xAxis, pitch).premultiply(ahead)
            eye.updateMatrixWorld(true)
            view.aim = guns.aim()
            made.tool.setView(view)
          } else made.tool.setView(null)
          held.apply(pose, posed, motion, share)
        },
      })
      return true
    },
    act: (action, seconds) => (gun?.works ? gun.tool.act(action, undefined, seconds) : false),
    fired(rounds, last) {
      shots += rounds
      emptied = last
    },
    update(dt, reloading) {
      // read between frames, with the body and the camera both where the last one left them: inside the body's update its feet are not on the floor yet
      off.copy(camera.position).sub(avatar.eye(eyesAt)).applyQuaternion(bodyInverse.copy(avatar.root.quaternion).invert())
      const { yaw, pitch, cameraMode, position } = options.player()
      const at = cameraMode === 'third' && gun && !gun.tool.holstered ? options.target?.() : null
      if (at) {
        // from where the gun is, not the body's axis: it is held off it, and lower than the eyes
        gun!.tool.model.getWorldPosition(gunAt)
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
      gun?.tool.update?.(dt, { fired: shots, last: emptied, reloading: reloading && !gun.works, raised })
      shots = 0
    },
    dispose() {
      put()
      for (const piece of worn) piece.dispose()
      avatar.dispose()
    },
  }
}
