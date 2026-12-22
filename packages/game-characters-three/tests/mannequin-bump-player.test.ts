import { skeleton as pure } from '@adatechnology/game-characters'
import { WALKERS, createPedestrianFlow } from '@adatechnology/game-crowd'
import type { PedestrianBump } from '@adatechnology/game-crowd'
import { KIT_WORLD, createPhysicsLoop } from '@adatechnology/game-physics'
import { createJoltEngine } from '@adatechnology/game-physics-jolt'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { wayInFrame } from '../src/test-area/mannequin-shove'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * The player bumped (owner, 2026-12-20: "em terceira o boneco não mexe o ombro quando esbarra e girando o boneco [...] e quando correndo pior ainda, que aí pode cair; e quando tromba de costas ele
 * abre o braço"): the player's body plays the walkers' own jolt (`pure.staggerOf` of the cause `bump`: the chest turned, the shoulder of the contact back), the camera over the shoulder does not move
 * with it (the first-person view still snaps), running past the threshold it falls (the shove's fall), and a bump from behind stumbles it forward with the hands by the body.
 */

const open = () => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      shoved: (shove) => room.shovePlayer(shove),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number, each?: (frame: number) => boolean | void): number => {
    for (let i = 0; i < count; i++) {
      room.update(1 / 60)
      if (each?.(i)) return i + 1
    }
    return count
  }
  const settle = async (): Promise<void> => {
    frames(40)
    const ready = play.ready()
    frames(1)
    await ready
  }
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const joint = (id: string): readonly [number, number, number] => {
    const me = avatar()
    const i = me.skeleton.index.get(id)!
    const p = me.drawn.position
    return [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!]
  }
  /** The turn of the shoulder line about the vertical in the body's frame (degrees). */
  const shoulderYaw = (): number => {
    const l = joint('shoulderL')
    const r = joint('shoulderR')
    return (Math.atan2(l[2] - r[2], l[0] - r[0]) * 180) / Math.PI
  }
  /** A world way (x, z) that is `frame` in the player's body frame (x its left, z its front: `wayInFrame` turned back). */
  const worldOf = (frame: readonly [number, number]): readonly [number, number] => {
    const yaw = avatar().root.rotation.y
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const way: readonly [number, number] = [frame[0] * c + frame[1] * s, -frame[0] * s + frame[1] * c]
    const back = wayInFrame(way, yaw)
    expect(Math.hypot(back[0] - frame[0], back[1] - frame[1])).toBeLessThan(1e-9)
    return way
  }
  return { room, play, frames, settle, avatar, joint, shoulderYaw, worldOf }
}

const entered = async (mode: 'first' | 'third') => {
  const opened = open()
  opened.play.enter()
  await opened.settle()
  opened.room.setCameraMode(mode)
  opened.room.look([0, 1.6, 6], [0, 1.6, 0])
  opened.frames(30)
  return opened
}

