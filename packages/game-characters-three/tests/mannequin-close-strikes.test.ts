import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

/**
 * Blows from too near (owner, 2026-12-22: "se eu chego muito perto o soco atravessa, em vez de ser golpes curtos"; the same day, in third person: the arm goes through the body). Every frame of each blow
 * the player's whole arm (upper arm, forearm, palm, fingers and thumb, with their skin) is measured against the head and the trunk of the body in front, and against its own other arm, from the drawn
 * joints; at the contact and just after it, the vertices of the drawn skin too. Both views, and an aim on the face and one on the shoulder.
 */
/** How deep the arm may be, metres: at the contact; in any frame (an arm folds in a frame or two, it does not leap); and for longer than `BRIEF` frames in a row. */
const AT_CONTACT = 0.03
const EVER = 0.06
const LASTING = 0.035
const BRIEF = 3
/** The body's own two arms in each other, metres (the giving arm is a frame behind the striking one in a chain). */
const OWN = 0.01
/** The deepest vertex of the drawn skin of the arm at the contact and just after it, metres (the skin bulges past the capsules of the joints by about a centimetre). */
const SKIN = 0.04

const FINGERS = ['index', 'middle', 'ring', 'little'] as const
const BLOWS = ['jab', 'punch_right', 'hook', 'uppercut'] as const

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

const open = async () => {
  const room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  const play = module.play!
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) room.update(1 / 60)
  }
  play.enter('average_m')
  frames(40)
  const ready = play.ready()
  frames(1)
  await ready
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const standAt = (id: string, at: number, height: number, side: number): void => {
    const body = bodyOf(id)
    const c = Math.cos(body.yaw), s = Math.sin(body.yaw)
    room.look([body.x + s * at, 1.6, body.z + c * at], [body.x + c * side, height, body.z - s * side])
  }
  /** How deep a ball at a world point is in the head and the trunk of the body `id` as drawn now. */
  const solidOf = (id: string): ((x: number, y: number, z: number, radius: number) => number) => {
    const { skeleton } = play.npcOf(id)!
    const shell = pure.interaction.bodyShellOf(skeleton)
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, play.shownPoseOf(id)!, posed)
    const body = bodyOf(id)
    const c = Math.cos(body.yaw), s = Math.sin(body.yaw)
    return (x, y, z, radius) => pure.interaction.depthIn(shell, posed, (x - body.x) * c - (z - body.z) * s, y, (x - body.x) * s + (z - body.z) * c, { torso: true, head: true }, radius)
  }
  /** The skin of the player's arm of `side` as balls along its segments: the world place and the radius of each. */
  const armOf = (side: 'L' | 'R'): (readonly [number, number, number, number])[] => {
    const { skeleton, drawn, root } = avatar()
    const { capsules } = pure.interaction.bodyShellOf(skeleton)
    const hand = skeleton.measures.sections.hand
    const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y)
    const o = side === 'L' ? 0 : 4
    const joint = (id: string): number => skeleton.index.get(`${id}${side}`)!
    const segments: [number, number, number, number][] = [0, 8, 16].map((k) => [capsules[k + o]!, capsules[k + o + 1]!, capsules[k + o + 2]!, capsules[k + o + 3]!])
    for (const finger of FINGERS) segments.push([joint(`${finger}MCP`), joint(`${finger}PIP`), hand.fingerBreadth / 2, hand.fingerBreadth / 2], [joint(`${finger}PIP`), joint(`${finger}DIP`), hand.fingerBreadth / 2, hand.fingerBreadth / 2])
    segments.push([joint('thumbMCP'), joint('thumbIP'), hand.thumbBreadth / 2, hand.thumbBreadth / 2])
    return segments.flatMap(([a, b, from, to]) =>
      [0, 0.25, 0.5, 0.75, 1].map((u) => {
        const [x, y, z] = [0, 1, 2].map((k) => drawn.position[a * 3 + k]! + (drawn.position[b * 3 + k]! - drawn.position[a * 3 + k]!) * u) as [number, number, number]
        return [root.position.x + x * c + z * s, root.position.y + y, root.position.z - x * s + z * c, from + (to - from) * u] as const
      }),
    )
  }
  const deepest = (id: string): number => {
    const depth = solidOf(id)
    return Math.max(...(['L', 'R'] as const).flatMap((side) => armOf(side).map(([x, y, z, radius]) => depth(x, y, z, radius))))
  }
  const ownDepth = (): number => {
    const left = armOf('L')
    let most = 0
    for (const [x, y, z, r] of armOf('R')) for (const [a, b, c, q] of left) most = Math.max(most, r + q - Math.hypot(x - a, y - b, z - c))
    return most
  }
  /** The deepest vertex of the drawn skin of the striking forearm and hand in the head and trunk of `id`. */
  const skinDepth = (id: string, side: 'L' | 'R'): number => {
    const depth = solidOf(id)
    const near = armOf(side).slice(5)
    const at = new THREE.Vector3()
    let most = 0
    avatar().root.updateMatrixWorld(true)
    avatar().root.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh || !mesh.visible) return
      const { position } = mesh.geometry.attributes
      for (let k = 0; k < (position?.count ?? 0); k++) {
        mesh.getVertexPosition(k, at).applyMatrix4(mesh.matrixWorld)
        if (!near.some(([x, y, z, r]) => Math.hypot(at.x - x, at.y - y, at.z - z) < r + 0.015)) continue
        most = Math.max(most, depth(at.x, at.y, at.z, 0))
      }
    })
    return most
  }
  return { room, play, frames, standAt, deepest, ownDepth, skinDepth, avatar }
}

