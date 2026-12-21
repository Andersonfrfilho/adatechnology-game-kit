import { skeleton as pure } from '@adatechnology/game-characters'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { mannequinMeasuresOf } from '../src/testing'
import { sweptOver } from './helpers/full-sweep'
import { GRID_ROW } from './helpers/mannequin-row'

/**
 * Every interaction between bodies over the grid of bodies (owner, 2026-12-15: the interaction tests are among the most important; every pair of the grid, height x weight x
 * age, both roles; no hand inside the partner, no foot off the floor, no contact that misses). ONE generic entry point per interaction, `checkInteraction` of game-characters (run here pair by pair through `checkPair`, its step for one pair):
 * a new interaction is checked here by declaring itself in `BODY_INTERACTIONS`, with no new test code.
 *
 * The bodies: CI runs the representative set of the grid (`representativeBodies`: the body at each end of stature, mass, age and volume, and the one nearest the middle
 * stature, picked by that rule, never by hand), every ordered pair of it (each body in each role against each body, itself included). The whole grid, every pair, runs in the
 * room with the "test the whole grid" button of the mannequin area (`checkGrid`).
 *
 * What may fail: nothing, but for the debt written below (the failures this PR could not remove yet, by interaction): the count can only go down. Every failure is written to
 * `interactions-grid.log` beside this test (interaction, pair, check, frame, body, joint, value and limit).
 *
 * Mode: a push (CI) plays each interaction on ONE pair, the adult of the middle (average_m) with itself; the daily run (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`) plays every ordered
 * pair of the representative set. The debt below is the set's, so a sample can only be under it; the assertions are the same (tests/helpers/full-sweep.ts).
 */
const BODIES = pure.interaction.representativeBodies(GRID_ROW.map((body) => ({ id: body.id, skeleton: pure.buildSkeleton(mannequinMeasuresOf(body)) })))
/**
 * Failing (pair, check, body, joint) rows each interaction still has on the representative set, measured 2026-12-15 (handshake 16 and embrace 482 when the debt was first
 * written). The log keeps the worst frame of each row, the first one at a tie, so a miss that lasts a whole hold shows at its first frame. By class:
 * - handshake (3): the adult's palm up to 1.1 mm past the 2 cm tolerance at the bottom of a pump with a child.
 * - embrace, palm off the back (36, both roles, up to 11 cm): the same miss over the whole hold. Measured on gynoid_m x gynoid_m: the hand's own points are clear of the partner
 *   and the shoulder is 0.45 to 0.51 m from the target with the elbow bent 54 to 69 degrees (reach is not the limit); the elbow and forearm sit at the avoidance limit against
 *   the partner's flank and arms, so the arm does not wrap as far round as the declared spot. Not removed yet: where the arm lies round a partner is the cause to fix next.
 * - embrace, elbow or forearm into the partner (17, up to 4.8 cm): 13 as the arm comes round the partner's side (0.5 to 0.63 s), 4 as it lets go.
 * - embrace, trunk surface into trunk (28, 1.3 to 2.9 cm: 17 during the hold, 7 as they let go, 4 in the reach): the two chests pressed together; soft tissue gives there, but it is not modelled, so it
 *   stays a failure (no wider tolerance).
 * - embrace, fingers into the partner (62, up to 3.9 cm, 57 as the hands come off the back, 5 during the reach). The release brings the arms down by the sides
 *   (owner, 2026-12-15: they flung open), which took the debt from 126 to 143: the hands now leave past the partner's shoulder downwards, not out to the sides.
 * Lower it when a fix removes some; never raise it.
 *
 * 2026-12-15 (braço no tronco, the `self` check: an arm never deeper into its own trunk than it rests): measured on origin/main before the fix handshake 2 and embrace 184 (the embrace
 * number above was already out of date); after it handshake 2, embrace 82, no `self` row. The wave (10 rows on origin/main after the glenohumeral centre, #894: the child's palm 2.8 cm off its target at 1.92 s and
 * 2.38 s) was the aim offsets in absolute metres, past a child's arm: they are now fractions of the body's own arm, and the wave has no debt.
 *
 * 2026-12-15 (duelo): the wave's hand rises above the shoulder joint the skeleton has (the glenohumeral centre), not the acromion's measured height; with main's fractions of
 * the arm (#916) the wave stays at no debt.
 * The duels (`DUEL_INTERACTIONS`: each attack answered by each defence, at the default skill), measured on their first run (the hook's after main's loaded-fist fix): the rows, by kind, over all of them
 * (606 penetration, 370 self, 139 contact, 129 miss, 93 balance, 70 foot, 17 guard, 16 motion):
 * - self (370, 2 to 3 cm, 305 of them the defender): the fight guard's tucked elbows lie deeper in the trunk than the resting arm, in the guard idle itself (the clip, before any
 *   strike), and the gloves brought down in front of the chest; the clip's arms are not solved against their own trunk.
 * - penetration: the fingers of a fist or a palm into the partner around the contact (the fist's hold point keeps the knuckles out, the fingers' curl of the clip is not
 *   fitted), and a defender's glove into the attacker's arm as it passes (the guard does not move out of the arm's way).
 * - contact and miss: the hold misses its point by 2 to 7 cm where the arm (the wrist kept as the gesture holds it) cannot turn the fist as far as the surface asks; a dodge
 *   goes only as far as its joints' ranges (`dodgeReachOf`), so the duck under a hook of a taller attacker stays in the fist's way, and an untrained body moves at its reaction
 *   (no anticipation), still on the line as the fist comes.
 * - balance and foot: the stagger's steps and the deep duck past what the leg solve holds.
 * 2026-12-16, after main's tapered arm capsule (#907): six duels rose (the fingers of the attacker's fist into the defender's arm around the contact, the guard's elbows
 * in its own trunk). Fixed in the staging, for every strike against any body: a two-handed strike keeps its whole hands out of the partner (the shove's fingers were not
 * avoided); a landed fist stands off the part it lands on for every turn it may land at (the solve turns it only part of the way); and in a fight every arm outside its
 * contacts keeps out of the other body and of its own trunk (the wind-up passed through the partner's guard and the guard's elbows lay in the ribs, both unsolved). All lowered.
 * Lower each when a fix removes some; never raise it.
 */
