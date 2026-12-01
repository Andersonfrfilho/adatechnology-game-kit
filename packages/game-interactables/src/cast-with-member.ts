// What is drawn on an upright member (a pole's shaft laid in stretches) and is the same casting as it: a collar round a stretch (the bands on a pole) or a
// foot or a cap on its end (the flared base of a pole). Such a primitive is one piece with the stretch, with the same concrete round the same cage, worn by the
// rounds as the member is: never a block of its own the rounds tunnel through, or a ring left on the stub.

/** An axis-aligned box as [min x, min y, min z, max x, max y, max z], metres. */
export type CastBox = readonly number[]

/** Metres a collar, a foot or a cap may stand out of the member, each side. */
export const COLLAR_REACH = 0.03
/** Metres a foot or a cap may stand apart from the end of the member (the seam between two primitives drawn end to end). */
export const END_GAP = 0.005

/** Centred on the member across (x and z) and standing out of it by `COLLAR_REACH` at most. */
function centredOn(member: CastBox, other: CastBox): boolean {
  for (const k of [0, 2]) {
    if (other[k]! < member[k]! - COLLAR_REACH || other[k + 3]! > member[k + 3]! + COLLAR_REACH) return false
    if (Math.abs((other[k]! + other[k + 3]!) / 2 - (member[k]! + member[k + 3]!) / 2) > COLLAR_REACH) return false
  }
  return true
}

/** A collar drawn round the stretch: most of its height on it (a band on the seam of two goes with the one it is mostly on). */
export function wrapsMember(member: CastBox, collar: CastBox): boolean {
  const overlap = Math.min(collar[4]!, member[4]!) - Math.max(collar[1]!, member[1]!)
  return overlap >= (collar[4]! - collar[1]!) / 2 && centredOn(member, collar)
}

/** A foot under the stretch or a cap over it, no taller than it. */
export function endsMember(member: CastBox, end: CastBox): boolean {
  const under = Math.abs(end[4]! - member[1]!) <= END_GAP
  const over = Math.abs(end[1]! - member[4]!) <= END_GAP
  return (under || over) && end[4]! - end[1]! <= member[4]! - member[1]! && centredOn(member, end)
}

/** Whether `other` is cast with the stretch `member`: a collar round it, or a foot or a cap on its end. */
export function castWithMember(member: CastBox, other: CastBox): boolean {
  return wrapsMember(member, other) || endsMember(member, other)
}
