import { writeFileSync } from 'node:fs'

import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin, penetrationsOf } from '../src/mannequin'
import type { Penetration } from '../src/mannequin'
import { MANNEQUIN_ROW } from './helpers/mannequin-row'

/**
 * The arms and hands never pass through the body (spec 027, owner point): every vertex of the upper arms, forearms, palms and fingers is tested against every piece that is not
 * part of the same arm, as a point inside the lofted section of that piece (`penetrationsOf`), tolerance 2 mm plus the soft-tissue press of the resting arm. At rest on every body of the row and in every demo sequence on the
 * average man and woman, the fullest man and the child. `PENETRATION_TABLE=<file>` writes the markdown table at 60 Hz instead of asserting.
 */
const { bodyMeasuresOf, buildSkeleton, createPose, createPosedSkeleton, poseSkeleton, DEMO_SEQUENCES, compileSequence, sampleSequence } = pure
const FOUR = ['average_m', 'average_f', 'full_m', 'child'] as const
const skeletonOf = (id: string) => {
  const body = MANNEQUIN_ROW.find((entry) => entry.id === id)!
  return buildSkeleton(bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
}
const TOLERANCE = 0.002
/** The arms rest against the body pressing into its soft tissue (`armRestPress` of the measures, at most the declared share of the tissue of the two sides): that much, and the 2 mm, is no penetration. */
const toleranceOf = (skeleton: ReturnType<typeof skeletonOf>): number => TOLERANCE + skeleton.measures.armRestPress
/** The chest level in the thoracic piece's own frame (its node sits at the thoracic joint). */
const chestLevel = (skeleton: ReturnType<typeof skeletonOf>): number => skeleton.measures.sections.torso.chest.height - skeleton.reference[skeleton.index.get('thoracic')! * 3 + 1]!
const table = process.env.PENETRATION_TABLE
const RATE = table ? 60 : 12

describe('arms and hands through the body', () => {
  it.each(MANNEQUIN_ROW.map((body) => [body.id] as const))('has no penetration at rest on "%s"', (id) => {
    const skeleton = skeletonOf(id)
    const mannequin = createMannequin(skeleton, { THREE })
    const posed = createPosedSkeleton(skeleton)
    poseSkeleton(skeleton, createPose(skeleton), posed)
    mannequin.apply(posed)
    const found = penetrationsOf(THREE, mannequin, chestLevel(skeleton), toleranceOf(skeleton))
    const report = found.map((p) => `${p.a} in ${p.b} ${(p.depth * 1000).toFixed(1)} mm`)
    expect(report).toEqual([])
    mannequin.dispose()
  })

  it('has none in any frame of any demo sequence on four bodies', () => {
    const rows: string[] = []
    let count = 0
    const perSequence = new Map<string, number>()
    for (const id of FOUR) {
      const skeleton = skeletonOf(id)
      const mannequin = createMannequin(skeleton, { THREE })
      const posed = createPosedSkeleton(skeleton)
      const pose = createPose(skeleton)
      for (const source of DEMO_SEQUENCES) {
        const compiled = compileSequence(skeleton, source)
        const frames = Math.ceil(source.duration * RATE)
        for (let f = 0; f <= frames; f++) {
          sampleSequence(compiled, f / RATE, pose)
          poseSkeleton(skeleton, pose, posed)
          mannequin.apply(posed)
          const found: Penetration[] = penetrationsOf(THREE, mannequin, chestLevel(skeleton), toleranceOf(skeleton))
          for (const p of found) {
            count++
            perSequence.set(`${id} ${source.id}`, (perSequence.get(`${id} ${source.id}`) ?? 0) + 1)
            if (table) rows.push(`| ${source.id} | ${id} | ${f} (${(f / RATE).toFixed(2)} s) | ${p.a} | ${p.b} | ${(p.depth * 1000).toFixed(1)} |`)
          }
        }
      }
      mannequin.dispose()
    }
    if (table) {
      writeFileSync(table, `# Atravessamentos (braços e mãos contra o corpo)\n\nTolerância 2 mm; ${RATE} Hz; ${count} ocorrências (par por quadro). Profundidade: quão dentro da seção do outro segmento está o vértice mais fundo do braço/mão.\n\n| sequência | corpo | quadro | peça A | peça B | profundidade (mm) |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n`)
      return
    }
    expect([...perSequence.entries()].map(([k, v]) => `${k}: ${v}`)).toEqual([])
    expect(count).toBe(0)
  }, 600_000)
})
