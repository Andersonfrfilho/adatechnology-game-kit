/**
 * Third person, through a whole blow of every melee family, right- and left-handed: the tool never goes into the head or through the trunk or a leg. The strike sheets (2026-12-09)
 * showed the two-hand axe's head through the face in the windup (7.8 cm into the head at frame 6) and its haft through the head; the windup and the recovery are drawn from the
 * table with nothing that kept the tool off the body. Measured as melee-grip measures it (the middle of the head's box, the middle of the trunk's and the legs' meshes).
 */
import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { ATTACK_CLIPS, FIRST_PERSON_CLIPS, phasesOfClip } from '@adatechnology/game-characters-people'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { MELEE_FAMILIES } from '@adatechnology/game-weapons'

import { createWeaponsTestModule } from '../src'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

/** How deep (m) the tool may go into the middle of the head or the body: none past rounding. */
const CLEAR = 0.005
/** Frames of a blow measured from the press: past the longest family blow and back toward rest. */
const BLOW_FRAMES = 50

const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/** How deep (m) the tool's vertices go into the middle of the trunk's and the legs' meshes (their outer fifth on each side is cloth): the tool does not pass through the body. */
const depthIntoBody = (room: TestRoom, meshes: readonly THREE.Mesh[]): number => {
  const tool = room.scene.getObjectByName('weapon-in-hand')
  if (!tool || meshes.length === 0) return 0
  tool.updateWorldMatrix(true, true)
  const parts = meshes.map((mesh) => {
    mesh.geometry.computeBoundingBox()
    const box = (mesh.geometry.boundingBox ?? new THREE.Box3()).clone()
    const shrink = box.getSize(new THREE.Vector3()).multiplyScalar(0.2)
    return { inverse: mesh.matrixWorld.clone().invert(), box: new THREE.Box3(box.min.clone().add(shrink), box.max.clone().sub(shrink)), scale: new THREE.Vector3().setFromMatrixScale(mesh.matrixWorld) }
  })
  let deepest = 0
  const point = new THREE.Vector3()
  const local = new THREE.Vector3()
  tool.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      for (const part of parts) {
        local.copy(point).applyMatrix4(part.inverse)
        if (!part.box.containsPoint(local)) continue
        const { min, max } = part.box
        deepest = Math.max(deepest, Math.min((local.x - min.x) * part.scale.x, (max.x - local.x) * part.scale.x, (local.y - min.y) * part.scale.y, (max.y - local.y) * part.scale.y, (local.z - min.z) * part.scale.z, (max.z - local.z) * part.scale.z))
      }
    }
  })
  return deepest
}

/** How deep (m) the tool's vertices go into the middle of the head's box (its outer tenth on each side is hair and ears). */
const depthIntoHead = (room: TestRoom, head: THREE.Box3): number => {
  const centre = head.getCenter(new THREE.Vector3())
  const half = head.getSize(new THREE.Vector3()).multiplyScalar(0.4)
  const tool = room.scene.getObjectByName('weapon-in-hand')
  if (!tool) return 0
  tool.updateWorldMatrix(true, true)
  let deepest = 0
  const point = new THREE.Vector3()
  tool.traverse((node) => {
    const mesh = node as THREE.Mesh
    const position = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined
    if (!position) return
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).sub(centre)
      deepest = Math.max(deepest, Math.min(half.x - Math.abs(point.x), half.y - Math.abs(point.y), half.z - Math.abs(point.z)))
    }
  })
  return deepest
}

type Worst = { head: number; body: number; frame: { head: string; body: string } }

