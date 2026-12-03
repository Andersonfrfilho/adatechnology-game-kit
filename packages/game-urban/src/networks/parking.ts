// Parking along the kerb: marked bays of a real size, where the traffic code (CTB art. 181) lets a car stand and where it does not. Pure: the bays are planned from what stands on the kerb, validated by
// rule (a bay in front of an inlet, a hydrant, a driveway, a crossing or near a corner is a violation with a stable code), and the parked cars are picked from a seed.

/** Real dimensions of a parallel bay and the clearances the rules ask, metres. */
export const PARKING_RULES = {
  bayLength: 5,
  bayWidth: 2.2,
  /** CTB art. 181: no parking within 5 m of the corner of a crossing street. */
  cornerClear: 5,
  /** In front of a hydrant, the bay keeps this far from it on each side. */
  hydrantClear: 1.5,
  /** In front of an inlet (boca de lobo) no bay stands: the grate's length and this margin on each side. */
  inletClear: 0.8,
  inletLength: 1,
  /** In front of a lowered kerb (guia rebaixada, a driveway) no bay stands; the margin on each side. */
  drivewayClear: 0.5,
  /** Before a pedestrian crossing. */
  crossingClear: 5,
  /** A motorcycle bay (CTB/CET practice): bikes standing across the kerb, rear wheel to it (`bikeLength`), then the painted word "MOTO" in the front of the bay. */
  motoBayDepth: 2.6,
  bikeLength: 2,
  /** The shortest motorcycle bay worth marking: three bikes. Longer than a car bay is never marked. */
  motoMinLength: 2.5,
  /** Kerb length one parked bike takes (0.8 to 1.0 m once the bay is split evenly). */
  bikePitch: 0.9,
} as const

export const PARKING_VIOLATION = {
  OVER_INLET: 'bay_over_inlet',
  AT_HYDRANT: 'bay_at_hydrant',
  AT_DRIVEWAY: 'bay_at_driveway',
  AT_CROSSING: 'bay_at_crossing',
  NEAR_CORNER: 'bay_near_corner',
  BAD_SIZE: 'bay_bad_size',
  OFF_STREET: 'bay_off_street',
  BIKE_IN_CAR_BAY: 'bike_in_car_bay',
  CAR_IN_MOTO_BAY: 'car_in_moto_bay',
} as const
export type ParkingViolationCode = (typeof PARKING_VIOLATION)[keyof typeof PARKING_VIOLATION]

export type KerbSide = 0 | 1
/** A car bay is parallel to the kerb; a moto bay is shallower and holds several bikes across it. Absent, a bay is for cars. */
export type BayKind = 'car' | 'moto'
export type ParkingBay = { readonly id: string; readonly side: KerbSide; readonly x0: number; readonly x1: number; readonly kind?: BayKind }
export const bayKindOf = (bay: ParkingBay): BayKind => bay.kind ?? 'car'

/** How many bikes a moto bay holds: one every `bikePitch` metres, evenly spread. */
export const bikeSlotsOf = (bay: ParkingBay, rules = PARKING_RULES): number => Math.max(1, Math.round((bay.x1 - bay.x0) / rules.bikePitch))
export type ParkingViolation = { readonly code: ParkingViolationCode; readonly bay: string; readonly detail: string }

/** What stands along a stretch of kerb: the street's ends are its corners. */
export type KerbObstacles = {
  readonly x0: number
  readonly x1: number
  readonly inlets: readonly { readonly x: number; readonly side: KerbSide }[]
  readonly hydrants: readonly { readonly x: number; readonly side: KerbSide }[]
  /** The lowered kerbs: the driveways of the lots, from x0 to x1. */
  readonly driveways: readonly { readonly x0: number; readonly x1: number; readonly side: KerbSide }[]
  readonly crossings: readonly { readonly x0: number; readonly x1: number }[]
  /** x of the crossing streets: their corners. */
  readonly corners?: readonly number[]
}

type Zone = { readonly x0: number; readonly x1: number; readonly code: ParkingViolationCode; readonly why: string }

