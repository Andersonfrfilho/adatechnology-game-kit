/**
 * The new body skeleton (spec 027 T1.1), built beside the old rig: joint definitions with axes and cited ranges, measures by table, forward kinematics.
 * Nothing else in the kit uses it yet. Exported as the `skeleton` namespace of the package.
 */
export { AXES_OF_KIND, JOINT_DEFS, JOINT_NAMES, expandJoints, jointDef } from './joints'
export type { AxisDef, Axis3, Bound, JointDef, JointKind, Side } from './joints'
export { SEGMENT_IDS, bodyMeasuresOf, stackedStature } from './measures'
export type { BodyMeasures, BodyMeasuresInput, GirthId, SegmentId, SegmentInertia, Sex } from './measures'
export { buildSkeleton, clampedNames, createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
export type { PosedSkeleton, Skeleton } from './skeleton'
export { DEMO_SEQUENCES, compileSequence, jointSweeps, sampleSequence } from './demo-sequences'
export type { CompiledSequence, DemoSequence, SequenceKey } from './demo-sequences'