const measure = (id: string, dominantHand: 'R' | 'L'): Worst => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] }, clips: FIRST_PERSON_CLIPS })
  const avatar = createPlayerAvatar(THREE, { phasesOfClip, cascade: false })
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: stubRenderer(), ui: false, arsenal, firstPersonArms: arms, dominantHand })
  rooms.push(room)
  expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
  room.setAvatar(toRoomAvatar(avatar, { strikeClips: ATTACK_CLIPS }))
  room.setCameraMode('third')
  room.look([0, 1.7, 5], [0, 1.6, -11])
  // the head's meshes, and the trunk's and the legs' (not the arms, which hold the tool)
  const headBox = (): THREE.Box3 => {
    const box = new THREE.Box3()
    ;(avatar.rig.headG as unknown as THREE.Object3D).traverse((node) => {
      const mesh = node as THREE.Mesh
      if (mesh.isMesh && mesh.visible) box.union(new THREE.Box3().setFromObject(mesh, true))
    })
    return box
  }
  const skip = [...avatar.rig.arms.map((arm) => arm.g as unknown as THREE.Object3D), avatar.rig.headG as unknown as THREE.Object3D]
  const body: THREE.Mesh[] = []
  const visit = (node: THREE.Object3D): void => {
    if (skip.includes(node)) return
    const mesh = node as THREE.Mesh
    if (mesh.isMesh && mesh.visible) body.push(mesh)
    node.children.forEach(visit)
  }
  visit(avatar.rig.upper as unknown as THREE.Object3D)
  avatar.rig.legs.forEach((leg) => visit(leg.g as unknown as THREE.Object3D))
  room.setTool(id)
  for (let i = 0; i < 60; i++) room.update(1 / 60)
  const worst: Worst = { head: 0, body: 0, frame: { head: '', body: '' } }
  room.use()
  for (let i = 0; i < BLOW_FRAMES; i++) {
    room.update(1 / 60)
    avatar.root.updateMatrixWorld(true)
    const head = depthIntoHead(room, headBox())
    if (head > worst.head) {
      worst.head = head
      worst.frame.head = `frame ${i}`
    }
    const into = depthIntoBody(room, body)
    if (into > worst.body) {
      worst.body = into
      worst.frame.body = `frame ${i}`
    }
  }
  return worst
}

const ids = [...new Set(MELEE_FAMILIES.flatMap((family) => family.weapons))].filter((id) => arsenal.weapons.has(id))

/**
 * The cases still known to put the tool into the head or the body (m, the deepest frame rounded up to the millimetre), measured 2026-12-09 with the body's head and trunk fed to the
 * table (§12.11): the overhead windups (frames 3 and 4), the right baton through the trunk at frame 1, and the left bats' recovery (frame 34). A list that only shrinks: a case outside it fails past `CLEAR`, a case in it fails
 * past its depth, and a case in it that now clears fails too, until it is taken off.
 */
const KNOWN: Readonly<Record<string, { readonly head?: number; readonly body?: number }>> = {
  'R meat_cleaver': { head: 0.017 },
  'R police_baton': { head: 0.068, body: 0.053 },
  'R baseball_bat': { head: 0.032 },
  'R nail_bat': { head: 0.097 },
  'R iron_pipe': { head: 0.02 },
  'R crowbar': { head: 0.079 },
  'R sledgehammer': { head: 0.056 },
  'R axe': { head: 0.038 },
  'R pickaxe': { head: 0.035 },
  'R katana': { head: 0.051 },
  'L baseball_bat': { head: 0.032 },
  'L nail_bat': { head: 0.071 },
  'L crowbar': { head: 0.057 },
  'L sledgehammer': { head: 0.048 },
  'L pickaxe': { head: 0.01 },
  'L katana': { head: 0.032 },
}

/** Fails past the ledger's depth (or `CLEAR` off it), and for a ledger case that now clears. */
const expectClear = (what: 'head' | 'body', depth: number, frame: string, known: number | undefined): void => {
  expect(depth, `into the ${what === 'head' ? 'head' : 'trunk or a leg'} (${frame})`).toBeLessThan(known ?? CLEAR)
  if (known !== undefined) expect(depth, `clears the ${what} now: take it off KNOWN`).toBeGreaterThanOrEqual(CLEAR)
}

for (const dominantHand of ['R', 'L'] as const) {
  const handed = dominantHand === 'R' ? 'right-handed' : 'left-handed'
  describe(`third person, ${handed}: through a blow the tool stays out of the head and the body`, () => {
    it('the families have tools', () => expect(ids.length).toBeGreaterThan(15))
    it.each(ids)(`third person, ${handed}, %s`, (id) => {
      const w = measure(id, dominantHand)
      const known = KNOWN[`${dominantHand} ${id}`]
      expectClear('head', w.head, w.frame.head, known?.head)
      expectClear('body', w.body, w.frame.body, known?.body)
    }, 120000)
  })
}

it('every known case is a tool of the families, in a hand', () => {
  for (const key of Object.keys(KNOWN)) {
    const [hand, id] = key.split(' ')
    expect(['R', 'L']).toContain(hand)
    expect(ids).toContain(id)
  }
})
