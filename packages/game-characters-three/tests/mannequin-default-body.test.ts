import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { PUNCH_COMBO } from '@adatechnology/game-characters-people'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import type { TestableModule } from '@adatechnology/game-contracts'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'

import { fightMoveOf } from '../src/avatar/mannequin-avatar'
import { MANNEQUIN_AREA_ID, PLAY_TOGGLE, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS, warmPlay } from './support/warm-play'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** An area of another module (a plain one): the mannequin is not the body there, the room's own body is. */
const otherArea = (id: string): TestableModule => ({
  id,
  name: id,
  group: id,
  ground: { surface: 'concrete_slab' },
  items: () => [],
  area: () => ({ placements: [], view: { eye: [0, 1.4, 6], target: [0, 1, 0] } }),
  attach: () => () => undefined,
})

/** The room's page: the body of the room page, the mannequin module with its default body, and the areas the page opens. */
const open = (area: string | null = MANNEQUIN_AREA_ID, extra: Pick<Parameters<typeof createTestRoom>[0], 'strikeCombo' | 'strikeComboOn'> = {}) => {
  const old: RoomAvatar = { root: new THREE.Group(), update: () => undefined }
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false, avatar: old, ...extra })
  // as the page does: the slot hands the body to the room and gives back the one it had
  let before: RoomAvatar | null = null
  let playing = false
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    defaultBody: true,
    playerAvatar: {
      set: (avatar) => {
        if (!playing) before = room.avatar
        playing = true
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => {
        room.setAvatar(before)
        before = null
        playing = false
      },
    },
  })
  const plain = otherArea('plain')
  expect(room.loadModule(plain as never).problems).toEqual([])
  expect(room.loadModule(module as never).problems).toEqual([])
  if (area) room.openArea(area)
  const play = module.play!
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) room.update(1 / 60)
  }
  /** Frames until the mode is in (the first frame lays it), then until its bodies and stagings are all there. */
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
    frames(1)
  }
  return { module, room, play, old, frames, settle }
}

// the play mode's solves once for the file, outside every test's own time (support/warm-play.ts)
beforeAll(warmPlay, WARM_PLAY_MS)

