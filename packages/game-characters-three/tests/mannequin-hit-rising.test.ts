import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * Hitting a body that gets up (owner, 2026-12-23: "quando a pessoa está subindo ele não tem interação com golpes"): swept down, it is struck at the start, in the middle and at the end of its rise. Every blow lands
 * on the body as it is drawn, takes its damage and shows: still low it goes back down from the pose it has and gets up again; nearly standing it answers as a body on its feet. No joint jumps more in a frame than in
 * the same fall taken standing.
 */
const ON_SKIN = 0.02
/** The room's own limit for a foot on the point it goes at (`KICK_TOLERANCE`, `mannequin-kicks`). */
const FOOT_ON = 0.06
/** The joint of the foot nearest to the skin drawn (its ankle or the root of its toes), at the contact: of a kick aimed at a body still low (0 to 3 cm measured). One on its feet by then takes the
 * kick as any body standing does, by the reach alone and the foot on its clip (the sweep 14 to 16 cm from the skin, the front kick 8 to 35 cm by how near it is thrown). */
const FOOT_DRAWN = 0.06
const AWAY = 0.7
const EYE = 1.6
/** The share of the rise at which the blow is thrown. */
const MOMENTS = { start: 0.04, middle: 0.45, end: 0.8 } as const
const BLOWS = { jab: 'shove', uppercut: 'shove', front: 'shove', sweep: 'sweep', shove: 'shove' } as const
type Blow = keyof typeof BLOWS
const FINGERS = /^(index|middle|ring|little|thumb|eye|jaw|toes)/

