import { describe, expect, it } from 'vitest'
import { createDestruction } from '../src'
import type { DestructibleSpec, JointSpec, PartSpec } from '../src'

/** A timber beam laid on three posts on a slab: its two end posts, keyed `left` and `right` when `keyed`, and one in the middle that is never needed. */
const beamOnPosts = (keyed: boolean): DestructibleSpec => {
  const post = (id: string, x: number): PartSpec => ({ id, material: 'wood_hard', shape: { kind: 'box', size: [0.1, 2, 0.1] }, position: [x, 1.15, 0], structure: { role: 'column' } })
  const parts: PartSpec[] = [
    { id: 'slab', material: 'concrete', shape: { kind: 'box', size: [5, 0.15, 1] }, position: [0, 0.075, 0], structure: { role: 'foundation' }, anchored: true },
    post('post_left', -2), post('post_middle', 0), post('post_right', 2),
    { id: 'beam', material: 'wood_hard', shape: { kind: 'box', size: [4.2, 0.15, 0.1] }, position: [0, 2.225, 0], structure: { role: 'beam' } },
  ]
  const on = (a: string, b: string, required?: string): JointSpec => ({ a, b, kind: 'nail', bears: 'a_on_b', ...(keyed && required ? { required } : {}) })
  const joints = [on('post_left', 'slab'), on('post_middle', 'slab'), on('post_right', 'slab'), on('beam', 'post_left', 'left'), on('beam', 'post_middle'), on('beam', 'post_right', 'right')]
  return { parts, joints }
}

/** Breaks `part` with one blow and lets the world settle; whether the beam is still up. */
const beamStandsAfterLosing = (spec: DestructibleSpec, part: string): boolean => {
  const world = createDestruction({ seed: 1 })
  const id = world.add(spec)
  const collapsed = new Set<string>()
  world.on('*', (event) => {
    if (event.type === 'collapse') for (const p of event.parts) collapsed.add(p)
  })
  world.hitPart(id, part, { type: 'blunt', point: spec.parts.find((p) => p.id === part)!.position, energy: 5e6, radius: 0.05, source: 'test' })
  for (let t = 0; t < 10; t += 0.1) world.update(0.1)
  return !collapsed.has('beam') && world.part(id, 'beam')!.status !== 'broken'
}

describe('a part that needs its supports (`JointSpec.required`)', () => {
  it('stands whole while every support it needs is there', () => {
    expect(beamStandsAfterLosing(beamOnPosts(true), 'post_middle')).toBe(true)
  })

  it('comes down when it loses one it needs, though another support still holds it', () => {
    expect(beamStandsAfterLosing(beamOnPosts(true), 'post_left')).toBe(false)
    // without the keys any support left holds it, as before
    expect(beamStandsAfterLosing(beamOnPosts(false), 'post_left')).toBe(true)
  })
})
