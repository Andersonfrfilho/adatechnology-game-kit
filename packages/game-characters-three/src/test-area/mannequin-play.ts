import { skeleton as pure } from '@adatechnology/game-characters'
import type { ModuleControl, ModuleHost, ModuleMetric } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'

import { createMannequin, defaultHairOf } from '../mannequin'
import type { Mannequin } from '../mannequin'
import { ASSISTED_ACTIONS, ASSISTED_BLEND_OUT } from './assisted'
import type { AssistedAction } from './assisted'
import { FIGHT_BLEND_IN, FIGHT_STRIKES } from './mannequin-fight'
import type { Fight } from './mannequin-fight'
import { createMannequinAvatar, naturalSpeedOf, PRONE_CLIP } from './mannequin-avatar'
import type { MannequinAvatar } from './mannequin-avatar'
import type { MannequinBody } from './mannequin-bodies'
import { CANCEL_DISTANCE, cancelTimeline, facingIndexOf, newTimeline, otherPlaceOf, playPhaseOf, stepToward, yawDelta } from './mannequin-play-logic'
import type { FloorPlace, PlayPhase, PlayTimeline } from './mannequin-play-logic'
import type { OffFrame } from './off-frame'
import type { THREE_NS, Three } from '../three'

/**
 * The play mode of the mannequin area: the player walks as one of the area's bodies (the room's own controller, both cameras: `MannequinAvatar` is the room's avatar), other bodies
 * stand around breathing, a pair talks and spars on its own, and the body in front of the player takes an action from the bench or the keys 1 to 8 (the assisted mode's list: the
 * duel's strikes, the wave, the handshake, the conversation): the other body steps to the place the staging gives it beside the player (the player is not moved), both play their
 * roles and settle back. 9 turns who acts (the player, or the other body on the player). Moving cuts an action short.
 */

/** How the area hands its body to the room (`TestRoom.setAvatar`, passed in by the page so the module imports no room). */
export type MannequinPlayerSlot = {
  set(avatar: MannequinAvatar): void
  /** Gives the room back the body it had before `set`. */
  clear(): void
}

type Locale = 'en' | 'pt-BR'

export type MannequinPlayOptions = {
  readonly locale: Locale
  readonly host: () => ModuleHost | null
  readonly slot: MannequinPlayerSlot
  readonly solve: OffFrame['solve']
  readonly ready: OffFrame['ready']
  /** Every body the area knows (the grid): the player's and the others' are picked from it. */
  readonly grid: readonly MannequinBody[]
  readonly skeletonOf: (body: MannequinBody) => pure.Skeleton
  readonly animationOf: (skeleton: pure.Skeleton, id: string) => pure.BodyAnimation | pure.ground.GroundAnimation | undefined
  readonly skill: () => pure.SkillLevel
}

/** The action playing: its id, the other body, who acts, where it is (`phase`) and the seconds into the interaction's own clock (`local`). */
export type MannequinPlayAction = { readonly id: string; readonly other: string; readonly theyAct: boolean; readonly phase: PlayPhase['phase']; readonly local: number }

export type MannequinPlay = {
  readonly active: boolean
  /** Enters the play mode as `bodyId` (a grid id; the last one picked, else the average man). */
  enter(bodyId?: string): void
  exit(): void
  /** Changes the player's body (in play, at once). */
  setBody(bodyId: string): void
  readonly bodyId: string
  /** Throws the strike `id` (keys 1 to 5: `FIGHT_STRIKES`) at once in the air, or plays the action `id` (keys 6 to 8, an id of `ASSISTED_ACTIONS`) with the body the player faces; `theyAct` makes the other body act on the player (default: the toggle of key 9). False when no body is faced. */
  act(id: string, options?: { readonly theyAct?: boolean }): boolean
  /** Turns the toggle of who acts (key 9). */
  toggleTheyAct(): void
  readonly theyAct: boolean
  /** The body the player faces now (nearest within 2 m and 45 degrees of the view), or null. */
  nearest(): { readonly id: string; readonly name: string; readonly distance: number } | null
  /** The bodies standing about and the pair, where they are now. */
  readonly others: readonly { readonly id: string; readonly x: number; readonly z: number; readonly yaw: number; readonly pair: boolean }[]
  readonly action: MannequinPlayAction | null
  /** The player's fighting layer: its state, the strike playing (or the last), the strikes started and contacts reached, the bodies hit and the ones reacting now. */
  readonly fight: { readonly state: Fight['state']; readonly strike: string | null; readonly started: number; readonly contacts: number; readonly hits: number; readonly reacting: readonly string[] }
  readonly avatar: MannequinAvatar | null
  /** How far the fist of strike `id` goes from the player's feet at its contact (metres, measured on the posed body); 0 before the clip is compiled. */
  strikeReach(id: string): number
  /** The pose (live) of the body `id` standing about or of the pair, or null: the tests read a reaction off it. */
  poseOf(id: string): Float64Array | null
  /** The status line: the body faced and the keys, or what is being prepared. */
  readonly status: string
  /** Resolves when the bodies are built, the player's clips compiled and nothing is solved off the frame. */
  ready(): Promise<void>
  step(dt: number): void
  /** The bench's controls of the mode: the button that enters and leaves it (`toggle`) and the choice of the player's body (`body`). */
  controls(toggle: string, body: string): ModuleControl[]
  /** The status line on the bench. */
  readonly metric: ModuleMetric
}

