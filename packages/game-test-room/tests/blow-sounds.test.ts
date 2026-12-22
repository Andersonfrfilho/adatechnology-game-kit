import { describe, expect, it } from 'vitest'

import { BLOW_GROUP, createBodySounds } from '../src/body-sounds'
import { createRoomBlowSounds } from '../src/blow-sounds'

/** The blows of the bodies of a module (owner: "temos os sons do movimento do golpe, mas não temos o de atingimento"): the port the room lends, and what keeps one contact sounding once. */

const AT = [0, 1.5, 1] as const

const open = () => {
  const asked: Array<{ id: string; volume: number; group: string | undefined; delay: number | undefined }> = []
  const audio = { register: () => undefined, play: (id: string, options: { volume: number; group?: string; delay?: number }) => void asked.push({ id, volume: options.volume, group: options.group, delay: options.delay }) }
  const sounds = createBodySounds(audio as never)
  return { asked, sounds, blows: createRoomBlowSounds(sounds) }
}

describe('the sounds of the blows of a module', () => {
  it('a clean hit on the head and one on the body are their own sounds; a blocked one is the dull knock on the guard, quieter', () => {
    const { asked, blows } = open()
    blows.host.hit('punch', 'head', AT, { energyJ: 200, from: 'player' })
    blows.host.hit('punch', 'body', AT, { energyJ: 200, from: 'player' })
    blows.host.hit('punch', 'head', AT, { energyJ: 200, from: 'player', blocked: true })
    expect(asked.map((entry) => entry.id)).toEqual(['punch_hit_face', 'punch_hit_body', 'kick_hit_object'])
    expect(asked[2]!.volume).toBeLessThan(asked[0]!.volume * 0.7)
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
    expect(asked.map((entry) => entry.group)).toEqual([BLOW_GROUP, undefined, BLOW_GROUP])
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

  it('with no module watching, the room\'s blow sounds at once', () => {
    const { blows } = open()
    const world: string[] = []
    blows.onWorld(blows.claim('punch', () => undefined), () => world.push('now'))
    expect(world).toEqual(['now'])
  })
})
