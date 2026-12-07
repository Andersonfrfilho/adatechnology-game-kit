import type { AnimationClipSpec, AnimationEventSpec, AnimationPose } from './animation'
import { checkAnimation } from './animation'
import type { HostEvent } from './module'

/** Clips a tool can bring, one per move of its cycle. A tool brings the ones it has; a missing clip is simply not played. */
export const TOOL_CLIP = {
  DRAW: 'draw',
  SHOT: 'shot',
  MISFIRE: 'misfire',
  EMPTY: 'empty',
  CYCLE: 'cycle',
  RELOAD: 'reload',
  FEED: 'feed',
  FAULT: 'fault',
  CLEAR: 'clear',
  SAFETY_ON: 'safety_on',
  SAFETY_OFF: 'safety_off',
  /** The hammer thumbed back for a single-action shot (`cock`) or let down by hand (`uncock`). */
  COCK: 'cock',
  UNCOCK: 'uncock',
  MODE: 'mode',
  /** A throwable with the pin out, held until it is thrown. */
  COOK: 'cook',
  /** The stock folds, unfolds, slides in or out (variants `fold`, `unfold`, `collapse`, `extend`). */
  STOCK: 'stock',
  /** A light or a laser is switched (variants `on`, `off`). */
  TOGGLE: 'toggle',
} as const
export type ToolClipId = (typeof TOOL_CLIP)[keyof typeof TOOL_CLIP]

/** What a renderer does when a rule event arrives. `variant` picks `<clip>_<variant>` when the tool has it, else `<clip>`. */
export type ToolAnimationStep =
  | { readonly type: 'play'; readonly clip: ToolClipId; readonly variant?: string; readonly duration?: number; readonly repeat?: number }
  /** Move the clip that is playing to the marker (a clip event `stage` with `data.stage`) the rule just reached. */
  | { readonly type: 'sync'; readonly stage: string }
  /** The rule says the phase is over: the clip jumps to its end if it is still running. */
  | { readonly type: 'finish'; readonly clip: ToolClipId }

const stockVariant = (event: Extract<HostEvent, { type: 'stock' }>): string => {
  const isFolding = event.kind === undefined ? false : event.kind.includes('fold')
  if (event.state === 'collapsed') return isFolding ? 'fold' : 'collapse'
  return isFolding ? 'unfold' : 'extend'
}

/** The move a host event asks of the tool in hand, or null when it has no motion. */
export const toolAnimationStep = (event: HostEvent): ToolAnimationStep | null => {
  switch (event.type) {
    case 'tool':
      return { type: 'play', clip: TOOL_CLIP.DRAW, ...(event.duration === undefined ? {} : { duration: event.duration }) }
    case 'shot':
      return { type: 'play', clip: TOOL_CLIP.SHOT, repeat: Math.max(1, event.rounds ?? 1) }
    case 'misfire':
      return { type: 'play', clip: TOOL_CLIP.MISFIRE }
    case 'empty':
      return { type: 'play', clip: TOOL_CLIP.EMPTY }
    case 'mode':
      return { type: 'play', clip: TOOL_CLIP.MODE, variant: event.mode }
    case 'fault':
      return { type: 'play', clip: TOOL_CLIP.FAULT, variant: event.fault }
    case 'clear':
      if (event.phase === 'end') return { type: 'finish', clip: TOOL_CLIP.CLEAR }
      return { type: 'play', clip: TOOL_CLIP.CLEAR, variant: event.fault, ...(event.duration === undefined ? {} : { duration: event.duration }) }
    case 'safety':
      return { type: 'play', clip: event.on ? TOOL_CLIP.SAFETY_ON : TOOL_CLIP.SAFETY_OFF }
    case 'hammer':
      return { type: 'play', clip: event.cocked ? TOOL_CLIP.COCK : TOOL_CLIP.UNCOCK }
    case 'cycle':
      if (event.phase === 'end') return { type: 'finish', clip: TOOL_CLIP.CYCLE }
      return { type: 'play', clip: TOOL_CLIP.CYCLE, ...(event.duration === undefined ? {} : { duration: event.duration }) }
    case 'reload':
      if (event.phase === 'end') return { type: 'finish', clip: TOOL_CLIP.RELOAD }
      return { type: 'play', clip: TOOL_CLIP.RELOAD, ...(event.kind === undefined ? {} : { variant: event.kind }), ...(event.duration === undefined ? {} : { duration: event.duration }) }
    case 'stage':
      return { type: 'sync', stage: event.stage }
    case 'feed':
      return { type: 'play', clip: TOOL_CLIP.FEED }
    case 'cook':
      if (event.phase === 'start') return { type: 'play', clip: TOOL_CLIP.COOK, duration: event.fuse }
      return { type: 'finish', clip: TOOL_CLIP.COOK }
    case 'stock':
      return { type: 'play', clip: TOOL_CLIP.STOCK, variant: stockVariant(event), ...(event.duration === undefined ? {} : { duration: event.duration }) }
    case 'toggle':
      return { type: 'play', clip: TOOL_CLIP.TOGGLE, variant: event.on ? 'on' : 'off' }
    default:
      return null
  }
}

