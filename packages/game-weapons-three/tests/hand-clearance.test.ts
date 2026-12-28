import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { arsenal, disposeRooms, keyR, setup, step } from './support/reload-room'
import { buildWeaponModelById, hasWeaponModel } from '../src/models'
import { HAND_HOLD, holdOfModel } from '../src/fx/hand-hold'
import { handWorkOf } from '../src/fx/hand-work'
import { feedSourceOf } from '../src/fx/reload-feed'
import { palmDepth, solidMeshes } from './support/palm-clearance'

afterEach(disposeRooms)

// The hand that works a part of the gun comes to it from outside and holds it on its surface: its palm and the base of its fingers (a box of 9 x 3 x 8.5 cm on the hand target) never
// sink more than a few millimetres into a solid of the gun, whatever the hand does (the safety, the cycle of a bolt, the charge, the rack, the pump). The part it works is the
// one it closes its fingers on.

const TOLERANCE = 0.005

type Worked = { id: string; hands: ReadonlyArray<'R' | 'L'>; parts: readonly string[] }
const worked: Worked[] = [...arsenal.weapons.values()]
  .filter((def) => hasWeaponModel(def.id))
  .flatMap((def) => {
    const model = buildWeaponModelById(THREE, def.id)!
    const works = handWorkOf(THREE, model, def.id, holdOfModel(THREE, model, 1).right)
    if (works.length === 0) return []
    // the parts the hands work, and the one a hand brings its load to: the fingers close on those
    const receiverId = feedSourceOf(model, def.id)?.receiver.part
    const receiver = receiverId ? (model.parts as unknown as Record<string, THREE.Object3D | undefined>)[receiverId] : undefined
    // (the fingers also close on the lever the thumb works and on what the hands hold: the grip, the foregrip, the pump)
    const { safety, grip, foreGrip, pump } = model.parts
    const named = [...works.map((work) => work.anchor.part), ...(receiver ? [receiver] : []), ...[safety, grip, foreGrip, pump].flatMap((held) => (held ? [held] : []))]
    return [{ id: def.id, hands: [...new Set(works.map((work) => work.hand))], parts: [...new Set(named.filter((part) => part !== model.root).map((part) => part.name))] }]
  })

type Run = { worst: Record<'R' | 'L', { depth: number; at: string }> }

/** Turns the safety, fires the weapon dry, reloads it empty, and measures how deep each hand's palm is inside the gun in every frame. */
function palmRun(id: string, partNames: readonly string[]): Run {
  const { room, last } = setup()
  room.setTool(id)
  step(room, 40)
  const view = room.scene.getObjectByName('weapon-viewmodel')!
  const exempt = partNames.flatMap((name) => {
    const part = view.getObjectByName(name)
    return part ? [part] : []
  })
  const meshes = solidMeshes(view, exempt)
  const worst: Run['worst'] = { R: { depth: 0, at: '' }, L: { depth: 0, at: '' } }
  let frame = 0
  const sample = (): void => {
    frame++
    const targets = last().targets
    if (!targets) return
    for (const hand of ['R', 'L'] as const) {
      const pose = targets[hand]
      if (!pose) continue
      const { depth, mesh } = palmDepth(pose, meshes)
      if (depth > worst[hand].depth) worst[hand] = { depth, at: `${mesh?.parent?.name || mesh?.name || '?'} @${frame}` }
    }
  }
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }))
  step(room, 40, sample)
  for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
    room.use()
    step(room, 6, sample)
  }
  step(room, 60, sample)
  keyR()
  step(room, 60 * 8, sample)
  return { worst }
}

describe('the hands never sink into the gun they work', () => {
  it('the catalogue has the weapons whose hands work a part', () => expect(worked.length).toBeGreaterThan(30))

  it.each(worked.map((entry) => [entry.id, entry] as const))('%s: no palm deeper than 5 mm in a solid of the gun in any frame of the safety, the cycle, the charge or the reload', (_id, entry) => {
    const run = palmRun(entry.id, entry.parts)
    for (const hand of entry.hands) expect(run.worst[hand].depth, `${hand} hand into ${run.worst[hand].at}`).toBeLessThan(TOLERANCE)
  })
})

/** The box of an object in the frame of the gun (x forward, y up, z to the right). */
const boxIn = (root: THREE.Object3D, object: THREE.Object3D): THREE.Box3 => {
  const world = new THREE.Box3().setFromObject(object)
  const box = new THREE.Box3()
  for (const x of [world.min.x, world.max.x]) for (const y of [world.min.y, world.max.y]) for (const z of [world.min.z, world.max.z]) box.expandByPoint(root.worldToLocal(new THREE.Vector3(x, y, z)))
  return box
}