const open = async (id: string) => {
  let up = ''
  let down: pure.FallPlan | null = null
  const { fallOf } = pure
  vi.spyOn(pure, 'fallOf').mockImplementation((...args) => {
    const plan = fallOf(...args)
    if (plan) [up, down] = [plan.up, plan]
    return plan
  })
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, rested, bodyOf, standAt } = bench
  expect(play.cast(id, 'untrained')).toBe(true)
  rested(id)
  const { skeleton } = play.npcOf(id)!
  const names = skeleton.defs.map((def) => def.id).filter((name) => !FINGERS.test(name))
  const root = room.scene.getObjectByName(`play-${id}`)!
  const nodes = names.map((name) => root.getObjectByName(name)!)
  const node = (name: string): THREE.Vector3 => root.getObjectByName(name)!.getWorldPosition(new THREE.Vector3())
  // each joint against the one it hangs from (the pelvis against the world)
  const parents = names.map((name) => names.indexOf(skeleton.defs[skeleton.parent[skeleton.index.get(name)!]!]?.id ?? ''))
  const snap = () => {
    const world = nodes.map((n) => n.getWorldQuaternion(new THREE.Quaternion()))
    return { turns: world.map((q, i) => (parents[i]! < 0 ? q : world[parents[i]!]!.clone().invert().multiply(q))), hips: node('pelvis') }
  }
  type Snap = ReturnType<typeof snap>
  const DEG = 180 / Math.PI
  const between = (a: Snap, b: Snap) => {
    const turns = a.turns.map((q, i) => q.angleTo(b.turns[i]!) * DEG)
    const most = Math.max(...turns)
    return { most, joint: names[turns.indexOf(most)]!, moved: turns.filter((turn) => turn > 5).length, hips: a.hips.distanceTo(b.hips) }
  }
  /** Runs `count` frames; the largest turn of a joint and the longest way of the hips in one of them. */
  const watch = (count: number, until?: () => boolean, each?: () => void) => {
    let last = snap()
    const worst = { most: 0, joint: '', hips: 0 }
    for (let i = 0; i < count; i++) {
      frames(1)
      const now = snap()
      const step = between(last, now)
      if (step.most > worst.most) Object.assign(worst, { most: step.most, joint: step.joint })
      worst.hips = Math.max(worst.hips, step.hips)
      last = now
      each?.()
      if (until?.()) break
    }
    return worst
  }
  const phase = () => play.npcOf(id)!.kick.down
  const toStanding = (): void => {
    frames(1500, () => phase() === null)
    rested(id)
    frames(30)
  }
  /** `blow` thrown, by its own key. */
  const throwIt = (blow: Blow): boolean => (blow === 'shove' ? play.shove() : blow === 'front' || blow === 'sweep' ? play.kick(blow) : play.act(blow) as boolean)
  /** What `blow` moves in a frame of a body that stands: what the same reaction may do to one nearly up. */
  const struckStanding = (blow: Blow) => {
    standAt(id, blow === 'front' ? 0.9 : AWAY, bench.placeOf(id, 'chest'))
    frames(2)
    play.setKickRoll(() => 0.99)
    expect(throwIt(blow)).toBe(true)
    const most = watch(100)
    toStanding()
    return most
  }
  /** Twice: it steps back with one leg, then with the other. */
  const onItsFeet = (blow: Blow) => {
    const [a, b] = [struckStanding(blow), struckStanding(blow)] as const
    return { ...(a.most > b.most ? a : b), hips: Math.max(a.hips, b.hips) }
  }
  const facing = (): void => {
    const { x, z } = bodyOf(id)
    standAt(id, 0.8, [x, 0.3, z])
    frames(2)
  }
  /** Felled from its feet by `cause`: what its joints do in a frame of it, to the floor and settled. */
  const felled = async (cause: 'sweep' | 'shove') => {
    for (let i = 0; i < 60; i++) {
      facing()
      if (play.npcOf(id)!.kick.fallReady) break
      play.shove({ impulse: 1 })
      frames(60)
      await play.ready()
    }
    play.setKickRoll(() => 0.99)
    let entered = { most: 0, joint: '', hips: 0 }
    for (let i = 0; i < 20 && phase() === null; i++) {
      await play.ready()
      facing()
      expect(cause === 'sweep' ? play.kick('sweep') : play.shove({ impulse: 400 })).toBe(true)
      // from the throw on: the frame that takes it off its feet is of the fall
      entered = watch(90, () => phase() !== null)
    }
    expect(phase()).toBe('fall')
    const fall = watch(60)
    return { ...(entered.most > fall.most ? entered : fall), hips: Math.max(entered.hips, fall.hips) }
  }
  /** The last fall as a body on its feet takes it (its motion alone, to the lie): what its joints and hips do in a frame. */
  const sameStanding = () => {
    const animation = pure.ground.groundAnimationsOf(skeleton).find((clip) => clip.id === down!.down)!
    const pose = pure.createPose(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    const at = names.map((name) => skeleton.index.get(name)!)
    const hips = at[names.indexOf('pelvis')]! * 3
    const worst = { most: 0, joint: '', hips: 0 }
    // its share of chance as `fall-pops.test.ts` takes it
    const motions = [0.1, 0.5, 0.9].map((seed) => pure.fallMotionOf(skeleton, down!, undefined, true, seed))
    for (const motion of motions) for (let t = 0, last: Snap | null = null; t < motion.settle; t += 1 / 60) {
      const clip = motion.sample(t, pose)
      pure.poseSkeleton(skeleton, pose, posed, false)
      pure.ground.placeGroundFrame(pure.ground.groundOf(skeleton).volume, animation, clip, posed)
      const world = at.map((j) => new THREE.Quaternion(...posed.orientation.subarray(j * 4, j * 4 + 4)))
      const now = { turns: world.map((q, i) => (parents[i]! < 0 ? q : world[parents[i]!]!.clone().invert().multiply(q))), hips: new THREE.Vector3(...posed.position.subarray(hips, hips + 3)) }
      const step = last ? between(last, now) : null
      if (step && step.most > worst.most) Object.assign(worst, { most: step.most, joint: `${step.joint} of ${down!.down}` })
      worst.hips = Math.max(worst.hips, step?.hips ?? 0)
      last = now
    }
    return worst
  }
  const duration = (): number => pure.ground.groundAnimationsOf(skeleton).find((clip) => clip.id === up)!.duration
  return { ...bench, skeleton, node, snap, between, watch, phase, toStanding, felled, throwIt, onItsFeet, sameStanding, duration, upOf: () => up }
}

