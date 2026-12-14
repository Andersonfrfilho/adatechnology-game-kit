import { crashVehicle } from '@adatechnology/game-vehicles'
import type { VehicleDestructible, VehicleKit } from '@adatechnology/game-vehicles'

/** The tear entries of the destructible (what a test walks the fleet through), shared by the guards of `tear-deferral` and `tear-one-job`. */
export const DT = 1 / 60
export type Ctx = { kit: VehicleKit; d: VehicleDestructible; act: (label: string, run: () => void) => void; update: (steps: number) => void; part: (role: string) => string | undefined }
export type Scenario = (c: Ctx) => void

const centre = (d: VehicleDestructible, id: string): [number, number, number] => d.partWorldCenter(id) as [number, number, number]

/** Hits a part until it is gone (`maxHits` calls at most), one `act` per call. */
function until(c: Ctx, id: string, maxHits: number, hit: () => void): void {
  for (let i = 0; i < maxHits && !c.d.detachedParts().includes(id); i++) {
    c.act('hit', hit)
    c.update(1)
  }
}

/** The tear entries: what the public surface of the destructible can do to a part, one scenario each. */
export const SCENARIOS: Record<string, Scenario> = {
  'hit explosive': (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (id) c.act('explosive hit', () => c.d.hit({ type: 'explosive', point: centre(c.d, id), energy: 400000, radius: 3 }))
    }
    c.update(60)
  },
  'update (fire to the tank)': (c) => {
    const tank = c.part('fuel_tank')
    if (!tank) return
    for (let i = 0; i < 1200 && !c.d.status().exploded; i++) {
      if (i % 10 === 0) c.act('flame', () => c.d.hit({ type: 'fire', point: centre(c.d, tank), radius: 0.6, temperature: 1500, duration: 0.5 }))
      c.update(1)
    }
    c.update(60)
  },
  'hit fire': (c) => {
    // the tank is brought to the edge, then the flames of the hit itself burst it: the call that tears is `hit`
    const tank = c.part('fuel_tank')
    if (!tank) return
    for (let i = 0; i < 200 && !c.d.status().exploded; i++) c.act('flame', () => c.d.hit({ type: 'fire', point: centre(c.d, tank), radius: 1, temperature: 1800, duration: 5 }))
    c.update(60)
  },
  'hit ballistic': (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (id) until(c, id, 200, () => c.d.hit({ type: 'ballistic', part: id, point: centre(c.d, id), direction: [0, -0.2, 1], energy: 60000, caliber: 20 }))
    }
    c.update(60)
  },
  'hit blunt': (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (id) until(c, id, 200, () => c.d.hit({ type: 'blunt', point: centre(c.d, id), energy: 90000, radius: 0.4, direction: [0, 0, 1] }))
    }
    c.update(60)
  },
  crash: (c) => {
    for (const role of ['door', 'lid']) {
      const id = c.part(role)
      if (!id) continue
      const at = centre(c.d, id)
      c.act('crash', () => void crashVehicle(c.d, { point: at, direction: [0, 0, 1], speed: 40, massKg: 1400, otherMassKg: Infinity, contactWidth: 1.5 }))
      c.update(1)
    }
    c.update(60)
  },
  'kit blast (afterBlast)': (c) => {
    const tank = c.part('fuel_tank')
    c.act('kit blast', () => c.kit.explode(c.d.vehicle, { delay: 0.6, skipBlastEffect: true, energy: 8e6, tank: tank ? centre(c.d, tank) : [0, 0.4, 0], mass: 1400 }))
    c.update(80)
  },
}