const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`

describe('a blow from too near is short and stops on the skin', () => {
  it.each([
    ['third', 'elder_m', 'face', 1.55, 0],
    ['first', 'elder_m', 'face', 1.55, 0],
    ['third', 'elder_m', 'shoulder', 1.35, 0.18],
    ['third', 'tall_m', 'face', 1.6, 0],
    ['first', 'average_f', 'face', 1.45, 0],
  ] as const)(
    '%s person, %s, aimed at the %s: no arm in the body or in the other arm',
    async (view, id, _where, height, side) => {
      const { room, play, frames, standAt, deepest, ownDepth, skinDepth, avatar } = await open()
      room.setCameraMode(view)
      play.cast(id, 'untrained', 'block')
      const failures: string[] = []
      const rows: string[] = []
      for (const at of [0.5, 0.7]) {
        for (const chain of [...BLOWS.map((blow) => [blow]), BLOWS]) {
          play.fightVitals(id)?.reset()
          for (let k = 0; k < 14; k++) {
            standAt(id, at, height, side)
            frames(10)
          }
          const label = `${at} m ${chain.join('+')}`
          let [contact, ever, own, skin, lasting, run] = [0, 0, 0, 0, 0, 0]
          let sinceContact = Infinity
          const { contacts } = play.fight
          let next = 0
          play.act(chain[next++]!)
          for (let k = 0; k < 110; k++) {
            const seen = play.fight.contacts
            play.fightVitals(id)?.reset()
            play.fightVitals('player')?.reset()
            const hand = avatar().fight.fistOf(chain[next - 1]!)!.hand
            frames(1)
            const depth = deepest(id)
            sinceContact = play.fight.contacts > seen ? 0 : sinceContact + 1
            if (sinceContact === 0) contact = Math.max(contact, depth)
            if (sinceContact === 0 || sinceContact === 3) skin = Math.max(skin, skinDepth(id, hand))
            if (sinceContact === 0 && next < chain.length) play.act(chain[next++]!)
            ever = Math.max(ever, depth)
            run = depth > LASTING ? run + 1 : 0
            lasting = Math.max(lasting, run)
            own = Math.max(own, ownDepth())
          }
          rows.push(`${view} ${id} ${label}: contact ${cm(contact)}, ever ${cm(ever)}, over ${cm(LASTING)} for ${lasting} frames, own arms ${cm(own)}, drawn skin ${cm(skin)}`)
          if (play.fight.contacts - contacts !== chain.length) failures.push(`${label}: ${play.fight.contacts - contacts} contacts of ${chain.length}`)
          if (contact > AT_CONTACT || ever > EVER || lasting > BRIEF || own > OWN || skin > SKIN) failures.push(rows.at(-1)!)
        }
      }
      if (process.env.CLOSE_TABLE) console.log(rows.join('\n'))
      expect(failures).toEqual([])
    },
    900_000,
  )
})