describe('the player bumped', () => {
  for (const mode of ['third', 'first'] as const) {
    it(`turns the player's chest over 20 degrees in a side bump (${mode} person); the camera ${mode === 'third' ? 'does not move' : 'snaps'}`, async () => {
      const { room, play, frames, shoulderYaw, worldOf } = await entered(mode)
      const rest = shoulderYaw()
      const view = room.camera.quaternion.clone()
      // a walker brushing the player's right shoulder: thrown to its left and a little back, the trunk turned
      const kind = play.pushPlayer({ away: worldOf([0.9, -0.4]), energy: 0.12, cause: 'bump', spin: -0.45, balance: { base: 'standing', tiredness: 0 }, give: 1 })
      expect(kind).toBe('twist')
      expect(play.playerJolt).not.toBeNull()
      let most = 0
      let viewTurn = 0
      frames(60, () => {
        most = Math.max(most, Math.abs(shoulderYaw() - rest))
        viewTurn = Math.max(viewTurn, (room.camera.quaternion.angleTo(view) * 180) / Math.PI)
      })
      console.log(`bump-player: ${mode} person, the shoulders turned up to ${most.toFixed(1)} degrees, the camera ${viewTurn.toFixed(3)} degrees`)
      expect(most).toBeGreaterThan(20)
      if (mode === 'third') expect(viewTurn).toBeLessThan(0.01)
      else expect(viewTurn).toBeGreaterThan(3)
      frames(60)
      expect(play.playerJolt).toBeNull()
      expect(Math.abs(shoulderYaw() - rest)).toBeLessThan(3)
    }, 300000)
  }

  it('running into a walker past the threshold puts the player down (the shove\'s fall); walking into the same one does not', async () => {
    const { play, frames, avatar } = await entered('third')
    const yaw = Math.PI
    const towards = (speed: number): pure.Bump =>
      pure.bumpOf(
        { place: [0, 0], velocity: [Math.sin(yaw) * speed, Math.cos(yaw) * speed], yaw, mass: avatar().skeleton.measures.mass },
        { place: [0.1, -0.5], velocity: [0, 1.4], yaw: 0, mass: 75 },
      )
    const pushOf = (bump: pure.Bump) => {
      const r = bump.a
      const length = Math.hypot(r.kick[0], r.kick[1])
      return { away: [r.kick[0] / length, r.kick[1] / length] as const, energy: r.request.energy, cause: 'bump' as const, spin: r.request.spin, balance: r.request.balance, give: r.request.give }
    }
    const walking = pushOf(towards(1.4))
    expect(play.pushPlayer(walking)).not.toBe('fall')
    frames(150)
    const running = towards(4.5)
    expect(running.a.request.balance.base).toBe('one-leg')
    expect(play.pushPlayer(pushOf(running))).toBe('fall')
    let down = false
    frames(240, () => (down = play.playerDown !== null))
    console.log(`bump-player: running at 4.5 m/s into a walker: ${running.a.outcome.kind} (ratio ${running.a.outcome.ratio.toFixed(2)}), the walker ${running.b.outcome.kind}; the player down: ${down}`)
    expect(down).toBe(true)
  }, 300000)

  /** A walker `walker` m/s into the back of the player going `player` m/s where its body faces (`pure.bumpOf` with the street's speeds), as the street hands it to the player. */
  const fromBehind = (avatar: () => MannequinAvatar, walker: number, player: number) => {
    const yaw = avatar().root.rotation.y
    const front: readonly [number, number] = [Math.sin(yaw), Math.cos(yaw)]
    const bump = pure.bumpOf(
      { place: [-front[0] * 0.45 + front[1] * 0.04, -front[1] * 0.45 - front[0] * 0.04], velocity: [front[0] * walker, front[1] * walker], yaw, mass: 75 },
      { place: [0, 0], velocity: [front[0] * player, front[1] * player], yaw, mass: avatar().skeleton.measures.mass },
    )
    const r = bump.b
    const length = Math.hypot(r.kick[0], r.kick[1])
    return { bump, push: { away: [r.kick[0] / length, r.kick[1] / length] as const, energy: r.request.energy, cause: 'bump' as const, spin: r.request.spin, balance: r.request.balance, give: r.request.give } }
  }
  /** The hands over `count` frames while `playing()`: the most a wrist is out from its hip, up toward its shoulder and behind it (metres), and the frames seen. */
  const handsOver = (frames: (count: number, each?: (frame: number) => boolean | void) => number, joint: (id: string) => readonly [number, number, number], playing: () => boolean, count: number) => {
    let out = 0
    let up = -Infinity
    let back = -Infinity
    let seen = 0
    frames(count, () => {
      if (!playing()) return
      seen++
      for (const side of ['L', 'R']) {
        const wrist = joint(`wrist${side}`)
        const shoulder = joint(`shoulder${side}`)
        out = Math.max(out, Math.abs(wrist[0] - joint(`hip${side}`)[0]))
        up = Math.max(up, wrist[1] - shoulder[1])
        back = Math.max(back, shoulder[2] - wrist[2])
      }
    })
    return { out, up, back, seen }
  }

  it('a walker at 1.6 m/s into the back of the player walking at 1.0 (the street\'s speeds): a jolt in the back, the hands under the shoulders and by the body, never open', async () => {
    const { play, frames, joint, avatar } = await entered('third')
    const { bump, push } = fromBehind(avatar, 1.6, 1.0)
    expect(bump.b.request.balance.base).toBe('turned')
    const kind = play.pushPlayer(push)
    expect(kind).toBe(bump.b.outcome.kind)
    expect(kind).toBe('twist')
    const hands = handsOver(frames, joint, () => play.playerJolt !== null, 60)
    console.log(`bump-player: walker 1.6 into the back of the player at 1.0: ${kind} (ratio ${bump.b.outcome.ratio.toFixed(2)}), ${hands.seen} frames: the wrists at most ${(hands.out * 100).toFixed(1)} cm out, ${(hands.up * 100).toFixed(1)} cm from the shoulder's height, ${(hands.back * 100).toFixed(1)} cm behind`)
    expect(hands.seen).toBeGreaterThan(20)
    expect(hands.out).toBeLessThanOrEqual(0.25)
    expect(hands.up).toBeLessThan(-0.2)
    // the trunk is thrown forward before the arms follow (the overlap: the arms 50 ms after the thoracic), so the hands trail a little behind the shoulder joint for a few frames: never past the
    // back of the chest (about 10 cm behind the joint), never out
    expect(hands.back).toBeLessThan(0.1)
  }, 300000)

  it('a walker at 1.4 m/s into the back of the player standing: it stumbles forward in steps with the hands by the body, the arms never open', async () => {
    const { play, frames, joint, avatar } = await entered('third')
    const { bump, push } = fromBehind(avatar, 1.4, 0)
    const kind = play.pushPlayer(push)
    expect(kind).toBe(bump.b.outcome.kind)
    expect(kind).toBe('stagger')
    const hands = handsOver(frames, joint, () => play.playerStumble !== null, 150)
    console.log(`bump-player: walker 1.4 into the back of the player standing: ${kind} (ratio ${bump.b.outcome.ratio.toFixed(2)}), ${hands.seen} frames stumbling: the wrists at most ${(hands.out * 100).toFixed(1)} cm out, ${(hands.up * 100).toFixed(1)} cm from the shoulder's height, ${(hands.back * 100).toFixed(1)} cm behind`)
    expect(hands.seen).toBeGreaterThan(20)
    expect(hands.out).toBeLessThanOrEqual(0.25)
    expect(hands.up).toBeLessThan(-0.2)
    expect(hands.back).toBeLessThan(0.05)
  }, 300000)

  /**
   * A pressed crowd's bump on the player as the flow makes it (game-crowd's `pedestrian-player-fall` staging: a walker at 1.6 m/s into the player's side, a body 3 cm off its other side, `crowdedGap`
   * 0.15): the flow reads the player's stumble as a fall (`packed`), and the room's own read of the same push is a stumble.
   */
  const pressedBump = async (): Promise<{ bump: PedestrianBump; yaw: number }> => {
    const world = (await createJoltEngine()).createWorld(KIT_WORLD)
    world.createBody({ shape: { kind: 'box', half: [60, 0.5, 60] }, motion: 'static', position: [0, -0.5, 0], user: -1 })
    const loop = createPhysicsLoop(world)
    const behaviour = { ...WALKERS, id: 'staged', anticipates: false, startOf: (id: number): readonly [number, number] => (id === 0 ? [0, 1.6] : [0, -0.56]), speedOf: () => 1.6, goalOf: (agent: { readonly id: number; readonly x: number; readonly z: number }): [number, number] => (agent.id === 0 ? [0, -10] : [agent.x, agent.z]) }
    const flow = createPedestrianFlow({ seed: 1, count: 2, behaviour, physics: { loop }, kinds: [{ id: 'average_m', mass: 78, radius: 0.27, speed: [1.6, 1.6], share: 1 }], numbers: { separationPush: 0, distractedChance: 1, distracted: [100, 100], attentionEvery: [0.01, 0.01], crowdedGap: 0.15 } })
    Object.assign(flow.agents[1]!, { cruise: 0, vx: 0, vz: 0 })
    const yaw = Math.PI / 2
    try {
      for (let f = 0; f < 120; f++) {
        flow.setExternal({ x: 0, z: 0, vx: 0, vz: 0, yaw, mass: 72, radius: 0.22, skin: 0.02 })
        loop.step(1 / 60)
        for (const bump of flow.step(1 / 60)) if (bump.b === 'player' && !bump.chain) return { bump, yaw }
      }
      throw new Error('no bump on the player')
    } finally {
      flow.dispose()
      world.dispose()
    }
  }

  it('a pressed crowd\'s bump the flow reads as a fall puts the player down in the room (its own read is a stumble); without the flow\'s verdict it stumbles', async () => {
    const { bump, yaw } = await pressedBump()
    const reaction = bump.bump.b
    expect(reaction.outcome.kind).toBe('fall')
    const length = Math.hypot(reaction.kick[0], reaction.kick[1])
    const pushOf = (me: MannequinAvatar, flowKind?: pure.BumpKind) => {
      // the push as the street hands it (`playerBumped`), turned so it meets the room's body where it met the flow's
      const turn = me.root.rotation.y - yaw
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      const x = reaction.kick[0] / length
      const z = reaction.kick[1] / length
      return { away: [x * c + z * s, -x * s + z * c] as const, energy: reaction.request.energy, cause: 'bump' as const, spin: reaction.request.spin, balance: reaction.request.balance, give: reaction.request.give, ...(flowKind ? { flowKind } : {}) }
    }
    const alone = await entered('third')
    const without = alone.play.pushPlayer(pushOf(alone.avatar()))
    const opened = await entered('third')
    const kind = opened.play.pushPlayer(pushOf(opened.avatar(), reaction.outcome.kind))
    console.log(`bump-player: pressed crowd, the flow ${reaction.outcome.kind}; the room without its verdict ${without}, with it ${kind}`)
    expect(without).toBe('stagger')
    expect(kind).toBe('fall')
  }, 300000)
})
