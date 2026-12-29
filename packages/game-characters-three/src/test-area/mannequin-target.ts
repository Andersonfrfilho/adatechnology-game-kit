import { bluntWoundOf, organHarmOf, skeleton as pure } from '@adatechnology/game-characters'
import type { DestructibleImpl, EffectSink, Vec3 } from '@adatechnology/game-contracts'

import { createMannequinDestructible } from '../mannequin/destructible'
import type { MannequinStruck } from '../mannequin/destructible'
import { animationsFor, askGroundKeys, createPlayerMannequin, solveHere } from '../runtime/player-mannequin'
import type { PlayerLook, PlayerMannequinBody } from '../runtime/player-mannequin'
import type { CrowdSolve } from '../mannequin-gpu'
import type { THREE_NS, Three } from '../three'
import type { MannequinAvatar } from '../avatar/mannequin-avatar'
import { createFallSeeds, handedFallOf, sampleDownOf } from './mannequin-fall-rise'
import type { DownState } from './mannequin-fall-rise'
import { targetFallClips } from './mannequin-range-falls'
import { createStepClips } from '../avatar/mannequin-npc'
import { SHOVE_CLIP_SAMPLES, SHOVE_CLIP_WAIT, createShoveLayer, shovePlanIdOf, shovePlanOf, stumbleSourceOf, wayInFrame } from './mannequin-shove'
import { blowByArms, handOfBlow, handsUseOf } from './mannequin-hands'
import { createBodyWounds } from './mannequin-wounds'
import type { BodyWounds } from './mannequin-wounds'
import type { FluidsBridge } from '../wounds/fluids-bridge'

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
/** How far under its shoulder joint the armpit is, metres. */
const ARMPIT_UNDER = 0.09
const HEAD = /^(head|jaw|eye)/
const LEG = /^(hip|knee)([LR])$/
const FOOT = /^(ankle|toes)([LR])$/
const ARM = /^(clavicle|shoulder|elbow|forearm|wrist|thumb|index|middle|ring|little)\w*([LR])$/
/** The blood of the entry and of the exit as shares of the effect's own amount for a 9 mm, and the most a large round throws. */
const SPRAY = { in: 'blood_shot_in', out: 'blood_shot_out', entry: 0.9, exit: 1, radius: 0.009, most: 2.2 } as const
/** A round into a body lying: what comes out goes into the floor, so more of it comes back up, by this much. */
const SPRAY_BACK = 1.8
/** An exit this near the floor, metres, with the round going down: its blood runs out over the floor all round instead of flying on. */
const NEAR_FLOOR = 0.25
/** The drops thrown over the floor there. */
const FLOOR_DROPS = 6
/**
 * What a hole bleeds: litres a second for a 9 mm's, how much more from one that met an organ, the seconds it takes to stop, how often it drips and how many bleed at once. `spurt`: litres thrown
 * out behind at once. Chosen for the look, not measured.
 */
