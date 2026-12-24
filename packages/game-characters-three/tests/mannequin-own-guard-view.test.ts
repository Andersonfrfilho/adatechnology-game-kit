import { skeleton as pure } from '@adatechnology/game-characters'
import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

import { createHandDepth } from './helpers/hand-in-body'
import { nearestInView, ownAlong, ownDrawnBy } from './helpers/own-view'
import { openPunchBench } from './helpers/punch-bench'

// the compiled package seals its exports, which vi.spyOn cannot replace: the same functions, in an object it can
vi.mock('@adatechnology/game-characters', async (original) => {
  const kit = await original<{ skeleton: typeof pure }>()
  return { ...kit, skeleton: { ...kit.skeleton } }
})

/**
 * Down for a low punch in the first person, no part of the player's own body comes inside the near plane of the camera, where it is cut open (owner, 2026-12-23: "coisas cortadas"; the guard hand came to 2.3 cm of
 * the eye), the fist is seen at the contact and nothing else of the player stands before the target. Read every frame, from the press until the body is up again, with the eyes of the body as the camera.
 */
const STRIKES = ['jab', 'punch_right', 'hook', 'uppercut'] as const
/** No part of the own body comes nearer the eye than this, metres: the near plane cuts at 5 cm, and a millimetre over it was cut by the next change of the bodies. */
const CLEAR = 0.055
/** How far the closed fist may be from the skin drawn at the contact (`fistGap`), metres. */
const ON_SKIN = 0.02
/** How far from the hips of a body lying the player stands, beside it and at its feet, metres. */
const BESIDE = 0.45
const AT_FEET = 1
/** The target is in sight for this long before the contact, as the fist goes to it, frames: earlier the head may still pass behind the lead guard on its way down. */
const IN_SIGHT = 12
/** The sight of the target ends this far before it: the fist on it is not in its way. Metres. */
const ON_TARGET = 0.05

