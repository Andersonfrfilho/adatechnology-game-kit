type Vec3 = readonly [number, number, number]

/** A round bone (or a bar) as another hand meets it: the segment `a`-`b` and its radius, metres, in the frame of a hand from the middle of its palm. */
export type Capsule = { readonly a: Vec3; readonly b: Vec3; readonly radius: number }
/** A block another hand or a tool is made of, in the frame of a hand from the middle of its palm: its middle, its half sizes and its three axes (unit). Metres. */
export type Block = { readonly center: Vec3; readonly half: Vec3; readonly axes: readonly [Vec3, Vec3, Vec3] }
/** What a digit is kept out of: a bone of the other hand or a part of the tool. */
export type HandSolid = Capsule | Block

/** The angles a closed hand takes: the pose slots and their values (degrees), for `applyClosure`. */
export type Closure = {
  readonly slots: Int32Array
  readonly angles: Float64Array
  /** The finger and thumb joints a bone of which already touched or lay inside the haft when the joint was still open: nothing could be closed further there (names, empty when the haft fits). */
  readonly blocked: readonly string[]
  /** Per digit (index, middle, ring, little, thumb), the gap from its last bone to the haft once closed, metres (0 = touching; the thickest haft leaves the fingers short of the palm). */
  readonly gaps: Readonly<Record<string, number>>
}
