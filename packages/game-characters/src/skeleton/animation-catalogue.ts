import attackClips from './clips/attack-clips.json'
import strikeTiming from './clips/strike-timing.json'
import { DEMO_SEQUENCES, jointSweeps, mirrorSequence } from './demo-sequences'
import type { DemoSequence, SequenceKey } from './demo-sequences'
import type { Side } from './joints'
import type { Skeleton } from './skeleton'

type Names = Readonly<Record<'en' | 'pt-BR', string>>

/**
 * The groups the catalogue sorts the body's animations into. Only the ones with animations show in a selector; the others are declared for the ports that come next
 * (hand uses, liquids, gestures, postures, interactions: `bugs-prints/.../animacoes/inventario.md`, PRs 2 to 5).
 */
export type AnimationCategory = 'demo' | 'strikes' | 'melee' | 'tools' | 'firearms' | 'hand_uses' | 'liquids' | 'gestures' | 'locomotion' | 'postures' | 'ground' | 'interactions'

export const ANIMATION_CATEGORIES: Readonly<Record<AnimationCategory, Names>> = {
  demo: { en: 'Joint demonstrations', 'pt-BR': 'Demonstrações das juntas' },
  strikes: { en: 'Unarmed strikes', 'pt-BR': 'Golpes desarmados' },
  melee: { en: 'Melee weapons', 'pt-BR': 'Armas brancas' },
  tools: { en: 'Tools', 'pt-BR': 'Ferramentas' },
  firearms: { en: 'Firearms', 'pt-BR': 'Armas de fogo' },
  hand_uses: { en: 'Hand uses', 'pt-BR': 'Usos da mão' },
  liquids: { en: 'Liquids', 'pt-BR': 'Líquidos' },
  gestures: { en: 'Gestures', 'pt-BR': 'Gestos' },
  locomotion: { en: 'Locomotion', 'pt-BR': 'Locomoção' },
  postures: { en: 'Postures', 'pt-BR': 'Posturas' },
  ground: { en: 'Ground', 'pt-BR': 'Chão' },
  interactions: { en: 'Interactions', 'pt-BR': 'Interações' },
}

/** What a clip says happens at a time (`impact`: the blow lands now; `phase`: a caption), as the source clip wrote it. */
export type AnimationEvent = { readonly t: number; readonly type: string; readonly data?: Readonly<Record<string, unknown>> }

/**
 * One animation of the body, in the pure skeleton's own format (the keys of `DemoSequence`: degrees by `joint.axis`, the pelvis height as a share of the hip height):
 * the single source the mannequin plays. `captions` translates the key labels; `source` says where the data came from.
 */
export type BodyAnimation = DemoSequence & {
  readonly category: AnimationCategory
  readonly loop: boolean
  readonly captions?: Readonly<Record<string, Names>>
  readonly events: readonly AnimationEvent[]
  readonly source: string
  /** What stands on the floor: the sole (the default, `poseSkeleton` stands the body on its feet) or the whole body (`ground.groundBody`: a body that kneels, sits or lies). */
  readonly floor?: 'sole' | 'body'
}

type PortedClip = {
  readonly id: string
  readonly duration: number
  readonly loop: boolean
  readonly keys: readonly SequenceKey[]
  readonly events: readonly AnimationEvent[]
  /** A strike in phases: how much further the fist goes on the way back (impact to guard) than in the throw, on the reference body (the generator measures it). */
  readonly backOverThrow?: number
}
type PortedFile = { readonly source: string; readonly captions: Readonly<Record<string, Names>>; readonly clips: readonly PortedClip[] }

