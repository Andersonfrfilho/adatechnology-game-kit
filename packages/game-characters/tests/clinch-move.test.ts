import { describe, expect, it } from 'vitest'

import { skeleton as pure } from '../src/index'
import { skinPointsOf } from '../src/skeleton/clinch-pose'

/**
 * The standing clinch (`skeleton/clinch-move.ts`) read on the skins of the two bodies every frame, for pairs of different sizes: the hands on the other (one of the held one's comes off as it pulls it free), nobody in anybody, the feet that stand where they
 * were put, no jump, the distance kept while the pair moves, and always an end.
 */
const BODIES = {
  man: { stature: 1.76, sex: 'male', age: 30 },
  woman: { stature: 1.6, sex: 'female', age: 30 },
  tall: { stature: 1.92, sex: 'male', age: 30 },
  elder: { stature: 1.66, sex: 'male', age: 75 },
} as const
type Name = keyof typeof BODIES
const PAIRS: readonly (readonly [Name, Name])[] = [['man', 'woman'], ['tall', 'man'], ['man', 'elder'], ['man', 'man'], ['tall', 'woman'], ['elder', 'woman']]
const ENDINGS: readonly pure.ClinchEnding[] = ['shove', 'knee', 'broken']
/** Metres: the deepest a skin may be in the other's, the farthest a palm may be from the skin it holds, the most a standing foot slides in a frame and a joint goes in one of 1/60 s. */
const DEEP = 0.03
/** The arms past each other, on their way to the other and back from it (`mannequin-shove-close.test.ts` lets a palm on its way 0.07). */
const PASSING = 0.055
/** The arms on each other while they struggle: over and inside, they lie on each other. */
const LOCKED = 0.05
/** Two guards put against each other are locked as it begins: out of each other within this, seconds. */
const DRAWN_OUT = 0.14
const OFF = 0.035
const SLIDE = 0.002
const WAY = 0.095
/** A finger that opens or closes on an arm that goes. */
const FINGER_WAY = 0.145

const bodies = new Map((Object.keys(BODIES) as Name[]).map((name) => {
  const skeleton = pure.buildSkeleton(pure.bodyMeasuresOf(BODIES[name]))
  const clip = pure.BODY_ANIMATIONS.find((animation) => animation.id === 'fight_guard')!
  // as a fighter stands in a fight: its hips turned and bent over its open legs
  const guard = pure.createPose(skeleton)
  pure.samplePose(pure.compileSequence(skeleton, pure.fightGuardOf(clip, 'L')), 0, guard)
  guard[0] = guard[2] = 0
  // the skin read has the hands as far as the knuckles: the fingers and the thumbs by their joints
  const digits = [...skeleton.index.keys()].filter((id) => /^(thumb|index|middle|ring|little)/.test(id)).map((id) => ({ joint: id, at: [0, 1, 2].map((k) => skeleton.reference[skeleton.index.get(id)! * 3 + k]!) }))
  const regions: { region: string; points: readonly { joint: string; at: readonly number[] }[] }[] = pure.AIM_REGIONS.map((region) => ({ region, points: skinPointsOf(skeleton, (one) => one === region) }))
  regions.push(...digits.map((point) => ({ region: point.joint, points: [point] })))
  return [name, { skeleton, guard, regions }] as const
}))

