/**
 * The room's hands working things (CLAUDE.md §18): the body of `createGestureHands` (game-player) fed with the room's camera, player and avatar, and the three ways the
 * room asks it for work: a control of an object (a button, a knob, a switch), a piece stowed in the bag, and a module's gesture (`ModuleHost.gesture`). What does not
 * start is said to the player and logged (`hands_refused`), never done behind the body; a body without an arm works the thing at once.
 */
import type * as THREE_NS from 'three'
import { squatForDrop } from '@adatechnology/game-contracts'
import type { HandTargets, HostGesture, ItemControls, ItemControlsHost, KnobTurn, Vec3 } from '@adatechnology/game-contracts'
import { createGestureHands, createReachBody, createReachPosture, freeHandOf, quaternionOfBasis } from '@adatechnology/game-player'
import type { BodyHand, GestureHands, GestureRefusal, ReachRoom } from '@adatechnology/game-player'

import type { RoomAvatar } from './avatar'
import { CROUCH_DROP } from './player'
import type { Player } from './player'

/** The gap a step up to a point keeps from what stands in front (m): more than the walk's push looks ahead of a step, so nothing is shoved. */
export const GESTURE_STEP_GAP = 0.1

/** The hand at rest by the chest, camera space: fingers along the view, thumb up (the same rest the door's hand comes back to). */
const GESTURE_REST: Vec3 = [0.22, -0.42, -0.32]
/** How far into its reach the hand of a take waits for the body to get down to the thing (eased progress, 0..1). */
const TAKE_HOLD_AT = 0.95

export interface HandWorkDeps {
  readonly THREE: typeof THREE_NS
  readonly camera: THREE_NS.Object3D
  readonly player: Player
  avatar(): RoomAvatar | null
  /** What is solid round the body (`reach-room.ts`): a reach keeps the squatting body out of it. */
  room?(): ReachRoom | null
  /** The body is down (knocked, dead): a gesture going on stops. */
  down(): boolean
  /**
   * What the hands hold: a weapon in the right, a weapon in the left (`offTool`), the hand or hands a thing is carried in (`held`), and whether a piece is held. `weaponIn`: the hand
   * the weapon stays in when the other is needed, when it is not the right one (a bow in its bow hand: the drawing hand only hooks the string).
   */
  hands(): { readonly weapon: boolean; readonly weaponIn?: BodyHand | undefined; readonly offTool: boolean; readonly held: BodyHand | 'both' | null; readonly piece: boolean }
  /** The controls of an object and the host they are lent, or null for an object without any. */
  controlsOf(objectId: string): { readonly controls: ItemControls; readonly host: ItemControlsHost } | null
  rootOf(objectId: string): THREE_NS.Object3D | undefined
  itemIdOf(objectId: string): string | undefined
  readonly bag: { canBag(objectId: string): { readonly ok: boolean }; pickObject(objectId: string): unknown }
  /** The hands push a piece now. */
  pushing(): boolean
  /** Something stands in the body's way with its middle at (x, z) (a table, a chair): the steps up to a point stop short of it instead of shoving it. */
  blocked(x: number, z: number): boolean
  action(type: string, text: string, extra?: { objectId?: string; itemId?: string; data?: Record<string, unknown> }): void
  say(text: string): void
  t(key: string): string
}

export interface HandWork {
  readonly gestures: GestureHands
  /** The head is nodding to a hand at work, or back from it (`ReachBodyPort.look`): a paced driver moves the pitch. */
  readonly nodding: boolean
  /** The hand that works a leaf: the free one; null (and the player told) when both hold something. */
  freeHand(): BodyHand | null
  /** Works a control of an object: the hand goes to it and the object reacts when the hand is there. */
  runControl(objectId: string, id: string): void
  /** Stows a piece in the bag: the hand closes on it and takes it down to the bag, and the piece leaves the world as the hand gets there. */
  stowAimed(objectId: string): void
  /** `ModuleHost.gesture`: false, and the reason said, when the hands do not start it. */
  hostGesture(gesture: HostGesture): boolean
  /**
   * The body of a take (a thing off a table, a shelf or the floor: `held-hands`), by the same reach as every gesture (`planReach`, CLAUDE.md §17): `begin` plans it for the
   * point the hand goes to (false, and the player told why, when it is out of reach), `follow` crouches or rises the body for the take's phase now and stands it back up after,
   * and answers how far the take may go on this frame (the hand waits at the end of its reach until the body is down).
   */
  readonly takeReach: {
    begin(at: Vec3): boolean
    follow(take: { readonly phase: string; readonly progress: number } | null, dt: number): number
  }
  /** The body stoops for an item used low down (a hand use whose keys are below the standing reach, `handUseStoops`), at a body's pace, and stands up after. */
  stoopForUse(on: boolean): void
}

