import { INSPECTION_MAX_DEPTH, JOINT_GAP, MANHOLE_SIZE, SEWER_RUN } from '../utilities/sewer-run'
import type { SewerBox, SewerNetwork, SewerPipe, SewerPoint } from '../utilities/sewer-network'
import { STRUCTURAL_VIOLATION } from './codes'
import type { StructuralViolation } from './codes'

const EPSILON = 1e-6
/** The joint of a branch is on the collector within a millimetre. */
const TOUCH = 1e-3
const JUNCTION_ANGLE = Math.PI / 4
const ANGLE_TOLERANCE = (1 * Math.PI) / 180
/** NBR 8160: a pipe under 100 mm falls 2 %, from 100 mm 1 %. */
const minimumFallOf = (bore: number): number => (bore < SEWER_RUN.bore - EPSILON ? SEWER_RUN.fall.branch : SEWER_RUN.fall.main)

const flat = (a: SewerPoint, b: SewerPoint): number => Math.hypot(b[0] - a[0], b[2] - a[2])

/** The distance from `point` to the segment `a`-`b`, all three axes. */
function distanceToSegment(point: SewerPoint, a: SewerPoint, b: SewerPoint): number {
  const along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
  const lengthSquared = along[0] ** 2 + along[1] ** 2 + along[2] ** 2
  const share = lengthSquared < EPSILON ? 0 : Math.max(0, Math.min(1, ((point[0] - a[0]) * along[0] + (point[1] - a[1]) * along[1] + (point[2] - a[2]) * along[2]) / lengthSquared))
  return Math.hypot(a[0] + along[0] * share - point[0], a[1] + along[1] * share - point[1], a[2] + along[2] * share - point[2])
}

/** The angle between two plan directions, radians. */
function angleBetween(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b)))))
}

const directionOf = (a: SewerPoint, b: SewerPoint): readonly [number, number] => [b[0] - a[0], b[2] - a[2]]

function boxViolations(boxes: readonly SewerBox[]): StructuralViolation[] {
  return boxes.flatMap((box, index): StructuralViolation[] => {
    const where = `${box.kind} box ${index} at [${box.u}, ${box.v}]`
    if (box.kind === 'manhole') return box.size < MANHOLE_SIZE - EPSILON ? [{ code: STRUCTURAL_VIOLATION.SEWER_BOX_TOO_DEEP, part: where, message: `a poço de visita is at least ${MANHOLE_SIZE} m across (NBR 8160); this one is ${box.size} m` }] : []
    if (-box.bottom <= INSPECTION_MAX_DEPTH + EPSILON) return []
    return [{ code: STRUCTURAL_VIOLATION.SEWER_BOX_TOO_DEEP, part: where, message: `an inspection box is at most ${INSPECTION_MAX_DEPTH} m deep (NBR 8160), deeper takes a poço de visita; this one's floor is ${(-box.bottom).toFixed(2)} m down` }]
  })
}

function fallViolations(pipes: readonly SewerPipe[]): StructuralViolation[] {
  return pipes.flatMap((pipe, index) =>
    pipe.points.slice(1).flatMap((to, step): StructuralViolation[] => {
      const from = pipe.points[step]!
      const length = flat(from, to)
      const minimum = minimumFallOf(pipe.bore)
      if (length < TOUCH || (from[1] - to[1]) / length >= minimum - EPSILON) return []
      return [{ code: STRUCTURAL_VIOLATION.SEWER_FALL_BELOW_MINIMUM, part: `${pipe.role} ${index} stretch ${step}`, message: `falls ${(((from[1] - to[1]) / length) * 100).toFixed(2)} %, under the ${minimum * 100} % NBR 8160 asks of a ${pipe.bore * 1000} mm pipe` }]
    }),
  )
}

function junctionViolations({ pipes, boxes }: SewerNetwork): StructuralViolation[] {
  const collector = pipes.find((pipe) => pipe.role === 'collector')
  if (!collector) return []
  const stretches = collector.points.slice(1).map((to, step) => [collector.points[step]!, to] as const)
  const joints = pipes.flatMap((pipe, index) => (pipe.role === 'branch' ? [{ index, end: pipe.points[pipe.points.length - 1]! }] : []))
  return pipes.flatMap((pipe, index): StructuralViolation[] => {
    if (pipe.role !== 'branch') return []
    const part = `branch ${index} (${pipe.drain?.kind ?? 'drain'} at [${pipe.drain?.u}, ${pipe.drain?.v}])`
    const end = pipe.points[pipe.points.length - 1]!
    const crowded = joints.find((other) => other.index < index && Math.abs(other.end[2] - end[2]) < JOINT_GAP - EPSILON)
    if (crowded) return [{ code: STRUCTURAL_VIOLATION.SEWER_ILLEGAL_JUNCTION, part, message: `joins the collector less than ${JOINT_GAP} m from branch ${crowded.index}'s joint: the two 45 degree legs lie one over the other or cross at a point` }]
    const joined = stretches.find(([a, b]) => distanceToSegment(end, a, b) <= TOUCH)
    if (!joined) return [{ code: STRUCTURAL_VIOLATION.SEWER_BRANCH_DISCONNECTED, part, message: `ends at [${end.map((value) => value.toFixed(3)).join(', ')}], off the collector's axis` }]
    const hasBox = boxes.some((box) => box.kind !== 'floor_drain' && Math.hypot(box.u - end[0], box.v - end[2]) <= box.size / 2)
    if (hasBox) return []
    const angle = angleBetween(directionOf(pipe.points[pipe.points.length - 2]!, end), directionOf(...joined))
    if (Math.abs(angle - JUNCTION_ANGLE) <= ANGLE_TOLERANCE) return []
    return [{ code: STRUCTURAL_VIOLATION.SEWER_ILLEGAL_JUNCTION, part, message: `meets the collector at ${((angle * 180) / Math.PI).toFixed(1)} degrees with no inspection box: NBR 8160 asks a 45 degree junction in the flow's direction, or a box` }]
  })
}

function turnViolations({ pipes, boxes }: SewerNetwork): StructuralViolation[] {
  const collector = pipes.find((pipe) => pipe.role === 'collector')
  if (!collector) return []
  return collector.points.slice(1, -1).flatMap((corner, step): StructuralViolation[] => {
    const turn = angleBetween(directionOf(collector.points[step]!, corner), directionOf(corner, collector.points[step + 2]!))
    const hasBox = boxes.some((box) => box.kind !== 'floor_drain' && Math.hypot(box.u - corner[0], box.v - corner[2]) <= box.size / 2)
    if (turn <= ANGLE_TOLERANCE || hasBox) return []
    return [{ code: STRUCTURAL_VIOLATION.SEWER_TURN_WITHOUT_BOX, part: `collector at [${corner[0]}, ${corner[2]}]`, message: 'the collector turns with no inspection box (NBR 8160)' }]
  })
}

/**
 * What a house sewer as drawn (`sewerNetworkOf`) gets wrong by NBR 8160: boxes no deeper than 1,00 m unless a poço de visita, every branch ending on the collector's axis and joining it at 45 degrees
 * in the flow's direction (or at a box), the falls, and a box at every turn. An empty list is a sewer an engineer would sign.
 */
export function validateSewer(network: SewerNetwork): StructuralViolation[] {
  return [...boxViolations(network.boxes), ...fallViolations(network.pipes), ...junctionViolations(network), ...turnViolations(network)]
}
