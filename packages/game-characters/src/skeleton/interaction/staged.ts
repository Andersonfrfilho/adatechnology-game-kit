import type { BodyAnimation } from '../animation-catalogue'
import { compileSequence } from '../demo-sequences'
import type { CompiledSequence, SequenceKey } from '../demo-sequences'
import type { Skeleton } from '../skeleton'
import type { BodyInteraction } from './contract'
import type { Participant, StagedInteraction } from './staged-types'

// The parts of a staging that are made again from a worker's answer (`stagedInteractionOf`): each role's gesture, and the staging of the solved keys.

/**
 * What the staging of an interaction solved, as plain data (a worker's answer, `characters.stage-interaction`): the distance the bodies stand at, each role's keys and each role's
 * gesture keys (the placing's; without them `stagedInteractionOf` makes them again, which is most of its time).
 */
export type StagedKeys = { readonly distance: number; readonly keys: readonly (readonly SequenceKey[])[]; readonly gestures?: readonly (readonly SequenceKey[])[] }

/** Each role's gesture keys for these bodies (`role.keys`: the heavy part, a planted strike solves its legs) and compiled; `known` takes keys made before for bodies of the same measures. */
export const gesturesOf = (interaction: BodyInteraction, skeletons: readonly Skeleton[], known?: readonly (readonly SequenceKey[])[]): { roleKeys: (readonly SequenceKey[])[]; gesture: CompiledSequence[] } => {
  if (skeletons.length !== interaction.roles.length) throw new Error(`interaction ${interaction.id}: ${interaction.roles.length} roles, ${skeletons.length} bodies`)
  const count = skeletons.length
  if (known && known.length !== interaction.roles.length) throw new Error(`interaction ${interaction.id}: ${interaction.roles.length} roles, ${known.length} gestures`)
  const roleKeys = interaction.roles.map((role, i) => known?.[i] ?? role.keys(skeletons[i]!, skeletons[(i + 1) % count]!))
  const gesture = roleKeys.map((keys, i) => compileSequence(skeletons[i]!, { id: `${interaction.id}.${interaction.roles[i]!.id}`, name: interaction.name, duration: interaction.duration, keys }))
  return { roleKeys, gesture }
}

/** The staged interaction made of each role's solved keys: one ordinary animation per body, compiled for it. */
export const stagedOf = (interaction: BodyInteraction, skeletons: readonly Skeleton[], participants: readonly Participant[], distance: number, keys: readonly (readonly SequenceKey[])[], gestures: readonly (readonly SequenceKey[])[]): StagedInteraction => {
  const animations: BodyAnimation[] = interaction.roles.map((role, i) => ({
    id: `${interaction.id}.${role.id}`,
    name: { en: `${interaction.name.en}: ${role.name.en}`, 'pt-BR': `${interaction.name['pt-BR']}: ${role.name['pt-BR']}` },
    duration: interaction.duration,
    keys: keys[i]!,
    category: 'interactions',
    loop: true,
    captions: interaction.captions,
    events: [],
    source: interaction.sources.join(' | '),
  }))
  return { interaction, participants, distance, animations, compiled: animations.map((animation, i) => compileSequence(skeletons[i]!, animation)), gestures }
}
