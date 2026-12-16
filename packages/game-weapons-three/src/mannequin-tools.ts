import type * as THREE_NS from 'three'
import type { ToolHand } from '@adatechnology/game-contracts'
import { MELEE_FAMILIES, locales } from '@adatechnology/game-weapons'
import type { Arsenal } from '@adatechnology/game-weapons'

import { createMeleeInHand } from './fx/melee-in-hand'
import type { MeleeInHand } from './fx/melee-in-hand'
import type { ItemModels } from './item-models'

type Names = Readonly<Record<'en' | 'pt-BR', string>>

/** A tool a body can hold to play an animation, and the blows it makes in it (`MannequinTools` of game-characters-three, which this fits without importing it). */
export type MeleeToolChoice = {
  readonly id: string
  readonly name: Names
  /** The hands it may be held in, the way it is held first. */
  readonly hands: readonly (1 | 2)[]
  readonly blows: readonly { readonly id: string; readonly name: Names }[]
}

export interface MeleeTools {
  toolsFor(animationId: string): readonly MeleeToolChoice[]
  create(THREE: typeof THREE_NS, toolId: string, side: ToolHand, hands: 1 | 2): MeleeInHand
}

export interface MeleeToolsOptions {
  readonly arsenal: Arsenal
  readonly items?: ItemModels
}

/** The blows of a tool that no family holds: the shovel, whose motions `TOOL_MOTIONS` writes itself, by the body clip each plays with. */
const OWN_BLOWS: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = { shovel: { shovel_swing: ['swing'], shovel_dig: ['dig', 'fill'] } }

const BLOW_NAMES: Readonly<Record<string, Names>> = {
  slash: { en: 'Slash', 'pt-BR': 'Corte' },
  stab: { en: 'Stab', 'pt-BR': 'Estocada' },
  chop: { en: 'Chop', 'pt-BR': 'Golpe de cima' },
  bat_swing: { en: 'Swing', 'pt-BR': 'Tacada' },
  swing: { en: 'Swing', 'pt-BR': 'Golpe' },
  jab: { en: 'Jab', 'pt-BR': 'Jab' },
  flip_swing: { en: 'Flip-out swing', 'pt-BR': 'Giro do bastão' },
  dig: { en: 'Dig', 'pt-BR': 'Cavar' },
  fill: { en: 'Fill in', 'pt-BR': 'Aterrar' },
}

/**
 * The melee weapons and tools of the arsenal as a mannequin holds them (PR 4 of the animation plan): for each animation of the body's catalogue, the tools whose family has a blow
 * that plays it (`MELEE_FAMILIES` of game-weapons), and the way to put one in a hand (`createMeleeInHand`: the SDK's model, grip and blow motion, placed on the body as the game places it).
 */
export function createMannequinTools(options: MeleeToolsOptions): MeleeTools {
  const { arsenal } = options
  const nameOf = (id: string): Names => ({ en: locales.en.weapons[id] ?? arsenal.weapons.get(id)?.name ?? id, 'pt-BR': locales['pt-BR'].weapons[id] ?? arsenal.weapons.get(id)?.name ?? id })
  /**
   * The hands a weapon is offered in. The grip table says which weapons may be held in two (`meleeGripOf`), but a two-hand hold needs the weapon carried by both arms at once (a closed chain): carried
   * by the working hand alone, as here, the support arm cannot follow it through the blow (the tests measure it: it holds the handle for none of the blow), so it is not offered until the solver does it.
   */
  const handsOf = (id: string): readonly (1 | 2)[] => (arsenal.weapons.has(id) ? [1] : [])
  return {
    toolsFor(animationId) {
      const choices: MeleeToolChoice[] = []
      for (const family of MELEE_FAMILIES) {
        const blows = family.blows.filter((blow) => blow.clip === animationId)
        if (blows.length === 0) continue
        for (const weapon of family.weapons) {
          if (!arsenal.weapons.has(weapon)) continue
          choices.push({ id: weapon, name: nameOf(weapon), hands: handsOf(weapon), blows: blows.map((blow) => ({ id: blow.motion, name: BLOW_NAMES[blow.motion] ?? { en: blow.motion, 'pt-BR': blow.motion } })) })
        }
      }
      for (const [weapon, clips] of Object.entries(OWN_BLOWS)) {
        const motions = clips[animationId]
        if (!motions || !arsenal.weapons.has(weapon)) continue
        choices.push({ id: weapon, name: nameOf(weapon), hands: handsOf(weapon), blows: motions.map((motion) => ({ id: motion, name: BLOW_NAMES[motion] ?? { en: motion, 'pt-BR': motion } })) })
      }
      return choices
    },
    create(THREE, toolId, side, hands) {
      const def = arsenal.weapons.get(toolId)
      if (!def) throw new Error(`game-weapons-three: no weapon "${toolId}" to put in a mannequin's hand`)
      return createMeleeInHand({ THREE, def, side, hands, ...(options.items ? { items: options.items } : {}) })
    },
  }
}
