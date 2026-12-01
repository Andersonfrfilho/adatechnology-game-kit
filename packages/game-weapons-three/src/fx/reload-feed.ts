import type * as THREE_NS from 'three'
import type { AnimationClipSpec, HandPose } from '@adatechnology/game-contracts'
import data from '../data/reload-feed.json'
import type { WeaponModel } from '../models'
import { handFrame } from './hand-hold'

type Three = typeof THREE_NS

/** What the hand brings back from the body: a copy of the weapon's own magazine, a round, a speed loader (a ring of rounds), a belt box, a rocket, a fuel canister, an arrow (or a crossbow's bolt). */
export type FeedItem = 'magazine' | 'round' | 'loader' | 'box' | 'rocket' | 'canister' | 'arrow'

/** Where a reload takes what it loads from (`data/reload-feed.json`): the body's place, the hand that goes there, what it brings, and where it brings it. */
export interface FeedSource {
  readonly slot: string
  readonly hand: 'L' | 'R'
  readonly item: FeedItem
  readonly receiver: { readonly anchor: string; readonly part: string | null }
}

/** The event of a clip that says where the hand is in its trip to the body: it leaves for the place (`fetch`), closes on the item (`grab`), puts it in (`seat`) and is back on the gun (`done`). */
export const FEED_EVENT = 'feed'
export type FeedStep = 'fetch' | 'grab' | 'seat' | 'done'
export type FeedTimes = Readonly<Record<FeedStep, number>>

const FAMILIES = data.families as Readonly<Record<string, FeedSource>>
const OVERRIDES = data.weapons as Readonly<Record<string, Partial<FeedSource>>>

/** The source the weapon is reloaded from, or null for one that is not reloaded from the body (a melee weapon, a rotary gun with no reload clip). */
export const feedSourceOf = (model: WeaponModel, weaponId: string): FeedSource | null => {
  const family = FAMILIES[model.parts.family]
  if (!family) return null
  return { ...family, ...(OVERRIDES[weaponId] ?? {}) }
}

/** The times (clip seconds) of the trip of the hand, or null for a clip that makes none. */
export const feedTimesOf = (clip: AnimationClipSpec): FeedTimes | null => {
  const found: Partial<Record<FeedStep, number>> = {}
  for (const event of clip.events ?? []) {
    const step = event.type === FEED_EVENT ? (event.data?.['step'] as FeedStep | undefined) : undefined
    if (step) found[step] = event.t
  }
  const { fetch, grab, seat, done } = found
  return fetch === undefined || grab === undefined || seat === undefined || done === undefined ? null : { fetch, grab, seat, done }
}

/** How the hand goes (fractions): it reaches the receiver this far into the time before it leaves, and stays on the item this share of the trip back. */
export const FEED_PATH = {
  approach: 0.6,
  dwell: 0.25,
  /** The palm closes on what the pouch holds from above and a little off the cloth (m in the body's frame: up, out from the body). */
  above: 0.03,
  out: 0.02,
} as const

/** The hand on what a place of the body holds (`bodySlot`: the top of it, the body's turn): fingers down into the pouch, the back of the hand out. */
export const pouchPose = (THREE: Three, slot: HandPose): HandPose => {
  const turn = new THREE.Quaternion(...slot.quaternion)
  const at = new THREE.Vector3(0, FEED_PATH.above, FEED_PATH.out).applyQuaternion(turn)
  const q = turn.multiply(handFrame(THREE, new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1)))
  return { position: [slot.position[0] + at.x, slot.position[1] + at.y, slot.position[2] + at.z], quaternion: [q.x, q.y, q.z, q.w] }
}

const smooth = (x: number): number => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}

const mix = (THREE: Three, a: HandPose, b: HandPose, k: number): HandPose => {
  const q = new THREE.Quaternion(...a.quaternion).slerp(new THREE.Quaternion(...b.quaternion), k)
  return {
    position: [a.position[0] + (b.position[0] - a.position[0]) * k, a.position[1] + (b.position[1] - a.position[1]) * k, a.position[2] + (b.position[2] - a.position[2]) * k],
    quaternion: [q.x, q.y, q.z, q.w],
  }
}

export type FeedPhase = 'approach' | 'fetch' | 'withdraw' | 'bring' | 'seat'

export interface FeedPoses {
  /** Where the hand rests on the gun. */
  readonly base: HandPose
  /** Where the hand takes the item to: the receiver as it is now. */
  readonly receiver: HandPose
  /** The same, where it will be when the item is seated (a magazine that rises into the well). */
  readonly arrival: HandPose
  /** The hand on the item in its place of the body. */
  readonly pouch: HandPose
}

/** Where the hand is `time` seconds into a clip with the trip `times`: to the receiver, to the body's place, back with the item (`carry` 0..1 on the way, null while it holds nothing) and onto the gun. */
export function feedPoseOf(THREE: Three, times: FeedTimes, time: number, poses: FeedPoses): { pose: HandPose; phase: FeedPhase | null; carry: number | null } {
  const { base, receiver, arrival, pouch } = poses
  if (time >= times.done) return { pose: base, phase: null, carry: null }
  if (time < times.fetch) return { pose: mix(THREE, base, receiver, smooth(time / (times.fetch * FEED_PATH.approach))), phase: 'approach', carry: null }
  if (time < times.grab) return { pose: mix(THREE, receiver, pouch, smooth((time - times.fetch) / (times.grab - times.fetch))), phase: 'fetch', carry: null }
  if (time < times.seat) {
    const along = (time - times.grab) / (times.seat - times.grab)
    const carry = smooth((along - FEED_PATH.dwell) / (1 - FEED_PATH.dwell))
    return { pose: mix(THREE, pouch, arrival, carry), phase: carry > 0 ? 'bring' : 'withdraw', carry }
  }
  return { pose: mix(THREE, receiver, base, smooth((time - times.seat) / (times.done - times.seat))), phase: 'seat', carry: null }
}
