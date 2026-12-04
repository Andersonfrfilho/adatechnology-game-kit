/**
 * Varredura do grupo C (docs/checklist-ajustes.md §0, §6: o F1 lista todos os botões de ação). Toda tecla que a sala liga a uma ação (`'KeyX'` nos
 * fontes da sala) aparece na legenda do F1, nas duas línguas. A falha lista cada tecla que falta e em qual língua.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { keyLegendEntries } from '../../src/key-legend'
import { locales } from '../../src/locale'

const SRC = join(__dirname, '../../src')
const bound = new Set<string>()
for (const file of readdirSync(SRC).filter((name) => name.endsWith('.ts'))) {
  for (const match of readFileSync(join(SRC, file), 'utf8').matchAll(/'Key([A-Z])'/g)) bound.add(match[1]!)
}

describe('grupo C: o F1 lista toda tecla de ação', () => {
  for (const locale of ['en', 'pt-BR'] as const) {
    it(`toda tecla ligada aparece na legenda (${locale})`, () => {
      const strings = locales[locale].text
      const t = (key: string): string => strings[key] ?? ''
      const shown = new Set<string>()
      for (const entry of keyLegendEntries(`${t('ui.help')} · ${t('ui.help.camera')}`)) for (const key of entry.keys.split(/[\s/,]+| ou | or /)) if (/^[A-Z]$/.test(key) || key === 'WASD') for (const letter of key) shown.add(letter)
      const missing = [...bound].filter((key) => !shown.has(key)).sort()
      expect(missing, `${missing.length} de ${bound.size} teclas fora da legenda (${locale}): ${missing.join(', ')}`).toEqual([])
    })
  }
})
