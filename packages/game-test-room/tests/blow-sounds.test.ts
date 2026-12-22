import { VOICE_GROUPS } from '@adatechnology/game-audio'
import { describe, expect, it } from 'vitest'

import { BLOW_GROUP, BLOW_SWING_GROUP, createBodySounds } from '../src/body-sounds'
import { createRoomBlowSounds } from '../src/blow-sounds'

/** The blows of the bodies of a module (owner: "temos os sons do movimento do golpe, mas não temos o de atingimento"): the port the room lends, and what keeps one contact sounding once. */

const AT: [number, number, number] = [0, 1.5, 1]

const open = () => {
  const asked: Array<{ id: string; volume: number; group: string | undefined; delay: number | undefined }> = []
  const audio = { register: () => undefined, play: (id: string, options: { volume: number; group?: string; delay?: number }) => void asked.push({ id, volume: options.volume, group: options.group, delay: options.delay }) }
  const sounds = createBodySounds(audio as never)
  return { asked, sounds, blows: createRoomBlowSounds(sounds) }
}

describe('the sounds of the blows of a module', () => {
  it('a clean hit on the head and one on the body are their own sounds; a blocked one is the dull knock on the guard', () => {
    const { asked, blows } = open()
    blows.host.hit('punch', 'head', AT, { energyJ: 200, from: 'player' })
    blows.host.hit('punch', 'body', AT, { energyJ: 200, from: 'player' })
    blows.host.hit('punch', 'head', AT, { energyJ: 200, from: 'player', blocked: true })
    expect(asked.map((entry) => entry.id)).toEqual(['punch_hit_face', 'punch_hit_body', 'kick_hit_object'])
  })

  it('a harder blow is louder', () => {
    const { asked, blows } = open()
    blows.host.hit('kick', 'body', AT, { energyJ: 40, to: 'player' })
    blows.host.hit('kick', 'body', AT, { energyJ: 400, to: 'player' })
    expect(asked[1]!.volume).toBeGreaterThan(asked[0]!.volume)
  })

  it('only the fights between others share the voices of a crowd; a swing waits for its own lead', () => {
    const { asked, blows } = open()
    blows.host.hit('punch', 'head', AT, { energyJ: 200 })
    blows.host.hit('punch', 'head', AT, { energyJ: 200, to: 'player' })
    blows.host.swing('punch', AT, { toContact: 0.47 })
    expect(asked.map((entry) => entry.group)).toEqual([BLOW_GROUP, undefined, BLOW_SWING_GROUP])
    expect(asked[2]!.delay).toBeCloseTo(0.4, 6)
  })

  it('a watched blow of the room that the module claims does not sound on the world behind the body; unclaimed, it sounds on the next frame', () => {
    const { sounds, blows } = open()
    const world: string[] = []
    const thrown = () => blows.claim('punch', () => blows.host.swing('punch', AT, { from: 'player' }))
    const met = thrown()
    blows.onWorld(met, () => world.push('met'))
    blows.host.hit('punch', 'head', AT, { energyJ: 100, from: 'player' })
    blows.step()
    blows.step()
    const missed = thrown()
    blows.onWorld(missed, () => world.push('missed'))
    blows.step()
    expect(world).toEqual([])
    blows.step()
    expect(world).toEqual(['missed'])
    // the room sounds its own swing: the module's call for the same blow adds none
    expect(sounds.played).toEqual(['punch_hit_face'])
  })

  it('a blow that missed is over: the next one that lands keeps the world behind the body silent', () => {
    const { blows } = open()
    const world: string[] = []
    const thrown = () => blows.claim('punch', () => blows.host.swing('punch', AT, { from: 'player' }))
    const missed = thrown()
    blows.onWorld(missed, () => world.push('missed'))
    blows.step()
    blows.step()
    const met = thrown()
    blows.onWorld(met, () => world.push('met'))
    blows.host.hit('punch', 'head', AT, { energyJ: 100, from: 'player' })
    blows.step()
    blows.step()
    expect(world).toEqual(['missed'])
  })

  it('a blow no body watched is not kept: the hit of a later one is not taken by it', () => {
    const { blows } = open()
    const world: string[] = []
    blows.claim('punch', () => undefined)
    const met = blows.claim('punch', () => blows.host.swing('punch', AT, { from: 'player' }))
    blows.onWorld(met, () => world.push('met'))
    blows.host.hit('punch', 'head', AT, { energyJ: 100, from: 'player' })
    blows.step()
    blows.step()
    expect(world).toEqual([])
  })

  it('only the swing of a punch and of a kick is lowered; the blade, the club and the axe keep theirs', () => {
    const { asked, sounds } = open()
    for (const blow of ['punch', 'kick', 'blade', 'blunt', 'chop'] as const) sounds.swing(blow, AT)
    expect(asked.map((entry) => entry.volume)).toEqual([0.45, 0.45, 0.8, 0.8, 0.8])
  })

  it('the swings and the hits of others have voices of their own: a swing never takes the voice of a hit', () => {
    expect(VOICE_GROUPS[BLOW_SWING_GROUP]).toMatchObject({ maxConcurrent: 3 })
    expect(BLOW_SWING_GROUP).not.toBe(BLOW_GROUP)
  })

  it('with no module watching, the room\'s blow sounds at once', () => {
    const { blows } = open()
    const world: string[] = []
    blows.onWorld(blows.claim('punch', () => undefined), () => world.push('now'))
    expect(world).toEqual(['now'])
  })
})
