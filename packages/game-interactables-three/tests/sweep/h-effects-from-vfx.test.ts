/**
 * Varredura do grupo H (docs/checklist-ajustes.md §0, §8.5, §3: fogo e fumaça fora do `game-vfx`). Os efeitos dos móveis (fogo da lareira, brasa da
 * churrasqueira, fogueira, vapor, faísca) só seguem o fogo 3D do SDK de efeitos quando o host passa o mundo de efeitos (`effects`); sem ele, cada um
 * é desenhado com pontos próprios. Todo lugar do kit que cria os efeitos dos móveis passa o mundo de efeitos sempre (não só quando houver). A falha
 * lista cada arquivo e linha que cria os efeitos sem ele.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '../../../..')
const SKIP = new Set(['node_modules', 'dist', '.git', 'tests', 'shots'])
const filesOf = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return []
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return filesOf(path)
    return /\.(ts|js|mjs)$/.test(name) && !/\.test\./.test(name) && !name.endsWith('.d.ts') ? [path] : []
  })

describe('grupo H: o fogo e a fumaça dos móveis vêm do game-vfx', () => {
  it('toda criação dos efeitos dos móveis passa o mundo de efeitos', () => {
    const wrong: string[] = []
    for (const top of ['examples', 'packages', 'apps']) {
      for (const file of filesOf(join(ROOT, top))) {
        if (file.endsWith('game-interactables-three/src/effects.ts') || file.endsWith('game-interactables-three/src/adapter.ts')) continue
        const text = readFileSync(file, 'utf8')
        for (const match of text.matchAll(/\bcreateEffects\(/g)) {
          const call = text.slice(match.index, match.index + 400)
          const args = call.slice(0, call.indexOf(')\n') > 0 ? call.indexOf(')\n') : 400)
          // só conta o que é dos móveis: game-interactables-three (kit.createEffects, gfx.createEffects, ik.gfx.createEffects)
          if (!/(kit|gfx)\.createEffects\(/.test(text.slice(Math.max(0, match.index - 8), match.index + 15))) continue
          const always = /[{,]\s*effects\s*[:,}]/.test(args) && !/\?\s*\{\s*effects/.test(args)
          if (!always) wrong.push(`${relative(ROOT, file)}:${text.slice(0, match.index).split('\n').length}`)
        }
      }
    }
    expect(wrong, `${wrong.length} lugares que criam o fogo e a fumaça dos móveis fora do game-vfx:\n${wrong.join('\n')}`).toEqual([])
  })
})
