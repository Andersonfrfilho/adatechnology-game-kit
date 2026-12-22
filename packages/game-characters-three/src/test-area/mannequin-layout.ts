import { skeleton as pure } from '@adatechnology/game-characters'

/** Most samples of one sequence read for the reach (a long sweep is read at a coarser step than a stride). */
const MAX_SAMPLES = 120
/** At least this many samples a second of a sequence, so a fast cycle (the run, 0.7 s) is read finer than the stride. */
const SAMPLES_PER_SECOND = 60

/**
 * How far from its own vertical axis any joint or segment end of the body goes over every animation of the catalogue (`bodyAnimationsOf`: the demo sequences, the ported clips and the sweep of every joint), metres, read from the pure
 * skeleton by posing it through the sequences. Radial, so it holds for any yaw the checks turn the bodies to. The skin is not in it: the mannequin adds its own thickness.
 */
export function jointReachOf(skeleton: pure.Skeleton): number {
  const known = REACHES.get(skeleton)
  if (known !== undefined) return known
  const posed = pure.createPosedSkeleton(skeleton)
  const pose = pure.createPose(skeleton)
  let reach = 0
  const read = (): void => {
    for (let i = 0; i < skeleton.count; i++) {
      reach = Math.max(reach, Math.hypot(posed.position[i * 3]!, posed.position[i * 3 + 2]!), Math.hypot(posed.end[i * 3]!, posed.end[i * 3 + 2]!))
    }
  }
  for (const sequence of pure.bodyAnimationsOf(skeleton)) {
    const compiled = pure.compileSequence(skeleton, sequence)
    const samples = Math.min(MAX_SAMPLES, Math.ceil(sequence.duration * SAMPLES_PER_SECOND))
    for (let k = 0; k <= samples; k++) {
      pure.sampleSequence(compiled, (k / samples) * sequence.duration, pose)
      pure.poseSkeleton(skeleton, pose, posed, pure.standOf(sequence))
      read()
    }
  }
  REACHES.set(skeleton, reach)
  return reach
}
/**
 * The reach read for each skeleton (it compiles and poses every animation of the catalogue: 2 to 3 s a body, 20 s for the row): the area opened again on the page's same skeletons
 * (`skeletonOfMannequinBody`) reads it from here.
 */
const REACHES = new WeakMap<pure.Skeleton, number>()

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