it.each((['elder_m', 'average_f'] as const).flatMap((id) => (Object.keys(BLOWS) as Blow[]).map((blow) => [id, blow] as const)))('%s getting up takes the %s: it lands, hurts and shows', async (id, blow) => {
  const body = await open(id)
  const { play, room, frames, avatar, skeleton, node, snap, between, watch, phase, toStanding, felled, throwIt, onItsFeet, sameStanding, duration, upOf, fistGap, drawnGap } = body
  const falls = { shove: await felled('shove'), sweep: { most: 0, joint: '', hips: 0 } }
  toStanding()
  const upright = onItsFeet(blow)
  const standing = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
  const wrong: string[] = []
  for (const [moment, share] of Object.entries(MOMENTS)) {
    falls.sweep = await felled('sweep')
    frames(900, () => phase() === 'rise')
    expect(phase()).toBe('rise')
    const seconds = duration()
    frames(Math.round(seconds * share * 60))
    play.fightVitals(id)!.reset()
    play.fightVitals('player')!.reset()
    const fresh = play.fightVitals(id)!.state.health
    // beside it, on the side the player is on, looking at its chest
    const at = node('thoracic')
    const [px, , pz] = room.playerPosition
    const from = new THREE.Vector3(px - at.x, 0, pz - at.z).setLength(AWAY).add(at)
    room.look([from.x, EYE, from.z], [at.x, at.y, at.z])
    frames(1)
    const pressed = node('pelvis').y / standing
    const contacts = play.fight.contacts
    const landed = play.shoves.landed
    const thrown = throwIt(blow)
    const strike = avatar().fight.strike
    let before = snap()
    const chest = node('thoracic')
    let short = 0
    const met = () => (blow === 'shove' ? play.shoves.landed > landed : play.fight.contacts > contacts)
    const way = watch(120, met, () => {
      if (met()) return
      before = snap()
      chest.copy(node('thoracic'))
      if (strike && avatar().fight.fistOf(strike)) short = fistGap(avatar().fight.fistOf(strike)!.hand)
    })
    const low = node('pelvis').y / standing
    const fist = strike ? avatar().fight.fistOf(strike) : null
    // a kick at a body on its feet goes as its clip, by the reach alone (`mannequin-kicks`): only one at a body still low is aimed
    const aimed = avatar().aimed?.id === strike ? avatar().aimed!.shortBy : 0
    const gap = blow === 'shove' ? 0 : fist ? fistGap(fist.hand) : aimed
    const foot = fist ? null : avatar().fight.footOf(strike!)
    const drawn = foot ? Math.min(...['ankle', 'toes'].map((name) => drawnGap(avatar().mannequin.nodes.get(`${name}${foot.leg}`)!.getWorldPosition(new THREE.Vector3()).toArray()))) : 0
    const first = between(before, snap())
    const moved = chest.distanceTo(node('thoracic'))
    const { groundPunch, groundKicks, punch } = play.fight
    const region = blow === 'shove' ? 'trunk' : low < pure.FALL_AGAIN.stands ? (groundPunch?.region ?? groundKicks.last?.region) : (play.npcOf(id)!.kick.kicked ?? punch?.region)
    const after = watch(10)
    const shown = between(before, snap())
    const answer = phase() ?? (play.shovedOf(id) ? 'stumble' : play.npcOf(id)!.kick.kicked ? 'kicked' : play.fight.reacting.length || play.npcOf(id)!.hurt ? 'hurt' : 'none')
    const rest = watch(60)
    const lost = fresh - play.fightVitals(id)!.state.health
    const hit = blow === 'shove' ? play.shoves.landed > landed : lost > 0
    // the same fall taken standing, in the room and by the clip this body went down by
    const felt = falls[BLOWS[blow]]
    const own = phase() === null ? felt : sameStanding()
    const fall = { ...(own.most > felt.most ? own : felt), hips: Math.max(own.hips, felt.hips) }
    const limit = low < pure.FALL_AGAIN.stands ? fall : { most: Math.max(fall.most, upright.most), joint: `${fall.joint}/${upright.joint}`, hips: Math.max(fall.hips, upright.hips) }
    const most = [first, after, rest].reduce((a, b) => (b.most > a.most ? b : a))
    const hips = Math.max(first.hips, after.hips, rest.hips)
    const row = `${id} ${blow} ${moment} (${upOf()} ${seconds.toFixed(1)} s): thrown ${thrown} ${strike}, hips ${(pressed * 100).toFixed(0)}% then ${(low * 100).toFixed(0)}%, ${hit ? 'hit' : 'MISSED'} ${region}, off ${(gap * 100).toFixed(1)} cm (a frame before ${(short * 100).toFixed(1)}, its own ${((avatar().aimed?.shortBy ?? 0) * 100).toFixed(1)}, the chest moved ${(moved * 100).toFixed(1)}; joint of the foot ${(drawn * 100).toFixed(0)} cm from the skin), health -${lost.toFixed(1)}, answer ${answer}, ${first.most > after.most ? 'contact' : after.most > rest.most ? 'after' : 'rest'}; contact ${first.most.toFixed(1)} deg ${first.joint}, ${shown.moved} joints in 10 frames, most ${most.most.toFixed(1)} ${most.joint} / ${limit.most.toFixed(1)} ${limit.joint}, hips ${(hips * 100).toFixed(1)} / ${(limit.hips * 100).toFixed(1)} cm (way ${way.most.toFixed(1)})`
    if (!thrown || !hit) wrong.push(`missed: ${row}`)
    if (gap > (fist ? ON_SKIN : FOOT_ON)) wrong.push(`off: ${row}`)
    // where the foot is drawn, whatever the blow's own measure says of it
    if (foot && low < pure.FALL_AGAIN.stands && drawn > FOOT_DRAWN) wrong.push(`foot off: ${row}`)
    if (blow !== 'shove' && !(lost > 0)) wrong.push(`no damage: ${row}`)
    if (answer === 'rise' || answer === 'none' || !(first.most > 0.5) || shown.moved < 4) wrong.push(`no reaction: ${row}`)
    if (most.most > limit.most + 1e-6 || hips > limit.hips + 1e-6) wrong.push(`jump: ${row}`)
    toStanding()
    expect(phase()).toBeNull()
  }
  expect(wrong).toEqual([])
}, 600000)

