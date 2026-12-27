import { skeleton as pure } from '@adatechnology/game-characters'
import { beforeAll, describe, expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * A kick to the trunk throws the body the way it goes (owner, 2026-12-25: the four kicks gave one pose, a bow at who kicked with the arms behind): the chest and the ribs away from the player, the belly folded with the
 * hands in front, the roundhouse to the side; and the body steps. Measured on the bodies as drawn, at rest and in a fighter's guard.
 */
let bench: Awaited<ReturnType<typeof openPunchBench>>
beforeAll(async () => {
  bench = await openPunchBench()
}, 600000)

const FRAMES = 60
/** The most a joint of the trunk turns in a frame, degrees (`mannequin-blow-reaction.test.ts`). */
const TRUNK_STEP = 16
/** The most the ball of a foot on the floor goes along it in a frame, metres; and how near the floor that is. */
const FOOT_STEP = 0.012
const ON_FLOOR = 0.008
/** A ball that goes up or down more than this in a frame is leaving the floor or coming to it, not standing on it, metres. */
const FOOT_LEAVING = 0.001
/** The most the ball of a foot goes in a frame in the air, metres: a swing of 60 cm in the 0.24 s of a step. */
const FOOT_SWING = 0.075

const shotOf = (id: string, temperament: 'untrained' | 'fighter', kind: 'front' | 'side' | 'round', region: 'chest' | 'stomach' | 'pelvis' | 'ribsL' | 'ribsR', round = 0) => {
  const { play, frames, standAt, placeOf, posedOf, bodyOf, rested } = bench
  expect(play.cast(id, temperament)).toBe(true)
  play.setKickRoll(() => 0)
  frames(900, () => play.npcOf(id)!.kick.down === null)
  rested(id)
  frames(60)
  standAt(id, 0.9, placeOf(id, region), round)
  frames(20)
  standAt(id, 0.9, placeOf(id, region), round)
  frames(1)
  const { contacts, landed } = play.fight
  expect(play.kick(kind, false)).toBe(true)
  frames(120, () => play.fight.contacts > contacts)
  const { skeleton } = play.npcOf(id)!
  const j = (name: string): number => skeleton.index.get(name)!
  const player = bench.avatar().root.position
  const from = { ...bodyOf(id) }
  const l = Math.hypot(from.x - player.x, from.z - player.z)
  const away = [(from.x - player.x) / l, (from.z - player.z) / l] as const
  /** A joint in the world: how far it is along the way from the player and across it (positive to the body's left), and its height. */
  const read = () => {
    const posed = posedOf(id)
    const { x, z, yaw } = bodyOf(id)
    const world = (name: string): readonly [number, number, number] => {
      const p = posed.position.subarray(j(name) * 3, j(name) * 3 + 3)
      const wx = x + p[0]! * Math.cos(yaw) + p[2]! * Math.sin(yaw) - from.x
      const wz = z - p[0]! * Math.sin(yaw) + p[2]! * Math.cos(yaw) - from.z
      return [wx * away[0] + wz * away[1], wz * away[0] - wx * away[1], p[1]!]
    }
    return { posed, world }
  }
  const turned = (a: pure.PosedSkeleton, b: pure.PosedSkeleton, joint: number): number => {
    let dot = 0
    for (let c = 0; c < 4; c++) dot += a.orientation[joint * 4 + c]! * b.orientation[joint * 4 + c]!
    return (2 * Math.acos(Math.min(1, Math.abs(dot))) * 180) / Math.PI
  }
  const start = read()
  let last = start
  const shot = { landed: play.fight.landed > landed, region: play.fight.kick?.region, lean: 0, across: 0, bow: 0, hands: Infinity, begins: Infinity, step: 0, slid: 0, slidAt: 0, went: 0, worst: '', foot: 0, stepped: 0 }
  const leanOf = (at: ReturnType<typeof read>, axis: 0 | 1): number => at.world('neck')[axis] - at.world('pelvis')[axis]
  for (let i = 1; i <= FRAMES; i++) {
    frames(1)
    const now = read()
    if (i <= 18) {
      shot.lean = Math.max(shot.lean, leanOf(now, 0) - leanOf(start, 0))
      shot.bow = Math.max(shot.bow, leanOf(start, 0) - leanOf(now, 0))
      if (Math.abs(leanOf(now, 1) - leanOf(start, 1)) > Math.abs(shot.across)) shot.across = leanOf(now, 1) - leanOf(start, 1)
    }
    // the hands against the middle of the trunk, toward the player
    if (i >= 10 && i <= 20) shot.hands = Math.min(shot.hands, ...['wristL', 'wristR'].map((name) => now.world('lumbar')[0] - now.world(name)[0]))
    if (shot.begins === Infinity && turned(start.posed, now.posed, j('thoracic')) > 2) shot.begins = i
    shot.step = Math.max(shot.step, ...['lumbar', 'thoracic', 'neck', 'head'].map((name) => turned(last.posed, now.posed, j(name))))
    // (a pivot after the reaction moves the feet by its own clip)
    const { turning } = play.npcOf(id)!
    for (const name of ['toesL', 'toesR']) {
      const sole = skeleton.reference[j(name) * 3 + 1]!
      const [a, b] = [last.world(name), now.world(name)]
      if (!turning) shot.foot = Math.max(shot.foot, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))
      if (a[2] - sole > ON_FLOOR || b[2] - sole > ON_FLOOR) continue
      const slid = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (!turning && Math.abs(b[2] - a[2]) <= FOOT_LEAVING) shot.stepped = Math.max(shot.stepped, slid)
      if (slid > shot.slid) [shot.slid, shot.slidAt] = [slid, i]
    }
    last = now
  }
  shot.went = last.world('pelvis')[0]
  return shot
}

