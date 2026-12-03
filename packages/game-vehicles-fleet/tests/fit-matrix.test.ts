import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { BodyMeasures, DoorOpening, FitResult, SeatSpace } from '@adatechnology/game-contracts'
import { fits } from '@adatechnology/game-vehicles'
import { describe, expect, it } from 'vitest'

import { cars, fleetVehicleIds } from '../src/index'

const CABIN_SPACES_FIXTURE = join(process.cwd(), 'tests/fixtures/cabin-spaces.json')
const FIT_MATRIX_FIXTURE = join(process.cwd(), 'tests/fixtures/fit-matrix.json')

const STATURES = [1.55, 1.8, 2.05] as const

/** Pure anthropometric derivation matching `@adatechnology/game-characters` `bodyMeasures` (ISO 7250-1 / NASA-STD-3000). */
const bodyMeasuresAt = (heightMetres: number, build = 1): BodyMeasures => ({
  heightMetres,
  build,
  seatedHeightMetres: Math.round(heightMetres * 0.52 * 10000) / 10000,
  seatedEyeHeightMetres: Math.round(heightMetres * 0.455 * 10000) / 10000,
  shoulderWidthMetres: Math.round(heightMetres * 0.26 * build * 10000) / 10000,
  thighLengthMetres: Math.round(heightMetres * 0.34 * 10000) / 10000,
  shinLengthMetres: Math.round(heightMetres * 0.305 * 10000) / 10000,
})

type RawRecordedSeat = {
  id: string
  role: SeatSpace['role']
  hipPoint: [number, number, number]
  headroomMetres: number | 'Infinity'
  legroomMetres: number | 'Infinity'
  widthMetres: number | 'Infinity'
  doorId?: string
}

type RawRecordedDoor = {
  id: string
  widthMetres: number | 'Infinity'
  heightMetres: number | 'Infinity'
}

type RawRecordedVehicle = {
  category: string
  seats: RawRecordedSeat[]
  doors: RawRecordedDoor[]
}

const toNum = (v: number | 'Infinity'): number => (v === 'Infinity' ? Number.POSITIVE_INFINITY : v)

const hydrateSeat = (raw: RawRecordedSeat): SeatSpace => {
  const base: SeatSpace = {
    id: raw.id,
    role: raw.role,
    hipPoint: raw.hipPoint,
    headroomMetres: toNum(raw.headroomMetres),
    legroomMetres: toNum(raw.legroomMetres),
    widthMetres: toNum(raw.widthMetres),
  }
  return raw.doorId !== undefined ? { ...base, doorId: raw.doorId } : base
}

const hydrateDoor = (raw: RawRecordedDoor): DoorOpening => ({
  id: raw.id,
  widthMetres: toNum(raw.widthMetres),
  heightMetres: toNum(raw.heightMetres),
})

type VehicleFitEntry = {
  category: string
  primarySeatId: string
  byHeight: Record<string, FitResult>
  allSeatsAt180: Record<string, FitResult>
}

describe('fleet fit matrix 3 bodies x 69 vehicles (Spec 012 T4.2, Criterion 4)', () => {
  it('evaluates 1.55 m, 1.80 m, and 2.05 m across all 69 fleet vehicles, fits 1.80 m in every passenger car, and matches fit-matrix.json', () => {
    const cabinSpaces = JSON.parse(readFileSync(CABIN_SPACES_FIXTURE, 'utf8')) as Record<string, RawRecordedVehicle>
    const bodies = Object.fromEntries(STATURES.map((h) => [h.toFixed(2), bodyMeasuresAt(h)]))

    const matrix: Record<string, VehicleFitEntry> = {}

    for (const id of fleetVehicleIds) {
      const rec = cabinSpaces[id]
      expect(rec, `missing cabin-spaces entry for ${id}`).toBeDefined()
      const seats = rec!.seats.map(hydrateSeat)
      const doors = rec!.doors.map(hydrateDoor)
      const doorById = new Map(doors.map((d) => [d.id, d]))
      const primary = seats.find((s) => s.role === 'driver' || s.role === 'pilot' || s.role === 'rider') ?? seats[0]!
      const primaryDoor = primary.doorId !== undefined ? doorById.get(primary.doorId) : doors[0]

      const byHeight: Record<string, FitResult> = {}
      for (const h of STATURES) {
        const key = h.toFixed(2)
        byHeight[key] = fits({ body: bodies[key]!, seat: primary, door: primaryDoor })
      }

      const allSeatsAt180: Record<string, FitResult> = {}
      for (const seat of seats) {
        const door = seat.doorId !== undefined ? doorById.get(seat.doorId) : doors[0]
        allSeatsAt180[seat.id] = fits({ body: bodies['1.80']!, seat, door })
      }

      matrix[id] = {
        category: rec!.category,
        primarySeatId: primary.id,
        byHeight,
        allSeatsAt180,
      }
    }

    // Criterion 4: 1.80 m fits in every passenger car (all 15 cars)
    for (const carId of cars) {
      expect(matrix[carId]?.byHeight['1.80'], `${carId} primary seat at 1.80 m`).toEqual({ fits: true })
      for (const [seatId, res] of Object.entries(matrix[carId]!.allSeatsAt180)) {
        if (seatId === 'driver' || seatId.startsWith('front_')) {
          expect(res, `${carId} front seat ${seatId} at 1.80 m`).toEqual({ fits: true })
        }
      }
    }

    // 1.55 m fits in the primary seat of all 69 vehicles
    for (const id of fleetVehicleIds) {
      expect(matrix[id]?.byHeight['1.55'], `${id} primary seat at 1.55 m`).toEqual({ fits: true })
    }

    // 2.05 m is rejected in low passenger cars (e.g. entry_hatch, v8_coupe, midsize_sedan) and armored tanks
    expect(matrix.entry_hatch?.byHeight['2.05']).toEqual({ fits: false, reason: 'head' })
    expect(matrix.v8_coupe?.byHeight['2.05']).toEqual({ fits: false, reason: 'head' })
    expect(matrix.battle_tank?.byHeight['2.05']).toEqual({ fits: false, reason: 'head' })
    expect(matrix.battle_tank?.byHeight['1.80']).toEqual({ fits: false, reason: 'head' })
    // 2.05 m fits in vans, buses, large SUVs and motorcycles
    expect(matrix.cargo_van?.byHeight['2.05']).toEqual({ fits: true })
    expect(matrix.city_bus?.byHeight['2.05']).toEqual({ fits: true })
    expect(matrix.large_suv?.byHeight['2.05']).toEqual({ fits: true })
    expect(matrix.commuter_motorcycle?.byHeight['2.05']).toEqual({ fits: true })

    if (process.env.UPDATE_FIT_MATRIX) {
      writeFileSync(FIT_MATRIX_FIXTURE, JSON.stringify(matrix, null, 2) + '\n')
      return
    }

    const recorded = JSON.parse(readFileSync(FIT_MATRIX_FIXTURE, 'utf8')) as Record<string, VehicleFitEntry>
    expect(matrix).toEqual(recorded)
  })
})
