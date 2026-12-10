// docs/checklist-ajustes.md: a rocket fired at the sky at 90° never came back. Without the air it climbed for half a minute (an AT4 to 4 km) and the generic 20 s
// self-destruct set it off up there, out of sight. A launched round has to slow, turn and fall back on the ground, or go off in the air at its real self-destruct time.
import { describe, expect, it } from 'vitest'
import { createArsenal, sweepGround } from '../src'
import type { ExplosiveBody, ExplosiveEvent, SurfaceProbe, Use, Vec3 } from '../src'

const FRAME = 1 / 60
/** Seconds a round may fly at most: the test room drops a body still in flight after 60 s. */
const LONGEST_FLIGHT = 60
/** Metres a round may climb at most: the highest of these rounds with the air, straight up, is under 2 km. */
const HIGHEST = 2500
/** The public self-destruct of the rounds that have one: the PG-7V goes off after about 4.5 s of flight (about 920 m). The others have none. */
const REAL_SELF_DESTRUCT: Readonly<Record<string, number>> = { rpg_7: 4.5 }
const ROCKETS = ['rpg_7', 'm72_law', 'at4', 'carl_gustaf_m4']
const ANGLES = [90, 80, 60]

const arsenal = createArsenal({ rules: { faults: false, startSafe: false } })
const LAUNCHERS = [...arsenal.weapons.values()].filter((def) => def.action.kind === 'launcher' && def.action.projectile).map((def) => def.id)
const flatGround: SurfaceProbe = (from, to) => sweepGround(from, to, () => 0)

const fire = (weaponId: string, degrees: number): ExplosiveBody => {
  const radians = (degrees * Math.PI) / 180
  const direction: Vec3 = [0, Math.sin(radians), -Math.cos(radians)]
  const use = arsenal
    .create(weaponId)
    .trigger([0, 1.5, 0], direction, 0, false)
    .uses.find((one): one is Extract<Use, { kind: 'throw' }> => one.kind === 'throw')
  const body = use ? arsenal.explosiveBody(use) : undefined
  if (!body) throw new Error(`${weaponId} launched no explosive`)
  return body
}

type Flight = { readonly top: number; readonly end: Extract<ExplosiveEvent, { type: 'detonate' }> | undefined }

const flyOut = (body: ExplosiveBody): Flight => {
  let top = body.position[1]
  for (let t = 0; t < LONGEST_FLIGHT * 2 && !body.done; t += FRAME) {
    const end = body.step(FRAME, flatGround).find((event): event is Extract<ExplosiveEvent, { type: 'detonate' }> => event.type === 'detonate')
    top = Math.max(top, body.position[1])
    if (end) return { top, end }
  }
  return { top, end: undefined }
}

const expectComesDown = (weaponId: string, degrees: number): Flight => {
  const flight = flyOut(fire(weaponId, degrees))
  const label = `${weaponId} at ${degrees}°: top ${flight.top.toFixed(0)} m, ends at ${flight.end?.at.toFixed(2)} s, ${flight.end?.detonation.cause} at y ${flight.end?.detonation.point[1].toFixed(1)} m`
  console.info(label)
  expect(flight.end, label).toBeDefined()
  const { at, cause, point } = flight.end!.detonation
  expect(at, label).toBeLessThan(LONGEST_FLIGHT)
  expect(flight.top, label).toBeLessThan(HIGHEST)
  const selfDestruct = REAL_SELF_DESTRUCT[weaponId]
  if (selfDestruct !== undefined && cause === 'timer') {
    expect(at, label).toBeCloseTo(selfDestruct, 1)
    return flight
  }
  expect(cause, label).toBe('impact')
  expect(point[1], label).toBeCloseTo(0, 3)
  return flight
}

describe('a rocket fired up comes back: it slows, turns and falls on the ground, or goes off in the air at its real self-destruct', () => {
  for (const weaponId of ROCKETS) {
    for (const degrees of ANGLES) {
      it(`${weaponId} at ${degrees}°`, () => {
        const flight = expectComesDown(weaponId, degrees)
        // a round with a real self-destruct goes off at it when it is still up there; the others end on the ground
        if (REAL_SELF_DESTRUCT[weaponId] !== undefined) expect(flight.end!.detonation.cause).toBe('timer')
      })
    }
  }

  it('every launcher of the catalogue, at every angle', () => {
    expect(LAUNCHERS).toEqual(expect.arrayContaining(ROCKETS))
    for (const weaponId of LAUNCHERS) for (const degrees of ANGLES) expectComesDown(weaponId, degrees)
  })
})
