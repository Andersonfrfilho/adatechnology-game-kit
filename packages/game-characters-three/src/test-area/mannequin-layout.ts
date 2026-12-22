import { skeleton as pure } from '@adatechnology/game-characters'

/** Most samples of one sequence read for the reach (a long sweep is read at a coarser step than a stride). */
const MAX_SAMPLES = 120
/** At least this many samples a second of a sequence, so a fast cycle (the run, 0.7 s) is read finer than the stride. */
const SAMPLES_PER_SECOND = 60

/**
 * The joint reach (`pure.jointReachOf`: it compiles and poses every animation of the catalogue, 2 to 3 s a body, 20 s for the row) already read for each skeleton, by the area's
 * `characters.joint-reach` job or here: the area opened again on the page's same skeletons (`skeletonOfMannequinBody`) reads it from here.
 */
const REACHES = new WeakMap<pure.Skeleton, number>()
/** The joint reach of the skeleton if it was read, else `undefined` (the area spaces the row by `pure.restReachOf` until it comes back). */
export const knownReachOf = (skeleton: pure.Skeleton): number | undefined => REACHES.get(skeleton)
/** Keeps the joint reach read for the skeleton (off the frame, or by `pure.jointReachOf` itself). */
export const seedReach = (skeleton: pure.Skeleton, reach: number): void => {
  REACHES.set(skeleton, reach)
}

/**
 * How far along x and along z of its own origin any joint or segment end of the body goes in a ground clip (a crouch, a roll), metres: the clip travels the body over the floor (a
 * forward roll goes 1.5 to 2.7 m, a log roll about 1.3 m to the side), which the standing sweep above never reads. Read as the player places each frame (`placeGroundFrame`), so
 * the volume the row reserves is the one the body really goes through. Reading it solves the clip's keys (about 0.5 s a clip), so it is read for the clip that is playing only.
 */
export function groundSweepOf(skeleton: pure.Skeleton, animation: pure.ground.GroundAnimation): { readonly x: number; readonly z: number } {
  const ground = pure.ground.groundOf(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const pose = pure.createPose(skeleton)
  const compiled = pure.compileSequence(skeleton, animation)
  const samples = Math.min(MAX_SAMPLES, Math.ceil(animation.duration * SAMPLES_PER_SECOND))
  let x = 0
  let z = 0
  for (let k = 0; k <= samples; k++) {
    const t = (k / samples) * animation.duration
    pure.samplePose(compiled, t, pose)
    pure.poseSkeleton(skeleton, pose, posed, false)
    pure.ground.placeGroundFrame(ground.volume, animation, t, posed)
    for (let i = 0; i < skeleton.count; i++) {
      x = Math.max(x, Math.abs(posed.position[i * 3]!), Math.abs(posed.end[i * 3]!))
      z = Math.max(z, Math.abs(posed.position[i * 3 + 2]!), Math.abs(posed.end[i * 3 + 2]!))
    }
  }
  return { x, z }
}

/** The centres along x of bodies side by side, centred on 0, each pair apart by the two reaches (no body's sweep enters its neighbour's). */
export function rowCentres(reaches: readonly number[]): number[] {
  const centres: number[] = []
  let at = 0
  reaches.forEach((reach, i) => {
    if (i > 0) at += reaches[i - 1]! + reach
    centres.push(at)
  })
  const middle = (centres[centres.length - 1]! + 0) / 2
  return centres.map((x) => x - middle)
}
