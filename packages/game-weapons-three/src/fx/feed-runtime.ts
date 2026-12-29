import type * as THREE_NS from 'three'
import type { AnimationClipSpec, HandPose } from '@adatechnology/game-contracts'
import { sampleClip } from '@adatechnology/game-contracts'
import { discardObject3D } from '@adatechnology/game-shapes-three'
import { buildRound } from '../models/cartridge'
import type { FeedHand, Hold } from './hand-hold'
import { poseOf } from './hand-hold'
import { FEED_PATH, feedPoseOf, feedTimesOf, pouchPose } from './reload-feed'
import type { FeedItem, FeedTimes } from './reload-feed'
import type { Session } from './session'

type Three = typeof THREE_NS

/** How far the item sits in the palm, toward the palm side of the hand (m). */
const IN_PALM = 0.02
/** The name of the item in the hand while the hand brings it from the body to the gun. */
export const CARRIED_NAME = 'reload-carried'
/** Rounds of a loader for a model with no chambers drawn. */
const LOADER_ROUNDS = 6
const LOADER_RADIUS = 0.011
const BOX_SIZE = [0.14, 0.08, 0.1] as const
const CANISTER = { radius: 0.045, length: 0.2 } as const

export interface FeedStepInput {
  readonly session: Session
  readonly hold: Hold
  readonly running: ReadonlyArray<{ readonly name: string; readonly time: number; readonly clip: AnimationClipSpec }>
  readonly bodySlot: ((slot: string) => HandPose | null) | undefined
  /** The three.js layer the weapon is drawn on now. */
  readonly layer: number
}

/** The trip a hand makes to the body for the next magazine or round, and the item it brings back (`data/reload-feed.json`): the hand's place now and the copy in it. */
export interface FeedRuntime {
  step(input: FeedStepInput): FeedHand | null
  clear(): void
}

const timesCache = new WeakMap<AnimationClipSpec, FeedTimes | null>()
const timesOf = (clip: AnimationClipSpec): FeedTimes | null => {
  if (!timesCache.has(clip)) timesCache.set(clip, feedTimesOf(clip))
  return timesCache.get(clip) ?? null
}

