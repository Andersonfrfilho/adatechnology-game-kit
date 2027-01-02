/** What `strip.mjs` bundles: a clip of a body drawn as a strip of stick figures, from the source of the packages, and what the eye misses in it, in numbers. */
import { skeleton as pure } from '@adatechnology/game-characters'

type Pose = pure.MixablePose
export type Clip = { readonly name: string; readonly frames: readonly Pose[]; readonly seconds: number; readonly cyclic: boolean; /** Across the way at the middle, metres. */ readonly wall?: { readonly height: number; readonly thickness: number } }
type View = 'side' | 'front' | 'quarter'

const SAMPLES_PER_SECOND = 60
const YAW: Readonly<Record<View, number>> = { front: 0, quarter: 0.6, side: Math.PI / 2 }
const [CELL, ROW, SCALE, FLOOR] = [170, 190, 85, 168]
const [LEFT, RIGHT, TRUNK, HEAD] = ['#c33', '#36c', '#555', '#a70']
const SIDES = [['L', LEFT], ['R', RIGHT]] as const
const BONES: readonly (readonly [from: string, to: string, width: number, colour: string])[] = [
  ['pelvis', 'lumbar', 9, TRUNK], ['lumbar', 'thoracic', 11, TRUNK], ['thoracic', 'neck', 12, TRUNK], ['neck', 'head', 8, HEAD],
  ...SIDES.flatMap(([s, c]) => [['thoracic', `shoulder${s}`, 5, c], [`shoulder${s}`, `elbow${s}`, 5, c], [`elbow${s}`, `wrist${s}`, 4, c], ['pelvis', `hip${s}`, 6, c], [`hip${s}`, `knee${s}`, 7, c], [`knee${s}`, `ankle${s}`, 5, c], [`ankle${s}`, `toes${s}`, 4, c], [`wrist${s}`, `middleDIP${s}`, 3, c]] as const),
]

export const bodyOf = (stature: number, sex: 'male' | 'female', age: number): pure.Skeleton => pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age, build: 1 }))

const groundClip = (body: pure.Skeleton, id: string): pure.ground.GroundAnimation | undefined => pure.ground.groundAnimationsOf(body).find((clip) => clip.id === id)
/** The clip `id` walked on a leg that hurts (`pure.createLimpLayer`). */
export const limpingClip = (body: pure.Skeleton, id: string, side: 'L' | 'R', share = 1): Clip => {
  const clip = pure.DEMO_SEQUENCES.find((one) => one.id === id)!
  const compiled = pure.compileSequence(body, clip)
  const lay = pure.createLimpLayer(body)
  const pose = pure.createPose(body)
  const posed = pure.createPosedSkeleton(body)
  const count = Math.ceil(clip.duration * SAMPLES_PER_SECOND)
  const frames = Array.from({ length: count }, (_, k) => {
    pure.samplePose(compiled, (k / (count - 1)) * clip.duration, pose)
    lay(pose, { side, share }, k / (count - 1))
    pure.poseSkeleton(body, pose, posed, true)
    return pure.mixablePoseOf(body, posed)
  })
  return { name: `limp_${side}:${id}`, frames, seconds: clip.duration, cyclic: true }
}
/** A clip of the catalogue by its id, as the drawing samples it. */
export const clipOf = (body: pure.Skeleton, id: string): Clip => {
  // hidden behind walls of several heights, each shoulder to it, beside the squat it comes from
  if (id === 'cover') {
    const poses = ([[0.95, 'L'], [0.95, 'R'], [0.8, 'L'], [1.1, 'L']] as const).map(([wall, side]) => {
      const posed = pure.createPosedSkeleton(body)
      pure.poseSkeleton(body, pure.coverPoseOf(body, wall, side).pose, posed, true)
      return pure.mixablePoseOf(body, posed)
    })
    return { name: 'cover', frames: [clipOf(body, 'crouch_idle').frames[0]!, ...poses], seconds: 0, cyclic: false }
  }
  const onFloor = groundClip(body, id)
  const clip = onFloor ?? pure.DEMO_SEQUENCES.find((one) => one.id === id)
  if (!clip) throw new Error(`no clip "${id}": see --list`)
  const compiled = pure.compileSequence(body, clip)
  const pose = pure.createPose(body)
  const posed = pure.createPosedSkeleton(body)
  const count = Math.max(2, Math.ceil(clip.duration * SAMPLES_PER_SECOND))
  const frames = Array.from({ length: count }, (_, k) => {
    const t = Math.min(clip.duration - 1e-6, (k / (count - 1)) * clip.duration)
    pure.samplePose(compiled, t, pose)
    pure.poseSkeleton(body, pose, posed, onFloor ? false : pure.standOf(compiled.sequence))
    if (onFloor) pure.ground.placeGroundFrame(pure.ground.groundOf(body).volume, onFloor, t, posed)
    return pure.mixablePoseOf(body, posed)
  })
  return { name: id, frames, seconds: clip.duration, cyclic: clip.loop !== false }
}
export const clipIds = (body: pure.Skeleton): readonly string[] => [...pure.DEMO_SEQUENCES.map((clip) => clip.id), ...pure.ground.groundAnimationsOf(body).map((clip) => clip.id)]

