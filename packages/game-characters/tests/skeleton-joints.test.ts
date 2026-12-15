import { describe, expect, it } from 'vitest'

import { ANTHROPOMETRY_REFERENCE } from '../src/index'
import { AXES_OF_KIND, JOINT_DEFS, jointDef } from '../src/skeleton/joints'
import type { Bound, JointDef } from '../src/skeleton/joints'

const byId = new Map(JOINT_DEFS.map((joint) => [joint.id, joint]))
const bounds = (joint: JointDef): readonly { readonly where: string; readonly bound: Bound }[] =>
  joint.axes.flatMap((axis) => [
    { where: `${joint.id}.${axis.name}.min`, bound: axis.min },
    { where: `${joint.id}.${axis.name}.max`, bound: axis.max },
  ])
const citedRow = (cite: string): { valueDeg: number } | undefined => {
  const [source, key] = cite.split(':') as [string, string]
  const [joint, motion] = key.split('.') as [string, string]
  return ANTHROPOMETRY_REFERENCE.ranges.find((row) => row.source === source && row.joint === joint && row.motion === motion)
}

describe('skeleton joints (spec 027 T1.1)', () => {
  it('has unique ids and every parent exists, parents before children, no cycles', () => {
    expect(new Set(JOINT_DEFS.map((joint) => joint.id)).size).toBe(JOINT_DEFS.length)
    const seen = new Set<string>()
    for (const joint of JOINT_DEFS) {
      if (joint.parent !== null) expect(seen.has(joint.parent), `${joint.id} comes before its parent ${joint.parent}`).toBe(true)
      seen.add(joint.id)
    }
    expect(JOINT_DEFS.filter((joint) => joint.parent === null).map((joint) => joint.id)).toEqual(['pelvis'])
  })

  it('has every joint of the design table', () => {
    const wanted = ['pelvis', 'lumbar', 'thoracic', 'neck', 'head', 'jaw']
    for (const side of ['L', 'R']) {
      for (const base of ['eye', 'clavicle', 'shoulder', 'elbow', 'forearm', 'wrist', 'hip', 'knee', 'ankle', 'toes', 'thumbCMC', 'thumbMCP', 'thumbIP']) wanted.push(`${base}${side}`)
      for (const finger of ['index', 'middle', 'ring', 'little']) for (const phalanx of ['MCP', 'PIP', 'DIP']) wanted.push(`${finger}${phalanx}${side}`)
    }
    for (const id of wanted) expect(byId.has(id), id).toBe(true)
    expect(JOINT_DEFS.length).toBe(wanted.length)
  })

  it('gives each kind its number of axes, unit and perpendicular within a joint', () => {
    for (const joint of JOINT_DEFS) {
      expect(joint.axes.length, joint.id).toBe(AXES_OF_KIND[joint.kind])
      for (const axis of joint.axes) expect(Math.hypot(...axis.axis), `${joint.id}.${axis.name}`).toBeCloseTo(1, 12)
      for (let i = 0; i < joint.axes.length; i++) {
        for (let j = i + 1; j < joint.axes.length; j++) {
          const a = joint.axes[i]!.axis
          const b = joint.axes[j]!.axis
          expect(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]), `${joint.id} axes ${i},${j}`).toBeLessThan(1e-12)
        }
      }
      for (const { where, bound } of bounds(joint)) expect(Number.isFinite(bound.deg), where).toBe(true)
    }
  })

  it('makes the right side an exact mirror of the left', () => {
    for (const left of JOINT_DEFS.filter((joint) => joint.side === 'L')) {
      const right = jointDef(left.id.slice(0, -1) + 'R')!
      expect(right.kind).toBe(left.kind)
      expect(right.parent).toBe(left.parent === null ? null : left.parent.endsWith('L') ? `${left.parent.slice(0, -1)}R` : left.parent)
      left.axes.forEach((axis, i) => {
        const mirrored = right.axes[i]!
        expect(mirrored.name).toBe(axis.name)
        expect(mirrored.axis).toEqual([axis.axis[0], -axis.axis[1], -axis.axis[2]])
        expect(mirrored.min).toEqual(axis.min)
        expect(mirrored.max).toEqual(axis.max)
      })
    }
  })

  it('gives every range end a source or flags it as an estimate with a reason', () => {
    for (const joint of JOINT_DEFS) {
      for (const { where, bound } of bounds(joint)) {
        const flagged = 'cite' in bound || 'neutral' in bound || ('estimate' in bound && bound.estimate.length > 10)
        expect(flagged, where).toBe(true)
      }
    }
  })

  it('takes every cited number from the row it names', () => {
    for (const joint of JOINT_DEFS) {
      for (const { where, bound } of bounds(joint)) {
        if (!('cite' in bound)) continue
        const row = citedRow(bound.cite)
        expect(row, `${where} cites ${bound.cite}`).toBeDefined()
        expect(Math.abs(bound.deg), where).toBe(row!.valueDeg)
      }
    }
  })

  it('splits a cited total between joints without losing a degree', () => {
    const sums = new Map<string, number>()
    for (const joint of JOINT_DEFS) {
      for (const { bound } of bounds(joint)) if ('sumCite' in bound && bound.sumCite) sums.set(bound.sumCite, (sums.get(bound.sumCite) ?? 0) + Math.abs(bound.deg))
    }
    expect(sums.size).toBeGreaterThan(0)
    for (const [cite, sum] of sums) {
      const row = citedRow(cite)
      expect(row, cite).toBeDefined()
      // each cited motion is shared by the min and max of one axis, so a symmetric motion is counted on both ends
      const symmetric = /lateralFlexion|rotation/.test(cite)
      expect(symmetric ? sum / 2 : sum, cite).toBe(row!.valueDeg)
    }
  })
})
