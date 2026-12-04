import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'

import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * Every leaf of every vehicle of the fleet opens, and a round on its body lands, after the leaves were opened and closed again. Before, opening a door
 * or a lid left a mesh with no triangles on the vehicle (the cut took all of a piece and kept the empty mesh), a plane was built with one, and every
 * later shot threw while reading it: the round went through the car and nothing was marked. No vehicle is named here: a new model is checked the day
 * it enters the fleet. It does not judge how a leaf looks open, only that it carries its skin and leaves nothing empty behind.
 */

const CLIPS = /^open_/
/** A 9 mm round (joules, mm), the pistol of the room. */
const ROUND = { type: 'ballistic', energy: 500, caliber: 9 } as const
/** The panels of the body a round is aimed at, by part id. */
const BODY_PANEL = /^(door_|fender_|side_)/
const NOT_BODY = /glass|window|windshield|mirror|light|lamp|handle|tyre|wheel/
/** A ray starts this far from the panel's centre, metres. */
const STAND_OFF = 3

type Vec3 = [number, number, number]
type Pose = { rotation?: Vec3 }
type Clip = { id: string; keys: Array<{ parts: Record<string, Pose> }> }
type Destructible = {
  vehicle: { vehicle: THREE.Object3D }
  describe(): { parts: Array<{ id: string; material: string; tags: string[] }> }
  animations(): Clip[]
  partWorldCenter(id: string): Vec3
  surfaceRay?: (ray: { origin: Vec3; direction: Vec3; maxDistance: number }) => { part: string; point: Vec3; normal: Vec3; distance: number } | null
  hit(h: object): Array<{ type: string; part?: string }>
}

/** The meshes under `root` that draw no triangle, by their material's colour. */
function emptyMeshes(root: THREE.Object3D): string[] {
  const out: string[] = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && (mesh.geometry.attributes.position?.count ?? 0) < 3) out.push(`#${(mesh.material as THREE.MeshStandardMaterial).color?.getHexString() ?? '?'}`)
  })
  return out
}

/** Whether a node draws at least one triangle under it. */
function drawsUnder(root: THREE.Object3D): boolean {
  let found = false
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && (mesh.geometry.attributes.position?.count ?? 0) >= 3) found = true
  })
  return found
}

const kit = makeFleetKit('en')

describe('every leaf opens and a round on the body lands, on every vehicle of the fleet', () => {
  it.each(fleetVehicleIds)('%s', (key) => {
    const item = buildVehicleItem(kit, key)
    const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_leaves`, frame: item.root }) as unknown as Destructible
    item.root.updateMatrixWorld(true)
    const root = d.vehicle.vehicle
    expect(emptyMeshes(root), `${key}: built`).toEqual([])
    const poses: Record<string, Pose> = {}
    for (const clip of d.animations()) if (CLIPS.test(clip.id)) Object.assign(poses, clip.keys.at(-1)?.parts ?? {})
    const pivots: THREE.Object3D[] = []
    for (const [id, pose] of Object.entries(poses)) {
      const pivot = item.root.getObjectByName(id)
      if (!pivot) continue
      pivot.rotation.set(...(pose.rotation ?? [0, 0, 0]))
      item.root.updateMatrixWorld(true)
      // the leaf took its skin: it draws what turns with it, and nothing it was cut from is left empty on the body
      expect(drawsUnder(pivot), `${key} ${id}: opens with nothing on it`).toBe(true)
      expect(emptyMeshes(root), `${key} ${id}: opened`).toEqual([])
      pivots.push(pivot)
    }
    for (const pivot of pivots) pivot.rotation.set(0, 0, 0)
    item.root.updateMatrixWorld(true)
    const panels = d.describe().parts.filter((p) => BODY_PANEL.test(p.id) && !NOT_BODY.test(p.id) && p.material !== 'glass')
    let landed = 0
    for (const part of panels) {
      const at = new THREE.Vector3(...d.partWorldCenter(part.id))
      const directions: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]
      const shot = directions
        .map((direction) => ({ direction, hit: d.surfaceRay!({ origin: [at.x - direction[0] * STAND_OFF, at.y, at.z - direction[2] * STAND_OFF], direction, maxDistance: STAND_OFF + 1 }) }))
        .find((s) => s.hit?.part === part.id)
      if (!shot?.hit) continue
      const { hit, direction } = shot
      // the round lands on the panel it was aimed at and leaves its mark there
      const events = d.hit({ ...ROUND, part: hit.part, point: hit.point, normal: hit.normal, direction })
      expect(
        events.some((e) => e.part === part.id),
        `${key} ${part.id}: ${events.map((e) => `${e.type}:${e.part ?? ''}`).join(' ')}`,
      ).toBe(true)
      landed++
    }
    // a vehicle with doors is shot on its body at least once: a guard that reaches no panel proves nothing
    if (panels.some((p) => /^door_/.test(p.id))) expect(landed, `${key}: no round reached a panel`).toBeGreaterThan(0)
    expect(emptyMeshes(root), `${key}: shot`).toEqual([])
  })
})
