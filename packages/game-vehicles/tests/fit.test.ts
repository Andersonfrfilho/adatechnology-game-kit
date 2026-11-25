import type { BodyMeasures, DoorOpening, SeatSpace } from '@adatechnology/game-contracts'
import { describe, expect, it } from 'vitest'

import { ENTRY_DUCK_FACTOR, fits } from '../src/index'

const makeBody = (heightMetres: number, build = 1): BodyMeasures => ({
  heightMetres,
  build,
  seatedHeightMetres: heightMetres * 0.52,
  seatedEyeHeightMetres: heightMetres * 0.455,
  shoulderWidthMetres: heightMetres * 0.26 * build,
  thighLengthMetres: heightMetres * 0.34,
  shinLengthMetres: heightMetres * 0.305,
})

const BASE_SEAT: SeatSpace = {
  id: 'driver',
  role: 'driver',
  hipPoint: [-0.2, 0.45, -0.38],
  headroomMetres: 0.98,
  legroomMetres: 0.72,
  widthMetres: 0.56,
  doorId: 'door_front_left',
}

const BASE_DOOR: DoorOpening = {
  id: 'door_front_left',
  widthMetres: 0.85,
  heightMetres: 1.05,
}

describe('fits (Spec 012 T4.1, R7)', () => {
  it('accepts a 1.80 m reference adult in a standard car seat and door', () => {
    const body = makeBody(1.8)
    expect(fits({ body, seat: BASE_SEAT, door: BASE_DOOR })).toEqual({ fits: true })
  })

  it('rejects with reason "door" when shoulder width exceeds door width', () => {
    const body = makeBody(1.8, 1.4) // shoulderWidth = 0.6552 m
    const narrowDoor: DoorOpening = { id: 'hatch', widthMetres: 0.58, heightMetres: 1.1 }
    expect(fits({ body, seat: BASE_SEAT, door: narrowDoor })).toEqual({ fits: false, reason: 'door' })
  })

  it('rejects with reason "door" when ducked entry height exceeds door height', () => {
    const body = makeBody(2.05) // 2.05 * 0.44 = 0.902 m
    expect(2.05 * ENTRY_DUCK_FACTOR).toBeCloseTo(0.902, 4)
    const lowDoor: DoorOpening = { id: 'door_front_left', widthMetres: 0.7, heightMetres: 0.85 }
    expect(fits({ body, seat: BASE_SEAT, door: lowDoor })).toEqual({ fits: false, reason: 'door' })
  })

  it('rejects with reason "head" when seatedHeightMetres exceeds seat headroomMetres', () => {
    const tallBody = makeBody(2.05) // seatedHeight = 1.066 m > 0.98 m
    expect(fits({ body: tallBody, seat: BASE_SEAT, door: BASE_DOOR })).toEqual({ fits: false, reason: 'head' })
  })

  it('rejects with reason "legs" when thighLengthMetres exceeds seat legroomMetres', () => {
    const body = makeBody(1.8) // thigh = 0.612 m
    const tightLegSeat: SeatSpace = { ...BASE_SEAT, legroomMetres: 0.58 }
    expect(fits({ body, seat: tightLegSeat, door: BASE_DOOR })).toEqual({ fits: false, reason: 'legs' })
  })

  it('rejects with reason "shoulders" when shoulderWidthMetres exceeds seat widthMetres', () => {
    const broadBody = makeBody(1.8, 1.25) // shoulder = 0.585 m > 0.56 m, < 0.85 m door
    expect(fits({ body: broadBody, seat: BASE_SEAT, door: BASE_DOOR })).toEqual({ fits: false, reason: 'shoulders' })
  })

  it('accepts any body on an open seat with Infinity clearances and no door', () => {
    const giant = makeBody(2.5, 1.45)
    const openSeat: SeatSpace = {
      id: 'rider',
      role: 'rider',
      hipPoint: [-0.5, 0.9, 0],
      headroomMetres: Number.POSITIVE_INFINITY,
      legroomMetres: Number.POSITIVE_INFINITY,
      widthMetres: Number.POSITIVE_INFINITY,
    }
    expect(fits({ body: giant, seat: openSeat })).toEqual({ fits: true })
  })
})
