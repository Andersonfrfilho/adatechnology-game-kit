import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar, TestRoomItem } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { createBlowSounds } from '../src/test-area/mannequin-blow-sounds'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * A blow that meets a body sounds (owner: "temos os sons do movimento do golpe, mas não temos o de atingimento"): counted from what the room was asked to play
 * (`bodySoundsPlayed`). A miss has the swing alone; a guard has its own sound; every contact sounds once.
 */

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const WALL_HEIGHT = 2.2
const WALL_DEPTH = 0.08
/** A brick wall of the room, to stand right behind a body. */
const backWall: TestRoomItem = {
  id: 'back_wall',
  name: 'Wall',
  group: 'Construction',
  build: (T) => {
    const root = new T.Group()
    const slab = new T.Mesh(new T.BoxGeometry(1.2, WALL_HEIGHT, WALL_DEPTH), new T.MeshStandardMaterial())
    slab.name = 'slab'
    slab.position.y = WALL_HEIGHT / 2
    root.add(slab)
    return root
  },
  spec: { name: 'back_wall', parts: [{ id: 'slab', material: 'brick', mass: 300, shape: { kind: 'box', size: [1.2, WALL_HEIGHT, WALL_DEPTH] }, position: [0, WALL_HEIGHT / 2, 0] }], joints: [] },
  movable: false,
}

const open = async () => {
  const container = document.body.appendChild(document.createElement('div'))
  const renderer = stubRenderer()
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [backWall], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      struck: (hit) => room.strikePlayer(hit),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number, until?: () => boolean): void => {
    for (let i = 0; i < count; i++) {
      room.update(1 / 60)
      if (until?.()) return
    }
  }
  play.enter()
  frames(40)
  const ready = play.ready()
  frames(1)
  await ready
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const standAt = (id: string, at: number, height = 1.4): void => {
    const body = bodyOf(id)
    room.look([body.x + Math.sin(body.yaw) * at, 1.6, body.z + Math.cos(body.yaw) * at], [body.x, height, body.z])
  }
  /** What was asked for since the last call. */
  let seen: readonly string[] = []
  const heard = (): string[] => {
    const all = room.bodySoundsPlayed
    let kept = Math.min(seen.length, all.length)
    while (kept > 0 && !seen.slice(-kept).every((id, i) => all[i] === id)) kept--
    seen = all
    return all.slice(kept)
  }
  const guard = (on: boolean): void => {
    if (on) renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true }))
    else window.dispatchEvent(new MouseEvent('mouseup', { button: 2 }))
  }
  /** The room's own left click, as the player's mouse makes it. */
  const click = (): void => {
    renderer.domElement.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))
    window.dispatchEvent(new MouseEvent('mouseup', { button: 0 }))
  }
  return { room, container, play, frames, standAt, heard, guard, click, bodyOf }
}

const hits = (ids: readonly string[]): string[] => ids.filter((id) => !id.endsWith('_swing'))

