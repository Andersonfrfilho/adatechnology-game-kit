import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'

/**
 * A rise from the floor moves as a person does (owner, 2026-12-22: "a subida da queda está muito robotizada", "a forma que ele gira no chão, deslizando"). Played as `samplePose` plays the keys,
 * the body stopped dead at every posture of a rise (10 to 15 stops, every joint arriving at once) and a body turning over on the floor turned about its root, everything on the floor sliding
 * (1.5 to 2.7 m summed over the turn). As a body plays it (`createRiseMotion`), 120 frames a second, one adult man: it stops only where a posture is held, the head and the arms come after the
 * hip, and what is on the floor in a turn rolls instead of sliding.
 */
const MAN = pure.buildSkeleton(pure.bodyMeasuresOf({ stature: 1.76, sex: 'male', age: 30, build: 1, muscularity: 'medium' }))
const ground = pure.ground.groundOf(MAN)
const V = ground.volume
const HZ = 120
const TRACK = ['pelvis', 'thoracic', 'head', 'wristL', 'wristR'].map((j) => MAN.index.get(j)! * 3)
const RISES = ['get_up', 'knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_back', 'shove_get_up_forward', 'shove_get_up_left_tired_l', 'knockout_get_up_back_tired_r_wobble']
// (`shove_get_up_back` rises from the seat over the strong knee since `fix/levantar-sentado-joelho`: it turns over nowhere, below)
const EVERY_RISE = pure.ground.GROUND_CLIPS.map((c) => c.id).filter((id) => id.includes('get_up'))
const TURNS = ['knockout_get_up_back', 'knockout_get_up_left', 'knockout_get_up_right', 'shove_get_up_left', 'shove_get_up_right']
/** The rises from the seat (owner, 2026-12-21: the strong knee up, the hands down, no turn onto a side). */
const SEATED = ['shove_get_up_back', 'shove_get_up_back_tired_l', 'shove_get_up_back_tired_r']
/** The postures a body turns over through on the floor. */
const TURNING = ['supine_turn_l', 'roll_side_l', 'hip_roll_l', 'hip_roll_r', 'prone_turn_l', 'prone_turn_r']

type Frame = { readonly t: number; readonly posed: pure.PosedSkeleton; readonly pose: Float64Array }
const playOf = (id: string): { animation: pure.ground.GroundAnimation; compiled: pure.CompiledSequence; frames: Frame[]; duration: number } => {
  const animation = pure.ground.groundAnimationsOf(MAN).find((a) => a.id === id)!
  const compiled = pure.compileSequence(MAN, animation)
  const motion = pure.createRiseMotion(MAN, compiled, animation)
  const pose = pure.createPose(MAN)
  const frames: Frame[] = []
  for (let i = 0; i / HZ < motion.duration; i++) {
    const at = motion.sample(i / HZ, pose)
    const posed = pure.createPosedSkeleton(MAN)
    pure.poseSkeleton(MAN, pose, posed, false)
    pure.ground.placeGroundFrame(V, animation, at, posed)
    frames.push({ t: i / HZ, posed, pose: Float64Array.from(pose) })
  }
  return { animation, compiled, frames, duration: motion.duration }
}

/** The points of the body on the floor in a frame (the lowest point of each element within 1.5 cm of it), as points of the body: the joint and where in its frame. */
const P = new Float64Array(3)
const rotate = (q: Float64Array, o: number, v: readonly number[], inverse: boolean): number[] => {
  const s = inverse ? -1 : 1
  const [qx, qy, qz, qw] = [s * q[o]!, s * q[o + 1]!, s * q[o + 2]!, q[o + 3]!]
  const [x, y, z] = v as [number, number, number]
  const [tx, ty, tz] = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)]
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx]
}
const onFloor = (posed: pure.PosedSkeleton): { joint: number; local: number[] }[] => {
  const out: { joint: number; local: number[] }[] = []
  for (let e = 0; e < V.count; e++) {
    if (pure.ground.lowestPointOf(V, posed, e, P, 0) > 0.015) continue
    const joint = V.elements[e * pure.ground.ELEMENT_STRIDE]!
    out.push({ joint, local: rotate(posed.orientation, joint * 4, [P[0]! - posed.position[joint * 3]!, P[1]! - posed.position[joint * 3 + 1]!, P[2]! - posed.position[joint * 3 + 2]!], true) })
  }
  return out
}
const worldOf = (posed: pure.PosedSkeleton, point: { joint: number; local: number[] }): number[] => {
  const o = rotate(posed.orientation, point.joint * 4, point.local, false)
  return [posed.position[point.joint * 3]! + o[0]!, posed.position[point.joint * 3 + 1]! + o[1]!, posed.position[point.joint * 3 + 2]! + o[2]!]
}

