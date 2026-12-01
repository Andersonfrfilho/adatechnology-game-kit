import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { fleetVehicleIds } from '../src'
import { makeFleetKit } from './helpers/kit'

/**
 * A door, a trunk lid or a tailgate opens the same way whatever happened to its glass, on every vehicle of the fleet. What a leaf is (where it is cut
 * from the body, the frame and seals it carries) is a fact of the model: a window shot out before the door is first opened must not change the cut.
 * No vehicle is named here: a new model is checked the day it enters the fleet.
 */

/** A rifle round (joules, mm): enough to let go any tempered pane. */
const ROUND = { energy: 3000, caliber: 7.62 }
const CLIPS = ['open_doors', 'open_trunk']

type Pose = { rotation?: [number, number, number] }
type Clip = { id: string; keys: Array<{ parts: Record<string, Pose> }> }
type Part = { id: string; material: string; tags: string[] }
type Destructible = {
  vehicle: { vehicle: THREE.Object3D }
  describe(): { parts: Part[] }
  animations(): Clip[]
  partWorldCenter(id: string): [number, number, number]
  hit(h: object): Array<{ type: string; part?: string }>
}

const shown = (o: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let q: THREE.Object3D | null = o; q && q !== root.parent; q = q.parent) if (!q.visible) return false
  return true
}

/** What a mesh draws: its triangle count and a sum over its vertices that changes when any of them moves or changes place. */
function signatureOf(mesh: THREE.Mesh): string {
  const position = mesh.geometry.attributes.position!
  const values = position.array as ArrayLike<number>
  let sum = 0
  for (let k = 0; k < values.length; k++) sum += (values[k] as number) * ((k % 7) + 1)
  return `${((mesh.geometry.index?.count ?? position.count) / 3) | 0} triangles, ${sum.toFixed(2)}`
}

/** The sheet of the vehicle with every leaf open: the body's cut skin and, per leaf, what hangs on it that is not glass. */
function opened(kit: ReturnType<typeof makeFleetKit>, key: string, breakGlass: boolean): { sheet: string[]; broken: number; leaves: number } {
  const item = buildVehicleItem(kit, key)
  const d = createVehicleDestructible(kit, item.vehicle, { id: `${key}_${breakGlass ? 'shot' : 'clean'}`, frame: item.root }) as unknown as Destructible
  item.root.updateMatrixWorld(true)
  const root = d.vehicle.vehicle
  let broken = 0
  if (breakGlass) {
    for (const part of d.describe().parts) {
      if (part.material !== 'glass' || !part.tags.includes('glass')) continue
      const events = d.hit({ type: 'ballistic', part: part.id, point: d.partWorldCenter(part.id), direction: [0, -1, 0], ...ROUND })
      if (events.some((e) => e.type === 'fracture' && e.part === part.id)) broken++
    }
  }
  const poses: Record<string, Pose> = {}
  for (const clip of d.animations()) if (CLIPS.includes(clip.id)) Object.assign(poses, clip.keys.at(-1)?.parts ?? {})
  const pivots: THREE.Object3D[] = []
  for (const [id, pose] of Object.entries(poses)) {
    const pivot = item.root.getObjectByName(id)
    if (!pivot) continue
    pivot.rotation.set(...(pose.rotation ?? [0, 0, 0]))
    pivots.push(pivot)
  }
  item.root.updateMatrixWorld(true)
  const sheet: string[] = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || mesh.userData.decal || mesh.userData.glass || !shown(mesh, root)) return
    const leaf = pivots.find((pivot) => {
      for (let q: THREE.Object3D | null = mesh; q; q = q.parent) if (q === pivot) return true
      return false
    })
    if (leaf) sheet.push(`${leaf.name}: ${signatureOf(mesh)}`)
    else if (mesh.userData.cut) sheet.push(`body: ${signatureOf(mesh)}`)
  })
  return { sheet: sheet.sort(), broken, leaves: pivots.length }
}

describe('a leaf opens the same whatever happened to its glass', () => {
  const kit = makeFleetKit('en')
  it.each(fleetVehicleIds)('%s', (key) => {
    const clean = opened(kit, key, false)
    if (clean.leaves === 0) return
    const shot = opened(kit, key, true)
    const extra = shot.sheet.filter((line) => !clean.sheet.includes(line))
    const missing = clean.sheet.filter((line) => !shot.sheet.includes(line))
    expect({ extra, missing }, `${key}: ${shot.broken} panes broken before ${shot.leaves} leaves opened`).toEqual({ extra: [], missing: [] })
  })
})