describe('the sound of a blow that lands', () => {
  it('a jab on the face sounds once, with its swing; out of reach only the swing; looking down it is a hit on the body', async () => {
    const { play, frames, standAt, heard } = await open()
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    const near = play.strikeReach('jab') - 0.1
    // the first blow on a body may find its staging not cached yet: thrown once
    standAt(id, near)
    frames(90)
    play.act('jab')
    await play.ready()
    frames(240)

    standAt(id, near)
    frames(90)
    heard()
    expect(play.act('jab')).toBe(true)
    frames(90)
    const landed = heard()
    expect(landed.filter((entry) => entry === 'punch_swing')).toHaveLength(1)
    expect(hits(landed)).toEqual(['punch_hit_face'])

    standAt(id, 3.4)
    frames(240)
    heard()
    expect(play.act('jab')).toBe(true)
    frames(90)
    expect(heard()).toEqual(['punch_swing'])

    standAt(id, near, 0.9)
    frames(240)
    heard()
    expect(play.act('jab')).toBe(true)
    frames(90)
    expect(hits(heard())).toEqual(['punch_hit_body'])
  }, 300000)

  it('a blow stopped on a guard sounds as blocked, not as a clean hit', async () => {
    const { play, frames, standAt, heard } = await open()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    let blocked: string[] | null = null
    for (let i = 0; i < 12 && !blocked; i++) {
      standAt(id, near)
      frames(120)
      const before = play.fight.blocked
      const clean = play.fight.landed
      heard()
      play.act('jab')
      frames(40)
      const now = heard()
      if (play.fight.blocked > before && play.fight.landed === clean) blocked = now
    }
    expect(blocked).not.toBeNull()
    expect(blocked!).toContain('kick_hit_object')
    expect(blocked!).not.toContain('punch_hit_face')
  }, 300000)

  it('a fighter\'s fist on the player sounds with its swing; on the player\'s guard it sounds blocked', async () => {
    const { play, frames, standAt, heard, guard, room } = await open()
    const id = 'average_f'
    expect(play.cast(id, 'fighter', 'block')).toBe(true)
    frames(120)
    const near = play.strikeReach('jab') - 0.1
    standAt(id, 3.4)
    frames(2)
    play.act('jab')
    frames(40)
    standAt(id, near)
    heard()
    let was = play.npcOf(id)!.lastBlow
    frames(400, () => play.npcOf(id)!.lastBlow !== was)
    expect(play.npcOf(id)!.lastBlow!.outcome).toBe('landed')
    const landed = heard()
    expect(landed).toContain('punch_swing')
    expect(hits(landed)).toEqual(['punch_hit_face'])
    expect(room.playerHits.count).toBe(1)

    frames(240)
    standAt(id, near)
    guard(true)
    frames(30)
    heard()
    was = play.npcOf(id)!.lastBlow
    frames(400, () => {
      standAt(id, near)
      return play.npcOf(id)!.lastBlow !== was
    })
    expect(play.npcOf(id)!.lastBlow!.outcome).toBe('blocked')
    expect(hits(heard())).toEqual(['kick_hit_object'])
    guard(false)
  }, 300000)

  it('a shove sounds once at the contact', async () => {
    const { play, frames, standAt, heard } = await open()
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    standAt(id, 0.7)
    frames(90)
    heard()
    expect(play.shove()).toBe(true)
    frames(120)
    expect(hits(heard()).filter((entry) => entry === 'shove_two_hands')).toHaveLength(1)
  }, 300000)

  it('the sweep and then the kick on the body on the floor each sound once', async () => {
    const { play, frames, standAt, heard, guard, room } = await open()
    const id = 'elder_m'
    expect(play.cast(id, 'untrained')).toBe(true)
    frames(30)
    standAt(id, 0.8, 0.3)
    guard(true)
    frames(5)
    const ready = play.ready()
    frames(1)
    await ready
    guard(false)
    frames(30)
    standAt(id, 0.8, 0.3)
    frames(10)
    play.setKickRoll(() => 0.99)
    heard()
    expect(play.kick('sweep')).toBe(true)
    frames(120, () => play.npcOf(id)!.kick.down === 'lie')
    expect(hits(heard())).toEqual(['kick_hit'])
    const head = room.scene.getObjectByName(`play-${id}`)!.getObjectByName('thoracic')!.getWorldPosition(new THREE.Vector3())
    const eye = room.camera.getWorldPosition(new THREE.Vector3())
    const length = Math.hypot(eye.x - head.x, eye.z - head.z) || 1
    room.look([head.x + ((eye.x - head.x) / length) * 0.4, 1.6, head.z + ((eye.z - head.z) / length) * 0.4], [head.x, head.y, head.z])
    frames(2)
    heard()
    expect(play.kick('front')).toBe(true)
    frames(60)
    expect(play.fight.groundKicks.landed).toBe(1)
    expect(hits(heard())).toEqual(['kick_hit'])
  }, 300000)

  it('the two of a bout are heard: swings and hits', async () => {
    const { play, frames, room } = await open()
    frames(30)
    expect(play.toggleBout()).toBe(true)
    const ids = new Set<string>()
    frames(3600, () => {
      for (const id of room.bodySoundsPlayed) ids.add(id)
      return ids.has('punch_hit_face') && ids.has('punch_swing')
    })
    expect([...ids]).toContain('punch_swing')
    expect([...ids]).toContain('punch_hit_face')
  }, 600000)
})

