import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createArsenal } from '@adatechnology/game-weapons'
import type { AnimationEventSpec } from '@adatechnology/game-contracts'
import { MODEL_ENTRIES, buildToolClips, buildWeaponModelById } from '../src'
import { buildCasing, cartridgeShape } from '../src/models/cartridge'
import { createClipEventHandler } from '../src/fx/viewmodel-events'
import { createLayers } from '../src/fx/layers'
import type { Particles } from '../src/fx/particles'
import type { FxWorld, Session } from '../src/fx/session'
import { modelKit } from '../src/models/kit'

/** A spent case leaves the weapon at its ejection port, along the side that port faces, whatever the camera that draws the weapon. */
const arsenal = createArsenal({ seed: 1, rules: { faults: false } })
const kit = modelKit(THREE)
const POSITION_TOLERANCE = 0.003
const DIRECTION_TOLERANCE_DEGREES = 25
const FREE_PATH = 0.05

/** Where the port faces in the weapon's own axes (x along the barrel, y up, z to the right). */
const SIDES = {
  right: [-0.25, 0.55, 0.8],
  left: [-0.25, 0.3, -0.92],
  up: [-0.1, 0.97, 0.2],
  down: [0, -1, 0.05],
  back: [-1, 0, 0],
  backUp: [-1, 0.9, 0],
} as const
type Side = keyof typeof SIDES

/** What each weapon really does when it is not a side-ejector to the right (the real references: the P90 drops them under the grip, the Garand throws them up...). */
const SIDE_OF: Readonly<Record<string, Side>> = {
  fn_p90: 'down',
  fn_ps90: 'down',
  kriss_vector: 'down',
  kel_tec_ksg: 'down',
  mg42: 'down',
  mg3: 'down',
  pkm: 'left',
  fn_mag: 'down',
  fn_m240b: 'down',
  browning_m2: 'down',
  m134: 'down',
  m1_garand: 'up',
  winchester_1887: 'up',
}
const sideOf = (id: string): Side => SIDE_OF[id] ?? 'right'

type Cameras = 'first' | 'third'
const HOLDERS: Record<Cameras, { scale: number; euler: [number, number, number]; position: [number, number, number] }> = {
  first: { scale: 0.55, euler: [-0.2, 0.4, 0], position: [1, 1.5, 2] },
  third: { scale: 1, euler: [0.1, 2.2, 0.05], position: [-3, 1, 4] },
}

const isFirearm = (id: string): boolean => arsenal.weapons.get(id)?.action.kind === 'firearm'
const ids = Object.keys(MODEL_ENTRIES).filter(isFirearm)

const clipsOf = (id: string) => {
  const model = buildWeaponModelById(THREE, id)!
  const def = arsenal.weapons.get(id)!
  const action = def.action
  const caliber = action.kind === 'firearm' ? arsenal.calibers.get(action.caliber) : undefined
  const set = buildToolClips({ parts: model.parts, family: model.parts.family, caseType: caliber?.caseType ?? 'rifle', reloadFamily: action.kind === 'firearm' ? action.family : undefined })
  const events = Object.entries(set).flatMap(([clip, spec]) => (spec.events ?? []).filter((event) => event.type === 'eject_casing').map((event) => ({ clip, event })))
  return { events }
}
/** The shot (or the cycle after it) throws a case out of the port; the reload of a revolver or a break action dumps them from the chambers or the breech. */
const onShot = (id: string): AnimationEventSpec[] => clipsOf(id).events.filter(({ clip, event }) => (clip === 'shot' || clip === 'cycle') && event.data?.from === undefined).map(({ event }) => event)
const onReload = (id: string): AnimationEventSpec[] => clipsOf(id).events.filter(({ clip, event }) => clip.startsWith('reload') && event.data?.from !== undefined).map(({ event }) => event)

type Thrown = { position: THREE.Vector3; velocity: THREE.Vector3 }

const throwWith = (id: string, camera: Cameras, event: AnimationEventSpec) => {
  const model = buildWeaponModelById(THREE, id)!
  const def = arsenal.weapons.get(id)!
  const caliber = def.action.kind === 'firearm' ? arsenal.calibers.get(def.action.caliber) : undefined
  const holder = new THREE.Group()
  const { scale, euler, position } = HOLDERS[camera]
  holder.scale.setScalar(scale)
  holder.rotation.set(...euler)
  holder.position.set(...position)
  holder.add(model.root)
  holder.updateMatrixWorld(true)
  const thrown: Thrown[] = []
  const particles = { spawn: (object: THREE.Object3D, velocity: THREE.Vector3) => thrown.push({ position: object.position.clone(), velocity: velocity.clone() }) } as unknown as Particles
  let seed = 7
  const random = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const world = { kit, scene: new THREE.Group(), particles, effects: {}, random, audio: null, layers: createLayers(), groundAt: () => 0, sound: () => undefined, afterPose: (emit: () => void) => emit(), schedule: () => undefined } as unknown as FxWorld
  const dims = caliber!.cartridge!
  const session = {
    id,
    def,
    caliber,
    model,
    holderScale: scale,
    lengthMetres: 0.5,
    caseType: caliber!.caseType ?? 'rifle',
    soundProfile: undefined,
    kit,
    cartridge: { dims, shape: cartridgeShape(caliber!, dims) },
    stuckCase: null,
    nextChamber: 0,
    attachments: null,
    attachmentsSignature: '',
    suppressed: false,
  } as unknown as Session
  createClipEventHandler(world, session)(event)
  return { model, thrown, toWorldDirection: (local: readonly number[]) => new THREE.Vector3(...local).normalize().applyQuaternion(model.root.getWorldQuaternion(new THREE.Quaternion())), scale }
}