/** The hand a weapon stays in when the other is needed, when that is not the right one: a drawing hand that hooks a string (`HandTargets.fingers.hook`) holds nothing, the bow hand does. */
export function weaponHandOf(targets: HandTargets | null): BodyHand | undefined {
  return targets?.fingers?.hook ? 'L' : targets?.fingersL?.hook ? 'R' : undefined
}

/** Whether each hand holds something: a weapon or a thing carried keeps its hand, and the other one works a leaf or a control. */
function holdingOf(hands: ReturnType<HandWorkDeps['hands']>): { R: boolean; L: boolean } {
  const weaponL = hands.weapon && hands.weaponIn === 'L'
  return { R: (hands.weapon && !weaponL) || hands.held === 'R' || hands.held === 'both', L: weaponL || hands.offTool || hands.held === 'L' || hands.held === 'both' }
}

/** The hand that carries a thing (piece or carried tool/cookware): it is the one that puts it in a bin, on a burner, or pours it. */
function carryingOf(hands: ReturnType<HandWorkDeps['hands']>): BodyHand | null {
  if (hands.piece && hands.held !== null) return hands.held === 'L' ? 'L' : 'R'
  if (hands.weapon) return hands.weaponIn === 'L' ? 'L' : 'R'
  return null
}

/** How far down the head nods to look at a hand at work (the player's own pitch stops at 1.5). */
const LOOK_PITCH = 1.45

/** What is solid round the room's body, for a reach (`reach-room.ts`). */
export { reachRoomOf } from './reach-room'

