/**
 * What the cabin's furniture is to a round: the seats (cloth over foam) and the trim (dashboard, steering wheel, console: plastic). The builders of the
 * interior mark every mesh they draw (`userData.cabin`); the destructible model makes one part of each kind from those meshes, and a ray that meets one
 * answers with that part. Without the mark a seat was no part at all: the ray went on to the bodywork behind it, or found the nearest steel box.
 */
import type { Object3D } from './three-types'

export type CabinPart = 'seat' | 'trim'

/**
 * The id and the material (ids of `game-destruction`) of the part each kind of cabin furniture becomes, the temperature it catches fire at (that
 * material's `thermal.ignitionC`: cloth 230 °C, plastic 400 °C) and the share of its mass that burns (a seat is a steel frame under foam and cloth).
 * Without an ignition temperature the upholstery never burnt: a car on fire kept its seats, and nothing gave smoke off inside the cabin.
 */
export const CABIN_PARTS: Readonly<Record<CabinPart, { readonly id: string; readonly material: string; readonly ignitionC: number; readonly fuelShare: number }>> = {
  seat: { id: 'seats', material: 'fabric', ignitionC: 230, fuelShare: 0.35 },
  trim: { id: 'dashboard', material: 'plastic', ignitionC: 400, fuelShare: 0.8 },
}

const CABIN_PART_IDS: ReadonlySet<string> = new Set(Object.values(CABIN_PARTS).map((p) => p.id))

/** The part id is one of the cabin's furniture (a round into it throws no sparks and rings no sheet). */
export const isCabinPartId = (id: string | undefined): boolean => id !== undefined && CABIN_PART_IDS.has(id)

/** Runs a builder of the interior and marks every node it added under `root` as that kind of cabin furniture. */
export function markCabin<T>(root: Object3D, part: CabinPart, build: () => T): T {
  const before = new Set<Object3D>()
  root.traverse((o) => before.add(o))
  const built = build()
  root.traverse((o) => {
    if (!before.has(o) && o.userData.cabin === undefined) o.userData.cabin = part
  })
  return built
}

/** The kind of cabin furniture a drawn node is, looking up to `root`. */
export function cabinPartOf(o: Object3D, root: Object3D): CabinPart | undefined {
  for (let q: Object3D | null = o; q && q !== root; q = q.parent) if (q.userData.cabin) return q.userData.cabin as CabinPart
  return undefined
}
