import { createWoundCapabilities, skeleton as pure, woundSeverityOf } from '@adatechnology/game-characters'
import type { BodyCapabilities, WoundRegion } from '@adatechnology/game-characters'
import type { ModuleControl } from '@adatechnology/game-contracts'
import { createFightVitals } from '@adatechnology/game-player'
import type { FightVitals } from '@adatechnology/game-player'

import { createHurtHand } from '../avatar/mannequin-npc'
import type { MannequinStruck } from '../mannequin/destructible'

/**
 * The wounds of the mannequins of the rooms (owner, 2026-12-27: "it must change how it runs or walks depending on where the wound is"): one tracker a body, fed by the rounds, the blows and the falls it takes, and the walk
 * of a body about that has them. The rules are the SDK's (`createWoundCapabilities`, `createWoundGait`); getting up heals nothing.
 */

/** A blow landed whole is worth this many joules of `woundSeverityOf`: one leaves nothing to see, the second in the same place does. CHOSEN. */
const BLOW_JOULES = 70
/** What a fall to the floor does to the leg it lands on, the same way. */
const FALL_JOULES = 40
/** Seconds after it lost its feet at which it is on the floor. */
const FALL_LANDS = 0.7

/** The segment a round is in by the joint that carries the part it struck. */
const SEGMENTS: readonly (readonly [RegExp, string])[] = [[/^hip/, 'thigh'], [/^knee/, 'shin'], [/^(ankle|toes)/, 'foot'], [/^(clavicle|shoulder)/, 'upperArm'], [/^(elbow|forearm)/, 'forearm'], [/^(wrist|thumb|index|middle|ring|little)/, 'hand']]
/** The places of a blow (`AvatarHit.place`) that are no region of the wounds by their own name. */
const PLACES: Readonly<Record<string, WoundRegion>> = { face: 'head', chin: 'jaw', trunk: 'stomach', armL: 'upperArmL', armR: 'upperArmR' }
const REGIONS: ReadonlySet<string> = new Set([...pure.AIM_REGIONS, 'jaw'])
const isRegion = (place: string): place is WoundRegion => REGIONS.has(place)
/** The region of a blow at `place`; one it does not know is the chest's, which changes no walk. */
const regionOfPlace = (place = 'face'): WoundRegion => PLACES[place] ?? (isRegion(place) ? place : 'chest')
/** The region of a round in `part`, `place` for the trunk's. */
export const woundRegionOf = (part: string, place: string): WoundRegion => {
  if (part === 'jaw' || part === 'neck') return part
  const segment = SEGMENTS.find(([joints]) => joints.test(part))
  if (segment) return `${segment[1]}${part.endsWith('L') ? 'L' : 'R'}` as WoundRegion
  return place.startsWith('arm') ? 'chest' : regionOfPlace(place)
}

/** What the owner sets by hand to try each wound (`woundControls`). */
const PRESETS: Readonly<Record<string, { readonly pt: string; readonly en: string; readonly wounds: readonly (readonly [WoundRegion, number])[] }>> = {
  none: { pt: 'Nenhuma (curar tudo)', en: 'None (heal all)', wounds: [] },
  leg_left: { pt: 'Perna esquerda, leve', en: 'Left leg, light', wounds: [['thighL', 0.4]] },
  leg_right: { pt: 'Perna direita, leve', en: 'Right leg, light', wounds: [['thighR', 0.4]] },
  leg_left_grave: { pt: 'Perna esquerda, grave', en: 'Left leg, grave', wounds: [['shinL', 0.9]] },
  leg_right_grave: { pt: 'Perna direita, grave', en: 'Right leg, grave', wounds: [['shinR', 0.9]] },
  both_legs_grave: { pt: 'As duas pernas, grave', en: 'Both legs, grave', wounds: [['shinL', 0.9], ['shinR', 0.9]] },
  hand_left: { pt: 'Mão esquerda, leve', en: 'Left hand, light', wounds: [['forearmL', 0.4]] },
  hand_right: { pt: 'Mão direita, leve', en: 'Right hand, light', wounds: [['forearmR', 0.4]] },
  hand_left_grave: { pt: 'Mão esquerda, grave (solta a arma)', en: 'Left hand, grave (lets the gun go)', wounds: [['forearmL', 0.9]] },
  hand_right_grave: { pt: 'Mão direita, grave (solta a arma)', en: 'Right hand, grave (lets the gun go)', wounds: [['forearmR', 0.9]] },
  arm_left: { pt: 'Braço esquerdo, leve (treme)', en: 'Left arm, light (shakes)', wounds: [['upperArmL', 0.4]] },
  arm_right: { pt: 'Braço direito, leve (treme)', en: 'Right arm, light (shakes)', wounds: [['upperArmR', 0.4]] },
  arm_left_grave: { pt: 'Braço esquerdo, grave', en: 'Left arm, grave', wounds: [['upperArmL', 0.9]] },
  arm_right_grave: { pt: 'Braço direito, grave', en: 'Right arm, grave', wounds: [['upperArmR', 0.9]] },
  both_arms_grave: { pt: 'Os dois braços, grave', en: 'Both arms, grave', wounds: [['upperArmL', 0.9], ['upperArmR', 0.9]] },
  arms_leg_grave: { pt: 'Os dois braços e uma perna, grave', en: 'Both arms and a leg, grave', wounds: [['upperArmL', 0.9], ['upperArmR', 0.9], ['shinL', 0.9]] },
  belly: { pt: 'Barriga', en: 'Belly', wounds: [['stomach', 0.8]] },
  head: { pt: 'Cabeça (cambaleia)', en: 'Head (staggers)', wounds: [['head', 0.9]] },
}

