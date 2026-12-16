import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createTestRoom } from '@adatechnology/game-test-room'
import type { TestRoom } from '@adatechnology/game-test-room'
import { HAND_FIST, HAND_HOOK } from '@adatechnology/game-contracts'
import { createFirstPersonArms, createPlayerAvatar, toRoomAvatar } from '@adatechnology/game-characters-three'
import { phasesOfClip } from '@adatechnology/game-characters-people'

import { createWeaponsTestModule } from '../src'
import { VIEWMODEL_NODE_NAME } from '../src/laser-raycast'
import { roomPhysics } from './support/room-physics'
import { arsenal, stubRenderer } from './support/reload-room'

const PRIMARY_BUTTON = 0
const rooms: TestRoom[] = []
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose()
  document.body.replaceChildren()
})

/**
 * The finger tips drawn round the hand posed at `at`, `turn` (the body's or the first-person arms'), in that hand's own frame (`HandPose`: x along the fingers, -y out of the palm, z
 * from the index to the little finger of a right hand), index first: the ball at the end of each finger of the kit's hand.
 */
const fingerTips = (room: TestRoom, mode: 'first' | 'third', at: THREE.Vector3, turn: THREE.Quaternion, mirror: 1 | -1): THREE.Vector3[] => {
  // the first person's arms, or the body's hands
  const armsOf = (node: THREE.Object3D): boolean => (node.name === 'first-person-arms' ? true : node.parent ? armsOf(node.parent) : false)
  room.scene.updateMatrixWorld(true)
  const toHand = new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1)).invert()
  const tips: THREE.Vector3[] = []
  room.scene.traverse((node) => {
    const mesh = node as THREE.Mesh
    const sphere = mesh.isMesh ? (mesh.geometry as THREE.SphereGeometry) : null
    if (sphere?.type !== 'SphereGeometry' || Math.abs(sphere.parameters.radius - 0.0095) > 1e-6) return
    const tip = mesh.getWorldPosition(new THREE.Vector3())
    // a left hand is the mirror image of a right one (its thumb at +z): its tips mirrored back into the right hand's numbers
    if (tip.distanceTo(at) >= 0.12 || armsOf(mesh) !== (mode === 'first')) return
    tip.applyMatrix4(toHand)
    tips.push(tip.setZ(tip.z * mirror))
  })
  return tips.sort((a, b) => a.z - b.z)
}

/** Where a point of the world falls on the screen (NDC). */
const onScreen = (room: TestRoom, point: THREE.Vector3): THREE.Vector3 => point.clone().project(room.camera)

/**
 * How much of the arrow the eye sees as an arrow, from the nock along the shaft to the riser's shelf: the length on the screen (NDC, the screen 2 across) of the stretches of it inside the
 * view with no arm of the first person on the eye's line through them, before or behind (an arrow drawn over the sleeve of the bow arm, parallel to it on the screen, reads as part of it).
 */
const arrowSeen = (room: TestRoom, nock: THREE.Vector3, shaft: THREE.Vector3, length: number): number => {
  const arms: THREE.Object3D[] = []
  room.scene.traverse((node) => void (node.name === 'first-person-arms' && arms.push(node)))
  const eye = room.camera.getWorldPosition(new THREE.Vector3())
  const caster = new THREE.Raycaster()
  // the arms are drawn on the first person's layer: the ray sees every layer, from the lens's near plane on
  caster.layers.enableAll()
  caster.near = room.camera.near
  const shown = (hit: THREE.Intersection): boolean => {
    for (let node: THREE.Object3D | null = hit.object; node; node = node.parent) if (!node.visible) return false
    return true
  }
  const STEPS = 60
  let seen = 0
  let last: THREE.Vector3 | null = null
  for (let i = 0; i <= STEPS; i++) {
    const point = nock.clone().addScaledVector(shaft, (length * i) / STEPS)
    const ndc = onScreen(room, point)
    caster.set(eye, point.clone().sub(eye).normalize())
    const clear = Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && ndc.z < 1 && !caster.intersectObjects(arms, true).some(shown)
    if (clear && last) seen += Math.hypot(ndc.x - last.x, ndc.y - last.y)
    last = clear ? ndc : null
  }
  return seen
}

