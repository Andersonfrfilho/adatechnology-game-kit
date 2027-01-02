import { curveThrough } from './keyed-poses'
import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'
import { stepMoveOf } from './step-move'
import type { StepKey, StepMove, Track } from './step-move'

/**
 * A living person with the dead climbing up to them: it has to be read as fright from across a street.
 *
 * `watches`: at a window, leaning out over it to look down, one hand on the sill, the other clutched to its chest and once up to its mouth, quick looks to each side, short fast breaths.
 * `recoils`: once, the startle: the head first, the shoulders, then both hands up before its face, and a step back with each foot (`personRecoilAt`).
 * `cowers`: down on its heels with its back to a wall, curled, the forearms over its head, shaking; now and then it looks up.
 * `begs`: on its feet, pressed to a wall, the hands out to hold it off, the face half turned away, shaking.
 *
 * Design values, no source: the startle's order (head, shoulders, arms, then the steps) and the rest were made for the eye and drawn in strips (`tools/body-clips`).
 */
export type PersonFear = 'watches' | 'recoils' | 'cowers' | 'begs'

/** How far behind its place the wall it backs against is, for the two that have one (m). */
export const PERSON_FEAR_WALL = { cowers: 0.3, begs: 0.24 } as const
const RECOIL = { seconds: 0.9, back: 0.32 } as const
const SECONDS: Readonly<Record<PersonFear, number>> = { watches: 3, recoils: RECOIL.seconds, cowers: 2.6, begs: 2.2 }
const recoilBack = curveThrough([0, 0.12, 0.38, 0.64, RECOIL.seconds], [0, -0.02, -0.17, -0.3, -RECOIL.back])
/** Metres ahead of where it began, `seconds` into `recoils`: the crowd moves the body by it, as with the dead's lunge. */
export const personRecoilAt = (seconds: number): number => recoilBack(Math.min(RECOIL.seconds, Math.max(0, seconds)))

type Rows = readonly (readonly [at: number, ...values: number[]])[]
/** What one part does: its axes, a row of them a moment (shares of the time), and how it shakes. */
type Said = { readonly names: readonly string[]; readonly rows: Rows; readonly shake?: Readonly<Record<string, number>> }
/** Seconds the right arm comes behind the left: they never start or stop together. */
const OTHER_ARM = 0.11
/** Keys this far apart carry the shaking (s). */
const EVERY = 1 / 30
/** How many times a second a limb shakes: each its own two, so no two move as one (whole turns of a cycle, so it closes). */
const shakeOf = (name: string): readonly [number, number, number] => {
  let seed = 7
  for (const letter of name) seed = (seed * 31 + letter.charCodeAt(0)) % 997
  return [4 + (seed % 3), 6.5 + ((seed >> 3) % 4) / 2, seed / 997]
}

/** The keys of one part, every `EVERY`: each axis on a curve through its rows, that goes round for a cycle, with its shaking on it. */
const keysOf = (part: StepKey['part'], seconds: number, isCyclic: boolean, { names, rows, shake = {} }: Said): StepKey[] => {
  const turns = isCyclic ? [-1, 0, 1] : [0]
  const times = turns.flatMap((turn) => rows.map(([at]) => (at + turn) * seconds))
  const curves = names.map((_, n) => curveThrough(times, turns.flatMap(() => rows.map((row) => row[n + 1]!))))
  const count = Math.round(seconds / EVERY)
  return Array.from({ length: count + 1 }, (_, k) => {
    const at = (k / count) * seconds
    return { at, part, angles: Object.fromEntries(names.map((name, n) => {
      const late = part === 'arms' && /R\./.test(name) ? OTHER_ARM : 0
      const then = isCyclic ? (at - late + seconds) % seconds : Math.max(0, at - late)
      const [slow, quick, phase] = shakeOf(name)
      const turn = (hertz: number): number => Math.sin(2 * Math.PI * ((Math.round(hertz * seconds) * (k % count)) / count + phase))
      return [name, curves[n]!(then) + (shake[name.replace(/[LR]\./, '.')] ?? 0) * (0.65 * turn(slow) + 0.35 * turn(quick))]
    })) }
  })
}

