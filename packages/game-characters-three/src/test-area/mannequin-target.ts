import { organHarmOf, skeleton as pure } from '@adatechnology/game-characters'
import type { DestructibleImpl, EffectSink, Vec3 } from '@adatechnology/game-contracts'

import { createMannequinDestructible } from '../mannequin/destructible'
import type { MannequinStruck } from '../mannequin/destructible'
import { animationsFor, askGroundKeys, createPlayerMannequin, solveHere } from '../runtime/player-mannequin'
import type { PlayerMannequinBody } from '../runtime/player-mannequin'
import type { THREE_NS, Three } from '../three'
import type { MannequinAvatar } from './mannequin-avatar'
import { createFallSeeds, fallRiseClipIdsOf, handedFallOf, sampleDownOf } from './mannequin-fall-rise'
import type { DownState } from './mannequin-fall-rise'

/** What a round does to the body by where it strikes, as shares of what it can take: at once whatever the round (`flat`), and per joule it leaves in it; the organs and the bones it meets add theirs. */
const HARM = {
  head: { flat: 1, perJoule: 0 },
  neck: { flat: 0.7, perJoule: 1 / 600 },
  trunk: { flat: 0.1, perJoule: 1 / 1600 },
  limb: { flat: 0.08, perJoule: 1 / 3000 },
} as const
type Region = keyof typeof HARM
/** Across the trunk from its middle, metres: past this a round is in the ribs of that side. */
const RIBS_FROM = 0.075
const HEAD = /^(head|jaw|eye)/
const LEG = /^(hip|knee)([LR])$/
const FOOT = /^(ankle|toes)([LR])$/
const ARM = /^(clavicle|shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)\w*([LR])$/
/** The blood of the entry and of the exit as shares of the effect's own amount for a 9 mm, and the most a large round throws. */
const SPRAY = { effect: 'impact_flesh', entry: 0.35, exit: 0.8, radius: 0.009, most: 2.2 } as const
/** What a broken bone adds to the harm of its round, as a share of what the body can take. */
const BREAK_HARM = { chipped: 0.05, broken: 0.2, open: 0.45 } as const
const STILL = { speed: 0, running: false, crouch: false, down: false, pitch: 0 } as const

export type MannequinTarget = {
  readonly avatar: MannequinAvatar
  readonly body: DestructibleImpl
  /** It is on the floor, or on its way there or back. */
  readonly down: boolean
  /** What it can still take, 1 unhurt to 0. */
  readonly health: number
  update(dt: number): void
  /** Heals it and takes the holes off. */
  clear(): void
  dispose(): void
}

