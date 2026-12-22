import { createTestRoom } from '@adatechnology/game-test-room'
import type { RoomAvatar } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import type { MannequinAvatar } from '../src/test-area/mannequin-avatar'
import type { MannequinPlay } from '../src/test-area/mannequin-play'
import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { CHILD_PRESET } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'
import { WARM_PLAY_MS } from './support/warm-play'

/**
 * The player felled in the first person never sees its own trunk from outside, nor into its open neck (the head is not drawn): the eye is at the head, but the view turns up 25 degrees at the
 * most and the head of a body on its back up to 77, so the view looked at the chest from 10 cm. Read as the page draws it: rays over the room's camera against the meshes of the body that
 * camera draws (their render hooks run), from the shove to a second after the body is up again.
 */

const FRAME = 1 / 60
/** Frames between two readings, and the rays over the view (across, down). */
const EVERY = 3
const RAYS = [16, 9] as const
type Hook = (renderer: unknown, scene: unknown, camera: unknown, geometry: unknown, material: unknown, group: unknown) => void
type Room = ReturnType<typeof createTestRoom>

let room: Room
let play: MannequinPlay
const body = (): MannequinAvatar => room.avatar as unknown as MannequinAvatar
const frames = (count: number): void => {
  for (let i = 0; i < count; i++) room.update(FRAME)
}
const key = (type: 'keydown' | 'keyup', code: string): void => void window.dispatchEvent(new KeyboardEvent(type, { code }))
const materialsOf = (mesh: THREE.Mesh): THREE.Material[] => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])

/** One room for every fall (a room's physics lives for one test, and entering the play mode is the dear part). */
const open = async (): Promise<void> => {
  const dom = document.createElement('canvas')
  const renderer = { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
  room = createTestRoom({ physics: roomPhysics(), THREE, container: document.body.appendChild(document.createElement('div')), locale: 'pt-BR', catalog: [], renderer, ui: false })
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
      knocked: (knock) => room.knockOutPlayer(knock),
    },
  })
  expect(room.loadModule(module as never).problems).toEqual([])
  room.openArea(MANNEQUIN_AREA_ID)
  play = module.play!
  play.enter()
  frames(40)
  const ready = play.ready()
  frames(1)
  await ready
  room.setCameraMode('first')
  // the room leaves the view the area opened on once the player walks: from here the camera is at the body's eyes
  key('keydown', 'KeyW')
  frames(20)
  key('keyup', 'KeyW')
  frames(40)
}

/** The meshes of the body `camera` draws now. */
const drawnBy = (camera: THREE.Camera): THREE.Mesh[] => {
  const drawn: THREE.Mesh[] = []
  if (!body().root.visible) return drawn
  body().root.traverseVisible((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const material = materialsOf(mesh)[0]!
    if (!material.visible) return
    ;(mesh.onBeforeRender as unknown as Hook)(null, null, camera, null, material, null)
    if (material.colorWrite) drawn.push(mesh)
    ;(mesh.onAfterRender as unknown as Hook)(null, null, camera, null, material, null)
  })
  return drawn
}
/** The skin of the chest and its core. */
const chest = (): THREE.Object3D[] => body().mannequin.nodes.get('thoracic')!.children.filter((child) => (child as THREE.Mesh).isMesh)

