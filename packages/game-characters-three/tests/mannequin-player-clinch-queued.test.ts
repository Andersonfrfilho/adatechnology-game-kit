import { expect, it } from 'vitest'

import { openPlayerClinch } from './helpers/player-clinch-bench'

/** Pressed against the player, a body may grab it in the middle of a punch: the kick asked for during that punch is not thrown from inside the grab, which it ended at once, landing on a body drawn round the player. */
it('a kick waiting behind the punch does not come out of the grab', { timeout: 400_000 }, async () => {
  const id = 'average_f'
  const { room, play, frames, bodyOf, clinching, button, distance } = await openPlayerClinch('third')
  const start = bodyOf(id)
  room.look([start.x + Math.sin(start.yaw) * 1.4, 1.6, start.z + Math.cos(start.yaw) * 1.4], [start.x, 1.6, start.z])
  room.viewControl.moveBy(1e-4, 0)
  button('mousedown', 2)
  frames(40)
  const { fight } = play.avatar!
  // it takes no defence to the punches: a body in one grabs nobody
  play.cast(id, 'untrained')
  play.setKickRoll(() => 0.99)
  let wasWaiting = false
  for (let i = 0; i < 700 && !clinching(id); i++) {
    const body = bodyOf(id)
    const [x, , z] = room.playerPosition
    // spent, it has no hop left in it
    play.fightVitals(id)!.state.stamina = 0
    room.look([x, 1.6, z], [body.x, 1.45, body.z])
    const way = Math.min(0.02, Math.max(1e-6, distance(id) - 0.5)) / distance(id)
    room.viewControl.moveBy((body.x - x) * way, (body.z - z) * way)
    // a punch always under way that never gets to it, a kick always waiting behind it: whenever the grab comes, it comes on both
    if (distance(id) < 0.6 && i % 14 === 0) {
      fight.drop()
      play.act('jab')
      play.act('kick_front_R')
    }
    wasWaiting = Boolean(fight.waiting)
    frames(1)
  }
  expect(clinching(id)).toBe(true)
  expect(wasWaiting).toBe(true)
  const { hits } = play.fight
  let isHeld = false
  for (let i = 0; i < 60; i++) {
    expect(fight.strike).toBeNull()
    isHeld ||= play.npcOf(id)!.clinch?.phase === 'hold'
    frames(1)
  }
  expect(isHeld).toBe(true)
  expect(play.fight.hits).toBe(hits)
})