export type BodyWounds = {
  readonly capabilities: BodyCapabilities
  /** Its legs do not hold it: it stays on the floor. */
  readonly isCrawling: boolean
  /** Either leg holds it alone: with a grave wound in one it kicks nobody. */
  readonly canKick: boolean
  /** A blow landed at `place` (`AvatarHit.place`, or a region of the aim), `strength` 0 to 1 of a whole one. */
  blow(place: string | undefined, strength: number): void
  /** A round struck it, at `place` of the body. */
  shot(struck: MannequinStruck, place: string): void
  /** Sets the wounds of a preset (`woundControls`), nothing else left. */
  set(preset: string): void
  /** Once a frame; `fallen`: the body as it is drawn while it is down by a fall, null on its feet. */
  step(dt: number, fallen: pure.PosedSkeleton | null): void
  /** Heals it whole. */
  reset(): void
}

export const createBodyWounds = (skeleton: pure.Skeleton): BodyWounds => {
  const wounds = createWoundCapabilities()
  const { capabilities } = wounds
  const hips = [skeleton.index.get('hipL')! * 3 + 1, skeleton.index.get('hipR')! * 3 + 1] as const
  let falling = 0
  const blunt = (region: WoundRegion, energy: number): void => wounds.wound(region, woundSeverityOf({ region, cause: 'blunt', energy }))
  return {
    capabilities,
    get isCrawling() {
      return capabilities.walk.gait === 'crawl'
    },
    get canKick() {
      return capabilities.walk.gait === 'normal' || capabilities.walk.gait === 'limp'
    },
    blow: (place, strength) => blunt(regionOfPlace(place), BLOW_JOULES * strength),
    shot({ hit, wound, bone }, place) {
      const region = woundRegionOf(hit.part, place)
      wounds.wound(region, woundSeverityOf({ region, cause: 'bullet', energy: wound.given, bone: bone?.grade ?? null }))
    },
    set(preset) {
      wounds.reset()
      for (const [region, severity] of PRESETS[preset]?.wounds ?? []) wounds.wound(region, severity)
    },
    step(dt, fallen) {
      const before = falling
      falling = fallen ? falling + dt : 0
      // on the floor: the side underneath took the fall
      if (fallen && before < FALL_LANDS && falling >= FALL_LANDS) blunt(fallen.position[hips[0]]! < fallen.position[hips[1]]! ? 'thighL' : 'thighR', FALL_JOULES)
      wounds.step(dt)
    },
    reset: () => wounds.reset(),
  }
}

/** The vitals of a body whose full reset heals its wounds too (`FightVitals.reset`); coming round from a knockout (`wake`) heals none. */
export const vitalsWithWounds = (vitals: FightVitals, wounds: BodyWounds): FightVitals => ({
  ...vitals,
  reset() {
    vitals.reset()
    wounds.reset()
  },
})

