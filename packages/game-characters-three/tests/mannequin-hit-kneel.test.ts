import * as THREE from 'three'
import { expect, it } from 'vitest'

import { fellerOf } from './helpers/felled'
import { openPunchBench } from './helpers/punch-bench'

/**
 * On one knee, its hips still low and its trunk up, a body getting up is before the eyes of who hits it (the coordinator's page, 2026-12-23: the fist went for a shin at 0.2 m, through the chest): the punch goes for
 * its trunk, no hand enters it on the way there, and the shove is heard and fells it.
 */
/** A joint of the hand this deep in the body's shell is out of its skin drawn (metres). */
const IN = 0.01
/** The sides it is hit from, degrees; from the last, elder_m has somebody standing right behind it. */
const ROUND = [0, 90, 180, 270] as const

it.each((['elder_m', 'average_f'] as const).flatMap((id) => (['jab', 'uppercut', 'shove'] as const).map((blow) => [id, blow] as const)))('%s on one knee takes the %s on its trunk', async (id, blow) => {
  const bench = await openPunchBench({ perTest: true })
  const { play, room, frames, avatar } = bench
  const { node, phase, fell, beside, handIn, reset } = fellerOf(bench, id)
  const { skeleton } = play.npcOf(id)!
  const standing = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
  const onOneKnee = (): boolean => {
    const hips = node('pelvis')
    return hips.y > 0.42 * standing && hips.y < 0.7 * standing && node('thoracic').sub(hips).normalize().y > 0.85
  }
  const wrong: string[] = []
  for (const round of ROUND) {
    await fell()
    frames(900, () => phase() === 'rise')
    let held = 0
    frames(900, () => (held = onOneKnee() ? held + 1 : 0) > 25)
    expect(phase()).toBe('rise')
    beside(0.7, undefined, new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), (round * Math.PI) / 180))
    reset()
    const { contacts } = play.fight
    const { landed } = play.shoves
    const heard = room.bodySoundsPlayed.length
    const { health } = play.fightVitals(id)!.state
    expect(blow === 'shove' ? play.shove() : play.act(blow)).toBe(true)
    const hands = blow === 'shove' ? (['L', 'R'] as const) : [avatar().fight.fistOf(avatar().fight.strike!)!.hand]
    let deep = 0
    frames(150, () => {
      if (play.shoves.landed > landed || play.fight.contacts > contacts) return true
      deep = Math.max(deep, ...hands.map(handIn))
      return false
    })
    const { punch } = play.fight
    frames(6)
    const row = `from ${round}: ${blow === 'shove' ? '' : `${punch?.body} ${punch?.region}, `}${(deep * 1000).toFixed(0)} mm in, ${phase()}, heard ${room.bodySoundsPlayed.slice(heard).join(' ')}`
    if (deep > IN) wrong.push(`through: ${row}`)
    if (phase() === 'rise' || phase() === null) wrong.push(`no reaction: ${row}`)
    if (!room.bodySoundsPlayed.slice(heard).some((sound) => !sound.endsWith('_swing'))) wrong.push(`no sound: ${row}`)
    if (blow === 'shove') {
      if (play.shoves.landed !== landed + 1) wrong.push(`missed: ${row}`)
    } else if (!(play.fightVitals(id)!.state.health < health) || punch?.body !== id || /shin|thigh/.test(punch.region)) wrong.push(`missed the trunk: ${row}`)
    frames(1500, () => phase() === null)
    bench.rested(id)
  }
  expect(wrong).toEqual([])
}, 600000)
