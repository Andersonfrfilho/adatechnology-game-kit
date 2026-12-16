import { checkTrussStability } from '@adatechnology/game-load-path'
import type { TrussBay, TrussLeg, TrussStabilityResult } from '@adatechnology/game-load-path'
import type { PartSpec, PartState, Vec3 } from './types'

export interface TrussPartInput {
  readonly spec: PartSpec
  readonly pos: Vec3
  readonly dims: Vec3
  readonly st: PartState
  readonly anchored: boolean
  readonly structural: boolean
}

export interface TrussJointInput {
  readonly ia: number
  readonly ib: number
  readonly bears: boolean | 'a_on_b' | 'b_on_a'
  readonly open: boolean
}

export interface TrussBayRuntime {
  readonly id: string
  readonly legIndices: readonly number[]
  readonly diagonalIndices: readonly number[]
  readonly activeDiagonalIndices: readonly number[]
  readonly upperIndices: readonly number[]
  readonly upperPartIds: readonly string[]
  readonly minDiagonals: number
}

export interface ObjectTrussEvaluation {
  readonly result: TrussStabilityResult
  readonly bays: readonly TrussBayRuntime[]
  readonly collapsedIndices: readonly number[]
}

const SAME_BAY_Y_TOLERANCE = 0.25
const MIN_PARENT_DROP_Y = 0.15
const MIN_BAY_HEIGHT = 0.4
const UPRIGHT_SLENDERNESS = 1.15

const isPartLost = (p: TrussPartInput): boolean =>
  p.st.status === 'broken' || p.st.status === 'melted' || p.st.status === 'ashes' || p.st.hp <= 0

/**
 * Evaluates structural truss stability (`@adatechnology/game-load-path`) for any `DestructibleSpec` containing
 * `structure.role === 'truss'` members: multi-leg base overturning and multi-bay bracing buckling.
 */