/** Where a renderer puts the poses: every part of the tool by id (the ids the clips move), and the whole tool. Poses are offsets from rest. */
export interface ToolRig {
  setPartPose(partId: string, pose: AnimationPose): void
  setRootPose?(pose: AnimationPose): void
}

/** Clips by id, with the variants as `<clip>_<variant>`. */
export type ToolClipSet = Readonly<Record<string, AnimationClipSpec>>

/** A renderer's tool animator: feed it the host events and the frame time. */
export interface ToolAnimator {
  handle(event: HostEvent): void
  update(dt: number): void
  /** Ids of the clips playing now. */
  readonly playing: readonly string[]
  dispose(): void
}

export const STAGE_EVENT = 'stage'

/** The clip with its times (keys and events) scaled so that it lasts `duration` seconds. */
export const scaleClip = (clip: AnimationClipSpec, duration: number): AnimationClipSpec => {
  const factor = clip.duration > 0 ? duration / clip.duration : 1
  return {
    ...clip,
    duration,
    keys: clip.keys.map((key) => ({ ...key, t: key.t * factor })),
    ...(clip.events ? { events: clip.events.map((event) => ({ ...event, t: event.t * factor })) } : {}),
  }
}

const ZERO: [number, number, number] = [0, 0, 0]
const mix = (from: readonly number[], to: readonly number[], fraction: number): [number, number, number] => [
  (from[0] ?? 0) + ((to[0] ?? 0) - (from[0] ?? 0)) * fraction,
  (from[1] ?? 0) + ((to[1] ?? 0) - (from[1] ?? 0)) * fraction,
  (from[2] ?? 0) + ((to[2] ?? 0) - (from[2] ?? 0)) * fraction,
]

/** A rotation as a unit quaternion [x, y, z, w]. */
export type ClipQuat = [number, number, number, number]

/** Euler XYZ (three.js' default order, as in `AnimationPose.rotation`) to a quaternion. */
export const quatFromEuler = (e: readonly number[]): ClipQuat => {
  const c1 = Math.cos((e[0] ?? 0) / 2), c2 = Math.cos((e[1] ?? 0) / 2), c3 = Math.cos((e[2] ?? 0) / 2)
  const s1 = Math.sin((e[0] ?? 0) / 2), s2 = Math.sin((e[1] ?? 0) / 2), s3 = Math.sin((e[2] ?? 0) / 2)
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]
}

/** A quaternion to Euler XYZ (three.js' default order). */
export const eulerFromQuat = (q: readonly number[]): [number, number, number] => {
  const [x = 0, y = 0, z = 0, w = 1] = q
  const m13 = 2 * (x * z + w * y)
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)))
  if (Math.abs(m13) < 0.9999999) return [Math.atan2(-2 * (y * z - w * x), 1 - 2 * (x * x + y * y)), ey, Math.atan2(-2 * (x * y - w * z), 1 - 2 * (y * y + z * z))]
  return [Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z)), ey, 0]
}

