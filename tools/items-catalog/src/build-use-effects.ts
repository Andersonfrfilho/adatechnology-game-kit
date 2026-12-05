import { readFileSync } from 'node:fs'

import { KIT_USE_EFFECTS_PATH } from './paths'
import type { Sources } from './sources'

export type UseEffectRecord = {
  id: string
  effect: string
  /** Final ids of the items the effect applies to. */
  items?: string[]
  /** Or every item of this category. */
  category?: string[]
  params?: Record<string, number | string>
  /** The item is used up. */
  consumes: boolean
}

type EffectRule = { id: string; effect: string; items?: string[]; category?: string[]; params?: Record<string, number | string>; consumes: boolean; guard: string }

/** `useItem` of the game (jogo.js L68831): each rule carries the source text that proves it is still there. */
const RULES: readonly EffectRule[] = [
  { id: 'eat_and_drink', effect: 'consume_nutrition', category: ['food', 'drink'], consumes: true, guard: 'needs.fome - (it.f || 0)' },
  { id: 'dress_wound', effect: 'stop_bleeding', items: ['curativo', 'atadura', 'gaze', 'esparadrapo'], consumes: true, guard: '/curativo|atadura|gaze|esparadrapo/' },
  { id: 'painkiller', effect: 'heal', items: ['analgesico', 'ibuprofeno', 'opioide'], params: { amount: 15 }, consumes: true, guard: 'player.vida + 15' },
  { id: 'calm_down', effect: 'calm', items: ['calmante'], consumes: true, guard: 'player.panic = 0' },
  { id: 'clean_wound', effect: 'clean_wound', items: ['alcool70', 'pvpi'], consumes: true, guard: '/alcool|pvpi/' },
  { id: 'assemble_molotov', effect: 'assemble_molotov', items: ['garrafa_vidro', 'gasolina', 'cachaca'], params: { output: 'molotov' }, consumes: true, guard: "bag.items.push('molotov')" },
  { id: 'toggle_light', effect: 'toggle_light', items: ['lanterna'], consumes: false, guard: '/lanterna/.test(id)' },
  { id: 'swap_bag', effect: 'swap_bag', category: ['bags'], consumes: true, guard: "it.cat === 'moc' && it.cap" },
  { id: 'equip_melee', effect: 'equip_melee', category: ['melee'], consumes: false, guard: "it.cat === 'bra'" },
]

/** What the kit adds to the game's effects (`kit-use-effects.json`): effects of the game it replaces whole (`replaced`), params per effect id, and effects of its own, each right after the effect named in `after`. */
export type KitUseEffects = {
  readonly replaced?: Readonly<Record<string, UseEffectRecord>>
  readonly params: Readonly<Record<string, Record<string, number | string>>>
  readonly added: ReadonlyArray<{ readonly after: string; readonly effect: UseEffectRecord }>
}

export const loadKitUseEffects = (): KitUseEffects => JSON.parse(readFileSync(KIT_USE_EFFECTS_PATH, 'utf8')) as KitUseEffects

/** The game's effects with the kit's params merged in, and the kit's own effects each placed right after the one it names. Pure. */
export const mergeKitUseEffects = (game: readonly UseEffectRecord[], kit: KitUseEffects): UseEffectRecord[] => {
  const out = game.map((base) => kit.replaced?.[base.id] ?? base).map((record) => (kit.params[record.id] ? { ...record, params: { ...record.params, ...kit.params[record.id] } } : record))
  for (const { after, effect } of kit.added) {
    const at = out.findIndex((record) => record.id === after)
    if (at < 0) throw new Error(`items-catalog: kit-use-effects.json puts "${effect.id}" after "${after}", which is not an effect`)
    out.splice(at + 1, 0, effect)
  }
  return out
}

export const buildUseEffects = (sources: Sources, resolve: (reference: string) => string, kit: KitUseEffects = loadKitUseEffects()): UseEffectRecord[] =>
  mergeKitUseEffects(
    RULES.map(({ guard, items, ...rule }) => {
      if (!sources.game.useItemSource.includes(guard)) throw new Error(`items-catalog: "${guard}" is no longer in useItem of the game; the effect "${rule.id}" has to be re-read`)
      return { ...rule, ...(items ? { items: items.map(resolve) } : {}) }
    }),
    kit,
  )