const CASES = (['front:chest', 'side:chest', 'front:stomach', 'side:stomach', 'round:chest'] as const).flatMap((kick) => (['average_f', 'elder_m'] as const).map((id) => [id, 'untrained', ...(kick.split(':') as ['front' | 'side' | 'round', 'chest' | 'stomach'])] as const))

describe('a kick to the trunk throws the body the way it goes', () => {
  it.each([...CASES, ['average_f', 'fighter', 'front', 'chest'], ['elder_m', 'fighter', 'front', 'stomach'], ['average_f', 'fighter', 'round', 'chest']] as const)('%s, %s: %s on the %s', (id, temperament, kind, region) => {
    const shot = shotOf(id, temperament, kind, region)
    const cm = (m: number): string => (m * 100).toFixed(1)
    console.log(`${id} ${temperament} ${kind} ${region} -> ${shot.region}: shoulders away ${cm(shot.lean)}, at the player ${cm(shot.bow)}, across ${cm(shot.across)}, hands ahead ${cm(shot.hands)} cm; from frame ${shot.begins}; a frame: ${shot.step.toFixed(1)} deg, foot ${cm(shot.slid)} cm @${shot.slidAt}; went ${cm(shot.went)} cm`)
    const least = temperament === 'fighter' ? 0.6 : 1
    expect(shot.landed).toBe(true)
    expect(shot.begins).toBeLessThanOrEqual(2)
    if (kind === 'round') {
      expect(Math.abs(shot.across), 'to the side').toBeGreaterThan(0.12 * least)
      expect(shot.bow).toBeLessThan(0.04)
    } else if (region !== 'stomach') {
      expect(shot.lean, 'the shoulders away from the player').toBeGreaterThan(0.12 * least)
      expect(shot.bow).toBeLessThan(0.03)
    } else expect(shot.bow, 'folded').toBeGreaterThan(0.15 * least)
    if (kind !== 'round') expect(shot.hands, 'the hands in front of the trunk').toBeGreaterThan(0.05)
    expect(shot.went, 'it steps back').toBeGreaterThan(kind === 'round' ? 0.08 : 0.15)
    expect(shot.step).toBeLessThan(TRUNK_STEP)
    expect(shot.slid).toBeLessThan(FOOT_STEP)
  }, 600000)

  // mirar no peito às vezes pega na costela; 45 graus é o alvo virado para quem chuta
  it.each([
    ['average_f', 'front', 'ribsL', 0], ['average_f', 'side', 'ribsR', 0], ['average_f', 'front', 'ribsL', 45],
    ['elder_m', 'front', 'ribsL', 0], ['elder_m', 'side', 'ribsR', 0], ['elder_m', 'front', 'ribsL', 45],
  ] as const)('%s: %s on the %s, turned %s degrees, is thrown as by the chest', (id, kind, region, round) => {
    const shot = shotOf(id, 'untrained', kind, region, round)
    const cm = (m: number): string => (m * 100).toFixed(1)
    console.log(`R ${id} ${kind} ${region} ${round} -> ${shot.region}: away ${cm(shot.lean)} bow ${cm(shot.bow)} across ${cm(shot.across)} hands ${cm(shot.hands)} step ${shot.step.toFixed(1)} slid ${cm(shot.slid)} went ${cm(shot.went)}`)
    expect(shot.landed).toBe(true)
    expect(shot.region).toBe(region)
    expect(shot.lean, 'the shoulders away from the player').toBeGreaterThan(0.12)
    expect(shot.bow).toBeLessThan(0.03)
    // virado, o eixo de quem chuta corta o tronco de lado e a medida das mãos não diz nada (no peito também varia em torno de zero)
    if (round === 0) expect(shot.hands, 'the hands in front of the trunk').toBeGreaterThan(0.05)
    expect(shot.went, 'it steps back').toBeGreaterThan(0.15)
    expect(shot.step).toBeLessThan(TRUNK_STEP)
  }, 600000)

  // virado, o chute o pega girando para o jogador ou na base de luta em que o giro o deixou: um pé saltava até 35 cm num quadro
  it.each([
    ['elder_m', 'side', 'chest', 90], ['elder_m', 'front', 'ribsL', 135], ['elder_m', 'front', 'stomach', 180], ['elder_m', 'front', 'stomach', -45], ['elder_m', 'side', 'pelvis', 90],
    ['average_f', 'front', 'ribsL', 45], ['average_f', 'side', 'chest', 180], ['average_f', 'front', 'stomach', 90], ['average_f', 'side', 'ribsR', -45],
  ] as const)('%s: %s on the %s, turned %s degrees, steps from where its feet are', (id, kind, region, round) => {
    const shot = shotOf(id, 'untrained', kind, region, round)
    const cm = (m: number): string => (m * 100).toFixed(1)
    console.log(`T ${id} ${kind} ${region} ${round} -> ${shot.region}: away ${cm(shot.lean)} bow ${cm(shot.bow)} hands ${cm(shot.hands)}; from frame ${shot.begins}; a frame: ${shot.step.toFixed(1)} deg, foot ${cm(shot.foot)}, on the floor ${cm(shot.stepped)} cm; went ${cm(shot.went)}`)
    expect(shot.landed).toBe(true)
    expect(shot.begins, 'it reacts at once').toBeLessThanOrEqual(3)
    expect(Math.max(shot.lean, shot.bow), 'thrown or folded').toBeGreaterThan(0.12)
    expect(shot.went, 'it steps back').toBeGreaterThan(0.15)
    expect(shot.step).toBeLessThan(TRUNK_STEP)
    expect(shot.foot, 'no foot jumps').toBeLessThan(FOOT_SWING)
    expect(shot.stepped).toBeLessThan(FOOT_STEP)
  }, 600000)
})