/** Spherical interpolation, the short way round. */
export const slerpQuat = (a: readonly number[], b: readonly number[], f: number): ClipQuat => {
  const [ax = 0, ay = 0, az = 0, aw = 1] = a
  let [bx = 0, by = 0, bz = 0, bw = 1] = b
  let cos = ax * bx + ay * by + az * bz + aw * bw
  if (cos < 0) {
    cos = -cos
    bx = -bx; by = -by; bz = -bz; bw = -bw
  }
  let ka = 1 - f
  let kb = f
  if (cos < 0.9999) {
    const angle = Math.acos(cos)
    const sin = Math.sin(angle)
    ka = Math.sin((1 - f) * angle) / sin
    kb = Math.sin(f * angle) / sin
  }
  const out: ClipQuat = [ax * ka + bx * kb, ay * ka + by * kb, az * ka + bz * kb, aw * ka + bw * kb]
  const size = Math.hypot(out[0], out[1], out[2], out[3]) || 1
  return [out[0] / size, out[1] / size, out[2] / size, out[3] / size]
}

/**
 * The turn between two keys. Euler angles cannot be mixed one by one: a door that opens past 90 degrees about y is the key (180, 82, 180)
 * degrees, and mixing those three numbers from (0, 0, 0) tips the door out of its plane on the way. So a turn about one axis (only one
 * angle changes: it may be more than a full turn, a fan or a knob) is mixed as that angle, and any other turn goes the short way round.
 */
const mixTurn = (from: readonly number[], to: readonly number[], fraction: number): { euler: [number, number, number]; quat: ClipQuat } => {
  let changed = 0
  for (let i = 0; i < 3; i++) if (Math.abs((to[i] ?? 0) - (from[i] ?? 0)) > 1e-9) changed++
  if (changed <= 1) {
    const euler = mix(from, to, fraction)
    return { euler, quat: quatFromEuler(euler) }
  }
  const quat = slerpQuat(quatFromEuler(from), quatFromEuler(to), fraction)
  return { euler: eulerFromQuat(quat), quat }
}

/** A pose sampled from a clip: `rotation` is Euler XYZ and `quaternion` the same turn; apply the quaternion on top of the rest rotation (rest × turn). */
export interface ClipSample {
  readonly position: [number, number, number]
  readonly rotation: [number, number, number]
  readonly quaternion: ClipQuat
}

const IDENTITY: ClipQuat = [0, 0, 0, 1]

/** Pose of the whole tool (`partId` undefined) or of one part at `time`, linear between keys (the turn as in `mixTurn`); a key that does not name it means rest. */
export const sampleClip = (clip: AnimationClipSpec, partId: string | undefined, time: number): ClipSample => {
  const points = clip.keys.map((key) => {
    const pose = partId === undefined ? key : key.parts?.[partId]
    return { t: key.t, position: pose?.position ?? ZERO, rotation: pose?.rotation ?? ZERO }
  })
  const first = points[0]
  if (!first || first.t > 0) points.unshift({ t: 0, position: ZERO, rotation: ZERO })
  const last = points[points.length - 1]
  if (!last) return { position: [0, 0, 0], rotation: [0, 0, 0], quaternion: [...IDENTITY] }
  if (time >= last.t) return { position: mix(last.position, last.position, 0), rotation: mix(last.rotation, last.rotation, 0), quaternion: quatFromEuler(last.rotation) }
  const index = Math.max(0, points.findIndex((point, i) => time >= point.t && time < (points[i + 1]?.t ?? Infinity)))
  const from = points[index]
  const to = points[index + 1]
  if (!from || !to) return { position: [0, 0, 0], rotation: [0, 0, 0], quaternion: [...IDENTITY] }
  const fraction = to.t > from.t ? (time - from.t) / (to.t - from.t) : 0
  const turn = mixTurn(from.rotation, to.rotation, fraction)
  return { position: mix(from.position, to.position, fraction), rotation: turn.euler, quaternion: turn.quat }
}