/** The dead's own movements, made by code and not by a clip of the catalogue. */
export const undeadClips = (body: pure.Skeleton): readonly Clip[] => {
  const lastOf = (id: string): Pose => clipOf(body, id).frames.at(-1)!
  const stances = pure.undeadStancesOf(body)
  const seconds = pure.UNDEAD_RISE_SECONDS
  const count = Math.ceil(seconds * SAMPLES_PER_SECOND)
  const lying = { back: pure.limpFaceUp(body, lastOf('knockout_back')), left: pure.limpOnSide(body, lastOf('knockout_left'), 'L'), right: pure.limpOnSide(body, lastOf('knockout_right'), 'R'), prone: pure.limpFaceDown(body, clipOf(body, 'prone_idle').frames[0]!) }
  const twisted = pure.undeadTwistedStancesOf(body)
  const rises = pure.undeadRisesOf(body, lying, stances[0]!, count)
  const folded = pure.undeadRisesOf(body, lying, twisted[0]!, count, 'folded')
  const again = Math.ceil(pure.undeadRiseSecondsOf('relapse') * SAMPLES_PER_SECOND)
  const fast = pure.UNDEAD_FAST_WAYS.map((way) => ({ way, rises: pure.undeadRisesOf(body, lying, stances[0]!, Math.ceil(pure.undeadRiseSecondsOf(way) * SAMPLES_PER_SECOND) + 1, way) }))
  const relapses = pure.undeadRisesOf(body, lying, stances[0]!, again, 'relapse')
  const folds = new Float64Array(3)
  const backwards = pure.undeadBackRiseOf(body, lying.back, stances[0]!, count).map((frame, k, all) => {
    const kept: Pose = { position: Float64Array.from(frame.position), orientation: Float64Array.from(frame.orientation), angles: frame.angles, low: 0 }
    pure.spineFoldsAt(k / (all.length - 1), folds)
    pure.foldSpine(body, kept, folds)
    return kept
  })
  const broken = [...stances.slice(0, 2), ...twisted].map((pose, n) => {
    const kept: Pose = { position: Float64Array.from(pose.position), orientation: Float64Array.from(pose.orientation), angles: pose.angles, low: pose.low }
    pure.breakFoot(body, kept, n % 2 ? 'R' : 'L', (n < 2 ? 1 : -1) * (Math.PI / 2) * (n % 2 ? -1 : 1))
    return kept
  })
  const life = pure.createUndeadLife(body)
  const alive = (from: (t: number) => Pose, lasts: number, share: number, risen: (t: number) => number): readonly Pose[] =>
    Array.from({ length: Math.ceil(lasts * SAMPLES_PER_SECOND) }, (_, k) => {
      const out = pure.createMixablePose(body)
      life(from(k / SAMPLES_PER_SECOND), k / SAMPLES_PER_SECOND, 777, share, share, risen(k / SAMPLES_PER_SECOND), 1, out)
      return out
    })
  // seen from the wall, not from the body
  const overWalls = pure.OVER_WALL_WAYS.map((way, n) => {
    const over = pure.overWallFramesOf(body, stances[0]!, lying[way.lies === 'feet' ? 'prone' : way.lies], 101, n)
    return over.frames.map((frame, k): Pose => {
    const kept: Pose = { position: Float64Array.from(frame.position), orientation: Float64Array.from(frame.orientation), angles: frame.angles, low: 0 }
    const seconds = (k / (over.frames.length - 1)) * over.duration
    pure.movePose(body, kept, way.asideAt(seconds), 0, way.alongAt(seconds), 0)
    return kept
    })
  })
  // from the foot of the pile up a high wall by its hands and over it, each change as the crowd's drawing mixes it, seen from the wall
  const { from: high, to: chestOver, pace, grips, before } = pure.UNDEAD_HAUL
  const climbsOver = pure.OVER_WALL_WAYS.filter(({ lies }) => lies !== 'feet').map((way, n) => {
    const hauls = pure.undeadClimbOf(body, 'hauls', SAMPLES_PER_SECOND)
    const over = pure.overWallFramesOf(body, stances[0]!, lying[way.lies === 'feet' ? 'prone' : way.lies], 101, n)
    const [reached, last, from] = [pure.undeadClimbOf(body, 'reaches', SAMPLES_PER_SECOND).frames[0]!, hauls.frames.at(-1)!, [0.5, 0.3][n]!]
    const mixed = pure.createMixablePose(body)
    const seenAt = (was: Pose, next: Pose, since: number, along: number, up: number, hands: 'take' | 'leave'): Pose => {
      pure.undeadFollow(body, was, next, Math.min(since, pure.UNDEAD_FOLLOW_SECONDS), mixed, since < pure.UNDEAD_FOLLOW_SECONDS ? { along, half: pure.WALL_HALF, height: high - up, hands, since: since > 0 ? 1 / SAMPLES_PER_SECOND : undefined } : undefined)
      const out: Pose = { position: mixed.position.slice(), orientation: mixed.orientation.slice(), angles: mixed.angles.slice(), low: mixed.low }
      pure.movePose(body, out, 0, up, along, 0)
      return out
    }
    const up = Array.from({ length: Math.ceil((grips + hauls.duration) * SAMPLES_PER_SECOND) }, (_, k) => {
      const since = k / SAMPLES_PER_SECOND
      const pulls = Math.max(0, since - grips)
      return seenAt(reached, hauls.frames[Math.min(hauls.frames.length - 1, Math.round(pulls * SAMPLES_PER_SECOND))]!, since, -before - 0.3 * Math.exp(-14 * since), pace * pulls, 'take')
    })
    const down = Array.from({ length: Math.ceil((way.seconds - from) * SAMPLES_PER_SECOND) }, (_, k) => {
      const [since, seconds] = [k / SAMPLES_PER_SECOND, from + k / SAMPLES_PER_SECOND]
      return seenAt(last, over.frames[Math.min(100, Math.round((seconds / way.seconds) * 100))]!, since, way.alongAt(seconds) - (before + way.alongAt(from)) * Math.exp(-7 * since), high - chestOver + pure.overWallLiftAt(seconds, chestOver, n), 'leave')
    })
    return [...up, ...down]
  })
  const front = pure.undeadFrontFallOf(body, stances[0]!, lying.prone, SAMPLES_PER_SECOND)
  return [
    ...overWalls.map((frames, n) => ({ name: `undead:over_wall${['', '_roll', '_heap', '_heap_other'][n]}`, frames, seconds: pure.OVER_WALL_WAYS[n]!.seconds, cyclic: false, wall: { height: pure.OVER_WALL_HEIGHT, thickness: 0.2 } })),
    ...climbsOver.map((frames, n) => ({ name: `undead:climb_over${n === 0 ? '' : '_roll'}`, frames, seconds: frames.length / SAMPLES_PER_SECOND, cyclic: false, wall: { height: high, thickness: 2 * pure.WALL_HALF } })),
    // seen from where it stood, not from the body
    ...(['back', 'front', 'left', 'right', 'hurled'] as const).map((side) => {
      const roll = pure.UNDEAD_ROLLS[side]
      const { frames, duration } = pure.undeadRollFramesOf(body, stances[0]!, lying, side, SAMPLES_PER_SECOND)
      frames.forEach((frame, k) => pure.movePose(body, frame, 0, 0, roll.ahead * roll.alongAt((k / (frames.length - 1)) * duration), 0))
      return { name: `undead:roll_${side}`, frames, seconds: duration, cyclic: false }
    }),
    ...pure.UNDEAD_DROPS.map((drop, n) => {
      const { frames, duration } = pure.undeadDropFramesOf(body, stances[0]!, lying, n, SAMPLES_PER_SECOND)
      frames.forEach((frame, k) => pure.movePose(body, frame, 0, 0, drop.alongAt((k / (frames.length - 1)) * duration), 0))
      return { name: `undead:drop_${n}`, frames, seconds: duration, cyclic: false }
    }),
    { name: 'undead:fall_front', frames: front.frames, seconds: front.duration, cyclic: false },
    ...[false, true].map((isMirrored) => {
      const { frames, duration } = pure.undeadLungeOf(body, SAMPLES_PER_SECOND, isMirrored)
      frames.forEach((frame, k) => pure.movePose(body, frame, 0, 0, pure.undeadLungeAt(k / SAMPLES_PER_SECOND), 0))
      return { name: `undead:lunge${isMirrored ? '_other' : ''}`, frames, seconds: duration, cyclic: false }
    }),
    ...[false, true].map((isMirrored) => {
      const { frames, duration } = pure.undeadBrakeOf(body, SAMPLES_PER_SECOND, isMirrored)
      frames.forEach((frame, k) => pure.movePose(body, frame, 0, 0, pure.undeadBrakeAt(k / SAMPLES_PER_SECOND), 0))
      return { name: `undead:brake${isMirrored ? '_other' : ''}`, frames, seconds: duration, cyclic: false }
    }),
    { name: 'undead:feeding', ...(({ frames, duration }) => ({ frames, seconds: duration }))(pure.undeadFeedingOf(body)), cyclic: true },
    { name: 'undead:turning', ...(({ frames, duration }) => ({ frames, seconds: duration }))(pure.undeadTurningOf(body, lying.back)), cyclic: false },
    { name: 'undead:sick', frames: (['forearm', 'shoulder', 'leg'] as const).flatMap((site) => pure.sickPosesOf(body, site, 'L').map((angles) => { const posed = pure.createPosedSkeleton(body); pure.poseSkeleton(body, angles, posed, true); return pure.mixablePoseOf(body, posed) })), seconds: 0, cyclic: false },
    ...[7, 42].map((id) => {
      // the run with the balance of one of them laid over it, for six seconds
      const run = pure.compileSequence(body, pure.DEMO_SEQUENCES.find((clip) => clip.id === 'undead_run')!)
      const [angles, posed, balance] = [pure.createPose(body), pure.createPosedSkeleton(body), new Float64Array(pure.UNDEAD_BALANCE_SIZE)]
      const frames = Array.from({ length: 6 * SAMPLES_PER_SECOND }, (_, n) => {
        pure.samplePose(run, (n / SAMPLES_PER_SECOND) % run.sequence.duration, angles)
        pure.poseSkeleton(body, angles, posed, pure.standOf(run.sequence))
        const frame = pure.mixablePoseOf(body, posed)
        pure.undeadBalanceAt(id, n / SAMPLES_PER_SECOND, balance)
        pure.tipBalance(body, frame, balance)
        return frame
      })
      return { name: `undead:run_balance_${id}`, frames, seconds: 6, cyclic: false }
    }),
    ...(['crushed', 'reaches', 'scrambles', 'hauls', 'clings', 'clutches', 'clambers'] as const).map((climb) => {
      const { frames, duration } = pure.undeadClimbOf(body, climb, SAMPLES_PER_SECOND)
      return { name: `undead:climb_${climb}`, frames, seconds: duration, cyclic: climb !== 'hauls' }
    }),
    ...[false, true].map((isLying) => ({ name: isLying ? 'undead:leg_bite_lying' : 'undead:leg_bite', ...(({ lunge, chew, tear }) => ({ frames: [...lunge, ...chew, ...tear] }))(pure.biteFramesOf(body, pure.biteHoldOf(body, body, 'leg', 'L', isLying))), seconds: 0, cyclic: false })),
    { name: 'undead:lying', frames: [lying.back, lying.left, lying.right, lying.prone], seconds: 0, cyclic: false },
    { name: 'undead:stances', frames: [...stances, ...twisted], seconds: 0, cyclic: false },
    { name: 'undead:broken_foot', frames: broken, seconds: 0, cyclic: false },
    { name: 'undead:idle', frames: alive(() => stances[1]!, 6, 1, () => 1e3), seconds: 6, cyclic: false },
    ...(['back', 'left', 'right', 'front'] as const).map((side) => ({ name: `undead:rise_${side}`, frames: alive((t) => rises[side].frames[Math.min(count - 1, Math.round(t * SAMPLES_PER_SECOND))]!, seconds, 0, (t) => t - seconds), seconds, cyclic: false })),
    ...fast.flatMap(({ way, rises }) => (['front', 'back', 'left'] as const).map((side) => ({ name: `undead:fast_${side}_${way}`, frames: rises[side].frames, seconds: pure.undeadRiseSecondsOf(way, side), cyclic: false }))),
    ...(['back', 'front'] as const).map((side) => ({ name: `undead:relapse_${side}`, frames: relapses[side].frames, seconds: pure.undeadRiseSecondsOf('relapse'), cyclic: false })),
    { name: 'undead:backwards', frames: backwards, seconds, cyclic: false },
    ...(['back', 'front'] as const).map((side) => ({ name: `undead:fold_${side}`, frames: alive((t) => folded[side].frames[Math.min(count - 1, Math.round(t * SAMPLES_PER_SECOND))]!, seconds, 0, (t) => t - seconds), seconds, cyclic: false })),
  ]
}