export function createFeedRuntime(THREE: Three, hand: THREE_NS.Object3D): FeedRuntime {
  let carried: { readonly object: THREE_NS.Object3D; readonly owned: boolean } | null = null
  const matrix = new THREE.Matrix4()
  const world = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const quaternion = new THREE.Quaternion()
  const partQuaternion = new THREE.Quaternion()
  const scale = new THREE.Vector3()

  const clear = (): void => {
    if (!carried) return
    carried.object.removeFromParent()
    if (carried.owned) discardObject3D(carried.object)
    carried = null
  }

  const ringOf = (session: Session): THREE_NS.Object3D => {
    const group = new THREE.Group()
    const dims = session.cartridge?.dims
    const shape = session.cartridge?.shape
    const count = session.model.parts.chambers?.length ?? LOADER_ROUNDS
    for (let index = 0; index < count; index++) {
      const angle = (index / count) * Math.PI * 2
      const round = dims && shape ? buildRound(session.kit, dims, shape).group : new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.04), session.kit.M.brass)
      round.position.set(Math.cos(angle) * LOADER_RADIUS, 0, Math.sin(angle) * LOADER_RADIUS)
      group.add(round)
    }
    return group
  }

  const itemOf = (session: Session, item: FeedItem): { object: THREE_NS.Object3D; owned: boolean } => {
    const { parts } = session.model
    const { kit } = session
    if (item === 'magazine' && parts.mag) return { object: parts.mag.clone(true), owned: false }
    if (item === 'rocket' && parts.round) return { object: parts.round.clone(true), owned: false }
    if (item === 'rocket' && parts.makeRound) return { object: parts.makeRound(), owned: true }
    if (item === 'arrow' && parts.arrow) return { object: parts.arrow.clone(true), owned: false }
    if (item === 'loader') return { object: ringOf(session), owned: true }
    if (item === 'round' && session.cartridge) return { object: buildRound(kit, session.cartridge.dims, session.cartridge.shape).group, owned: true }
    if (item === 'box') return { object: new THREE.Mesh(new THREE.BoxGeometry(...BOX_SIZE), kit.M.olive), owned: true }
    if (item === 'canister') return { object: new THREE.Mesh(new THREE.CylinderGeometry(CANISTER.radius, CANISTER.radius, CANISTER.length, 12), kit.M.olive), owned: true }
    return { object: new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.04), kit.M.brass), owned: true }
  }

  /** The copy of the item at `at`: a magazine keeps its place against the hand it will be seated by, anything else rides the palm. */
  const placeCarried = (input: FeedStepInput, item: FeedItem, handPose: HandPose, magazine: { start: THREE_NS.Matrix4; arrival: HandPose; turn: number; upright: THREE_NS.Quaternion } | null): void => {
    if (!carried) return
    const handPosition = new THREE.Vector3(...handPose.position)
    const handQuaternion = new THREE.Quaternion(...handPose.quaternion)
    if (item === 'magazine' && magazine) {
      magazine.start.decompose(position, quaternion, scale)
      partQuaternion.copy(quaternion)
      position.add(handPosition.sub(new THREE.Vector3(...magazine.arrival.position)))
      quaternion.copy(magazine.upright).slerp(partQuaternion, magazine.turn)
    } else {
      position.copy(handPosition).addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(handQuaternion), IN_PALM)
      quaternion.copy(handQuaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2))
      scale.set(1, 1, 1)
    }
    world.compose(position, quaternion, scale)
    hand.updateWorldMatrix(true, false)
    matrix.copy(hand.matrixWorld).invert().multiply(world).decompose(carried.object.position, carried.object.quaternion, carried.object.scale)
    carried.object.visible = true
    carried.object.traverse((node) => node.layers.set(input.layer))
  }

  return {
    clear,
    step(input) {
      const { session, hold, running, bodySlot } = input
      const source = hold.feed?.source
      const found = running.map((entry) => ({ entry, times: timesOf(entry.clip) })).find((candidate) => candidate.times !== null)
      const slot = source && bodySlot ? bodySlot(source.slot) : null
      const baseAnchor = source ? (source.hand === 'L' ? hold.left : hold.right) : null
      // a round already in the hand makes no trip to the body: it needs no place on it
      if (!source || !found || !found.times || (!slot && !found.times.held)) {
        clear()
        return null
      }
      const { time, clip } = found.entry
      // a loader is brought for the whole cylinder; one more round (`feed`) is one round
      const item: FeedItem = source.item === 'loader' && clip.id === 'feed' ? 'round' : source.item
      const times = found.times
      const rootQuaternion = session.model.root.getWorldQuaternion(new THREE.Quaternion())
      // a hand the gun gives no hold (a flamethrower's, a disposable tube's) starts from the place it takes the item to, or from the body's own
      const own = hold.feed?.receiver ? poseOf(hold.feed.receiver, rootQuaternion) : null
      const base = baseAnchor ? poseOf(baseAnchor, rootQuaternion) : (own ?? (slot ? pouchPose(THREE, slot) : null))
      if (!base) {
        clear()
        return null
      }
      const receiver = own ?? base
      const pouch = slot ? pouchPose(THREE, slot) : receiver
      // the part the item is put in moves (a magazine rises into its well): the hand arrives where that will be
      const partId = source.receiver.part
      const part = partId ? ((session.model.parts as unknown as Record<string, THREE_NS.Object3D | undefined>)[partId] ?? null) : null
      let arrival = receiver
      let start: THREE_NS.Matrix4 | null = null
      if (part?.parent) {
        const now = sampleClip(clip, partId ?? undefined, time).position
        const then = sampleClip(clip, partId ?? undefined, times.seat + 1e-4).position
        const shifted = part.parent.localToWorld(new THREE.Vector3(part.position.x + then[0] - now[0], part.position.y + then[1] - now[1], part.position.z + then[2] - now[2]))
        const delta = shifted.sub(part.parent.localToWorld(part.position.clone()))
        arrival = { position: [receiver.position[0] + delta.x, receiver.position[1] + delta.y, receiver.position[2] + delta.z], quaternion: receiver.quaternion }
        part.updateWorldMatrix(true, false)
        start = part.matrixWorld.clone()
        start.setPosition(new THREE.Vector3().setFromMatrixPosition(start).add(delta))
      }
      const result = feedPoseOf(THREE, times, time, { base, receiver, arrival, pouch })
      if (result.phase === 'withdraw' || result.phase === 'bring') {
        if (!carried) {
          carried = itemOf(session, item)
          carried.object.name = CARRIED_NAME
          hand.add(carried.object)
        }
        const upright = new THREE.Quaternion(...(slot ?? pouch).quaternion)
        placeCarried(input, item, result.pose, start ? { start, arrival, turn: result.carry ?? 0, upright } : null)
      } else clear()
      if (!result.phase) return null
      // the hand reaches the place by `approach` of the time before it leaves, and works it for the rest
      const worked = times.fetch > 0 ? Math.min(1, Math.max(0, (time - times.fetch * FEED_PATH.approach) / (times.fetch * (1 - FEED_PATH.approach)))) : 1
      return { hand: source.hand, pose: result.pose, receiver: source.receiver.anchor, worked, seated: result.phase === 'seat' }
    },
  }
}