/** The lower trunk and the thighs are one skin: whether the point met is on a thigh. */
const isThigh = (hit: THREE.Intersection): boolean => ((hit.object.userData.lowerTrunk as { thighSide: Int8Array } | undefined)?.thighSide[hit.face!.a] ?? 0) !== 0
const caster = new THREE.Raycaster()
const direction = new THREE.Vector3()
const normal = new THREE.Vector3()
/** The nearest mesh of the body along each ray of the view, the inside of a skin seen through an opening counted too: the joint it hangs from and how far. */
const seen = (): { readonly name: string; readonly joint: string; readonly distance: number; readonly inside: boolean }[] => {
  const camera = room.camera as THREE.PerspectiveCamera
  body().root.updateMatrixWorld(true)
  const meshes = drawnBy(camera)
  const sides = new Map(meshes.flatMap(materialsOf).map((material) => [material, material.side] as const))
  for (const material of sides.keys()) material.side = THREE.DoubleSide
  // the skins move on the CPU: a raycast reads the bounds of the pose, not of the rest
  for (const mesh of meshes) mesh.geometry.computeBoundingSphere()
  const out: { name: string; joint: string; distance: number; inside: boolean }[] = []
  for (let row = 0; row < RAYS[1]; row++) {
    for (let column = 0; column < RAYS[0]; column++) {
      direction.set(((column + 0.5) / RAYS[0]) * 2 - 1, ((row + 0.5) / RAYS[1]) * 2 - 1, 0.5).unproject(camera).sub(camera.position).normalize()
      caster.set(camera.position, direction)
      caster.near = camera.near
      const hit = caster.intersectObjects(meshes, false)[0]
      if (hit) out.push({ name: hit.object.name, joint: isThigh(hit) ? 'thigh' : hit.object.parent!.name, distance: hit.distance, inside: normal.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld).dot(direction) > 0 })
    }
  }
  for (const [material, side] of sides) material.side = side
  return out
}

const OTHER = new THREE.PerspectiveCamera()
const DEG = Math.PI / 180
/** The view's limits in a fall (`fall-view.ts` of the room), degrees, and how short of a limit the body's head reaches the view may stop: it turns at a limited rate. */
const VIEW_UP = 25
const VIEW_DOWN = -60
const VIEW_SHORT = 15
const forward = new THREE.Vector3()
/** The elevation the room's camera looks at, degrees. */
const viewElevation = (): number => Math.asin(room.camera.getWorldDirection(forward).y) / DEG
const withinView = (degrees: number): number => Math.max(VIEW_DOWN, Math.min(VIEW_UP, degrees))
/** The open ends of the arms: the upper arm is not drawn, so a forearm drawn with its elbow in the view shows its cut (owner, 2026-12-22). */
const ELBOWS = ['L', 'R'] as const
const frustum = new THREE.Frustum()
const elbowAt = new THREE.Vector3()
/** The sides whose forearm or hand `camera` draws with the elbow in its view. */
const cutArms = (camera: THREE.PerspectiveCamera, drawn: readonly THREE.Mesh[]): string[] => {
  frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  return ELBOWS.filter((side) => {
    if (!frustum.containsPoint(body().mannequin.nodes.get(`elbow${side}`)!.getWorldPosition(elbowAt))) return false
    const wrist = body().mannequin.nodes.get(`wrist${side}`)!
    return drawn.some((mesh) => mesh.parent === wrist)
  })
}
const TRUNK = new Set(['head', 'neck', 'thoracic', 'lumbar', 'pelvis', 'shoulderL', 'shoulderR'])
const CASES = [
  { name: 'shoved from the front', cause: 'shove', direction: [0, -1], crouched: false },
  { name: 'shoved from the side', cause: 'shove', direction: [1, 0], crouched: false },
  { name: 'swept', cause: 'sweep', direction: [0, -1], crouched: false },
  { name: 'knocked out', cause: 'knockout', direction: [0, -1], crouched: false },
  { name: 'swept while crouched', cause: 'sweep', direction: [0, -1], crouched: true },
  // last: it ends lying on its face, and gets up on C
  { name: 'shoved from behind', cause: 'shove', direction: [0, 1], crouched: false },
] as const

type Case = (typeof CASES)[number]

