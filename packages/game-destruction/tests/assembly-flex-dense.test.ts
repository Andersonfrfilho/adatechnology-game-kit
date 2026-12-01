import { describe, expect, it } from 'vitest'

import { assemblyFlex, MATERIALS } from '../src'
import type { AssemblyFlexInput, FlexJoint, FlexPart, MaterialDef } from '../src'
import { denseLinear, flexApart, FLEX_SAME } from './helpers/dense-linear'

const material = (id: string): MaterialDef => MATERIALS.find((m) => m.id === id)!
const OAK = material('wood_hard')
const part = (id: string, dims: [number, number, number], position: [number, number, number]): FlexPart => ({ id, material: OAK, dims, position, rotation: [0, 0, 0, 1], mass: OAK.density * dims[0] * dims[1] * dims[2] })
const joint = (a: string, b: string, kind: FlexJoint['kind']): FlexJoint => ({ a, b, kind, position: [0, 0, 0] })

/** A table of `boards` boards side by side on four legs: square and symmetric, so which feet hold is decided on ties. */
const table = (length: number, depth: number, boards: number): { parts: FlexPart[]; joints: FlexJoint[] } => {
  const parts: FlexPart[] = []
  const joints: FlexJoint[] = []
  for (let b = 0; b < boards; b++) parts.push(part(`board_${b}`, [length, 0.04, depth / boards], [0, 0.76, -depth / 2 + ((b + 0.5) * depth) / boards]))
  for (let b = 0; b + 1 < boards; b++) joints.push(joint(`board_${b}`, `board_${b + 1}`, 'screw'))
  for (const [i, [sx, sz]] of ([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).entries()) {
    parts.push(part(`leg_${i + 1}`, [0.05, 0.74, 0.05], [sx * (length / 2 - 0.06), 0.37, sz * (depth / 2 - 0.06)]))
    joints.push(joint(`leg_${i + 1}`, sz < 0 ? 'board_0' : `board_${boards - 1}`, 'screw'))
  }
  return { parts, joints }
}

/**
 * The frame's matrix became sparse (minimum degree, the feet last, only their rows factored again each round); nothing but the order of the sums changed, and which
 * feet hold is found on ties in a symmetric frame. So the same frames are solved with the dense matrix it had before and the two must tell the same thing.
 */
describe('the sparse matrix tells what the dense one told', () => {
  const cases: Array<[string, AssemblyFlexInput]> = []
  for (const [name, length, depth, boards] of [['long table', 4.4, 0.9, 6], ['short table', 1.6, 0.9, 6], ['square table', 1, 1, 4]] as const) {
    const made = table(length, depth, boards)
    cases.push([`${name}, whole`, made])
    for (let leg = 1; leg <= 4; leg++) cases.push([`${name}, leg ${leg} lost`, { ...made, lost: [`leg_${leg}`] }])
    cases.push([`${name}, leg 4 lost, 40 kg on the far end`, { ...made, lost: ['leg_4'], loads: [{ position: [-length / 2 + 0.2, 0.8, -depth / 2 + 0.2], mass: 40 }] }])
    cases.push([`${name}, two legs lost`, { ...made, lost: ['leg_3', 'leg_4'] }])
  }
  for (const [name, input] of cases) {
    it(name, () => {
      const sparse = assemblyFlex(input)
      const dense = assemblyFlex({ ...input, linear: denseLinear })
      expect(flexApart(sparse, dense, input.parts.map((p) => p.id))).toBeLessThan(FLEX_SAME)
    })
  }
})
