import { skeleton as pure } from '@adatechnology/game-characters'
import type { ModuleHost } from '@adatechnology/game-contracts'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { expect } from 'vitest'

import type { MannequinAvatar } from '../../src/avatar/mannequin-avatar'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../../src/testing'
import { CHILD_PRESET } from './mannequin-row'
import { roomPhysics, suiteRoomPhysics } from '../support/room-physics'

/** The bench of the player's punches: the play mode of the test room, a body to stand at, and a punch run to its contact. */

export type Vec = readonly [number, number, number]

/** `perTest`: a bench opened inside a test, whose physics world is freed when that test ends (a file that opens one a case runs the engine out of memory else); left out, it lasts to the end of the file. `falls`: the room is told of the player's falls and shoves, as by the page. `groinKick`: the area's own rule of who may kick whom there. `still`: the room's walk is not given, so no blow steps. `clinch`: false, nobody grabs the player. */
export const openPunchBench = async ({ perTest = false, falls = false, still = false, clinch = true, groinKick }: { readonly perTest?: boolean; readonly falls?: boolean; readonly still?: boolean; readonly clinch?: boolean; readonly groinKick?: pure.GroinKickRule } = {}) => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  const room = createTestRoom({ physics: perTest ? roomPhysics() : suiteRoomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
  let before: RoomAvatar | null = null
  const module = createMannequinTestModule({
    aimReadout: true,
    clinch,
    ...(groinKick && { groinKick }),
    child: CHILD_PRESET,
    playerAvatar: {
      set: (avatar) => {
        before ??= room.avatar
        room.setAvatar(avatar as unknown as RoomAvatar)
      },
      clear: () => room.setAvatar(before),
      struck: (hit) => room.strikePlayer(hit),
      ...(falls ? { knocked: (knock) => room.knockOutPlayer(knock), stood: () => room.standPlayer(), shoved: (shove) => room.shovePlayer(shove) } : {}),
      // the room's own walk, as the page gives it: the step of a blow (`strideStrikes`) moves the player by it
      ...(still ? {} : { view: room.viewControl }),
    },
  })
  // the room as a module sees it: what a test puts in the way (`addBlocker`)
  let host: ModuleHost | null = null
  expect(room.loadModule({ id: 'probe', name: 'Probe', group: 'Test', items: () => [], attach: (given) => ((host = given), () => undefined) }).problems).toEqual([])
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
  const avatar = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
  const bodyOf = (id: string) => play.others.find((other) => other.id === id && !other.pair)!
  const posedOf = (id: string): pure.PosedSkeleton => {
    const { skeleton } = play.npcOf(id)!
    const posed = pure.createPosedSkeleton(skeleton)
    pure.poseSkeleton(skeleton, play.shownPoseOf(id)!, posed)
    return posed
  }
  const toWorld = (id: string, x: number, y: number, z: number): Vec => {
    const { x: bx, z: bz, yaw } = bodyOf(id)
    return [bx + x * Math.cos(yaw) + z * Math.sin(yaw), y, bz - x * Math.sin(yaw) + z * Math.cos(yaw)]
  }
  /** The pelvis of body `id` over the floor (x, z), off its mesh in the scene: a body down is placed on the floor after its pose (`placeGroundFrame`), so its pose alone (`posedOf`) has it up to 14 cm off. */
  const pelvisDrawn = (id: string): readonly [number, number] => {
    const { x, z } = room.scene.getObjectByName(`play-${id}`)!.getObjectByName('pelvis')!.getWorldPosition(new THREE.Vector3())
    return [x, z]
  }
  /** `posedOf` a body down, moved to where its mesh is drawn: from the first frame of a fall the floor holds it by its feet, not by its place (`pelvisDrawn`). */
  const laidOf = (id: string): pure.PosedSkeleton => {
    const posed = posedOf(id)
    const { x, z, yaw } = bodyOf(id)
    const at = room.scene.getObjectByName(`play-${id}`)!.getObjectByName('pelvis')!.getWorldPosition(new THREE.Vector3())
    const pelvis = play.npcOf(id)!.skeleton.index.get('pelvis')! * 3
    const dx = at.x - x, dz = at.z - z
    const local = [dx * Math.cos(yaw) - dz * Math.sin(yaw), at.y, dx * Math.sin(yaw) + dz * Math.cos(yaw)]
    const by = local.map((v, c) => v - posed.position[pelvis + c]!)
    for (const points of [posed.position, posed.end]) for (let k = 0; k < points.length; k++) points[k] = points[k]! + by[k % 3]!
    return posed
  }
  /** The middle of `region` on the side of the body its front shows, from the body's own measures (not from the aim's module). */
  const placeOf = (id: string, region: pure.AimRegion): Vec => {
    const { skeleton } = play.npcOf(id)!
    const posed = posedOf(id)
    const joint = (name: string): Vec => {
      const j = skeleton.index.get(name)! * 3
      return [posed.position[j]!, posed.position[j + 1]!, posed.position[j + 2]!]
    }
    const { torso } = skeleton.measures.sections
    const shell = pure.interaction.bodyShellOf(skeleton)
    const out = new Float64Array(6)
    const on = (height: number, across: number): Vec => {
      pure.interaction.frontPoint(shell, posed, height, across, out)
      return toWorld(id, out[0]!, out[1]!, out[2]!)
    }
    const [x, y, z] = region === 'neck' ? joint('neck') : region === 'head' ? joint('eyeL') : joint(region === 'upperArmL' ? 'shoulderL' : 'shoulderR')
    if (region === 'pelvis') return on(torso.hips.height, 0)
    if (region.startsWith('thigh') || region.startsWith('shin')) {
      const side = region.slice(-1)
      const [a, b] = region.startsWith('thigh') ? [joint(`hip${side}`), joint(`knee${side}`)] : [joint(`knee${side}`), joint(`ankle${side}`)]
      return toWorld(id, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)
    }
    if (region === 'head') return toWorld(id, 0, y - 0.03, z)
    if (region === 'neck') return toWorld(id, x, y + 0.03, z)
    if (region === 'stomach') return on(torso.underbust.height + 0.4 * (torso.waist.height - torso.underbust.height), 0)
    if (region === 'ribsL' || region === 'ribsR') return on(torso.underbust.height, region === 'ribsL' ? 0.85 : -0.85)
    if (region === 'chest') return on(torso.underbust.height + 0.9 * (torso.chest.height - torso.underbust.height), 0)
    return toWorld(id, x * 1.2, y - 0.1, z)
  }
  /** The player `at` metres from body `id`, `round` degrees round it from its front, looking at `to`; the eyes at `eye` metres. */
  const standAt = (id: string, at: number, to: Vec, round = 0, eye = 1.6): void => {
    const body = bodyOf(id)
    const way = body.yaw + (round * Math.PI) / 180
    room.look([body.x + Math.sin(way) * at, eye, body.z + Math.cos(way) * at], [...to])
  }
  type Parts = Parameters<typeof pure.interaction.depthIn>[5]
  const ALL_PARTS: Parts = { torso: true, head: true, arms: true }
  /** How deep a ball of `radius` at `p` (world) is in the parts of body `id` posed as `posed`. */
  const depthAt = (id: string, posed: pure.PosedSkeleton, p: Vec, parts: Parts, radius: number): number => {
    const { x, z, yaw } = bodyOf(id)
    const dx = p[0] - x, dz = p[2] - z
    return pure.interaction.depthIn(pure.interaction.bodyShellOf(play.npcOf(id)!.skeleton), posed, dx * Math.cos(yaw) - dz * Math.sin(yaw), p[1], dx * Math.sin(yaw) + dz * Math.cos(yaw), parts, radius)
  }
  /** How far a point (world) is from the skin of body `id` posed as `posed`: the radius of the ball round it that touches its head or trunk or arms. */
  const skinGap = (id: string, posed: pure.PosedSkeleton, p: Vec, parts = ALL_PARTS): number => {
    const inside = (radius: number): boolean => depthAt(id, posed, p, parts, radius) > 0
    if (inside(0)) return 0
    let low = 0, high = 1
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2
      if (inside(middle)) high = middle
      else low = middle
    }
    return high
  }
  /** How far `p` (world) is from the skin drawn of any body but the player's: the nearest triangle of its meshes. */
  const drawnGap = (p: Vec): number => {
    const at = new THREE.Vector3(...p), near = new THREE.Vector3(), local = new THREE.Vector3()
    const triangle = new THREE.Triangle(), sphere = new THREE.Sphere(), mine = new Set<THREE.Object3D>()
    avatar().root.traverse((o) => mine.add(o))
    let best = Infinity
    for (const { x, z } of play.others) {
      const root = room.scene.children.flatMap((c) => [c, ...c.children, ...c.children.flatMap((d) => d.children)]).filter((o) => !mine.has(o) && Math.hypot(o.position.x - x, o.position.z - z) < 1e-6)
      for (const body of root) {
        body.updateMatrixWorld(true)
        body.traverse((o) => {
          const mesh = o as THREE.Mesh
          if (!mesh.isMesh || !mesh.visible) return
          const position = mesh.geometry.getAttribute('position')
          mesh.geometry.computeBoundingSphere()
          if (sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld).distanceToPoint(at) > best) return
          mesh.worldToLocal(local.copy(at))
          const index = mesh.geometry.index
          for (let t = 0; t < (index ? index.count : position.count); t += 3) {
            const [a, b, c] = [0, 1, 2].map((n) => (index ? index.getX(t + n) : t + n)) as [number, number, number]
            triangle.a.fromBufferAttribute(position, a)
            triangle.b.fromBufferAttribute(position, b)
            triangle.c.fromBufferAttribute(position, c)
            triangle.closestPointToPoint(local, near)
            best = Math.min(best, near.applyMatrix4(mesh.matrixWorld).distanceTo(at))
          }
        })
      }
    }
    return best
  }
  const knuckleOf = (hand: 'L' | 'R'): Vec => {
    avatar().root.updateMatrixWorld(true)
    const at = avatar().mannequin.nodes.get(`middleMCP${hand}`)!.getWorldPosition(new THREE.Vector3())
    return [at.x, at.y, at.z]
  }
  /** The finger joints of the closed fist of `hand` (world), and how thick a finger is round them. */
  const fingersOf = (hand: 'L' | 'R') => {
    const { mannequin, skeleton, root } = avatar()
    root.updateMatrixWorld(true)
    const names = ['index', 'middle', 'ring', 'little'].flatMap((name) => [`${name}MCP${hand}`, `${name}PIP${hand}`, `${name}DIP${hand}`])
    return { joints: names.map((id) => mannequin.nodes.get(id)!.getWorldPosition(new THREE.Vector3()).toArray() as Vec), thick: skeleton.measures.sections.hand.fingerBreadth / 2 }
  }
  /** How far the closed fist of `hand` is from the skin drawn: its nearest finger joint, by the finger's own thickness (0: it touches). A fist that arrives at a slant touches with the fingers, its middle knuckle still off. */
  const fistGap = (hand: 'L' | 'R'): number => {
    const { joints, thick } = fingersOf(hand)
    return Math.max(0, Math.min(...joints.map(drawnGap)) - thick)
  }
  /** The part of body `id` the closed fist of `hand` is nearest to, and how deep its fingers are in the body, metres (its shell of capsules, up to some centimetres under the skin drawn). */
  const fistOn = (id: string, hand: 'L' | 'R'): { readonly part: 'head' | 'torso' | 'arms'; readonly depth: number } => {
    const { joints, thick } = fingersOf(hand)
    const posed = play.npcOf(id)?.kick.down ? laidOf(id) : posedOf(id)
    const gaps = (['head', 'torso', 'arms'] as const).map((part) => ({ part, gap: Math.min(...joints.map((p) => skinGap(id, posed, p, { [part]: true }))) }))
    return { part: gaps.reduce((a, b) => (b.gap < a.gap ? b : a)).part, depth: Math.max(0, ...joints.map((p) => depthAt(id, posed, p, ALL_PARTS, thick))) }
  }
  /** The region the mark on the screen shows now, null with nobody in reach. The page keeps the line of every bench opened in the file: this one's is the last. */
  const marked = (): string | null => [...document.querySelectorAll<HTMLElement>('[data-testid="mannequin-aim"]')].at(-1)?.dataset['region'] || null
  let seen = 0
  const heard = (): string[] => {
    const all = room.bodySoundsPlayed
    const fresh = all.slice(Math.min(seen, all.length))
    seen = all.length
    return fresh.filter((id) => !id.endsWith('_swing'))
  }
  /** The body back to fresh, its reaction over and its hands down (the player steps away from it). */
  const rested = (id: string): void => {
    standAt(id, 3.4, placeOf(id, 'chest'))
    frames(900, () => play.npcOf(id)!.hurt === null && play.npcOf(id)!.armed < 0.05 && play.fight.reacting.length === 0 && avatar().fight.state === 'off')
    play.fightVitals(id)?.reset()
    play.fightVitals('player')?.reset()
  }
  /** Throws `strike` as it is aimed and runs to its contact, `each` before every frame. */
  const punch = (id: string, strike: string, each?: (frame: number) => void) => {
    const { contacts, hits } = play.fight
    heard()
    expect(play.act(strike)).toBe(true)
    // at a shin the rear fist goes for the lead one
    const thrown = avatar().fight.strike!
    const hand = avatar().fight.fistOf(thrown)!.hand
    const targets = new Set<string>()
    for (let i = 0; i < 120; i++) {
      each?.(i)
      const posed = posedOf(id)
      frames(1)
      const at = play.fight.punch
      const reached = play.fight.contacts > contacts
      // on the frame of the contact a blow kept for it may already begin: its target is the next one's
      if (!reached || targets.size === 0) targets.add(at ? `${at.body}:${at.region}` : 'air')
      if (reached) {
        const knuckle = knuckleOf(hand)
        return { thrown, hand, knuckle, targets: [...targets], hit: play.fight.hits > hits, gap: skinGap(id, posed, knuckle), drawn: drawnGap(knuckle), fist: fistGap(hand), short: avatar().aimed?.shortBy ?? 0, sounds: heard() }
      }
    }
    throw new Error(`no contact of ${strike}`)
  }
  return { dom, room, module, host: host! as ModuleHost, play, frames, avatar, bodyOf, posedOf, pelvisDrawn, placeOf, standAt, rested, punch, knuckleOf, drawnGap, fistGap, fistOn, marked }
}
