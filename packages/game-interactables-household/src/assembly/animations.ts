// The clips that move the parts of an assembled object (doors, drawers, lids, knobs, rockers), from each part's `Motion`.
import type { AnimationClipSpec, AnimationKey, AnimationPose } from '@adatechnology/game-contracts'
import { poseOf } from '@adatechnology/game-interactables'
import type { Motion, ObjectSpec } from '@adatechnology/game-interactables'

import { round } from './geometry'
import type { Triple } from './geometry'

const SOUND: Readonly<Record<string, string>> = { door: 'door', drawer: 'drawer', lid: 'lid', flap: 'flap', knob: 'knob', button: 'click', rocker: 'click', breaker: 'click' }
/** Parts in a clip of their own each, at most: an object with more moves them all together only. */
const OWN_CLIPS_MAX = 8

interface PartPose {
  position: Triple
  rotation: Triple
}

interface AnimatedPart {
  source: string
  id: string
  on: boolean
  pose: PartPose
  seconds: number
  sound: string
  requires: string | undefined
  /** `PartSpec.group`: the parts that move together (a door and the window in it). */
  group: string | undefined
}

/** The motion's end pose as a quaternion [x, y, z, w] (the engine's own pose math). */
function quaternionOf(motion: Motion): { position: number[]; quaternion: [number, number, number, number] } {
  const pose = poseOf(motion, 1)
  const [x, y, z] = pose.rotation.axis
  const length = Math.hypot(x, y, z) || 1
  const s = Math.sin(pose.rotation.angle / 2)
  return { position: [...pose.position], quaternion: [(x / length) * s, (y / length) * s, (z / length) * s, Math.cos(pose.rotation.angle / 2)] }
}

/** Quaternion → Euler XYZ (the order of three's default Euler). */
function eulerOf([x, y, z, w]: [number, number, number, number]): Triple {
  const m13 = 2 * (x * z + w * y)
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)))
  const ex = Math.abs(m13) < 0.9999999 ? Math.atan2(-2 * (y * z - w * x), 1 - 2 * (x * x + y * y)) : Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z))
  const ez = Math.abs(m13) < 0.9999999 ? Math.atan2(-2 * (x * y - w * z), 1 - 2 * (y * y + z * z)) : 0
  return [round(ex), round(ey), round(ez)]
}

/** The end pose of a part turned by `ry` in the object. */
export function partMotionPose(motion: Motion, ry: number): PartPose {
  const { position: p, quaternion } = quaternionOf(motion)
  const [x, y, z, w] = quaternion
  const px = p[0] * Math.cos(ry) + p[2] * Math.sin(ry)
  const pz = -p[0] * Math.sin(ry) + p[2] * Math.cos(ry)
  const position: Triple = [round(px), round(p[1]), round(pz)]
  // a turn about one of the part's axes is that one angle: Euler XYZ of a door past 90 degrees would be (180, 82, 180), the same turn at the end but not one to mix angle by angle
  const along = [x, y, z].map((c) => Math.abs(c) > 1e-9)
  if (along.filter(Boolean).length <= 1) {
    const turn = [x, y, z].map((c) => (Math.abs(c) > 1e-9 ? 2 * Math.atan2(c, w) : 0))
    return { position, rotation: [round(turn[0]), round(turn[1]), round(turn[2])] }
  }
  return { position, rotation: eulerOf(quaternion) }
}

type StagedPart = AnimatedPart & { start: number; end: number }

/** A clip of an assembled object: every key poses the parts it moves. */
export type AssembledClip = AnimationClipSpec & { keys: Array<AnimationKey & { parts: Record<string, AnimationPose> }> }

/** A part behind another part (an inner drawer behind a door) starts when that one is half way. */
function staged(list: readonly AnimatedPart[]): StagedPart[] {
  const bySource = new Map(list.map((p) => [p.source, p]))
  const start = (p: AnimatedPart): number => {
    const before = p.requires ? bySource.get(p.requires) : undefined
    return before ? start(before) + 0.5 : 0
  }
  return list.map((p) => ({ ...p, start: start(p), end: start(p) + p.seconds }))
}

interface ClipParams {
  id: string
  list: readonly AnimatedPart[]
  closing: boolean
  sound: string
}

function clipOf({ id, list, closing, sound }: ClipParams): AssembledClip {
  const parts = staged(list)
  const duration = Math.max(...parts.map((p) => p.end))
  const times = [...new Set([0, duration, ...parts.flatMap((p) => [p.start, p.end])])].sort((a, b) => a - b)
  const keys = times.map((t) => ({
    t: round(t, 3),
    parts: Object.fromEntries(
      parts.map((p) => {
        const share = Math.max(0, Math.min(1, (t - p.start) / (p.end - p.start)))
        const f = closing ? 1 - share : share
        return [p.id, { position: p.pose.position.map((v) => round(v * f)) as Triple, rotation: p.pose.rotation.map((v) => round(v * f)) as Triple }]
      }),
    ),
  }))
  return { id, duration: round(duration, 3), keys, events: [{ t: 0, type: 'sound', data: { key: `${sound}_${closing ? 'close' : 'open'}` } }] }
}

interface AnimationsParams {
  spec: ObjectSpec
  /** The assembly's id of each part of the spec. */
  ids: ReadonlyMap<string, string>
  /** The parts the assembly drew (a part with nothing drawn has no clip). */
  present: ReadonlySet<string>
}

/** Open/close every door together, on/off every knob together, and each part on its own when there are few. */
export function buildAnimations({ spec, ids, present }: AnimationsParams): AssembledClip[] {
  const movers = (spec.parts ?? []).filter((p) => p.motion.kind !== 'scale' && p.motion.kind !== 'spin' && present.has(p.id))
  if (movers.length === 0) return []
  const info: AnimatedPart[] = movers.map((p) => {
    const kind = p.motion.kind
    const on = kind === 'knob' || kind === 'rocker'
    const piece = p.destruction?.piece ?? (kind === 'slide' ? 'drawer' : 'door')
    return {
      source: p.id,
      id: ids.get(p.id) ?? p.id,
      on,
      pose: partMotionPose(p.motion, p.ry ?? 0),
      seconds: on ? 0.4 : kind === 'slide' ? 0.8 : 1.1,
      sound: SOUND[piece] ?? 'door',
      requires: p.requires,
      group: p.group,
    }
  })
  const clips: AssembledClip[] = []
  const doors = info.filter((p) => !p.on)
  const knobs = info.filter((p) => p.on)
  if (doors.length) clips.push(clipOf({ id: 'open_all', list: doors, closing: false, sound: 'door' }), clipOf({ id: 'close_all', list: doors, closing: true, sound: 'door' }))
  if (knobs.length) clips.push(clipOf({ id: 'on_all', list: knobs, closing: false, sound: 'switch' }), clipOf({ id: 'off_all', list: knobs, closing: true, sound: 'switch' }))
  if (info.length > OWN_CLIPS_MAX) return clips
  // a part of a group moves with the rest of it (the engine moves them together, `PartSpec.group`): one clip for the group, named by its first part
  for (const p of info) {
    const together = p.group ? info.filter((q) => q.group === p.group) : [p]
    if (together[0] !== p) continue
    clips.push(
      clipOf({ id: `${p.on ? 'on' : 'open'}_${p.id}`, list: together, closing: false, sound: p.sound }),
      clipOf({ id: `${p.on ? 'off' : 'close'}_${p.id}`, list: together, closing: true, sound: p.sound }),
    )
  }
  return clips
}