const TRUNK = ['pelvis.flexion', 'lumbar.flexion', 'thoracic.flexion', 'thoracic.twist', 'thoracic.lateralFlexion', 'lumbar.lateralFlexion', 'clavicleL.elevation', 'clavicleR.elevation', 'clavicleL.protraction', 'clavicleR.protraction']
const HEAD = ['neck.flexion', 'neck.twist', 'neck.lateralFlexion', 'head.flexion', 'head.twist', 'jaw.opening']
const ARM = ['shoulder.flexion', 'shoulder.abduction', 'shoulder.internalRotation', 'elbow.flexion', 'forearm.pronation', 'wrist.flexion'] as const
const ARMS = (['L', 'R'] as const).flatMap((side) => ARM.map((name) => name.replace('.', `${side}.`)))
/** The fingers of each hand, curled by so many degrees at their first and second joints. */
const fingersOf = (rows: Rows, left: readonly [number, number], right: readonly [number, number]): Said => {
  const held = ([['L', left], ['R', right]] as const).flatMap(([side, [first, second]]) => ['index', 'middle', 'ring', 'little'].flatMap((finger) => [[`${finger}MCP${side}.flexion`, first], [`${finger}PIP${side}.flexion`, second]] as const))
  return { names: [...ARMS, ...held.map(([name]) => name)], rows: rows.map((row) => [...row, ...held.map(([, value]) => value)] as unknown as Rows[number]), shake: {} }
}

