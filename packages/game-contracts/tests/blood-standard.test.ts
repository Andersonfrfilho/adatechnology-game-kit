import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { BLOOD, BLOOD_AGES, BLOOD_GLOSS } from '../src'

const PACKAGES = join(__dirname, '../..')
const dataOf = <T,>(path: string): T => JSON.parse(readFileSync(join(PACKAGES, path), 'utf8')) as T
type Named = { readonly id: string }
type Ages = { readonly ages: readonly (Named & { readonly freshBloodColor: string; readonly dryBloodColor: string })[]; readonly bloodTones: readonly string[] }
const hex = (color: number): string => color.toString(16).toUpperCase().padStart(6, '0')

describe('one blood for the whole kit', () => {
  it('the liquid and its film are of the table', () => {
    for (const [id, age] of [['blood', 'fresh'], ['old_blood', 'old']] as const) {
      const { thin, thick, dry, dryThin } = BLOOD[age]
      expect(dataOf<Named[]>('game-fluids/src/data/liquids.json').find((one) => one.id === id)).toMatchObject({ color: thin, stainColor: dry, gloss: BLOOD_GLOSS })
      expect(dataOf<Named[]>('game-fluids/src/data/film-profiles.json').find((one) => one.id === id)).toMatchObject({ thin, thick, dry, dryThin, dropColor: thin })
    }
  })
  it('the ages of the infection bleed it', () => {
    const { ages, bloodTones } = dataOf<Ages>('game-characters-undead/src/data/ages.json')
    expect(ages.map((age) => [age.id, age.freshBloodColor, age.dryBloodColor])).toEqual(BLOOD_AGES.map((id) => [id, hex(BLOOD[id].thin), hex(BLOOD[id].dry)]))
    expect(bloodTones).toEqual(BLOOD_AGES.map((id) => hex(BLOOD[id].thin)))
  })
  it('no drawing writes a colour of its own for it', () => {
    /** The bodies before the mannequin and one older set of marks: they only go away. */
    const OLD = ['game-characters-three/src/instanced/', 'game-characters-three/src/rich/', 'game-animals-three/', 'game-floorplan-post-apocalyptic/', 'game-vfx/src/workshop/']
    const found: string[] = []
    const walk = (folder: string): void => {
      for (const name of readdirSync(folder)) {
        const path = join(folder, name)
        if (statSync(path).isDirectory()) walk(path)
        else if (path.endsWith('.ts') && !OLD.some((old) => path.includes(old)) && !path.endsWith('game-contracts/src/blood.ts')) {
          readFileSync(path, 'utf8').split('\n').forEach((line, n) => {
            if (/\b(\w*blood\w*)\s*[:=]\s*(\{\s*\w+:\s*)?\[?\s*0x[0-9a-f]{6}\b/i.test(line)) found.push(`${path.slice(PACKAGES.length + 1)}:${n + 1}`)
          })
        }
      }
    }
    for (const name of readdirSync(PACKAGES)) {
      const source = join(PACKAGES, name, 'src')
      try { statSync(source) } catch { continue }
      walk(source)
    }
    expect(found).toEqual([])
  })
})
