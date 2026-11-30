/** A rectangle on the face of a plate, in the mesh's space along the face's two axes (`u`, `v` of `PlateFrame`). */
export interface PlateRect {
  readonly u0: number
  readonly u1: number
  readonly v0: number
  readonly v1: number
}

/** The axes of a plate in its mesh's space: `thin` across it, `u` and `v` along its face. */
export interface PlateFrame {
  readonly thin: 0 | 1 | 2
  readonly u: 0 | 1 | 2
  readonly v: 0 | 1 | 2
}

/** One box of what is left of a plate, in its mesh's space: what is drawn of it and what collides. */
export interface PlateBox {
  readonly min: readonly [number, number, number]
  readonly max: readonly [number, number, number]
}

/** The colours of a plate's faces: its outer faces as drawn (by the face's outward axis and side), and the broken inside of its material on the sides of a hole. */
export interface PlateColors {
  readonly face: (axis: number, side: 1 | -1) => readonly [number, number, number]
  readonly inside: readonly [number, number, number]
}
