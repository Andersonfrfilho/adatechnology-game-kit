import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src'

const bodyOf = (stature: number): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex: 'female', age: 30, build: 1, muscularity: 'medium' }))
const clipOf = (skeleton: pure.Skeleton, id: string) => pure.bodyAnimationsOf(skeleton).find((animation) => animation.id === id)!
const numbersOf = ({ times, poses, slopes = [] }: pure.CompiledSequence): number[] => [times, ...poses, ...slopes].flatMap((values) => [...values])

describe('the clips shared by like bodies', () => {
  it.each(['side_run', 'walk', 'crouch_walk', 'jump'])('%s: the same as compiled for the body alone, and compiled once', (id) => {
    const one = bodyOf(1.63), other = bodyOf(1.63)
    const shared = pure.sharedSequence(one, clipOf(one, id))
    expect(numbersOf(shared)).toEqual(numbersOf(pure.compileSequence(one, clipOf(one, id))))
    expect(pure.sharedSequence(other, clipOf(other, id))).toBe(shared)
  })

  it('a body of other measures, or another clip by the same name, has its own', () => {
    const one = bodyOf(1.63), tall = bodyOf(1.8)
    const walk = clipOf(one, 'walk')
    const shared = pure.sharedSequence(one, walk)
    expect(pure.sharedSequence(tall, clipOf(tall, 'walk'))).not.toBe(shared)
    expect(pure.sharedSequence(one, { ...walk, keys: walk.keys.map((key, i) => (i === 3 ? { ...key, angles: { ...key.angles, 'kneeL.flexion': 14 } } : key)) })).not.toBe(shared)
  })

  it('legs brought by the page are taken instead of solved', () => {
    const body = bodyOf(1.71)
    const alone = numbersOf(pure.compileSequence(body, clipOf(body, 'side_step')))
    // solved for a body of these measures by another page, handed over as text
    pure.sharedSequence(body, clipOf(body, 'side_step'))
    const text = pure.writeClipLegs()
    const marked = JSON.parse(text) as [string, [number[], number[][]]][]
    for (const [, [, values]] of marked) values[0]![0]! += 0.25
    pure.readClipLegs(JSON.stringify(marked))
    const taken = numbersOf(pure.sharedSequence(body, { ...clipOf(body, 'side_step'), name: { en: 'again', 'pt-BR': 'outra vez' } } as never))
    expect(Math.max(...taken.map((value, i) => Math.abs(value - alone[i]!)))).toBeGreaterThan(0.2)
    pure.readClipLegs(text)
    const back = numbersOf(pure.sharedSequence(body, { ...clipOf(body, 'side_step'), name: { en: 'third', 'pt-BR': 'terceira' } } as never))
    expect(Math.max(...back.map((value, i) => Math.abs(value - alone[i]!)))).toBeLessThan(1e-5)
  })
})
