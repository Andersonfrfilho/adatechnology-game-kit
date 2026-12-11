import { POSE_CLIPS, createRng, filterPoseChannels, rangeRuler, samplePoseClip } from '@adatechnology/game-characters'
import type { GaitProfile, PoseClip } from '@adatechnology/game-characters'
import { ATTACK_CLIPS } from '@adatechnology/game-characters-people'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBestBuilder, createPersonBuilder, createPlayerAvatar, createRigAnimator } from '../src'
import type { AvatarUpdate, PoseTargets, RichRig } from '../src'
import undeadTypes from '../../game-characters-undead/src/data/types.json'

/**
 * Guard `body-joint-limits` (spec 027 T0.4): every angle the rig applies, in every pose the catalogue can put it in, sampled at 60 Hz, against the cited range of that joint and axis.
 * Sources: the pose clips (presets and the people pack's attack clips, through `setPose`), the gait of every undead type, the type postures and the cut-leg bodies (the lying body has no rig left to read), the
 * person builder's walk, and the player avatar driven through every state it has (walk, run, crouch, squat, sit, lie, fall, aim, climb, push, door, fixture).
 * A (source, channel) pair fails when any frame exceeds the cited limit. Channels without a cited range are listed as "no ruler yet", never passed.
 * A ratchet: `FAILING_CEILING` is today's count and may only fall. `BODY_GUARD_TABLE=1` prints the table.
 *
 * Signs of the rig (rotation about x of a group that hangs down its -y, or rises up its +y): shoulder + is extension, - flexion; elbow - is flexion, + hyperextension; hip + is extension,
 * - flexion; knee + is flexion, - hyperextension; trunk and head + is flexion forward, - extension. Abduction of an arm is `side * rotation.z`, the side being the sign of its x.
 */
const FPS = 60
const NOISE_DEG = 0.5
/** Today's count of failing (source, channel) pairs; lower it when a fix lands, never raise it. */
const FAILING_CEILING = 33

type Limit = { readonly joint: string; readonly motion: string }
type Channel = { readonly id: string; readonly read: (rig: RichRig) => number[]; readonly positive: Limit; readonly negative: Limit }
const deg = (radians: number): number => (radians * 180) / Math.PI
const sideOf = (g: { position: { x: number } }): number => (g.position.x >= 0 ? 1 : -1)

const CHANNELS: readonly Channel[] = [
  { id: 'shoulder.x', read: (r) => r.arms.map((a) => deg(a.g.rotation.x)), positive: { joint: 'shoulder', motion: 'extension' }, negative: { joint: 'shoulder', motion: 'flexion' } },
  { id: 'shoulder.z', read: (r) => r.arms.map((a) => deg(a.g.rotation.z) * sideOf(a.g)), positive: { joint: 'shoulder', motion: 'abduction' }, negative: { joint: 'shoulder', motion: 'adduction' } },
  { id: 'elbow.x', read: (r) => r.arms.map((a) => deg(a.el.rotation.x)), positive: { joint: 'elbow', motion: 'hyperextension' }, negative: { joint: 'elbow', motion: 'flexion' } },
  { id: 'hip.x', read: (r) => r.legs.map((l) => deg(l.g.rotation.x)), positive: { joint: 'hip', motion: 'extension' }, negative: { joint: 'hip', motion: 'flexion' } },
  { id: 'knee.x', read: (r) => r.legs.map((l) => deg(l.kn.rotation.x)), positive: { joint: 'knee', motion: 'flexion' }, negative: { joint: 'knee', motion: 'hyperextension' } },
  { id: 'trunk.x', read: (r) => [deg(r.upper.rotation.x)], positive: { joint: 'thoracolumbar', motion: 'flexion' }, negative: { joint: 'thoracolumbar', motion: 'extension' } },
  { id: 'trunk.y', read: (r) => [deg(r.upper.rotation.y)], positive: { joint: 'thoracolumbar', motion: 'rotation' }, negative: { joint: 'thoracolumbar', motion: 'rotation' } },
  { id: 'trunk.z', read: (r) => [deg(r.upper.rotation.z)], positive: { joint: 'thoracolumbar', motion: 'lateralFlexion' }, negative: { joint: 'thoracolumbar', motion: 'lateralFlexion' } },
  { id: 'head.x', read: (r) => [deg(r.headG.rotation.x)], positive: { joint: 'cervical', motion: 'flexion' }, negative: { joint: 'cervical', motion: 'extension' } },
  { id: 'head.y', read: (r) => [deg(r.headG.rotation.y)], positive: { joint: 'cervical', motion: 'rotation' }, negative: { joint: 'cervical', motion: 'rotation' } },
  { id: 'head.z', read: (r) => [deg(r.headG.rotation.z)], positive: { joint: 'cervical', motion: 'lateralFlexion' }, negative: { joint: 'cervical', motion: 'lateralFlexion' } },
]
/** What a body has no joint for today (nothing to read, nothing to check) or has no cited range for: listed, never counted as passed. */
const NO_RULER_YET: readonly string[] = [
  'pelvis (fixed, does not turn apart from the trunk)',
  'scapula and clavicle (no node)',
  'shoulder internal/external rotation (no node; no cited range under one convention)',
  'forearm pronation/supination (no node)',
  'wrist (only the person builder turns its hand group; not sampled)',
  'fingers (a curl on one axis, not sampled)',
  'hip abduction/adduction and rotation (the hip turns on x only)',
  'ankle and foot (rigid with the shin)',
  'knee rotation (no node; no cited range)',
  'neck apart from the head (one pivot)',
]
const limitOf = (limit: Limit): number | undefined => rangeRuler(limit.joint, limit.motion)?.max