/** The category and the names of each ported attack clip (the source file names none). */
const ATTACK_CLIPS: Readonly<Record<string, { readonly category: AnimationCategory; readonly name: Names }>> = {
  punch_right: { category: 'strikes', name: { en: 'Straight punch (right cross)', 'pt-BR': 'Soco direto (direto de direita)' } },
  jab: { category: 'strikes', name: { en: 'Jab (lead hand)', 'pt-BR': 'Jab (mão da frente)' } },
  hook: { category: 'strikes', name: { en: 'Hook (lead hand)', 'pt-BR': 'Gancho (mão da frente)' } },
  uppercut: { category: 'strikes', name: { en: 'Uppercut (rear hand)', 'pt-BR': 'Uppercut (mão de trás)' } },
  fight_guard: { category: 'strikes', name: { en: 'Fighting guard', 'pt-BR': 'Guarda de luta' } },
  front_kick: { category: 'strikes', name: { en: 'Front kick', 'pt-BR': 'Chute frontal' } },
  shove_two_hands: { category: 'strikes', name: { en: 'Two-handed shove', 'pt-BR': 'Empurrão com as duas mãos' } },
  knife_slash: { category: 'melee', name: { en: 'Knife slash (body)', 'pt-BR': 'Corte de faca (corpo)' } },
  knife_stab: { category: 'melee', name: { en: 'Knife stab (body)', 'pt-BR': 'Estocada de faca (corpo)' } },
  bat_swing: { category: 'melee', name: { en: 'Bat swing (body)', 'pt-BR': 'Tacada (corpo)' } },
  shovel_swing: { category: 'melee', name: { en: 'Shovel swing (body)', 'pt-BR': 'Golpe de pá (corpo)' } },
  shovel_dig: { category: 'tools', name: { en: 'Digging with a shovel (body)', 'pt-BR': 'Cavar com a pá (corpo)' } },
  recoil_rifle: { category: 'firearms', name: { en: 'Rifle recoil', 'pt-BR': 'Recuo do fuzil' } },
  recoil_pistol: { category: 'firearms', name: { en: 'Pistol recoil', 'pt-BR': 'Recuo da pistola' } },
}

const ported = attackClips as unknown as PortedFile

/** How practised the body that strikes is: the lengths of the phases of a punch come from boxers with at least three years of boxing or without (`clips/strike-timing.json`). */
export type SkillLevel = 'untrained' | 'trained'
export const SKILL_LEVELS: readonly SkillLevel[] = strikeTiming.levels as SkillLevel[]
export const DEFAULT_SKILL: SkillLevel = strikeTiming.defaultLevel as SkillLevel
export const SKILL_NAMES: Readonly<Record<SkillLevel, Names>> = strikeTiming.levelsNames as Record<SkillLevel, Names>

type PhaseTime = { readonly ms: number; readonly sd: number | null }
/** The phases of a strike, in the order its keys carry them as labels (clips/attack-clips.json). */
export type StrikePhase = 'setup' | 'drive' | 'throw' | 'contact' | 'retraction'
type StrikeTiming = { readonly stance: string; readonly phases: Readonly<Record<SkillLevel, Readonly<Partial<Record<StrikePhase, PhaseTime>>>>> }
const STRIKES = strikeTiming.strikes as unknown as Readonly<Record<string, StrikeTiming>>
/** The strikes that play as a sequence from a stance (every one of `clips/strike-timing.json`); a combo is a list of them. */
export const STRIKE_IDS: readonly string[] = Object.keys(STRIKES)

const clipById = new Map(ported.clips.map((clip) => [clip.id, clip]))
const sameAngles = (a: SequenceKey, b: SequenceKey): boolean => {
  const ka = Object.keys(a.angles)
  return ka.length === Object.keys(b.angles).length && ka.every((name) => a.angles[name] === b.angles[name]) && (a.rootOfLeg ?? 0) === (b.rootOfLeg ?? 0)
}

/**
 * A strike or a combo as a sequence, in the clips' own data and at the real speed of the skill level: the stance's idle loop (the guard breathing, bouncing), then each strike in
 * its phases (`setup`, `drive`, `throw`, `contact`, `retraction`, the labels of its keys, each lasting the level's measured or declared length), then back to the idle, whose
 * first pose is the guard the strikes start and end on, so the whole loops without a jump. Between two strikes of a combo the first one's retraction stops at its way-back pose
 * and the next one's set-up starts from there (the guard idle only at the ends); the hand that does not strike stays in the guard throughout. A clip that does not start (end)
 * on the guard gets the set-up (retraction) length to blend from (to) it. Built once, when the catalogue is made: playing it is `samplePose`, which allocates nothing.
 */
