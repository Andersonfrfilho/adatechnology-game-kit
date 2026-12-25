import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * A kick at a body on its feet looked at to a side: up to 25 degrees off the player does not turn to it, and the foot of the roundhouse and of the sweep lands well across. What the step in takes there lands
 * (`MannequinAvatar.limbShortOf`, both the step's measure and the contact's), to either side; from past what the step and the leg get to, nothing does (review, 2026-12-24).
 */
const AWAY = [1.4, 1.1, 1] as const
/** The kick asked for, or the side kick a second press of the front one turns it into, two frames later or in the same one. */
const KICKS = ['front', 'side', 'side at once', 'round', 'sweep'] as const
const ASIDE = [-22, -12, 12, 22] as const

it.each((['average_f', 'elder_m'] as const).flatMap((id) => KICKS.flatMap((kind) => AWAY.map((away) => [id, kind, away] as const))))('%s on its feet takes the %s from %f m, looked at to either side', async (id, kind, away) => {
  const { play, room, frames, avatar, rested, bodyOf } = await openPunchBench({ perTest: true })
  expect(play.cast(id, 'untrained')).toBe(true)
  play.setKickRoll(() => 0.99)
  const wrong: string[] = []
  for (const aside of ASIDE) {
    frames(1500, () => play.npcOf(id)!.kick.down === null && avatar().fight.state === 'off')
    rested(id)
    const { x, z, yaw } = bodyOf(id)
    const px = x + Math.sin(yaw) * away, pz = z + Math.cos(yaw) * away
    const look = Math.atan2(x - px, z - pz) + (aside * Math.PI) / 180
    room.look([px, 1.6, pz], [px + Math.sin(look) * 2, 1.3, pz + Math.cos(look) * 2])
    frames(2)
    const { landed } = play.fight.kicks
    const { contacts } = play.fight
    expect(play.kick(kind === 'side' || kind === 'side at once' ? 'front' : kind)).toBe(true)
    if (kind === 'side' || kind === 'side at once') {
      if (kind === 'side') frames(2)
      expect(play.kick('front')).toBe(true)
    }
    frames(200, () => play.fight.contacts > contacts)
    const [nx, , nz] = room.playerPosition
    const row = `${id} ${kind} from ${away} m, ${aside} degrees: ${play.fight.kicks.landed > landed ? 'landed' : 'MISSED'}, ${Math.hypot(nx - x, nz - z).toFixed(2)} m at the contact, ${avatar().fight.strike}`
    console.log(`kick aside: ${row}`)
    if (play.fight.kicks.landed !== landed + 1) wrong.push(row)
  }
  expect(wrong).toEqual([])
}, 600000)

it.each(['round', 'sweep'] as const)('the %s at a body out of the reach of the leg by its contact lands on nobody', async (kind) => {
  const { play, room, frames, avatar, rested, bodyOf } = await openPunchBench({ perTest: true })
  expect(play.cast('average_f', 'untrained')).toBe(true)
  play.setKickRoll(() => 0.99)
  rested('average_f')
  const { x, z, yaw } = bodyOf('average_f')
  room.look([x + Math.sin(yaw) * 1.1, 1.6, z + Math.cos(yaw) * 1.1], [x, 1.3, z])
  frames(2)
  const { missed } = play.fight.kicks
  const { contacts } = play.fight
  const { health } = play.fightVitals('average_f')!.state
  expect(play.kick(kind)).toBe(true)
  const strike = avatar().fight.strike!
  const { point } = avatar().fight.footOf(strike)!
  // past the whole length of the leg, the chest and the lean of the whole body, which takes the foot to the skin from 0.4 m past the leg, held there to the contact
  const far = Math.hypot(point[0]!, point[2]!) + 0.75
  frames(200, () => {
    room.look([x + Math.sin(yaw) * far, 1.6, z + Math.cos(yaw) * far], [x, 1.3, z])
    return play.fight.contacts > contacts
  })
  expect(play.fight.kicks.missed).toBe(missed + 1)
  expect(play.fightVitals('average_f')!.state.health).toBe(health)
}, 600000)
