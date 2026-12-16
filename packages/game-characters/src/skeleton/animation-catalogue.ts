import attackClips from './clips/attack-clips.json'
import strikeTiming from './clips/strike-timing.json'
import { DEMO_SEQUENCES, jointSweeps } from './demo-sequences'
import type { DemoSequence, SequenceKey } from './demo-sequences'
import type { Skeleton } from './skeleton'

type Names = Readonly<Record<'en' | 'pt-BR', string>>

/**
 * The groups the catalogue sorts the body's animations into. Only the ones with animations show in a selector; the others are declared for the ports that come next
 * (hand uses, liquids, gestures, postures, interactions: `bugs-prints/.../animacoes/inventario.md`, PRs 2 to 5).
 */
export type AnimationCategory = 'demo' | 'strikes' | 'melee' | 'tools' | 'firearms' | 'hand_uses' | 'liquids' | 'gestures' | 'locomotion' | 'postures' | 'interactions'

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
}

type PortedClip = {
  readonly id: string
  readonly duration: number
  readonly loop: boolean
  readonly keys: readonly SequenceKey[]
  readonly events: readonly AnimationEvent[]
  /** A strike in phases: how much further the fist goes on the way back (impact to guard) than in the throw, on the reference body (the generator measures it). */
  readonly backOverThrow?: number
  /**
   * A strike in phases, in a combination of both hands: its fist's peak speed back to the way-back pose, then on to the guard in the chest's frame (while the next blow turns
   * the body), over its throw's, each stretch played in unit time; the generator measures both on the reference body.
   */
  readonly comboBack?: readonly [number, number]
  /** A strike in phases: the arm that strikes (orthodox guard: L lead, R rear), `both` for the shove. */
  readonly side?: 'L' | 'R' | 'both'
}
type PortedFile = { readonly source: string; readonly captions: Readonly<Record<string, Names>>; readonly clips: readonly PortedClip[] }

