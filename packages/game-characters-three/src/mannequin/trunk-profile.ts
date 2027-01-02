/**
 * The lower trunk's skin at rest about the hips' side axis (the line through both hip joints): how far from the axis the skin lies at each place along it and each angle about it. The flexion's
 * fold (mannequin.ts, `flexStage`) slides the skin of the groin about that axis, up over the pelvis, which does not turn (the iliac crest and its anterior spine), and the skin has to pass
 * outside it, not at the distance it had where it came from. The pelvis ends at the iliac crest: over it the belly's wall is soft and gives way to the thigh, so no distance goes past
 * the crest's height.
 */
export type TrunkProfile = {
  /** `COLUMNS` places along the axis by `ANGLES` angles, metres. */
  readonly radii: Float32Array
  /** The first column's x and the columns a metre. */
  readonly from: number
  readonly perMetre: number
}

const COLUMNS = 65
/** The angles go from -PI to PI (0 straight down, positive towards the back), the last the same as the first. */
const ANGLES = 129
const PER_RADIAN = (ANGLES - 1) / (2 * Math.PI)

/** Reads the profile of a skin at rest (x, y, z per vertex) about the axis along x through (`axisY`, `axisZ`), up to the iliac crest, `crest` over the axis. */
export const trunkProfileOf = (rest: Float32Array, triangles: ArrayLike<number>, axisY: number, axisZ: number, crest: number): TrunkProfile => {
  let half = 0
  for (let k = 0; k < rest.length; k += 3) half = Math.max(half, Math.abs(rest[k]!))
  const from = -half
  const perMetre = (COLUMNS - 1) / (2 * half)
  const radii = new Float32Array(COLUMNS * ANGLES)
  /** The section of a triangle by a column's plane: up to two points, as (down, back) from the axis. */
  const cut = new Float64Array(4)
  for (let t = 0; t < triangles.length; t += 3) {
    const corners = [triangles[t]! * 3, triangles[t + 1]! * 3, triangles[t + 2]! * 3]
    const xs = corners.map((c) => rest[c]!)
    const first = Math.max(0, Math.ceil((Math.min(...xs) - from) * perMetre))
    const last = Math.min(COLUMNS - 1, Math.floor((Math.max(...xs) - from) * perMetre))
    for (let column = first; column <= last; column++) {
      const x = from + column / perMetre
      let found = 0
      for (let e = 0; e < 3 && found < 2; e++) {
        const a = corners[e]!
        const b = corners[(e + 1) % 3]!
        const xa = rest[a]!
        const xb = rest[b]!
        if (xa === xb || (xa < x) === (xb < x)) continue
        const u = (x - xa) / (xb - xa)
        cut[found * 2] = axisY - (rest[a + 1]! + (rest[b + 1]! - rest[a + 1]!) * u)
        cut[found * 2 + 1] = axisZ - (rest[a + 2]! + (rest[b + 2]! - rest[a + 2]!) * u)
        found++
      }
      if (found < 2) continue
      const [down0, back0, down1, back1] = cut as unknown as [number, number, number, number]
      const a0 = Math.atan2(back0, down0)
      const a1 = Math.atan2(back1, down1)
      // straight up is the open top: a section across it is left out
      if (Math.abs(a1 - a0) > Math.PI) continue
      const low = Math.max(0, Math.ceil((Math.min(a0, a1) + Math.PI) * PER_RADIAN))
      const high = Math.min(ANGLES - 1, Math.floor((Math.max(a0, a1) + Math.PI) * PER_RADIAN))
      for (let k = low; k <= high; k++) {
        const angle = k / PER_RADIAN - Math.PI
        const across = Math.cos(angle) * (back1 - back0) - Math.sin(angle) * (down1 - down0)
        if (Math.abs(across) < 1e-12) continue
        const radius = (down0 * back1 - down1 * back0) / across
        const at = column * ANGLES + k
        if (radius > radii[at]!) radii[at] = radius
      }
    }
  }
  // past the trunk's side at an angle (the waist is narrower than the hips) the outermost distance goes on: the skin of the hips slides up by there
  const middle = (COLUMNS - 1) / 2
  for (let k = 0; k < ANGLES; k++)
    for (const side of [1, -1])
      for (let c = middle + side; c >= 0 && c < COLUMNS; c += side) if (radii[c * ANGLES + k] === 0) radii[c * ANGLES + k] = radii[(c - side) * ANGLES + k]!
  // no further out than the crest's height, which also closes the trunk's open top
  for (let k = 0; k < ANGLES; k++) {
    const up = -Math.cos(k / PER_RADIAN - Math.PI)
    if (up <= 1e-6) continue
    for (let c = 0; c < COLUMNS; c++) {
      const at = c * ANGLES + k
      const most = crest / up
      if (radii[at] === 0 || radii[at]! > most) radii[at] = most
    }
  }
  return { radii, from, perMetre }
}

/** The profile at `query[0]` along the axis and the angle `query[1]` (-PI to PI), into `query[2]`: through the array because a number passed or returned is boxed when the call is not inlined. */
export const readTrunkProfile = (profile: TrunkProfile, query: Float64Array): void => {
  const { radii } = profile
  const c = Math.min(COLUMNS - 1.001, Math.max(0, (query[0]! - profile.from) * profile.perMetre))
  const k = Math.min(ANGLES - 1.001, Math.max(0, (query[1]! + Math.PI) * PER_RADIAN))
  const c0 = Math.floor(c)
  const k0 = Math.floor(k)
  const u = c - c0
  const w = k - k0
  const at = c0 * ANGLES + k0
  query[2] = (radii[at]! * (1 - w) + radii[at + 1]! * w) * (1 - u) + (radii[at + ANGLES]! * (1 - w) + radii[at + ANGLES + 1]! * w) * u
}