type Bench = Awaited<ReturnType<typeof openPunchBench>>
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`

const open = async (): Promise<Bench> => {
  const bench = await openPunchBench({ perTest: true })
  expect(bench.play.bodyId).toBe('average_m')
  bench.room.setCameraMode('first')
  const camera = bench.room.camera
  camera.aspect = 16 / 9
  camera.updateProjectionMatrix()
  return bench
}

/** Throws `strike` at `target` and reads the view until the body is up; what is wrong with it. */
const watch = ({ room, frames, avatar, punch }: Bench, id: string, strike: string, target: THREE.Vector3, what: string): string[] => {
  const { camera } = room
  let least = { depth: Infinity, part: '' }
  let cut = 0, read = 0, deep = 0
  const before: { readonly frame: number; readonly part: string }[] = []
  /** The camera at the eyes of the body: a view a test asked for stays where it was asked, away from a body that goes down. */
  const look = (): THREE.Mesh[] => {
    camera.position.copy(avatar().viewEye())
    camera.updateMatrixWorld(true)
    return ownDrawnBy(avatar(), camera)
  }
  const along = (meshes: THREE.Mesh[], point: THREE.Vector3): ReturnType<typeof ownAlong> => {
    for (const mesh of meshes) mesh.geometry.computeBoundingSphere()
    const { x, y } = point.clone().project(camera)
    return ownAlong(camera, meshes, x, y)
  }
  const measure = (): THREE.Mesh[] => {
    const meshes = look()
    const nearest = nearestInView(camera, meshes)
    if (nearest.depth < least.depth) least = nearest
    if (nearest.depth <= camera.near) cut++
    read++
    deep = Math.max(deep, avatar().stooped)
    return meshes
  }
  let last = 0
  const shot = punch(id, strike, (frame) => {
    last = frame
    if (frame === 0) return
    const meshes = measure()
    if (frame % 3 !== 0) return
    const first = along(meshes, target)
    if (first && first.distance < target.distanceTo(camera.position) - ON_TARGET) before.push({ frame, part: first.part })
  })
  const meshes = measure()
  const knuckle = new THREE.Vector3(...shot.knuckle)
  const { x, y } = knuckle.clone().project(camera)
  const isStriker = (part: string): boolean => part.endsWith(shot.hand) && !/^(hip|knee|ankle|toes)/.test(part)
  const onFist = along(meshes, knuckle)
  const covered = before.filter(({ frame, part }) => frame > last - IN_SIGHT && !isStriker(part))
  frames(200, () => {
    measure()
    return avatar().fight.state !== 'strike' && avatar().stooped < 1e-3
  })
  const row = `${what}, ${strike} (${shot.thrown}): nearest ${cm(least.depth)} (${least.part}), cut in ${cut} of ${read} frames, depth ${deep.toFixed(2)}, fist ${cm(shot.fist)} off the skin at ${x.toFixed(2)}, ${y.toFixed(2)} of the view behind ${onFist?.part ?? '-'}, target covered by ${covered.map(({ part }) => part).join() || '-'}`
  console.log(`own guard: ${row}`)
  const wrong: string[] = []
  if (cut > 0 || least.depth < CLEAR) wrong.push(`cut: ${row}`)
  if (!shot.hit || shot.fist > ON_SKIN || deep < 0.05) wrong.push(`off: ${row}`)
  if (Math.abs(x) > 1 || Math.abs(y) > 1 || (onFist && !isStriker(onFist.part))) wrong.push(`fist not seen: ${row}`)
  if (covered.length > 0) wrong.push(`target covered: ${row}`)
  return wrong
}

it.each(['elder_m', 'average_f'])('punching %s at the hips and a thigh, no part of the own body is cut by the camera', async (id) => {
  const bench = await open()
  const { play, frames, placeOf, standAt, rested } = bench
  expect(play.cast(id, 'untrained')).toBe(true)
  const wrong: string[] = []
  for (const region of ['pelvis', 'thighL'] as const) for (const strike of STRIKES) {
    rested(id)
    const at = placeOf(id, region)
    standAt(id, 0.68, at)
    frames(20)
    wrong.push(...watch(bench, id, strike, new THREE.Vector3(...at), `${region} of ${id}`))
  }
  expect(wrong).toEqual([])
}, 600000)

it.each(['elder_m', 'average_f'])('punching %s lying on the floor, no part of the own body is cut by the camera', async (id) => {
  // the body lies there for as long as the case takes
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 1e6 }
  })
  const bench = await open()
  const { play, room, frames, avatar, placeOf, standAt, rested, punch } = bench
  expect(play.cast(id, 'untrained')).toBe(true)
  rested(id)
  standAt(id, 0.65, placeOf(id, 'head'))
  frames(2)
  play.fightVitals(id)!.state.health = 1
  punch(id, 'punch_right')
  for (let i = 0; i < 600 && play.npcOf(id)!.kick.down !== 'lie'; i++) {
    frames(1)
    // the clips of the fall are solved off the frame
    if (play.npcOf(id)!.kick.down === null) await new Promise((resolve) => setTimeout(resolve, 2))
  }
  expect(play.npcOf(id)!.kick.down).toBe('lie')
  frames(60)
  kept.mockRestore()
  const node = (joint: string): THREE.Vector3 => room.scene.getObjectByName(`play-${id}`)!.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  const wrong: string[] = []
  for (const place of ['beside', 'at the feet of'] as const) for (const strike of STRIKES) {
    const at = node('pelvis')
    const axis = node('head').sub(at).setY(0).normalize()
    const away = place === 'beside' ? new THREE.Vector3(axis.z, 0, -axis.x).multiplyScalar(BESIDE) : axis.multiplyScalar(-AT_FEET)
    // the last punch and the reaction to it over
    room.look([at.x + away.x * 3, 1.6, at.z + away.z * 3], [at.x, at.y, at.z])
    frames(400, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(id)!.kick.groundKicked === null)
    play.fightVitals(id)!.reset()
    room.look([at.x + away.x, 1.6, at.z + away.z], [at.x, at.y, at.z])
    frames(20)
    wrong.push(...watch(bench, id, strike, at, `${place} ${id}, lying`))
  }
  expect(wrong).toEqual([])
}, 600000)

/** How deep the hand that strikes goes in the body lying, at the contact and all the way there and back, and the other one, metres: before the guard was held low they went in up to 24 (a jab), 89 (an uppercut) and 0 mm. */
const STRIKER_IN = 0.02
const FREE_IN = 0.01
/** How far from the chest of a body swept down the player stands, on the side of its legs, metres: the page's own case (`aceite-golpes.mjs`). */
const AWAY = 0.7

it.each([['elder_m', 'jab'], ['elder_m', 'uppercut'], ['average_f', 'jab'], ['average_f', 'uppercut']])('over %s swept down, %s: it lands, no hand goes through the body there or back, and none is cut by the camera', async (id, strike) => {
  const { fallOf } = pure
  const kept = vi.spyOn(pure, 'fallOf').mockImplementation((skeleton, request, seed) => {
    const plan = fallOf(skeleton, request, seed, 'complete')
    return plan && { ...plan, lie: 1e6 }
  })
  const { play, room, frames, avatar, bodyOf, standAt, punch } = await open()
  expect(play.cast(id, 'untrained')).toBe(true)
  const { x, z } = bodyOf(id)
  standAt(id, 0.8, [x, 0.3, z])
  for (let i = 0; i < 60 && !play.npcOf(id)!.kick.fallReady; i++) {
    frames(5)
    await play.ready()
  }
  play.setKickRoll(() => 0.99)
  expect(play.kick('sweep')).toBe(true)
  for (let i = 0; i < 600 && play.npcOf(id)!.kick.down !== 'lie'; i++) {
    frames(1)
    if (play.npcOf(id)!.kick.down === null) await play.ready()
  }
  expect(play.npcOf(id)!.kick.down).toBe('lie')
  frames(60)
  kept.mockRestore()
  const { camera } = room
  const root = room.scene.getObjectByName(`play-${id}`)!
  const node = (joint: string): THREE.Vector3 => root.getObjectByName(joint)!.getWorldPosition(new THREE.Vector3())
  /** The skin on top of `p`, a point inside the body. */
  const top = (p: THREE.Vector3): THREE.Vector3 => {
    room.scene.updateMatrixWorld(true)
    const [hit] = new THREE.Raycaster(p.clone().setY(p.y + 1), new THREE.Vector3(0, -1, 0), 0, 1).intersectObject(root, true)
    return hit ? hit.point.clone() : p
  }
  const places = () => {
    const trunk = node('neck').sub(node('lumbar')).normalize()
    return { chest: top(node('shoulderL').lerp(node('shoulderR'), 0.5).addScaledVector(trunk, -0.1)), stomach: top(node('lumbar').addScaledVector(trunk, 0.06)) }
  }
  const [px, , pz] = room.playerPosition
  const depths = createHandDepth(avatar().root, root)
  const wrong: string[] = []
  for (const look of ['chest', 'stomach'] as const) {
    // the last punch and the reaction to it over
    frames(400, () => avatar().fight.state === 'off' && avatar().stooped < 1e-3 && play.npcOf(id)!.kick.groundKicked === null)
    play.fightVitals(id)!.reset()
    const at = places()
    const from = new THREE.Vector3(px - at.chest.x, 0, pz - at.chest.z).setLength(AWAY).add(at.chest)
    room.look([from.x, 1.6, from.z], [at[look].x, at[look].y, at[look].z])
    frames(20)
    const most = { L: { depth: 0, part: '-', frame: 0 }, R: { depth: 0, part: '-', frame: 0 } }
    let read = 0, cut = 0, near = Infinity
    const measure = (): void => {
      read++
      const now = depths()
      for (const side of ['L', 'R'] as const) if (now[side].depth > most[side].depth) most[side] = { ...now[side], frame: read }
      camera.position.copy(avatar().viewEye())
      camera.updateMatrixWorld(true)
      const { depth } = nearestInView(camera, ownDrawnBy(avatar(), camera))
      near = Math.min(near, depth)
      if (depth <= camera.near) cut++
    }
    const shot = punch(id, strike, (frame) => {
      if (frame > 0) measure()
    })
    measure()
    const contact = read
    frames(200, () => {
      measure()
      return avatar().fight.state !== 'strike' && avatar().stooped < 1e-3
    })
    const free = shot.hand === 'L' ? 'R' : 'L'
    const inBody = (side: 'L' | 'R'): string => `${(most[side].depth * 1000).toFixed(0)} mm in the ${most[side].part} at ${most[side].frame}`
    const row = `${id} swept down, ${strike} (${shot.thrown}) at the ${look}: ${shot.hit ? 'hit' : 'missed'} at ${contact}, fist ${cm(shot.fist)} off the skin, striking hand ${inBody(shot.hand)}, the other ${inBody(free)}, nearest the eye ${cm(near)}, cut in ${cut} of ${read}`
    console.log(`own guard: ${row}`)
    if (!shot.hit || shot.fist > ON_SKIN) wrong.push(`off: ${row}`)
    if (most[shot.hand].depth > STRIKER_IN || most[free].depth > FREE_IN) wrong.push(`through the body: ${row}`)
    if (cut > 0 || near < CLEAR) wrong.push(`cut: ${row}`)
  }
  expect(wrong).toEqual([])
}, 600000)