const angleBetween = (a: THREE.Vector3, b: THREE.Vector3): number => (a.angleTo(b) * 180) / Math.PI

const bodyHitAlong = (model: ReturnType<typeof throwWith>['model'], from: THREE.Vector3, direction: THREE.Vector3, scale: number): number | null => {
  const meshes: THREE.Mesh[] = []
  model.root.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (mesh.isMesh) meshes.push(mesh)
  })
  const raycaster = new THREE.Raycaster(from.clone().addScaledVector(direction, 0.0005 * scale), direction.clone().normalize(), 0, FREE_PATH * scale)
  const hit = raycaster.intersectObjects(meshes, false)[0]
  return hit ? hit.distance / scale : null
}

describe.each(['first', 'third'] as const)('the case leaves the port (%s person)', (camera) => {
  const shooting = ids.filter((id) => onShot(id).length > 0)

  it('the catalogue has the ejecting weapons', () => {
    expect(shooting.length).toBeGreaterThan(40)
  })

  it.each(shooting)('%s: starts at the port', (id) => {
    const { model, thrown } = throwWith(id, camera, onShot(id)[0]!)
    expect(thrown).toHaveLength(1)
    const port = model.parts.eject!.getWorldPosition(new THREE.Vector3())
    expect(thrown[0]!.position.distanceTo(port)).toBeLessThanOrEqual(POSITION_TOLERANCE)
  })

  it.each(shooting)('%s: flies the way its port faces', (id) => {
    const { thrown, toWorldDirection } = throwWith(id, camera, onShot(id)[0]!)
    const expected = toWorldDirection(SIDES[sideOf(id)])
    expect(angleBetween(thrown[0]!.velocity, expected), `${id} should eject ${sideOf(id)}`).toBeLessThanOrEqual(DIRECTION_TOLERANCE_DEGREES)
  })

  it.each(shooting)('%s: does not go through its own body', (id) => {
    const { model, thrown, scale } = throwWith(id, camera, onShot(id)[0]!)
    const distance = bodyHitAlong(model, thrown[0]!.position, thrown[0]!.velocity, scale)
    expect(distance, `${id}: the path meets the weapon after ${((distance ?? 0) * 1000).toFixed(0)} mm`).toBeNull()
  })

  const dumping = ids.filter((id) => onReload(id).length > 0)

  it.each(dumping)('%s: the reload dumps the spent cases from the chambers or the breech, back from where they sat', (id) => {
    for (const event of onReload(id)) {
      const { model, thrown, toWorldDirection } = throwWith(id, camera, event)
      const marks = event.data?.from === 'chambers' ? model.parts.chambers! : model.parts.breech!
      expect(thrown).toHaveLength(marks.length)
      thrown.forEach((one, index) => {
        expect(one.position.distanceTo(marks[index]!.getWorldPosition(new THREE.Vector3()))).toBeLessThanOrEqual(POSITION_TOLERANCE)
        expect(angleBetween(one.velocity, toWorldDirection(SIDES[event.data?.from === 'chambers' ? 'back' : 'backUp'])), id).toBeLessThanOrEqual(45)
      })
    }
  })
})

describe('what each family does on the shot', () => {
  it.each(ids.filter((id) => ['revolver', 'break'].includes(buildWeaponModelById(THREE, id)!.parts.family)))('%s: a revolver or break action throws nothing on the shot', (id) => {
    expect(onShot(id)).toHaveLength(0)
    expect(onReload(id).length).toBeGreaterThan(0)
  })

  it('the P90 drops the case under the weapon', () => {
    const { thrown, toWorldDirection } = throwWith('fn_p90', 'first', onShot('fn_p90')[0]!)
    expect(thrown[0]!.velocity.clone().normalize().dot(toWorldDirection(SIDES.down))).toBeGreaterThan(0.9)
  })

  it('a bullpup throws it to the side from the port beside the cheek, not forward', () => {
    const { thrown, toWorldDirection } = throwWith('steyr_aug_a1', 'third', onShot('steyr_aug_a1')[0]!)
    expect(thrown[0]!.velocity.clone().normalize().dot(toWorldDirection(SIDES.right))).toBeGreaterThan(0.8)
  })

  it('the belt-fed M249 throws it out of the side port, the minigun and the M2 down', () => {
    const side = (id: string): number => {
      const { thrown, toWorldDirection } = throwWith(id, 'third', onShot(id)[0]!)
      return thrown[0]!.velocity.clone().normalize().dot(toWorldDirection(SIDES.right))
    }
    expect(side('fn_m249')).toBeGreaterThan(0.8)
    expect(side('m134')).toBeLessThan(0)
    expect(side('browning_m2')).toBeLessThan(0)
  })
})

describe('the case itself', () => {
  it('is built from the caliber the weapon fires', () => {
    const caliber = arsenal.calibers.get('9x19')
    expect(caliber?.cartridge).toBeDefined()
    expect(buildCasing(kit, caliber!.cartridge!, cartridgeShape(caliber!, caliber!.cartridge!)).length).toBeGreaterThan(0)
  })
})
