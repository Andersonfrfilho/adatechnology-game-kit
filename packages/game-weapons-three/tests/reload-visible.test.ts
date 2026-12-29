import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { sampleClip } from '@adatechnology/game-contracts'
import { arsenal, disposeRooms, setup, setupWithBody, step, keyR } from './support/reload-room'
import { buildToolClips } from '../src/animation/clip-set'
import { lockedSlideOf } from '../src/animation/context'
import { CARRIED_NAME } from '../src/fx/feed-runtime'
import { cartridgeDrawnOf } from '../src/fx/sidearm-cylinder'
import { buildRound } from '../src/models/cartridge'
import { modelKit } from '../src/models/kit'
import { hasWeaponModel, buildWeaponModelById } from '../src/models'

afterEach(disposeRooms)

// What the eye must see in a reload, measured on the clips and on the room with the weapon in the hands: the slide that moves, one visit of the hand and one sound per round.


describe('the slide of an empty pistol reload', () => {
  it.each(['glock_17', 'colt_m1911', 'beretta_92fs', 'makarov_pm'])('%s: the slide waits locked back and goes forward, and the snap is heard as it closes', (id) => {
    const model = buildWeaponModelById(THREE, id)!
    const clips = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: 'pistol', reloadFamily: 'pistol' })
    const clip = clips.reload_empty!
    expect(clip).toBeDefined()
    const samples: Array<{ t: number; x: number }> = []
    for (let t = 0; t <= clip.duration; t += clip.duration / 400) samples.push({ t, x: sampleClip(clip, 'slide', t).position[0] })
    const stroke = Math.min(...samples.map((entry) => entry.x))
    expect(stroke).toBeLessThan(-0.02)
    const back = samples.find((entry) => entry.x < stroke * 0.9)!
    const home = samples.find((entry) => entry.t > back.t && entry.x > stroke * 0.1)!
    // it starts on the slide stop, where the last round left it, stays there while the magazine is swapped, is pulled to the rear and let go
    expect(samples[0]!.x).toBeCloseTo(lockedSlideOf(model.parts), 6)
    expect(home.t - back.t).toBeGreaterThan(0.1)
    expect(samples.at(-1)!.x).toBe(0)
    const snap = (clip.events ?? []).find((event) => event.type === 'sound' && event.data?.id === 'slide_release')!
    expect(snap.t).toBeGreaterThanOrEqual(home.t - 0.05)
    expect(snap.t).toBeLessThanOrEqual(home.t + 0.12)
  })
})

describe('an empty reload of a weapon that loads round by round', () => {
  const ids = [...arsenal.weapons.values()]
    .filter((def) => def.action.kind === 'firearm' && (def.action.perRound || def.action.timings?.perRound) && hasWeaponModel(def.id))
    // the generic archetype of a semi-automatic shotgun is drawn as a magazine gun, so it has no tube to fill (its products do)
    .filter((def) => !buildWeaponModelById(THREE, def.id)!.parts.mag)
    .map((def) => def.id)

  it('the catalogue has them', () => expect(ids.length).toBeGreaterThan(10))

  it.each(ids)('%s: the rounds go in one by one, one sound and one visit of the hand for each', (id) => {
    // a revolver is loaded from the pouch of the real body: without one there is no place to fetch the round from, and none to see
    const { room, last } = buildWeaponModelById(THREE, id)!.parts.family === 'revolver' ? setupWithBody('first') : setup()
    room.setTool(id)
    step(room, 40)
    for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
      room.use()
      step(room, 12)
    }
    step(room, 90)
    expect(room.tool.ammo).toBe(0)
    const capacity = room.tool.capacity
    const port = room.scene.getObjectByName('weapon-viewmodel')?.getObjectByName('loadPort')
    const rest0 = last().targets?.R?.position
    expect(rest0).toBeDefined()
    const before = room.log.entries().length
    const t0 = room.log.entries().at(-1)?.t ?? 0
    keyR()
    const ammo: Array<{ frame: number; ammo: number }> = []
    let visits = 0
    let away = false
    let frame = 0
    const rest = last().targets!.R!.position.slice()
    // the rounds seen on their way: each one comes up in the hand as `reload-carried`, drawn and with something to draw
    let seen = 0
    let showing = false
    // the most drawn pieces a thing seen in the hand has: one round's, never a loader's ring of them
    let pieces = 0
    step(room, 60 * 14, () => {
      frame++
      const item = room.scene.getObjectByName(CARRIED_NAME)
      let isShown = !!item && item.getObjectsByProperty('isMesh', true).some((mesh) => mesh.visible)
      for (let up = item ?? null; up; up = up.parent) isShown &&= up.visible
      if (isShown && item) pieces = Math.max(pieces, item.getObjectsByProperty('isMesh', true).length)
      if (isShown && !showing) seen++
      showing = isShown
      const previous = ammo.at(-1)?.ammo ?? 0
      if (room.tool.ammo !== previous) ammo.push({ frame, ammo: room.tool.ammo })
      const hand = last().targets?.R?.position
      if (!hand) return
      // a visit: the shooting hand leaves the grip for the port and comes back
      const d = Math.hypot(hand[0] - rest[0]!, hand[1] - rest[1]!, hand[2] - rest[2]!)
      if (!away && d > 0.02) {
        away = true
        visits++
      } else if (away && d < 0.008) away = false
    })
    expect(ammo.map((entry) => entry.ammo)).toEqual(Array.from({ length: capacity }, (_, i) => i + 1))
    // one round at a time at the rule's seconds, not the whole tube in a moment
    const first = ammo[0]!.frame
    const lastFrame = ammo.at(-1)!.frame
    expect((lastFrame - first) / 60).toBeGreaterThan((capacity - 1) * 0.4)
    const shells = room.log.entries().slice(before).filter((entry) => entry.type === 'sound' && (entry.data as { cue?: string }).cue === 'shell_insert')
    expect(shells.length, 'a shell sound per round').toBe(capacity)
    // the action (the pump, the lever, the charging handle) is worked only after the last shell is in: every shell sound comes before the first sound of the action
    const actions = room.log.entries().slice(before).filter((entry) => entry.type === 'sound' && ['pump_back', 'pump_forward', 'lever_open', 'lever_close', 'charging_handle_pull', 'charging_handle_release'].includes((entry.data as { cue?: string }).cue ?? ''))
    if (actions.length > 0) expect(shells.at(-1)!.t, 'the last shell is in before the action').toBeLessThan(actions[0]!.t)
    expect(shells.at(-1)!.t - shells[0]!.t).toBeGreaterThan((capacity - 1) * 0.4)
    // a tube is filled with the hand going back to the grip between two rounds; a bolt action is loaded in one go from the top, the hand stays at the port
    const family = buildWeaponModelById(THREE, id)!.parts.family
    if (port && ['pump', 'lever', 'semi12'].includes(family)) expect(visits, 'a visit of the hand to the port per round').toBe(capacity)
    else if (family === 'revolver') {
      expect(seen, 'a round seen in the hand for each one that goes in').toBe(capacity)
      const { dims, shape } = cartridgeDrawnOf(id)!
      expect(pieces, 'one round in the hand, not a loader').toBe(buildRound(modelKit(THREE), dims, shape).group.getObjectsByProperty('isMesh', true).length)
    }
    else expect(visits).toBeGreaterThanOrEqual(1)
    expect(t0).toBeGreaterThanOrEqual(0)
  }, 60000)
})
