import { describe, expect, it } from 'vitest'

import materialsJson from '../../game-destruction/src/data/materials.json'
import { ARROW_SHAFTS, ArrowQuiver, arrowImpact, arrowResistance, arrowShaft, arrowShaftOfCaliber, createArsenal, spineOf } from '../src'
import type { ArrowImpact, ArrowShaftDef, ArrowTargetMaterial, Vec3 } from '../src'

// An arrow that strikes is left lodged, glanced off intact, bent or broken by the physics of the blow: the force the struck stuff (game-destruction's materials, the real data)
// resists the point with against what the shaft's wall carries, and the energy across the face against what the shaft stores before it gives.

const MATERIALS: ReadonlyMap<string, ArrowTargetMaterial> = new Map((materialsJson as ArrowTargetMaterial[]).map((material) => [material.id, material]))
const material = (id: string): ArrowTargetMaterial => MATERIALS.get(id)!
const arsenal = createArsenal()
const round = (caliberId: string): { energy: number; mass: number; speed: number; table: Readonly<Record<string, number>> } => {
  const load = arsenal.loadOf(caliberId)
  return { energy: load.energy, mass: load.grams / 1000, speed: load.speed, table: load.penetration as Readonly<Record<string, number>> }
}
const FACE: Vec3 = [0, 0, 1]
/** A strike at `angleDeg` off the face's normal, at `share` of the muzzle speed. */
const strike = (caliberId: string, stuff: string, options: { angleDeg?: number; share?: number; shaft?: ArrowShaftDef } = {}): ArrowImpact => {
  const r = round(caliberId)
  const angle = ((options.angleDeg ?? 0) * Math.PI) / 180
  const resistance = arrowResistance({ table: r.table, energy: r.energy, material: material(stuff), softReference: material('wood_hard') })
  return arrowImpact({ shaft: options.shaft ?? arrowShaftOfCaliber(caliberId)!, mass: r.mass, speed: r.speed * (options.share ?? 1), direction: [Math.sin(angle), 0, -Math.cos(angle)], normal: FACE, resistance })
}

describe('arrow shafts are real ones', () => {
  it('each tube shows the spine its maker publishes from its section and modulus', () => {
    for (const shaft of ARROW_SHAFTS) {
      if (shaft.spineIn === undefined) continue
      expect(Math.abs(spineOf(shaft) - shaft.spineIn) / shaft.spineIn, shaft.id).toBeLessThan(0.08)
    }
  })

  it('the bow and the crossbow rounds have their shaft', () => {
    expect(arrowShaftOfCaliber('arrow')?.stuff).toBe('carbon')
    expect(arrowShaftOfCaliber('crossbow_bolt')?.stuff).toBe('aluminium')
    expect(arrowShaftOfCaliber('9x19')).toBeUndefined()
  })
})

