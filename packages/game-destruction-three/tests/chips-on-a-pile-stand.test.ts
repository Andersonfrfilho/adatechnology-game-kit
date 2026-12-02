import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { FragmentSystem } from '../src/fragments'
import type { FragmentSystemOptions } from '../src/fragments'

const STEP = 1 / 60
const SETTLE = 4
const WATCH = 2
/** A chip that moved more than this (m) while watched is not at rest. */
const MOVED = 1e-3
/** Chips of the light physics: 1 cm to 19 cm long (from 20 cm a piece is a rigid body). */
const LENGTHS = [0.01, 0.03, 0.06, 0.12, 0.19]
/** Height (m) of the lump a chip lies on in the fading pile. */
const LUMP = 0.04

const chunk = (id: string, center: number[], size: number[]) => ({
  id, shape: 'slab', center, rotation: [0, 0, 0, 1], velocity: [0, 0, 0], angularVelocity: [0, 0, 0], size, material: 'wood', mass: 0.05,
})

const systemWith = (life: number | ((f: { id: string }) => number)) => {
  const scene = new THREE.Scene()
  const system = new FragmentSystem(THREE, { scene, gravity: 9.8, groundAt: () => 0, life } as unknown as FragmentSystemOptions)
  const look = system.materialFor('wood', 0x8a6a40, false)
  const drop = (id: string, center: number[], size: number[]): THREE.Mesh => system.spawn(chunk(id, center, size) as never, look, 'home', 100) as THREE.Mesh
  const run = (seconds: number, each?: () => void): void => {
    for (let t = 0; t < seconds - 1e-9; t += STEP) {
      system.update(STEP)
      each?.()
    }
  }
  return { system, drop, run }
}

/** Where the chip lies once at rest, and how far it moves while watched afterwards. */
const watch = (s: ReturnType<typeof systemWith>, chip: THREE.Mesh): { landed: THREE.Vector3; moved: number } => {
  s.run(SETTLE)
  const landed = chip.position.clone()
  s.run(WATCH)
  return { landed, moved: landed.distanceTo(chip.position) }
}

describe('a chip lying on several others stands when its centre is over where it touches them (as a body at rest does), at every size', () => {
  for (const length of LENGTHS) {
    const thick = Math.max(0.003, length * 0.1)
    it(`a chip ${length * 100} cm long across the gap between two others stays where it lands`, () => {
      const s = systemWith(0)
      // two supports, 0.3 of the chip's length apart under its middle: it is held by both ends, its centre over neither
      for (const side of [-1, 1]) s.drop(`under${side}`, [side * length * 0.45, thick / 2, 0], [length * 0.6, thick, length * 0.6])
      s.run(1)
      const chip = s.drop('chip', [0, thick * 1.5 + 0.002, 0], [length, thick, length * 0.4])
      const { landed, moved } = watch(s, chip)
      expect(Math.abs(landed.x)).toBeLessThan(MOVED)
      expect(landed.y).toBeGreaterThan(thick * 1.2)
      expect(moved).toBeLessThan(MOVED)
    })

    it(`a chip ${length * 100} cm long on three others around its centre stays where it lands`, () => {
      const s = systemWith(0)
      for (let k = 0; k < 3; k++) {
        const angle = (2 * Math.PI * k) / 3
        s.drop(`under${k}`, [Math.cos(angle) * length * 0.4, thick / 2, Math.sin(angle) * length * 0.4], [length * 0.3, thick, length * 0.3])
      }
      s.run(1)
      const chip = s.drop('chip', [0, thick * 1.5 + 0.002, 0], [length, thick, length])
      const { landed, moved } = watch(s, chip)
      expect(Math.hypot(landed.x, landed.z)).toBeLessThan(MOVED)
      expect(moved).toBeLessThan(MOVED)
    })

    it(`a chip ${length * 100} cm long with its centre past the end of the only one under it still goes over`, () => {
      const s = systemWith(0)
      s.drop('under', [0, thick / 2, 0], [length, thick, length])
      s.run(1)
      // it overlaps the one under by 0.3 of its length, its centre 0.2 of it past the edge
      const chip = s.drop('chip', [length * 0.7, thick * 1.5 + 0.002, 0], [length, thick, length])
      s.run(SETTLE)
      expect(new THREE.Box3().setFromObject(chip).min.y).toBeLessThan(thick * 0.5)
    })
  }
})

describe('a pile fades away from the top down: nothing lying on a chip drops when the chip goes', () => {
  for (const length of LENGTHS) {
    const thick = Math.max(0.003, length * 0.1)
    for (const order of ['together', 'bottom first'] as const) {
      it(`two chips ${length * 100} cm long, one on the other, made ${order}: the top one never falls while it is whole`, () => {
        const s = systemWith(2)
        // a lump under it, taller than a chip lying on the ground (and wide enough to stay on its base), so the one on top would have somewhere to fall
        const bottom = s.drop('bottom', [0, LUMP / 2, 0], [Math.max(length, 2 * LUMP), LUMP, Math.max(length * 0.5, LUMP)])
        if (order === 'bottom first') s.run(1)
        s.run(1)
        const top = s.drop('top', [0, LUMP + thick / 2 + 0.002, 0], [length * 0.8, thick, length * 0.4])
        s.run(1)
        const rest = top.position.y
        const whole = top.scale.clone()
        let lowest = rest
        // until both are gone, the top one is either whole and where it lay, or shrinking away
        s.run(8, () => {
          if (top.parent && top.scale.equals(whole)) lowest = Math.min(lowest, top.position.y)
        })
        expect(rest - lowest).toBeLessThan(MOVED)
        expect(bottom.parent).toBeNull()
        expect(top.parent).toBeNull()
      })
    }
  }
})