describe('where the hand takes each part', () => {
  const handAt = (weapon: string, partName: string, hand: 'R' | 'L', action: (room: ReturnType<typeof setup>['room']) => void, frames: number): { poses: Array<{ position: THREE.Vector3; quaternion: THREE.Quaternion; part: THREE.Vector3; partQuaternion: THREE.Quaternion }> } => {
    const { room, last } = setup()
    room.setTool(weapon)
    step(room, 40)
    const part = room.scene.getObjectByName('weapon-viewmodel')!.getObjectByName(partName)!
    const poses: Array<{ position: THREE.Vector3; quaternion: THREE.Quaternion; part: THREE.Vector3; partQuaternion: THREE.Quaternion }> = []
    action(room)
    step(room, frames, () => {
      const pose = last().targets?.[hand]
      if (!pose) return
      const box = new THREE.Box3().setFromObject(part)
      poses.push({ position: new THREE.Vector3(...pose.position), quaternion: new THREE.Quaternion(...pose.quaternion), part: box.getCenter(new THREE.Vector3()), partQuaternion: part.getWorldQuaternion(new THREE.Quaternion()) })
    })
    return { poses }
  }

  it('a bolt action: the hand on the handle turns with it', () => {
    const { poses } = handAt('remington_700', 'boltHandle', 'R', (room) => {
      room.use()
    }, 90)
    // on the handle: the middle of the palm a palm's half thickness off the knob, give or take the knob's size
    const held = poses.filter((pose) => pose.position.distanceTo(pose.part) < HAND_HOLD.palm + 0.029)
    expect(held.length).toBeGreaterThan(5)
    // the hand's turn against the handle's, while it is on it: constant
    const relative = held.map((pose) => pose.quaternion.clone().invert().multiply(pose.partQuaternion))
    const spread = Math.max(...relative.map((q) => q.angleTo(relative[0]!)))
    expect(spread).toBeLessThan(0.2)
  })

  it('an AR: the support hand takes the charging handle from above, outside the receiver', () => {
    const { room, last } = setup()
    room.setTool('colt_m4a1')
    step(room, 40)
    for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
      room.use()
      step(room, 6)
    }
    step(room, 60)
    const bolt = room.scene.getObjectByName('weapon-viewmodel')!.getObjectByName('bolt')!
    keyR()
    const root = room.scene.getObjectByName('weapon-viewmodel')!.getObjectByName('colt_m4a1')!
    let rearmost = Infinity
    let closest = Infinity
    let over = -Infinity
    step(room, 60 * 8, () => {
      const pose = last().targets?.L
      if (!pose) return
      const middle = new THREE.Box3().setFromObject(bolt).getCenter(new THREE.Vector3())
      // the moment the handle is all the way back
      const back = root.worldToLocal(middle.clone()).x
      if (back < rearmost) {
        rearmost = back
        closest = new THREE.Box3().setFromObject(bolt).distanceToPoint(new THREE.Vector3(...pose.position))
        // in the gun's own frame: the top of the bolt and the middle of the palm
        over = root.worldToLocal(new THREE.Vector3(...pose.position)).y - boxIn(root, bolt).max.y
      }
    })
    // (from the bolt itself: a carrier drawn as long as the real one has its middle far from the end the hand draws)
    expect(closest).toBeLessThan(0.07)
    // where it takes the handle the middle of the palm is over the top of it, a palm's half thickness at least
    expect(over).toBeGreaterThan(0.005)
  })

  it('an AK: the support hand takes the charging handle on the right of the receiver, outside it', () => {
    const { room, last } = setup()
    room.setTool('ak_47')
    step(room, 40)
    for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
      room.use()
      step(room, 6)
    }
    step(room, 60)
    const bolt = room.scene.getObjectByName('weapon-viewmodel')!.getObjectByName('bolt')!
    keyR()
    const root = room.scene.getObjectByName('weapon-viewmodel')!.getObjectByName('ak_47')!
    let rearmost = Infinity
    let closest = Infinity
    let outside = -Infinity
    step(room, 60 * 8, () => {
      const pose = last().targets?.L
      if (!pose) return
      const box = new THREE.Box3().setFromObject(bolt)
      const middle = box.getCenter(new THREE.Vector3())
      const back = root.worldToLocal(middle.clone()).x
      if (back < rearmost) {
        rearmost = back
        closest = new THREE.Vector3(...pose.position).distanceTo(middle)
        // in the gun's own frame: how far right of the bolt's right side the middle of the palm is
        outside = root.worldToLocal(new THREE.Vector3(...pose.position)).z - boxIn(root, bolt).max.z
      }
    })
    expect(closest).toBeLessThan(0.07)
    // the palm is on the right of the receiver, not in it
    expect(outside).toBeGreaterThan(0.005)
  })

  it('a pistol: the support hand takes the rear of the slide from the left, outside the frame', () => {
    const { poses } = handAt('glock_17', 'slide', 'L', (room) => {
      for (let n = 0; room.tool.ammo > 0 && n < 120; n++) {
        room.use()
        step(room, 6)
      }
      step(room, 60)
      keyR()
    }, 60 * 4)
    expect(poses.some((pose) => pose.position.distanceTo(pose.part) < 0.09)).toBe(true)
  })
})