/** Problems with a clip set (empty when valid): each key is the clip id (or `<clip>_<variant>`), every clip passes `checkAnimation`, and a `stage` event names its stage. */
export const checkToolClips = (clips: ToolClipSet, partIds: Iterable<string>): { ok: boolean; problems: string[] } => {
  const parts = [...partIds]
  const problems: string[] = []
  for (const [key, clip] of Object.entries(clips)) {
    if (clip.id !== key) problems.push(`clip "${key}" has the id "${clip.id}"`)
    if (!(clip.duration > 0)) problems.push(`clip "${key}" has no duration`)
    problems.push(...checkAnimation(clip, parts).problems)
    for (const event of clip.events ?? []) if (event.type === STAGE_EVENT && typeof event.data?.stage !== 'string') problems.push(`clip "${key}" has a stage event without data.stage`)
  }
  return { ok: problems.length === 0, problems }
}

interface Instance {
  readonly name: string
  readonly clip: AnimationClipSpec
  time: number
  delay: number
  fired: number
  /** The clip time the last drawn frame showed (-1 before the first). */
  shown: number
  /** The last frame drew a part at a turning point instead of the clip's end: one more frame draws the end. */
  heldAtTurn: boolean
}

const TURN_EPSILON = 1e-7

/**
 * The times at which a part's motion turns back or stops (a key where one of its six numbers was moving and then moves the other way or not at
 * all): the far end of a slide's stroke, the top of a kick. `partId` undefined is the whole tool.
 */
export const turningPointsOf = (clip: AnimationClipSpec, partId: string | undefined): number[] => {
  const values = clip.keys.map((key) => {
    const pose = partId === undefined ? key : key.parts?.[partId]
    return [...(pose?.position ?? ZERO), ...(pose?.rotation ?? ZERO)]
  })
  const out: number[] = []
  for (let i = 1; i < values.length - 1; i++) {
    const before = values[i - 1]!
    const at = values[i]!
    const after = values[i + 1]!
    const turns = at.some((value, axis) => {
      const into = value - (before[axis] ?? 0)
      const onward = (after[axis] ?? 0) - value
      return Math.abs(into) > TURN_EPSILON && Math.sign(Math.abs(onward) > TURN_EPSILON ? onward : 0) !== Math.sign(into)
    })
    if (turns && out[out.length - 1] !== clip.keys[i]!.t) out.push(clip.keys[i]!.t)
  }
  return out
}

const turnsCache = new WeakMap<AnimationClipSpec, Map<string, number[]>>()
const ROOT_KEY = '\u0000root'

const cachedTurns = (clip: AnimationClipSpec, partId: string | undefined): number[] => {
  const cache = turnsCache.get(clip) ?? new Map<string, number[]>()
  turnsCache.set(clip, cache)
  const key = partId ?? ROOT_KEY
  const found = cache.get(key)
  if (found) return found
  const turns = turningPointsOf(clip, partId)
  cache.set(key, turns)
  return turns
}

/** The first turning point of the part strictly between the last frame drawn and now: a frame longer than the move would otherwise never show it. */
const skippedTurn = (clip: AnimationClipSpec, partId: string | undefined, shown: number, time: number): number | undefined =>
  cachedTurns(clip, partId).find((turn) => turn > shown + 1e-9 && turn < time - 1e-9)

export interface ToolClipPlayerOptions {
  clips: ToolClipSet
  rig: ToolRig
  /** Called for each clip event as its time passes (`eject_casing`, `drop_magazine`, `stage`...). */
  onEvent?(event: AnimationEventSpec, clip: string): void
  /** Seconds between the rounds of a `repeat` (a burst): default 0.1. */
  repeatInterval?(): number
}

/** The default player of a tool's clips: runs the steps of `toolAnimationStep` against a rig, scaled to the duration the rule gives. */
export interface ToolClipPlayer {
  apply(step: ToolAnimationStep): void
  update(dt: number): void
  readonly playing: readonly string[]
  /** The clips being played with the time each has reached and the clip itself (scaled to the duration the rule gave), for a renderer that has to follow what the clip does now (the hands working a part). */
  readonly running: ReadonlyArray<{ readonly name: string; readonly time: number; readonly clip: AnimationClipSpec }>
}

/**
 * The clip with every event that has a `lead` moved that many seconds earlier, the lead it got in `data.lead`. A led event never goes before 0
 * nor before the event written ahead of it (a fast clip keeps its order: the lead shrinks). Run after `scaleClip`: the lead is real time, the
 * clip's stretch does not touch it.
 */