export const composeStrikes = (ids: readonly string[], skill: SkillLevel = DEFAULT_SKILL): BodyAnimation => {
  if (ids.length === 0) throw new Error('composeStrikes: no strike')
  const timings = ids.map((id) => {
    const timing = STRIKES[id]
    const clip = clipById.get(id)
    if (!timing || !clip) throw new Error(`composeStrikes: ${id} is not a strike with timing`)
    return { id, timing, clip }
  })
  const stance = timings[0]!.timing.stance
  if (timings.some((entry) => entry.timing.stance !== stance)) throw new Error(`composeStrikes: ${ids.join(', ')} do not share a stance`)
  const idle = clipById.get(stance)
  if (!idle) throw new Error(`composeStrikes: no idle clip ${stance}`)
  const guard = idle.keys[0]!
  const keys: SequenceKey[] = idle.keys.map((key) => ({ ...key }))
  const events: AnimationEvent[] = []
  let t = idle.duration
  const push = (key: SequenceKey, dt: number): void => {
    t += dt
    keys.push({ ...key, t })
  }
  timings.forEach(({ timing, clip }, n) => {
    const phases = timing.phases[skill]
    const phased = clip.keys[0]!.label === 'setup'
    // the way back is never faster than the blow: it lasts the measured retraction, or, where the fist goes further back than it went in the throw (it rides the hips and the
    // trunk out through the drive, so the throw alone covers less of the way the retraction covers whole), as long as that way takes at the throw's pace
    const backAtThrowPace = (phases.throw?.ms ?? 0) * (clip.backOverThrow ?? 0)
    const ms = (phase: StrikePhase): number | undefined => (phase === 'retraction' && phases.retraction ? Math.max(phases.retraction.ms, backAtThrowPace) : phases[phase]?.ms)
    const last = n === timings.length - 1
    // the clip's times (seconds) to the presented ones: each labelled phase stretched to the level's length, the keys inside a phase in proportion
    const span = (from: number, to: number): number => {
      let begin = from
      while (begin > 0 && clip.keys[begin]!.label === undefined) begin--
      let end = from + 1
      while (end < clip.keys.length - 1 && clip.keys[end]!.label === undefined) end++
      const own = clip.keys[end]!.t - clip.keys[begin]!.t
      const length = phased ? ms(clip.keys[begin]!.label as StrikePhase) : undefined
      return length === undefined || own <= 0 ? clip.keys[to]!.t - clip.keys[from]!.t : ((length / 1000) * (clip.keys[to]!.t - clip.keys[from]!.t)) / own
    }
    // a clip that starts on the guard (a phased strike, a kick) plays from its second key at its own pace; any other blends from the guard in the declared set-up length
    const onGuard = phased || sameAngles(clip.keys[0]!, guard)
    const from = onGuard ? 1 : 0
    // the set-up: from the guard (or the last strike's way back) to the clip's first pose that is not the guard
    keys[keys.length - 1] = { ...keys[keys.length - 1]!, label: 'setup' }
    push(clip.keys[from]!, onGuard ? span(0, 1) : (ms('setup') ?? 250) / 1000)
    const stop = last || !phased ? clip.keys.length - 1 : clip.keys.length - 2
    const clipTimes = [clip.keys[from]!.t]
    const shownTimes = [t]
    for (let k = from + 1; k <= stop; k++) {
      push(clip.keys[k]!, span(k - 1, k))
      clipTimes.push(clip.keys[k]!.t)
      shownTimes.push(t)
    }
    for (const event of clip.events) {
      if (event.t < clipTimes[0]! || event.t > clipTimes[clipTimes.length - 1]!) continue
      let k = 0
      while (k < clipTimes.length - 2 && event.t > clipTimes[k + 1]!) k++
      const own = clipTimes[k + 1]! - clipTimes[k]!
      events.push({ ...event, t: shownTimes[k]! + (own > 0 ? ((shownTimes[k + 1]! - shownTimes[k]!) * (event.t - clipTimes[k]!)) / own : 0) })
    }
    if (last && !sameAngles(clip.keys[clip.keys.length - 1]!, guard)) push(guard, (ms('retraction') ?? 250) / 1000)
  })
  keys[keys.length - 1] = { ...guard, t, label: 'guard' }
  const names = timings.map(({ id }) => ATTACK_CLIPS[id]?.name)
  const name: Names = { en: names.map((entry) => entry?.en ?? '').join(' + '), 'pt-BR': names.map((entry) => entry?.['pt-BR'] ?? '').join(' + ') }
  const entry = ATTACK_CLIPS[ids[0]!]
  return { id: ids.join('+'), name, duration: t, keys, category: entry?.category ?? 'strikes', loop: true, captions: ported.captions, events, source: ported.source }
}

