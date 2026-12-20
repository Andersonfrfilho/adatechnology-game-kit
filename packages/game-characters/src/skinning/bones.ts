/**
 * The bones of a mannequin drawn on the GPU (spec of the hordes, 2026-12-20): per joint the affine matrix that takes a vertex from where the body was baked (its bind pose) to where
 * the pose and the body's place put it in the world, as three rows of four numbers (`BONE_FLOATS`), the layout the shader reads three texels a bone (`BONE_TEXELS`). Pure: no three.js.
 */

/** Numbers per bone in a packed row: the three rows of a 3x4 affine matrix. */
export const BONE_FLOATS = 12
/** RGBA texels per bone in the bone texture (one per row). */
export const BONE_TEXELS = 3

/** The joints where the body was baked: world position (3 per joint) and orientation (unit quaternion x y z w, 4 per joint), as a posed skeleton holds them. */
export type SkinBind = {
  readonly count: number
  readonly position: Float64Array
  readonly orientation: Float64Array
}

/** The joints of a pose, as `PosedSkeleton` holds them (only the two arrays are read). */
export type BonePose = { readonly position: Float64Array; readonly orientation: Float64Array }

/** Where a body stands: its origin on the floor and its turn about y (radians), as the mannequin's root takes them. */
export type BodyPlace = { readonly x: number; readonly y?: number; readonly z: number; readonly yaw: number }

export const ORIGIN: BodyPlace = { x: 0, y: 0, z: 0, yaw: 0 }

/** A copy of the joints of `posed` as the bind of a bake. */
export const bindOf = (posed: BonePose, count: number): SkinBind => ({ count, position: Float64Array.from(posed.position.subarray(0, count * 3)), orientation: Float64Array.from(posed.orientation.subarray(0, count * 4)) })

/**
 * Writes the bones of `posed` at `place` into `out` from `offset` (`bind.count * BONE_FLOATS` numbers): bone i is R(yaw) * P_i * B_i^-1 then the place's translation, with P_i the joint
 * posed and B_i the joint baked (both a rotation about the joint's position). No allocation.
 */
export const packBones = (bind: SkinBind, posed: BonePose, place: BodyPlace, out: Float32Array, offset = 0): void => {
  const { count, position: bp, orientation: bq } = bind
  const pp = posed.position
  const pq = posed.orientation
  const cy = Math.cos(place.yaw)
  const sy = Math.sin(place.yaw)
  const px = place.x
  const py = place.y ?? 0
  const pz = place.z
  for (let i = 0; i < count; i++) {
    // q = posed * conj(bind)
    const ax = pq[i * 4]!, ay = pq[i * 4 + 1]!, az = pq[i * 4 + 2]!, aw = pq[i * 4 + 3]!
    const bx = -bq[i * 4]!, by = -bq[i * 4 + 1]!, bz = -bq[i * 4 + 2]!, bw = bq[i * 4 + 3]!
    const x = aw * bx + ax * bw + ay * bz - az * by
    const y = aw * by - ax * bz + ay * bw + az * bx
    const z = aw * bz + ax * by - ay * bx + az * bw
    const w = aw * bw - ax * bx - ay * by - az * bz
    // its rotation matrix
    const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z
    const m00 = 1 - 2 * (yy + zz), m01 = 2 * (xy - wz), m02 = 2 * (xz + wy)
    const m10 = 2 * (xy + wz), m11 = 1 - 2 * (xx + zz), m12 = 2 * (yz - wx)
    const m20 = 2 * (xz - wy), m21 = 2 * (yz + wx), m22 = 1 - 2 * (xx + yy)
    // translation: posed position - rotation * bind position
    const bpx = bp[i * 3]!, bpy = bp[i * 3 + 1]!, bpz = bp[i * 3 + 2]!
    const tx = pp[i * 3]! - (m00 * bpx + m01 * bpy + m02 * bpz)
    const ty = pp[i * 3 + 1]! - (m10 * bpx + m11 * bpy + m12 * bpz)
    const tz = pp[i * 3 + 2]! - (m20 * bpx + m21 * bpy + m22 * bpz)
    // the place: R_y(yaw) on the left (x' = c x + s z, z' = -s x + c z, as the root's rotation.y), then its translation
    const o = offset + i * BONE_FLOATS
    out[o] = cy * m00 + sy * m20
    out[o + 1] = cy * m01 + sy * m21
    out[o + 2] = cy * m02 + sy * m22
    out[o + 3] = cy * tx + sy * tz + px
    out[o + 4] = m10
    out[o + 5] = m11
    out[o + 6] = m12
    out[o + 7] = ty + py
    out[o + 8] = -sy * m00 + cy * m20
    out[o + 9] = -sy * m01 + cy * m21
    out[o + 10] = -sy * m02 + cy * m22
    out[o + 11] = -sy * tx + cy * tz + pz
  }
}