type Fear = { readonly hips: StepMove['hips']; readonly left: Track; readonly right: Track; readonly trunk: Said; readonly head: Said; readonly arms: Said }
const stands = (seconds: number, ahead: number, heel = 0): Track => [[0, ahead, 0, heel], [seconds, ahead, 0, heel]]
const FEARS: Readonly<Record<PersonFear, Fear>> = {
  watches: {
    // from one foot's worth to the other's, up on its toes to see farther down
    hips: [[0, 0.975], [0.6, 0.94], [1.15, 0.97], [1.8, 0.925], [2.4, 0.965], [3, 0.975]],
    left: stands(3, 0.13),
    right: [[0, -0.14, 0, 6], [1, -0.14, 0, 26], [1.7, -0.14, 0, 4], [2.4, -0.14, 0, 20], [3, -0.14, 0, 6]],
    trunk: { names: TRUNK, rows: [
      [0, 18, 20, 8, 4, 5, 4, 14, 16, 8, 10],
      [0.07, 18, 21, 5, 4, 5, 4, 7, 9, 6, 8],
      [0.17, 22, 25, 12, -8, 7, 5, 17, 18, 10, 12],
      [0.3, 20, 23, 7, -14, 2, 2, 8, 12, 7, 10],
      [0.44, 25, 28, 13, 0, -6, -5, 18, 20, 12, 14],
      [0.54, 22, 24, 8, 6, -8, -7, 9, 12, 9, 10],
      [0.66, 12, 12, 2, 14, -3, -3, 22, 24, 6, 8],
      [0.8, 17, 19, 9, 8, 4, 3, 10, 14, 8, 10],
      [0.9, 19, 22, 6, 2, 7, 5, 18, 18, 9, 11],
    ] },
    head: { names: HEAD, rows: [
      [0, 2, 0, 0, 5, 0, 14],
      [0.12, 6, -4, 4, 8, -2, 18],
      [0.19, -10, -34, -6, -4, -16, 22],
      [0.3, -8, -36, -8, -2, -17, 16],
      [0.38, 8, 2, 2, 9, 0, 20],
      [0.5, 12, 8, 8, 10, 4, 15],
      [0.57, -12, 36, 10, -6, 18, 26],
      [0.65, -10, 34, 8, -4, 16, 30],
      [0.76, -6, 6, -10, 2, 4, 24],
      [0.9, 8, -6, -4, 8, -4, 15],
    ] },
    arms: fingersOf([
      [0, 21, 15, 7, 111, 40, -45, 19, -15, 65, 145, 40, 25],
      [0.17, 15, 25, -12, 135, 40, -45, 26, -18, 65, 145, 40, 25],
      [0.32, 4, 27, -16, 128, 40, -45, 30, -18, 65, 140, 40, 25],
      [0.46, 4, 8, -10, 120, 40, -45, 90, -18, 30, 112, 40, 25],
      [0.58, 18, 6, 2, 96, 40, -45, 80, -20, 24, 128, 40, 25],
      [0.7, 22, 6, 16, 97, 40, -45, 14, -20, 64, 144, 40, 25],
      [0.84, 25, 16, 7, 111, 40, -45, 16, -15, 65, 145, 40, 25],
    ], [30, 35], [55, 70]),
  },
  recoils: {
    hips: [[0, 0.98], [0.14, 0.935], [0.38, 0.93], [0.52, 0.89], [0.66, 0.93], [0.9, 0.9]],
    // one foot back, then the other past where it was
    left: [[0, 0, 0, 0], [0.1, 0, 0, 14], [0.25, -0.2, 0.09, 22], [0.4, -0.32, 0, 4], [0.9, -0.32, 0, 0]],
    right: [[0, 0.02, 0, 0], [0.36, 0.02, 0, 16], [0.5, -0.18, 0.08, 20], [0.66, -0.4, 0, 6], [0.9, -0.4, 0, 0]],
    trunk: { names: TRUNK, rows: [
      [0, 2, 4, 2, 0, 0, 0, 0, 0, 0, 0],
      [0.15, -4, -8, -8, 6, 3, 2, 26, 18, 2, 4],
      [0.33, -6, -10, -6, 14, 6, 4, 28, 30, 10, 8],
      [0.55, 5, 8, 10, 4, 2, 2, 22, 25, 14, 14],
      [0.74, 4, 6, 6, -6, -3, -2, 18, 22, 12, 12],
      [1, 5, 10, 9, -8, -4, -3, 20, 22, 12, 13],
    ] },
    head: { names: HEAD, rows: [
      [0, 4, 0, 0, 4, 0, 4],
      [0.15, -24, 4, 4, -11, 2, 22],
      [0.28, -18, 14, 8, -8, 8, 31],
      [0.52, 10, 24, 12, 4, 10, 28],
      [0.75, 4, 20, 10, 2, 8, 24],
      [1, 8, 22, 11, 3, 9, 22],
    ] },
    arms: fingersOf([
      [0, 3, 8, 0, 10, 10, 0, 2, 8, 0, 12, 10, 0],
      [0.14, 24, 18, 10, 70, 30, -20, 14, 12, 6, 45, 20, -10],
      [0.35, 86, 24, 20, 118, 50, -55, 68, 26, 14, 112, 46, -50],
      [0.58, 76, 20, 18, 112, 55, -60, 80, 22, 18, 124, 50, -55],
      [0.8, 70, 20, 16, 114, 55, -55, 64, 22, 14, 120, 50, -50],
      [1, 72, 20, 16, 112, 55, -55, 68, 22, 14, 122, 50, -50],
    ], [8, 14], [12, 20]),
  },
  cowers: {
    hips: [[0, 0.39], [0.8, 0.378], [1.35, 0.39], [1.75, 0.42], [2.1, 0.398], [2.6, 0.39]],
    left: stands(2.6, 0.2),
    right: stands(2.6, 0.13, 20),
    trunk: { names: TRUNK, rows: [
      [0, 2, 30, 24, 6, 5, 4, 24, 20, 16, 14],
      [0.16, 5, 34, 28, 2, 3, 3, 29, 28, 20, 18],
      [0.34, 1, 28, 23, -6, -4, -3, 22, 26, 17, 18],
      [0.5, 0, 26, 21, -8, -5, -4, 24, 22, 15, 16],
      [0.66, -6, 14, 10, 8, 2, 2, 20, 16, 10, 10],
      [0.76, -5, 16, 11, 10, 3, 3, 19, 18, 11, 11],
      [0.87, 6, 35, 29, 2, 6, 5, 30, 28, 22, 20],
    ], shake: { 'thoracic.flexion': 1.2, 'thoracic.twist': 1.6, 'clavicle.elevation': 2.2 } },
    head: { names: HEAD, rows: [
      [0, 24, 10, 10, 10, 4, 12],
      [0.18, 28, -6, 4, 13, -2, 8],
      [0.38, 22, -12, -8, 9, -6, 16],
      [0.52, 16, -6, -6, 6, -4, 20],
      [0.65, -20, 16, 6, -12, 10, 28],
      [0.76, -18, -18, -4, -10, -12, 30],
      [0.86, 30, 8, 12, 14, 6, 10],
    ], shake: { 'neck.flexion': 1.4, 'neck.twist': 2, 'jaw.opening': 3 } },
    arms: { ...fingersOf([
      [0, 129, 74, -31, 104, 40, 20, 148, 40, -4, 118, 40, 20],
      [0.17, 134, 76, -27, 108, 40, 20, 152, 34, -3, 124, 40, 20],
      [0.4, 131, 80, -28, 98, 40, 20, 140, 52, -18, 112, 40, 20],
      [0.65, 110, 74, -36, 116, 40, 20, 146, 24, -3, 124, 40, 20],
      [0.76, 108, 70, -34, 117, 40, 20, 150, 18, -5, 130, 40, 20],
      [0.88, 152, 58, -6, 102, 40, 20, 157, 35, 4, 117, 40, 20],
    ], [35, 45], [50, 60]), shake: { 'shoulder.flexion': 2.2, 'shoulder.abduction': 1.8, 'elbow.flexion': 2.8, 'wrist.flexion': 3.5 } },
  },
  begs: {
    hips: [[0, 0.915], [0.5, 0.89], [1, 0.92], [1.6, 0.875], [2.2, 0.915]],
    left: stands(2.2, 0.15),
    right: stands(2.2, 0.03, 12),
    trunk: { names: TRUNK, rows: [
      [0, -2, 0, -3, 12, -5, -4, 16, 20, 8, 10],
      [0.22, -4, -4, -7, 16, -7, -5, 24, 22, 10, 14],
      [0.45, 2, 8, 6, 6, -2, -2, 18, 26, 16, 16],
      [0.62, 3, 10, 9, -4, 3, 2, 26, 22, 18, 14],
      [0.82, -3, -2, -4, 6, -3, -2, 15, 17, 8, 8],
    ], shake: { 'thoracic.flexion': 1, 'thoracic.twist': 1.4, 'clavicle.elevation': 1.8 } },
    head: { names: HEAD, rows: [
      [0, 6, 30, 14, 4, 14, 20],
      [0.2, 10, 35, 18, 7, 17, 14],
      [0.42, 4, 14, 4, 0, 4, 28],
      [0.55, -4, 2, -2, -3, 0, 31],
      [0.68, 14, 36, 20, 9, 18, 12],
      [0.85, 10, 33, 16, 6, 16, 18],
    ], shake: { 'neck.twist': 2, 'neck.flexion': 1, 'jaw.opening': 3 } },
    arms: { ...fingersOf([
      [0, 70, 20, 10, 68, 60, -60, 56, 32, 6, 96, 55, -55],
      [0.22, 58, 24, 8, 92, 60, -62, 74, 26, 12, 74, 60, -62],
      [0.46, 84, 16, 14, 50, 65, -55, 62, 34, 6, 100, 50, -50],
      [0.62, 76, 18, 12, 64, 60, -65, 86, 20, 14, 52, 65, -58],
      [0.82, 60, 28, 6, 100, 55, -50, 66, 28, 10, 82, 60, -65],
    ], [4, 10], [14, 22]), shake: { 'shoulder.flexion': 1.8, 'shoulder.abduction': 1.4, 'elbow.flexion': 2.5, 'wrist.flexion': 4 } },
  },
}

/** The cycle of `fear` (`recoils`: once), the hips over the body's place and the feet from its floor up; `isMirrored`: its left is its right. It looks and leans ahead (+z). */
export const personFearOf = (skeleton: Skeleton, fear: PersonFear, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } => {
  const { hips, left, right, trunk, head, arms } = FEARS[fear]
  const seconds = SECONDS[fear]
  const isCyclic = fear !== 'recoils'
  const keys = [...keysOf('trunk', seconds, isCyclic, trunk), ...keysOf('head', seconds, isCyclic, head), ...keysOf('arms', seconds, isCyclic, arms)]
  return stepMoveOf(skeleton, { seconds, alongAt: isCyclic ? () => 0 : personRecoilAt, hips, left, right, keys, isCyclic, isOnBall: true, isLooseArmed: true }, samplesPerSecond, isMirrored)
}
