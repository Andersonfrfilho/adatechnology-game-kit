import { describe, expect, it } from 'vitest'
import type { Enclosure } from '@adatechnology/game-contracts'
import type { ParticleEffectRequest } from '../src'
import { bayBoxOf, bayEnclosure, buildVehicleItem, createVehicleDestructible, trackBayEnclosure, UNDER_LID, underLid } from '../src'
import { makeKit } from './helpers/kit'

/**
 * The smoke of the engine does not come through a shut hood (owner's report, 2026-12-01: "quando sai fumaça pelo capô ela atravessa a tampa"). The cause:
 * the plume was born over the engine bay, above the lid, and the bay was no closed space to the host's smoke (only the cabin was). Now what the engine
 * gives off is born under the hood and the bay is an enclosure: shut, it lets the smoke out by the seams, the cowl and the grille; open or gone, by the top.
 */
type Ticking = { _: { tickEmit(c: unknown, dt: number): void } }

function routedCar() {
  const requests: ParticleEffectRequest[] = []
  const kit = makeKit({ effects: () => ({ play: (request: ParticleEffectRequest) => void requests.push(request) }) })
  const item = buildVehicleItem(kit, 'proto')
  const d = createVehicleDestructible(kit, item.vehicle, { id: 'proto_bay', frame: item.root })
  const tick = (seconds: number): void => {
    for (let k = 0; k < seconds * 30; k++) (kit as unknown as Ticking)._.tickEmit(d.vehicle, 1 / 30)
  }
  return { requests, item, d, tick }
}

/** A world point in the enclosure's own frame. */
function local(e: Enclosure, p: readonly [number, number, number]): [number, number, number] {
  const [x, y, z, w] = e.orientation ?? [0, 0, 0, 1]
  const d = [p[0] - e.center[0], p[1] - e.center[1], p[2] - e.center[2]]
  const tx = 2 * (-y * d[2]! + z * d[1]!)
  const ty = 2 * (-z * d[0]! + x * d[2]!)
  const tz = 2 * (-x * d[1]! + y * d[0]!)
  return [d[0]! + w * tx + (-y * tz + z * ty), d[1]! + w * ty + (-z * tx + x * tz), d[2]! + w * tz + (-x * ty + y * tx)]
}
const inside = (e: Enclosure, p: readonly [number, number, number]): boolean => local(e, p).every((v, a) => Math.abs(v) <= e.halfSize[a]!)
/** The openings a point on the top face of the bay is in. */
const openAt = (e: Enclosure, x: number, z: number) => (e.openings ?? []).filter((o) => Math.abs(x - o.center[0]) <= o.halfSize[0] && Math.abs(e.halfSize[1] - o.center[1]) <= o.halfSize[1] && Math.abs(z - o.center[2]) <= o.halfSize[2])