export function createRoomHandWork(deps: HandWorkDeps): HandWork {
  const { THREE, camera, player } = deps
  const rest = new THREE.Vector3()
  // the pitch the head had before it nodded to a reach, to go back to
  let lookedFrom: number | null = null
  // the body's eyes as they are posed now (a squat carries them forward and down); the camera is put there only after the hands' frame
  const eyeAt = (): THREE_NS.Vector3 => {
    const eye = deps.avatar()?.eye
    if (eye) return eye(rest)
    camera.updateMatrixWorld(true)
    return camera.getWorldPosition(rest)
  }
  // the body on the floor every reach moves, a gesture's or a take's (game-player `createReachBody`, one path)
  const port = {
    able: () => !deps.down(),
    at: (): readonly [number, number] => [player.x, player.z],
    // a step that would walk into what stands there is not taken: the hand reaches from here (a person stops at the table's edge, never shoves it)
    moveBy: (dx: number, dz: number) => void (deps.blocked(player.x + dx, player.z + dz) || player.moveBy(dx, dz)),
    posture: (squat: number, rise: number) => posed(squat, rise),
    // the body as drawn, not only as asked: a hand that closed before the drawn body got down took the thing where the shoulder had not yet brought it
    posed: () => deps.avatar()?.posed?.() ?? true,
    yaw: () => player.yaw,
    room: () => deps.room?.() ?? null,
    // only the turn: the eye stays the body's own (the camera's height is the shoulder view's in the third person, and a squat's lowered eye in the first)
    face: (point: readonly [number, number, number], k: number) => {
      const yaw = Math.atan2(-(point[0] - player.x), -(point[2] - player.z))
      player.turnBy(0, Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * k)
    },
    // the nod in the plane of the facing, from the eyes, down to a point lower than the eye looked: a point under or behind the eye is looked at as far down as a head goes
    look: (point: readonly [number, number, number] | null, k: number) => {
      let pitch = lookedFrom ?? player.pitch
      if (point) {
        lookedFrom ??= player.pitch
        const eye = eyeAt()
        const along = -(point[0] - eye.x) * Math.sin(player.yaw) - (point[2] - eye.z) * Math.cos(player.yaw)
        // down only: a look up bows the trunk back (`gaze-nod`), and the arm planned from the shoulder as it stood would end short of a thing up on a board
        pitch = Math.max(-LOOK_PITCH, Math.min(lookedFrom, Math.atan2(point[1] - eye.y, along)))
      }
      player.turnBy((pitch - player.pitch) * k, 0)
      if (point || Math.abs(pitch - player.pitch) > 1e-3) return true
      lookedFrom = null
      return false
    },
  }
  // the posture told to the player: the deepest of a reach's and an item use's stoop
  let reachSquat = 0
  let reachRise = 0
  const useStoop = createReachPosture()
  const posed = (squat: number, rise: number): void => {
    reachSquat = squat
    reachRise = rise
    player.posture(Math.max(reachSquat, useStoop.crouch), reachRise)
  }
  const takeAt: [number, number, number] = [0, 0, 0]
  /** A take's reach owns the body's posture (its lift and hold after it do not). */
  let taking = false
  // the body's one reach: a take with either hand and a gesture go on from the posture the last one left (CLAUDE.md §17)
  const takeBody = createReachBody(port)
  const gestures = createGestureHands({
    reach: takeBody,
    shoulder: (hand) => deps.avatar()?.shoulder?.(hand).getWorldPosition(rest).toArray() ?? null,
    restOf: (hand) => {
      camera.updateMatrixWorld(true)
      camera.localToWorld(rest.set(hand === 'L' ? -GESTURE_REST[0] : GESTURE_REST[0], GESTURE_REST[1], GESTURE_REST[2]))
      const way: Vec3 = [-Math.sin(player.yaw), 0, -Math.cos(player.yaw)]
      return { position: [rest.x, rest.y, rest.z], quaternion: quaternionOfBasis(way, [way[2], 0, -way[0]], [0, -1, 0]) }
    },
    holding: () => holdingOf(deps.hands()),
    carrying: () => carryingOf(deps.hands()),
    yaw: () => player.yaw,
    body: port,
  })
  // the point a gesture's hand goes to, asked every frame: written into one tuple, one vector and one box, never new ones a frame (CLAUDE.md §15)
  const point = new THREE.Vector3()
  const box = new THREE.Box3()
  const at: [number, number, number] = [0, 0, 0]
  const out = (v: THREE_NS.Vector3): Vec3 => {
    at[0] = v.x
    at[1] = v.y
    at[2] = v.z
    return at
  }
  const worldPointOf = (objectId: string, local: readonly [number, number, number]): Vec3 => {
    const root = deps.rootOf(objectId)
    point.set(local[0], local[1], local[2])
    if (!root) return out(point)
    root.updateMatrixWorld(true)
    return out(root.localToWorld(point))
  }
  const middleOf = (root: THREE_NS.Object3D): Vec3 => out(box.setFromObject(root).getCenter(point))
  /** A knob's turn told in the object's frame (`ItemControl.turn`), in the world: its axis turned as the object stands. */
  const worldTurnOf = (objectId: string, turn: KnobTurn): KnobTurn => {
    const root = deps.rootOf(objectId)
    const axis = new THREE.Vector3(turn.axis[0], turn.axis[1], turn.axis[2])
    if (root) axis.applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).normalize()
    return { axis: [axis.x, axis.y, axis.z], angle: turn.angle }
  }

  /** What the player is told when a gesture does not start; null for a body without an arm, which works the thing at once. */
  const refusalText = (reason: GestureRefusal): string | null => (reason === 'hands_full' ? deps.t('act.hands_full') : reason === 'busy' ? deps.t('act.hands_busy') : reason === 'too_high' ? deps.t('act.too_high') : reason === 'no_room' ? deps.t('act.no_room') : null)
  const refuse = (reason: GestureRefusal, text: string): void => {
    deps.action('hands_refused', text, { data: { reason } })
    deps.say(text)
  }
  /** Plays the gesture; on a refusal says why and answers false, or works the thing at once for a body without an arm (`orNow`). */
  const play = (gesture: HostGesture, orNow: boolean): boolean => {
    const started = gestures.start(gesture)
    // the gesture plans the body's reach from the posture the take left, and owns it from here (the take's lift going on does not aim or release it)
    if (started.ok) {
      taking = false
      return true
    }
    const refused = refusalText(started.reason)
    if (refused !== null) refuse(started.reason, refused)
    else if (orNow) gesture.onAct()
    return false
  }

  // the body of a take: the same reach as a gesture's (walked up to, squatted or risen at a body's pace; the stand-up after the lift is its own phase)
  const shoulderR = (): [number, number, number] | null => {
    const shoulder = deps.avatar()?.shoulder?.('R').getWorldPosition(rest)
    return shoulder ? [shoulder.x, shoulder.y, shoulder.z] : null
  }
  const takeReach: HandWork['takeReach'] = {
    begin(at) {
      const shoulder = shoulderR()
      if (!shoulder) return true
      takeAt[0] = at[0]
      takeAt[1] = at[1]
      takeAt[2] = at[2]
      const plan = takeBody.plan(shoulder, takeAt)
      if (!plan.ok) {
        const reason = plan.reason ?? 'too_high'
        refuse(reason, refusalText(reason) ?? '')
        return false
      }
      taking = true
      return true
    },
    follow(take, dt) {
      if (!take || take.phase === 'hold') {
        if (taking) takeBody.release()
        taking = false
      }
      // the take waits while the body steps up to the thing
      const walking = taking && take?.phase === 'reach' && !takeBody.there && !takeBody.approach(dt, takeAt, shoulderR())
      // the posture is the take's while its reach goes on (it is held after); a gesture (the other hand's take among them) aims it otherwise
      if (taking || (take && take.phase !== 'hold')) takeBody.aim(!take || walking ? 0 : 1)
      takeBody.step(dt)
      if (!useStoop.settled) {
        useStoop.step(dt)
        posed(reachSquat, reachRise)
      }
      if (walking) return 0
      return take?.phase === 'reach' && take.progress > TAKE_HOLD_AT && !takeBody.settled ? 0 : dt
    },
  }

  // an item used low down: the squat that takes the eye as low as a crouch did
  const USE_STOOP = { ok: true, reason: null, crouch: squatForDrop(CROUCH_DROP), rise: 0 } as const
  return {
    gestures,
    get nodding() {
      return lookedFrom !== null
    },
    takeReach,
    stoopForUse: (on) => useStoop.aim(USE_STOOP, on ? 1 : 0),
    freeHand: () => {
      const free = freeHandOf(holdingOf(deps.hands()))
      if (free === null) refuse('hands_full', deps.t('act.hands_full'))
      return free
    },
    runControl(objectId, id) {
      const found = deps.controlsOf(objectId)
      if (!found) return
      const { controls, host } = found
      const listed = controls.list(host).find((control) => control.id === id)
      const tell = (done: { readonly ok: boolean; readonly text: string }): void => {
        if (!done.text) return
        deps.action('control', done.text, { objectId, itemId: deps.itemIdOf(objectId), data: { control: id, ok: done.ok, gesture: listed?.gesture ?? null } })
        deps.say(done.text)
      }
      // a control that cannot be used now (the TV without power) is refused at once, the hand never goes to it
      if (listed && !listed.available) return tell({ ok: false, text: listed.reason ?? listed.label })
      const work = (): void => tell(controls.run(id, host))
      const local = listed?.at
      if (!listed?.gesture || !local) return work()
      const turn = listed.turn
      play({ gesture: listed.gesture, at: () => worldPointOf(objectId, local), onAct: work, ...(turn ? { turn: () => worldTurnOf(objectId, turn) } : {}) }, true)
    },
    stowAimed(objectId) {
      const root = deps.rootOf(objectId)
      // what does not go in the bag is said at once, without the hand going for it
      if (!root || !deps.bag.canBag(objectId).ok) return void deps.bag.pickObject(objectId)
      play({ gesture: 'stow', at: () => middleOf(root), onAct: () => void deps.bag.pickObject(objectId) }, true)
    },
    hostGesture(gesture) {
      if (deps.pushing()) {
        refuse('busy', deps.t('act.hands_busy'))
        return false
      }
      return play(gesture, false)
    },
  }
}
