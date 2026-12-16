import { convexHull, restsOver } from './support-hull'
import type { PlanePoint } from './support-hull'

export interface TrussLeg {
  readonly id: string
  readonly at: readonly [number, number]
  readonly anchored: boolean
  readonly active: boolean
}

export interface TrussBay {
  readonly id: string
  readonly legs: readonly string[]
  readonly diagonals: readonly string[]
  readonly activeDiagonals: readonly string[]
  readonly minDiagonals?: number
  readonly upperParts: readonly string[]
}

export interface TrussMember {
  readonly id: string
  readonly supports: readonly string[]
  readonly active: boolean
}

export interface TrussStabilityInput {
  readonly legs: readonly TrussLeg[]
  readonly bays: readonly TrussBay[]
  readonly centerOfMass?: readonly [number, number]
  readonly maxUnbracedBays?: number
  readonly minSupportLegs?: number
}

export interface TrussStabilityResult {
  readonly stable: boolean
  readonly overturning: boolean
  readonly buckledBays: readonly string[]
  readonly collapsedParts: readonly string[]
  readonly activeLegs: number
  readonly supportPolygon: readonly (readonly [number, number])[]
}

const PORTAL_SUPPORT_TOLERANCE = 0.05

function distanceToSegment2D(point: PlanePoint, a: PlanePoint, b: PlanePoint): number {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const lenSq = dx * dx + dz * dz
  if (lenSq <= 1e-12) return Math.hypot(point[0] - a[0], point[1] - a[1])
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / lenSq))
  return Math.hypot(point[0] - (a[0] + dx * t), point[1] - (a[1] + dz * t))
}

function isOverturning(activeLegs: readonly TrussLeg[], supportPolygon: readonly PlanePoint[], centerOfMass: readonly [number, number] | undefined, minSupportLegs: number): boolean {
  if (activeLegs.length < minSupportLegs) return true
  if (centerOfMass === undefined) return false
  const com: PlanePoint = [centerOfMass[0], centerOfMass[1]]
  if (activeLegs.length === 2) {
    const a = activeLegs[0]?.at
    const b = activeLegs[1]?.at
    return a === undefined || b === undefined || distanceToSegment2D(com, a, b) > PORTAL_SUPPORT_TOLERANCE
  }
  if (supportPolygon.length < 3) return true
  return !restsOver(com, activeLegs.map((leg) => leg.at), 0)
}

/** Evaluates stability, overturning, and bay buckling collapse for lattice towers and portal H-frames. */
export function checkTrussStability(input: TrussStabilityInput): TrussStabilityResult {
  const minSupportLegs = input.minSupportLegs ?? 2
  const maxUnbracedBays = input.maxUnbracedBays ?? 2
  const activeAnchoredLegs = input.legs.filter((leg) => leg.active && leg.anchored)
  const activeLegIds = new Set(activeAnchoredLegs.map((leg) => leg.id))
  const supportPolygonPoints: PlanePoint[] = activeAnchoredLegs.map((leg) => [leg.at[0], leg.at[1]])
  const supportPolygon = convexHull(supportPolygonPoints)
  const overturning = isOverturning(activeAnchoredLegs, supportPolygon, input.centerOfMass, minSupportLegs)

  const buckledBaysSet = new Set<string>()
  const collapsedPartsSet = new Set<string>()
  const unbracedRun: TrussBay[] = []

  for (const bay of input.bays) {
    const minDiag = bay.minDiagonals ?? 1
    const hasEnoughDiagonals = bay.activeDiagonals.length >= minDiag
    const hasAnyLeg = bay.legs.length === 0 || bay.legs.some((id) => activeLegIds.has(id))

    if (!hasEnoughDiagonals || !hasAnyLeg) {
      unbracedRun.push(bay)
    } else {
      unbracedRun.length = 0
    }

    if (unbracedRun.length >= maxUnbracedBays || !hasAnyLeg) {
      for (const failed of unbracedRun) {
        buckledBaysSet.add(failed.id)
        for (const part of failed.upperParts) collapsedPartsSet.add(part)
      }
      for (const part of bay.upperParts) collapsedPartsSet.add(part)
    }
  }

  if (overturning) {
    for (const bay of input.bays) {
      for (const part of bay.upperParts) collapsedPartsSet.add(part)
    }
  }

  const buckledBays = Array.from(buckledBaysSet)
  const collapsedParts = Array.from(collapsedPartsSet)
  return {
    stable: !overturning && buckledBays.length === 0,
    overturning,
    buckledBays,
    collapsedParts,
    activeLegs: activeAnchoredLegs.length,
    supportPolygon,
  }
}