/** The share of the screen the first person's arms cover: a grid of the eye's rays through the view, the ones that meet an arm drawn. */
const armsCover = (room: TestRoom): number => {
  const arms: THREE.Object3D[] = []
  room.scene.traverse((node) => void (node.name === 'first-person-arms' && arms.push(node)))
  const caster = new THREE.Raycaster()
  caster.layers.enableAll()
  caster.near = room.camera.near
  const shown = (hit: THREE.Intersection): boolean => {
    for (let node: THREE.Object3D | null = hit.object; node; node = node.parent) if (!node.visible) return false
    return true
  }
  const COLUMNS = 32
  const ROWS = 18
  let hits = 0
  for (let i = 0; i < COLUMNS; i++) {
    for (let j = 0; j < ROWS; j++) {
      caster.setFromCamera(new THREE.Vector2(((i + 0.5) / COLUMNS) * 2 - 1, ((j + 0.5) / ROWS) * 2 - 1), room.camera)
      if (caster.intersectObjects(arms, true).some(shown)) hits++
    }
  }
  return hits / (COLUMNS * ROWS)
}

/**
 * Where the bow hand closes on the riser and the draw hand hooks the string, world, as each camera draws them: the riser through the hollow of the bow hand's fist (`HAND_FIST`, the palm on
 * it), the string in the crease of the draw hand's fingers (`HAND_HOOK`), the arrow from the nock along the riser's shelf, and the grip at arm's length while only the string comes back.
 */
const measure = (room: TestRoom, arms: ReturnType<typeof createFirstPersonArms>, mode: 'first' | 'third', draws: 'R' | 'L') => {
  const gun = room.scene.getObjectByName(VIEWMODEL_NODE_NAME)!
  gun.updateWorldMatrix(true, true)
  room.camera.updateMatrixWorld(true)
  const string = gun.getObjectByName('muzzle')!.parent!
  const bow = string.parent!
  const grip = bow.localToWorld(new THREE.Vector3(-0.006, -0.01, 0))
  const nock = string.getWorldPosition(new THREE.Vector3())
  const pose = (side: 'R' | 'L'): { at: THREE.Vector3; turn: THREE.Quaternion } => {
    if (mode === 'first') {
      const hand = arms.handPose(side)
      return { at: room.camera.localToWorld(hand.position.clone()), turn: room.camera.quaternion.clone().multiply(hand.quaternion) }
    }
    const hand = room.avatar?.reached?.(side)
    if (!hand) throw new Error(`no ${side} hand`)
    return { at: new THREE.Vector3(...hand.position), turn: new THREE.Quaternion(...hand.quaternion) }
  }
  const mirror = draws === 'R' ? 1 : -1
  const bowHand = pose(draws === 'R' ? 'L' : 'R')
  const drawHand = pose(draws)
  const crease = drawHand.at.clone().add(new THREE.Vector3(HAND_HOOK.along, -HAND_HOOK.depth, HAND_HOOK.nockZ * mirror).applyQuaternion(drawHand.turn))
  const arrow = gun.getObjectByName('muzzle')!.parent!.children.find((child) => child.children.length > 0 && child.type === 'Group')
  // the arrow's line from the nock along its shaft, and the shelf it rests on at the riser (bow model: the shelf 3 cm above the grip, on the riser's face)
  const shaft = new THREE.Vector3(1, 0, 0).transformDirection(string.matrixWorld)
  const shelf = bow.localToWorld(new THREE.Vector3(0.012, 0.03, 0))
  const toShelf = shelf.clone().sub(nock)
  const arrowOffShelf = toShelf.clone().sub(shaft.clone().multiplyScalar(toShelf.dot(shaft))).length()
  const hollow = bowHand.at.clone().add(new THREE.Vector3(HAND_FIST.along, -HAND_FIST.depth, 0).applyQuaternion(bowHand.turn))
  // the body's own stance (third person): the anchor at the corner of the mouth on the drawing side, the bow arm's shoulder, the line of the shoulders and where the face looks,
  // each across the ground (y dropped) against the aim along the arrow
  const body = room.avatar
  const face = body?.slot?.(draws === 'R' ? 'anchorR' : 'anchorL')
  const front = body?.shoulder?.(draws === 'R' ? 'L' : 'R').getWorldPosition(new THREE.Vector3())
  const back = body?.shoulder?.(draws).getWorldPosition(new THREE.Vector3())
  const flat = (v: THREE.Vector3): THREE.Vector3 => v.clone().setY(0).normalize()
  const aim = flat(shaft)
  const fromFront = front ? grip.clone().sub(front) : null
  const palm = new THREE.Vector3(0, -1, 0).applyQuaternion(bowHand.turn)
  return {
    hollowToGrip: hollow.distanceTo(grip),
    palmToGrip: grip.clone().sub(bowHand.at).dot(palm),
    nockToHook: crease.distanceTo(nock),
    gripFromEye: grip.distanceTo(room.camera.position),
    arrowShown: arrow?.visible ?? false,
    arrowOffShelf,
    // in the first person: how far apart the nock and the grip are drawn across the screen (0: the string, the arrow and the riser drawn as one line)
    nockFromRiserOnScreen: Math.abs(onScreen(room, nock).x - onScreen(room, grip).x),
    arrowSeenOnScreen: mode === 'first' ? arrowSeen(room, nock, shaft, toShelf.dot(shaft)) : 0,
    armsCoverScreen: mode === 'first' ? armsCover(room) : 0,
    tips: fingerTips(room, mode, drawHand.at, drawHand.turn, mirror),
    nockToAnchor: face ? face.getWorldPosition(new THREE.Vector3()).distanceTo(nock) : Number.POSITIVE_INFINITY,
    // the nock off the arrow's line through the anchor: a tired arm lets the string creep forward along the arrow, never off it
    nockOffAnchorLine: face ? (() => { const to = face.getWorldPosition(new THREE.Vector3()).sub(nock); return to.sub(shaft.clone().multiplyScalar(to.dot(shaft))).length() })() : Number.POSITIVE_INFINITY,
    // the riser from the bow arm's shoulder: how far out (the arm's length), and how far off the aim's line through that shoulder across the ground
    gripFromFront: fromFront?.length() ?? 0,
    gripOffFrontLine: fromFront ? fromFront.clone().setY(0).sub(aim.clone().multiplyScalar(fromFront.clone().setY(0).dot(aim))).length() : Number.POSITIVE_INFINITY,
    frontReach: body?.armLength?.(draws === 'R' ? 'L' : 'R') ?? 0,
    // side-on: the line of the shoulders along the aim, the bow arm's ahead; the face turned back to the aim (its front, +z of the head)
    shouldersAlongAim: front && back ? flat(front.clone().sub(back)).dot(aim) : -1,
    faceToAim: face ? flat(new THREE.Vector3(0, 0, 1).applyQuaternion(face.getWorldQuaternion(new THREE.Quaternion()))).dot(aim) : -1,
  }
}

