// One-time port of the attack clips of the old rich rig (packages/game-characters-people/src/data/attack-clips.json, 21 channels in radians) to the joints of
// the pure skeleton (packages/game-characters/src/skeleton, degrees, `joint.axis` names of joints.json). The output is DATA, written once and committed:
// packages/game-characters/src/skeleton/clips/attack-clips.json. The old JSON is not touched (the old body keeps reading it); nothing translates at run time.
//
//   pnpm --filter @adatechnology/game-characters build && node tools/body-clips/port-attack-clips.mjs [--check]
//
// How each channel maps (both rigs: standing, looking to +z, left = +x, y up; the rich rig applies three.js Euler XYZ, R = Rx·Ry·Rz):
//   trunk  `lean` (upper.rotation.x, + bends forward), `twist` (.y, + turns the face to +x), `side` (.z, + leans to -x) pivot the whole upper body at the hips.
//          The skeleton spreads them over pelvis, lumbar and thoracic: the twist goes to the spine in proportion to its ranges (lumbar 5, thoracic 25 degrees) and
//          what passes 29 degrees turns the pelvis (the hips take it back, below); the lean tilts the pelvis by half (lumbopelvic rhythm) or by what the back
//          hip needs to stay inside its 20 degrees of extension, whichever is more, and the rest goes to the spine in proportion to its ranges (flexion lumbar 54,
//          thoracic 36; extension 18, 12); `side` is lateral flexion with the sign flipped (the skeleton's lateral flexion is + to +x), half lumbar, half thoracic.
//   head   `headX`, `headY`, `headZ` (the head group in the trunk) are flexion, twist and -lateral flexion, two thirds to the neck and one third to the head (their ranges).
//   limbs  the arms (`armL/R` x, `armLz/Rz` z, `elbL/R` x) and the legs (`legL/R` x, `kneeL/R` x) are NOT copied angle by angle: the rich rig's Euler order and
//          its arm hanging straight down differ from the skeleton's swing-twist joints and rest abduction. The elbow and the knee are hinges in both, so their
//          angle is copied (elbow flexion = -elb, knee flexion = knee). The shoulder and the hip (flexion, abduction, rotation) are SOLVED, per key, so that the
//          upper arm and forearm (thigh and shank) point in the world where the rich rig's do, with the palm (the foot) turned as the rich rig's, inside the
//          joint ranges (a pattern search on the skeleton's own forward kinematics). The largest direction error is written into each clip (`port.maxErrorDeg`).
//   what the rich rig lacks:
//          clavicle 0 (the rich shoulder sits on the trunk), except where the shoulder's cone cannot reach the rich arm's direction (more than about 2 degrees off):
//          there the clavicle protracts and rises inside its range (the shoulder girdle reaching forward, as a rifle's support arm does) and the shoulder solves again;
//          forearm pronation 0 and wrist 0: the rich hand is rigid on its forearm (person-builder.ts: the hand
//          group under the elbow group, no rotation), and a straight wrist is how a fist lands (boxing: the wrist in line with the forearm); fingers: a closed
//          fist for the unarmed blows and the guard (the `close` key of the demo sequence `fingers_open_close`), open (0) elsewhere: the hands on a tool or a gun
//          are the tool's (the clips with `channels: body` or the recoils leave the arms to the grips, which come with the prop, PR 4). Ankle: the rich foot is
//          rigid on its shank; here the ankle keeps the sole level (dorsiflexion = the shank's tilt) inside its -50..20 degrees, so a back foot past 20 rises on the ball.
//   root   the rich `drop` is not copied: the pelvis height of each key (`rootOfLeg`, a share of the hip height) puts the lowest point of the feet on the floor, solved
//          on the average adult man, as the demo cycles do.
// Authored layer (clips/stances.json, applied here so the file stays generated): the old rig's guard has the elbows crossing the midline and both feet side by side, so for the
//   clips that start from and return to the guard (FIGHT) the arm that is in the guard (within 0.35 rad of the guard's channels) takes the authored guard arms (elbows closed at the
//   ribs, forearms upright, fists at the cheek) in proportion to how near it is, the trunk takes the authored turn (shoulders 30 to 45 degrees from the line to the opponent), and
//   every key stands on the staggered base (back foot turned out, knees soft, rear heel up). jab and hook come from the old rig as right-lead clips (the mirror of the guard): they
//   are mirrored here so that they leave and return to the same left-lead guard. The two-handed shove (PUSH) starts from the ready pose (hands at the chest, not hanging), stands
//   on a staggered base driving from the rear leg, and its hands are open, palms to the target, the wrist in extension (the fingers up), solved per key. `port.maxErrorDeg` is
//   still the error of the port itself against the old rig, before the authored layer.
// Body the solve runs on: 1.75 m, male, 30 years (the body of tests/skeleton-demo-sequences.test.ts). `--check` fails when the committed file differs from a fresh port.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const SOURCE = 'packages/game-characters-people/src/data/attack-clips.json'
const OUTPUT = 'packages/game-characters/src/skeleton/clips/attack-clips.json'
const { skeleton: S } = await import(resolve(root, 'packages/game-characters/dist/index.js'))

const source = JSON.parse(readFileSync(resolve(root, SOURCE), 'utf8'))
const stances = JSON.parse(readFileSync(resolve(root, 'packages/game-characters/src/skeleton/clips/stances.json'), 'utf8'))
const sk = S.buildSkeleton(S.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const posed = S.createPosedSkeleton(sk)
const DEG = 180 / Math.PI

// --- the rich rig (three.js Euler XYZ) -------------------------------------------------------------------------------------------------------------------------
/** @typedef {number[]} Vec */
/** @typedef {number[][]} Mat */
/** @typedef {{ upper: Vec, lower: Vec, turn: Vec }} Limb */
/** @typedef {Record<string, number>} RichPose */
/** @param {number} a @returns {Mat} */
const rx = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]]
/** @param {number} a @returns {Mat} */
const ry = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]
/** @param {number} a @returns {Mat} */
const rz = (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]]
/** @param {Mat} a @param {Mat} b @returns {Mat} */
const mul = (a, b) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]))
/** @param {Mat} m @param {Vec} v @returns {Vec} */
const apply = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2])
/** @param {number} x @param {number} y @param {number} z @returns {Mat} */
const euler = (x, y, z) => mul(mul(rx(x), ry(y)), rz(z))
const DOWN = [0, -1, 0]

/** World directions of the rich rig's segments for one key (a channel a clip does not set is the rig's rest: 0). */
/** @param {RichPose} q @returns {Record<'L' | 'R', { arm: Limb, leg: Limb }>} */
const richTargets = (q) => {
  /** @param {string} name */
  const v = (name) => q[name] ?? 0
  const trunk = euler(v('lean'), v('twist'), v('side'))
  /** @param {number} s @param {string} side @returns {Limb} */
  const arm = (s, side) => {
    const shoulder = mul(trunk, euler(v(`arm${side}`), 0, v(`arm${side}z`)))
    const elbow = mul(shoulder, rx(v(`elb${side}`)))
    return { upper: apply(shoulder, DOWN), lower: apply(elbow, DOWN), turn: apply(elbow, [-s, 0, 0]) }
  }
  /** @param {string} side @returns {Limb} */
  const leg = (side) => {
    const hip = rx(v(`leg${side}`))
    const knee = mul(hip, rx(v(`knee${side}`)))
    return { upper: apply(hip, DOWN), lower: apply(knee, DOWN), turn: apply(knee, [0, 0, 1]) }
  }
  return { L: { arm: arm(1, 'L'), leg: leg('L') }, R: { arm: arm(-1, 'R'), leg: leg('R') } }
}