/** A mannequin that takes the rounds: it bleeds where they go in and come out, flinches by where it is hit, and goes down when it has had enough; it gets up again, whole. */
export const createMannequinTarget = (options: {
  readonly THREE: Three
  readonly id: string
  readonly name: string
  readonly body: PlayerMannequinBody
  readonly at: Vec3
  /** The way it faces (`rotation.y`; 0: +z). */
  readonly yaw?: number
  readonly effects?: EffectSink
  /** Hears of each round that strikes it. */
  readonly onStruck?: (struck: MannequinStruck) => void
}): MannequinTarget => {
  const { THREE, effects } = options
  const avatar = createPlayerMannequin({ THREE, body: options.body })
  const { skeleton, mannequin } = avatar
  avatar.root.position.set(...options.at)
  avatar.root.rotation.y = options.yaw ?? 0
  avatar.update(0, STILL)
  void mannequin.organs.ready()
  const animationOf = animationsFor(skeleton)
  let alive = true
  for (const id of fallRiseClipIdsOf(['knockout', 'sweep'], 'right')) askGroundKeys(skeleton, id, animationOf, solveHere, () => alive)
  const clips = new Map<string, { readonly animation: pure.ground.GroundAnimation; readonly compiled: pure.CompiledSequence }>()
  const sample = sampleDownOf((of, id) => {
    let clip = clips.get(id)
    if (!clip) {
      const animation = animationOf(id) as pure.ground.GroundAnimation
      clips.set(id, (clip = { animation, compiled: pure.compileSequence(of, animation) }))
    }
    return clip
  })
  const secondsOf = (id: string): number => (animationOf(id) as pure.ground.GroundAnimation).duration
  const seedOf = createFallSeeds()
  const from = pure.createPose(skeleton)
  let down: DownState | null = null
  let begun = false
  let health = 1
  /** What the organs hit so far cost it each second. */
  let losing = 0
  /** The way of the round it is bleeding from: it falls along it. */
  let bledBy: Vec3 = [0, 0, -1]
  const local = new THREE.Vector3()
  const unwound = (): void => {
    mannequin.holes.clear()
    mannequin.fractures.clear()
  }

  const regionOf = (part: string): Region => (HEAD.test(part) ? 'head' : part === 'neck' ? 'neck' : LEG.test(part) || FOOT.test(part) || ARM.test(part) ? 'limb' : 'trunk')
  /** Where the body answers to a hit on `part` (the places of `MannequinAvatar.hitBy`). */
  const placeOf = (part: string, point: Vec3): string => {
    if (HEAD.test(part)) return 'face'
    if (part === 'neck') return 'chin'
    const leg = LEG.exec(part)
    if (leg) return `thigh${leg[2]}`
    const foot = FOOT.exec(part)
    if (foot) return `foot${foot[2]}`
    const arm = ARM.exec(part)
    if (arm) return `ribs${arm[2]}`
    avatar.root.worldToLocal(local.set(...point))
    if (Math.abs(local.x) > RIBS_FROM) return local.x > 0 ? 'ribsL' : 'ribsR'
    return part === 'thoracic' ? 'chest' : 'stomach'
  }
  /** `sweep`: the leg gives way under it; `knockout`: it had enough. */
  const fall = (direction: Vec3, cause: 'knockout' | 'sweep'): boolean => {
    const yaw = avatar.root.rotation.y
    const way: [number, number] = [direction[0] * Math.cos(yaw) - direction[2] * Math.sin(yaw), direction[0] * Math.sin(yaw) + direction[2] * Math.cos(yaw)]
    if (!pure.fallReady(skeleton, cause, undefined, 'right')) return false
    const request = handedFallOf({ direction: way, cause, energy: 1 }, 'right')
    const seed = seedOf(options.id, request)
    const plan = pure.fallOf(skeleton, request, seed)
    if (!plan) return false
    down = { phase: 'fall', t: 0, plan, seed }
    begun = false
    avatar.setDown((pose, dt) => {
      const now = down
      if (!now) return null
      if (!begun) from.set(pose)
      begun = true
      now.t += dt
      if (now.phase === 'fall' && now.t * now.plan.rate >= secondsOf(now.plan.down)) Object.assign(now, { phase: 'lie', t: 0 })
      else if (now.phase === 'lie' && now.t >= now.plan.lie) {
        Object.assign(now, { phase: 'rise', t: 0 })
        // it gets up whole
        if (mannequin.fractures.count > 0) unwound()
      }
      else if (now.phase === 'rise' && now.t >= secondsOf(now.plan.up)) {
        down = null
        health = 1
        losing = 0
        avatar.setDown(null)
        return null
      }
      const at = sample(skeleton, now, pose, now.phase === 'fall' ? from : null)
      return { animation: at.animation, t: at.t, lids: now.phase === 'lie' ? 1 : now.phase === 'fall' ? Math.min(1, now.t * 4) : Math.max(0, 0.6 - now.t * 0.3) }
    })
    return true
  }
  const spray = (point: Vec3, normal: Vec3, share: number, radius: number): void => {
    effects?.play({ effect: SPRAY.effect, point, normal, scale: share * Math.min(SPRAY.most, radius / SPRAY.radius) })
  }
  const onStruck = (struck: MannequinStruck): void => {
    const { hit, direction, wound, bone, organs } = struck
    options.onStruck?.(struck)
    const back: Vec3 = [-direction[0], -direction[1], -direction[2]]
    spray(hit.point, back, SPRAY.entry, wound.entry * 2)
    if (wound.exit !== null && hit.exit) spray(hit.exit.point, back, SPRAY.exit, wound.exit)
    if (down) return
    const { flat, perJoule } = HARM[regionOf(hit.part)]
    health = Math.max(0, health - flat - perJoule * wound.given - (bone ? BREAK_HARM[bone.grade] : 0))
    if (organs.length > 0) {
      const { harm, perSecond } = organHarmOf([...new Set(organs.map(({ organ }) => organ))])
      health = Math.max(0, health - harm)
      losing += perSecond
      bledBy = direction
    }
    const legGone = bone !== null && bone.grade !== 'chipped' && (bone.bone === 'femur' || bone.bone === 'tibia')
    if (legGone && fall(direction, 'sweep')) return
    if (health === 0 && fall(direction, 'knockout')) return
    avatar.hitBy({ direction, strength: Math.min(1, wound.given / 600), place: placeOf(hit.part, hit.point) })
  }
  return {
    avatar,
    body: createMannequinDestructible(THREE, mannequin, { id: options.id, name: options.name, moves: true, onStruck }),
    get down() {
      return down !== null
    },
    get health() {
      return health
    },
    update(dt) {
      if (losing > 0 && !down) {
        health = Math.max(0, health - losing * dt)
        if (health === 0) fall(bledBy, 'knockout')
      }
      avatar.update(dt, STILL)
    },
    clear() {
      health = 1
      losing = 0
      unwound()
    },
    dispose() {
      alive = false
      ;(avatar.root as THREE_NS.Object3D).removeFromParent()
      avatar.dispose()
    },
  }
}