/** The category and the names of each ported attack clip (the source file names none). */
const ATTACK_CLIPS: Readonly<Record<string, { readonly category: AnimationCategory; readonly name: Names }>> = {
  punch_right: { category: 'strikes', name: { en: 'Straight punch (right cross)', 'pt-BR': 'Soco direto (direto de direita)' } },
  jab: { category: 'strikes', name: { en: 'Jab (lead hand)', 'pt-BR': 'Jab (mão da frente)' } },
  hook: { category: 'strikes', name: { en: 'Hook (lead hand)', 'pt-BR': 'Gancho (mão da frente)' } },
  uppercut: { category: 'strikes', name: { en: 'Uppercut (rear hand)', 'pt-BR': 'Uppercut (mão de trás)' } },
  uppercut_lead: { category: 'strikes', name: { en: 'Uppercut (lead hand)', 'pt-BR': 'Uppercut (mão da frente)' } },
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

type ComboTiming = {
  readonly numbering: { readonly punches: Readonly<Record<string, string>> }
  readonly list: readonly { readonly numbers: string; readonly name: Names }[]
  readonly interval: { readonly alternating: { readonly trained: PhaseTime }; readonly sameHand: { readonly trained: PhaseTime }; readonly untrainedFrom: readonly string[] }
  readonly minContact: { readonly ms: number }
}
const COMBO_TIMING = strikeTiming.combos as unknown as ComboTiming
/** The untrained over the trained length of a single punch (throw + contact + retraction), averaged over the punches the combinations' interval is scaled by. */
const UNTRAINED_OVER_TRAINED = (() => {
  const whole = (id: string, skill: SkillLevel): number => (['throw', 'contact', 'retraction'] as const).reduce((sum, phase) => sum + (STRIKES[id]!.phases[skill][phase]?.ms ?? 0), 0)
  const ratios = COMBO_TIMING.interval.untrainedFrom.map((id) => whole(id, 'untrained') / whole(id, 'trained'))
  return ratios.reduce((a, b) => a + b, 0) / ratios.length
})()
/** Milliseconds from one impact of a combination to the next, by level: alternating hands, or the same hand twice (Piorkowski et al. 2011, `strike-timing.json` `combos`). */
const intervalMs = (sameHand: boolean, skill: SkillLevel): number => {
  const trained = (sameHand ? COMBO_TIMING.interval.sameHand : COMBO_TIMING.interval.alternating).trained.ms
  return skill === 'trained' ? trained : trained * UNTRAINED_OVER_TRAINED
}

/** The keys of a strike in phases, in the generator's order (`setup` on the guard, the loaded pose, the driven pose, the impact, the end of the contact, the way back, the guard). */
const KEY = { load: 1, drive: 2, impact: 3, hold: 4, recoil: 5, guard: 6 } as const
const ARM_JOINT = /^(clavicle|shoulder|elbow|forearm|wrist|index|middle|ring|little|thumb)\w*([LR])\.\w+$/
/** The pose of `base` with the arm of `side` (its angles and its hand target) taken from `arm`: where one hand is on its way back while the other strikes. */
const withArmOf = (base: SequenceKey, arm: SequenceKey, side: 'L' | 'R'): SequenceKey => {
  const ofSide = (name: string): boolean => ARM_JOINT.exec(name)?.[2] === side
  const angles: Record<string, number> = {}
  for (const [name, value] of Object.entries(base.angles)) if (!ofSide(name)) angles[name] = value
  for (const [name, value] of Object.entries(arm.angles)) if (ofSide(name)) angles[name] = value
  const hands = base.hands && arm.hands ? { ...base.hands, [side]: arm.hands[side] } : base.hands
  return { t: base.t, angles, ...(base.rootOfLeg !== undefined ? { rootOfLeg: base.rootOfLeg } : {}), ...(hands ? { hands } : {}) }
}

/**
 * A strike or a combo as a sequence, in the clips' own data and at the real speed of the skill level: the stance's idle loop (the guard breathing, bouncing), then each strike in
 * its phases (`setup`, `drive`, `throw`, `contact`, `retraction`, the labels of its keys, each lasting the level's measured or declared length), then back to the idle, whose
 * first pose is the guard the strikes start and end on, so the whole loops without a jump. The way back is never faster than the blow: it lasts the measured retraction, or, where
 * the fist goes further back than it went in the throw, as long as that way takes at the throw's pace (`backOverThrow`).
 *
 * A combo (more than one strike in phases) never goes back to the guard between strikes: from one impact to the next lasts the interval boxers measured (Piorkowski et al. 2011:
 * the next forearm leaves only after the impact, with no counter-movement). With the hands alternating, the turn of one blow is the load of the next: the body turns half way
 * back (the blow's way-back pose, feet planted) while the returning arm comes back and the next arm loads, then on into the next blow's drive, the returning hand reaching the
 * guard; with the same hand twice, the arm comes back to its way-back pose and loads again from there (`setup`). The hand that does not strike is at its guard place through
 * each throw and contact. A clip that does not start on the guard plays alone, from the guard in the declared set-up length. Built once, when the catalogue is made: playing it
 * is `samplePose`, which allocates nothing.
 */
export const composeStrikes = (ids: readonly string[], skill: SkillLevel = DEFAULT_SKILL): BodyAnimation => {
  if (ids.length === 0) throw new Error('composeStrikes: no strike')
  const timings = ids.map((id) => {
    const timing = STRIKES[id]
    const clip = clipById.get(id)
    if (!timing || !clip) throw new Error(`composeStrikes: ${id} is not a strike with timing`)
    return { id, timing, clip, phased: clip.keys[0]!.label === 'setup' && clip.keys.length === KEY.guard + 1 }
  })
  const stance = timings[0]!.timing.stance
  if (timings.some((entry) => entry.timing.stance !== stance)) throw new Error(`composeStrikes: ${ids.join(', ')} do not share a stance`)
  if (ids.length > 1 && timings.some((entry) => !entry.phased)) throw new Error(`composeStrikes: a combo is a list of strikes in phases (${ids.join(', ')})`)
  const idle = clipById.get(stance)
  if (!idle) throw new Error(`composeStrikes: no idle clip ${stance}`)
  const guard = idle.keys[0]!
  const keys: SequenceKey[] = idle.keys.map((key) => ({ ...key }))
  const events: AnimationEvent[] = []
  let t = idle.duration
  const push = (key: SequenceKey, dt: number, label?: string): void => {
    t += dt
    const { label: _own, ...rest } = key
    keys.push(label === undefined ? { ...key, t } : { ...rest, t, label })
  }
  const lengths = ({ timing, clip }: (typeof timings)[number]) => {
    const phases = timing.phases[skill]
    const ms = (phase: StrikePhase): number => phases[phase]?.ms ?? 0
    // the fist's way back at the throw's pace at least (the share of it before the way-back pose is the clip's own)
    const back = Math.max(ms('retraction'), ms('throw') * (clip.backOverThrow ?? 0))
    const k = clip.keys
    const share = (k[KEY.recoil]!.t - k[KEY.hold]!.t) / (k[KEY.guard]!.t - k[KEY.hold]!.t || 1)
    const drive = phases.drive
    return { ms, back, needBack: ms('throw') * (clip.backOverThrow ?? 0), share, shortDrive: drive ? drive.ms - (drive.sd ?? 0) : 0 }
  }
  const impactAt = (clip: PortedClip): void => {
    const impact = clip.events.find((event) => event.type === 'impact')
    if (impact) events.push({ ...impact, t })
  }

  const first = timings[0]!
  if (!first.phased) {
    // a clip that is not in phases (a kick): from the guard (or from its second key, when it starts on the guard) at its own pace, back to the guard
    const { clip } = first
    const onGuard = sameAngles(clip.keys[0]!, guard)
    keys[keys.length - 1] = { ...keys[keys.length - 1]!, label: 'setup' }
    const from = onGuard ? 1 : 0
    push(clip.keys[from]!, onGuard ? clip.keys[1]!.t - clip.keys[0]!.t : (first.timing.phases[skill].setup?.ms ?? 250) / 1000)
    const shift = t - clip.keys[from]!.t
    for (let k = from + 1; k < clip.keys.length; k++) push(clip.keys[k]!, clip.keys[k]!.t - clip.keys[k - 1]!.t)
    for (const event of clip.events) if (event.t >= clip.keys[from]!.t) events.push({ ...event, t: event.t + shift })
    if (!sameAngles(clip.keys[clip.keys.length - 1]!, guard)) push(guard, (first.timing.phases[skill].retraction?.ms ?? 250) / 1000)
  } else {
    // the first strike: from the guard, its set-up, drive and throw
    const own = lengths(first)
    keys[keys.length - 1] = { ...keys[keys.length - 1]!, label: 'setup' }
    push(first.clip.keys[KEY.load]!, own.ms('setup') / 1000)
    push(first.clip.keys[KEY.drive]!, own.ms('drive') / 1000)
    push(first.clip.keys[KEY.impact]!, own.ms('throw') / 1000)
    impactAt(first.clip)
    for (let n = 1; n < timings.length; n++) {
      const previous = timings[n - 1]!
      const next = timings[n]!
      const was = lengths(previous)
      const will = lengths(next)
      const sameHand = previous.clip.side === next.clip.side || previous.clip.side === 'both' || next.clip.side === 'both'
      // from this impact to the next lasts the measured interval: the next throw at its own length, its drive at the short end of the sourced range (the hips still turn
      // ahead of the fist), the striking arm back to its way-back pose at the throw's pace at least, and the rest held on the target; a contact shorter than the declared
      // least makes the interval longer
      const free = intervalMs(sameHand, skill) - will.ms('throw')
      const least = COMBO_TIMING.minContact.ms
      const [held, carried] = previous.clip.comboBack ?? [0, 0]
      const drive = Math.max(will.shortDrive, sameHand ? 0 : was.ms('throw') * carried)
      const p = previous.clip.keys
      const q = next.clip.keys
      const back = sameHand ? was.needBack : was.ms('throw') * held
      const contact = Math.max(least, Math.min(was.ms('contact'), free - back - drive))
      // whatever the interval leaves over goes to the way back (slower, never faster)
      const slack = Math.max(0, free - contact - back - drive)
      push(p[KEY.hold]!, contact / 1000, 'retraction')
      if (!sameHand) {
        // two hands: the turn of this blow loads the next one (ExpertBoxing: "the shift of your weight when you throw the right hand naturally sets the left hook up"; no
        // counter-movement in a combination, Piorkowski et al. 2011): the body turns half way back (this blow's way-back pose, its feet planted) while the returning arm
        // reaches its way-back place and the next arm loads, then on into the next blow's drive, the returning hand reaching the guard by its end
        const loaded = withArmOf(p[KEY.recoil]!, q[KEY.load]!, next.clip.side as 'L' | 'R')
        push(loaded, (back + slack) / 1000, 'drive')
      } else {
        // the same hand: back to its way-back pose, then a set-up from there to the loaded pose
        push(p[KEY.recoil]!, ((back + slack) * was.share) / 1000, 'setup')
        push(q[KEY.load]!, ((back + slack) * (1 - was.share)) / 1000, 'drive')
      }
      push(q[KEY.drive]!, drive / 1000, 'throw')
      push(q[KEY.impact]!, will.ms('throw') / 1000, 'contact')
      impactAt(next.clip)
    }
    // the last strike: its contact and its whole way back to the guard
    const last = timings[timings.length - 1]!
    const end = lengths(last)
    push(last.clip.keys[KEY.hold]!, end.ms('contact') / 1000, 'retraction')
    push(last.clip.keys[KEY.recoil]!, (end.back * end.share) / 1000)
    push(guard, (end.back * (1 - end.share)) / 1000)
  }
  keys[keys.length - 1] = { ...guard, t, label: 'guard' }
  const names = timings.map(({ id }) => ATTACK_CLIPS[id]?.name)
  const name: Names = { en: names.map((entry) => entry?.en ?? '').join(' + '), 'pt-BR': names.map((entry) => entry?.['pt-BR'] ?? '').join(' + ') }
  const entry = ATTACK_CLIPS[ids[0]!]
  return { id: ids.join('+'), name, duration: t, keys, category: entry?.category ?? 'strikes', loop: true, captions: ported.captions, events, source: ported.source }
}

/** The classic combinations (`strike-timing.json` `combos`: ExpertBoxing's seven basic combinations, the punch numbers of the gyms), each a list of strikes. */
export const COMBOS: readonly { readonly id: string; readonly numbers: string; readonly strikes: readonly string[]; readonly name: Names }[] = COMBO_TIMING.list.map((combo) => ({
  id: `combo_${combo.numbers}`,
  numbers: combo.numbers,
  strikes: combo.numbers.split('-').map((n) => {
    const id = COMBO_TIMING.numbering.punches[n]
    if (!id) throw new Error(`combo ${combo.numbers}: no punch ${n}`)
    return id
  }),
  name: { en: `Combo ${combo.numbers} (${combo.name.en})`, 'pt-BR': `Combinação ${combo.numbers} (${combo.name['pt-BR']})` },
}))

const comboAnimation = (combo: (typeof COMBOS)[number], skill: SkillLevel): BodyAnimation => ({ ...composeStrikes(combo.strikes, skill), id: combo.id, name: combo.name })

const portedAnimation = (clip: PortedClip, skill: SkillLevel): BodyAnimation => {
  const entry = ATTACK_CLIPS[clip.id]
  if (!entry) throw new Error(`animation catalogue: ported clip ${clip.id} has no category and names`)
  if (STRIKES[clip.id]) return { ...composeStrikes([clip.id], skill), name: entry.name }
  return { id: clip.id, name: entry.name, duration: clip.duration, keys: clip.keys, category: entry.category, loop: clip.loop, captions: ported.captions, events: clip.events, source: ported.source }
}

const demoAnimation = (sequence: DemoSequence): BodyAnimation => ({ ...sequence, category: 'demo', loop: true, events: [], source: 'packages/game-characters/src/skeleton/demo-sequences.ts' })

const animationsOf = (skill: SkillLevel): readonly BodyAnimation[] => [...DEMO_SEQUENCES.map(demoAnimation), ...ported.clips.map((clip) => portedAnimation(clip, skill)), ...COMBOS.map((combo) => comboAnimation(combo, skill))]

/** Every animation of the body that does not depend on the body: the demo sequences, the ported attack clips and the combinations, in selector order, at the default skill level. */
export const BODY_ANIMATIONS: readonly BodyAnimation[] = animationsOf(DEFAULT_SKILL)

/** The catalogue for one body: `BODY_ANIMATIONS` (at the skill level given) plus the sweep of every joint, made from the body's own ranges. */
export const bodyAnimationsOf = (skeleton: Skeleton, skill: SkillLevel = DEFAULT_SKILL): readonly BodyAnimation[] => [...(skill === DEFAULT_SKILL ? BODY_ANIMATIONS : animationsOf(skill)), demoAnimation(jointSweeps(skeleton))]

/** The categories that hold at least one animation, in declaration order. */
export const animationCategoriesIn = (animations: readonly BodyAnimation[]): AnimationCategory[] =>
  (Object.keys(ANIMATION_CATEGORIES) as AnimationCategory[]).filter((category) => animations.some((animation) => animation.category === category))

/** A key label in the locale (`windup` → `Preparação`), or the label itself when the animation has no caption for it. */
export const captionOf = (animation: BodyAnimation, label: string, locale: 'en' | 'pt-BR'): string => animation.captions?.[label]?.[locale] ?? label
