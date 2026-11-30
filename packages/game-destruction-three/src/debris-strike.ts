import type { Fragment, MaterialId, Quat, Vec3 } from '@adatechnology/game-destruction'

/** A piece of debris a round struck, as the fragment system holds it: its box (full sizes along its own axes, turned by `rotation`), its motion and what it is. */
export interface StruckPiece {
  readonly id: string
  readonly material: MaterialId
  readonly center: Vec3
  readonly size: Vec3
  readonly rotation: Quat
  readonly velocity: Vec3
  readonly mass: number
}

/** The round on it: the point, the way it went (unit) and the energy it brought (J). */
export interface PieceBlow {
  readonly point: Vec3
  readonly direction: Vec3
  readonly energy: number
}

/** The most pieces one round breaks a piece of debris into. */
const MOST_PIECES = 4
/** Metres a second the pieces of a broken one fly apart, at the least and at the most (on top of the piece's own motion and the push of the round). */
const SPREAD_SPEED: readonly [number, number] = [0.6, 2.2]
/** Share of a broken piece the cut between two of its pieces wanders off the middle. */
const CUT_WANDER = 0.25
/** The most speed (m/s) the tip of a piece of a broken one turns at, each way: its spin is that over its half length, a small chip spins faster than a long half brick. */
const TIP_SPEED = 1.5
/** Full size (m) of the chip a round that does not break a piece knocks off it, at the least and at the most. */
const CHIP_SIZE: readonly [number, number] = [0.015, 0.035]

/** Half a side (m). */
const halfOf = (side: number): number => side / 2

/** A spin (rad/s each way) whose tip, `half` metres out, moves at most `TIP_SPEED`. */
const spinOf = (half: number, random: () => number): Vec3 => {
  const most = (2 * TIP_SPEED) / Math.max(half, 1e-3)
  return [(random() - 0.5) * most, (random() - 0.5) * most, (random() - 0.5) * most]
}

const rotate = (q: Quat, v: Vec3): Vec3 => {
  const [x, y, z, w] = q
  const ix = w * v[0] + y * v[2] - z * v[1]
  const iy = w * v[1] + z * v[0] - x * v[2]
  const iz = w * v[2] + x * v[1] - y * v[0]
  const iw = -x * v[0] - y * v[1] - z * v[2]
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]
}

/** How many pieces a round with `energy` breaks a piece into, when `needs` joules break it: two at the least, one more for each time over. */
export const piecesFor = (energy: number, needs: number): number => Math.min(MOST_PIECES, Math.max(2, 1 + Math.floor(energy / Math.max(needs, 1e-9))))

/**
 * A piece of debris broken by a round: cut across its longest side into `count` pieces of its material (the cuts wander a little off even), each flying with the piece's own
 * motion plus a spread away from the cut and along the round. `random` gives numbers in [0, 1).
 */
export const brokenPieces = (piece: StruckPiece, blow: PieceBlow, options: { readonly count: number; readonly random: () => number }): Fragment[] => {
  const { count, random } = options
  const long = piece.size.indexOf(Math.max(...piece.size)) as 0 | 1 | 2
  const length = piece.size[long]
  const cuts = [0]
  for (let k = 1; k < count; k++) cuts.push(k / count + ((random() - 0.5) * CUT_WANDER) / count)
  cuts.push(1)
  const axis: Vec3 = [0, 0, 0]
  axis[long] = 1
  const along = rotate(piece.rotation, axis)
  const out: Fragment[] = []
  for (let k = 0; k < count; k++) {
    const share = cuts[k + 1]! - cuts[k]!
    const middle = ((cuts[k]! + cuts[k + 1]!) / 2 - 0.5) * length
    const size: Vec3 = [piece.size[0], piece.size[1], piece.size[2]]
    size[long] = share * length
    const center: Vec3 = [0, 1, 2].map((i) => piece.center[i]! + along[i]! * middle) as unknown as Vec3
    const apart = Math.sign(middle) || (random() < 0.5 ? -1 : 1)
    const speed = SPREAD_SPEED[0] + (SPREAD_SPEED[1] - SPREAD_SPEED[0]) * random()
    const velocity: Vec3 = [0, 1, 2].map((i) => piece.velocity[i]! + speed * (apart * along[i]! * 0.7 + blow.direction[i]! * 0.5) + (i === 1 ? 0.6 * random() : 0)) as unknown as Vec3
    out.push({
      id: `${piece.id}~${k}`,
      part: piece.id,
      material: piece.material,
      shape: 'chunk',
      center,
      size,
      rotation: [piece.rotation[0], piece.rotation[1], piece.rotation[2], piece.rotation[3]],
      velocity,
      angularVelocity: spinOf(Math.max(...size) / 2, random),
      mass: piece.mass * share,
    })
  }
  return out
}

/** The chip a round that cannot break a piece knocks off it where it lands: a small shard of its material flying back out of the face, a little along it. */
export const chipOff = (piece: StruckPiece, blow: PieceBlow, random: () => number): Fragment => {
  const side = CHIP_SIZE[0] + (CHIP_SIZE[1] - CHIP_SIZE[0]) * random()
  const speed = 1.5 + 2 * random()
  const volume = piece.size[0] * piece.size[1] * piece.size[2]
  return {
    id: `${piece.id}~chip`,
    part: piece.id,
    material: piece.material,
    shape: 'shard',
    center: [blow.point[0] - blow.direction[0] * 0.01, blow.point[1] - blow.direction[1] * 0.01, blow.point[2] - blow.direction[2] * 0.01],
    size: [side, side * 0.8, side * 0.35],
    rotation: [piece.rotation[0], piece.rotation[1], piece.rotation[2], piece.rotation[3]],
    velocity: [-blow.direction[0] * speed + (random() - 0.5), -blow.direction[1] * speed + 0.8 * random(), -blow.direction[2] * speed + (random() - 0.5)],
    angularVelocity: spinOf(halfOf(side), random),
    // as dense as the piece it came off
    mass: volume > 0 ? (piece.mass * side * side * 0.8 * side * 0.35) / volume : 0.001,
  }
}
