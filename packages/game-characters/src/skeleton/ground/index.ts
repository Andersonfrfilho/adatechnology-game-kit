/**
 * The body on the floor (owner, 2026-12-15): the volume the floor sees, the inverse kinematics against the floor plane, the ground postures and the ground clips (crouch, kneel, sit),
 * each solved for one body. Exported as `skeleton.ground`.
 */
export { ELEMENT_STRIDE, GROUND_PARTS, axisOf, centreInto, groundBody, groundVolumeOf, lowestOf, lowestPointOf, partHeights, partIndex, shiftBody, supportPoints, turnBody } from './volume'
export type { GroundPart, GroundVolume } from './volume'
export { BALANCE_MARGIN, CLEAR, STABLE, TOUCH_BAND, declaredPose, declaredPoseInto, lowestOfParts, meets, offSupport, outsideSupport, solveGroundKey, solveGroundPosture } from './solve'
export type { GroundKeySpec, SolvedKey } from './solve'
export { GROUND_POSTURES, GROUND_SOURCES, ROLL_HEAD_CLEARANCE } from './postures'
export type { GroundPostureId } from './postures'
export { BREATH_SECONDS, GROUND_CAPTIONS, GROUND_CLIPS, GROUND_CYCLES, SEAT_RISE, TIRED_RISE_BASES, endHeadingOf, firmRiseIdOf, seatRiseIdOf, tiredRiseIdOf, groundAnimationsOf, groundKeysOf, groundKeysReady, groundOf, isGroundAnimation, placeGroundFrame, seedGroundKeys, timeScaleOf } from './clips'
export type { GroundAnimation, GroundClipDef, GroundClipKey, GroundCycleDef, GroundSequenceKey } from './clips'
export { GROUND_CHECK_RATE, SLIDE, checkGround, checkGroundAnimation, groundFailureLine } from './check'
export type { GroundFailure } from './check'
export { CRAWL_HANDS_KNEES, CRAWL_PRONE, CYCLE_GAITS, CYCLE_KEY_SECONDS, cycleKeysOf, lateContact, limbAt, limbCentreOf, planted } from './crawl'
export type { CycleGait, CycleLimb } from './crawl'
export { AIM_KNEEL, aimKneelClips } from './aim-kneel'
export { AIM_PRONE, aimProneClips } from './aim-prone'
