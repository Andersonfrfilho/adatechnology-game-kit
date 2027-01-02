import { createRegionAim } from './aim-region'
import type { AimBody, AimRegion } from './aim-region'
import { bodyShellOf, depthIn } from './interaction/shell'
import type { Side } from './joints'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * What of a body a closed fist touches (owner, 2026-12-23: a fist drawn on somebody counts, though the point it was aimed at moved away): the part whose skin is nearest to any of the points of the fist,
 * within a tolerance, or none. The head, the trunk and the arms are the body's shell (`bodyShellOf`), whose hands end at the knuckles: the fingers, which a body holds open before its face, are a capsule for
 * each bone; the legs two tapering capsules each.
 */

const SIDES: readonly Side[] = ['L', 'R']
const FINGERS = ['index', 'middle', 'ring', 'little'] as const
const TORSO = { torso: true } as const
const HEAD = { head: true } as const
const TRUNK_REGIONS: readonly AimRegion[] = ['neck', 'chest', 'ribsL', 'ribsR', 'stomach', 'pelvis']
/** The order of the arms' capsules in the shell. */
const ARM_REGIONS: readonly AimRegion[] = ['upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR']
/** From this far outside the trunk the region touched is looked at, along the way to its axis, metres. */
const LOOK_FROM = 0.3

/** The joints of the closed fist of `hand` that may meet a skin (indices of the skeleton) and how thick the finger is round them, metres. */
export const fistPointsOf = (skeleton: Skeleton, hand: Side): { readonly joints: readonly number[]; readonly thick: number } => ({
  joints: FINGERS.flatMap((finger) => ['MCP', 'PIP', 'DIP'].map((name) => skeleton.index.get(`${finger}${name}${hand}`)!)),
  thick: skeleton.measures.sections.hand.fingerBreadth / 2,
})

/** The bones of the fingers of a hand, each from a joint to the next (indices of the skeleton). */
const fingerBones = new WeakMap<Skeleton, Readonly<Record<Side, readonly (readonly [number, number])[]>>>()
const bonesOf = (skeleton: Skeleton, side: Side): readonly (readonly [number, number])[] => {
  const known = fingerBones.get(skeleton)
  if (known) return known[side]
  const of = (hand: Side): (readonly [number, number])[] =>
    FINGERS.flatMap((finger) => [['MCP', 'PIP'], ['PIP', 'DIP']].map(([from, to]) => [skeleton.index.get(`${finger}${from}${hand}`)!, skeleton.index.get(`${finger}${to}${hand}`)!] as const))
  const both = { L: of('L'), R: of('R') }
  fingerBones.set(skeleton, both)
  return both[side]
}

export type StrikeTouch = { readonly region: AimRegion; /** Metres from the skin, 0 on it or in it. */ readonly gap: number }

export const createStrikeTouch = (): ((body: AimBody, points: readonly ArrayLike<number>[], within: number) => StrikeTouch | null) => {
  const aim = createRegionAim()
  /** Metres from the point to the skin of the limb from joint `a` to joint `b`, as thick as `ra` there and `rb` here. */
  const limbGap = (posed: PosedSkeleton, a: number, b: number, ra: number, rb: number, x: number, y: number, z: number): number => {
    const p = posed.position
    const ax = p[a * 3]!, ay = p[a * 3 + 1]!, az = p[a * 3 + 2]!
    const bx = p[b * 3]! - ax, by = p[b * 3 + 1]! - ay, bz = p[b * 3 + 2]! - az
    const u = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz)))
    return Math.hypot(x - ax - u * bx, y - ay - u * by, z - az - u * bz) - (ra + (rb - ra) * u)
  }
  /** The region of the trunk the point (the body's frame) is on. */
  const trunkRegionOf = (body: AimBody, x: number, y: number, z: number): AimRegion => {
    const { skeleton, posed } = body
    const [low, high] = [skeleton.index.get('pelvis')! * 3, skeleton.index.get('neck')! * 3]
    const p = posed.position
    const way = [0, 1, 2].map((k) => p[high + k]! - p[low + k]!) as [number, number, number]
    const u = Math.max(0, Math.min(1, ((x - p[low]!) * way[0] + (y - p[low + 1]!) * way[1] + (z - p[low + 2]!) * way[2]) / (way[0] ** 2 + way[1] ** 2 + way[2] ** 2)))
    const inward = [p[low]! + u * way[0] - x, p[low + 1]! + u * way[1] - y, p[low + 2]! + u * way[2] - z] as const
    const far = Math.hypot(...inward) || 1
    const eye = [x - (inward[0] / far) * LOOK_FROM, y - (inward[1] / far) * LOOK_FROM, z - (inward[2] / far) * LOOK_FROM]
    aim.reset()
    return aim.pick([{ skeleton, posed, frame: { x: 0, y: 0, z: 0, yaw: 0 } }], { eye, look: inward, origin: eye, yaw: 0, opening: 180, max: Infinity, regions: TRUNK_REGIONS })?.region ?? 'chest'
  }
  return (body, points, within) => {
    const { skeleton, posed, frame } = body
    const shell = bodyShellOf(skeleton)
    const { thigh, shank, hand } = skeleton.measures.sections
    const finger = hand.fingerBreadth / 2
    const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
    let region: AimRegion | 'trunk' | null = null
    let least = within
    let on: readonly [number, number, number] = [0, 0, 0]
    for (const point of points) {
      const dx = point[0]! - frame.x, dz = point[2]! - frame.z
      const [x, y, z] = [dx * c - dz * s, point[1]! - frame.y, dx * s + dz * c]
      const take = (part: AimRegion | 'trunk', gap: number): void => {
        if (gap > least || (region !== null && gap === least)) return
        region = part
        least = gap
        on = [x, y, z]
      }
      const inTorso = depthIn(shell, posed, x, y, z, TORSO, within)
      if (inTorso > 0) take('trunk', within - inTorso)
      const inHead = depthIn(shell, posed, x, y, z, HEAD, within)
      if (inHead > 0) take('head', within - inHead)
      ARM_REGIONS.forEach((part, k) => take(part, limbGap(posed, shell.capsules[k * 4]!, shell.capsules[k * 4 + 1]!, shell.capsules[k * 4 + 2]!, shell.capsules[k * 4 + 3]!, x, y, z)))
      for (const side of SIDES) {
        for (const [from, to] of bonesOf(skeleton, side)) take(`hand${side}`, limbGap(posed, from, to, finger, finger, x, y, z))
        const [hip, knee, ankle] = [`hip${side}`, `knee${side}`, `ankle${side}`].map((id) => skeleton.index.get(id)!) as [number, number, number]
        const half = (section: { readonly breadth: number; readonly depth: number }): number => Math.min(section.breadth, section.depth) / 2
        take(`thigh${side}`, limbGap(posed, hip, knee, half(thigh.proximal), half(thigh.distal), x, y, z))
        take(`shin${side}`, limbGap(posed, knee, ankle, half(shank.proximal), half(shank.distal), x, y, z))
      }
    }
    if (region === null) return null
    return { region: region === 'trunk' ? trunkRegionOf(body, ...on) : region, gap: Math.max(0, least) }
  }
}
