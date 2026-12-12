import { skeleton } from '@adatechnology/game-characters'
import { describe, expect, it } from 'vitest'

import { AGE_PRESETS } from '../src/index'

const { bodyMeasuresOf } = skeleton
const AGE_OF: Readonly<Record<string, number>> = { child: 8, young: 22, adult: 35, elder: 70 }

/**
 * The people recipe only makes bodies whose rest pose the skeleton can clear: at the corners of every age preset (shortest and tallest, thinnest and fullest build, both sexes, weak
 * and strong) the arms and legs rest short of the declared caps (`armRest`, `legRest` in the skeleton's estimates), so no body the recipe draws needs a pose the cap clips.
 * A wider build range in `ages.json` fails here, not as arms through a body on screen.
 */
describe('rest pose over the ranges of the age presets', () => {
  it.each(AGE_PRESETS.map((preset) => [preset.id, preset] as const))('rests every corner body of "%s" clear of the trunk and thigh within the caps', (id, preset) => {
    for (const sex of ['male', 'female'] as const) {
      for (const stature of preset.heightMetres) {
        for (const build of preset.build) {
          for (const muscularity of ['weak', 'medium', 'strong'] as const) {
            const m = bodyMeasuresOf({ stature, sex, age: AGE_OF[id]!, build, muscularity })
            const who = `${id} ${sex} H${stature} b${build} ${muscularity}`
            expect(m.armRestAbduction, who).toBeLessThan(25)
            expect(m.legRestAbduction, who).toBeLessThan(12)
          }
        }
      }
    }
  })
})
