import { skeleton as pure } from '@adatechnology/game-characters'
import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * An uppercut from right against the body (the page, 2026-12-23): the other hand, on its way back to the guard and held up by who stands there, went round them through the player's own chest, up to
 * 8 cm in it. Both hands of the drawn skeleton, with the flesh of the fingers, against the player's own trunk and head, from the contact to the guard.
 */
/** How deep a hand may be in its own body, metres: it rests on it. */
const TOUCH = 0.01
const FRAMES = 75
const HAND = ['wrist', 'middleMCP', 'thumbMCP', 'thumbIP', 'indexPIP', 'middlePIP', 'littlePIP', 'indexDIP', 'littleDIP'] as const

it('an uppercut at 0.5 m: no hand goes into the player\'s own trunk, from the contact to the guard', async () => {
  const { room, play, frames, avatar, bodyOf, rested } = await openPunchBench({ perTest: true })
  const wrong: string[] = []
  // the height looked at (metres), and how far to the side of the middle
  for (const [view, id, height, side] of [['first', 'average_f', 1.05, 0], ['third', 'average_f', 0.9, 0.1], ['third', 'average_f', 1, 0], ['first', 'elder_m', 1.1, 0]] as const) {
    room.setCameraMode(view)
    play.cast(id, 'untrained', 'block')
    rested(id)
    const stand = (): void => {
      const { x, z, yaw } = bodyOf(id)
      const c = Math.cos(yaw), s = Math.sin(yaw)
      room.look([x + s * 0.5, avatar().eye().y, z + c * 0.5], [x + c * side, height, z - s * side])
    }
    stand()
    frames(20)
    stand()
    frames(12)
    const { contacts } = play.fight
    expect(play.act('uppercut')).toBe(true)
    let deepest = 0
    let when = 'never'
    for (let frame = 1; frame <= FRAMES; frame++) {
      frames(1)
      if (play.fight.contacts === contacts) continue
      const { skeleton, drawn } = avatar()
      const shell = pure.interaction.bodyShellOf(skeleton)
      for (const joint of HAND.flatMap((name) => [`${name}L`, `${name}R`])) {
        const j = skeleton.index.get(joint)! * 3
        const depth = pure.interaction.depthIn(shell, drawn, drawn.position[j]!, drawn.position[j + 1]!, drawn.position[j + 2]!, { torso: true, head: true }, skeleton.measures.sections.hand.fingerBreadth / 2)
        if (depth <= deepest) continue
        deepest = depth
        when = `${joint}, frame ${frame}`
      }
    }
    const row = `${view} person, ${id}, looking ${height} m high: ${(deepest * 1000).toFixed(0)} mm (${when})`
    console.log(`own trunk: ${row}`)
    if (play.fight.contacts === contacts) wrong.push(`${row}: no contact`)
    if (deepest > TOUCH) wrong.push(row)
  }
  expect(wrong).toEqual([])
}, 300_000)
