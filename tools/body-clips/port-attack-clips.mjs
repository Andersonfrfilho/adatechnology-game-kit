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
const UNARMED = new Set(['punch_right', 'jab', 'hook', 'uppercut', 'fight_guard', 'front_kick'])

/** @param {{ id: string }} clip @param {RichPose} q */
const portKey = (clip, q) => {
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
  write(pose, 'pelvis', [tilt, 0, pelvisTwist])
  const flexShare = spineLean >= 0 ? [54 / 90, 36 / 90] : [18 / 30, 12 / 30]
  write(pose, 'lumbar', [spineLean * flexShare[0], side / 2, (spineTwist * 5) / 30])
  write(pose, 'thoracic', [spineLean * flexShare[1], side / 2, (spineTwist * 25) / 30])
  // head
  const [hx, hy, hz] = [v('headX'), v('headY'), -v('headZ')]
  write(pose, 'neck', [(hx * 2) / 3, (hz * 2) / 3, (hy * 2) / 3])
  write(pose, 'head', [hx / 3, hz / 3, hy / 3])
  // fingers
  if (UNARMED.has(clip.id)) for (const [name, value] of Object.entries(FIST)) {
    const [joint, axis] = name.split('.')
    pose[slotOf(joint, axis)] = value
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
  }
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
    // ankle: the sole level, inside the range
    solveJoint(pose, `ankle${side}`, [[0, 0]], () => rotate(`ankle${side}`, [0, 0, 1])[1] ** 2 + 1e-6 * pose[slotOf(`ankle${side}`, 'inversion')] ** 2)
  }
  // root: the lowest point of the feet on the floor
  S.poseSkeleton(sk, pose, posed)
  let lowest = Infinity
  for (const side of ['L', 'R']) {
    const ankle = `ankle${side}`
    const toes = `toes${side}`
    const ankleRef = sk.reference[jointOf(ankle) * 3 + 1]
    const toesRef = sk.reference[jointOf(toes) * 3 + 1]
    lowest = Math.min(lowest, pos(ankle)[1] + rotate(ankle, [0, -ankleRef, 0])[1], pos(toes)[1] + rotate(toes, [0, -toesRef, 0])[1], endOf(toes)[1])
  }
  const rootOfLeg = -lowest / sk.measures.hipHeight
  /** @type {Record<string, number>} */
  const angles = {}
  sk.defs.forEach((/** @type {{ id: string, axes: { name: string }[] }} */ def, /** @type {number} */ i) => def.axes.forEach((axis, k) => {
    const value = Math.round(pose[sk.slot[i] + k] * 10) / 10
    if (value !== 0) angles[`${def.id}.${axis.name}`] = value
  }))
  return { angles, rootOfLeg: Math.round(rootOfLeg * 1e5) / 1e5, errors }
}

// --- every clip --------------------------------------------------------------------------------------------------------------------------------------------------
const PHASE = 'attack_clip.phase.'
/** @typedef {{ t: number, type: string, data?: Record<string, unknown> }} SourceEvent */
/** @typedef {{ id: string, duration: number, loop?: boolean, channels: string, keys: { t: number, pose: RichPose }[], events?: SourceEvent[] }} SourceClip */
const clips = /** @type {SourceClip[]} */ (source.clips).map((clip) => {
  let arms = 0
  let legs = 0
  const phases = (clip.events ?? []).filter((event) => event.type === 'phase')
  const keys = clip.keys.map((key, index) => {
    const ported = portKey(clip, key.pose)
    arms = Math.max(arms, ported.errors.arms)
    legs = Math.max(legs, ported.errors.legs)
    const next = clip.keys[index + 1]?.t ?? Infinity
    const phase = phases.filter((event) => event.t >= key.t && event.t < next).at(-1)
    return { t: key.t, angles: ported.angles, rootOfLeg: ported.rootOfLeg, ...(phase ? { label: String(phase.data?.label).slice(PHASE.length) } : {}) }
  })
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
/** @type {Record<string, Record<string, string>>} */
const captions = {}
for (const [locale, table] of Object.entries(/** @type {Record<string, Record<string, string>>} */ (source.locales))) for (const [name, text] of Object.entries(table)) {
  if (!name.startsWith(PHASE)) continue
  const id = name.slice(PHASE.length)
  captions[id] = { ...captions[id], [locale]: text }
}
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