it.each([60, 30])('struck as it gets up, and again as it gets up from that, it goes back down both times without a jump (%i fps)', async (fps) => {
  const { play, room, node, snap, between, phase, felled, toStanding, duration, throwIt, sameStanding } = await open('elder_m')
  const felt = await felled('shove')
  toStanding()
  await felled('sweep')
  const run = (seconds: number, until?: () => boolean, each?: () => void): void => {
    for (let i = 0; i < seconds * fps; i++) {
      room.update(1 / fps)
      each?.()
      if (until?.()) return
    }
  }
  for (const turn of ['first', 'second']) {
    run(15, () => phase() === 'rise')
    expect(phase(), turn).toBe('rise')
    run(duration() * MOMENTS.middle)
    play.fightVitals('elder_m')!.reset()
    play.fightVitals('player')!.reset()
    const { health } = play.fightVitals('elder_m')!.state
    const at = node('thoracic')
    const [px, , pz] = room.playerPosition
    const from = new THREE.Vector3(px - at.x, 0, pz - at.z).setLength(AWAY).add(at)
    room.look([from.x, EYE, from.z], [at.x, at.y, at.z])
    run(1 / fps)
    expect(throwIt('jab')).toBe(true)
    let last = snap()
    let most = { most: 0, joint: '', hips: 0 }
    const each = (): void => {
      const now = snap()
      const step = between(last, now)
      most = { ...(step.most > most.most ? step : most), hips: Math.max(most.hips, step.hips) }
      last = now
    }
    run(2, () => phase() !== 'rise', each)
    expect(phase(), turn).toBe('fall')
    const phases = new Set<string | null>()
    run(1, undefined, () => (each(), phases.add(phase())))
    expect([...phases], turn).toContain('lie')
    expect(play.fightVitals('elder_m')!.state.health, turn).toBeLessThan(health)
    // the same fall taken standing, as above; a frame of 1/30 s is two of the ones it is measured in
    const own = sameStanding()
    const limit = { most: Math.max(own.most, felt.most), hips: Math.max(own.hips, felt.hips) }
    expect(most.most, `${turn}: ${most.joint}`).toBeLessThanOrEqual((limit.most * 60) / fps + 1e-6)
    expect(most.hips, turn).toBeLessThanOrEqual((limit.hips * 60) / fps + 1e-6)
  }
  run(30, () => phase() === null)
  expect(phase()).toBeNull()
}, 600000)

it('knocked out in the middle of getting up, it goes back down and stays there, then wakes and gets up', async () => {
  const { play, room, frames, node, phase, felled, duration, throwIt } = await open('elder_m')
  await felled('sweep')
  frames(900, () => phase() === 'rise')
  frames(Math.round(duration() * MOMENTS.middle * 60))
  play.fightVitals('player')!.reset()
  const vitals = play.fightVitals('elder_m')!
  vitals.state.health = 1
  const at = node('thoracic')
  const [px, , pz] = room.playerPosition
  const from = new THREE.Vector3(px - at.x, 0, pz - at.z).setLength(AWAY).add(at)
  room.look([from.x, EYE, from.z], [at.x, at.y, at.z])
  frames(1)
  expect(throwIt('jab')).toBe(true)
  frames(120, () => phase() !== 'rise')
  expect(phase()).toBe('fall')
  expect(vitals.state.knockedOut).toBe(true)
  let least = Infinity
  frames(60)
  for (let i = 0; i < 60; i++) {
    frames(1)
    least = Math.min(least, phase() === 'lie' ? 1 : 0)
  }
  expect(least).toBe(1)
  frames(3600, () => phase() !== 'lie')
  expect(phase()).toBe('rise')
  frames(1500, () => phase() === null)
  expect(phase()).toBeNull()
  expect(vitals.state.knockedOut).toBe(false)
  expect(vitals.state.health).toBeGreaterThan(0)
}, 600000)