describe('break, bend or stay whole by the stuff struck and the blow', () => {
  it('soft stuff keeps a carbon arrow whole and lodged, the point well in', () => {
    for (const stuff of ['wood_soft', 'wood_hard', 'plywood', 'soil', 'turf', 'foam', 'flesh_fruit']) {
      const hit = strike('arrow', stuff)
      expect(hit.outcome, stuff).toBe('lodged')
      expect(hit.depth, stuff).toBeGreaterThan(0.03)
    }
  })

  it('a full-power carbon arrow breaks on concrete, stone and steel, and its point comes off', () => {
    for (const stuff of ['concrete', 'stone', 'steel']) {
      const hit = strike('arrow', stuff)
      expect(hit.outcome, stuff).toBe('broken')
      expect(hit.tipOff, stuff).toBe(true)
      expect(hit.breakAt).toBeCloseTo(0.5)
    }
  })

  it('the energy decides on hard stuff: a spent carbon arrow springs off concrete whole (the bow its shaft buckles into holds about 20 J)', () => {
    expect(strike('arrow', 'concrete', { share: 1 }).outcome).toBe('broken')
    expect(strike('arrow', 'concrete', { share: 0.5 }).outcome).toBe('broken')
    expect(strike('arrow', 'concrete', { share: 0.4 }).outcome).toBe('glanced')
  })

  it('the angle decides: grazing concrete it glances off whole, and grazing earth it skips instead of sticking', () => {
    expect(strike('arrow', 'concrete', { angleDeg: 40 }).outcome).toBe('broken')
    expect(strike('arrow', 'concrete', { angleDeg: 70 }).outcome).toBe('glanced')
    expect(strike('arrow', 'soil', { angleDeg: 87 }).outcome).toBe('glanced')
    const off = strike('arrow', 'concrete', { angleDeg: 70 })
    expect(off.rebound[2], 'it leaves the face outward').toBeGreaterThan(0)
  })

  it('an aluminium bolt folds square into concrete and bends when it strikes it shallow', () => {
    expect(strike('crossbow_bolt', 'concrete').outcome).toBe('broken')
    const outcomes = new Set<string>()
    let bent: ArrowImpact | null = null
    for (let angle = 60; angle <= 85; angle += 0.5) {
      const hit = strike('crossbow_bolt', 'concrete', { angleDeg: angle })
      outcomes.add(hit.outcome)
      if (hit.outcome === 'bent') bent = hit
    }
    expect([...outcomes].sort()).toEqual(['bent', 'broken', 'glanced'])
    expect(bent!.kink).toBeGreaterThan(0)
    expect(bent!.spreadDeg).toBeGreaterThan(0)
    expect(bent!.tipOff).toBe(false)
    expect(strike('crossbow_bolt', 'wood_soft').outcome, 'a bolt stays whole in wood').toBe('lodged')
  })

  it('a cedar shaft breaks on brick where carbon stays whole (its point 15 mm in, not seated: it drops out)', () => {
    const cedar = arrowShaft('cedar_11_32')!
    expect(strike('arrow', 'brick').outcome).toBe('glanced')
    expect(strike('arrow', 'brick', { shaft: cedar }).outcome).toBe('broken')
    expect(strike('arrow', 'wood_soft', { shaft: cedar }).outcome).toBe('lodged')
  })
})

describe('the quiver takes recovered arrows back', () => {
  it('the last one put back is loosed first; a straight one keeps its aim, a bent one is thrown off within its kink', () => {
    const quiver = new ArrowQuiver(7)
    const aim: Vec3 = [0, 0, -1]
    quiver.put('crossbow_bolt', 4)
    quiver.put('crossbow_bolt', 0)
    expect(quiver.count('crossbow_bolt')).toBe(2)
    expect(quiver.bent('crossbow_bolt')).toBe(1)
    expect(quiver.loose('crossbow_bolt', aim)).toEqual(aim)
    const off = quiver.loose('crossbow_bolt', aim)
    const angle = (Math.acos(-off[2]) * 180) / Math.PI
    expect(angle).toBeGreaterThan(0)
    expect(angle).toBeLessThanOrEqual(4 + 1e-9)
    expect(quiver.count('crossbow_bolt')).toBe(0)
    expect(quiver.loose('crossbow_bolt', aim), 'none left: the round flies its own aim').toEqual(aim)
  })

  it('bent bolts spread wider than straight ones over many shots', () => {
    const quiver = new ArrowQuiver(3)
    const aim: Vec3 = [0, 0, -1]
    let worst = 0
    for (let shot = 0; shot < 50; shot++) {
      quiver.put('crossbow_bolt', 3)
      const out = quiver.loose('crossbow_bolt', aim)
      worst = Math.max(worst, Math.acos(Math.min(1, -out[2])))
    }
    expect((worst * 180) / Math.PI).toBeGreaterThan(1.5)
  })

  it('keeps the points that came off', () => {
    const quiver = new ArrowQuiver()
    quiver.putPoint('arrow')
    quiver.putPoint('arrow')
    expect(quiver.points('arrow')).toBe(2)
    quiver.clear()
    expect(quiver.points('arrow')).toBe(0)
  })
})
