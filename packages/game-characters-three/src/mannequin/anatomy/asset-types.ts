/**
 * The shape of the anatomy asset (asset.generated.ts, written by tools/anatomy-asset): pieces of BodyParts3D, each in the frame of the group of the skeleton it follows, quantized
 * to 16 bits in its own box. The numbers of the BodyParts3D body each group scales by come with it (`refs`, `points`, `profile`), so a body registers the pieces by its own
 * measures (register.ts).
 */
export type AnatomyLayer = 'bone' | 'cartilage' | 'muscle' | 'organ'

export type V3 = readonly [number, number, number]

/** The skin of the BodyParts3D body around a trunk group's axis: at each share `t` of the group's length, the distance from the axis to the skin across, in front and behind (null: no skin met). */
export type AnatomyProfile = {
  readonly t: readonly number[]
  readonly across: readonly (number | null)[]
  /** Across toward the other side (medial, for a limb); trunk groups are measured on the left only. */
  readonly inner?: readonly (number | null)[]
  readonly front: readonly (number | null)[]
  readonly back: readonly (number | null)[]
}

export type AnatomyGroup = {
  /** Reference lengths of the BodyParts3D body (metres): `length` from the group's origin to its distal landmark, and the breadths it scales by. */
  readonly refs: Readonly<Record<string, number>>
  /** Points of the group in its frame (across, along, forward), metres. */
  readonly points?: Readonly<Record<string, V3>>
  readonly profile?: AnatomyProfile
}

export type AnatomyPiece = {
  readonly id: string
  /** The FMA preferred name, as the BodyParts3D file gives it. */
  readonly name: string
  /** The Foundational Model of Anatomy concept id. */
  readonly conceptId: string
  /** The BodyParts3D file the piece was read from. */
  readonly file: string
  readonly group: string
  readonly layer: AnatomyLayer
  /** A left piece, drawn on both sides (the right one is its mirror). */
  readonly sided: boolean
  readonly vertices: number
  readonly triangles: number
  /** The piece's box in its group's frame (across, along, forward), metres: the 16-bit positions span it. */
  readonly min: V3
  readonly max: V3
  /**
   * Byte offset of the piece in the data: `vertices` x 3 uint16 positions, then `triangles` x 3 uint16 indices; for a piece with a `chain`, then per vertex two uint16: the two groups it
   * moves with (indices into `group` then the chain's entries: 0 is `group`, 1 the chain's first; the first in the low byte, the second in the high byte) and the second's weight
   * (0 to 65535 for 0 to 1).
   */
  readonly offset: number
  /**
   * A muscle: the groups it spans after its own (`group`), in order, each with the rigid change from the coordinates of `group`'s frame to its own (`rotation`, row-major 3 x 3,
   * then `offset`). A vertex is placed and skinned between its own two of them (`offset`), by its weight.
   */
  readonly chain?: readonly AnatomyChainLink[]
}

export type AnatomyChainLink = { readonly group: string; readonly rotation: readonly number[]; readonly offset: V3 }

export type AnatomyAsset = {
  readonly version: 1
  readonly source: {
    readonly database: string
    readonly release: string
    readonly tree: string
    readonly url: string
    readonly license: string
    readonly licenseUrl: string
    /** The attribution the licensor asks for, word for word. */
    readonly attribution: string
  }
  readonly groups: Readonly<Record<string, AnatomyGroup>>
  readonly pieces: readonly AnatomyPiece[]
  readonly bytes: number
}