/** A frightened person's movements, made by code too; the startle seen from where it stood. */
export const fearClips = (body: pure.Skeleton): readonly Clip[] =>
  (['watches', 'recoils', 'cowers', 'begs'] as const).map((fear) => {
    const { frames, duration } = pure.personFearOf(body, fear, SAMPLES_PER_SECOND)
    if (fear === 'recoils') frames.forEach((frame, k) => pure.movePose(body, frame, 0, 0, pure.personRecoilAt(k / SAMPLES_PER_SECOND), 0))
    return { name: `fear:${fear}`, frames, seconds: duration, cyclic: fear !== 'recoils' }
  })

/** Numbers of a clip: how far its lowest point goes from the floor, its fastest joint, the hardest change of speed, how much of it stands still, its straightest knees, and whether both arms do the same. */
export const measure = (body: pure.Skeleton, { name, frames, seconds, cyclic }: Clip): Record<string, string | number> => {
  if (seconds === 0) return { clip: name, frames: frames.length, floorMaxCm: +(100 * Math.max(...frames.map((frame) => Math.abs(frame.low)))).toFixed(1) }
  const dt = seconds / (frames.length - 1)
  const joints = ['pelvis', 'thoracic', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'hipL', 'hipR', 'kneeL', 'kneeR'] as const
  const speeds = joints.map((joint) => {
    const at = body.index.get(joint)! * 4
    return frames.slice(1).map((frame, k) => {
      const [a, b] = [frames[k]!.orientation, frame.orientation]
      return (2 * Math.acos(Math.min(1, Math.abs(a[at]! * b[at]! + a[at + 1]! * b[at + 1]! + a[at + 2]! * b[at + 2]! + a[at + 3]! * b[at + 3]!))) * (180 / Math.PI)) / dt
    })
  })
  let [fastest, fastestAt, jolt, joltAt] = [0, '', 0, '']
  speeds.forEach((speed, n) => speed.forEach((v, k) => {
    if (v > fastest) [fastest, fastestAt] = [v, `${joints[n]}@${(k * dt).toFixed(2)}`]
    const change = k > 0 ? Math.abs(v - speed[k - 1]!) : 0
    if (change > jolt) [jolt, joltAt] = [change, `${joints[n]}@${(k * dt).toFixed(2)}`]
  }))
  const still = speeds[0]!.filter((_, k) => speeds.every((speed) => speed[k]! < 3)).length / speeds[0]!.length
  const angle = (frame: Pose, joint: string): number => frame.angles[pure.poseSlot(body, joint, 'flexion')]!
  const change = (joint: string): number[] => frames.slice(1).map((frame, k) => angle(frame, joint) - angle(frames[k]!, joint))
  return {
    clip: name, seconds: +seconds.toFixed(2), floorMaxCm: +(100 * Math.max(...frames.map((frame) => Math.abs(frame.low)))).toFixed(1), fastest: `${fastest.toFixed(0)}°/s ${fastestAt}`, jolt: `${jolt.toFixed(0)}°/s ${joltAt}`,
    stillPercent: Math.round(still * 100), kneesMin: `${Math.min(...frames.map((f) => angle(f, 'kneeL'))).toFixed(0)}/${Math.min(...frames.map((f) => angle(f, 'kneeR'))).toFixed(0)}`,
    armsTogether: +correlation(change('elbowL'), change('elbowR')).toFixed(2), loop: cyclic ? 'yes' : 'no',
  }
}
/** The limbs a movement is read by, one by one (rule 21), and the joints that tell where each is. */
const LIMBS: Readonly<Record<string, readonly string[]>> = {
  head: ['head'], trunk: ['pelvis', 'thoracic'],
  ...Object.fromEntries(SIDES.flatMap(([s]) => [[`arm${s}`, [`shoulder${s}`, `elbow${s}`]], [`hand${s}`, [`wrist${s}`, `middleDIP${s}`]], [`leg${s}`, [`hip${s}`, `knee${s}`]], [`foot${s}`, [`ankle${s}`, `toes${s}`]]])),
}
const jointAt = (body: pure.Skeleton, frame: Pick<Pose, 'position'>, joint: string): readonly [number, number, number] => {
  const at = body.index.get(joint)! * 3
  return [frame.position[at]!, frame.position[at + 1]!, frame.position[at + 2]!]
}
const between = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)
/** Each limb against the frame before: its fastest moment (metres a second, and when), and `WALL` with how deep it is in the wall of the clip where it goes through it. */
export const limbsOf = (body: pure.Skeleton, { name, frames, seconds, wall }: Clip): Record<string, string> => {
  const dt = seconds / (frames.length - 1)
  const row: Record<string, string> = { clip: name }
  for (const [limb, joints] of Object.entries(LIMBS)) {
    let [most, at, deepest, deepestAt] = [0, 0, 0, 0]
    frames.forEach((frame, k) => {
      const [from, to] = [jointAt(body, frame, joints[0]!), jointAt(body, frame, joints.at(-1)!)]
      if (k > 0) for (const joint of joints) {
        const speed = between(jointAt(body, frame, joint), jointAt(body, frames[k - 1]!, joint)) / dt
        if (speed > most) [most, at] = [speed, k * dt]
      }
      if (wall) for (let share = 0; share <= 1; share += 0.1) {
        const [y, z] = [from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share]
        const deep = Math.min(wall.thickness / 2 - Math.abs(z), wall.height - y)
        if (deep > deepest) [deepest, deepestAt] = [deep, k * dt]
      }
    })
    row[limb] = `${most.toFixed(1)}@${at.toFixed(2)}${deepest > 0.005 ? ` WALL ${(deepest * 100).toFixed(0)}cm@${deepestAt.toFixed(2)}` : ''}`
  }
  return row
}
/** What is kept of a clip to tell another version of it from: where its joints are. */
export type Kept = { readonly name: string; readonly seconds: number; readonly frames: readonly (readonly number[])[] }
export const keep = ({ name, seconds, frames }: Clip): Kept => ({ name, seconds, frames: frames.map(({ position }) => Array.from(position, (v) => +v.toFixed(4))) })
/** The frame of the version before that is as far into it as frame `k` of `count`. */
const frameBefore = (before: Kept, k: number, count: number): { readonly position: Float64Array } => ({ position: Float64Array.from(before.frames[Math.round((k / Math.max(1, count - 1)) * (before.frames.length - 1))]!) })
/** Each limb against the version before: how far it is from where it was at the same share of the movement, at the most (centimetres, and when). Null: nothing moved. */
export const changesOf = (body: pure.Skeleton, { name, frames, seconds }: Clip, before: Kept): Record<string, string> | null => {
  const row: Record<string, string> = { clip: name, seconds: `${before.seconds.toFixed(2)} > ${seconds.toFixed(2)}` }
  let isMoved = before.seconds !== seconds
  for (const [limb, joints] of Object.entries(LIMBS)) {
    let [most, at] = [0, 0]
    frames.forEach((frame, k) => {
      const was = frameBefore(before, k, frames.length)
      for (const joint of joints) {
        const far = between(jointAt(body, frame, joint), jointAt(body, was, joint))
        if (far > most) [most, at] = [far, k]
      }
    })
    if (most > 0.002) isMoved = true
    row[limb] = most > 0.002 ? `${(most * 100).toFixed(0)}cm@${((at / Math.max(1, frames.length - 1)) * seconds).toFixed(2)}` : '-'
  }
  return isMoved ? row : null
}
const correlation = (a: readonly number[], b: readonly number[]): number => {
  const mean = (v: readonly number[]): number => v.reduce((sum, x) => sum + x, 0) / v.length
  const [ma, mb] = [mean(a), mean(b)]
  const [aa, bb, ab] = a.reduce(([x, y, z], v, k) => [x + (v - ma) ** 2, y + (b[k]! - mb) ** 2, z + (v - ma) * (b[k]! - mb)] as const, [0, 0, 0] as readonly [number, number, number])
  return aa * bb > 0 ? ab / Math.sqrt(aa * bb) : 0
}