/** The bodies that stand about (in this order, the ones the grid has), and the pair that plays on its own. */
const STANDING_IDS = ['average_f', 'child', 'elder_m', 'tall_m', 'strong_m'] as const
const STANDING_COUNT = 4
const PAIR_IDS = ['strong_m', 'average_f'] as const
/** The players' default body. */
const DEFAULT_BODY = 'average_m'
/** Where the bodies stand from the player when the mode begins: this far ahead, this far apart side to side (metres); the pair farther on. */
const STANDING_AHEAD = 3
const STANDING_APART = 2
const PAIR_AHEAD = 6.5
/** A body is a disc of this radius the player cannot walk into (metres). */
const BODY_RADIUS = 0.2
/** A body standing about turns to the player within this distance (metres), at this rate (rad/s). */
const NOTICE_DISTANCE = 4
const NOTICE_TURN = 1.2
/** The pair's script: the conversation, then a jab each way. */
const PAIR_SCRIPT: readonly { readonly action: string; readonly order: readonly [number, number] }[] = [
  { action: 'conversation', order: [0, 1] },
  { action: 'jab', order: [0, 1] },
  { action: 'jab', order: [1, 0] },
]
const PAIR_SKILL_DEFENCE: pure.interaction.DuelDefenceChoice = 'receive'
/** A strike reaches this much farther than the fist does at its contact (metres, from the feet): the body is a disc, not a point. */
const HIT_REACH_EXTRA = 0.3
/** A body is hit when it is within this angle of where the player looks (radians, about 35 degrees). */
const HIT_ANGLE = (35 * Math.PI) / 180
/** Stagings kept (the oldest goes first). */
const STAGED_KEPT = 48

const NAMES: Readonly<Record<string, Readonly<Record<Locale, string>>>> = {
  average_m: { en: 'Man', 'pt-BR': 'Homem' },
  average_f: { en: 'Woman', 'pt-BR': 'Mulher' },
  child: { en: 'Child', 'pt-BR': 'Criança' },
  elder_m: { en: 'Old man', 'pt-BR': 'Idoso' },
  elder_f: { en: 'Old woman', 'pt-BR': 'Idosa' },
  tall_m: { en: 'Tall man', 'pt-BR': 'Homem alto' },
  tall_f: { en: 'Tall woman', 'pt-BR': 'Mulher alta' },
  strong_m: { en: 'Strong man', 'pt-BR': 'Homem forte' },
  strong_f: { en: 'Strong woman', 'pt-BR': 'Mulher forte' },
}
const TEXT = {
  en: { preparing: 'preparing', air: 'strikes in the air', ahead: 'with whoever is in front (within 2 m)', hit: 'hit', theyAct: 'they act on me', iAct: 'I act', building: 'laying the bodies' },
  'pt-BR': { preparing: 'preparando', air: 'golpes no ar', ahead: 'com quem está à frente (até 2 m)', hit: 'acertou', theyAct: 'ele age em mim', iAct: 'eu ajo', building: 'montando os corpos' },
} as const

const inhaleAt = (seconds: number): number => (1 - Math.cos((2 * Math.PI * seconds) / 3)) / 2

/** A body the player does not drive: posed by the play mode every frame. */
type Other = {
  readonly body: MannequinBody
  readonly skeleton: pure.Skeleton
  readonly mannequin: Mannequin
  readonly pose: Float64Array
  readonly rest: Float64Array
  readonly posed: pure.PosedSkeleton
  place: FloorPlace
  walk: { readonly compiled: pure.CompiledSequence; readonly speed: number } | null
  walkTime: number
  /** The breath's offset, so the bodies do not breathe together. */
  readonly breath: number
}
type Staged = pure.interaction.StagedInteraction
/** A body taking a blow: the receiver's track of the staged strike, on the spot, from the strike's contact on; `from` is the pose it had when the blow came, blended out of in `FIGHT_BLEND_IN`. */
type Reaction = { readonly staged: Staged; readonly from: Float64Array; local: number; blend: number }
type Running = {
  readonly action: AssistedAction
  readonly other: Other
  readonly theyAct: boolean
  readonly staged: Staged
  /** The role the player plays and the other's. */
  readonly playerRole: number
  readonly otherRole: number
  readonly start: { readonly x: number; readonly z: number }
  readonly target: FloorPlace
  readonly yaw: number
  readonly timeline: PlayTimeline
  at: PlayPhase
}
type PairPlay = { readonly bodies: readonly [Other, Other]; readonly centre: FloorPlace; index: number; staged: Staged | null; timeline: PlayTimeline; at: PlayPhase; from: FloorPlace[] }