const BLEED = { rate: 0.012, organ: 2.5, seconds: 14, every: 0.4, most: 6, spurt: 0.02 } as const
/** Hit while it gets up it gives way: back down the way it came, this many times faster, only until its pelvis is this near the floor, metres; it lies there, not back where it first fell. */
const GIVES_WAY = { rate: 2.4, low: 0.24 } as const
/** A body hit on the floor stays there at least this long, seconds. */
const STAYS_DOWN = 2.5
/** The jerks that play at once in a body lying. */
const MOST_JERKS = 4
const DOWN: Vec3 = [0, -1, 0]
/** What a broken bone adds to the harm of its round, as a share of what the body can take. */
const BREAK_HARM = { chipped: 0.05, broken: 0.2, open: 0.45 } as const
/** What of the body is met first by who comes at it, and how far its skin is ahead of the joint, metres; the trunk's and the head's are the body's own. */
const LIMB_FRONTS = [['wristL', 0.035], ['wristR', 0.035], ['elbowL', 0.045], ['elbowR', 0.045], ['kneeL', 0.065], ['kneeR', 0.065]] as const
/** The ways and the steps of a shove whose clips are solved ahead, a sample a frame: straight back, by one step to three. */
const SHOVED_AHEAD = { sector: 4, counts: [2, 1, 3] } as const
/** The bottom of a pistol's grip, about 5 by 3 cm: the radius of a round of that area, metres. */
const BUTT_FACE = 0.022
/** What a split in the skin bleeds as shares of a 9 mm's hole: the drops on the floor, and what is thrown as it opens. */
const SPLIT_BLOOD = { drips: 0.8, spray: 0.45 } as const
/** The mark is looked for from this far before the point struck, metres, to as far behind it. */
const MARK_FROM = 0.2
/** A hard and narrow thing: this many joules of it have the part hit answer all it can. */
const BLUNT_FULL = 45
/** What a blunt blow does by where it lands, per joule, as shares of what the body can take. CHOSEN: two blows of a pistol's butt on the head have it down, four or five on the trunk. */
const BLUNT = { head: 1 / 80, neck: 1 / 95, trunk: 1 / 220, limb: 1 / 400 } as const satisfies Record<Region, number>
const STILL = { speed: 0, running: false, crouch: false, down: false, pitch: 0 } as const

export type MannequinTarget = {
  readonly avatar: MannequinAvatar
  readonly body: DestructibleImpl
  /** What the rounds, the blows and the falls left in it: it walks by them, and getting up heals none. */
  readonly wounds: BodyWounds
  /** It is on the floor, or on its way there or back. */
  readonly down: boolean
  /** What it can still take, 1 unhurt to 0. */
  readonly health: number
  /** The speed its feet are moved at, m/s: whoever moves its root says so before `update`. */
  pace: number
  /** It runs instead of walking, at that speed. */
  running: boolean
  /** It goes, or stands, bent at the knees. */
  crouch: boolean
  /** A push flat on its front (a shield), newton-seconds along `direction` (world): it catches itself in steps that way, more and longer for a harder one. */
  shoved(direction: Vec3, impulse: number): void
  /** Metres from `from` along `direction` (world, level) to the first of it within `half` to either side as it is drawn now; Infinity: none of it. */
  aheadOf(from: { readonly x: number; readonly z: number }, direction: { readonly x: number; readonly z: number }, half: number): number
  /** A blunt blow (the butt of a pistol) on a region of it (`pure.AIM_REGIONS`): it answers there, is hurt by where it lands, and goes down when it has had enough. `onFace`: a head hit from ahead. `at`: the point struck (world), which is marked: a bruise, and over the skull the skin split and bleeding. */
  /** The body as it is drawn now, for a blow that goes to a region of it. */
  aimBody(): pure.AimBody
  struck(blow: { readonly direction: Vec3; readonly energy: number; readonly region: pure.AimRegion; readonly onFace: boolean; readonly at?: Vec3 }): void
  /** Resolves once its organs are read and the falls it may need are made: a round before that does not fell it. */
  readonly ready: Promise<void>
  update(dt: number): void
  /** Heals it whole and takes the holes off. */
  clear(): void
  dispose(): void
}