describe('the mannequin as the room body from the start, on this page', () => {
  it('has the mannequin as the body of the mannequin area at once, with the bodies about and the pair, without pressing Jogar', async () => {
    const { module, room, play, old, frames, settle } = open()
    expect(room.avatar).toBe(old)
    frames(2)
    expect(play.active).toBe(true)
    await settle()
    expect(room.avatar).toBe(play.avatar)
    expect(module.row.every((mannequin) => !mannequin.root.visible)).toBe(true)
    expect(play.others.filter((other) => !other.pair)).toHaveLength(4)
    expect(play.others.filter((other) => other.pair)).toHaveLength(2)
  })

  it('keeps the old characters module out of the page entry: no import of characters-module, no createCharactersTestModule', () => {
    const entry = readFileSync(resolve(__dirname, '../../../examples/characters-test-area/src/entry.js'), 'utf8')
    const code = entry.split('\n').filter((line) => !line.trimStart().startsWith('//')).join('\n')
    expect(code).not.toMatch(/createCharactersTestModule/)
    expect(code).not.toMatch(/from\s+['"][^'"]*characters-module/)
  })

  it('gives the room body back in an area that is not the mannequin\'s, and the mannequin again on coming back', async () => {
    const { room, play, old, frames, settle } = open()
    frames(2)
    await settle()
    expect(room.avatar).toBe(play.avatar)
    room.openArea('plain')
    expect(play.active).toBe(false)
    frames(3)
    expect(play.active).toBe(false)
    expect(room.avatar).toBe(old)
    room.openArea(MANNEQUIN_AREA_ID)
    frames(2)
    await settle()
    expect(room.avatar).toBe(play.avatar)
    expect(play.others.filter((other) => !other.pair)).toHaveLength(4)
  })

  it('Jogar / sair leaves the play mode and stays out: the room body is back and free; pressed again, the mannequin is back', async () => {
    const { module, room, play, old, frames, settle } = open()
    frames(2)
    await settle()
    expect(room.avatar).toBe(play.avatar)
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    frames(10)
    expect(play.active).toBe(false)
    expect(room.avatar).toBe(old)
    expect(module.row.some((mannequin) => mannequin.root.visible)).toBe(true)
    // the keys are the room's again
    const digit = new KeyboardEvent('keydown', { code: 'Digit1', cancelable: true })
    window.dispatchEvent(digit)
    expect(digit.defaultPrevented).toBe(false)
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    expect(play.active).toBe(true)
    await settle()
    expect(room.avatar).toBe(play.avatar)
    expect(module.row.every((mannequin) => !mannequin.root.visible)).toBe(true)
    // left again and the area opened anew: the default body once more
    room.bench(MANNEQUIN_AREA_ID)!.act(PLAY_TOGGLE)
    room.openArea('plain')
    room.openArea(MANNEQUIN_AREA_ID)
    frames(2)
    expect(play.active).toBe(true)
  })

  it('the digit row throws the strikes (the numpad too), and 0 is not a swap of body any more', async () => {
    const { room, play, frames, settle } = open()
    frames(2)
    await settle()
    const at = room.playerPosition
    room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] + 5])
    frames(2)
    const press = (code: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { code, cancelable: true })
      window.dispatchEvent(event)
      return event
    }
    // the room never sees the digit: it is the strike, not the tool of that slot
    expect(press('Digit1').defaultPrevented).toBe(true)
    expect(play.fight.started).toBe(1)
    frames(90)
    press('Numpad2')
    expect(play.fight.started).toBe(2)
    expect(play.status).toContain('1-5')
    expect(play.status).not.toContain('Num')
    frames(200)
    // 0 is not the mannequin's key: the room has it, and nothing swaps the body
    expect(press('Digit0').defaultPrevented).toBe(false)
    expect(play.active).toBe(true)
    expect(room.avatar).toBe(play.avatar)
  })
})