const DEBT: Readonly<Record<string, number>> = {
  wave: 0,
  handshake: 2,
  embrace: 82,
  conversation: 0,
  'duel.jab.receive': 52,
  'duel.jab.block': 26,
  'duel.jab.dodge': 38,
  'duel.punch_right.receive': 46,
  'duel.punch_right.block': 7,
  'duel.punch_right.dodge': 14,
  'duel.hook.receive': 87,
  'duel.hook.block': 58,
  'duel.hook.dodge': 237,
  'duel.uppercut.receive': 76,
  'duel.uppercut.block': 13,
  'duel.uppercut.dodge': 5,
  'duel.shove_two_hands.receive': 141,
  'duel.shove_two_hands.block': 45,
  'duel.shove_two_hands.dodge': 24,
}

describe('interactions between bodies over the grid of bodies', () => {
  it('picks the representative set by the extremes of stature, mass, age and volume', () => {
    const ids = BODIES.map((body) => body.id)
    const by = (value: (body: (typeof BODIES)[number]) => number) => [...GRID_ROW.map((body) => ({ id: body.id, skeleton: pure.buildSkeleton(mannequinMeasuresOf(body)) }))].sort((a, b) => value(a) - value(b))
    for (const value of [(b: (typeof BODIES)[number]) => b.skeleton.measures.stature, (b: (typeof BODIES)[number]) => b.skeleton.measures.mass, (b: (typeof BODIES)[number]) => b.skeleton.measures.age]) {
      const sorted = by(value)
      expect(ids).toContain(sorted[0]!.id)
      expect(ids).toContain(sorted[sorted.length - 1]!.id)
    }
    expect(ids).toContain('child')
  })

  /**
   * One test per ordered pair (a run of a whole interaction holds the worker for a minute and more on CI, past the 60 s vitest gives its own RPC: "Timeout calling onTaskUpdate"),
   * through `checkPair`, the step `checkInteraction` takes for each pair; then one test per interaction holds the sum of its pairs to its debt, so the debt stays per interaction.
   */
  const ALL_PAIRS = BODIES.flatMap((a) => BODIES.map((b) => [`${a.id} x ${b.id}`, a, b] as const))
  const MIDDLE = GRID_ROW.filter((body) => body.id === 'average_m').map((body) => ({ id: body.id, skeleton: pure.buildSkeleton(mannequinMeasuresOf(body)) }))[0]!
  const PAIRS = sweptOver(ALL_PAIRS, [[`${MIDDLE.id} x ${MIDDLE.id}`, MIDDLE, MIDDLE] as const])
  const lines: string[] = []
  describe.each([...pure.interaction.BODY_INTERACTIONS, ...pure.interaction.DUEL_INTERACTIONS].map((entry) => [entry.id, entry] as const))('"%s"', (id, entry) => {
    const failures: pure.interaction.InteractionFailure[] = []
    let pairs = 0
    let frames = 0
    it.each(PAIRS)('%s: every frame', (_pair, a, b) => {
      const read = pure.interaction.checkPair(entry, a, b, failures)
      expect(read, 'the pair is refused').not.toBeNull()
      pairs++
      frames += read!
    })

    it('every pair of the representative set: no more failures than the debt', () => {
      expect(pairs).toBe(PAIRS.length)
      lines.push(`${id}: ${pairs} pairs, ${frames} frames, ${failures.length} failures`, ...failures.map(pure.interaction.failureLine))
      writeFileSync(join(__dirname, 'interactions-grid.log'), `${lines.join('\n')}\n`)
      expect(failures.length, failures.slice(0, 12).map(pure.interaction.failureLine).join('\n')).toBeLessThanOrEqual(DEBT[id] ?? 0)
    })
  })
})
