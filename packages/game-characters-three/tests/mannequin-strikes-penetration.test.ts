import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createMannequin, penetrationsOf } from '../src/mannequin'
import { crossingTable, measureInterpenetration, unknownCrossings } from './helpers/interpenetration'
import type { Body } from './helpers/interpenetration'
import { LEG_PAIRS, ROW_BODIES, skinScene } from './helpers/mannequin-volumes'
import { GRID_ROW } from './helpers/mannequin-row'
import { mannequinMeasuresOf } from '../src/testing'

/**
 * The fighting guard, the blows that leave from it and the shove, on a man, a woman and a child (owner reports of 2026-12-15): skin never passes through skin and the feet never go
 * under the floor, in every frame of every strike animation of the catalogue (the guard held, the blow, the return: the cycle the room plays), through the interpenetration
 * harness for the legs and the floor and `penetrationsOf` for the arms and hands against the body. The legs' known crossing is the crotch skin that does not follow an abducted hip
 * (`mannequin-legs-floor.test.ts`): the staggered base abducts both hips, which that crossing does not reach, so nothing is known here.
 */
// the whole strikes category, the combinations among them: a new strike or combination is checked without anyone adding it here (a combination's blend between blows, the last
// blow's way back with the next arm loaded, is a pose no single strike has)
const STRIKES_CATEGORY = 'strikes'
const BODY_IDS = ['average_m', 'average_f', 'child']
const BODIES: readonly Body[] = ROW_BODIES.filter((body) => BODY_IDS.includes(body.id))
const RATE = 10
const FLOOR_TOLERANCE = 1e-6
const strikes = (skeleton: pure.Skeleton): readonly pure.DemoSequence[] => pure.bodyAnimationsOf(skeleton).filter((animation) => animation.category === STRIKES_CATEGORY)
const press = (body: Body, pair: readonly [string, string]): number => {
  const limb = (id: string): pure.LimbId => (id.startsWith('thigh') ? 'thigh' : 'shank')
  return pure.limbContactPressOf(body.skeleton.measures, limb(pair[0]), limb(pair[1]))
}

describe('strikes: skin through skin and feet through the floor', () => {
  it('the three bodies are in the grid', () => {
    expect(BODIES.map((body) => body.id).sort()).toEqual([...BODY_IDS].sort())
  })

  it('legs and feet: no skin in skin and nothing under the floor in any frame of any strike', () => {
    const rows = measureInterpenetration({
      bodies: BODIES,
      sequences: strikes,
      rate: RATE,
      scene: skinScene,
      pairs: [...LEG_PAIRS, ['footL', 'footR'], ['shankL', 'footR'], ['footL', 'shankR'], ['skin', 'floor']],
      tolerance: (body, pair) => (pair[1] === 'floor' ? FLOOR_TOLERANCE : press(body, [pair[0].startsWith('foot') ? 'shank' : pair[0], pair[1].startsWith('foot') ? 'shank' : pair[1]])),
    })
    if (process.env.STRIKES_TABLE) console.log(crossingTable(rows, 'b'))
    expect(unknownCrossings(rows, {})).toEqual([])
  }, 600_000)

  it('arms and hands: no vertex of an arm inside the body or the other arm in any frame of any strike', () => {
    const found: string[] = []
    for (const body of GRID_ROW.filter((entry) => BODY_IDS.includes(entry.id))) {
      const skeleton = pure.buildSkeleton(mannequinMeasuresOf(body))
      const mannequin = createMannequin(skeleton, { THREE })
      const posed = pure.createPosedSkeleton(skeleton)
      const pose = pure.createPose(skeleton)
      const chest = skeleton.measures.sections.torso.chest.height - skeleton.reference[skeleton.index.get('thoracic')! * 3 + 1]!
      for (const source of strikes(skeleton)) {
        const compiled = pure.compileSequence(skeleton, source)
        const frames = Math.ceil(source.duration * RATE)
        const worst = new Map<string, number>()
        for (let f = 0; f <= frames; f++) {
          pure.sampleSequence(compiled, f / RATE, pose)
          pure.poseSkeleton(skeleton, pose, posed)
          mannequin.apply(posed)
          for (const p of penetrationsOf(THREE, mannequin, chest, 0.002 + skeleton.measures.armRestPress)) worst.set(`${p.a} in ${p.b}`, Math.max(worst.get(`${p.a} in ${p.b}`) ?? 0, p.depth))
        }
        for (const [pair, depth] of worst) found.push(`${source.id} ${body.id} ${pair} ${(depth * 1000).toFixed(1)} mm`)
      }
      mannequin.dispose()
    }
    expect(found).toEqual([])
  }, 600_000)
})
