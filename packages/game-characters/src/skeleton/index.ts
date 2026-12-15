/**
 * The new body skeleton (spec 027 T1.1), built beside the old rig: joint definitions with axes and cited ranges, measures by table, forward kinematics.
 * Nothing else in the kit uses it yet. Exported as the `skeleton` namespace of the package.
 */
export { AXES_OF_KIND, JOINT_DEFS, JOINT_NAMES, expandJoints, jointDef } from './joints'
export type { AxisDef, Axis3, Bound, JointDef, JointKind, Side } from './joints'
export { FAT_DISTRIBUTIONS, STANCES, JOINT_SIZE_IDS, LIMB_IDS, LIMB_STATION_IDS, MUSCULARITIES, SECTION_BREADTH_AXIS, SEGMENT_IDS, TORSO_LEVEL_IDS, bmiFloorOf, bmiOfBody, bmiOfBuild, bmiRangeOf, bodyMeasuresOf, buildMedianOf, buildOfBmi, childAgeOfStature, extentsOf, limbContactPressOf, limbSoftTissueOf, stackedStature } from './measures'
export { monotone } from './monotone'
export type { BodyMeasures, BodyMeasuresInput, BodySections, ChestForm, ChestFront, Cross, FatDistribution, Stance, GirthId, JointSizeId, LimbId, LimbSection, LimbStationId, Muscularity, SectionPart, SegmentId, SegmentInertia, Sex, TorsoLevelId, TorsoSection } from './measures'
export { JOINT_GAP_OF_RADIUS, TOE_BREADTHS, TOE_LENGTHS, TOE_PIN_OF_BALL, TOE_PIN_OF_FOOT_BREADTH, soleOf } from './sole'
export type { Sole, SoleRing } from './sole'
export { SUPPORT_STRIDE, buildSkeleton, clampedNames, createPose, createPosedSkeleton, faceLandmarksOf, jawJointOf, poseSkeleton, poseSlot } from './skeleton'
export type { FaceLandmarks, PosedSkeleton, Skeleton } from './skeleton'
export { DEMO_SEQUENCES, compileSequence, jointSweeps, samplePose, sampleSequence } from './demo-sequences'
export type { CompiledSequence, DemoSequence, SequenceKey } from './demo-sequences'
export { ANIMATION_CATEGORIES, BODY_ANIMATIONS, COMBOS, DEFAULT_SKILL, SKILL_LEVELS, SKILL_NAMES, STRIKE_IDS, animationCategoriesIn, bodyAnimationsOf, captionOf, composeStrikes } from './animation-catalogue'
export type { AnimationCategory, AnimationEvent, BodyAnimation, SkillLevel, StrikePhase } from './animation-catalogue'
export { createArmIk } from './arm-ik'
export { createHandReach, handTargetOf, handTargetPosition } from './hand-targets'
export type { HandLandmark, HandReach, HandTarget, HandTargets } from './hand-targets'
export type { ArmIk, ArmReach } from './arm-ik'
export { HAND_FRAME, applyClosure, closureOf, handFrameQuaternion, palmOfWrist, wristOfHand } from './hand-grip'
export type { Closure, Haft } from './hand-grip'
export * as interaction from './interaction/index'