/** The stretches of the kerb of a side where a bay may not stand, with the rule that says so. */
export function forbiddenZonesOf(obstacles: KerbObstacles, side: KerbSide, rules = PARKING_RULES): Zone[] {
  const zones: Zone[] = []
  const { x0, x1 } = obstacles
  zones.push({ x0: x0 - 1e3, x1: x0 + rules.cornerClear, code: PARKING_VIOLATION.NEAR_CORNER, why: 'end of the street' }, { x0: x1 - rules.cornerClear, x1: x1 + 1e3, code: PARKING_VIOLATION.NEAR_CORNER, why: 'end of the street' })
  for (const corner of obstacles.corners ?? []) zones.push({ x0: corner - rules.cornerClear, x1: corner + rules.cornerClear, code: PARKING_VIOLATION.NEAR_CORNER, why: `corner at ${corner}` })
  for (const inlet of obstacles.inlets) if (inlet.side === side) zones.push({ x0: inlet.x - rules.inletLength / 2 - rules.inletClear, x1: inlet.x + rules.inletLength / 2 + rules.inletClear, code: PARKING_VIOLATION.OVER_INLET, why: `inlet at ${inlet.x.toFixed(1)}` })
  for (const hydrant of obstacles.hydrants) if (hydrant.side === side) zones.push({ x0: hydrant.x - rules.hydrantClear, x1: hydrant.x + rules.hydrantClear, code: PARKING_VIOLATION.AT_HYDRANT, why: `hydrant at ${hydrant.x.toFixed(1)}` })
  for (const way of obstacles.driveways) if (way.side === side) zones.push({ x0: way.x0 - rules.drivewayClear, x1: way.x1 + rules.drivewayClear, code: PARKING_VIOLATION.AT_DRIVEWAY, why: `driveway ${way.x0.toFixed(1)}..${way.x1.toFixed(1)}` })
  for (const crossing of obstacles.crossings) zones.push({ x0: crossing.x0 - rules.crossingClear, x1: crossing.x1 + rules.crossingClear, code: PARKING_VIOLATION.AT_CROSSING, why: `crossing ${crossing.x0.toFixed(1)}` })
  return zones
}

/**
 * Marks the bays of one side: free stretches of the kerb filled with whole car bays from their start, none where a rule forbids. What a stretch has left (or a whole stretch too short for a car, or the last car bay of
 * a long run when nothing is left) becomes a motorcycle bay, as long as the rules that forbid a bay at that spot are not broken: only the car's length is waived.
 */
export function planBays(obstacles: KerbObstacles, side: KerbSide, rules = PARKING_RULES): ParkingBay[] {
  const zones = forbiddenZonesOf(obstacles, side, rules).sort((a, b) => a.x0 - b.x0)
  const free: [number, number][] = []
  let cursor = obstacles.x0
  for (const zone of zones) {
    if (zone.x0 > cursor) free.push([cursor, zone.x0])
    cursor = Math.max(cursor, zone.x1)
  }
  if (cursor < obstacles.x1) free.push([cursor, obstacles.x1])
  const bays: ParkingBay[] = []
  const add = (x0: number, x1: number, kind: BayKind): void => void bays.push({ id: `${kind === 'moto' ? 'moto' : 'bay'}:${side}:${bays.length}`, side, x0, x1, ...(kind === 'moto' ? { kind } : {}) })
  for (const [from, to] of free) {
    const whole = Math.floor((to - from + 1e-9) / rules.bayLength)
    const left = to - (from + whole * rules.bayLength)
    const hasMotoEnd = left >= rules.motoMinLength - 1e-9
    const cars = !hasMotoEnd && whole >= 3 ? whole - 1 : whole
    for (let index = 0; index < cars; index++) add(from + index * rules.bayLength, from + (index + 1) * rules.bayLength, 'car')
    const motoFrom = from + cars * rules.bayLength
    const motoTo = Math.min(to, motoFrom + rules.bayLength)
    if (motoTo - motoFrom >= rules.motoMinLength - 1e-9) add(motoFrom, motoTo, 'moto')
  }
  return bays
}

/** Every rule a bay breaks, found independently of how the bays were planned. */
export function validateBays(bays: readonly ParkingBay[], obstacles: KerbObstacles, rules = PARKING_RULES): ParkingViolation[] {
  const found: ParkingViolation[] = []
  for (const bay of bays) {
    const length = bay.x1 - bay.x0
    const isBadSize = bayKindOf(bay) === 'moto' ? length < rules.motoMinLength - 1e-6 || length > rules.bayLength + 1e-6 : Math.abs(length - rules.bayLength) > 1e-6
    if (isBadSize) found.push({ code: PARKING_VIOLATION.BAD_SIZE, bay: bay.id, detail: `${length.toFixed(2)} m long` })
    if (bay.x0 < obstacles.x0 || bay.x1 > obstacles.x1) found.push({ code: PARKING_VIOLATION.OFF_STREET, bay: bay.id, detail: `${bay.x0.toFixed(1)}..${bay.x1.toFixed(1)}` })
    for (const zone of forbiddenZonesOf(obstacles, bay.side, rules)) if (bay.x0 < zone.x1 - 1e-9 && bay.x1 > zone.x0 + 1e-9) found.push({ code: zone.code, bay: bay.id, detail: zone.why })
  }
  return found
}