describe('a drawn bow in the hands', () => {
  // a right-handed archer draws with the right hand (the bow in the left), a left-handed one the mirror image
  it.each((['first', 'third'] as const).flatMap((mode) => (['R', 'L'] as const).map((draws) => [mode, draws] as const)))('%s person, drawn by the %s hand: the bow hand closes round the riser held at arm\'s length, the draw hand hooked on the nock, as the draw goes 0, full, and creeps back', async (mode, draws) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const canvas = document.createElement('canvas')
    container.appendChild(canvas)
    // the arms as the room's page builds them: elbows bent toward their poles, none put in the view
    const arms = createFirstPersonArms(THREE, { rig: { elbowView: [null, null] } })
    const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'en', catalog: [], renderer: Object.assign(stubRenderer(), { domElement: canvas }), ui: false, arsenal, firstPersonArms: arms, dominantHand: draws })
    rooms.push(room)
    expect(room.loadModule(createWeaponsTestModule({ locale: 'en', sound: false, arsenal })).problems).toEqual([])
    room.setAvatar(toRoomAvatar(createPlayerAvatar(THREE, { phasesOfClip, cascade: false })))
    room.setCameraMode(mode)
    room.look([0, 1.7, 5], [0, 1.7, -11])
    room.setTool('recurve_bow')
    for (let frame = 0; frame < 30; frame++) room.update(1 / 60)
    const held = (label: string): ReturnType<typeof measure> => {
      const at = measure(room, arms, mode, draws)
      expect(at.hollowToGrip, `${label}: the riser in the hollow of the bow hand`).toBeLessThanOrEqual(0.02)
      expect(at.palmToGrip, `${label}: the bow hand's palm toward the riser`).toBeGreaterThan(0)
      expect(at.nockToHook, `${label}: the nock in the hook of the draw hand's fingers, between the index and the middle finger`).toBeLessThanOrEqual(0.015)
      expect(at.arrowShown, `${label}: the arrow is on the string`).toBe(true)
      expect(at.arrowOffShelf, `${label}: the arrow runs from the nock along the riser's shelf`).toBeLessThanOrEqual(0.01)
      // the index, middle and ring fingers hooked round the string: each tip turned down past the string and in front of it, so the string is in the hook (a straight finger's tip
      // lies at y 0 far ahead of it, a fist's curls back behind it)
      expect(at.tips.length, `${label}: the draw hand's finger tips`).toBe(4)
      const [index, middle, ring] = at.tips
      for (const [name, tip] of [['index', index], ['middle', middle], ['ring', ring]] as const) {
        expect(tip!.y, `${label}: the ${name} finger turned down past the string`).toBeLessThan(-HAND_HOOK.depth - 0.005)
        expect(tip!.x, `${label}: the ${name} finger in front of the string`).toBeGreaterThan(HAND_HOOK.along)
        expect(tip!.x, `${label}: the ${name} finger hooked, not reaching on past the string`).toBeLessThan(HAND_HOOK.along + 0.025)
      }
      expect(index!.z, `${label}: the index above the nock, the middle under it`).toBeLessThan(HAND_HOOK.nockZ)
      expect(middle!.z).toBeGreaterThan(HAND_HOOK.nockZ)
      return at
    }
    const rest = held('at rest')
    if (mode === 'first') expect(rest.nockFromRiserOnScreen, 'the string and the arrow drawn apart from the riser').toBeGreaterThan(0)
    canvas.dispatchEvent(new MouseEvent('mousedown', { button: PRIMARY_BUTTON, bubbles: true }))
    // the room reads the held button on the wall clock
    await new Promise((resolve) => setTimeout(resolve, 300))
    const reach: number[] = []
    // raised (0.5 s), full draw (2 s), tired (14 s) and crept back toward 0.6 of the draw (18 s)
    for (const [label, frames] of [['raised', 30], ['full draw', 90], ['tired', 720], ['crept back', 240]] as const) {
      for (let frame = 0; frame < frames; frame++) room.update(1 / 60)
      const at = held(label)
      reach.push(at.gripFromEye)
      // an archer at full draw in third person: side-on to the target, the head turned to it, the nock at the corner of the mouth, the riser out along the aim from the bow arm's shoulder
      if (mode === 'third' && label !== 'raised') {
        if (label === 'full draw') expect(at.nockToAnchor, `${label}: the nock at the anchor, the corner of the mouth on the drawing side`).toBeLessThanOrEqual(0.03)
        expect(at.nockOffAnchorLine, `${label}: the nock on the arrow's line through the anchor`).toBeLessThanOrEqual(0.02)
        expect(at.shouldersAlongAim, `${label}: side-on, the bow arm's shoulder toward the target`).toBeGreaterThan(0.9)
        expect(at.faceToAim, `${label}: the head turned to the target`).toBeGreaterThan(0.9)
        expect(at.gripOffFrontLine, `${label}: the riser on the aim's line out from the bow arm's shoulder`).toBeLessThanOrEqual(0.06)
        expect(at.gripFromFront, `${label}: the bow arm out straight`).toBeGreaterThan(0.8 * at.frontReach)
        expect(at.gripFromFront, `${label}: the riser within the bow arm's reach`).toBeLessThanOrEqual(at.frontReach + 0.06)
      }
      // drawn, the string runs from the limb tips to the fingers under the eye: across the view, not hidden behind the riser along the line of the aim
      if (mode === 'first') expect(at.nockFromRiserOnScreen, `${label}: the string and the arrow drawn apart from the riser`).toBeGreaterThan(0.02)
      // at full draw the eye sees the arrow from under the fingers on the nock up to the riser, apart from the bow arm that comes up to the riser beside it (a fifth of the screen at least)
      // the arms take as much of the view for a left-handed archer as for a right-handed one, its mirror image: the draw arm's elbow out to its side, not across the view
      if (mode === 'first') expect(at.armsCoverScreen, `${label}: the share of the view the arms cover`).toBeLessThanOrEqual(0.15)
      if (mode === 'first' && label === 'full draw') expect(at.arrowSeenOnScreen, `${label}: the arrow seen along the riser, clear of the arms`).toBeGreaterThan(0.4)
    }
    expect(Math.max(...reach) - Math.min(...reach), 'the riser stays at arm\'s length while the string comes back and creeps forward').toBeLessThanOrEqual(0.02)
    expect(Math.min(...reach), 'the riser at arm\'s length').toBeGreaterThan(0.55)
  }, 120000)
})