/** A body about with its wounds: how it walks, stands and bends over them, on the pose it plays. */
export type WoundedWalker = {
  readonly wounds: BodyWounds
  /** Share of its walking speed. */
  readonly speed: number
  step(dt: number, fallen: pure.PosedSkeleton | null): void
  /** Share of the healthy stride a cycle of `clip` covers now: 1 with no wound. */
  strideOf(clip: pure.CompiledSequence): number
  /** The walk `clip` (a cycle of `stride` metres on a healthy body) at `phase` of it, the healthy walk's own; false: no wound changes it. */
  walk(clip: pure.CompiledSequence, stride: number, phase: number, pose: Float64Array): boolean
  /** Over a standing pose; never in a frame it walks: the walk would begin again in each. */
  stand(pose: Float64Array): void
  /** The trunk bent and the hand on the belly, `weight` of it. */
  lay(pose: Float64Array, rest: Float64Array, weight: number): void
}
export const createWoundedWalker = (skeleton: pure.Skeleton): WoundedWalker => {
  const wounds = createBodyWounds(skeleton)
  const gait = pure.createWoundGait(skeleton)
  const places = { L: pure.bellyPlaceOf(skeleton, 'L'), R: pure.bellyPlaceOf(skeleton, 'R') }
  const posed = pure.createPosedSkeleton(skeleton)
  let hand: ReturnType<typeof createHurtHand> | null = null
  return {
    wounds,
    get speed() {
      return gait.speed.walk
    },
    step(dt, fallen) {
      wounds.step(dt, fallen)
      gait.step(dt, wounds.capabilities)
    },
    strideOf: (clip) => (gait.isActive ? gait.strideOf(clip) : 1),
    walk(clip, stride, phase, pose) {
      if (!gait.isActive) return false
      gait.walk(clip, stride, phase, pose)
      return true
    },
    stand(pose) {
      if (gait.isActive) gait.stand(pose)
    },
    lay(pose, rest, weight) {
      if (!gait.isActive) return
      gait.layTrunk(pose, weight)
      const w = gait.hand.weight * weight
      if (w > 0.001) (hand ??= createHurtHand(skeleton, false)).reach(pose, posed, rest, places[gait.hand.side], w)
    },
  }
}

/** The vitals of a body about and its walk over its wounds, healed together. */
export const woundedBodyOf = (skeleton: pure.Skeleton): { readonly vitals: FightVitals; readonly limp: WoundedWalker } => {
  const limp = createWoundedWalker(skeleton)
  return { vitals: vitalsWithWounds(createFightVitals(), limp.wounds), limp }
}

/** A body about walking to and fro where it was, for its walk to be seen: the way it turns to and the metres it goes. */
const STROLL_METRES = 5
type Spot = { readonly x: number; readonly z: number; readonly yaw: number }
export type Stroll<Body> = {
  readonly body: Body
  /** Where it goes to now: first it turns, then it walks. */
  next(at: Spot): Spot
}
/** From `from`, `way` radians first. */
export const createStroll = <Body>(body: Body, from: Spot, way: number): Stroll<Body> => {
  const ends = [{ x: from.x + Math.sin(way) * STROLL_METRES, z: from.z + Math.cos(way) * STROLL_METRES }, { x: from.x, z: from.z }] as const
  let toward: 0 | 1 = 0
  return {
    body,
    next(at) {
      if (Math.hypot(ends[toward].x - at.x, ends[toward].z - at.z) < 0.05) toward = toward === 0 ? 1 : 0
      const end = ends[toward]
      const yaw = Math.atan2(end.x - at.x, end.z - at.z)
      const left = Math.atan2(Math.sin(yaw - at.yaw), Math.cos(yaw - at.yaw))
      return Math.abs(left) > 0.02 ? { x: at.x, z: at.z, yaw } : { ...end, yaw }
    },
  }
}

export const WOUND_PLAYER = 'wound_player'
export const WOUND_OTHER = 'wound_other'
export const WOUND_STROLL = 'wound_stroll'
const optionsOf = (isEnglish: boolean): { readonly id: string; readonly name: string }[] => Object.entries(PRESETS).map(([id, { pt, en }]) => ({ id, name: isEnglish ? en : pt }))
/** The wounds set by hand: the player's, the nearest body's, and that body walking to and fro (`isPlay`: the play mode, where the player crawls too). */
export const woundControls = (locale: string, isPlay: boolean): ModuleControl[] => {
  const isEnglish = locale === 'en'
  return [
    { kind: 'choice', id: WOUND_PLAYER, name: isEnglish ? 'Your wound' : 'Sua ferida', options: optionsOf(isEnglish).filter(({ id }) => isPlay || id !== 'both_legs_grave'), default: 'none' },
    { kind: 'choice', id: WOUND_OTHER, name: isEnglish ? 'Wound of the mannequin nearest to you' : 'Ferida do boneco mais perto', options: optionsOf(isEnglish), default: 'none' },
    ...(isPlay ? ([{ kind: 'action', id: WOUND_STROLL, name: isEnglish ? 'Nearest mannequin: walk to and fro / stop' : 'Boneco mais perto: andar de um lado ao outro / parar' }] as ModuleControl[]) : []),
  ]
}
