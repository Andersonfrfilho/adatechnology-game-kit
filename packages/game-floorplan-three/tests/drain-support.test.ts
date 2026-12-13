import { DRAIN_BORE, drainRunOf, insideSolid, sleevesOf } from '@adatechnology/game-floorplan-structure'
import { describe, expect, it } from 'vitest'

import { routingPlanOf } from '../src/construction-stages/installation-routes'
import type { HouseRecord } from '../src/kernel-types'
import { THREE, houseOf, planOf } from './helpers/houses'

const HOUSES = ['single_storey_a', 'townhouse', 'mid_modern_single_storey', 'budget_slab_house', 'mid_modern_townhouse', 'high_end_contemporary', 'budget_semi_detached'] as const
/** NBR 6118 13.2.5: the least concrete between an opening and the face of a beam, metres. */
const BEAM_COVER = 0.05

const built = (template: string, seed = 1) => houseOf(planOf(template, seed), {}, { quality: 'game', constructionStages: true, constructionLevel: 8 }).house

/** Every fixture's run of a house, with its bore. */
function runsOf(template: string, seed = 1) {
  const plan = planOf(template, seed) as unknown as HouseRecord
  const routing = routingPlanOf(plan)
  return {
    routing,
    runs: (plan.utilities?.plumbing?.points ?? []).flatMap((point) => {
      const run = drainRunOf(routing, point)
      return run ? [{ id: point.id, floor: point.floor, bore: DRAIN_BORE[point.kind]!, run }] : []
    }),
  }
}

describe('a drain out of the masonry is held by what it is fixed to, never by the ground nor by its gypsum', () => {
  it.each(HOUSES)('%s: each boxing is held by a wall of its storey or by the slab over it', (template) => {
    const house = built(template)
    const parts = house.structure.byId
    const wrong = house.structure.supports.filter((s) => s.part.startsWith('shaft:')).flatMap((s) => {
      const box = parts.get(s.part)!, on = parts.get(s.on)
      const holds = on && (((on.role === 'wall' || on.role === 'partition') && on.y0 < box.y1 && on.y1 > box.y0) || (on.role === 'slab' && on.y0 >= box.y0 && on.y0 - box.y1 < 0.05))
      return holds ? [] : [`${s.part} on ${s.on}`]
    })
    expect(wrong).toEqual([])
    for (const part of house.structure.parts.filter((p) => p.id.startsWith('shaft:'))) expect(house.structure.supports.some((s) => s.part === part.id), `${part.id} is held`).toBe(true)
  })

  it.each(HOUSES)('%s: each pipe in a boxing has its bracket in the wall or the slab', (template) => {
    const house = built(template)
    const boxed = house.structure.parts.filter((p) => p.id.startsWith('drain:sewer') && String(p.hostedIn).startsWith('shaft:'))
    const wrong = boxed.flatMap((p) => house.structure.supports.filter((s) => s.part === p.id && !s.on.startsWith('drain:')).filter((s) => !['wall', 'partition', 'slab'].includes(house.structure.byId.get(s.on)?.role ?? '')).map((s) => `${p.id} on ${s.on}`))
    expect(wrong).toEqual([])
    for (const p of boxed) expect(house.structure.supports.some((s) => s.part === p.id && ['wall', 'partition', 'slab'].includes(house.structure.byId.get(s.on)?.role ?? '')), `${p.id} is held`).toBe(true)
  })
})

