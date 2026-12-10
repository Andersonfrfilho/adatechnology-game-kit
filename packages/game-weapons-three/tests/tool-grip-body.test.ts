import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

// A blade or a tool held in one hand in third person (`BODY_HOLD.toolGrip`, scaled by the body's arm reach) rests ahead of the body and off the right hip, held and through its blows: no
// vertex of it goes into the trunk or a leg, with a grown body and with a 1.60 m body whose arms are shorter still (owner's review, 2026-12-01: the machete's handle 9 mm into the hip).

type Body = { readonly name: string; readonly heightMetres?: number; readonly arm: number }
const BODIES: readonly Body[] = [
  { name: 'grown body', arm: 1 },
  { name: 'short body', heightMetres: 1.6, arm: 0.92 },
]
const BARE = new Set(['hand', 'kick', 'shove', 'fists'])
const TWO_HANDED = new Set(MELEE_FAMILIES.filter((family) => family.id === 'bat_swing' || family.id === 'two_hand_swing').flatMap((family) => family.weapons))
const ids = [...arsenal.weapons.values()].filter((def) => (def.action.kind === 'melee' || def.action.kind === 'tool') && !BARE.has(def.id) && !TWO_HANDED.has(def.id)).map((def) => def.id)
/** How deep (m) a vertex may go into a mesh of the body, measured in its box shrunk by a fifth on each side (the box of a rounded mesh is mostly air at its edges). */
const INTO_BODY = 0.005
const SHRINK = 0.2

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

type Avatar = ReturnType<typeof createPlayerAvatar>

/** Shortens the body's arms (upper arm and forearm) to `arm` of their length, as a body built with shorter arms. */
const shortenArms = (avatar: Avatar, arm: number): void => {
  for (const [index, side] of [[1, 'R'], [0, 'L']] as const) {
    const elbow = avatar.rig.arms[index]!.el as unknown as THREE.Object3D
    elbow.position.multiplyScalar(arm)
    elbow.getObjectByName(`hand_group_${side}`)?.position.multiplyScalar(arm)
    elbow.getObjectByName(`hand_${side}`)?.position.multiplyScalar(arm)
  }
}

/** The meshes of the trunk (the upper body without its arms and head) and of the legs. */
const bodyMeshes = (avatar: Avatar): THREE.Mesh[] => {
  const skip = new Set<THREE.Object3D>([avatar.rig.headG as unknown as THREE.Object3D, ...avatar.rig.arms.map((arm) => arm.g as unknown as THREE.Object3D)])
  const meshes: THREE.Mesh[] = []
  const walk = (node: THREE.Object3D): void => {
    if (skip.has(node)) return
    if ((node as THREE.Mesh).isMesh && node.visible) meshes.push(node as THREE.Mesh)
    for (const child of node.children) walk(child)
  }
  walk(avatar.rig.upper as unknown as THREE.Object3D)
  for (const leg of avatar.rig.legs) walk(leg.g as unknown as THREE.Object3D)
  return meshes
}

/** How deep (m, world) the tool's vertices go into the shrunk local box of any of the body's meshes, the tool moved by `shift` (from its grip to where the arm put the palm). */
const depthIntoBody = (room: TestRoom, meshes: readonly THREE.Mesh[], shift: THREE.Vector3): number => {
  const tool = room.scene.getObjectByName('weapon-in-hand')
  if (!tool) return 0
  tool.updateWorldMatrix(true, true)
  const points: THREE.Vector3[] = []
  tool.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).add(shift))
  })
  let deepest = 0
  const local = new THREE.Vector3()
  for (const mesh of meshes) {
    mesh.geometry.computeBoundingBox()
    const box = mesh.geometry.boundingBox!.clone()
    const size = box.getSize(new THREE.Vector3())
    box.expandByVector(size.multiplyScalar(-SHRINK))
    if (box.isEmpty()) continue
    const scale = mesh.getWorldScale(new THREE.Vector3())
    const inverse = mesh.matrixWorld.clone().invert()
    for (const point of points) {
      local.copy(point).applyMatrix4(inverse)
      if (!box.containsPoint(local)) continue
      const depth = Math.min((local.x - box.min.x) * scale.x, (box.max.x - local.x) * scale.x, (local.y - box.min.y) * scale.y, (box.max.y - local.y) * scale.y, (local.z - box.min.z) * scale.z, (box.max.z - local.z) * scale.z)
      deepest = Math.max(deepest, depth)
    }
  }
  return deepest
}

const measure = (id: string, body: Body): { depth: number; frame: string } => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false, ...(body.heightMetres ? { heightMetres: body.heightMetres } : {}) })
  if (body.arm !== 1) shortenArms(avatar, body.arm)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  const meshes = bodyMeshes(avatar)
  const worst = { depth: 0, frame: '' }
  const group = (avatar.rig.arms[1]!.el as unknown as THREE.Object3D).getObjectByName('hand_group_R')!
  const shift = new THREE.Vector3()
  const track = (frame: string): void => {
    avatar.root.updateMatrixWorld(true)
    // the tool rests where the arm put the hand: from the grip it asked for to the palm the arm reached (a palm's depth under the hand group, arm-reach `wristOf`)
    const target = room.handState().targets?.R
    const scale = (avatar.rig.arms[1]!.g as unknown as THREE.Object3D).getWorldScale(new THREE.Vector3()).y
    const palm = group.localToWorld(new THREE.Vector3(0, -0.042 * scale / group.getWorldScale(new THREE.Vector3()).y, 0))
    if (target) shift.copy(palm).sub(new THREE.Vector3(...target.position))
    else shift.set(0, 0, 0)
    const depth = depthIntoBody(room, meshes, shift)
    if (depth > worst.depth) Object.assign(worst, { depth, frame })
  }
  room.setTool(id)
  for (let i = 0; i < 60; i++) {
    room.update(1 / 60)
    if (i % 2 === 0) track(`held ${i}`)
  }
  for (let blow = 1; blow <= 2; blow++) {
    room.use()
    for (let i = 0; i < 50; i++) {
      room.update(1 / 60)
      if (i % 2 === 0) track(`blow ${blow}, frame ${i}`)
    }
  }
  return worst
}

describe('a tool in one hand in third person stays out of the body, held and through the blow', () => {
  it('the catalogue has them', () => expect(ids).toContain('machete'))

  for (const body of BODIES) {
    it.each(ids)(`${body.name}, %s: no vertex goes into the trunk or a leg`, (id) => {
      const worst = measure(id, body)
      if (process.env.TOOL_GRIP_REPORT) console.log(`TOOLGRIP ${body.name} ${id} ${(worst.depth * 1000).toFixed(1)} mm @${worst.frame}`)
      expect(worst.depth, `${id} goes ${(worst.depth * 1000).toFixed(1)} mm into the body at ${worst.frame}`).toBeLessThanOrEqual(INTO_BODY)
    }, 120000)
  }
})
