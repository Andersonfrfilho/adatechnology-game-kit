// Measures the unarmed strikes as the mannequin plays them (the catalogue of packages/game-characters, each skill level, 1x): per key the presented time and the angles
// that make a punch (pelvis and trunk twist, the striking shoulder, elbow and wrist, knees, the hip rotation that turns the foot), and, sampled every millisecond, the
// world path of the chain (pelvis and shoulder-line yaw, elbow angle, fist speed): when each one peaks, and the fist's path (rise, sideways arc) from the guard to impact.
//
//   pnpm --filter @adatechnology/game-characters build && node tools/body-clips/measure-strikes.mjs [ids...] > out.md
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const { skeleton: S } = await import(resolve(root, 'packages/game-characters/dist/index.js'))
const sk = S.buildSkeleton(S.bodyMeasuresOf({ stature: 1.75, sex: 'male', age: 30 }))
const posed = S.createPosedSkeleton(sk)
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['hook', 'uppercut', 'jab', 'punch_right', 'shove_two_hands']
/** The striking side of each clip (the guard is orthodox: left lead). @type {Record<string, 'L' | 'R'>} */
const SIDE = { hook: 'L', jab: 'L', uppercut: 'R', punch_right: 'R', shove_two_hands: 'R', front_kick: 'R' }
const DEG = 180 / Math.PI
/** @param {string} id */
const at = (id) => {
  const i = sk.index.get(id)
  return [posed.position[i * 3], posed.position[i * 3 + 1], posed.position[i * 3 + 2]]
}
/** World yaw of the line from the right joint to the left one, degrees (0: square to +z). @param {string} l @param {string} r */
const yawOf = (l, r) => {
  const a = at(l)
  const b = at(r)
  return Math.atan2(-(a[2] - b[2]), a[0] - b[0]) * DEG
}
const f1 = (/** @type {number} */ x) => (Math.round(x * 10) / 10).toFixed(1)
const f3 = (/** @type {number} */ x) => (Math.round(x * 1000) / 1000).toFixed(3)
const lines = []
for (const skill of S.SKILL_LEVELS) {
  const catalogue = S.bodyAnimationsOf(sk, skill)
  for (const id of ids) {
    const animation = catalogue.find((/** @type {{ id: string }} */ a) => a.id === id)
    if (!animation) continue
    const s = SIDE[id] ?? 'R'
    const compiled = S.compileSequence(sk, animation)
    const pose = S.createPose(sk)
    const slot = (/** @type {string} */ name) => {
      const [joint, axis] = name.split('.')
      return S.poseSlot(sk, joint, axis)
    }
    lines.push(`\n## ${id} — ${skill} (striking side ${s}), cycle ${f3(animation.duration)} s`)
    const cols = ['pelvis.twist', 'lumbar.twist', 'thoracic.twist', `shoulder${s}.flexion`, `shoulder${s}.abduction`, `shoulder${s}.internalRotation`, `elbow${s}.flexion`, `wrist${s}.flexion`, `forearm${s}.pronation`, 'kneeL.flexion', 'kneeR.flexion', 'hipL.internalRotation', 'hipR.internalRotation', 'ankleL.dorsiflexion', 'ankleR.dorsiflexion']
    lines.push(`| t s | label | ${cols.join(' | ')} | rootOfLeg |`, `|${'---|'.repeat(cols.length + 3)}`)
    for (const key of animation.keys) lines.push(`| ${f3(key.t)} | ${key.label ?? ''} | ${cols.map((c) => f1(key.angles[c] ?? 0)).join(' | ')} | ${f3(key.rootOfLeg ?? 0)} |`)
    // sampled every millisecond: the chain's world path
    const dt = 0.001
    const n = Math.floor(animation.duration / dt)
    /** @type {{ t: number, pelvis: number, shoulders: number, elbow: number, fist: number[], knee: number }[]} */
    const samples = []
    for (let k = 0; k <= n; k++) {
      S.samplePose(compiled, Math.min(k * dt, animation.duration - 1e-9), pose)
      S.poseSkeleton(sk, pose, posed)
      samples.push({ t: k * dt, pelvis: yawOf('hipL', 'hipR'), shoulders: yawOf('shoulderL', 'shoulderR'), elbow: pose[slot(`elbow${s}.flexion`)], fist: at(`wrist${s}`), knee: pose[slot(`knee${s === 'L' ? 'R' : 'L'}.flexion`)] })
    }
    // the strike's window: from the key that starts the set-up (or, in the old cycle, the end of the held guard) to the end
    const setupKey = animation.keys.findIndex((/** @type {{ label?: string }} */ k) => k.label === 'setup')
    const startKey = setupKey >= 0 && setupKey < animation.keys.length - 1 ? setupKey : 1
    const t0 = animation.keys[startKey].t
    const impact = animation.events.find((/** @type {{ type: string }} */ e) => e.type === 'impact')
    const tHit = impact?.t ?? animation.duration / 2
    const idx = (/** @type {number} */ t) => Math.min(samples.length - 1, Math.round(t / dt))
    /** @param {(i: number) => number} rate @param {number} from @param {number} to */
    const peak = (rate, from, to) => {
      let best = idx(from) + 1
      for (let i = idx(from) + 1; i <= idx(to); i++) if (Math.abs(rate(i)) > Math.abs(rate(best))) best = i
      return { t: samples[best].t - t0, v: rate(best) }
    }
    const d = (/** @type {(x: typeof samples[number]) => number} */ get) => (/** @type {number} */ i) => (i === 0 ? 0 : (get(samples[i]) - get(samples[i - 1])) / dt)
    const fistSpeed = (/** @type {number} */ i) => (i === 0 ? 0 : Math.hypot(...samples[i].fist.map((x, k) => x - samples[i - 1].fist[k])) / dt)
    const pp = peak(d((x) => x.pelvis), t0, tHit)
    const ps = peak(d((x) => x.shoulders), t0, tHit)
    const pe = peak(d((x) => x.elbow), t0, tHit)
    const pf = peak(fistSpeed, t0, tHit)
    const pr = peak(fistSpeed, tHit, animation.duration)
    lines.push('', `- strike starts (leaves the guard) at ${f3(t0)} s; impact at ${f3(tHit)} s (${f3(tHit - t0)} s after); back on the guard at ${f3(animation.duration)} s (${f3(animation.duration - t0)} s from leaving it)`)
    lines.push(`- peak angular speed before impact (time from leaving the guard): pelvis yaw ${f1(pp.v)} deg/s at ${f3(pp.t)} s; shoulder line ${f1(ps.v)} deg/s at ${f3(ps.t)} s; elbow ${f1(pe.v)} deg/s at ${f3(pe.t)} s; fist ${f3(pf.v)} m/s at ${f3(pf.t)} s; fist on the way back ${f3(pr.v)} m/s`)
    const loadKey = animation.keys[Math.min(startKey + 1, animation.keys.length - 1)]
    const g = samples[idx(t0)]
    const l = samples[idx(loadKey.t)]
    const hit = samples[idx(tHit)]
    const maxKnee = Math.max(...samples.slice(idx(t0)).map((x) => x.knee))
    lines.push(`- fist guard -> impact: up ${f3(hit.fist[1] - g.fist[1])} m, forward ${f3(hit.fist[2] - g.fist[2])} m, sideways ${f3(hit.fist[0] - g.fist[0])} m; loaded pose -> impact: up ${f3(hit.fist[1] - l.fist[1])} m, forward ${f3(hit.fist[2] - l.fist[2])} m, sideways ${f3(hit.fist[0] - l.fist[0])} m; fist height at impact ${f3(hit.fist[1])} m (shoulder at the guard ${f3(at(`shoulder${s}`)[1])} m)`)
    lines.push(`- pelvis yaw guard ${f1(g.pelvis)} -> impact ${f1(hit.pelvis)} deg; shoulder line ${f1(g.shoulders)} -> ${f1(hit.shoulders)} deg; other knee max flexion ${f1(maxKnee)} deg`)
  }
}
console.log(lines.join('\n'))