describe('openings in the concrete (NBR 6118 13.2)', () => {
  it.each(HOUSES)('%s: every sleeve of a drain through a beam keeps 5 cm of concrete to its faces', (template) => {
    const { routing, runs } = runsOf(template)
    const thin: string[] = []
    for (const { id, bore, run } of runs) for (const sleeve of sleevesOf(routing.parts ?? [], run.points, bore)) {
      const part = routing.parts!.find((p) => p.id === sleeve.part)!
      if (part.role !== 'beam') continue
      const [x0, z0, x1, z1] = part.aabb as [number, number, number, number]
      const [across, low, high] = x1 - x0 >= z1 - z0 ? [sleeve.at[2], z0, z1] : [sleeve.at[0], x0, x1]
      const cover = Math.min(across - low, high - across) - sleeve.bore / 2
      if (cover < BEAM_COVER - 1e-3) thin.push(`${id} ${part.id} ${cover.toFixed(3)}`)
    }
    expect(thin).toEqual([])
  })

  it.each(HOUSES)('%s: where a drain goes down through a slab there is a sleeve, a hole in the concrete and in the part', (template) => {
    const house = built(template)
    const { routing, runs } = runsOf(template)
    house.setConstructionLevel?.(4)
    house.group.updateMatrixWorld(true)
    const frame = (house.groups as Record<string, THREE.Object3D>)['stage:2:frame']!
    const spec = house.structure.spec()
    let crossings = 0
    for (const { id, bore, run } of runs) for (let i = 0; i + 1 < run.points.length; i++) {
      const a = run.points[i]!, b = run.points[i + 1]!
      if (Math.abs(a[0] - b[0]) > 1e-4 || Math.abs(a[2] - b[2]) > 1e-4) continue
      for (const slab of routing.parts!.filter((p) => p.role === 'slab' && a[0] > p.aabb[0]! && a[0] < p.aabb[2]! && a[2] > p.aabb[1]! && a[2] < p.aabb[3]! && Math.min(a[1], b[1]) < p.y0 && Math.max(a[1], b[1]) > p.y0 + 0.02)) {
        crossings++
        expect(sleevesOf(routing.parts!, [a, b], bore).some((s) => s.part === slab.id), `${id} sleeve in ${slab.id}`).toBe(true)
        const ray = new THREE.Raycaster(frame.localToWorld(new THREE.Vector3(a[0], slab.y1 + 0.3, a[2])), new THREE.Vector3(0, -1, 0), 0, 0.3 + slab.y1 - slab.y0 + 0.01)
        expect(ray.intersectObject(frame, true).map((h) => h.distance), `${id} concrete of ${slab.id} is open`).toEqual([])
        const part = spec.parts.find((p) => p.id === slab.id)!
        const open = (part.apertures ?? []).some((ap) => Math.abs(part.position[0] + (ap.offset?.[0] ?? 0) - a[0]) < 0.02 && Math.abs(part.position[2] + (ap.offset?.[1] ?? 0) - a[2]) < 0.02 && ap.size[0] >= bore)
        expect(open, `${id} aperture in ${slab.id}`).toBe(true)
      }
    }
    if (planOf(template, 1).floors.length > 1) expect(crossings).toBeGreaterThan(0)
  })

  it.each(HOUSES)('%s: no drain runs level inside a slab: under it, in a boxing', (template) => {
    const { routing, runs } = runsOf(template)
    const inside: string[] = []
    for (const { id, run } of runs) for (let i = 0; i + 1 < run.points.length; i++) {
      const a = run.points[i]!, b = run.points[i + 1]!
      if (Math.abs(a[1] - b[1]) > 1e-4) continue
      if (routing.parts!.some((p) => p.role === 'slab' && a[1] > p.y0 - 0.01 && a[1] < p.y1 && Math.max(a[0], b[0]) > p.aabb[0]! && Math.min(a[0], b[0]) < p.aabb[2]! && Math.max(a[2], b[2]) > p.aabb[1]! && Math.min(a[2], b[2]) < p.aabb[3]!)) inside.push(`${id} at ${a[1].toFixed(3)}`)
    }
    expect(inside).toEqual([])
  })

  it.each(HOUSES)('%s: a level run over the ground goes into no wall, pillar nor beam', (template) => {
    const { routing, runs } = runsOf(template)
    const into: string[] = []
    for (const { id, bore, run } of runs) for (let i = 0; i + 1 < run.points.length; i++) {
      const a = run.points[i]!, b = run.points[i + 1]!
      if (Math.abs(a[1] - b[1]) > 1e-4 || a[1] < 0) continue
      for (const part of routing.parts!.filter((p) => ['wall', 'partition', 'column', 'beam'].includes(p.role))) if (insideSolid(a, b, bore, part)) into.push(`${id} in ${part.id}`)
    }
    expect(into).toEqual([])
  })

  it('every fixture that had a drain still has one', () => {
    for (const template of HOUSES) {
      const plan = planOf(template, 1) as unknown as HouseRecord
      const { runs } = runsOf(template)
      const wanted = (plan.utilities?.plumbing?.points ?? []).filter((p) => p.floor >= 0 && DRAIN_BORE[p.kind] !== undefined && (p.floor > 0 || !['flush', 'shower'].includes(p.kind)))
      expect(runs.length, template).toBe(wanted.length)
    }
  })
})