describe('the room blows through the mannequin body', () => {
  /** The frame (seconds, 1/60 steps) at which the room logged the blow landing after `use` was pressed, or null. */
  const landedAfter = (room: ReturnType<typeof open>['room'], frames: (count: number) => void, seconds: number): number | null => {
    const before = room.log.entries({ type: 'melee' }).length
    for (let i = 0; i < Math.ceil(seconds * 60); i++) {
      frames(1)
      if (room.log.entries({ type: 'melee' }).length > before) return (i + 1) / 60
    }
    return null
  }
  const faceAway = (room: ReturnType<typeof open>['room'], frames: (count: number) => void): void => {
    const at = room.playerPosition
    room.look([at[0], 1.6, at[2]], [at[0], 1.6, at[2] + 5])
    frames(2)
  }

  it('maps the room clips to the fight layer: the right hand is the punch, the left the jab, the kick is the front kick, other swings are not its', () => {
    expect(fightMoveOf('punch_right', { hand: 'right' })).toBe('punch_right')
    expect(fightMoveOf('punch_right', { hand: 'left' })).toBe('jab')
    expect(fightMoveOf('front_kick', { leg: 'left' })).toBe('front_kick')
    expect(fightMoveOf('shove_two_hands')).toBe('shove_two_hands')
    expect(fightMoveOf('knife_slash')).toBeNull()
  })

  it('answers the phases of its blows and none for a swing it does not throw', async () => {
    const { play, frames, settle } = open()
    frames(2)
    await settle()
    const avatar = play.avatar!
    const punch = avatar.strikePhases('punch_right')!
    expect(punch.impact).toBeCloseTo(0.502, 2)
    expect(punch.strike).toBeLessThan(punch.impact)
    expect(punch.recover).toBeGreaterThan(punch.impact)
    const kick = avatar.strikePhases('front_kick')!
    expect(kick.impact).toBeCloseTo(0.32 - 0, 1)
    expect(kick.strike).toBeLessThan(kick.impact)
    expect(kick.recover).toBeGreaterThan(kick.impact)
    expect(avatar.strikePhases('shovel_swing')).toBeNull()
    expect(avatar.strike('shovel_swing')).toBeNull()
  })

  it('lands the room punch at the contact of the clip, alternating the right hand and the left (the jab)', async () => {
    const { room, play, frames, settle } = open()
    frames(2)
    await settle()
    faceAway(room, frames)
    room.setTool('hand')
    frames(30)
    const seen: string[] = []
    play.avatar!.onStrikeContact((id) => seen.push(id))
    room.use()
    const first = room.log.entries({ type: 'strike' }).at(-1)!
    expect(play.avatar!.fight.strike).toBe('punch_right')
    const seconds = (first.data as { impactIn: number }).impactIn
    expect(seconds).toBeCloseTo(0.502, 2)
    const landed = landedAfter(room, frames, 1)!
    console.log(`room punch: the clip's contact in ${seconds.toFixed(3)} s, the room's blow landed after ${landed.toFixed(3)} s; the body's contact: ${seen.join(',')}`)
    expect(Math.abs(landed - seconds)).toBeLessThan(2.5 / 60)
    expect(seen).toEqual(['punch_right'])
    frames(60)
    room.use()
    expect(play.avatar!.fight.strike).toBe('jab')
    const second = (room.log.entries({ type: 'strike' }).at(-1)!.data as { impactIn: number }).impactIn
    expect(second).toBeCloseTo(0.535, 2)
    const landedJab = landedAfter(room, frames, 1)!
    console.log(`room jab: the clip's contact in ${second.toFixed(3)} s, the room's blow landed after ${landedJab.toFixed(3)} s`)
    expect(Math.abs(landedJab - second)).toBeLessThan(2.5 / 60)
  })

  /** The page's combo on: clicks every `every` frames from the first, `count` of them (one every half second: each lands during the blow before, kept for its window); answers the strikes the body started, in order, and the frames they started at. */
  const clicked = async (count: number, every: number, southpaw = false) => {
    const { room, play, frames, settle } = open(MANNEQUIN_AREA_ID, { strikeCombo: PUNCH_COMBO, strikeComboOn: true })
    frames(2)
    await settle()
    faceAway(room, frames)
    if (southpaw) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH', shiftKey: true }))
    room.setTool('hand')
    frames(30)
    const fight = play.avatar!.fight
    const started: Array<{ id: string; frame: number }> = []
    let seen = fight.started
    for (let frame = 0; frame < 240; frame++) {
      if (frame % every === 0 && frame / every < count) room.use()
      frames(1)
      if (fight.started > seen) {
        seen = fight.started
        started.push({ id: fight.strike!, frame })
      }
    }
    return { room, avatar: play.avatar!, started }
  }

  it('clicks in a row during the blows chain the combo of the room (jab, cross, hook, uppercut), each from the way back of the one before, and each lands', async () => {
    // owner, 2026-12-21: "estou clicando com o mouse várias vezes com o golpe e ele não parte para o combo"
    const { room, started } = await clicked(4, 30)
    console.log(`room combo on the mannequin: ${started.map((entry) => `${entry.id}@${entry.frame}`).join(', ')}`)
    expect(started.map((entry) => entry.id)).toEqual(['jab', 'punch_right', 'hook', 'uppercut'])
    expect(room.log.entries({ type: 'melee' })).toHaveLength(4)
  })

  it('ten clicks mashed during the first blow throw two blows, the next step of the chain', async () => {
    const { started } = await clicked(10, 2)
    expect(started.map((entry) => entry.id)).toEqual(['jab', 'punch_right'])
  })

  it('a left-handed body (Shift+H, southpaw) throws the same chain mirrored: the jab and the hook with the right hand, the cross and the uppercut with the left', async () => {
    const { avatar, started } = await clicked(4, 30, true)
    expect(avatar.lead()).toBe('R')
    expect(started.map((entry) => entry.id)).toEqual(['jab', 'punch_right', 'hook', 'uppercut'])
    expect(['jab', 'punch_right', 'hook', 'uppercut'].map((id) => avatar.fight.fistOf(id)?.hand)).toEqual(['R', 'L', 'R', 'L'])
  })

  it('lands the room kick at the impact of the front kick, with the legs even while walking', async () => {
    const { room, play, frames, settle } = open()
    frames(2)
    await settle()
    faceAway(room, frames)
    room.kick()
    const entry = room.log.entries({ type: 'strike' }).at(-1)!
    expect(play.avatar!.fight.strike).toBe('front_kick')
    const seconds = (entry.data as { impactIn: number }).impactIn
    const landed = landedAfter(room, frames, 1)!
    console.log(`room kick: the clip's impact in ${seconds.toFixed(3)} s, the room's blow landed after ${landed.toFixed(3)} s`)
    expect(seconds).toBeGreaterThan(0.25)
    expect(seconds).toBeLessThan(0.45)
    expect(Math.abs(landed - seconds)).toBeLessThan(2.5 / 60)
    // the guard after it, then the body eases back
    frames(60)
    expect(play.avatar!.fight.state).toBe('guard')
    // walking, the kick still takes the legs
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
    frames(20)
    room.kick()
    // the legs were the gait's (mask 0); thrown, they are the kick's within their blend
    const kneeSlot = play.avatar!.skeleton.slot[play.avatar!.skeleton.index.get('kneeR')!]!
    expect(play.avatar!.fight.mask[kneeSlot]).toBe(0)
    frames(14)
    const fight = play.avatar!.fight
    expect(fight.state).toBe('strike')
    expect(fight.mask[kneeSlot]).toBe(1)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }))
  })
})