/** Bone `bone` of a packed row applied to the point (x, y, z), into `out` (the shader's sum for one bone of weight 1). */
export const transformByBone = (bones: Float32Array | Float64Array, bone: number, x: number, y: number, z: number, out: Float64Array, at = 0): void => {
  const o = bone * BONE_FLOATS
  out[at] = bones[o]! * x + bones[o + 1]! * y + bones[o + 2]! * z + bones[o + 3]!
  out[at + 1] = bones[o + 4]! * x + bones[o + 5]! * y + bones[o + 6]! * z + bones[o + 7]!
  out[at + 2] = bones[o + 8]! * x + bones[o + 9]! * y + bones[o + 10]! * z + bones[o + 11]!
}

/** Linear blend skinning of one vertex as the shader does it: the four bones' matrices summed by weight, applied to the rest position. */
export const skinVertex = (bones: Float32Array | Float64Array, index: ArrayLike<number>, weight: ArrayLike<number>, v: number, x: number, y: number, z: number, out: Float64Array, at = 0): void => {
  let rx = 0
  let ry = 0
  let rz = 0
  for (let k = 0; k < 4; k++) {
    const w = weight[v * 4 + k]!
    if (w === 0) continue
    const o = index[v * 4 + k]! * BONE_FLOATS
    rx += w * (bones[o]! * x + bones[o + 1]! * y + bones[o + 2]! * z + bones[o + 3]!)
    ry += w * (bones[o + 4]! * x + bones[o + 5]! * y + bones[o + 6]! * z + bones[o + 7]!)
    rz += w * (bones[o + 8]! * x + bones[o + 9]! * y + bones[o + 10]! * z + bones[o + 11]!)
  }
  out[at] = rx
  out[at + 1] = ry
  out[at + 2] = rz
}

/**
 * A bone the skeleton does not have, made each frame from two that it has: at the `child` joint, turned `share` of the way from the `parent`'s orientation to the child's. Linear blend
 * skinning collapses a bent joint's skin toward the axis (the folds the rich mannequin draws on the CPU push it back out); a vertex near a fold blending with a halfway bone keeps its volume.
 */
export type HelperBone = { readonly parent: number; readonly child: number; readonly share: number }

/** The joints of `posed` and then the helper bones after them, into `out` (`count + helpers.length` joints). No allocation. */
export const extendPose = (posed: BonePose, count: number, helpers: readonly HelperBone[], out: { readonly position: Float64Array; readonly orientation: Float64Array }): void => {
  const p = posed.position
  const q = posed.orientation
  out.position.set(p.subarray(0, count * 3))
  out.orientation.set(q.subarray(0, count * 4))
  for (let h = 0; h < helpers.length; h++) {
    const { parent, child, share } = helpers[h]!
    const o = (count + h) * 3
    out.position[o] = p[child * 3]!
    out.position[o + 1] = p[child * 3 + 1]!
    out.position[o + 2] = p[child * 3 + 2]!
    // slerp (nlerp is enough for a share of a joint's turn): the shorter way
    let ax = q[parent * 4]!, ay = q[parent * 4 + 1]!, az = q[parent * 4 + 2]!, aw = q[parent * 4 + 3]!
    const bx = q[child * 4]!, by = q[child * 4 + 1]!, bz = q[child * 4 + 2]!, bw = q[child * 4 + 3]!
    if (ax * bx + ay * by + az * bz + aw * bw < 0) {
      ax = -ax
      ay = -ay
      az = -az
      aw = -aw
    }
    let x = ax + (bx - ax) * share
    let y = ay + (by - ay) * share
    let z = az + (bz - az) * share
    let w = aw + (bw - aw) * share
    const length = Math.sqrt(x * x + y * y + z * z + w * w) || 1
    x /= length
    y /= length
    z /= length
    w /= length
    const r = (count + h) * 4
    out.orientation[r] = x
    out.orientation[r + 1] = y
    out.orientation[r + 2] = z
    out.orientation[r + 3] = w
  }
}