/** A mannequin that takes the rounds: it bleeds where they go in and come out, flinches by where it is hit, and goes down when it has had enough; it gets up again, whole. */
export const createMannequinTarget = (options: {
  readonly THREE: Three
  readonly id: string
  readonly name: string
  readonly body: PlayerMannequinBody
  /** Its colours and clothes. Absent: the plain test body. */
  readonly look?: PlayerLook
  readonly at: Vec3
  /** The way it faces (`rotation.y`; 0: +z). */
  readonly yaw?: number
  /** Whether it can go on along `way` (level, a unit) from `at`: a push stops at what is behind it. Absent: always. */
  readonly hasRoom?: (at: Vec3, way: Vec3) => boolean
  readonly effects?: EffectSink
  /** Where its blood goes: stains, drops and pools of the host's liquids. Absent: only the spray in the air. */
  readonly blood?: FluidsBridge
  /** Solves the clips of its falls off the frame (a worker). Default: on this thread, one a task. */
  readonly solve?: CrowdSolve
  /** Hears of each round that strikes it. */
  readonly onStruck?: (struck: MannequinStruck) => void
}): MannequinTarget => {
  const { THREE, effects, blood } = options
  const solve = options.solve ?? solveHere
  const avatar = createPlayerMannequin({ THREE, body: options.body, ...options.look, solve })
  const { skeleton, mannequin } = avatar
  avatar.root.position.set(...options.at)
  avatar.root.rotation.y = options.yaw ?? 0
  avatar.update(0, STILL)
  const wounds = createBodyWounds(skeleton)
  avatar.setWounds(wounds.capabilities)
  const hands = handsUseOf(wounds.capabilities)
  avatar.chooseStrike((id) => blowByArms(hands, id, (blow) => handOfBlow(avatar, blow)))
  const animationOf = animationsFor(skeleton)
  let alive = true
  const falls = targetFallClips().map((id) => new Promise<void>((settled) => askGroundKeys(skeleton, id, animationOf, solve, () => alive, settled)))
  const ready = Promise.all([mannequin.organs.ready(), ...falls]).then(() => undefined)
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
  const steps = createStepClips(skeleton), shoveLayer = createShoveLayer(skeleton)
  for (const count of SHOVED_AHEAD.counts) steps.want(shovePlanIdOf(SHOVED_AHEAD.sector, count), shovePlanOf(SHOVED_AHEAD.sector, count))
  /** Pushed: where it stood, the steps it takes from there and since when; `isStepping`: their clip is there. */
  let pushed: { readonly from: readonly [number, number]; readonly id: ReturnType<typeof shovePlanIdOf>; readonly recovery: pure.ShoveRecovery; t: number; isStepping: boolean } | null = null
  /** The root goes with the pelvis of the steps, so that the foot on the floor stays where it is. */
  const stepBack = (dt: number): void => {
    const now = pushed
    if (!now) {
      steps.work()
      return
    }
    if (down) {
      pushed = null
      avatar.setStumble(null)
      return
    }
    const { from, id, recovery } = now
    if (!now.isStepping) {
      for (let k = 0; k < SHOVE_CLIP_SAMPLES && !steps.clip(id) && steps.work(); k++);
      const clip = steps.clip(id)
      now.t += dt
      if (clip) {
        avatar.setStumble(stumbleSourceOf(skeleton, clip, recovery, shoveLayer))
        Object.assign(now, { t: 0, isStepping: true })
      } else if (now.t > SHOVE_CLIP_WAIT) pushed = null
      if (!clip) return
    }
    now.t += dt
    const gone = pure.steppingFrameAt(steps.clip(id)!.plan, now.t)
    const { rotation, position } = avatar.root
    const cos = Math.cos(rotation.y), sin = Math.sin(rotation.y)
    const x = from[0] + gone.x * cos + gone.z * sin, z = from[1] - gone.x * sin + gone.z * cos
    const far = Math.hypot(x - position.x, z - position.z)
    if (far === 0 || (options.hasRoom?.([x, position.y, z], [(x - position.x) / far, 0, (z - position.z) / far]) ?? true)) {
      position.x = x
      position.z = z
    }
    if (now.t >= recovery.end) pushed = null
  }
  const { torso, head } = skeleton.measures.sections
  const fronts: readonly (readonly [joint: number, ahead: number])[] = [
    [skeleton.index.get('thoracic')! * 3, torso.chest.front], [skeleton.index.get('pelvis')! * 3, torso.waist.front], [skeleton.index.get('head')! * 3, head.length * (1 - head.behindJoint)],
    ...LIMB_FRONTS.map(([id, ahead]) => [skeleton.index.get(id)! * 3, ahead] as const),
  ]
  /** Hit while getting up: it is on its way to the floor, and the seconds it stays there. */
  let sinking = false
  let held = 0
  const pelvis = skeleton.index.get('pelvis')! * 3 + 1
  let health = 1
  const walk = { ...STILL, speed: 0, running: false, crouch: false, pitch: 0 }
  /** What the organs hit so far cost it each second. */
  let losing = 0
  /** The way of the round it is bleeding from: it falls along it. */
  let bledBy: Vec3 = [0, 0, -1]
  const local = new THREE.Vector3()
  /** The jerks playing in the body lying. */
  let jerks: { readonly region: pure.GroundShotRegion; readonly side: number; readonly strength: number; t: number }[] = []
  /** The holes that bleed: where on the part they are, and since when. */
  let bleeders: { readonly node: THREE_NS.Object3D; readonly at: THREE_NS.Vector3; readonly rate: number; t: number }[] = []
  let sinceDrip = 0
  const bleedFrom = (part: string, point: Vec3, rate: number): void => {
    const node = mannequin.nodes.get(part)
    if (!blood || !node) return
    bleeders = [...bleeders.slice(-(BLEED.most - 1)), { node, at: node.worldToLocal(new THREE.Vector3(...point)), rate, t: 0 }]
  }
  const drip = (dt: number): void => {
    if (!blood || bleeders.length === 0) return
    sinceDrip += dt
    for (const bleeder of bleeders) bleeder.t += dt
    if (sinceDrip < BLEED.every) return
    for (const { node, at, rate, t } of bleeders) {
      node.localToWorld(local.copy(at))
      blood.bleed([local.x, local.y, local.z], rate * Math.max(0, 1 - t / BLEED.seconds), sinceDrip, DOWN)
    }
    bleeders = bleeders.filter(({ t }) => t < BLEED.seconds)
    sinceDrip = 0
  }
  const unwound = (): void => {
    mannequin.holes.clear()
    mannequin.fractures.clear()
    bleeders = []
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
    if (arm) return `arm${arm[2]}`
    avatar.root.worldToLocal(local.set(...point))
    if (Math.abs(local.x) > RIBS_FROM) {
      const side = local.x > 0 ? 'L' : 'R'
      // over the armpit it is the shoulder's: the pectoral by the arm and the shoulder blade, not the ribs
      return local.y > avatar.drawn.position[skeleton.index.get(`shoulder${side}`)! * 3 + 1]! - ARMPIT_UNDER ? `arm${side}` : `ribs${side}`
    }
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
    sinking = false
    held = 0
    begun = false
    avatar.setDown((pose, dt) => {
      const now = down
      if (!now) return null
      if (!begun) from.set(pose)
      begun = true
      if (sinking && (now.t <= 0 || avatar.drawn.position[pelvis]! < GIVES_WAY.low)) sinking = false
      if (sinking) now.t = Math.max(0, now.t - dt * GIVES_WAY.rate)
      else if (held > 0) held -= dt
      // (with no leg to stand on it does not get up)
      else if (now.phase !== 'lie' || !wounds.isCrawling || now.t + dt < now.plan.lie) now.t += dt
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
        jerks = []
        avatar.setDown(null)
        return null
      }
      const at = sample(skeleton, now, pose, now.phase === 'fall' ? from : null)
      for (const jerk of jerks) {
        jerk.t += dt
        pure.layGroundShotReaction(skeleton, pose, jerk.region, jerk.side, jerk.t, jerk.strength)
      }
      if (jerks.length > 0) jerks = jerks.filter(({ t }) => t < pure.GROUND_SHOT_SECONDS)
      return { animation: at.animation, t: at.t, lids: now.phase === 'lie' ? 1 : now.phase === 'fall' ? Math.min(1, now.t * 4) : Math.max(0, 0.6 - now.t * 0.3) }
    })
    return true
  }
  const spray = (effect: string, point: Vec3, normal: Vec3, share: number, radius: number): void => {
    effects?.play({ effect, point, normal, scale: share * Math.min(SPRAY.most, radius / SPRAY.radius) })
  }
  const groundRegionOf = (part: string): pure.GroundShotRegion => {
    if (HEAD.test(part) || part === 'neck') return 'head'
    const side = (LEG.exec(part) ?? FOOT.exec(part))?.[2]
    if (side) return side === 'L' ? 'legL' : 'legR'
    const arm = ARM.exec(part)?.[2]
    return arm ? (arm === 'L' ? 'armL' : 'armR') : 'trunk'
  }
  /** A round in the body lying: it jerks, and stays down a while longer. */
  const jerked = (now: DownState, part: string, direction: Vec3, given: number): void => {
    const yaw = avatar.root.rotation.y
    const side = -(direction[0] * Math.cos(yaw) - direction[2] * Math.sin(yaw)) < 0 ? -1 : 1
    jerks = [...jerks.slice(-(MOST_JERKS - 1)), { region: groundRegionOf(part), side, strength: Math.min(1, 0.6 + given / 1200), t: 0 }]
    if (now.phase === 'rise') {
      sinking = true
      held = STAYS_DOWN
    } else if (now.phase === 'lie') now.t = Math.min(now.t, Math.max(0, now.plan.lie - STAYS_DOWN))
  }
  /** The blood behind the body: on into what is there, or over the floor it lies on. */
  const spurt = (point: Vec3, direction: Vec3, size: number): void => {
    if (!blood) return
    if (direction[1] < 0 && point[1] - avatar.root.position.y < NEAR_FLOOR) {
      for (let i = 0; i < FLOOR_DROPS; i++) {
        const turn = (i / FLOOR_DROPS) * Math.PI * 2
        blood.wound(point, undefined, [Math.cos(turn) + direction[0], 0.35, Math.sin(turn) + direction[2]])
      }
      blood.bleed(point, BLEED.spurt * size, 1, DOWN)
      return
    }
    blood.wound(point, undefined, direction)
    blood.bleed(point, BLEED.spurt * size, 1, direction, true)
  }
  /** The mark of a blunt blow on the drawn skin. */
  const bruised = (at: Vec3, direction: Vec3, energy: number, onBone: boolean): void => {
    avatar.root.updateMatrixWorld(true)
    const hit = mannequin.shot.ray({ origin: [at[0] - direction[0] * MARK_FROM, at[1] - direction[1] * MARK_FROM, at[2] - direction[2] * MARK_FROM], direction, maxDistance: MARK_FROM * 2 })
    if (!hit) return
    const wound = bluntWoundOf({ energy, face: BUTT_FACE, onBone })
    mannequin.holes.addBlow({ anchor: hit.anchor, wound })
    if (wound.split === null) return
    spray(SPRAY.in, hit.point, hit.normal, SPLIT_BLOOD.spray, SPRAY.radius)
    bleedFrom(hit.part, hit.point, BLEED.rate * SPLIT_BLOOD.drips)
  }
  const onStruck = (struck: MannequinStruck): void => {
    const { hit, direction, wound, bone, organs } = struck
    options.onStruck?.(struck)
    const back: Vec3 = [-direction[0], -direction[1], -direction[2]]
    const lying = down !== null
    wounds.shot(struck, placeOf(hit.part, hit.point))
    spray(SPRAY.in, hit.point, back, SPRAY.entry * (lying ? SPRAY_BACK : 1), wound.entry * 2)
    const deep = organs.length > 0 ? BLEED.organ : 1
    bleedFrom(hit.part, hit.point, (BLEED.rate * deep * wound.entry * 2) / SPRAY.radius)
    if (wound.exit !== null && hit.exit) {
      const size = Math.min(SPRAY.most, wound.exit / SPRAY.radius)
      spray(SPRAY.out, hit.exit.point, back, SPRAY.exit, wound.exit)
      spurt(hit.exit.point, direction, size)
    }
    if (down) {
      jerked(down, hit.part, direction, wound.given)
      return
    }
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
    wounds,
    ready,
    body: createMannequinDestructible(THREE, mannequin, { id: options.id, name: options.name, moves: true, onStruck }),
    get down() {
      return down !== null
    },
    get health() {
      return health
    },
    get pace() {
      return walk.speed
    },
    set pace(speed) {
      walk.speed = speed
    },
    get running() {
      return walk.running
    },
    set running(on) {
      walk.running = on
    },
    get crouch() {
      return walk.crouch
    },
    set crouch(on) {
      walk.crouch = on
    },
    shoved(direction, impulse) {
      // on its way back already, it gives no more
      if (down || pushed) return
      const { rotation, position } = avatar.root
      const way = wayInFrame([direction[0], direction[2]], rotation.y)
      const outcome = pure.shoveOutcomeOf(pure.shoveEnergyOf(impulse, skeleton.measures.mass), way)
      const kept: pure.ShoveOutcome = outcome.kind === 'fall' ? { ...outcome, kind: 'stagger', steps: pure.SHOVE_RULES.maxSteps } : outcome
      const recovery = pure.shoveRecoveryOf(way, kept)
      if (!recovery) return
      const sector = pure.shoveSectorOf(way), id = shovePlanIdOf(sector, kept.steps)
      steps.want(id, shovePlanOf(sector, kept.steps))
      pushed = { from: [position.x, position.z], id, recovery, t: 0, isStepping: false }
    },
    aheadOf(from, direction, half) {
      const { rotation, position } = avatar.root
      const cos = Math.cos(rotation.y), sin = Math.sin(rotation.y), drawn = avatar.drawn.position
      let first = Infinity
      for (const [joint, ahead] of fronts) {
        const x = drawn[joint]!, z = drawn[joint + 2]!
        const dx = position.x + x * cos + z * sin - from.x, dz = position.z - x * sin + z * cos - from.z
        if (Math.abs(dx * direction.z - dz * direction.x) < half) first = Math.min(first, dx * direction.x + dz * direction.z - ahead)
      }
      return first
    },
    aimBody() {
      const { position, rotation } = avatar.root
      return { skeleton: avatar.skeleton, posed: avatar.drawn, frame: { x: position.x, y: position.y, z: position.z, yaw: rotation.y } }
    },
    struck({ direction, energy, region, onFace, at }) {
      if (down) return
      const answer = pure.punchAnswerOf(region)
      const kind: Region = region === 'neck' ? 'neck' : answer === 'head' ? 'head' : region.startsWith('upperArm') ? 'limb' : 'trunk'
      if (at) bruised(at, direction, energy, kind === 'head')
      health = Math.max(0, health - energy * BLUNT[kind])
      bledBy = direction
      const place = region === 'neck' ? 'chin' : answer === 'head' ? (onFace ? 'face' : 'jaw') : answer
      wounds.blow(place, energy / BLUNT_FULL)
      if (health === 0 && fall(direction, 'knockout')) return
      avatar.hitBy({ direction, strength: Math.min(1, energy / BLUNT_FULL), place })
    },
    update(dt) {
      if (losing > 0 && !down) {
        health = Math.max(0, health - losing * dt)
        if (health === 0) fall(bledBy, 'knockout')
      }
      wounds.step(dt, down ? avatar.drawn : null)
      if (wounds.isCrawling && !down) fall(bledBy, 'sweep')
      stepBack(dt)
      avatar.update(dt, walk)
      drip(dt)
    },
    clear() {
      health = 1
      wounds.reset()
      losing = 0
      pushed = null
      avatar.setStumble(null)
      unwound()
    },
    dispose() {
      alive = false
      ;(avatar.root as THREE_NS.Object3D).removeFromParent()
      avatar.dispose()
    },
  }
}