const ARM = /(upperArm|forearm|hand|thumb|index|middle|ring|little)/
const DIGIT = /(thumb|index|middle|ring|little)/
type Deepest = { depth: number; what: string }
/** The bodies of a pair, drawn at their places, measured on each other. */
const benchOf = (names: readonly [Name, Name], ending: pure.ClinchEnding, apart: number, seconds = 1.2) => {
  const who = names.map((name) => bodies.get(name)!) as [NonNullable<ReturnType<typeof bodies.get>>, NonNullable<ReturnType<typeof bodies.get>>]
  const places = [{ x: 1, z: 2, yaw: 0.1 }, { x: 1, z: 2 + apart, yaw: Math.PI - 0.1 }] as const
  const move = pure.createClinchMove({ bodies: [{ skeleton: who[0].skeleton, stand: who[0].guard, place: places[0] }, { skeleton: who[1].skeleton, stand: who[1].guard, place: places[1] }], plan: { seconds, ending } })
  const poses = who.map(({ guard }) => Float64Array.from(guard)) as [Float64Array, Float64Array]
  const posed = who.map(({ skeleton }) => pure.createPosedSkeleton(skeleton)) as [pure.PosedSkeleton, pure.PosedSkeleton]
  const skins = [pure.createBodySkin(), pure.createBodySkin()] as const
  const draw = (): void => {
    move.lay([who[0].guard, who[1].guard], poses)
    for (const role of [0, 1] as const) {
      pure.poseSkeleton(who[role].skeleton, poses[role], posed[role])
      const { x, z, yaw } = move.places[role]
      skins[role].read({ skeleton: who[role].skeleton, posed: posed[role], frame: { x, y: 0, z, yaw } })
    }
  }
  const world = (role: 0 | 1, joint: string, at?: readonly number[]): [number, number, number] => {
    const { skeleton } = who[role]
    const j = skeleton.index.get(joint)!
    const { position: p, orientation: q } = posed[role]
    const [x, y, z] = [0, 1, 2].map((n) => (at ? at[n]! - skeleton.reference[j * 3 + n]! : 0)) as [number, number, number]
    const [qx, qy, qz, qw] = [q[j * 4]!, q[j * 4 + 1]!, q[j * 4 + 2]!, q[j * 4 + 3]!]
    const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
    const [lx, ly, lz] = [p[j * 3]! + x + qw * tx + qy * tz - qz * ty, p[j * 3 + 1]! + y + qw * ty + qz * tx - qx * tz, p[j * 3 + 2]! + z + qw * tz + qx * ty - qy * tx]
    const place = move.places[role]
    const c = Math.cos(place.yaw), s = Math.sin(place.yaw)
    return [place.x + lx * c + lz * s, ly, place.z - lx * s + lz * c]
  }
  const deepest = (): Deepest => {
    const out = { depth: 0, what: '-' }
    for (const role of [0, 1] as const) for (const { region, points } of who[role].regions) for (const { joint, at } of points) {
      const depth = -skins[1 - role]!.distance(...world(role, joint, at))
      if (depth > out.depth) Object.assign(out, { depth, what: `${role === 0 ? 'holder' : 'held'} ${region}` })
    }
    return out
  }
  /** The middle of each palm's skin from the skin of the other, metres. */
  const palms = (role: 0 | 1): number[] => (['L', 'R'] as const).map((side) => {
    const { skeleton } = who[role]
    const wrist = skeleton.index.get(`wrist${side}`)! * 3
    const [x, y, z] = [0, 1, 2].map((n) => skeleton.reference[wrist + n]!) as [number, number, number]
    const half = skeleton.measures.sections.hand.thickness / 2
    return Math.abs(skins[1 - role]!.distance(...world(role, `wrist${side}`, [x + (side === 'L' ? -half : half), y - pure.palmOfWrist(skeleton, side), z])))
  })
  const joints = (role: 0 | 1): [number, number, number][] => [...who[role].skeleton.index.keys()].map((id) => world(role, id))
  return { who, move, draw, world, deepest, palms, joints, skins, poses }
}
const mm = (metres: number): string => `${(metres * 1000).toFixed(0)}`

