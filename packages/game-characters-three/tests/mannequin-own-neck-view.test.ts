import * as THREE from 'three'
import { expect, it } from 'vitest'

import { openPunchBench } from './helpers/punch-bench'

/**
 * Looking down at a kick in the first person, the player saw into its own trunk (the page, 2026-12-25: sweep at 0.5 m): the neck is not drawn and the trunk's skin ends open at the neck base, so the view went
 * down the opening to the dark disc of the spine joint. Read as the page draws it: rays over the room's camera against the player's meshes that camera draws.
 */
const RAYS = [48, 36] as const
/** Frames between two readings, and how many after the blow is thrown. */
const EVERY = 5
const FRAMES = 60
/** A back face of the trunk with skin this close behind it is a fold of the skin, not an opening (metres). */
const FOLD = 0.03

type Hook = (renderer: unknown, scene: unknown, camera: unknown, geometry: unknown, material: unknown, group: unknown) => void

const BLOWS = [
  { name: 'standing', keys: [], held: null },
  { name: 'J', keys: ['KeyJ'], held: null },
  { name: 'K', keys: ['KeyK'], held: null },
  { name: 'KK', keys: ['KeyK', 'KeyK'], held: null },
  { name: 'Shift+K', keys: ['KeyK'], held: 'ShiftLeft' },
  { name: 'Alt+K', keys: ['KeyK'], held: 'AltLeft' },
  { name: 'crouched punch', keys: ['Digit1'], held: 'KeyC' },
] as const

const PLACES = [
  { id: 'average_f', distance: 0.5 },
  { id: 'average_f', distance: 1 },
  { id: 'elder_m', distance: 0.5 },
] as const

it.each(PLACES)('looking down at $id $distance m away, standing or kicking, the first person never sees into its own open trunk', async ({ id, distance }) => {
  const bench = await openPunchBench({ perTest: true })
  const { room, play, frames, avatar, rested, standAt, placeOf } = bench
  const caster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const key = (type: 'keydown' | 'keyup', code: string): void => void window.dispatchEvent(new KeyboardEvent(type, { code }))

  /** How many rays of the view go into the trunk. */
  const intoTrunk = (): number => {
    const camera = room.camera as THREE.PerspectiveCamera
    camera.updateMatrixWorld(true)
    avatar().root.updateMatrixWorld(true)
    const meshes: THREE.Mesh[] = []
    avatar().root.traverseVisible((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const material = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material
      ;(mesh.onBeforeRender as unknown as Hook)(null, null, camera, null, material, null)
      if (material.colorWrite) meshes.push(mesh)
      ;(mesh.onAfterRender as unknown as Hook)(null, null, camera, null, material, null)
    })
    const sides = new Map(meshes.flatMap((mesh) => mesh.material).map((material) => [material, material.side] as const))
    for (const material of sides.keys()) material.side = THREE.DoubleSide
    // the skins move on the CPU: a raycast reads the bounds of the pose, not of the rest
    for (const mesh of meshes) mesh.geometry.computeBoundingSphere()
    const normal = new THREE.Vector3()
    let count = 0
    for (let row = 0; row < RAYS[1]; row++) {
      for (let column = 0; column < RAYS[0]; column++) {
        caster.setFromCamera(pointer.set(((column + 0.5) / RAYS[0]) * 2 - 1, ((row + 0.5) / RAYS[1]) * 2 - 1), camera)
        caster.near = camera.near
        let opened: number | null = null
        for (const hit of caster.intersectObjects(meshes, false)) {
          const back = normal.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld).dot(caster.ray.direction) > 0
          const inner = hit.object.name === 'joint:thoracic'
          if (back && !inner) {
            if (hit.object.name === 'skin:thoracic') opened ??= hit.distance
            continue
          }
          if (inner || (opened !== null && hit.distance - opened > FOLD)) count++
          opened = null
          break
        }
        if (opened !== null) count++
      }
    }
    for (const [material, side] of sides) material.side = side
    return count
  }

  room.setCameraMode('first')
  const wrong: string[] = []
  for (const blow of BLOWS) {
      play.cast(id, 'untrained', 'block')
      rested(id)
      standAt(id, distance, placeOf(id, 'shinL'))
      // a step back and forth: the view a script placed goes back to the body's own eyes, still on the shin
      for (const code of ['KeyS', 'KeyW']) {
        key('keydown', code)
        frames(3)
        key('keyup', code)
        frames(6)
      }
      frames(20)
      if (blow.held) {
        key('keydown', blow.held)
        frames(30)
      }
      for (const code of blow.keys) {
        key('keydown', code)
        key('keyup', code)
      }
      let worst = 0
      for (let frame = 0; frame < FRAMES; frame += EVERY) {
        frames(EVERY)
        worst = Math.max(worst, intoTrunk())
      }
      if (blow.held) key('keyup', blow.held)
      const row = `${blow.name}, ${id}, ${distance} m: ${worst} of ${RAYS[0] * RAYS[1]} rays`
      console.log(`into the trunk: ${row}`)
      if (worst > 0) wrong.push(row)
  }
  expect(wrong).toEqual([])
}, 400_000)