const portedAnimation = (clip: PortedClip, skill: SkillLevel): BodyAnimation => {
  const entry = ATTACK_CLIPS[clip.id]
  if (!entry) throw new Error(`animation catalogue: ported clip ${clip.id} has no category and names`)
  if (STRIKES[clip.id]) return { ...composeStrikes([clip.id], skill), name: entry.name }
  return { id: clip.id, name: entry.name, duration: clip.duration, keys: clip.keys, category: entry.category, loop: clip.loop, captions: ported.captions, events: clip.events, source: ported.source }
}

/** The gaits of the body that move it about (the walk and the run stay among the demonstrations, as they were; the crouched gaits are the locomotion's first: the crouched walk and run, the sneak and the crouch held still; then the moves that play once: down into the crouch and up, the jump, the jump forward, the landing). */
const LOCOMOTION_IDS: ReadonlySet<string> = new Set(['crouch_walk', 'crouch_run', 'sneak_walk', 'side_step', 'side_step_right', 'side_run', 'side_run_right', 'crouch_idle', 'stand_to_crouch', 'crouch_to_stand', 'jump', 'jump_high', 'jump_forward', 'land'])

const demoAnimation = (sequence: DemoSequence): BodyAnimation => ({
  ...sequence,
  category: LOCOMOTION_IDS.has(sequence.id) ? 'locomotion' : 'demo',
  loop: sequence.loop ?? true,
  events: [],
  source: sequence.crouch ? 'packages/game-characters/src/skeleton/demo-sequences.ts (Steele et al. 2012, doi:10.1016/j.jbiomech.2012.07.028; Perry & Burnfield 2010)' : 'packages/game-characters/src/skeleton/demo-sequences.ts',
})

const animationsOf = (skill: SkillLevel): readonly BodyAnimation[] => [...DEMO_SEQUENCES.map(demoAnimation), ...ported.clips.map((clip) => portedAnimation(clip, skill))]

/** Every animation of the body that does not depend on the body: the demo sequences and the ported attack clips, in selector order, at the default skill level. */
export const BODY_ANIMATIONS: readonly BodyAnimation[] = animationsOf(DEFAULT_SKILL)

/** The catalogue for one body: `BODY_ANIMATIONS` (at the skill level given) plus the sweep of every joint, made from the body's own ranges. */
export const bodyAnimationsOf = (skeleton: Skeleton, skill: SkillLevel = DEFAULT_SKILL): readonly BodyAnimation[] => [...(skill === DEFAULT_SKILL ? BODY_ANIMATIONS : animationsOf(skill)), demoAnimation(jointSweeps(skeleton))]

/** The categories that hold at least one animation, in declaration order. */
export const animationCategoriesIn = (animations: readonly BodyAnimation[]): AnimationCategory[] =>
  (Object.keys(ANIMATION_CATEGORIES) as AnimationCategory[]).filter((category) => animations.some((animation) => animation.category === category))

/** A key label in the locale (`windup` → `Preparação`), or the label itself when the animation has no caption for it. */
export const captionOf = (animation: BodyAnimation, label: string, locale: 'en' | 'pt-BR'): string => animation.captions?.[label]?.[locale] ?? label

/**
 * The fighting guard (`fight_guard`) with the lead on `lead`'s side: the clip is the orthodox guard (the left fist and the left foot ahead); a southpaw (`R`) stands in its mirror
 * (`mirrorSequence`: left and right swap, the spine's twist turns the other way). The strikes are still the orthodox ones (owner, 2026-12-19: handedness comes later).
 */
export const fightGuardOf = (guard: BodyAnimation, lead: Side): BodyAnimation =>
  lead === 'L' ? guard : { ...guard, ...mirrorSequence(guard, `${guard.id}_southpaw`, `${guard.name.en} (southpaw)`, `${guard.name['pt-BR']} (canhoto)`) }
