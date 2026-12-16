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
      pure.poseSkeleton(skeleton, pose, posed)
      read()
    }
  }
  return reach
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