type Peak = { limit: number; peak: number; excess: number; time: number }
type Source = { readonly id: string; readonly peaks: Map<string, Peak>; readonly noRuler: Set<string> }
const newSource = (id: string): Source => ({ id, peaks: new Map(), noRuler: new Set() })

/** Reads the rig at `time` into the source: for each channel, the largest excess over its cited limit (or the largest fraction of it when none is exceeded). */
const observe = (source: Source, rig: RichRig, time: number): void => {
  for (const channel of CHANNELS) {
    const values = channel.read(rig)
    values.forEach((value) => {
      const limit = limitOf(value >= 0 ? channel.positive : channel.negative)
      if (limit === undefined) {
        source.noRuler.add(`${channel.id} ${value >= 0 ? '+' : '-'}`)
        return
      }
      const excess = Math.abs(value) - limit
      const kept = source.peaks.get(channel.id)
      if (!kept || excess > kept.excess) source.peaks.set(channel.id, { limit, peak: value, excess, time })
    })
  }
}

const cards = undeadTypes.map((type) => ({ name: type.name['pt-BR'], eye: Number.parseInt(type.eye.color, 16) }))
const gaits: Record<string, GaitProfile> = Object.fromEntries(undeadTypes.map((card) => [card.name['pt-BR'] ?? card.id, card.gait as unknown as GaitProfile]))
const animator = createRigAnimator({ gaits })
const bestRig = (spec: Parameters<ReturnType<typeof createBestBuilder>['build']>[0]): { root: THREE.Object3D; rig: RichRig } => {
  const root = createBestBuilder(THREE, { types: cards, random: () => 0.5 }).build(spec)
  return { root, rig: root.userData.rig as RichRig }
}
const frames = (seconds: number): number[] => Array.from({ length: Math.round(seconds * FPS) + 1 }, (_, i) => i / FPS)