export const createMannequinPlay = (options: MannequinPlayOptions): MannequinPlay => {
  const { locale } = options
  /** The host's three.js, taken when the mode is entered. */
  let THREE = null as unknown as Three
  const text = TEXT[locale]
  const gridBody = (id: string): MannequinBody | undefined => options.grid.find((entry) => entry.id === id)
  const nameOf = (body: MannequinBody): string => NAMES[body.id]?.[locale] ?? body.id
  let active = false
  let bodyId = DEFAULT_BODY
  let theyAct = false
  let clock = 0
  let avatar: MannequinAvatar | null = null
  let others: Other[] = []
  let pair: PairPlay | null = null
  let running: Running | null = null
  /** A press waiting for its staging: played when it comes if the player has not moved. */
  let pending: { readonly action: AssistedAction; readonly other: Other; readonly theyAct: boolean; readonly key: string; readonly at: { x: number; z: number } } | null = null
  let facing: Other | null = null
  let status = ''
  let hits = 0
  let lastHit = ''
  const reactions = new Map<Other, Reaction>()
  /** Building the mode one piece per frame (a body drawn, a clip compiled), so entering never holds a frame for all of it. */
  let queue: (() => void)[] = []
  const waiters: (() => void)[] = []
  const cleanups: (() => void)[] = []
  let marker: { ring: THREE_NS.Mesh; label: THREE_NS.Sprite; shownFor: Other | null } | null = null

  const sceneOf = (): THREE_NS.Object3D | null => (options.host()?.scene as THREE_NS.Object3D | undefined) ?? null
  const playerPlace = (): { x: number; z: number; yaw: number } => {
    const player = options.host()?.player()
    return player ? { x: player.position[0], z: player.position[2], yaw: player.yaw } : { x: 0, z: 0, yaw: 0 }
  }

  // ---- the stagings, solved off the frame and kept --------------------------------------------------------------------------------------------------------------------
  const stagedCache = new Map<string, Staged>()
  const asked = new Set<string>()
  /** The staging of `action` for these bodies in role order (the actor first): from the cache, or `ask` solves it off the frame (once) and calls `then` when it is back. */
  const stagingOf = (action: AssistedAction, bodies: readonly (readonly [MannequinBody, pure.Skeleton])[]): { key: string; staged: Staged | null; ask: (then: () => void) => void } => {
    const ref = action.refOf(options.skill(), PAIR_SKILL_DEFENCE)
    const key = JSON.stringify([ref, bodies.map(([body]) => body.id)])
    const skeletons = bodies.map(([, skeleton]) => skeleton)
    return {
      key,
      staged: stagedCache.get(key) ?? null,
      ask: (then) => {
        if (asked.has(key) || stagedCache.has(key)) return
        asked.add(key)
        const interaction = action.interactionOf(options.skill(), PAIR_SKILL_DEFENCE)
        options.solve(
          pure.stageInteractionKind,
          { interaction: ref, measures: skeletons.map((skeleton) => skeleton.measures) },
          () => pure.interaction.stagedKeysOf(pure.interaction.stageInteraction(interaction, skeletons)),
          () => active,
          (keys) => {
            stagedCache.set(key, pure.interaction.stagedInteractionOf(interaction, skeletons, keys))
            if (stagedCache.size > STAGED_KEPT) stagedCache.delete(stagedCache.keys().next().value!)
            then()
          },
          () => asked.delete(key),
        )
      },
    }
  }

  // ---- the bodies ------------------------------------------------------------------------------------------------------------------------------------------------------------
  const makeOther = (body: MannequinBody, place: FloorPlace, breath: number): Other => {
    const skeleton = options.skeletonOf(body)
    const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto', hair: defaultHairOf(body) })
    mannequin.root.name = `play-${body.id}`
    sceneOf()?.add(mannequin.root)
    const other: Other = { body, skeleton, mannequin, pose: pure.createPose(skeleton), rest: pure.createPose(skeleton), posed: pure.createPosedSkeleton(skeleton), place, walk: null, walkTime: 0, breath }
    poseOther(other, 0)
    return other
  }
  const walkOf = (other: Other): NonNullable<Other['walk']> => {
    if (other.walk) return other.walk
    const animation = options.animationOf(other.skeleton, 'walk')!
    const compiled = pure.compileSequence(other.skeleton, animation)
    other.walk = { compiled, speed: naturalSpeedOf(other.skeleton, compiled) }
    return other.walk
  }
  const disposeOther = (other: Other): void => {
    other.mannequin.root.parent?.remove(other.mannequin.root)
    other.mannequin.dispose()
  }
  /** Poses a body from its `pose` (or the rest pose breathing when `pose` was left at rest), at its place. */
  const poseOther = (other: Other, lids: number): void => {
    pure.poseSkeleton(other.skeleton, other.pose, other.posed)
    other.mannequin.root.position.set(other.place.x, 0, other.place.z)
    other.mannequin.root.rotation.y = other.place.yaw
    other.mannequin.apply(other.posed, inhaleAt(clock + other.breath))
    other.mannequin.setEyelids(lids)
  }
  /** A body that waits: the rest pose breathing, turned slowly to the player when the player is near. */
  const waitOther = (other: Other, dt: number, player: { x: number; z: number }): void => {
    other.pose.set(other.rest)
    const dx = player.x - other.place.x
    const dz = player.z - other.place.z
    if (Math.hypot(dx, dz) < NOTICE_DISTANCE) {
      const turn = yawDelta(other.place.yaw, Math.atan2(dx, dz))
      other.place = { ...other.place, yaw: other.place.yaw + Math.sign(turn) * Math.min(Math.abs(turn), NOTICE_TURN * dt) }
    }
    poseOther(other, 0)
  }
  /** A body stepping to `target`: the walk at the rate of its step, in place on its way. */
  const stepOther = (other: Other, target: FloorPlace, dt: number): boolean => {
    const { place, arrived, moved } = stepToward(other.place, target, dt)
    other.place = place
    if (moved > 0 && dt > 0) {
      const walk = walkOf(other)
      other.walkTime += moved / walk.speed
      pure.samplePose(walk.compiled, other.walkTime, other.pose)
    } else other.pose.set(other.rest)
    poseOther(other, 0)
    return arrived
  }

  // ---- the player's body -----------------------------------------------------------------------------------------------------------------------------------------------
  const buildAvatar = (): void => {
    const body = gridBody(bodyId) ?? gridBody(DEFAULT_BODY) ?? options.grid[0]!
    const skeleton = options.skeletonOf(body)
    const mannequin = createMannequin(skeleton, { THREE, chestProfile: 'auto', hair: defaultHairOf(body) })
    mannequin.root.name = `player-${body.id}`
    const askedProne = { value: false }
    const made = createMannequinAvatar({
      THREE,
      skeleton,
      mannequin,
      sex: body.sex,
      animationOf: (id) => {
        const animation = options.animationOf(skeleton, id)
        // the prone breath of a body that is down: its keys are solved off the frame the first time it is asked for
        if (id === PRONE_CLIP && animation && pure.ground.isGroundAnimation(animation) && !pure.ground.groundKeysReady(skeleton, id) && !askedProne.value) {
          askedProne.value = true
          options.solve(
            pure.groundKeysKind,
            { measures: skeleton.measures, clip: id },
            () => ({ clip: id, keys: (options.animationOf(skeleton, id) as pure.ground.GroundAnimation).keys }),
            () => active,
            (out) => pure.ground.seedGroundKeys(skeleton, out.clip, out.keys),
            () => undefined,
          )
        }
        return animation
      },
    })
    const previous = avatar
    avatar = made
    options.slot.set(made)
    previous?.dispose()
    made.onStrikeContact((id) => hit(id))
    // the clips the body walks with, one per frame, before the bodies about are drawn: the first walk or crouch never waits for its clip
    const prepare = (): void => {
      if (avatar === made && made.prepare()) queue.unshift(prepare)
    }
    queue.unshift(prepare)
  }

  // ---- the mode --------------------------------------------------------------------------------------------------------------------------------------------------------
  const lay = (): void => {
    const player = playerPlace()
    const ahead = { x: -Math.sin(player.yaw), z: -Math.cos(player.yaw) }
    const side = { x: Math.cos(player.yaw), z: -Math.sin(player.yaw) }
    const at = (forward: number, across: number): { x: number; z: number } => ({ x: player.x + ahead.x * forward + side.x * across, z: player.z + ahead.z * forward + side.z * across })
    const facingPlayer = (spot: { x: number; z: number }): number => Math.atan2(player.x - spot.x, player.z - spot.z)
    const standing = STANDING_IDS.map(gridBody).filter((body): body is MannequinBody => body !== undefined && body.id !== bodyId).slice(0, STANDING_COUNT)
    standing.forEach((body, i) => {
      queue.push(() => {
        const spot = at(STANDING_AHEAD, (i - (standing.length - 1) / 2) * STANDING_APART)
        const other = makeOther(body, { ...spot, yaw: facingPlayer(spot) }, i * 0.7)
        others.push(other)
        queue.push(() => void walkOf(other))
      })
    })
    const pairBodies = PAIR_IDS.map(gridBody).filter((body): body is MannequinBody => body !== undefined)
    if (pairBodies.length === 2) {
      queue.push(() => {
        const centre = at(PAIR_AHEAD, 0)
        // the pair faces across the player's view, so the player sees both from the side
        const axis = Math.atan2(side.x, side.z)
        const bodies = pairBodies.map((body, i) => {
          const sign = i === 0 ? -1 : 1
          const spot = { x: centre.x + side.x * sign * 0.5, z: centre.z + side.z * sign * 0.5 }
          return makeOther(body, { ...spot, yaw: axis + (i === 0 ? 0 : Math.PI) }, 0.3 + i)
        }) as [Other, Other]
        pair = { bodies, centre: { ...centre, yaw: axis }, index: 0, staged: null, timeline: newTimeline(), at: { phase: 'done', weight: 0, local: 0 }, from: bodies.map((body) => body.place) }
      })
    }
  }
  const blockedBy = (x: number, z: number, radius: number): boolean => [...others, ...(pair?.bodies ?? [])].some((other) => Math.hypot(other.place.x - x, other.place.z - z) < radius + BODY_RADIUS)
  const keyOf = (event: KeyboardEvent): void => {
    if (!active || event.ctrlKey || event.metaKey || event.altKey) return
    const target = event.target as { tagName?: string; isContentEditable?: boolean } | null
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName ?? ''))) return
    const digit = /^Digit([1-9])$/.exec(event.code)
    if (!digit) return
    const n = Number(digit[1])
    // the room's own digits pick the tool in hand: in play they are the actions
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.repeat) return
    if (n === 9) toggleTheyAct()
    else if (ASSISTED_ACTIONS[n - 1]) act(ASSISTED_ACTIONS[n - 1]!.id)
  }
  const enter = (id?: string): void => {
    const host = options.host()
    if (active || !host) return
    THREE = host.THREE as Three
    if (id && gridBody(id)) bodyId = id
    active = true
    clock = 0
    buildAvatar()
    lay()
    const stopBlocker = host.addBlocker?.(blockedBy)
    if (stopBlocker) cleanups.push(stopBlocker)
    const target = globalThis as { addEventListener?: (type: string, listener: (event: KeyboardEvent) => void, capture: boolean) => void; removeEventListener?: (type: string, listener: (event: KeyboardEvent) => void, capture: boolean) => void }
    if (target.addEventListener && target.removeEventListener) {
      target.addEventListener('keydown', keyOf, true)
      cleanups.push(() => target.removeEventListener!('keydown', keyOf, true))
    }
    buildMarker()
  }
  const exit = (): void => {
    if (!active) return
    active = false
    endAction()
    pending = null
    queue = []
    for (const stop of cleanups.splice(0)) stop()
    for (const other of [...others, ...(pair?.bodies ?? [])]) disposeOther(other)
    others = []
    pair = null
    facing = null
    reactions.clear()
    clearMarker()
    options.slot.clear()
    avatar?.dispose()
    avatar = null
    status = ''
    settle()
  }

  // ---- the marker on the body faced: a ring at its feet and its name over its head ----------------------------------------------------------------------------------
  const buildMarker = (): void => {
    const scene = sceneOf()
    if (!scene) return
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 40), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85, depthWrite: false }))
    ring.name = 'play-facing-ring'
    ring.rotation.x = -Math.PI / 2
    ring.renderOrder = 20
    ring.visible = false
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }))
    label.name = 'play-facing-name'
    label.scale.set(1.2, 0.3, 1)
    label.renderOrder = 31
    label.visible = false
    scene.add(ring, label)
    marker = { ring, label, shownFor: null }
  }
  const clearMarker = (): void => {
    if (!marker) return
    for (const part of [marker.ring, marker.label]) {
      part.parent?.remove(part)
      if (part === marker.label) (part.material as THREE_NS.SpriteMaterial).map?.dispose()
      discardObject3D(part)
    }
    marker = null
  }
  const drawName = (words: string): void => {
    if (!marker || typeof document === 'undefined') return
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = 'rgba(20,20,20,0.75)'
    context.fillRect(0, 0, 512, 128)
    context.fillStyle = '#ffd34d'
    context.font = 'bold 44px sans-serif'
    context.textAlign = 'center'
    context.fillText(words, 256, 62)
    context.fillStyle = '#ffffff'
    context.font = '30px sans-serif'
    context.fillText(`1-${FIGHT_STRIKES.length} ${text.air} · ${FIGHT_STRIKES.length + 1}-8 · 9: ${theyAct ? text.theyAct : text.iAct}`, 256, 108)
    const material = marker.label.material as THREE_NS.SpriteMaterial
    material.map?.dispose()
    material.map = new THREE.CanvasTexture(canvas)
    material.needsUpdate = true
  }
  const showMarker = (): void => {
    if (!marker) return
    const shown = running ? null : facing
    marker.ring.visible = shown !== null
    marker.label.visible = shown !== null
    if (!shown) {
      marker.shownFor = null
      return
    }
    marker.ring.position.set(shown.place.x, 0.012, shown.place.z)
    marker.label.position.set(shown.place.x, shown.skeleton.measures.stature + 0.35, shown.place.z)
    if (marker.shownFor !== shown) {
      marker.shownFor = shown
      drawName(nameOf(shown.body))
    }
  }

  // ---- the actions -----------------------------------------------------------------------------------------------------------------------------------------------------
  /** The keys, as the status and the marker say them. */
  const hintOf = (): string => `1-${FIGHT_STRIKES.length} ${text.air} · ${FIGHT_STRIKES.length + 1}-8 ${text.ahead} · 9 ${theyAct ? text.theyAct : text.iAct}`
  const playerBody = (): [MannequinBody, pure.Skeleton] | null => (avatar ? [gridBody(bodyId) ?? options.grid[0]!, avatar.skeleton] : null)
  const begin = (action: AssistedAction, other: Other, onMe: boolean, staged: Staged): void => {
    if (!avatar) return
    const playerRole = onMe ? 1 : 0
    const otherRole = 1 - playerRole
    const feet = { x: avatar.root.position.x, z: avatar.root.position.z }
    const yaw = playerPlace().yaw + Math.PI
    const target = otherPlaceOf({ ...feet, yaw }, staged.participants[playerRole]!.placement, staged.participants[otherRole]!.placement)
    const now: Running = { action, other, theyAct: onMe, staged, playerRole, otherRole, start: { x: playerPlace().x, z: playerPlace().z }, target, yaw, timeline: newTimeline(), at: { phase: 'approach', weight: 0, local: 0 } }
    running = now
    avatar.holdYaw(yaw)
    avatar.setAction((pose) => {
      const lids = pure.samplePose(now.staged.compiled[now.playerRole]!, now.at.local, pose)
      return { weight: now.at.weight, lids }
    })
  }
  const endAction = (): void => {
    if (!running) return
    running = null
    avatar?.setAction(null)
    avatar?.holdYaw(null)
  }
  /** The body a strike of `id` reaches now: the nearest within the fist's reach plus `HIT_REACH_EXTRA` and `HIT_ANGLE` of the view; the pair's bodies count. */
  const targetOf = (id: string): Other | null => {
    if (!avatar) return null
    const bodies = [...others, ...(pair?.bodies ?? [])]
    const reach = (avatar.fight.reachOf(id) || 1) + HIT_REACH_EXTRA
    return bodies[facingIndexOf(playerPlace(), bodies.map((other) => other.place), reach, HIT_ANGLE)] ?? null
  }
  /** The staging of the strike `id` on `other`, from the cache; asked for off the frame when it is not there. */
  const stagingOfStrike = (id: string, other: Other): Staged | null => {
    const player = playerBody()
    const action = ASSISTED_ACTIONS.find((entry) => entry.id === id)
    if (!player || !action) return null
    const staging = stagingOf(action, [player, [other.body, other.skeleton]])
    if (!staging.staged) staging.ask(() => undefined)
    return staging.staged
  }
  /** A strike reached its contact: the body in reach reacts where it stands, from the cached staging (not cached yet: asked for, no reaction this time). */
  const hit = (id: string): void => {
    const other = targetOf(id)
    if (!other || other === running?.other) return
    hits++
    lastHit = nameOf(other.body)
    const staged = stagingOfStrike(id, other)
    if (!staged) return
    // the receiver's own clock puts the contact of the blow at now: it starts at the contact of the duel's strike; a body already reacting blends from the pose it has
    reactions.set(other, { staged, from: new Float64Array(other.pose), local: pure.interaction.strikePhasesOf(id, options.skill()).contact, blend: reactions.has(other) ? 0 : 1 })
  }
  /** Strikes 1 to 5: thrown at once in the air, whatever is in front; the staged action that plays (if any) settles back. */
  const strike = (id: string): boolean => {
    if (!active || !avatar || avatar.strike(id) === null) return false
    pending = null
    if (running && running.at.phase !== 'done') cancelTimeline(running.timeline, clock, running.staged.interaction.duration)
    // the staging of the body in reach is asked for now, so it is there by the contact
    const other = targetOf(id)
    if (other) stagingOfStrike(id, other)
    return true
  }
  const act = (id: string, actOptions: { readonly theyAct?: boolean } = {}): boolean => {
    if (FIGHT_STRIKES.includes(id)) return strike(id)
    const action = ASSISTED_ACTIONS.find((entry) => entry.id === id)
    const player = playerBody()
    if (!active || !action || !player || !facing) {
      status = active && !facing ? hintOf() : status
      return false
    }
    // one action at a time: a press while one plays is let go
    if (running && running.at.phase !== 'done') return false
    const onMe = actOptions.theyAct ?? theyAct
    const other = facing
    const roles: [MannequinBody, pure.Skeleton][] = onMe ? [[other.body, other.skeleton], player] : [player, [other.body, other.skeleton]]
    const staging = stagingOf(action, roles)
    if (staging.staged) {
      pending = null
      begin(action, other, onMe, staging.staged)
      return true
    }
    const at = playerPlace()
    pending = { action, other, theyAct: onMe, key: staging.key, at: { x: at.x, z: at.z } }
    staging.ask(() => {
      const waiting = pending
      if (!waiting || waiting.key !== staging.key || !active) return
      pending = null
      const now = playerPlace()
      if (Math.hypot(now.x - waiting.at.x, now.z - waiting.at.z) > CANCEL_DISTANCE) return
      const staged = stagedCache.get(staging.key)
      if (staged) begin(waiting.action, waiting.other, waiting.theyAct, staged)
    })
    return true
  }
  const toggleTheyAct = (): void => {
    theyAct = !theyAct
    if (marker?.shownFor) drawName(nameOf(marker.shownFor.body))
  }
  /** The action on its clock: the other body steps to its place, then both play; the player moving cuts it short. */
  const stepAction = (now: Running, dt: number): void => {
    const duration = now.staged.interaction.duration
    const player = playerPlace()
    if (Math.hypot(player.x - now.start.x, player.z - now.start.z) > CANCEL_DISTANCE) cancelTimeline(now.timeline, clock, duration)
    now.at = playPhaseOf(now.timeline, clock, duration)
    if (now.at.phase === 'approach') {
      if (stepOther(now.other, now.target, dt)) now.timeline.arrivedAt = clock
      return
    }
    if (now.at.phase === 'done') {
      endAction()
      waitOther(now.other, dt, player)
      return
    }
    const sampled = pure.samplePose(now.staged.compiled[now.otherRole]!, now.at.local, now.other.pose)
    const w = now.at.weight
    for (let k = 0; k < now.other.pose.length; k++) now.other.pose[k] = now.other.rest[k]! + (now.other.pose[k]! - now.other.rest[k]!) * w
    poseOther(now.other, sampled * w)
  }

  // ---- the pair that plays on its own ------------------------------------------------------------------------------------------------------------------------------------
  const pairPlaceOf = (play: PairPlay, placement: FloorPlace): FloorPlace => {
    const { centre } = play
    const x = placement.x * Math.cos(centre.yaw) + placement.z * Math.sin(centre.yaw)
    const z = -placement.x * Math.sin(centre.yaw) + placement.z * Math.cos(centre.yaw)
    // the staging's frame lays its roles along z; the centre's yaw lays that along the pair's axis (across the player's first view)
    return { x: centre.x + x, z: centre.z + z, yaw: centre.yaw + placement.yaw }
  }
  const stepPair = (play: PairPlay): void => {
    if (play.at.phase === 'done') {
      // the next entry of the script, once its staging is here (asked for until then; the bodies wait facing each other)
      const entry = PAIR_SCRIPT[play.index % PAIR_SCRIPT.length]!
      const action = ASSISTED_ACTIONS.find((candidate) => candidate.id === entry.action)!
      const staging = stagingOf(action, entry.order.map((index) => [play.bodies[index]!.body, play.bodies[index]!.skeleton] as const))
      if (!staging.staged) {
        staging.ask(() => undefined)
        for (const other of play.bodies) {
          other.pose.set(other.rest)
          poseOther(other, 0)
        }
        return
      }
      play.staged = staging.staged
      play.from = play.bodies.map((other) => other.place)
      play.timeline = newTimeline()
      play.timeline.arrivedAt = clock
      play.index++
    }
    const staged = play.staged!
    const entry = PAIR_SCRIPT[(play.index - 1) % PAIR_SCRIPT.length]!
    play.at = playPhaseOf(play.timeline, clock, staged.interaction.duration)
    if (play.at.phase === 'done') return
    // settling in, the bodies slide from where the last staging left them to where this one places them
    const settle = play.at.phase === 'in' ? play.at.weight : 1
    entry.order.forEach((index, role) => {
      const other = play.bodies[index]!
      const to = pairPlaceOf(play, staged.participants[role]!.placement)
      const from = play.from[index]!
      other.place = { x: from.x + (to.x - from.x) * settle, z: from.z + (to.z - from.z) * settle, yaw: from.yaw + yawDelta(from.yaw, to.yaw) * settle }
      const lids = pure.samplePose(staged.compiled[role]!, play.at.local, other.pose)
      for (let k = 0; k < other.pose.length; k++) other.pose[k] = other.rest[k]! + (other.pose[k]! - other.rest[k]!) * play.at.weight
      poseOther(other, lids * play.at.weight)
    })
  }

  /** The bodies taking a blow: the receiver's track on the spot (the body stays where it stands), eased in from the pose it had and out after the track ends. */
  const stepReactions = (dt: number): void => {
    for (const [other, reaction] of reactions) {
      reaction.local += dt
      const duration = reaction.staged.interaction.duration
      const over = reaction.local - duration
      if (over >= ASSISTED_BLEND_OUT) {
        reactions.delete(other)
        continue
      }
      reaction.blend = Math.min(1, reaction.blend + dt / FIGHT_BLEND_IN)
      const into = reaction.blend * reaction.blend * (3 - 2 * reaction.blend)
      const out = over <= 0 ? 1 : 1 - (over / ASSISTED_BLEND_OUT) ** 2 * (3 - (2 * over) / ASSISTED_BLEND_OUT)
      const lids = pure.samplePose(reaction.staged.compiled[1]!, Math.min(reaction.local, duration - 1e-6), other.pose)
      for (let k = 0; k < other.pose.length; k++) {
        const track = other.rest[k]! + (other.pose[k]! - other.rest[k]!) * out
        other.pose[k] = reaction.from[k]! + (track - reaction.from[k]!) * into
      }
      poseOther(other, lids * out)
    }
  }

  // ---- every frame -------------------------------------------------------------------------------------------------------------------------------------------------------
  const settle = (): void => {
    if (queue.length > 0 || !active) {
      if (!active) for (const resolve of waiters.splice(0)) resolve()
      return
    }
    const done = waiters.splice(0)
    if (done.length > 0) void options.ready().then(() => done.forEach((resolve) => resolve()))
  }
  const step = (dt: number): void => {
    if (!active) return
    clock += dt
    queue.shift()?.()
    const player = playerPlace()
    if (running) stepAction(running, dt)
    for (const other of others) if (other !== running?.other && !reactions.has(other)) waitOther(other, dt, player)
    if (pair) stepPair(pair)
    stepReactions(dt)
    facing = running ? running.other : (others[facingIndexOf(player, others.map((other) => other.place))] ?? null)
    showMarker()
    status =
      queue.length > 0
        ? text.building
        : pending
          ? `${text.preparing}: ${pending.action.name[locale]}`
          : avatar && avatar.fight.state !== 'off'
            ? `${ASSISTED_ACTIONS.find((action) => action.id === avatar!.fight.strike)?.name[locale] ?? ''}${lastHit && reactions.size > 0 ? ` — ${text.hit}: ${lastHit}` : ''} · ${hintOf()}`
            : facing && !running
              ? `${nameOf(facing.body)} — ${ASSISTED_ACTIONS.slice(FIGHT_STRIKES.length, 8).map((action, i) => `${FIGHT_STRIKES.length + 1 + i} ${action.name[locale]}`).join(' · ')} · ${hintOf()}`
              : running
                ? `${running.action.name[locale]} (${running.theyAct ? text.theyAct : text.iAct})`
                : hintOf()
    settle()
  }

  return {
    get active() {
      return active
    },
    enter,
    exit,
    setBody(id) {
      if (!gridBody(id)) return
      bodyId = id
      if (!active) return
      endAction()
      buildAvatar()
    },
    get bodyId() {
      return bodyId
    },
    act,
    toggleTheyAct,
    get theyAct() {
      return theyAct
    },
    nearest() {
      if (!facing) return null
      const player = playerPlace()
      return { id: facing.body.id, name: nameOf(facing.body), distance: Math.hypot(facing.place.x - player.x, facing.place.z - player.z) }
    },
    get others() {
      return [...others.map((other) => ({ id: other.body.id, ...other.place, pair: false })), ...(pair?.bodies ?? []).map((other) => ({ id: other.body.id, ...other.place, pair: true }))]
    },
    get fight() {
      const fight = avatar?.fight
      return { state: fight?.state ?? 'off', strike: fight?.strike ?? null, started: fight?.started ?? 0, contacts: fight?.contacts ?? 0, hits, reacting: [...reactions.keys()].map((other) => other.body.id) }
    },
    get action() {
      return running ? { id: running.action.id, other: running.other.body.id, theyAct: running.theyAct, phase: running.at.phase, local: running.at.local } : null
    },
    get avatar() {
      return avatar
    },
    strikeReach: (id) => avatar?.fight.reachOf(id) ?? 0,
    poseOf: (id) => [...others, ...(pair?.bodies ?? [])].find((other) => other.body.id === id)?.pose ?? null,
    get status() {
      return status
    },
    controls: (toggle, body) => [
      { kind: 'action', id: toggle, name: locale === 'en' ? 'Play (walk as a mannequin) / exit' : 'Jogar (andar como boneco) / sair' },
      { kind: 'choice', id: body, name: locale === 'en' ? 'Your body (play)' : 'Seu corpo (jogar)', options: options.grid.map((entry) => ({ id: entry.id, name: entry.id })), default: bodyId },
    ],
    metric: { id: 'play_status', name: locale === 'en' ? 'Play' : 'Jogar', read: () => status },
    ready: () => (!active || queue.length === 0 ? options.ready() : new Promise<void>((resolve) => waiters.push(resolve))),
    step,
  }
}