/** The strips of `clips`, one row for each view: left red, right blue, the nose the black line, the floor grey; the version `before`, pale behind it. */
export const strip = (body: pure.Skeleton, clips: readonly Clip[], views: readonly View[], cells: number, before: readonly Kept[] = []): string => {
  const rows = clips.flatMap((clip) => views.map((view) => ({ clip, view })))
  const drawn = rows.map(({ clip, view }, row) => {
    const top = row * ROW
    const count = clip.seconds === 0 ? clip.frames.length : cells
    const [c, s] = [Math.cos(YAW[view]), Math.sin(YAW[view])]
    const known = before.find((one) => one.name === clip.name)
    const cellsDrawn = Array.from({ length: count }, (_, k) => {
      const frame = clip.frames[Math.round((k / Math.max(1, count - 1)) * (clip.frames.length - 1))]!
      const [x0, y0] = [k * CELL + CELL / 2, top + FLOOR]
      const at = (v: readonly number[]): readonly [number, number] => [x0 + (v[0]! * c + v[2]! * s) * SCALE, y0 - v[1]! * SCALE + (v[0]! * s - v[2]! * c) * SCALE * 0.12]
      const was = known && frameBefore(known, k, count)
      const joint = (name: string): number[] => [...frame.position.slice(body.index.get(name)! * 3, body.index.get(name)! * 3 + 3)]
      const line = (a: readonly number[], b: readonly number[], width: number, colour: string): string => {
        const [[x1, y1], [x2, y2]] = [at(a), at(b)]
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>`
      }
      const [qx, qy, qz, qw] = [...frame.orientation.slice(body.index.get('head')! * 4, body.index.get('head')! * 4 + 4)] as [number, number, number, number]
      const front = [2 * (qx * qz + qw * qy), 2 * (qy * qz - qw * qx), 1 - 2 * (qx * qx + qy * qy)]
      const up = [2 * (qx * qy - qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz + qw * qx)]
      const skull = joint('head').map((v, n) => v + up[n]! * 0.09)
      const [hx, hy] = at(skull)
      return [
        `<line x1="${x0 - 80}" x2="${x0 + 80}" y1="${y0}" y2="${y0}" stroke="#bbb"/>`, clip.wall && view === 'side' ? `<rect x="${x0 - (clip.wall.thickness / 2) * SCALE}" y="${y0 - clip.wall.height * SCALE}" width="${clip.wall.thickness * SCALE}" height="${clip.wall.height * SCALE}" fill="#ddd"/>` : '', ...(was ? BONES.map(([a, b, width]) => line(jointAt(body, was, a), jointAt(body, was, b), width, '#d9d9d9')) : []), ...BONES.map(([a, b, width, colour]) => line(joint(a), joint(b), width, colour)),
        `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="10" fill="${HEAD}"/>`, line(skull, skull.map((v, n) => v + front[n]! * 0.15), 3, '#000'),
        clip.seconds > 0 ? `<text x="${x0 - 14}" y="${top + 184}" font-size="10" fill="#888">${((k / Math.max(1, count - 1)) * clip.seconds).toFixed(2)}s</text>` : '',
      ].join('')
    })
    return `<text x="4" y="${top + 12}" font-size="12">${clip.name} (${view})</text>${cellsDrawn.join('')}`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" font-family="sans-serif" width="${CELL * cells}" height="${ROW * rows.length}"><rect width="100%" height="100%" fill="#fff"/>${drawn.join('')}</svg>`
}