export const leadClipEvents = (clip: AnimationClipSpec): AnimationClipSpec => {
  const events = clip.events ?? []
  if (!events.some((event) => (event.lead ?? 0) > 0)) return clip
  let floor = 0
  const led = events.map((event) => {
    const lead = Math.max(0, Math.min(event.t - floor, event.lead ?? 0))
    const t = event.t - lead
    floor = Math.max(floor, t)
    if (event.lead === undefined) return event
    const moved: AnimationEventSpec = { ...event, t, data: lead > 0 ? { ...event.data, lead } : { ...event.data } }
    delete moved.lead
    return moved
  })
  return { ...clip, events: led }
}

export const createToolClipPlayer = (options: ToolClipPlayerOptions): ToolClipPlayer => {
  const { clips, rig, onEvent } = options
  let instances: Instance[] = []

  const find = (clip: string, variant?: string): { name: string; clip: AnimationClipSpec } | undefined => {
    const name = variant !== undefined && clips[`${clip}_${variant}`] ? `${clip}_${variant}` : clip
    const found = clips[name]
    return found ? { name, clip: found } : undefined
  }

  // each part is drawn at the turning point the frame passed over, if any: the clock (events, the clip's end) keeps the frame's time
  const render = (instance: Instance): void => {
    const { clip } = instance
    const time = Math.min(instance.time, clip.duration)
    const from = instance.shown
    let held = false
    const at = (partId: string | undefined): number => {
      const turn = skippedTurn(clip, partId, from, time)
      if (turn === undefined) return time
      held = true
      return turn
    }
    if (clip.keys.some((key) => key.position || key.rotation)) rig.setRootPose?.(sampleClip(clip, undefined, at(undefined)))
    const touched = new Set(clip.keys.flatMap((key) => Object.keys(key.parts ?? {})))
    for (const id of touched) rig.setPartPose(id, sampleClip(clip, id, at(id)))
    instance.shown = time
    instance.heldAtTurn = held && time >= clip.duration
  }

  const fireEvents = (instance: Instance, upTo: number): void => {
    const events = instance.clip.events ?? []
    while (instance.fired < events.length && (events[instance.fired]?.t ?? Infinity) <= upTo + 1e-9) {
      const event = events[instance.fired]
      instance.fired += 1
      if (event) onEvent?.(event, instance.name)
    }
  }

  return {
    apply(step) {
      if (step.type === 'sync') {
        for (const instance of instances) {
          const marker = (instance.clip.events ?? []).find((event) => event.type === STAGE_EVENT && event.data?.stage === step.stage)
          if (marker && instance.time < marker.t) instance.time = marker.t
        }
        return
      }
      if (step.type === 'finish') {
        for (const instance of instances) {
          if (instance.name !== step.clip && !instance.name.startsWith(`${step.clip}_`)) continue
          fireEvents(instance, instance.clip.duration)
          instance.time = instance.clip.duration
        }
        return
      }
      const found = find(step.clip, step.variant)
      if (!found) return
      const clip = leadClipEvents(step.duration && step.duration > 0 ? scaleClip(found.clip, step.duration) : found.clip)
      const interval = options.repeatInterval?.() ?? 0.1
      instances = instances.filter((existing) => existing.name !== found.name || existing.delay > 0)
      for (let round = 0; round < (step.repeat ?? 1); round++) {
        instances.push({ name: found.name, clip, time: 0, delay: round * interval, fired: 0, shown: -1, heldAtTurn: false })
      }
    },
    update(dt) {
      for (const instance of instances) {
        const carried = instance.delay > 0 ? dt - instance.delay : dt
        if (instance.delay > 0) {
          instance.delay = Math.max(0, instance.delay - dt)
          if (instance.delay > 0) continue
        }
        instance.time += carried
        fireEvents(instance, instance.time)
        render(instance)
      }
      instances = instances.filter((instance) => instance.delay > 0 || instance.time < instance.clip.duration || instance.heldAtTurn)
    },
    get playing() {
      return instances.map((instance) => instance.name)
    },
    get running() {
      return instances.filter((instance) => instance.delay <= 0).map((instance) => ({ name: instance.name, time: instance.time, clip: instance.clip }))
    },
  }
}