// --- the skeleton ------------------------------------------------------------------------------------------------------------------------------------------------
/** @param {string} id @returns {number} */
const jointOf = (id) => sk.index.get(id)
/** @param {string} joint @param {string} axis @returns {number} */
const slotOf = (joint, axis) => {
  const s = S.poseSlot(sk, joint, axis)
  if (s < 0) throw new Error(`no ${joint}.${axis}`)
  return s
}
/** @param {string} id @returns {Vec} */
const pos = (id) => {
  const i = jointOf(id)
  return [posed.position[i * 3], posed.position[i * 3 + 1], posed.position[i * 3 + 2]]
}
/** @param {string} id @returns {Vec} */
const endOf = (id) => {
  const i = jointOf(id)
  return [posed.end[i * 3], posed.end[i * 3 + 1], posed.end[i * 3 + 2]]
}
/** @param {string} id @param {Vec} v @returns {Vec} */
const rotate = (id, v) => {
  const i = jointOf(id)
  const [x, y, z, w] = [posed.orientation[i * 4], posed.orientation[i * 4 + 1], posed.orientation[i * 4 + 2], posed.orientation[i * 4 + 3]]
  const tx = 2 * (y * v[2] - z * v[1])
  const ty = 2 * (z * v[0] - x * v[2])
  const tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
/** @param {Vec} a @param {Vec} b @returns {Vec} */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
/** @param {Vec} a @param {Vec} b @returns {Vec} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
/** @param {Vec} a @returns {Vec} */
const unit = (a) => {
  const n = Math.hypot(a[0], a[1], a[2])
  return [a[0] / n, a[1] / n, a[2] / n]
}
/** @param {Vec} a @param {Vec} b */
const angleBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * DEG
/** @param {Vec} a @param {Vec} b */
const miss = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

/** Keeps a ball joint's swing inside 97% of its elliptic cone and every angle 0.3 degrees inside its range (the rounding to 0.1 then never crosses a limit). */
/** @param {string} joint @param {number[]} values @returns {number[]} */
const project = (joint, values) => {
  const i = jointOf(joint)
  const kind = sk.defs[i].kind
  const out = values.slice()
  /** @param {number} k */
  const lo = (k) => sk.min[i * 3 + k] + 0.3
  /** @param {number} k */
  const hi = (k) => sk.max[i * 3 + k] - 0.3
  if (kind === 'swingTwist' || kind === 'swing' || kind === 'free') {
    const la = out[0] >= 0 ? sk.max[i * 3] : -sk.min[i * 3]
    const lb = out[1] >= 0 ? sk.max[i * 3 + 1] : -sk.min[i * 3 + 1]
    const s = (la > 0 ? (out[0] / la) ** 2 : out[0] === 0 ? 0 : Infinity) + (lb > 0 ? (out[1] / lb) ** 2 : out[1] === 0 ? 0 : Infinity)
    const limit = 0.97
    if (s > limit * limit) {
      const f = limit / Math.sqrt(s)
      out[0] *= f
      out[1] *= f
    }
    if (out.length === 3) out[2] = Math.min(hi(2), Math.max(lo(2), out[2]))
  } else out[0] = Math.min(hi(0), Math.max(lo(0), out[0]))
  return out
}

/** @param {string} joint @returns {string[]} */
const AXES = (joint) => sk.defs[jointOf(joint)].axes.map((/** @type {{ name: string }} */ a) => a.name)
/** @param {Float64Array} pose @param {string} joint @param {number[]} values */
const write = (pose, joint, values) => AXES(joint).forEach((axis, k) => (pose[slotOf(joint, axis)] = values[k] ?? 0))

/** Pattern search of a ball joint's angles so `cost` (after forward kinematics) is least, from each start; the angles stay projected inside the range. */
/** @param {Float64Array} pose @param {string} joint @param {number[][]} starts @param {() => number} cost @returns {number[]} */
const solveJoint = (pose, joint, starts, cost) => {
  /** @param {number[]} values */
  const evaluate = (values) => {
    write(pose, joint, values)
    S.poseSkeleton(sk, pose, posed)
    return cost()
  }
  /** @type {{ x: number[], f: number }} */
  let best = { x: [], f: Infinity }
  for (const start of starts) {
    let x = project(joint, start)
    let f = evaluate(x)
    for (const step of [16, 8, 4, 2, 1, 0.5, 0.25, 0.1, 0.05]) {
      let improved = true
      while (improved) {
        improved = false
        for (let k = 0; k < x.length; k++) {
          for (const d of [step, -step]) {
            const y = x.slice()
            y[k] += d
            const p = project(joint, y)
            const fy = evaluate(p)
            if (fy < f - 1e-12) {
              x = p
              f = fy
              improved = true
            }
          }
        }
      }
    }
    if (f < best.f) best = { x, f }
  }
  write(pose, joint, best.x)
  S.poseSkeleton(sk, pose, posed)
  return best.x
}

// --- one key -----------------------------------------------------------------------------------------------------------------------------------------------------
const FIST = (() => {
  /** @type {Record<string, number>} */
  const close = S.DEMO_SEQUENCES.find((/** @type {{ id: string }} */ sequence) => sequence.id === 'fingers_open_close').keys[1].angles
  return close
})()
/** The cost (squared direction misses) past which the clavicle helps the shoulder: about 2 degrees off on the arm's two segments. */
const REACH_FROM_GIRDLE = 2 * (2 / DEG) ** 2
const UNARMED = new Set(['punch_right', 'jab', 'hook', 'uppercut', 'uppercut_lead', 'fight_guard', 'front_kick'])
/** The clips that start from and return to the guard, the ones the old rig made right-lead (the guard's mirror), and the shove. */
const FIGHT = new Set(['fight_guard', 'punch_right', 'jab', 'hook', 'uppercut', 'uppercut_lead'])
const MIRRORED = new Set(['jab', 'hook'])
const PUSH = new Set(['shove_two_hands'])
/** The kicks: they start and end on the guard (its arms held up through the kick) and stand on the guard's front foot. */
const KICK = new Set(['front_kick'])
/** The rich pose of the guard (key 0 of fight_guard) and how near a pose is to it on some channels: 1 on it, 0 from `span` radians off. */
const GUARD_Q = /** @type {RichPose} */ (source.clips.find((/** @type {{ id: string }} */ c) => c.id === 'fight_guard').keys[0].pose)
/** @param {RichPose} q @param {string[]} names */
const nearGuard = (q, names) => Math.max(0, 1 - Math.max(...names.map((n) => Math.abs((q[n] ?? 0) - (GUARD_Q[n] ?? 0)))) / 0.35)
/** The left-lead clip of a right-lead one: sides swapped, the turns and the sideways channels negated. @param {RichPose} q @returns {RichPose} */
const mirrorRich = (q) => {
  /** @type {RichPose} */
  const out = {}
  for (const [name, value] of Object.entries(q)) {
    const m = /^(arm|elb|leg|knee)([LR])(z?)$/.exec(name)
    if (m) out[`${m[1]}${m[2] === 'L' ? 'R' : 'L'}${m[3]}`] = m[3] === 'z' ? -value : value
    else out[name] = ['twist', 'side', 'headY', 'headZ'].includes(name) ? -value : value
  }
  return out
}
/** The shove's legs by key (a staggered base, the left foot forward as in the guard; at contact the front knee bends and the rear leg drives): [legL, kneeL, legR, kneeR]. */
const SHOVE_LEGS = [[-0.3, 0.3, 0.25, 0.3], [-0.38, 0.55, 0.32, 0.7], [-0.45, 0.5, 0.5, 0.08], [-0.42, 0.46, 0.46, 0.1], [-0.3, 0.3, 0.25, 0.3]]

/** A pose authored on top of the guard (stances.json `strikes.clips.<id>.load|impact`, `idle`): `set` gives a joint axis its value, `add` adds to it, `heelLift` raises a heel. */
/** @typedef {{ at: 'chin' | 'nose' | 'sternum', across: number, forward: number, up: number }} HandTarget */
/** @typedef {{ set?: Record<string, number>, add?: Record<string, number>, hand?: Partial<Record<'L' | 'R', HandTarget>>, heelLift?: Partial<Record<'L' | 'R', number>>, pivot?: Partial<Record<'L' | 'R', number>>, drop?: number }} Authored */
/** @param {Float64Array} pose @param {Authored | undefined} authored @param {(joint: string) => boolean} which */
const applyAuthored = (pose, authored, which) => {
  for (const [name, value] of Object.entries(authored?.set ?? {})) {
    const [joint, axis] = name.split('.')
    if (which(joint)) pose[slotOf(joint, axis)] = value
  }
  for (const [name, value] of Object.entries(authored?.add ?? {})) {
    const [joint, axis] = name.split('.')
    if (which(joint)) pose[slotOf(joint, axis)] += value
  }
}
const LEG = /^(hip|knee|ankle|toes)[LR]$/

// --- hands placed on the body's landmarks ------------------------------------------------------------------------------------------------------------------------
/**
 * Where a hand target puts the wrist on the reference body as posed now (`hand-targets.ts`, the one the catalogue solves each body's arms with): from the landmark, in the
 * chest's frame, `across` shares of the shoulder breadth toward the hand's own side, `forward` and `up` shares of the stature.
 * @param {'L' | 'R'} side @param {HandTarget} target @returns {Vec}
 */
const handTargetOf = (side, target) => {
  const out = new Float64Array(3)
  S.handTargetPosition(sk, posed, side, target, out)
  return Array.from(out)
}
const ARM_IK = { L: S.createArmIk(sk, 'L'), R: S.createArmIk(sk, 'R') }
/** The arm's IK stops on a range's edge; the key keeps its angles a little inside (`project`), so their rounding to 0.1 degree never crosses it. @param {Float64Array} pose @param {'L' | 'R'} side */
const insideRanges = (pose, side) => {
  for (const joint of ['shoulder', 'elbow', 'forearm', 'wrist'].map((name) => `${name}${side}`)) write(pose, joint, project(joint, AXES(joint).map((axis) => pose[slotOf(joint, axis)])))
}
/** Solves the arm of `pose` so its wrist reaches the target, the hand keeping the turn its angles give it. @param {Float64Array} pose @param {'L' | 'R'} side @param {HandTarget} target */
const reach = (pose, side, target) => {
  // posed as the arm's IK poses it (not stood on the floor): the target and the solve in the same frame, or the hand lands off by the height the standing adds
  S.poseSkeleton(sk, pose, posed, false)
  const position = Float64Array.from(handTargetOf(side, target))
  const i = jointOf(`wrist${side}`)
  const quaternion = Float64Array.from([0, 1, 2, 3].map((k) => posed.orientation[i * 4 + k]))
  ARM_IK[side].reset()
  const result = ARM_IK[side].solve(pose, position, quaternion)
  insideRanges(pose, side)
  if (result.positionError > 0.005) throw new Error(`hand ${side} misses its target at the ${target.at} by ${(result.positionError * 1000).toFixed(0)} mm`)
}
/** The lowest drawn point of a foot (ankle, toes joint, toes end) of the posed skeleton, metres. @param {'L' | 'R'} side */
const lowestOf = (side) => {
  const ankle = `ankle${side}`
  const toes = `toes${side}`
  const ankleRef = sk.reference[jointOf(ankle) * 3 + 1]
  const toesRef = sk.reference[jointOf(toes) * 3 + 1]
  return Math.min(pos(ankle)[1] + rotate(ankle, [0, -ankleRef, 0])[1], pos(toes)[1] + rotate(toes, [0, -toesRef, 0])[1], endOf(toes)[1])
}
/** The key of a pose: its angles rounded to 0.1 degree and the pelvis height that puts the lowest point of the feet on the floor. @param {Float64Array} pose */
const finish = (pose) => {
  S.poseSkeleton(sk, pose, posed)
  const lowest = Math.min(lowestOf('L'), lowestOf('R'))
  const rootOfLeg = -lowest / sk.measures.hipHeight
  /** @type {Record<string, number>} */
  const angles = {}
  sk.defs.forEach((/** @type {{ id: string, axes: { name: string }[] }} */ def, /** @type {number} */ i) => def.axes.forEach((axis, k) => {
    const value = Math.round(pose[sk.slot[i] + k] * 10) / 10
    if (value !== 0) angles[`${def.id}.${axis.name}`] = value
  }))
  return { angles, rootOfLeg: Math.round(rootOfLeg * 1e5) / 1e5 }
}

/**
 * The staggered base: the legs of the two sides differ in reach (the rear heel up makes its leg the longer one), so the foot that hangs above the other is brought to it by
 * shortening the longer leg (knee and half the hip), the pelvis then drops and both feet stand. `stand` re-stands a foot after its leg changed.
 * @param {Float64Array} pose @param {(side: 'L' | 'R') => void} stand
 */
const levelFeet = (pose, stand) => {
  S.poseSkeleton(sk, pose, posed)
  const [high, low] = /** @type {['L' | 'R', 'L' | 'R']} */ (lowestOf('L') > lowestOf('R') ? ['L', 'R'] : ['R', 'L'])
  if (lowestOf(high) - lowestOf(low) <= 0.01 * sk.measures.hipHeight) return
  const knee = slotOf(`knee${low}`, 'flexion')
  const hipFlexion = slotOf(`hip${low}`, 'flexion')
  const [knee0, hip0] = [pose[knee], pose[hipFlexion]]
  let [lo, hi] = [0, 40]
  for (let step = 0; step < 30; step++) {
    const mid = (lo + hi) / 2
    pose[knee] = knee0 + mid
    pose[hipFlexion] = hip0 + mid / 2
    stand(low)
    if (lowestOf(low) < lowestOf(high)) lo = mid
    else hi = mid
  }
  pose[knee] = knee0 + (lo + hi) / 2
  pose[hipFlexion] = hip0 + (lo + hi) / 4
  stand(low)
}

/** Where the foot points on the floor: the yaw of the ankle's forward axis, degrees (+ toward +x). @param {'L' | 'R'} side */
const footYaw = (side) => {
  const v = rotate(`ankle${side}`, [0, 0, 1])
  return Math.atan2(v[0], v[2]) * DEG
}
/** How far the foot is tipped onto its ball: the pitch of the ankle's forward axis, degrees (- with the heel up). @param {'L' | 'R'} side */
const footPitch = (side) => Math.asin(Math.max(-1, Math.min(1, rotate(`ankle${side}`, [0, 0, 1])[1]))) * DEG
/**
 * The feet of the guard: the ball of each foot (the toes joint) on the floor, where the foot points and how far its heel is up. Every key of a clip that starts from the guard
 * keeps its feet there, since a foot on the floor does not slide (the old port moved only the pelvis height, so the balls of the feet slid 10 to 23 cm through a hook or a shove).
 * @type {Record<'L' | 'R', { ball: Vec, yaw: number, pitch: number }> & { root: number, legs: Record<'L' | 'R', number[]> } | null}
 */
let GUARD_FEET = null
/**
 * Plants the feet of a pose on the guard's: at the guard's pelvis height (a blended pose: its own, never above the guard's) lowered by `drop` metres (the uppercut's set-up dropping the level); each leg (hip, knee and
 * ankle) is solved so the ball of the foot is where the guard's is, the foot points where the guard's does turned by `pivot` degrees (a foot pivoting on its ball: the hook's lead
 * foot) and its heel is up as the guard's plus `heelLift` degrees; with `pivot` 'keep' (a blended pose) the foot keeps its own direction and tilt. The knees then bend as the
 * pelvis height and the stride demand, not as a number says. A leg that cannot reach lowers the pelvis by what it misses. The toes stay flat on the floor.
 * @param {Float64Array} pose @param {Partial<Record<'L' | 'R', number>> | 'keep'} [pivot] @param {number} [drop] @param {Partial<Record<'L' | 'R', number>>} [heelLift]
 * @param {('L' | 'R')[]} [sides] the feet on the floor (a kick plants only its standing foot)
 */
const plantFeet = (pose, pivot = {}, drop = 0, heelLift = {}, sides = /** @type {('L' | 'R')[]} */ (['L', 'R'])) => {
  const feet = GUARD_FEET
  if (!feet) return
  // the skeleton stands every pose on its sole by itself; the legs are solved with the pelvis held where it is put (`stand` off), so a lower pelvis bends the knees
  pose[1] = 0
  S.poseSkeleton(sk, pose, posed)
  // a key stands at the guard's height less its `drop` (its own legs are solved again here, so the height they had says nothing); a blended pose ('keep') at its own, never above the guard
  pose[1] = (pivot === 'keep' ? Math.min(posed.angles[1], feet.root) : feet.root) - drop
  S.poseSkeleton(sk, pose, posed, false)
  const own = { L: { yaw: footYaw('L'), pitch: footPitch('L') }, R: { yaw: footYaw('R'), pitch: footPitch('R') } }
  const yawTarget = (/** @type {'L' | 'R'} */ side) => (pivot === 'keep' ? own[side].yaw : feet[side].yaw + (pivot[side] ?? 0))
  const pitchTarget = (/** @type {'L' | 'R'} */ side) => (pivot === 'keep' ? own[side].pitch : feet[side].pitch - (heelLift[side] ?? 0))
  const error = (/** @type {'L' | 'R'} */ side) =>
    // the ball's miss in metres squared, the foot's direction and tilt in degrees squared: a millimetre weighs about as much as half a degree
    miss(pos(`toes${side}`), feet[side].ball) * 1e7 + 50 * (footYaw(side) - yawTarget(side)) ** 2 + 50 * (footPitch(side) - pitchTarget(side)) ** 2
  for (let reach = 0; reach < 4 && sides.reduce((sum, side) => sum + error(side), 0) > 1e-6; reach++) {
    for (let round = 0; round < 2; round++) for (const side of sides) {
      const hip = [slotOf(`hip${side}`, 'flexion'), slotOf(`hip${side}`, 'abduction'), slotOf(`hip${side}`, 'internalRotation')]
      const knee = slotOf(`knee${side}`, 'flexion')
      const ankle = [slotOf(`ankle${side}`, 'dorsiflexion'), slotOf(`ankle${side}`, 'inversion')]
      const start = [...hip.map((slot) => pose[slot]), pose[knee], pose[ankle[0]]]
      const set = (/** @type {number[]} */ x) => {
        const h = project(`hip${side}`, x.slice(0, 3))
        hip.forEach((slot, k) => (pose[slot] = h[k]))
        pose[knee] = project(`knee${side}`, [x[3]])[0]
        // the ankle's range couples its two axes (a swing cone): both take the projected values
        const a = project(`ankle${side}`, [x[4], pose[ankle[1]]])
        pose[ankle[0]] = a[0]
        pose[ankle[1]] = a[1]
        S.poseSkeleton(sk, pose, posed, false)
        return [...h, pose[knee], pose[ankle[0]]]
      }
      const cost = (/** @type {number[]} */ x) => error(side) + 1e-3 * x.reduce((sum, v, k) => sum + ((v - start[k]) / DEG) ** 2, 0)
      // from the pose's own leg, its hip turned 25 degrees to each side, and from the guard's leg (the search runs along one angle at a time and can stall where turning the hip moves
      // the foot, or where a straight knee has to bend while the hip flexes to keep the foot in place)
      let best = { x: start, f: Infinity }
      for (const from of [start, [...start.slice(0, 2), start[2] - 25, ...start.slice(3)], [...start.slice(0, 2), start[2] + 25, ...start.slice(3)], feet.legs[side]]) {
        let x = set(from)
        let f = cost(x)
        for (const step of [8, 4, 2, 1, 0.5, 0.25, 0.1, 0.05]) {
          let improved = true
          while (improved) {
            improved = false
            for (let k = 0; k < x.length; k++) for (const d of [step, -step]) {
              const y = x.slice()
              y[k] += d
              const p = set(y)
              const fy = cost(p)
              if (fy < f - 1e-12) {
                x = p
                f = fy
                improved = true
              }
            }
          }
        }
        if (f < best.f) best = { x, f }
      }
      set(best.x)
    }
    const gap = Math.max(...sides.map((side) => pos(`toes${side}`)[1] - feet[side].ball[1]))
    if (gap <= 0.003) break
    pose[1] -= gap
    S.poseSkeleton(sk, pose, posed, false)
  }
  // the toes stay flat on the floor while the heel is up (the foot bends at the ball, the tips do not dig into the floor)
  for (const side of sides) solveJoint(pose, `toes${side}`, [[0]], () => rotate(`toes${side}`, [0, 0, 1])[1] ** 2)
  pose[1] = 0
  S.poseSkeleton(sk, pose, posed)
}

/** @param {{ id: string, keys?: unknown[] }} clip @param {RichPose} q @param {number} [index] @param {Authored} [authored] */
const portKey = (clip, q, index = 0, authored = undefined) => {
  const fight = FIGHT.has(clip.id)
  const push = PUSH.has(clip.id)
  /** @param {string} name */
  const v = (name) => (q[name] ?? 0) * DEG
  const pose = S.createPose(sk)
  // trunk
  const twist = v('twist')
  const spineTwist = Math.max(-29, Math.min(29, twist))
  const pelvisTwist = twist - spineTwist
  const lean = v('lean')
  const backThigh = Math.min(-v('legL'), -v('legR')) // the thigh's flexion in the world, degrees (the rich legs hang from the unturned hips)
  const tilt = Math.min(lean + 28, Math.max(lean / 2, -18 - backThigh))
  const spineLean = lean - tilt
  const side = -v('side')
  const wTrunk = fight ? nearGuard(q, ['lean', 'twist']) : 0
  write(pose, 'pelvis', [tilt, 0, pelvisTwist + wTrunk * stances.stance.trunk.pelvisTwist])
  const flexShare = spineLean >= 0 ? [54 / 90, 36 / 90] : [18 / 30, 12 / 30]
  write(pose, 'lumbar', [spineLean * flexShare[0], side / 2, (spineTwist * 5) / 30])
  write(pose, 'thoracic', project('thoracic', [spineLean * flexShare[1], side / 2, (spineTwist * 25) / 30 + wTrunk * stances.stance.trunk.thoracicTwist]))
  // head
  const [hx, hy, hz] = [v('headX'), v('headY'), -v('headZ')]
  write(pose, 'neck', [(hx * 2) / 3, (hz * 2) / 3, (hy * 2) / 3])
  write(pose, 'head', [hx / 3, hz / 3, hy / 3])
  // fingers
  if (UNARMED.has(clip.id)) for (const [name, value] of Object.entries(FIST)) {
    const [joint, axis] = name.split('.')
    pose[slotOf(joint, axis)] = value
  }
  /** The ankle: the sole level inside its range, then (fight, push) the rear heel up. @param {'L' | 'R'} side */
  const standOn = (side) => {
    solveJoint(pose, `ankle${side}`, [[0, 0]], () => rotate(`ankle${side}`, [0, 0, 1])[1] ** 2 + rotate(`ankle${side}`, [1, 0, 0])[1] ** 2 + 1e-6 * pose[slotOf(`ankle${side}`, 'inversion')] ** 2)
    if ((fight || push) && side === 'R') {
      const dorsiflexion = slotOf(`ankle${side}`, 'dorsiflexion')
      pose[dorsiflexion] = project(`ankle${side}`, [pose[dorsiflexion] - (fight ? stances.stance : stances.push).backHeelLift, 0])[0]
      S.poseSkeleton(sk, pose, posed)
    }
    const lift = authored?.heelLift?.[side] ?? 0
    if (lift) {
      // the foot on its ball (the hook's lead foot pivoting, the uppercut's rear foot driving)
      const dorsiflexion = slotOf(`ankle${side}`, 'dorsiflexion')
      pose[dorsiflexion] = project(`ankle${side}`, [pose[dorsiflexion] - lift, 0])[0]
      S.poseSkeleton(sk, pose, posed)
    }
    // the toes stay flat on the floor while the heel is up (the foot bends at the ball, the tips do not dig into the floor)
    solveJoint(pose, `toes${side}`, [[0]], () => rotate(`toes${side}`, [0, 0, 1])[1] ** 2)
  }
  const targets = richTargets(q)
  const errors = { arms: 0, legs: 0 }
  for (const side of /** @type {const} */ (['L', 'R'])) {
    // arm: elbow copied (hinge in both), shoulder solved
    const t = targets[side].arm
    pose[slotOf(`elbow${side}`, 'flexion')] = project(`elbow${side}`, [-v(`elb${side}`)])[0]
    const cost = () => {
      const upper = unit(sub(pos(`elbow${side}`), pos(`shoulder${side}`)))
      const lower = unit(sub(pos(`wrist${side}`), pos(`elbow${side}`)))
      const turn = rotate(`wrist${side}`, [side === 'L' ? -1 : 1, 0, 0])
      return miss(upper, t.upper) + miss(lower, t.lower) + 0.25 * miss(turn, t.turn)
    }
    const flex = -v(`arm${side}`)
    const abd = side === 'L' ? v('armLz') : -v('armRz')
    const shoulder = solveJoint(pose, `shoulder${side}`, [[flex, abd, 0], [flex, abd, 45], [flex, abd, -45]], cost)
    // past the shoulder's cone (an arm forward and across, as on a rifle) the shoulder girdle reaches: the clavicle protracts and rises, then the shoulder solves again
    if (cost() > REACH_FROM_GIRDLE) {
      let girdle = [0, 0]
      let arm = shoulder
      for (let round = 0; round < 3; round++) {
        girdle = solveJoint(pose, `clavicle${side}`, [girdle], cost)
        arm = solveJoint(pose, `shoulder${side}`, [arm], cost)
      }
    }
    errors.arms = Math.max(errors.arms, angleBetween(unit(sub(pos(`elbow${side}`), pos(`shoulder${side}`))), t.upper), angleBetween(unit(sub(pos(`wrist${side}`), pos(`elbow${side}`))), t.lower))
    if (fight || push || clip.id === 'front_kick') {
      // the arm that hangs keeps clear of the ribs, the pelvis and the thigh
      const abduction = slotOf(`shoulder${side}`, 'abduction')
      if (pose[slotOf(`shoulder${side}`, 'flexion')] < stances.armClearance.hangingBelowFlexionDeg) pose[abduction] = Math.max(pose[abduction], stances.armClearance.abductionFloorDeg)
    }
    if (fight) {
      // the authored guard, in proportion to how near this arm is to the rich guard
      const w = nearGuard(q, [`arm${side}`, `arm${side}z`, `elb${side}`])
      // the lead fist (the left, orthodox) stands further out in front of the face than the rear one at the cheek: `lead` overrides the guard arm for it
      const guard = side === 'L' ? { shoulder: { ...stances.guard.arm.shoulder, ...stances.guard.lead.shoulder }, elbow: { ...stances.guard.arm.elbow, ...stances.guard.lead.elbow } } : stances.guard.arm
      for (const [axis, value] of Object.entries(guard.shoulder)) {
        const slot = slotOf(`shoulder${side}`, axis)
        pose[slot] += w * (/** @type {number} */ (value) - pose[slot])
      }
      const elbow = slotOf(`elbow${side}`, 'flexion')
      pose[elbow] += w * (guard.elbow.flexion - pose[elbow])
      for (const axis of ['elevation', 'protraction']) pose[slotOf(`clavicle${side}`, axis)] *= 1 - w
    }
    if (push) {
      // open hand, palm to the target: the wrist in extension, the forearm turned so the palm faces forward and the fingers rise
      const ext = [35, 35, 62, 62, 35][index] ?? 35
      pose[slotOf(`wrist${side}`, 'flexion')] = -ext
      const palm = () => rotate(`wrist${side}`, [side === 'L' ? -1 : 1, 0, 0])
      const fingers = () => rotate(`wrist${side}`, [0, -1, 0])
      const palmCost = () => miss(palm(), [0, 0, 1]) + 0.3 * miss(fingers(), [0, 1, 0])
      // the upper arm turns about its own axis (shoulder rotation) as well as the forearm (pronation, at most 80 degrees): the best pair that keeps the arm where the rich rig has it
      const spin = slotOf(`shoulder${side}`, 'internalRotation')
      const spin0 = pose[spin]
      /** @type {{ f: number, spin: number, forearm: number }} */
      let best = { f: Infinity, spin: spin0, forearm: 0 }
      for (let r = spin0 - 20; r <= spin0 + 40; r += 4) {
        pose[spin] = Math.min(69.7, Math.max(-89.7, r))
        const [forearm] = solveJoint(pose, `forearm${side}`, [[0], [60], [-60]], palmCost)
        const f = palmCost() + 30 * (miss(unit(sub(pos(`elbow${side}`), pos(`shoulder${side}`))), t.upper) + miss(unit(sub(pos(`wrist${side}`), pos(`elbow${side}`))), t.lower))
        if (f < best.f) best = { f, spin: pose[spin], forearm }
      }
      pose[spin] = best.spin
      pose[slotOf(`forearm${side}`, 'pronation')] = best.forearm
      for (const finger of ['index', 'middle', 'ring', 'little']) pose[slotOf(`${finger}MCP${side}`, 'flexion')] = 0
      pose[slotOf(`thumbCMC${side}`, 'abduction')] = 30
    }
  }
  // the authored pose (trunk, head, arms) on top of the ported one: the angles it sets, then the hands it places (their angles are where the arm's search starts), then the angles
  // it adds; the legs take theirs on the staggered base, below
  applyAuthored(pose, { set: authored?.set }, (joint) => !LEG.test(joint))
  const hands = { ...(clip.id === 'fight_guard' ? stances.guard.hands : {}), ...authored?.hand }
  for (const side of /** @type {const} */ (['L', 'R'])) if (hands[side]) reach(pose, side, hands[side])
  applyAuthored(pose, { add: authored?.add }, (joint) => !LEG.test(joint))
  for (const side of /** @type {const} */ (['L', 'R'])) {
    const t = targets[side].leg
    pose[slotOf(`knee${side}`, 'flexion')] = project(`knee${side}`, [v(`knee${side}`)])[0]
    const cost = () => {
      const upper = unit(sub(pos(`knee${side}`), pos(`hip${side}`)))
      const lower = unit(sub(pos(`ankle${side}`), pos(`knee${side}`)))
      const turn = rotate(`ankle${side}`, [0, 0, 1])
      return miss(upper, t.upper) + miss(lower, t.lower) + 0.25 * miss(turn, t.turn)
    }
    solveJoint(pose, `hip${side}`, [[-v(`leg${side}`) + tilt, 0, 0], [-v(`leg${side}`) + tilt, 0, 20], [-v(`leg${side}`) + tilt, 0, -20]], cost)
    errors.legs = Math.max(errors.legs, angleBetween(unit(sub(pos(`knee${side}`), pos(`hip${side}`))), t.upper), angleBetween(unit(sub(pos(`ankle${side}`), pos(`knee${side}`))), t.lower))
    if (fight || push) {
      // the staggered base: the left leg is the front one; width, the back foot out (fight), the knees soft
      const base = fight ? stances.stance : stances.push
      const leg = side === 'L' ? base.front : base.back
      const soft = leg.kneeAdd
      const hip = [slotOf(`hip${side}`, 'flexion'), slotOf(`hip${side}`, 'abduction'), slotOf(`hip${side}`, 'internalRotation')]
      const next = project(`hip${side}`, [pose[hip[0]] + soft / 2, pose[hip[1]] + leg.abduction, pose[hip[2]] + leg.internalRotation])
      hip.forEach((slot, k) => (pose[slot] = next[k]))
      const knee = slotOf(`knee${side}`, 'flexion')
      pose[knee] = project(`knee${side}`, [pose[knee] + soft])[0]
    }
    applyAuthored(pose, authored, (joint) => joint.endsWith(side) && LEG.test(joint))
    standOn(side)
  }
  if (fight || push) {
    levelFeet(pose, standOn)
    plantFeet(pose, authored?.pivot, authored?.drop ?? 0, authored?.heelLift)
  } else if (KICK.has(clip.id) && index > 0 && index < (clip.keys?.length ?? 0) - 1) {
    // a kick from the guard: the standing foot (the left, the front one) stays where the guard has it; the kicking leg is the clip's
    plantFeet(pose, {}, 0, {}, ['L'])
  }
  // root: the lowest point of the feet on the floor
  return { ...finish(pose), pose, errors }
}

// --- the strikes in phases, and the guard's idle -------------------------------------------------------------------------------------------------------------------
/** @typedef {{ side: 'L' | 'R' | 'both', ported?: { load: number, impact: number, hold: number }, load?: Authored, drive?: Authored, impact?: Authored }} PhasedSpec */
/** @typedef {{ t: number, angles: Record<string, number>, rootOfLeg: number, label?: string }} OutKey */
const TIMING = JSON.parse(readFileSync(resolve(root, 'packages/game-characters/src/skeleton/clips/strike-timing.json'), 'utf8'))
/** The guard every strike starts from and returns to, and the idle starts and ends on: the rich guard on the authored guard and base. */
const guardKey = () => portKey({ id: 'fight_guard' }, GUARD_Q, 0)
GUARD_FEET = (() => {
  const { pose } = guardKey()
  pose[1] = 0
  S.poseSkeleton(sk, pose, posed)
  const leg = (/** @type {'L' | 'R'} */ side) => [slotOf(`hip${side}`, 'flexion'), slotOf(`hip${side}`, 'abduction'), slotOf(`hip${side}`, 'internalRotation'), slotOf(`knee${side}`, 'flexion'), slotOf(`ankle${side}`, 'dorsiflexion')].map((slot) => pose[slot])
  const feet = { root: posed.angles[1], legs: { L: leg('L'), R: leg('R') }, L: { ball: pos('toesL'), yaw: footYaw('L'), pitch: footPitch('L') }, R: { ball: pos('toesR'), yaw: footYaw('R'), pitch: footPitch('R') } }
  pose[1] = 0
  return feet
})()
/** Where the guard's wrists stand on the body (from the chin), read from the guard key: the place the hand that does not strike holds through every strike. */
const GUARD_HANDS = (() => {
  const { pose } = guardKey()
  S.poseSkeleton(sk, pose, posed)
  return { L: S.handTargetOf(sk, posed, 'L', 'chin'), R: S.handTargetOf(sk, posed, 'R', 'chin') }
})()
/** @param {string} jointId */
const chainOf = (jointId) => {
  const base = jointId.replace(/[LR]$/, '')
  const chain = /** @type {Record<string, number>} */ (stances.strikes.chain)
  return chain[base] ?? (/^(index|middle|ring|little|thumb)/.test(base) ? chain.fingers : 0.5)
}
/** Each joint of `a` carried toward `b` by `weightOf(joint)`, then stood on the floor. @param {Float64Array} a @param {Float64Array} b @param {(jointId: string) => number} weightOf */
const blendPoses = (a, b, weightOf) => {
  const out = a.slice()
  sk.defs.forEach((/** @type {{ id: string, axes: unknown[] }} */ def, /** @type {number} */ i) => {
    const w = weightOf(def.id)
    for (let k = 0; k < def.axes.length; k++) out[sk.slot[i] + k] = a[sk.slot[i] + k] + w * (b[sk.slot[i] + k] - a[sk.slot[i] + k])
  })
  return out
}
/** A blended pose with both feet on the floor (the angles of two standing poses mixed can leave one foot in the air). @param {Float64Array} pose */
const stood = (pose) => {
  levelFeet(pose, () => S.poseSkeleton(sk, pose, posed))
  plantFeet(pose, 'keep')
  return pose
}
/** Every joint of a pose inside its range (an extrapolated pose can pass one). @param {Float64Array} pose */
const projected = (pose) => {
  sk.defs.forEach((/** @type {{ id: string, axes: unknown[] }} */ def, /** @type {number} */ i) => {
    const values = project(def.id, Array.from(pose.subarray(sk.slot[i], sk.slot[i] + def.axes.length)))
    values.forEach((v, k) => (pose[sk.slot[i] + k] = v))
  })
  return pose
}
const ARM = /^(clavicle|shoulder|elbow|forearm|wrist|index|middle|ring|little|thumb)/
/**
 * The keys of a strike in phases (stances.json `strikes`): guard, loaded (end of the set-up), driven (the hips and the trunk ahead of the arm: `chain`), impact, end of the
 * contact, the striking arm back at its loaded pose on the way to the guard, guard. Their times are the untrained phase lengths (strike-timing.json); the catalogue retimes them per level.
 * @param {SourceClip} clip @param {PhasedSpec} spec @param {(index: number, authored?: Authored) => { angles: Record<string, number>, rootOfLeg: number, pose: Float64Array }} portIndex @returns {{ keys: OutKey[], backOverThrow: number, comboBack: number[] }}
 */
const phasedKeys = (clip, spec, portIndex) => {
  const guard = guardKey()
  const authoredKey = (/** @type {Authored | undefined} */ authored) => portKey(clip, GUARD_Q, 0, authored)
  const striking = (/** @type {string} */ jointId) => ARM.test(jointId) && (spec.side === 'both' || jointId.endsWith(spec.side))
  // the hand that does not strike stays at its guard place at the chin at every key: the guard's arm angles first, then the arm solved to the guard's hand target (the trunk
  // and the head move under it: with the angles alone the old rig's keys let it drift a few centimetres)
  const free = /** @type {('L' | 'R')[]} */ (spec.side === 'both' ? [] : [spec.side === 'L' ? 'R' : 'L'])
  const atGuard = (/** @type {Float64Array} */ pose) => {
    for (const side of free) reach(pose, side, GUARD_HANDS[side])
    return pose
  }
  const guarded = (/** @type {{ pose: Float64Array }} */ key) => {
    const pose = atGuard(blendPoses(key.pose, guard.pose, (id) => (ARM.test(id) && !striking(id) ? 1 : 0)))
    return { ...finish(pose), pose }
  }
  // a ported clip may still author its loaded pose over the old rig's (the shove's hands at the chest, elbows in)
  const load = guarded(spec.ported ? portIndex(spec.ported.load, spec.load) : authoredKey(spec.load))
  const impact = guarded(spec.ported ? portIndex(spec.ported.impact) : authoredKey(spec.impact))
  // the drive: authored where the path of the fist needs it (the hook's elbow rises and its fist goes out before it sweeps in), else the loaded pose carried toward the impact
  // segment by segment, the proximal ones first
  const drive = spec.drive ? guarded(authoredKey(spec.drive)) : guarded({ pose: stood(blendPoses(load.pose, impact.pose, chainOf)) })
  // the end of the contact: the ported clips have their own; an authored strike follows through (the hips keep turning, the fist keeps going) a tenth past the impact on the
  // line from the drive, inside the joints' ranges, instead of freezing on it
  const hold = spec.ported ? guarded(portIndex(spec.ported.hold)) : guarded({ pose: stood(projected(blendPoses(drive.pose, impact.pose, () => 1.1))) })
  // the way back: the striking arm goes back along its path, half way from the impact to its loaded pose, while the rest is half way to the guard (the fist does not swing
  // out of the line it came in on: an uppercut drops back toward the chest, a hook comes back along its arc), then everything to the guard
  const recoilPose = atGuard(stood(blendPoses(blendPoses(hold.pose, guard.pose, () => 0.5), blendPoses(hold.pose, load.pose, () => 0.5), (id) => (striking(id) ? 1 : 0))))
  const recoil = finish(recoilPose)
  const phases = TIMING.strikes[clip.id].phases.untrained
  const ms = (/** @type {string} */ phase) => phases[phase].ms / 1000
  // the striking fist's peak speed over each stretch played in unit time, the angles eased as the player eases them (smoothstep): a hook's fist sweeps an arc, and the speed
  // along a stretch is not even (the right fist for both hands)
  const wrist = `wrist${spec.side === 'L' ? 'L' : 'R'}`
  const fist = (/** @type {Float64Array} */ p) => {
    S.poseSkeleton(sk, p, posed)
    return pos(wrist)
  }
  const STEPS = 64
  const peakOf = (/** @type {Float64Array} */ a, /** @type {Float64Array} */ b) => {
    let peak = 0
    let previous = fist(a)
    for (let k = 1; k <= STEPS; k++) {
      const u = k / STEPS
      const eased = u * u * (3 - 2 * u)
      const now = fist(a.map((v, j) => v + (b[j] - v) * eased))
      peak = Math.max(peak, Math.hypot(...sub(now, previous)) * STEPS)
      previous = now
    }
    return peak
  }
  const [throwPeak, firstBack, secondBack] = [peakOf(drive.pose, impact.pose), peakOf(hold.pose, recoilPose), peakOf(recoilPose, guard.pose)]
  // in a combination of both hands the arm comes back to its way-back pose with the body half way back (as here), at most at the throw's pace: the first stretch (the second,
  // to the guard while the next blow turns the body, depends on that blow: measured against all of them, below)
  const comboBack = [Math.ceil((firstBack / Math.max(1e-6, throwPeak)) * 1000) / 1000]
  // the retraction is shared between its two stretches so the fist peaks alike in both; `backOverThrow` is how much longer than the throw the way back must last for its fist to
  // peak no faster than the throw's, so the catalogue never plays a level's retraction faster than its throw
  const back = firstBack / (firstBack + secondBack || 1)
  const times = [0, ms('setup'), ms('drive'), ms('throw'), ms('contact'), ms('retraction') * back, ms('retraction') * (1 - back)]
  let t = 0
  const labels = ['setup', 'drive', 'throw', 'contact', 'retraction', undefined, 'guard']
  const keys = [guard, load, drive, impact, hold, recoil, guard].map((key, i) => {
    t += times[i]
    return { t: Math.round(t * 1e4) / 1e4, angles: key.angles, rootOfLeg: key.rootOfLeg, ...(labels[i] ? { label: labels[i] } : {}) }
  })
  return { keys, backOverThrow: Math.ceil(((firstBack + secondBack) / Math.max(1e-6, throwPeak)) * 1000) / 1000, comboBack }
}
/** The guard at rest, one breath long (stances.json `idle`): the breath (spine, clavicles), the bounce (knees) and the hands' small moves, starting and ending on the guard. @returns {OutKey[]} */
const idleKeys = () => {
  const { breathSeconds, bouncesPerBreath, breath, bounce, hands } = stances.idle
  const n = bouncesPerBreath * 2
  /** @type {OutKey[]} */
  const keys = []
  for (let j = 0; j <= n; j++) {
    const b = j / n
    const inhale = (1 - Math.cos(2 * Math.PI * b)) / 2
    const up = (1 - Math.cos(2 * Math.PI * bouncesPerBreath * b)) / 2
    const shift = Math.sin(2 * Math.PI * b)
    /** @type {Record<string, number>} */
    const add = {}
    for (const [table, amount] of /** @type {[Record<string, number>, number][]} */ ([[breath, inhale], [hands, shift]])) for (const [name, value] of Object.entries(table)) add[name] = (add[name] ?? 0) + value * amount
    // the bounce lowers the pelvis on the planted feet (the knees and the ankles bend for it)
    const key = j === 0 || j === n ? guardKey() : portKey({ id: 'fight_guard' }, GUARD_Q, 0, { add, drop: bounce.drop * up })
    keys.push({ t: Math.round(((breathSeconds * j) / n) * 1e4) / 1e4, angles: key.angles, rootOfLeg: key.rootOfLeg, ...(j === 0 ? { label: 'breath' } : {}) })
  }
  return keys
}

// --- every clip --------------------------------------------------------------------------------------------------------------------------------------------------
const PHASE = 'attack_clip.phase.'
/** @typedef {{ t: number, type: string, data?: Record<string, unknown> }} SourceEvent */
/** @typedef {{ id: string, duration: number, loop?: boolean, channels: string, keys: { t: number, pose: RichPose }[], events?: SourceEvent[] }} SourceClip */
// the strikes authored whole on the guard (stances.json `strikes.clips`) that the old rig never had (the lead uppercut): no keys of their own, only the impact event
const AUTHORED_ONLY = /** @type {SourceClip[]} */ (
  Object.keys(stances.strikes.clips)
    .filter((id) => !(/** @type {SourceClip[]} */ (source.clips)).some((clip) => clip.id === id))
    .map((id) => ({ id, duration: 0, channels: 'full', keys: [], events: [{ t: 0, type: 'impact', data: { kind: 'punch' } }] }))
)
const clips = [.../** @type {SourceClip[]} */ (source.clips), ...AUTHORED_ONLY].map((original) => {
  let clip = original
  if (MIRRORED.has(clip.id)) clip = { ...clip, keys: clip.keys.map((key) => ({ ...key, pose: mirrorRich(key.pose) })) }
  if (PUSH.has(clip.id)) {
    // from the ready pose (hands at the chest) and back to it, on a staggered base
    const ready = { ...clip.keys[1].pose, lean: 0, headX: 0 }
    const keys = clip.keys.map((key, index) => {
      const [legL, kneeL, legR, kneeR] = SHOVE_LEGS[index]
      const raise = index === 2 || index === 3 ? -0.26 : 0 // at contact the hands rise to the shoulder, so the extended wrist turns the palm to face forward
      // the prep (key 1) crouches and leans in a little; its arms (hands at the chest, elbows in) are authored in stances.json
      const pose = /** @type {RichPose} */ (index === 0 || index === clip.keys.length - 1 ? ready : index === 1 ? { ...key.pose, lean: 0.06 } : key.pose)
      return { ...key, pose: { ...pose, armL: pose.armL + raise, armR: pose.armR + raise, legL, kneeL, legR, kneeR } }
    })
    clip = { ...clip, channels: 'full', keys }
  }
  let arms = 0
  let legs = 0
  if (clip.id === 'fight_guard') return { id: clip.id, duration: stances.idle.breathSeconds, loop: true, channels: clip.channels, keys: idleKeys(), events: clip.events ?? [], port: { maxErrorDeg: { arms: 0, legs: 0 } } }
  const phased = /** @type {Record<string, PhasedSpec>} */ (stances.strikes.clips)[clip.id]
  if (phased) {
    const portIndex = (/** @type {number} */ index, /** @type {Authored | undefined} */ authored) => {
      const ported = portKey(clip, clip.keys[index].pose, index, authored)
      arms = Math.max(arms, ported.errors.arms)
      legs = Math.max(legs, ported.errors.legs)
      return ported
    }
    const { keys, backOverThrow, comboBack } = phasedKeys(clip, phased, portIndex)
    const kind = (clip.events ?? []).find((event) => event.type === 'impact')?.data?.kind ?? 'punch'
    const impactAt = keys.find((key) => key.label === 'contact')?.t ?? 0
    return { id: clip.id, duration: keys.at(-1)?.t ?? 0, loop: false, channels: 'full', side: phased.side, keys, backOverThrow, comboBack, events: [{ t: impactAt, type: 'impact', data: { kind } }], port: { maxErrorDeg: { arms: Math.round(arms * 10) / 10, legs: Math.round(legs * 10) / 10 } } }
  }
  const phases = (clip.events ?? []).filter((event) => event.type === 'phase')
  const keys = clip.keys.map((key, index) => {
    const ported = portKey(clip, key.pose, index)
    arms = Math.max(arms, ported.errors.arms)
    legs = Math.max(legs, ported.errors.legs)
    const next = clip.keys[index + 1]?.t ?? Infinity
    const phase = phases.filter((event) => event.t >= key.t && event.t < next).at(-1)
    const label = phase ? { label: String(phase.data?.label).slice(PHASE.length) } : {}
    if (KICK.has(clip.id)) {
      // from the guard and back to it, the hands up in the guard all through (the old rig's kick stood square with the hands down)
      const guard = guardKey()
      if (index === 0 || index === clip.keys.length - 1) return { t: key.t, angles: guard.angles, rootOfLeg: guard.rootOfLeg, ...label }
      const held = finish(blendPoses(ported.pose, guard.pose, (id) => (ARM.test(id) ? 1 : 0)))
      return { t: key.t, angles: held.angles, rootOfLeg: held.rootOfLeg, ...label }
    }
    return { t: key.t, angles: ported.angles, rootOfLeg: ported.rootOfLeg, ...label }
  })
  if (KICK.has(clip.id) && keys.length > 2) {
    // the kicking foot comes down onto its guard spot from above (stances.json `kick.landing`): without this key the blend from the recovered knee to the guard swings it
    // under the floor and the body rises off the standing foot
    const pose = guardKey().pose
    for (const [name, value] of Object.entries(/** @type {Record<string, number>} */ (stances.kick.landing.add))) {
      const [joint, axis] = name.split('.')
      pose[slotOf(joint, axis)] += value
    }
    plantFeet(pose, {}, 0, {}, ['L'])
    const landing = finish(pose)
    const [before, after] = [keys[keys.length - 2], keys[keys.length - 1]]
    keys.splice(keys.length - 1, 0, { t: Math.round((before.t + (after.t - before.t) * stances.kick.landing.at) * 1e4) / 1e4, angles: landing.angles, rootOfLeg: landing.rootOfLeg })
  }
  return {
    id: clip.id,
    duration: clip.duration,
    loop: clip.loop === true,
    channels: clip.channels,
    keys,
    events: clip.events ?? [],
    port: { maxErrorDeg: { arms: Math.round(arms * 10) / 10, legs: Math.round(legs * 10) / 10 } },
  }
})
// --- the hands on the body's landmarks ----------------------------------------------------------------------------------------------------------------------------
// Every key of the clips played from the guard says where its wrists stand on the body (the landmark each is nearest, the chin or the sternum), as the reference body has them:
// the catalogue solves each body's arms to the same places (`compileSequence`), so a child's fists are at its chin, not at its eyes where the man's angles put them.
const ANCHORED = new Set([...FIGHT, ...PUSH, ...KICK])
const LANDMARKS = /** @type {const} */ (['chin', 'sternum'])
for (const clip of clips) {
  if (!ANCHORED.has(clip.id)) continue
  const compiled = S.compileSequence(sk, { id: clip.id, name: { en: '', 'pt-BR': '' }, duration: clip.duration, keys: clip.keys })
  clip.keys = clip.keys.map((/** @type {OutKey} */ key, /** @type {number} */ k) => {
    S.poseSkeleton(sk, compiled.poses[k], posed, false)
    /** @type {Record<string, unknown>} */
    const hands = {}
    for (const side of /** @type {const} */ (['L', 'R'])) {
      const wrist = pos(`wrist${side}`)
      const distance = (/** @type {HandTarget['at']} */ at) => miss(handTargetOf(side, { at, across: 0, forward: 0, up: 0 }), wrist)
      const at = LANDMARKS.reduce((a, b) => (distance(b) < distance(a) ? b : a))
      const target = S.handTargetOf(sk, posed, side, at)
      const round = (/** @type {number} */ v) => Math.round(v * 1e4) / 1e4
      hands[side] = { at, across: round(target.across), forward: round(target.forward), up: round(target.up) }
    }
    return { ...key, hands }
  })
}
// --- the way back in a combination ---------------------------------------------------------------------------------------------------------------------------------
// With the hands alternating, a strike's arm goes from its way-back pose to the guard place the next blow's keys hold it at, while that blow turns the body: the hand is carried,
// so its pace is read in the chest's frame, against every blow of the other hand that can follow and on every body the keys are solved for (the arms placed by their hand
// targets: a man, a woman, a child), the largest over the strike's own throw peak in the world.
{
  const BODIES = [sk, ...[{ stature: 1.756, sex: 'male', age: 30 }, { stature: 1.628, sex: 'female', age: 30 }, { stature: 1.15, sex: 'male', age: 6 }].map((input) => S.buildSkeleton(S.bodyMeasuresOf(input)))]
  /** @param {unknown} body @param {{ id: string, duration: number, keys: OutKey[] }} clip @returns {Float64Array[]} */
  const posesOf = (body, clip) => S.compileSequence(body, { id: clip.id, name: { en: '', 'pt-BR': '' }, duration: clip.duration, keys: clip.keys }).poses
  /** @param {Float64Array} a @param {Float64Array} b @param {(p: Float64Array) => Vec} where */
  const peakIn = (a, b, where) => {
    const STEPS = 64
    let peak = 0
    let previous = where(a)
    for (let k = 1; k <= STEPS; k++) {
      const u = k / STEPS
      const eased = u * u * (3 - 2 * u)
      const now = where(a.map((v, j) => v + (b[j] - v) * eased))
      peak = Math.max(peak, Math.hypot(...sub(now, previous)) * STEPS)
      previous = now
    }
    return peak
  }
  const alternating = clips.filter((clip) => Array.isArray(clip.comboBack) && (clip.side === 'L' || clip.side === 'R'))
  for (const clip of alternating) {
    const side = /** @type {'L' | 'R'} */ (clip.side)
    let ratio = 0
    for (const body of BODIES) {
      const bodyPosed = S.createPosedSkeleton(body)
      const at = (/** @type {string} */ id) => {
        const i = body.index.get(id)
        return [bodyPosed.position[i * 3], bodyPosed.position[i * 3 + 1], bodyPosed.position[i * 3 + 2]]
      }
      // posed as the player poses it (stood on its soles), as the throw's peak is seen
      const world = (/** @type {Float64Array} */ p) => {
        S.poseSkeleton(body, p, bodyPosed)
        return at(`wrist${side}`)
      }
      const inChest = (/** @type {Float64Array} */ p) => {
        const d = sub(world(p), at('thoracic'))
        const i = body.index.get('thoracic')
        const [x, y, z, w] = [-bodyPosed.orientation[i * 4], -bodyPosed.orientation[i * 4 + 1], -bodyPosed.orientation[i * 4 + 2], bodyPosed.orientation[i * 4 + 3]]
        const tx = 2 * (y * d[2] - z * d[1])
        const ty = 2 * (z * d[0] - x * d[2])
        const tz = 2 * (x * d[1] - y * d[0])
        return [d[0] + w * tx + y * tz - z * ty, d[1] + w * ty + z * tx - x * tz, d[2] + w * tz + x * ty - y * tx]
      }
      const own = posesOf(body, clip)
      const throwPeak = peakIn(own[2], own[3], world)
      const armOf = (/** @type {string} */ id) => ARM.test(id) && id.endsWith(side)
      for (const next of alternating) {
        if (next.side === side) continue
        const driven = posesOf(body, next)[2]
        const to = own[5].slice()
        body.defs.forEach((/** @type {{ id: string, axes: unknown[] }} */ def, /** @type {number} */ i) => {
          if (armOf(def.id)) for (let k = 0; k < def.axes.length; k++) to[body.slot[i] + k] = driven[body.slot[i] + k]
        })
        ratio = Math.max(ratio, peakIn(own[5], to, inChest) / Math.max(1e-6, throwPeak))
      }
    }
    if (!clip.comboBack) throw new Error(`${clip.id}: a phased clip has its way back over its throw (phasedKeys)`)
    clip.comboBack = [clip.comboBack[0], Math.ceil(ratio * 1000) / 1000]
  }
}

/** @type {Record<string, Record<string, string>>} */
const captions = {}
for (const [locale, table] of Object.entries(/** @type {Record<string, Record<string, string>>} */ (source.locales))) for (const [name, text] of Object.entries(table)) {
  if (!name.startsWith(PHASE)) continue
  const id = name.slice(PHASE.length)
  captions[id] = { ...captions[id], [locale]: text }
}
for (const [id, names] of Object.entries(/** @type {Record<string, Record<string, string>>} */ (stances.strikes.captions))) captions[id] = { ...captions[id], ...names }
const out = {
  note: `Generated by tools/body-clips/port-attack-clips.mjs from ${SOURCE} (one-time port of the old rig's clips to the pure skeleton; see the script's header for how each channel maps). Degrees, joint.axis names of joints.json; rootOfLeg is the pelvis height as a share of the hip height. Do not edit by hand: change the script and run it again.`,
  source: SOURCE,
  captions,
  clips,
}
const text = `${JSON.stringify(out, null, 1)}\n`
const target = resolve(root, OUTPUT)
if (process.argv.includes('--check')) {
  let committed = ''
  try {
    committed = readFileSync(target, 'utf8')
  } catch {
    committed = ''
  }
  if (committed !== text) {
    console.error(`${OUTPUT} differs from a fresh port: run node tools/body-clips/port-attack-clips.mjs`)
    process.exit(1)
  }
  console.log(`${OUTPUT} is up to date`)
} else {
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, text)
  for (const clip of clips) console.log(`${clip.id.padEnd(16)} keys ${clip.keys.length}  max error arms ${clip.port.maxErrorDeg.arms} legs ${clip.port.maxErrorDeg.legs}`)
}
