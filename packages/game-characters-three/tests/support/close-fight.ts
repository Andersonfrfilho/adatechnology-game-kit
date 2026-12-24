import { skeleton as pure } from '@adatechnology/game-characters'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { expect } from 'vitest'

import type { MannequinAvatar } from '../../src/test-area/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../../src/testing'
import { CHILD_PRESET } from '../helpers/mannequin-row'
import { roomPhysics, suiteRoomPhysics } from './room-physics'

const FINGERS = ['index', 'middle', 'ring', 'little'] as const

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** The play mode with the player in front of the bodies about, and the arms measured against them from the drawn joints and skin (`mannequin-close-strikes`, `mannequin-hand-speed`). `suite`: the room lives for the whole file. */
export const openCloseFight = async (suite = false) => {
  const room = createTestRoom({ physics: suite ? suiteRoomPhysics() : roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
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
  const frames = (count: number, dt = 1 / 60): void => {
    for (let i = 0; i < count; i++) room.update(dt)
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
  /** How fast the hands of the player (or of the body `id`) go as drawn, in its own frame: each call after a frame of `dt` seconds answers the fastest of the two (m/s). */
  const handSpeed = (id?: string): ((dt: number) => number) => {
    const last = new Float64Array(6).fill(NaN)
    return (dt) => {
      const { skeleton } = id ? play.npcOf(id)! : avatar()
      let { drawn } = avatar()
      if (id) pure.poseSkeleton(skeleton, play.shownPoseOf(id)!, (drawn = pure.createPosedSkeleton(skeleton)), true)
      let fastest = 0
      for (const [k, side] of (['L', 'R'] as const).entries()) {
        const j = skeleton.index.get(`middleMCP${side}`)! * 3
        const now = drawn.position.subarray(j, j + 3)
        const way = Math.hypot(now[0]! - last[k * 3]!, now[1]! - last[k * 3 + 1]!, now[2]! - last[k * 3 + 2]!)
        if (way > fastest) fastest = way
        last.set(now, k * 3)
      }
      return fastest / dt
    }
  }
  /** The middle knuckles of the player's hand as drawn (world). */
  const knuckleOf = (side: 'L' | 'R'): readonly [number, number, number] => {
    const { skeleton, drawn, root } = avatar()
    const j = skeleton.index.get(`middleMCP${side}`)! * 3
    const [x, y, z] = [drawn.position[j]!, drawn.position[j + 1]!, drawn.position[j + 2]!]
    const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y)
    return [root.position.x + x * c + z * s, root.position.y + y, root.position.z - x * s + z * c]
  }
  return { room, play, frames, bodyOf, standAt, solidOf, knuckleOf, deepest, ownDepth, skinDepth, handSpeed, avatar }
}
