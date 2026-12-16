import { createDestruction } from '@adatechnology/game-destruction'
import type { DestructionEvent, PartSpec } from '@adatechnology/game-destruction'
import { coincidentFacesOf } from '@adatechnology/game-shapes-three'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

/**
 * The lumps of concrete a bar still grips (`expose` lumps) are drawn on bars that a blast bows across the section, onto the next bar's lumps (CLAUDE.md §13). Each
 * lump is drawn in from its block by a step that comes from where its bar lies in the section, so two lumps of bars next to each other, one carried onto the other,
 * never have a face on the same plane: along the member and across the face of the section, they are 2 mm or more apart.
 */
const CAGE = { material: 'steel', spacing: 0.1, diameter: 0.01 } as const
const RIFLE = { energy: 0.5 * 0.0097 * 850 * 850, caliber: 7.62, penetration: { concrete: 120 } }

const pillar = (id: string, y: number, extra: Partial<PartSpec> = {}): PartSpec => ({
  id,
  material: 'concrete',
  structure: { role: 'column' },
  reinforcement: { ...CAGE },
  units: { size: [0.1, 0.1, 0.1], bond: 'stack', mortar: 'concrete' },
  shape: { kind: 'box', size: [0.3, 1.2, 0.3] },
  position: [0, y, 0],
  ...extra,
})

type Lump = { center: readonly number[]; size: readonly number[] }

/** The lumps drawn on the bars of the lower stretch of a pillar of two after rifle rounds cut it (the last `expose` of each side of the cut). */
const lumpsAfterCut = (seed: number): Lump[] => {
  const world = createDestruction({ seed })
  world.add({ name: 'column', fixed: true, parts: [pillar('low', 0.6, { anchored: true }), pillar('high', 1.8)], joints: [{ a: 'high', b: 'low', kind: 'rebar' }] }, { id: 'c' })
  const events: DestructionEvent[] = []
  world.on('*', (e) => events.push(e))
  for (let round = 0; round < 600 && !events.some((e) => e.type === 'yield'); round++) world.shoot([-0.12 + (0.24 * ((round * 7) % 25)) / 24, 0.65, -3], [0, 0, 1], RIFLE.energy, RIFLE.caliber, 'test', { penetration: RIFLE.penetration })
  const last = new Map<string, Lump[]>()
  for (const e of events) if (e.type === 'expose') last.set(e.part, [...(e.lumps ?? [])])
  return [...last.values()].flat()
}

const box = (lump: Lump, shift: readonly number[] = [0, 0, 0]): THREE.Mesh => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(lump.size[0], lump.size[1], lump.size[2]), new THREE.MeshStandardMaterial())
  mesh.position.set(lump.center[0]! + shift[0]!, lump.center[1]! + shift[1]!, lump.center[2]! + shift[2]!)
  return mesh
}

describe('the lumps on the bars of a member', () => {
  it('a lump carried across the section onto the lump of the next bar shares no face with it', () => {
    let pairs = 0
    for (const seed of [3, 7, 11]) {
      const lumps = lumpsAfterCut(seed)
      expect(lumps.length, `seed ${seed}: no lump on the bars`).toBeGreaterThan(0)
      for (const a of lumps)
        for (const b of lumps) {
          if (a === b) continue
          // blocks of one band along the member, in rows next to each other across one axis of the section and in one line across the other
          const d = [0, 1, 2].map((k) => b.center[k]! - a.center[k]!)
          if (Math.abs(d[1]!) > 0.01) continue
          for (const [push, keep] of [[0, 2], [2, 0]] as const) {
            if (Math.abs(d[keep]!) > 0.01 || Math.abs(Math.abs(d[push]!) - 0.1) > 0.01) continue
            pairs++
            // a bow carries `a` most of the way onto `b` (3 cm short of it): the boxes overlap, side by side
            const shift = [0, 0, 0]
            shift[push] = d[push]! - Math.sign(d[push]!) * 0.03
            const root = new THREE.Group()
            root.add(box(a, shift), box(b))
            root.updateMatrixWorld(true)
            expect(coincidentFacesOf(root), `seed ${seed}: the lump at ${a.center.map((v) => v.toFixed(3))} bowed onto the one at ${b.center.map((v) => v.toFixed(3))}`).toEqual([])
          }
        }
    }
    expect(pairs, 'no two lumps of bars next to each other in one band').toBeGreaterThan(0)
  }, 120_000)
})