describe('the engine bay holds the smoke under the hood', () => {
  it('a source over the bay gives its smoke off under the lid; one elsewhere stays where it is', () => {
    const bay = { x0: 0.6, x1: 1.8, floor: 0.4, top: 0.95, zw: 0.6 }
    const at = { x: 0, y: 0, z: 0 }
    expect(underLid(bay, { x: 1.2, y: 1.6, z: 0.1 }, at)).toBe(true)
    expect(at.x).toBeCloseTo(1.2, 9)
    expect(at.y).toBeCloseTo(0.95 - UNDER_LID, 9)
    expect(at.z).toBeCloseTo(0.1, 9)
    // a thing born with a body (a flame) is born with all of it under the lid, even when its source already is
    expect(underLid(bay, { x: 1.2, y: 0.8, z: 0.1 }, at, 0.4)).toBe(true)
    expect(at.y).toBeCloseTo(0.95 - UNDER_LID - 0.2, 9)
    // by a wall of the bay: off it by the scatter of the plume
    expect(underLid(bay, { x: 1.2, y: 1.6, z: 0.58 }, at)).toBe(true)
    expect(at.z).toBeLessThan(0.4)
    expect(underLid(bay, { x: 1.2, y: 0.97, z: 0.3 }, at)).toBe(true)
    expect(at.y).toBeCloseTo(0.95 - UNDER_LID, 9)
    // the radiator's steam, given off at the nose: behind the grille
    expect(underLid(bay, { x: 2.1, y: 1.0, z: 0 }, at)).toBe(true)
    expect(at.x).toBeLessThan(bay.x1)
    expect(at.x).toBeGreaterThan(bay.x0)
    // already under the lid, behind the firewall, beside the car, far over it, far ahead of it
    expect(underLid(bay, { x: 1.2, y: 0.6, z: 0 }, at)).toBe(false)
    expect(underLid(bay, { x: 0.2, y: 1.6, z: 0 }, at)).toBe(false)
    expect(underLid(bay, { x: 1.2, y: 1.6, z: 0.9 }, at)).toBe(false)
    expect(underLid(bay, { x: 1.2, y: 4, z: 0 }, at)).toBe(false)
    expect(underLid(bay, { x: 3, y: 1.0, z: 0 }, at)).toBe(false)
    expect(underLid(null, { x: 1.2, y: 1.6, z: 0 }, at)).toBe(false)
  })

  it('a shot engine, a boiling radiator and an engine on fire all give their smoke and flames off inside the bay, under the hood', () => {
    const car = routedCar()
    const bay = bayBoxOf(car.d.vehicle)!
    expect(bay).toBeTruthy()
    const shut = bayEnclosure(car.d)!
    const engine = car.d.partWorldCenter('engine')
    car.d.hit({ type: 'ballistic', point: engine, direction: [0, -1, 0], energy: 30000, caliber: 12.7 })
    // heated until the engine itself catches, and no longer: what burns beside the bay (a fender, a tyre) smokes outside it, as it should
    const kinds = (): string[] => (car.d.vehicle as unknown as { emitters: { kind: string }[] }).emitters.map((e) => e.kind)
    for (let i = 0; i < 200 && !kinds().includes('black'); i++) {
      car.d.hit({ type: 'fire', point: engine, part: 'engine', temperature: 900, radius: 0.1, duration: 0.1 })
      car.d.update!(0.1)
    }
    expect(kinds()).toContain('black')
    expect(car.d.status().burning).toEqual(['engine'])
    const sources = (car.d.vehicle as unknown as { emitters: { kind: string; p: { x: number; y: number; z: number } }[] }).emitters.filter((e) => e.kind !== 'exhaust')
    // the kit still places the engine's sources over the engine (some of them over the lid): where they give off is what changed
    expect(sources.some((e) => e.p.y > bay.top)).toBe(true)
    // each source is lit once, where it stands, and the host follows it (it may be lit while the engine heats: nothing is cleared)
    car.tick(4)
    // what was given off over the bay's footprint (the exhaust, a tyre on fire beside it and the fuel stain's fire are elsewhere)
    const engineSmoke = car.requests.filter((r) => {
      const at = local(shut, r.point)
      return Math.abs(at[0]) <= shut.halfSize[0] && Math.abs(at[2]) <= shut.halfSize[2]
    })
    // one lasting SDK fire or plume per source, not a sprite per puff
    expect(engineSmoke.length).toBeGreaterThanOrEqual(2)
    expect(car.requests.some((r) => r.effect === 'particle_glow' || r.effect === 'particle_puff')).toBe(false)
    // inside the closed space itself: under the lid and over the floor
    for (const r of engineSmoke) expect(inside(shut, r.point), `${r.effect} born at ${r.point.map((v) => v.toFixed(2)).join(' ')}`).toBe(true)
    // a flame is born at its full size: all of it under the lid, not only its middle (its tips showed through the hood)
    const flames = engineSmoke.filter((r) => r.effect === 'volumetric_fire')
    expect(flames.length).toBeGreaterThan(0)
    for (const r of flames) {
      const radius = r.values.radius!
      expect(local(shut, r.point)[1] + radius, `a flame ${radius.toFixed(2)} m wide born at ${r.point.map((v) => v.toFixed(2)).join(' ')}`).toBeLessThanOrEqual(shut.halfSize[1] + 1e-6)
    }
    expect(engineSmoke.some((r) => r.effect === 'volumetric_smoke')).toBe(true)
  })

  it('a shut hood closes the bay: the smoke leaves by the cowl, the seams and the grille, each only at its rate, and nowhere through the lid', () => {
    const car = routedCar()
    const e = bayEnclosure(car.d)!
    expect(e).toBeTruthy()
    const [hx, , hz] = e.halfSize
    // the middle of the lid and most of it: closed
    for (const x of [-0.5, 0, 0.5, 0.8]) for (const z of [-0.7, 0, 0.7]) expect(openAt(e, x * hx, z * hz), `lid at ${x} ${z}`).toEqual([])
    // the nose of the hood is sheet too: the grille is under it, on the lower half of the front wall (flames came out on top of the hood's front edge)
    expect(openAt(e, hx, 0), 'the front edge of the lid').toEqual([])
    const grille = (e.openings ?? []).filter((o) => o.center[0] === hx)
    expect(grille).toHaveLength(1)
    expect(grille[0]!.center[1] + grille[0]!.halfSize[1]).toBeLessThanOrEqual(1e-9)
    // the cowl across the width at the firewall, the two seams along the fenders: a gap that lets through at a rate, never a plain opening
    const cowl = openAt(e, -hx, 0)
    const seams = [openAt(e, 0, hz), openAt(e, 0, -hz)]
    expect(cowl).toHaveLength(1)
    for (const seam of seams) expect(seam).toHaveLength(1)
    for (const gap of [cowl[0]!, seams[0]![0]!, seams[1]![0]!]) expect(gap.rate).toBeGreaterThan(0)
    expect(cowl[0]!.rate!).toBeGreaterThan(seams[0]![0]!.rate!)
    // no opening lets everything through while the hood is shut
    expect((e.openings ?? []).every((o) => o.rate !== undefined)).toBe(true)
    expect(e.leak).toBeGreaterThan(0)
    expect(e.leak!).toBeLessThan(0.2)
  })

  it('a hood standing open, or torn off, leaves the whole top of the bay open; shut again, it closes', () => {
    const car = routedCar()
    const hood = car.d.model.parts.find((p) => p.role === 'hood')!
    const pivot = car.d.vehicle.vehicle.getObjectByName(hood.id)!
    const tracked = trackBayEnclosure(car.d, { frame: car.item.root })
    const shut = tracked.current()!
    expect(tracked.current()).toBe(shut)
    expect(tracked.changed).toBe(false)
    pivot.rotation.z = 0.9
    const open = tracked.current()!
    expect(tracked.changed).toBe(true)
    expect(openAt(open, 0, 0).some((o) => o.rate === undefined)).toBe(true)
    pivot.rotation.z = 0
    expect(openAt(tracked.current()!, 0, 0)).toEqual([])
    // torn off
    for (let i = 0; i < 40 && car.d.state().parts.find((p) => p.id === hood.id)!.status !== 'broken'; i++) {
      car.d.hit({ type: 'blunt', point: car.d.partWorldCenter(hood.id), part: hood.id, energy: 4e5, direction: [0, 1, 0] })
    }
    const gone = car.d.state()
    const lost = gone.parts.find((p) => p.id === hood.id)!.status === 'broken' || !(gone.groups[0] ?? []).includes(hood.id)
    expect(lost).toBe(true)
    expect(openAt(tracked.current()!, 0, 0).some((o) => o.rate === undefined)).toBe(true)
  })
})
