import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { engine } from '@adatechnology/game-floorplan'
import { buriedSewerOf, rainRunOf } from '@adatechnology/game-floorplan-three'

import { createStreetSite } from '../src/frontage/street-site'
import { typologies } from './frontage-helpers'

type Vec = readonly [number, number, number]
type Pipe = { readonly id: string; readonly network: string; readonly a: Vec; readonly b: Vec; readonly radius: number }

const NETWORK_OF: Readonly<Record<string, string>> = { sewer_main: 'sewer', sewer_lateral: 'sewer', storm_gallery: 'storm', storm_lateral: 'storm', storm_gutter: 'storm', water_main: 'water', water_service: 'water' }

/** Closest distance between two segments (clamped, Ericson's closest points). */
function segmentDistance(p1: Vec, q1: Vec, p2: Vec, q2: Vec): number {
  const sub = (u: Vec, v: Vec): Vec => [u[0] - v[0], u[1] - v[1], u[2] - v[2]]
  const dot = (u: Vec, v: Vec): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2)
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r)
  const clamp = (v: number): number => Math.max(0, Math.min(1, v))
  let s: number, t: number
  if (a < 1e-12 && e < 1e-12) return Math.hypot(...r)
  if (a < 1e-12) { s = 0; t = clamp(f / e) } else {
    const c = dot(d1, r)
    if (e < 1e-12) { t = 0; s = clamp(-c / a) } else {
      const b = dot(d1, d2), denom = a * e - b * b
      s = denom > 1e-12 ? clamp((b * f - c * e) / denom) : 0
      t = (b * s + f) / e
      if (t < 0) { t = 0; s = clamp(-c / a) } else if (t > 1) { t = 1; s = clamp((b - c) / a) }
    }
  }
  const c1: Vec = [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s], c2: Vec = [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t]
  return Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2])
}

const lots = typologies().flatMap((template) => {
  const plan = engine.generate(template, { seed: 3, street: 'network' })
  const depth = Number(plan.d) || 10
  const group = new THREE.Group()
  group.position.set((Number(plan.w) || 10) / 2, 0, depth / 2)
  const site = createStreetSite()
  site.build({ THREE, scene: new THREE.Group(), houses: [{ group, plan, width: Number(plan.w) || 10, depth }], locale: 'pt-BR' })
  const street = site.drawn()
  const house = site.plan()?.lots[0]
  return street && house ? [{ template, plan, street, house }] : []
})

describe('pipes of different networks never touch', () => {
  it('lays a street lot for most typologies', () => expect(lots.length).toBeGreaterThanOrEqual(10))
  for (const { template, plan, street, house } of lots) {
    it(`${template}: house pipes and street pipes cross with the clearance`, () => {
      const hp = plan as unknown as Parameters<typeof buriedSewerOf>[0]
      const toWorld = (p: Vec): Vec => [house.house.x - p[0], p[1], house.house.z - p[2]]
      const mine: Pipe[] = []
      buriedSewerOf(hp).forEach((s, i) => mine.push({ id: `house sewer ${i}`, network: 'sewer', a: toWorld(s.a), b: toWorld(s.b), radius: 0.05 }))
      const storm = (hp.utilities?.connections ?? []).find((c) => c.network === 'storm')
      const front = hp.lot?.rect?.[1] ?? 0
      if (storm) {
        const run = rainRunOf(hp, { x: storm.at[0] + 2, z: front + 4 })
        for (let i = 1; i < run.length; i++) mine.push({ id: `house rain ${i}`, network: 'storm', a: toWorld(run[i - 1]!), b: toWorld(run[i]!), radius: 0.05 })
      }
      const theirs: Pipe[] = street.buried.pipes.map((pipe) => ({ id: pipe.id, network: NETWORK_OF[pipe.kind] ?? pipe.kind, a: pipe.from as Vec, b: pipe.to as Vec, radius: pipe.diameter / 2 }))
      const bad: string[] = []
      for (const m of mine) for (const o of theirs) {
        if (m.network === o.network) continue
        const clear = segmentDistance(m.a, m.b, o.a, o.b) - m.radius - o.radius
        if (clear < 0.2 - 1e-6) bad.push(`${m.id} ${JSON.stringify([m.a,m.b].map(q=>q.map(n=>+n.toFixed(2))))} x ${o.id} ${JSON.stringify([o.a,o.b].map(q=>q.map(n=>+n.toFixed(2))))} r${o.radius}: ${clear.toFixed(3)}`)
      }
      expect(bad.join(" | ")).toBe("")
    })
  }
})
