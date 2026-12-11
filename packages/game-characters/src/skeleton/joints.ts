import raw from './joints.json'

/** How a joint turns: `free` is a root (swing, twist and a position), `swingTwist` a ball joint, `swing` a ball joint without twist, `hinge` and `twist` one axis. */
export type JointKind = 'free' | 'swingTwist' | 'swing' | 'hinge' | 'twist'
export type Side = 'L' | 'R'
export type Axis3 = readonly [number, number, number]

/** One end of a range in degrees: a row of `anthropometry.json` (`cite`), 0 by the definition of the anatomical position (`neutral`), or a declared estimate with its reason. */
export type Bound =
  | { readonly deg: number; readonly cite: string }
  | { readonly deg: number; readonly neutral: true }
  | { readonly deg: number; readonly estimate: string; readonly sumCite?: string }

export type AxisDef = { readonly name: string; readonly axis: Axis3; readonly min: Bound; readonly max: Bound }

export type JointDef = {
  /** `shoulderL`, `pelvis`... */
  readonly id: string
  /** The definition it came from (`shoulder` for both `shoulderL` and `shoulderR`). */
  readonly base: string
  readonly side: Side | null
  readonly parent: string | null
  readonly kind: JointKind
  /** Swing A, swing B, twist for `free` and `swingTwist`; swing A, swing B for `swing`; the one axis for `hinge` and `twist`. */
  readonly axes: readonly AxisDef[]
}

type RawJoint = { readonly id: string; readonly sided?: boolean; readonly parent: string | null; readonly kind: JointKind; readonly axes: readonly AxisDef[] }
type RawFile = { readonly joints: readonly RawJoint[] }

/** The axis count each kind needs. */
export const AXES_OF_KIND: Readonly<Record<JointKind, number>> = { free: 3, swingTwist: 3, swing: 2, hinge: 1, twist: 1 }

/** A rotation axis seen in a mirror across x = 0: it is a pseudovector, so only x keeps its sign. */
const mirrorAxis = (axis: Axis3): Axis3 => [axis[0], -axis[1], -axis[2]]

/** `base` or `base` + side, following the parent's side. */
const idOf = (base: string, side: Side | null): string => (side === null ? base : `${base}${side}`)

/**
 * Every joint of the body, parents before children. The right side is the mirror of the left one (axes mirrored as pseudovectors, ranges equal), made here
 * from the one definition in `joints.json`: no right-hand entry exists to drift from the left.
 */
export const expandJoints = (file: RawFile = raw as unknown as RawFile): readonly JointDef[] => {
  const sidedBases = new Set(file.joints.filter((joint) => joint.sided).map((joint) => joint.id))
  const out: JointDef[] = []
  for (const joint of file.joints) {
    const sides: readonly (Side | null)[] = joint.sided ? ['L', 'R'] : [null]
    for (const side of sides) {
      const parentSide = joint.parent !== null && sidedBases.has(joint.parent) ? side : null
      out.push({
        id: idOf(joint.id, side),
        base: joint.id,
        side,
        parent: joint.parent === null ? null : idOf(joint.parent, parentSide),
        kind: joint.kind,
        axes: side === 'R' ? joint.axes.map((axis) => ({ ...axis, axis: mirrorAxis(axis.axis) })) : joint.axes,
      })
    }
  }
  return out
}

export const JOINT_DEFS: readonly JointDef[] = expandJoints()
export const JOINT_NAMES: readonly string[] = JOINT_DEFS.map((joint) => joint.id)

/** The definition of a joint by id, or undefined. */
export const jointDef = (id: string): JointDef | undefined => JOINT_DEFS.find((joint) => joint.id === id)