/** Fells the player and reads its view until it has been up for a second; the rays that met its limbs. */
const fallAndRise = async ({ name, cause, direction: way, crouched }: Case): Promise<number> => {
  if (crouched) {
    key('keydown', 'KeyC')
    frames(40)
  }
  let felled = false
  for (let i = 0; i < 2000 && !felled; i++) {
    felled = play.fallPlayer({ cause, direction: way, energy: 1.2, outcome: 'complete' })
    frames(1)
    // the clips of the fall are solved off the frame
    if (!felled) await new Promise((resolve) => setTimeout(resolve, 5))
  }
  expect(felled, name).toBe(true)
  if (crouched) key('keyup', 'KeyC')
  const trunk: string[] = []
  let limbs = 0
  const hollow: string[] = []
  const cut: string[] = []
  let up = 0
  const head = { low: 0, high: 0 }
  const view = { low: 0, high: 0 }
  for (let frame = 0; frame < 60 * 20 && up < 60; frame++) {
    frames(1)
    // it ended lying on its face: up on C
    if (play.prone?.state === 'prone') {
      key('keydown', 'KeyC')
      frames(1)
      key('keyup', 'KeyC')
    }
    up = body().down ? 0 : up + 1
    // felled (by the play's own word, not the body's `falling`; not crawling): where the head faces and where the view looks
    if (play.playerDown !== null) {
      head.low = Math.min(head.low, body().headElevation() / DEG)
      head.high = Math.max(head.high, body().headElevation() / DEG)
      view.low = Math.min(view.low, viewElevation())
      view.high = Math.max(view.high, viewElevation())
    }
    if (frame % EVERY !== 0) continue
    if (body().down) {
      // the lower body is drawn whole or not at all: no shin without its thigh
      const pieces = drawnBy(room.camera)
      for (const side of cutArms(room.camera as THREE.PerspectiveCamera, pieces)) cut.push(`${side} at ${(frame * FRAME).toFixed(2)} s`)
      const own = pieces.map((mesh) => mesh.name)
      expect(own.includes('skin:shank'), name).toBe(own.includes('skin:pelvis'))
      // only for the player's own eyes: the shadow, a mirror and any other camera still draw the chest
      const others = drawnBy(OTHER)
      for (const mesh of chest()) expect(others, name).toContain(mesh)
    }
    for (const ray of seen()) {
      const at = `${ray.name || ray.joint} at ${ray.distance.toFixed(2)} m, ${(frame * FRAME).toFixed(2)} s (${play.playerDown ?? play.prone?.state})`
      if (TRUNK.has(ray.joint)) trunk.push(at)
      else limbs++
      if (ray.inside) hollow.push(at)
    }
  }
  console.log(`own trunk: ${name}: ${trunk.length} rays on the trunk (${trunk.slice(0, 2).join('; ')}), ${hollow.length} inside a part (${hollow.slice(0, 3).join('; ')}), ${limbs} on the limbs, ${cut.length} readings with a cut arm`)
  const turned = `${name}: head ${head.low.toFixed(1)}..${head.high.toFixed(1)}, view ${view.low.toFixed(1)}..${view.high.toFixed(1)} degrees`
  console.log(`own view: ${turned}`)
  // the view goes where the head does, in every fall, up to its limits
  expect.soft(view.low, turned).toBeLessThanOrEqual(withinView(head.low) + VIEW_SHORT)
  expect.soft(view.high, turned).toBeGreaterThanOrEqual(withinView(head.high) - VIEW_SHORT)
  expect.soft(view.low, turned).toBeGreaterThanOrEqual(VIEW_DOWN - 1)
  expect.soft(view.high, turned).toBeLessThanOrEqual(VIEW_UP + 1)
  expect.soft(Math.abs(viewElevation()), turned).toBeLessThan(1)
  expect(up, name).toBe(60)
  expect.soft(trunk.length, `${name}: ${trunk.slice(0, 3).join('; ')}`).toBe(0)
  expect.soft(hollow.length, `${name}: ${hollow.slice(0, 3).join('; ')}`).toBe(0)
  expect.soft(cut.length, `${name}: forearm cut at the elbow in the view, ${cut.slice(0, 4).join('; ')}`).toBe(0)
  // up again, the chest is drawn for its own eyes too (looking down shows it)
  const own = drawnBy(room.camera)
  for (const mesh of chest()) expect(own, name).toContain(mesh)
  return limbs
}

it('the player felled in the first person never sees its own trunk, from the fall to its feet', async () => {
  await open()
  let limbs = 0
  for (const fall of CASES) limbs += await fallAndRise(fall)
  // the hands and the feet still show
  expect(limbs).toBeGreaterThan(0)
}, 2 * WARM_PLAY_MS)
