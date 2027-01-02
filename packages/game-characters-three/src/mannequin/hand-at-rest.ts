import type { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The least bend of an arm and a hand left to hang, degrees: nothing of a relaxed upper limb is straight. The elbow keeps a slight flexion and the fingers their resting curl, more
 * at the middle joint; the thumb lies a little in before the index. The position of rest of the hand: fingers flexed in a cascade with the wrist neutral.
 */
const AT_REST: readonly (readonly [string, string, number])[] = [
  ['elbow', 'flexion', 12],
  ...(['index', 'middle', 'ring', 'little'] as const).flatMap((finger, i) => [
    [`${finger}MCP`, 'flexion', 16 + 4 * i],
    [`${finger}PIP`, 'flexion', 24 + 4 * i],
    [`${finger}DIP`, 'flexion', 10 + 2 * i],
  ] as const),
  ['thumbCMC', 'flexion', 10],
  ['thumbMCP', 'flexion', 12],
  ['thumbIP', 'flexion', 10],
]

/** `AT_REST` over the slots of one arm (`slots`), -Infinity on a slot it asks nothing of: what an arm let go goes to is never straighter than this, a pose more bent stays. */
export const handAtRest = (skeleton: pure.Skeleton, side: 'R' | 'L', slots: Int32Array, poseSlot: typeof pure.poseSlot): Float64Array => {
  const floor = new Float64Array(slots.length).fill(-Infinity)
  for (const [joint, axis, degrees] of AT_REST) floor[slots.indexOf(poseSlot(skeleton, `${joint}${side}`, axis))] = degrees
  return floor
}