export function evaluateObjectTruss(params: {
  readonly parts: readonly TrussPartInput[]
  readonly joints: readonly TrussJointInput[]
  readonly reached: ReadonlySet<number>
  readonly carriersOf: (idx: number) => readonly number[]
  readonly out: ReadonlySet<number>
}): ObjectTrussEvaluation | null {
  const { parts, joints, reached, carriersOf, out } = params
  const hasTruss = parts.some((p) => p.spec.structure?.role === 'truss')
  if (!hasTruss) return null

  const n = parts.length
  const idxById = new Map<string, number>()
  const anchoredIndices: number[] = []
  const isOk = (i: number): boolean => parts[i]!.structural && !isPartLost(parts[i]!) && !out.has(i)

  for (let i = 0; i < n; i++) {
    const p = parts[i]!
    idxById.set(p.spec.id, i)
    if (p.anchored) anchoredIndices.push(i)
  }
  if (anchoredIndices.length === 0) return null

  const anchoredSet = new Set(anchoredIndices)

  const isActiveIndex = (i: number): boolean => !isPartLost(parts[i]!) && !out.has(i) && reached.has(i)

  // Determine which anchored supports currently carry at least one active reached structural member above.
  const activeChildrenOn = new Map<number, number>()
  for (const rIdx of reached) {
    if (!isOk(rIdx) || parts[rIdx]!.anchored) continue
    for (const cIdx of carriersOf(rIdx)) {
      if (parts[cIdx]!.anchored) activeChildrenOn.set(cIdx, (activeChildrenOn.get(cIdx) ?? 0) + 1)
    }
  }

  const legs: TrussLeg[] = anchoredIndices.map((fIdx) => {
    const f = parts[fIdx]!
    const role = f.spec.structure?.role
    const active =
      role === 'foundation'
        ? isActiveIndex(fIdx) && (activeChildrenOn.get(fIdx) ?? 0) > 0
        : isActiveIndex(fIdx)
    return {
      id: f.spec.id,
      at: [f.pos[0], f.pos[2]] as const,
      anchored: !isPartLost(f),
      active,
    }
  })

  // Build original static parent/child structure among all structural parts to extract upright column tiers vs leaf diagonals.
  const lowestNeighborY = new Array<number>(n).fill(Infinity)
  const highestNeighborY = new Array<number>(n).fill(-Infinity)
  const sameLevelNeighbors: number[][] = Array.from({ length: n }, () => [])

  for (const j of joints) {
    if (!j.bears) continue
    const pa = parts[j.ia]!
    const pb = parts[j.ib]!
    if (!pa.structural || !pb.structural) continue
    const ya = pa.pos[1]
    const yb = pb.pos[1]
    if (yb < lowestNeighborY[j.ia]!) lowestNeighborY[j.ia] = yb
    if (ya < lowestNeighborY[j.ib]!) lowestNeighborY[j.ib] = ya
    if (yb > highestNeighborY[j.ia]!) highestNeighborY[j.ia] = yb
    if (ya > highestNeighborY[j.ib]!) highestNeighborY[j.ib] = ya
    if (Math.abs(ya - yb) <= SAME_BAY_Y_TOLERANCE) {
      sameLevelNeighbors[j.ia]!.push(j.ib)
      sameLevelNeighbors[j.ib]!.push(j.ia)
    }
  }

  const uprightLegIndices: number[] = []
  const diagCandidates: number[] = []

  for (let i = 0; i < n; i++) {
    const p = parts[i]!
    if (p.spec.structure?.role !== 'truss' || p.anchored) continue
    const [dx, dy, dz] = p.dims
    const isUprightMember = dy >= Math.max(dx, dz) * UPRIGHT_SLENDERNESS && dy >= MIN_BAY_HEIGHT
    const hasLowerSupport = lowestNeighborY[i]! < p.pos[1] - MIN_PARENT_DROP_Y
    const hasUpperLoad = highestNeighborY[i]! > p.pos[1] + MIN_PARENT_DROP_Y
    if (isUprightMember && (hasLowerSupport || hasUpperLoad)) {
      uprightLegIndices.push(i)
    } else if (highestNeighborY[i]! <= p.pos[1] + SAME_BAY_Y_TOLERANCE) {
      diagCandidates.push(i)
    }
  }

  // Group upright legs by vertical tier height (clustering within SAME_BAY_Y_TOLERANCE).
  const sortedUpright = [...uprightLegIndices].sort((a, b) => parts[a]!.pos[1] - parts[b]!.pos[1])
  const tierGroups: number[][] = []
  let tierAnchorY = -Infinity
  for (const lIdx of sortedUpright) {
    const y = parts[lIdx]!.pos[1]
    if (tierGroups.length === 0 || Math.abs(y - tierAnchorY) > 0.4) {
      tierGroups.push([lIdx])
      tierAnchorY = y
    } else {
      tierGroups[tierGroups.length - 1]!.push(lIdx)
    }
  }
  const multiLegTiers = tierGroups.filter((members) => members.length >= 2)

  const bayMetas: TrussBayRuntime[] = []
  const bays: TrussBay[] = []

  // Trace original grounded anchor IDs reachable downward from any structural member so `bay.legs` names `TrussLeg.id`s.
  const structuralAdj: number[][] = Array.from({ length: n }, () => [])
  for (const j of joints) {
    if (!j.bears) continue
    if (!parts[j.ia]!.structural || !parts[j.ib]!.structural) continue
    structuralAdj[j.ia]!.push(j.ib)
    structuralAdj[j.ib]!.push(j.ia)
  }
  const origAnchorOf = new Array<number>(n).fill(-1)
  const bfsQueue: number[] = []
  for (const fIdx of anchoredIndices) {
    origAnchorOf[fIdx] = fIdx
    bfsQueue.push(fIdx)
  }
  for (let q = 0; q < bfsQueue.length; q++) {
    const cur = bfsQueue[q]!
    for (const nbr of structuralAdj[cur]!) {
      if (origAnchorOf[nbr] === -1 && parts[nbr]!.pos[1] >= parts[cur]!.pos[1] - SAME_BAY_Y_TOLERANCE) {
        origAnchorOf[nbr] = origAnchorOf[cur]!
        bfsQueue.push(nbr)
      }
    }
  }

  for (let t = 0; t < multiLegTiers.length; t++) {
    const legIndices = multiLegTiers[t]!
    const legSet = new Set(legIndices)
    let minY = Infinity
    let maxY = -Infinity
    for (const lIdx of legIndices) {
      const p = parts[lIdx]!
      minY = Math.min(minY, p.pos[1] - p.dims[1] * 0.5)
      maxY = Math.max(maxY, p.pos[1] + p.dims[1] * 0.5)
    }

    const diagonalIndices: number[] = []
    for (const dIdx of diagCandidates) {
      const d = parts[dIdx]!
      const joinedToTier = sameLevelNeighbors[dIdx]!.some((nbr) => legSet.has(nbr))
      const inBand = d.pos[1] >= minY - 0.1 && d.pos[1] <= maxY + 0.1
      if (joinedToTier || (inBand && !d.spec.id.includes('bridge') && !d.spec.id.includes('gantry'))) {
        diagonalIndices.push(dIdx)
      }
    }

    if (diagonalIndices.length === 0) continue

    const activeDiagonalIndices = diagonalIndices.filter((dIdx) => isActiveIndex(dIdx))
    const upperIndices: number[] = []
    const upperPartIds: string[] = []
    for (let i = 0; i < n; i++) {
      const p = parts[i]!
      if (p.anchored || !p.structural || isPartLost(p)) continue
      if (p.pos[1] >= minY - 0.05) {
        upperIndices.push(i)
        upperPartIds.push(p.spec.id)
      }
    }

    const bayId = `bay_${bayMetas.length + 1}`
    const baySupportLegIds = [...new Set(legIndices.map((i) => origAnchorOf[i]!).filter((fIdx) => fIdx >= 0 && anchoredSet.has(fIdx)).map((fIdx) => parts[fIdx]!.spec.id))]
    bayMetas.push({
      id: bayId,
      legIndices,
      diagonalIndices,
      activeDiagonalIndices,
      upperIndices,
      upperPartIds,
      minDiagonals: 1,
    })
    bays.push({
      id: bayId,
      legs: baySupportLegIds.length > 0 ? baySupportLegIds : legs.map((l) => l.id),
      diagonals: diagonalIndices.map((i) => parts[i]!.spec.id),
      activeDiagonals: activeDiagonalIndices.map((i) => parts[i]!.spec.id),
      minDiagonals: 1,
      upperParts: upperPartIds,
    })
  }

  // Superstructure XZ center of mass over all remaining non-lost non-foundation structural members.
  let totalMass = 0
  let sumX = 0
  let sumZ = 0
  for (let i = 0; i < n; i++) {
    const p = parts[i]!
    if (p.anchored || !p.structural || isPartLost(p)) continue
    const mass = Math.max(0.01, p.st.mass)
    totalMass += mass
    sumX += p.pos[0] * mass
    sumZ += p.pos[2] * mass
  }

  const minSupportLegs = legs.length <= 1 ? 1 : 2
  const centerOfMass: readonly [number, number] | undefined =
    minSupportLegs === 1 || totalMass <= 0 ? undefined : [sumX / totalMass, sumZ / totalMass]

  const result = checkTrussStability({
    legs,
    bays,
    ...(centerOfMass !== undefined ? { centerOfMass } : {}),
    maxUnbracedBays: 2,
    minSupportLegs,
  })

  const collapsedSet = new Set<number>()
  if (result.overturning) {
    for (let i = 0; i < n; i++) {
      const p = parts[i]!
      if (!p.anchored && p.structural && !isPartLost(p)) collapsedSet.add(i)
    }
  } else {
    for (const partId of result.collapsedParts) {
      const idx = idxById.get(partId)
      if (idx !== undefined && !parts[idx]!.anchored && !isPartLost(parts[idx]!)) {
        collapsedSet.add(idx)
      }
    }
  }

  return {
    result,
    bays: bayMetas,
    collapsedIndices: [...collapsedSet],
  }
}
