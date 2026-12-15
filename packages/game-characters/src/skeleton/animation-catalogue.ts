import attackClips from './clips/attack-clips.json'
import { DEMO_SEQUENCES, jointSweeps } from './demo-sequences'
import type { DemoSequence, SequenceKey } from './demo-sequences'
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

const portedAnimation = (clip: PortedClip): BodyAnimation => {
  const entry = ATTACK_CLIPS[clip.id]
  if (!entry) throw new Error(`animation catalogue: ported clip ${clip.id} has no category and names`)
  return { id: clip.id, name: entry.name, duration: clip.duration, keys: clip.keys, category: entry.category, loop: clip.loop, captions: ported.captions, events: clip.events, source: ported.source }
}

const demoAnimation = (sequence: DemoSequence): BodyAnimation => ({ ...sequence, category: 'demo', loop: true, events: [], source: 'packages/game-characters/src/skeleton/demo-sequences.ts' })

/** Every animation of the body that does not depend on the body: the demo sequences and the ported attack clips, in selector order. */
export const BODY_ANIMATIONS: readonly BodyAnimation[] = [...DEMO_SEQUENCES.map(demoAnimation), ...ported.clips.map(portedAnimation)]

/** The catalogue for one body: `BODY_ANIMATIONS` plus the sweep of every joint, made from the body's own ranges. */
export const bodyAnimationsOf = (skeleton: Skeleton): readonly BodyAnimation[] => [...BODY_ANIMATIONS, demoAnimation(jointSweeps(skeleton))]

/** The categories that hold at least one animation, in declaration order. */
export const animationCategoriesIn = (animations: readonly BodyAnimation[]): AnimationCategory[] =>
  (Object.keys(ANIMATION_CATEGORIES) as AnimationCategory[]).filter((category) => animations.some((animation) => animation.category === category))

/** A key label in the locale (`windup` → `Preparação`), or the label itself when the animation has no caption for it. */
export const captionOf = (animation: BodyAnimation, label: string, locale: 'en' | 'pt-BR'): string => animation.captions?.[label]?.[locale] ?? label