describe('the sound of a blow thrown by the room\'s own click', () => {
  it('after a miss, a punch on a body with a wall behind it sounds the body alone; the wall sounds only when it is met', async () => {
    const { room, play, frames, standAt, heard, click, bodyOf } = await open()
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    room.setTool('hand')
    frames(60)
    const near = play.strikeReach('punch_right') - 0.1
    const body = bodyOf(id)
    // the control, away from every body: the wall the click meets sounds
    const away: [number, number] = [body.x, body.z + 6]
    room.spawn('back_wall', [away[0], 0, away[1]], 0)
    room.look([away[0], 1.4, away[1] + 0.6], [away[0], 1.4, away[1]])
    frames(60)
    heard()
    click()
    frames(120)
    expect(hits(heard())).toEqual(['punch_hit_object'])

    // the air: nothing within reach of the room or of a body
    room.look([away[0], 1.6, away[1] + 3], [away[0], 3, away[1] + 6])
    frames(60)
    heard()
    click()
    frames(120)
    expect(heard()).toEqual(['punch_swing'])

    room.spawn('back_wall', [body.x - Math.sin(body.yaw) * 0.12, 0, body.z - Math.cos(body.yaw) * 0.12], body.yaw)
    standAt(id, near)
    frames(120)
    heard()
    const hitsBefore = play.fight.hits
    click()
    frames(120)
    expect(play.fight.hits).toBe(hitsBefore + 1)
    expect(hits(heard())).toEqual(['punch_hit_face'])
  }, 300000)

  it('is silent until the fist reaches its contact', async () => {
    const { room, play, frames, standAt, heard, click } = await open()
    const id = 'average_f'
    expect(play.cast(id, 'untrained')).toBe(true)
    room.setTool('hand')
    frames(60)
    standAt(id, play.strikeReach('punch_right') - 0.1)
    frames(120)
    heard()
    const before = play.fight.contacts
    click()
    const early: string[] = []
    frames(120, () => {
      if (play.fight.contacts > before) return true
      early.push(...heard())
      return false
    })
    expect(play.fight.contacts).toBe(before + 1)
    expect(hits(early)).toEqual([])
    frames(3)
    expect(hits(heard())).toEqual(['punch_hit_face'])
  }, 300000)

  it('a punch to the body of one of the pair sounds', async () => {
    const { room, play, frames, heard, click } = await open()
    room.setTool('hand')
    frames(60)
    const near = play.strikeReach('punch_right') - 0.1
    let sounded = false
    for (let i = 0; i < 10 && !sounded; i++) {
      const [mine, partner] = play.pair!.bodies
      // from the side away from the partner, so the one in front is this body
      const dx = mine!.place.x - partner!.place.x
      const dz = mine!.place.z - partner!.place.z
      const length = Math.hypot(dx, dz) || 1
      room.look([mine!.place.x + (dx / length) * near, 1.6, mine!.place.z + (dz / length) * near], [mine!.place.x, 0.9, mine!.place.z])
      frames(2)
      const before = play.fight.hits
      heard()
      click()
      frames(60)
      const now = heard()
      if (play.fight.hits > before) {
        expect(now).toContain('punch_hit_body')
        sounded = true
      }
      frames(60)
    }
    expect(sounded).toBe(true)
  }, 300000)

  it('a staged punch of the pair sounds its swing and its hit once each', async () => {
    const { play, frames, heard } = await open()
    frames(60)
    let entry = 0
    let asked: string[] = []
    let found: string[] | null = null
    const read = (): boolean => {
      const pair = play.pair
      const now = heard()
      if (!pair) return false
      if (pair.entry !== entry) {
        if (asked.some((id) => id.startsWith('punch_'))) found = asked
        entry = pair.entry
        asked = []
      }
      asked.push(...now)
      return found !== null
    }
    // the stagings are solved off the frame: they arrive between the frames
    for (let i = 0; i < 400 && !found; i++) {
      await play.ready()
      frames(20, read)
    }
    expect([...found!].sort()).toEqual(['punch_hit_face', 'punch_swing'])
  }, 600000)
})

describe('the sounds of a staged blow', () => {
  it('reads the track once and asks where the bodies are only when it sounds', () => {
    const asked: string[] = []
    const blows = createBlowSounds(() => ({ swing: () => void asked.push('swing'), hit: () => void asked.push('hit') }))
    const track = {}
    let skillReads = 0
    let placed = 0
    for (let frame = 0; frame <= 120; frame++) {
      const local = frame / 60
      blows.staged(track, { strike: 'jab', local, get skill() { skillReads++; return 'trained' as const }, attacker: 0, target: 1, placeOf: (who: number) => (placed++, [who, 1.5, 0]) }, 0.5)
    }
    expect(asked).toEqual(['swing', 'hit'])
    expect(skillReads).toBe(1)
    expect(placed).toBe(2)
  })
})