const collect = (): Source[] => {
  const sources: Source[] = []

  for (const clip of [...POSE_CLIPS, ...(ATTACK_CLIPS as unknown as readonly PoseClip[])]) {
    const source = newSource(`clip/${clip.id}`)
    const { rig } = bestRig({ type: cards[0]!.name, seed: 2 })
    for (const t of frames(clip.duration)) {
      animator.setPose(rig, filterPoseChannels(samplePoseClip(clip, t), clip.channels) as PoseTargets)
      observe(source, rig, t)
    }
    sources.push(source)
  }

  for (const card of cards) {
    const walk = newSource(`gait/${card.name}`)
    const { root, rig } = bestRig({ type: card.name, seed: 2 })
    for (const t of frames(6)) {
      animator.animate0(root, t)
      observe(walk, rig, t)
    }
    sources.push(walk)
    const posture = newSource(`posture/${card.name}`)
    for (const life of [0, 1, 2]) observe(posture, bestRig({ type: card.name, seed: 2, life }).rig, life)
    sources.push(posture)
  }
  for (const [id, spec] of [['legs-cut', { cut: { legs: true } }], ['arm-and-leg-cut', { cut: { armR: true, armL: true, legs: true } }]] as const) {
    const source = newSource(`body/${id}`)
    const made = createBestBuilder(THREE, { types: cards, random: () => 0.5 }).build({ type: cards[0]!.name, seed: 2, ...spec })
    const rig = made.userData.rig as RichRig
    observe(source, rig, 0)
    sources.push(source)
  }

  for (const zombie of [false, true]) {
    for (const walk of [0, 1]) {
      const source = newSource(`person.pose/${zombie ? 'zombie' : 'living'}-${walk ? 'walk' : 'idle'}`)
      const builder = createPersonBuilder(THREE, { random: createRng(5), createCanvas: () => document.createElement('canvas') })
      const person = builder.build({ skin: 0xc49070, hair: { s: 'short', c: 0x222222 }, top: { c: 0x445566, sl: 'long' }, pants: { c: 0x333333 }, shoes: 0x111111 })
      for (const t of frames(4)) {
        builder.pose(person, zombie, walk, t)
        observe(source, person as unknown as RichRig, t)
      }
      sources.push(source)
    }
  }

  const states: ReadonlyArray<readonly [string, number, (t: number) => AvatarUpdate]> = [
    ['walk', 3, () => ({ speed: 1.4 })],
    ['run', 3, () => ({ speed: 6, running: true })],
    ['crouch', 2, () => ({ crouch: true })],
    ['crouch-walk', 3, () => ({ crouch: true, speed: 1 })],
    ['fall-back', 3, () => ({ down: true, fallForward: false })],
    ['fall-forward', 3, () => ({ down: true, fallForward: true })],
    ['squat', 2, (t) => ({ squat: Math.min(1, t) })],
    ['rise', 2, (t) => ({ rise: Math.min(0.3, t * 0.3) })],
    ['sit', 3, (t) => ({ seat: { pose: 'sit', surface: 0.45, progress: Math.min(1, t / 2), recline: 0.3 } })],
    ['lie', 4, (t) => ({ seat: { pose: 'lie', surface: 0.45, progress: Math.min(1, t / 3), recline: 0 } })],
    ['aim-up', 2, () => ({ armed: true, pitch: 1.2 })],
    ['aim-down', 2, () => ({ armed: true, pitch: -1.2 })],
    ['hold', 2, () => ({ holding: true })],
    ['climb', 3, (t) => ({ climb: { stride: t * 2, progress: Math.min(1, t / 3) } })],
    ['push-grip', 2, (t) => ({ push: { phase: 'grip', progress: Math.min(1, t) } })],
    ['push', 2, (t) => ({ push: { phase: 'push', progress: Math.min(1, t) } })],
    ['push-strain', 2, (t) => ({ push: { phase: 'strain', progress: Math.min(1, t) } })],
    ['door-reach', 2, (t) => ({ door: { phase: 'reach', progress: Math.min(1, t), height: 1.0, pull: true } })],
    ['door-low', 2, (t) => ({ door: { phase: 'reach', progress: Math.min(1, t), height: 0.3, pull: true } })],
    ['door-swing', 2, (t) => ({ door: { phase: 'swing', progress: Math.min(1, t), height: 1.0, pull: false } })],
    ['relieve-stand', 2, (t) => ({ fixture: { pose: 'relieve_stand', time: t, progress: Math.min(1, t) } })],
    ['plunge', 2, (t) => ({ fixture: { pose: 'plunge', time: t, progress: Math.min(1, t) } })],
  ]
  for (const [id, seconds, state] of states) {
    const source = newSource(`avatar/${id}`)
    const avatar = createPlayerAvatar(THREE, { cascade: false })
    for (const t of frames(seconds)) {
      avatar.update(1 / FPS, state(t))
      observe(source, avatar.rig, t)
    }
    sources.push(source)
  }
  return sources
}

describe('body-joint-limits (spec 027 T0.4)', () => {
  it(`keeps the (source, channel) pairs that go past a cited joint range at or under ${FAILING_CEILING}`, () => {
    const sources = collect()
    const pairs = sources.flatMap((source) => [...source.peaks.entries()].map(([channel, peak]) => ({ source: source.id, channel, ...peak })))
    const failing = pairs.filter((pair) => pair.excess > NOISE_DEG)
    const noRuler = new Set(sources.flatMap((source) => [...source.noRuler]))
    if (process.env.BODY_GUARD_TABLE === '1') {
      const lines = ['channel | pairs | failing | largest excess deg (source at time, peak vs limit)']
      for (const channel of CHANNELS) {
        const mine = pairs.filter((pair) => pair.channel === channel.id)
        const worst = [...mine].sort((a, b) => b.excess - a.excess)[0]
        lines.push(`${channel.id} | ${mine.length} | ${mine.filter((pair) => pair.excess > NOISE_DEG).length} | ${worst && worst.excess > NOISE_DEG ? `${worst.excess.toFixed(1)} (${worst.source} @${worst.time.toFixed(2)}s, ${worst.peak.toFixed(1)} vs ${worst.limit.toFixed(1)})` : '-'}`)
      }
      const worst3 = [...failing].sort((a, b) => b.excess - a.excess).slice(0, 3).map((pair) => `${pair.source}/${pair.channel} ${pair.peak.toFixed(0)} deg vs ${pair.limit.toFixed(0)} (+${pair.excess.toFixed(0)})`)
      lines.push(`TOTAL failing ${failing.length}/${pairs.length} over ${sources.length} sources; worst three: ${worst3.join('; ')}`)
      lines.push(`channels the rig has but no cited range for: ${[...noRuler].sort().join(', ') || 'none'}`)
      lines.push(`no ruler yet / no joint: ${NO_RULER_YET.join('; ')}`)
      process.stdout.write(`${lines.join('\n')}\n`)
    }
    expect(pairs.length).toBeGreaterThan(0)
    expect(failing.length, `lower FAILING_CEILING to ${failing.length} when this falls`).toBeLessThanOrEqual(FAILING_CEILING)
  })
})