export type ParkedCar = { readonly bay: string; readonly ref: string; /** Offset along the bay (from its middle) and the turn, small, for a car that is not placed by a ruler. */ readonly along: number; readonly yaw: number; /** A motorcycle: parked only in moto bays. */ readonly isBike: boolean }

const hashOf = (text: string): number => {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return (h >>> 0) / 4294967296
}

/** A model to park, plain or with the weight it has against the others (a mix by the kind of district); `bike` marks a motorcycle, which stands only in moto bays. */
export type ParkedChoice = string | { readonly ref: string; readonly weight: number; readonly bike?: boolean }

type Weighted = { readonly ref: string; readonly weight: number }
const pickFrom = (choices: readonly Weighted[], roll: number): string => {
  let pick = roll * choices.reduce((sum, choice) => sum + choice.weight, 0)
  return (choices.find((choice) => (pick -= choice.weight) < 0) ?? choices[choices.length - 1]!).ref
}

/** Some of the bays hold a car, the same ones for the same seed: `share` of them, a model each from `refs` (by weight when it has one). Moto bays hold bikes, one per slot, only models marked `bike`. */
export function parkedCarsOf({ bays, seed, share, refs }: { readonly bays: readonly ParkingBay[]; readonly seed: number | string; readonly share: number; readonly refs: readonly ParkedChoice[] }): ParkedCar[] {
  const choices = refs.map((choice) => (typeof choice === 'string' ? { ref: choice, weight: 1, bike: false } : { bike: false, ...choice }))
  const carChoices = choices.filter((choice) => !choice.bike)
  const bikeChoices = choices.filter((choice) => choice.bike)
  const bikeShare = Math.min(1, share + 0.3)
  return bays.flatMap((bay): ParkedCar[] => {
    if (bayKindOf(bay) === 'moto') return bikesOf({ bay, seed, share: bikeShare, choices: bikeChoices })
    if (carChoices.length === 0 || hashOf(`${seed}|${bay.id}|take`) >= share) return []
    return [{ bay: bay.id, ref: pickFrom(carChoices, hashOf(`${seed}|${bay.id}|ref`)), along: (hashOf(`${seed}|${bay.id}|along`) - 0.5) * 0.4, yaw: (hashOf(`${seed}|${bay.id}|yaw`) - 0.5) * 0.06, isBike: false }]
  })
}

function bikesOf({ bay, seed, share, choices }: { readonly bay: ParkingBay; readonly seed: number | string; readonly share: number; readonly choices: readonly Weighted[] }): ParkedCar[] {
  if (choices.length === 0) return []
  const slots = bikeSlotsOf(bay)
  const pitch = (bay.x1 - bay.x0) / slots
  return Array.from({ length: slots }, (_, slot): ParkedCar[] => {
    const key = `${seed}|${bay.id}|${slot}`
    if (hashOf(`${key}|take`) >= share) return []
    return [{ bay: bay.id, ref: pickFrom(choices, hashOf(`${key}|ref`)), along: (slot + 0.5) * pitch - (bay.x1 - bay.x0) / 2 + (hashOf(`${key}|along`) - 0.5) * 0.1, yaw: (hashOf(`${key}|yaw`) - 0.5) * 0.3, isBike: true }]
  }).flat()
}

/** Every bike in a car bay and every car in a moto bay: a violation each, found independently of how they were parked. */
export function validateParked(parked: readonly ParkedCar[], bays: readonly ParkingBay[]): ParkingViolation[] {
  const byId = new Map(bays.map((bay) => [bay.id, bay]))
  return parked.flatMap((car): ParkingViolation[] => {
    const bay = byId.get(car.bay)
    if (!bay) return []
    const kind = bayKindOf(bay)
    if (car.isBike && kind === 'car') return [{ code: PARKING_VIOLATION.BIKE_IN_CAR_BAY, bay: bay.id, detail: car.ref }]
    if (!car.isBike && kind === 'moto') return [{ code: PARKING_VIOLATION.CAR_IN_MOTO_BAY, bay: bay.id, detail: car.ref }]
    return []
  })
}