describe('a rise moves as a person does', () => {
  it.each(EVERY_RISE)('%s: no stop-and-go (a hold in the middle counts as a stop), and as long as the clip', (id) => {
    const { animation, frames, duration } = playOf(id)
    expect(duration).toBeCloseTo(animation.duration, 9)
    const speeds = TRACK.map((j) => frames.map((f, i) => (i === 0 ? 0 : Math.hypot(f.posed.position[j]! - frames[i - 1]!.posed.position[j]!, f.posed.position[j + 1]! - frames[i - 1]!.posed.position[j + 1]!, f.posed.position[j + 2]! - frames[i - 1]!.posed.position[j + 2]!) * HZ)))
    const peaks = speeds.map((s) => Math.max(...s))
    // where it lies or sits before it starts and where it stands at the end are not stops of the rise; everything between is, a hold too
    const from = Math.max(0.15, animation.keys.find((k) => !k.between)!.holdUntil + 0.05)
    const to = animation.keys.find((k) => !k.between && k.posture === 'stand')!.t - 0.12
    const stops: string[] = []
    let still = false
    let run = 0
    let longest = 0
    for (let i = 1; i < frames.length; i++) {
      const t = frames[i]!.t
      // every part tracked under 5 % of its fastest, away from the ends
      const now = t > from && t < to && speeds.every((s, j) => s[i]! < 0.05 * peaks[j]!)
      if (now && !still) stops.push(t.toFixed(2))
      still = now
      run = now ? run + 1 : 0
      longest = Math.max(longest, run)
    }
    // played as the keys are: 10 to 17 stops in a rise; 1 to 8 with the joints in sequence, a tired body frozen 0.23 to 0.28 s nearly straight on one leg (2026-12-22). Now none in the tired
    // rises (0 or 1) and at most one in the firm ones, 8 to 17 ms: the pelvis turning from down to up as the back foot comes beside the front one
    expect(stops.length, `${id}: stops at ${stops.join(', ')} s`).toBeLessThanOrEqual(1)
    expect(longest / HZ, `${id}: the longest stop, s`).toBeLessThan(0.03)
    // and in m/s, not only against its own peak: over the last stretch up something of the body still moves in every frame (measured 2026-12-22, the slowest frame: 78 to 85 cm/s firm, 12 to 19
    // tired, for this man)
    let slowest = Infinity
    for (let i = 1; i < frames.length; i++) if (frames[i]!.t >= to - 0.6 && frames[i]!.t <= to) slowest = Math.min(slowest, Math.max(...speeds.map((s) => s[i]!)))
    expect(slowest, `${id}: the slowest frame of the last stretch up, m/s`).toBeGreaterThan(id.includes('_tired_') ? 0.1 : 0.6)
  }, 120000)

  // the rises from the seat are held to their own order below: up off the seat the trunk leads the hip (the flexion-momentum phase), so "the head after the hip" does not hold for them
  it.each(RISES.filter((id) => !SEATED.includes(id)))('%s: the joints in sequence, not all at once (the head and the arms after the hip)', (id) => {
    const { animation, compiled, frames } = playOf(id)
    const groups = pure.motionGroupSlotsOf(MAN)
    const G = pure.MOTION_GROUPS
    const keys = animation.keys.map((k, i) => ({ k, i })).filter(({ k }) => !k.between)
    const lag: Record<'head' | 'arms', number[]> = { head: [], arms: [] }
    for (let s = 1; s < keys.length; s++) {
      const [a, b] = [compiled.poses[keys[s - 1]!.i]!, compiled.poses[keys[s]!.i]!]
      if (keys[s]!.k.t - keys[s - 1]!.k.t < 1e-6) continue
      /** When group `g` is half way from the step's first posture to its last (null: it moves under 2 degrees). */
      const half = (g: number): number | null => {
        let n2 = 0
        for (let k = 3; k < a.length; k++) if (groups[k] === g) n2 += (b[k]! - a[k]!) ** 2
        if (n2 < 4) return null
        for (const f of frames) {
          if (f.t < keys[s - 1]!.k.t - 0.05) continue
          let d = 0
          for (let k = 3; k < a.length; k++) if (groups[k] === g) d += (f.pose[k]! - a[k]!) * (b[k]! - a[k]!)
          if (d / n2 >= 0.5) return f.t
        }
        return null
      }
      const hip = half(G.indexOf('pelvis')) ?? half(G.indexOf('legs'))
      if (hip === null) continue
      for (const group of ['head', 'arms'] as const) {
        const at = half(G.indexOf(group))
        if (at !== null) lag[group].push(at - hip)
      }
    }
    const mean = (x: number[]): number => x.reduce((p, q) => p + q, 0) / x.length
    // played as the keys are, every group of joints went from one posture to the next together: the head 24 ms behind the hip at most, the arms ahead of it
    expect(mean(lag.head), `${id}: the head after the hip, s`).toBeGreaterThan(0.045)
    expect(mean(lag.arms), `${id}: the arms after the hip, s`).toBeGreaterThan(0.025)
  }, 120000)

  it.each(TURNS)('%s: turning over on the floor rolls on what is on it, it does not slide', (id) => {
    const { animation, frames } = playOf(id)
    const first = animation.keys.find((k) => !k.between && TURNING.includes(k.posture))!
    const from = animation.keys.filter((k) => !k.between && k.t < first.t).at(-1)!.t
    const to = animation.keys.find((k) => !k.between && k.posture === 'prone_rest' && k.t > first.t)!.t
    /** When the turn over itself starts (a propped hip comes down onto the side first). */
    const rolls = animation.keys.find((k) => k.axis !== undefined)!.t
    let slide = 0
    let worst = 0
    for (let i = 1; i < frames.length; i++) {
      const [f0, f1] = [frames[i - 1]!, frames[i]!]
      if (f0.t < from || f1.t > to) continue
      // the points on the floor in a frame and still on it in the next: how far the one that went farthest did
      let far = 0
      for (const point of onFloor(f0.posed)) {
        const [a, b] = [worldOf(f0.posed, point), worldOf(f1.posed, point)]
        if (b[1]! > 0.02) continue
        const d = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!)
        far = Math.max(far, d)
      }
      slide += far
      worst = Math.max(worst, far)
    }
    // the worst point of the body on the floor in each frame, not the mean (which hides a foot that drags while the rest rolls). Turned about the root the mean alone was 1.47 to 2.68 m; rolling
    // but spinning like a needle (180 degrees off the back, 90 off a side) the worst point went 0.52 to 1.08 m and up to 3 cm in a frame; with the head kept where it points (`turnOver`), 0.27 m
    // off the back, 0.24 m off a side and 0.34 m from the propped hip (0.14 of it coming down onto the side, before the turn), under 1 cm in a frame (2026-12-22)
    expect(slide, `${id}: slid over the turn at the worst point, m`).toBeLessThan(id.startsWith('shove') ? 0.36 : 0.3)
    expect(worst, `${id}: the most one point went in a frame, m`).toBeLessThan(0.01)
    // the head points the same way from the first posture of the turn to the last
    const J = (name: string): number => MAN.index.get(name)! * 3
    const bearings = frames.filter((f) => f.t >= rolls && f.t <= to).map(({ posed: { position: p } }) => Math.atan2(p[J('neck')]! - p[J('pelvis')]!, p[J('neck') + 2]! - p[J('pelvis') + 2]!))
    const off = Math.max(...bearings.map((b) => Math.abs(Math.atan2(Math.sin(b - bearings[0]!), Math.cos(b - bearings[0]!)))))
    expect((off * 180) / Math.PI, `${id}: the long axis turned on the floor, degrees`).toBeLessThan(2)
  }, 120000)

  it.each([
    [1.52, 'female'],
    [1.93, 'male'],
  ] as const)('a body of %s m (%s): every turn over ends with the hips at the heading the body is then turned by', (stature, sex) => {
    const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf({ stature, sex, age: 30, build: 1, muscularity: 'medium' }))
    for (const id of TURNS) {
      const animation = pure.ground.groundAnimationsOf(skeleton).find((a) => a.id === id)!
      const pose = pure.createPose(skeleton)
      const motion = pure.createRiseMotion(skeleton, pure.compileSequence(skeleton, animation), animation)
      const at = motion.sample(motion.duration - 1e-6, pose)
      const posed = pure.createPosedSkeleton(skeleton)
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, at, posed)
      const [l, r] = ['hipL', 'hipR'].map((j) => skeleton.index.get(j)! * 3) as [number, number]
      const hips = Math.atan2(-(posed.position[l + 2]! - posed.position[r + 2]!), posed.position[l]! - posed.position[r]!)
      const off = hips - pure.ground.endHeadingOf(animation)
      expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))), `${id}: the hips off the heading, rad`).toBeLessThan(0.02)
    }
  }, 240000)

  it.each(SEATED)('%s: up from the seat without turning onto a side (the line of the hips keeps its heading and stays level)', (id) => {
    const { frames } = playOf(id)
    const [l, r] = ['hipL', 'hipR'].map((j) => MAN.index.get(j)! * 3) as [number, number]
    let lo = Infinity
    let hi = -Infinity
    let tilt = 0
    for (const { posed } of frames) {
      const [dx, dy, dz] = [posed.position[r]! - posed.position[l]!, posed.position[r + 1]! - posed.position[l + 1]!, posed.position[r + 2]! - posed.position[l + 2]!]
      const heading = (Math.atan2(dz, dx) * 180) / Math.PI
      lo = Math.min(lo, heading)
      hi = Math.max(hi, heading)
      tilt = Math.max(tilt, Math.abs((Math.asin(dy / Math.hypot(dx, dy, dz)) * 180) / Math.PI))
    }
    // measured 0.0 degrees both (2026-12-22): the seated sequence played by this layer turns nowhere
    expect(hi - lo, `${id}: the hips' heading, degrees`).toBeLessThan(2)
    expect(tilt, `${id}: the hips' tilt, degrees`).toBeLessThan(2)
  }, 120000)

  it.each(SEATED)('%s: up off the seat the trunk leans forward before the pelvis leaves the floor, and the head follows the trunk', (id) => {
    // a rise from sitting: the trunk flexes forward first and its momentum carries the body off the seat (the flexion-momentum phase, before seat-off: Schenkman 1990), the head after it. Played
    // as the keys were, the seated in-betweens held the trunk back until the last 0.06 s of the step and then the trunk and the pelvis went together (34 degrees and 11 cm in 0.05 s)
    const { frames } = playOf(id)
    const J = (name: string): number => MAN.index.get(name)! * 3
    const seat = frames[0]!.posed.position[J('pelvis') + 1]!
    const lift = frames.findIndex((f) => f.posed.position[J('pelvis') + 1]! > seat + 0.02)
    expect(lift, `${id}: the pelvis off the seat`).toBeGreaterThan(0)
    /** How far back from upright (degrees) the line from `from` to `to` leans, in the body's own forward direction (from the line of the hips). */
    const backOf = (f: Frame, from: string, to: string): number => {
      const p = f.posed.position
      const [rx, rz] = [p[J('hipR')]! - p[J('hipL')]!, p[J('hipR') + 2]! - p[J('hipL') + 2]!]
      const along = ((p[J(to)]! - p[J(from)]!) * -rz + (p[J(to) + 2]! - p[J(from) + 2]!) * rx) / Math.hypot(rx, rz)
      return (Math.atan2(along, p[J(to) + 1]! - p[J(from) + 1]!) * 180) / Math.PI
    }
    /** When a line starts forward for the push: the last time it is at its farthest back in the second before the seat-off. */
    const startOf = (from: string, to: string): number => {
      let best = lift
      for (let i = lift; i >= 0 && frames[i]!.t > frames[lift]!.t - 1; i--) if (backOf(frames[i]!, from, to) > backOf(frames[best]!, from, to)) best = i
      return frames[best]!.t
    }
    const trunk = startOf('pelvis', 'neck')
    /** When the angles of a group of joints have gone half their way through the step the body leaves the seat in (from the key before the seat-off to the one after it). */
    const { animation, compiled } = playOf(id)
    const keys = animation.keys.map((k, i) => ({ k, i })).filter(({ k }) => !k.between)
    const end = keys.findIndex(({ k }) => k.t >= frames[lift]!.t)
    const [from, to] = [keys[end - 1]!, keys[end]!]
    const groups = pure.motionGroupSlotsOf(MAN)
    const halfOf = (group: pure.MotionGroup): number => {
      const g = pure.MOTION_GROUPS.indexOf(group)
      const [a, b] = [compiled.poses[from.i]!, compiled.poses[to.i]!]
      let n2 = 0
      for (let k = 3; k < a.length; k++) if (groups[k] === g) n2 += (b[k]! - a[k]!) ** 2
      for (const f of frames) {
        if (f.t < from.k.t - 0.3) continue
        let d = 0
        for (let k = 3; k < a.length; k++) if (groups[k] === g) d += (f.pose[k]! - a[k]!) * (b[k]! - a[k]!)
        if (d / n2 >= 0.5) return f.t
      }
      return Infinity
    }
    // measured (2026-12-22, adult man): the trunk 0.2 s before the seat-off; the head's own joints half way through the step 0.06 s after the trunk's
    expect(frames[lift]!.t - trunk, `${id}: the trunk forward before the seat-off, s`).toBeGreaterThan(0.1)
    expect(halfOf('head') - halfOf('trunk'), `${id}: the head after the trunk, s`).toBeGreaterThan(0.03)
  }, 120000)
})