describe('the first blow on each body is answered', () => {
  it('has asked every staging of the strikes 1 to 5 on each body by the time the mode is ready, and the first jab on the woman is answered', async () => {
    const { room, play, frames, settle } = open()
    frames(2)
    await settle()
    const warm = play.prewarmed
    console.log(`prewarm: ${warm.cached}/${warm.asked} stagings in the cache once ready`)
    expect(warm.asked).toBeGreaterThan(30)
    expect(warm.cached).toBe(warm.asked)
    const woman = play.others.find((other) => other.id === 'average_f' && !other.pair)!
    const reach = play.strikeReach('jab')
    room.look([woman.x, 1.6, woman.z + reach - 0.1], [woman.x, 1.4, woman.z])
    frames(120)
    const swing = (pose: Float64Array | null): number => (pose ? Math.max(...pose.map(Math.abs)) : 0)
    expect(play.act('jab')).toBe(true)
    let worst = 0
    const states = new Set<string>()
    for (let i = 0; i < 150; i++) {
      frames(1)
      worst = Math.max(worst, swing(play.poseOf('average_f')))
      states.add(play.npcOf('average_f')!.state)
    }
    console.log(`first jab on the woman: ${play.fight.dodged} dodged, ${play.fight.blocked} blocked, ${play.fight.landed} taken; her pose moved ${worst.toFixed(1)} degrees; states ${[...states].join(',')}`)
    expect(play.fight.hits).toBe(1)
    expect(play.fight.dodged + play.fight.blocked + play.fight.landed).toBe(1)
    expect(worst).toBeGreaterThan(2)
    expect(play.npcOf('average_f')!.outcome).not.toBeNull()
  })

  it('asks the stagings again for the new body when the player changes body', async () => {
    const { play, frames, settle } = open()
    frames(2)
    await settle()
    const before = play.prewarmed.asked
    play.setBody('strong_m')
    frames(40)
    await play.ready()
    frames(1)
    const after = play.prewarmed
    expect(after.asked).toBeGreaterThan(before)
    expect(after.cached).toBe(after.asked)
    // (every staging of a second body: 55 s on a loaded machine)
  }, 180_000)
})