describe('the standing clinch', { timeout: 170_000 }, () => {
  it.each(PAIRS.flatMap((pair) => ENDINGS.map((ending) => [...pair, ending] as const)))('%s holds %s, ends by %s: hands on, nobody in anybody, feet planted, no jump, and it ends', (holder, held, ending) => {
    const bench = benchOf([holder, held], ending, ending === 'shove' ? 0.5 : 0.58)
    const { move } = bench
    bench.draw()
    let deep: Deepest = { depth: 0, what: '-' }, at = '', begun = 0, passing = 0, locked = 0, fingers = 0
    let off = 0, slide = 0, way = 0, jumped = '', kept = 0, kneeGap = Infinity, frames = 0
    const first = bench.deepest()
    let before = [bench.joints(0), bench.joints(1)]
    const names = [...bench.who[0].skeleton.index.keys()]
    const events: string[] = []
    for (; frames < 60 * 6 && !move.over; frames++) {
      for (const event of move.step(1 / 60)) events.push(event)
      bench.draw()
      const { phase } = move.clinch
      const now = bench.deepest()
      const arm = ARM.test(now.what)
      // (two guards locked in each other as it begins: the arms are drawn out of each other first)
      const isDrawnOut = phase !== 'reach' || move.clinch.t > DRAWN_OUT
      if (arm && !isDrawnOut) begun = Math.max(begun, now.depth)
      else if (arm && (phase === 'reach' || phase === 'leave')) passing = Math.max(passing, now.depth)
      else if (arm) locked = Math.max(locked, now.depth)
      else if (now.depth > deep.depth) [deep, at] = [now, `${phase} ${move.clinch.t.toFixed(2)}`]
      if (phase === 'hold') {
        off = Math.max(off, ...bench.palms(0), Math.min(...bench.palms(1)))
        const [a, b] = move.places
        if (move.clinch.t > 0.2) kept = Math.max(kept, Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - pure.CLINCH_POSE.apart))
      }
      if (events.at(-1) === 'knee') kneeGap = Math.min(kneeGap, ...skinPointsOf(bench.who[0].skeleton, (region) => region === 'shinR').slice(0, 16).map(({ joint, at }) => Math.abs(bench.skins[1].distance(...bench.world(0, joint, at)))))
      const after = [bench.joints(0), bench.joints(1)]
      after.forEach((joints, role) => joints.forEach((p, j) => {
        const q = before[role]![j]!
        const went = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
        if (DIGIT.test(names[j]!)) fingers = Math.max(fingers, went)
        else if (went > way) [way, jumped] = [went, `${role} ${names[j]} ${phase} ${move.clinch.t.toFixed(2)}`]
        if (names[j]!.startsWith('toes') && p[1] < 0.03 && q[1] < 0.03 && Math.abs(p[1] - q[1]) < 1e-4) slide = Math.max(slide, Math.hypot(p[0] - q[0], p[2] - q[2]))
      }))
      before = after
    }
    const [a, b] = move.places
    const end = Math.hypot(a.x - b.x, a.z - b.z)
    console.log(`${holder} x ${held} ${ending}: first ${mm(first.depth)} ${first.what} begun ${mm(begun)} deep ${mm(deep.depth)} (${deep.what}, ${at}) palms off ${mm(off)} slide ${(slide * 1000).toFixed(1)} way ${mm(way)} (${jumped}) locked ${mm(locked)} passing ${mm(passing)} fingers way ${mm(fingers)} kept ${mm(kept)} knee ${mm(kneeGap)} end ${end.toFixed(2)} in ${(frames / 60).toFixed(2)} s ${events.join()}`)
    expect(move.over).toBe(true)
    expect(events.at(-1)).toBe('over')
    expect(end).toBeGreaterThan(ending === 'knee' ? 0.95 : 1.15)
    // the pair turns as it struggles
    const turned = Math.abs(Math.atan2(b.x - a.x, b.z - a.z)) * (180 / Math.PI)
    expect(turned).toBeGreaterThan(20)
    expect(turned).toBeLessThan(60)
    expect(off).toBeLessThan(OFF)
    // (two guards against each other may already be in each other: the host keeps those apart)
    expect(deep.depth).toBeLessThan(Math.max(DEEP, first.depth + 0.015))
    expect(locked).toBeLessThan(LOCKED)
    expect(passing).toBeLessThan(PASSING)
    expect(fingers).toBeLessThan(FINGER_WAY)
    expect(slide).toBeLessThan(SLIDE)
    expect(way).toBeLessThan(WAY)
    expect(kept).toBeLessThan(0.01)
    if (ending === 'knee') expect(kneeGap).toBeLessThan(pure.CLINCH_MOVE.short + 0.015)
  })

  /** Seconds from the two apart to `over`; `sways`: how far the legs of what each stands in go to a side and back all the time, degrees. */
  const endOf = (pair: readonly [Name, Name], ending: pure.ClinchEnding, sways: number): number => {
    const { who, move, poses } = benchOf(pair, ending, 0.58)
    const stands = who.map(({ guard }) => Float64Array.from(guard)) as [Float64Array, Float64Array]
    const slots = who.map(({ skeleton }) => ['L', 'R'].map((side) => pure.poseSlot(skeleton, `hip${side}`, 'flexion')))
    let ended = 0
    for (let frame = 0; frame < 60 * 8 && !move.over; frame++) {
      stands.forEach((stand, role) => slots[role]!.forEach((slot) => (stand[slot] = who[role]!.guard[slot]! + sways * Math.sin(frame / 4))))
      move.step(1 / 60)
      move.lay(stands, poses)
      if (move.clinch.phase === 'over') ended++
    }
    expect(move.over).toBe(true)
    return ended / 60
  }
  it('is over at the latest `latest` after the two are apart, though what they stand in never stays still', () => {
    const still = PAIRS.flatMap((pair) => ENDINGS.map((ending) => endOf(pair, ending, 0)))
    const swaying = endOf(PAIRS[0]!, 'shove', 14)
    console.log(`over after ${Math.max(...still).toFixed(2)} s at most standing still, ${swaying.toFixed(2)} s swaying`)
    expect(Math.max(...still)).toBeLessThan(pure.CLINCH_MOVE.latest - 0.05)
    expect(swaying).toBeLessThan(pure.CLINCH_MOVE.latest + 0.05)
  })
})
