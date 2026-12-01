// A body using a fixture standing (`AvatarUpdate.fixture`): peeing standing brings both hands together before the pelvis with the head down; working a plunger
// holds both hands on the handle before the body and pumps it down and up at the plunge use's pace. The body's sex comes from its spec.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three'

import { PLUNGE_STROKE_SECONDS, createPlayerAvatar } from '../src'
import type { PlayerAvatar } from '../src'

const hands = (avatar: PlayerAvatar): THREE.Vector3[] => {
  avatar.root.updateMatrixWorld(true)
  return (['R', 'L'] as const).map((side) => avatar.hand(side).getWorldPosition(new THREE.Vector3()))
}
const settle = (avatar: PlayerAvatar, state: Parameters<PlayerAvatar['update']>[1], seconds = 1): void => {
  for (let i = 0; i < seconds * 60; i++) avatar.update(1 / 60, state)
}

describe('a body using a fixture standing', () => {
  it('peeing standing: the hands come together before the pelvis, lower than the chest and in front of the body', () => {
    const avatar = createPlayerAvatar(THREE)
    settle(avatar, {})
    const [restR, restL] = hands(avatar)
    settle(avatar, { fixture: { pose: 'relieve_stand', time: 2, progress: 0.5 } })
    const [right, left] = hands(avatar)
    expect(right!.distanceTo(left!)).toBeLessThan(restR!.distanceTo(restL!) * 0.6)
    expect((right!.z + left!.z) / 2).toBeGreaterThan((restR!.z + restL!.z) / 2 + 0.08)
    expect((right!.y + left!.y) / 2).toBeLessThan(1.15)
    expect((right!.y + left!.y) / 2).toBeGreaterThan(0.7)
  })

  it('working a plunger: both hands before the body, pumping down and up a stroke at a time', () => {
    const avatar = createPlayerAvatar(THREE)
    const heights: number[] = []
    const apart: number[] = []
    // the first half second the body eases into the pose from rest
    for (let t = 0; t <= 0.5 + PLUNGE_STROKE_SECONDS * 2; t += 1 / 60) {
      avatar.update(1 / 60, { holding: true, fixture: { pose: 'plunge', time: 1 + t, progress: 0.5 } })
      if (t < 0.5) continue
      const [right, left] = hands(avatar)
      heights.push((right!.y + left!.y) / 2)
      apart.push(right!.distanceTo(left!))
    }
    expect(Math.max(...apart)).toBeLessThan(0.3)
    const swing = Math.max(...heights) - Math.min(...heights)
    expect(swing).toBeGreaterThan(0.05)
  })

  it('eases out at the end: the arms are back at rest when the use is over', () => {
    const avatar = createPlayerAvatar(THREE)
    settle(avatar, {})
    const rest = hands(avatar)[0]!.clone()
    settle(avatar, { fixture: { pose: 'relieve_stand', time: 8, progress: 1 } })
    expect(hands(avatar)[0]!.distanceTo(rest)).toBeLessThan(0.03)
  })

  it('says its sex from its spec', () => {
    expect(createPlayerAvatar(THREE).sex).toBe('male')
    expect(createPlayerAvatar(THREE, { spec: { fem: true } }).sex).toBe('female')
  })
})
